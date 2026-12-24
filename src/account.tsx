import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { backend } from './backend';
import { newId, Outbox, QuizTaken, Stage, useStore } from './store';
import { Board, Tag } from './games/engine';
import { readiness } from './model';
import { applyLevel, BANK_VERSION, Form, hasClassQuiz, Level, questionIndex, REFRESHER } from './bank';

// The class quiz as the server knows it: which version this student gets first, and whether the second quiz is open.
type Taken = Omit<QuizTaken, 'id' | 'stage'>;
interface QuizAccess { first: Form | null; open: boolean; before: Taken | null; after: Taken | null }
export interface ClassQuizState {
  stage: Stage | null;              // the quiz to take now, if any
  form: Form; level: Level;         // which version and level it is
  before: Taken | null; after: Taken | null;
}
interface Access { free: boolean; group: string | null; expires: number | null; level: Level; levelLocked: boolean; instructor: boolean; quiz?: QuizAccess }
interface AState {
  enabled: boolean;                 // accounts are set up in this build
  loading: boolean;
  user: { id: string; email: string } | null;
  name: string;
  level: Level;
  levelLocked: boolean;             // set by the instructor for the whole class
  freeAccess: boolean;              // on the instructor's free access list
  group: string | null;
  classQuiz: ClassQuizState | null; // null unless this student is in a class that takes it
  instructor: boolean;              // may host class games
  needsProfile: boolean;            // signed in, but we don't know their name yet
  sendCode: (email: string) => Promise<string | null>;                  // these return an error message, or null
  verifyCode: (email: string, code: string) => Promise<string | null>;
  passwordSignIn: (email: string, password: string) => Promise<string | null>;
  saveProfile: (p: { name?: string; level?: Level }) => void;
  sendMessage: (kind: 'request' | 'report' | 'feedback', subject: string, body: string) => boolean; // false when signed out
  highScores: (game: string, week: boolean) => Promise<Board | null>;                 // null when it can't be reached
  setPlayer: (t: Tag) => Promise<string | null>;                       // how you show on every board; an error message, or null
  signOut: () => Promise<string | null>;
  deleteAccount: () => Promise<string | null>;
}
const Ctx = createContext<AState | null>(null);
export const useAccount = () => useContext(Ctx)!;

const K = { owner: 'psh.owner.v1', access: 'psh.access.v1', name: 'psh.name.v1', level: 'psh.level.v1', index: 'psh.qindex.v1' };
const BATCH = 400;
const OFFLINE = 'Could not connect. Check your internet connection and try again.';
const LEVELS: Level[] = ['EMT', 'AEMT', 'Paramedic'];

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const store = useStore();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState<Access | null>(null);
  const [name, setName] = useState('');
  const [level, setLevelState] = useState<Level>('Paramedic');
  const [linkedTo, setLinkedTo] = useState<string | null>(null);   // this phone holds the signed-in student's full history
  const uid = session?.user.id ?? null;
  const linked = !!uid && linkedTo === uid;
  const uidRef = useRef(uid); uidRef.current = uid;
  const storeRef = useRef(store); storeRef.current = store;

  const setLevel = useCallback((l: Level) => { setLevelState(l); AsyncStorage.setItem(K.level, l).catch(() => {}); }, []);

  useEffect(() => {
    (async () => {
      const [a, n, l] = await Promise.all([K.access, K.name, K.level].map(k => AsyncStorage.getItem(k).catch(() => null)));
      try { if (a) setAccess(JSON.parse(a)); } catch {}
      if (n) setName(n);
      if (LEVELS.includes(l as Level)) setLevelState(l as Level);
      if (backend) { try { setSession((await backend.auth.getSession()).data.session); } catch {} }
      setLoading(false);
    })();
    const sub = backend?.auth.onAuthStateChange((_e, s) => setSession(s)).data.subscription;
    return () => sub?.unsubscribe();
  }, []);

  // Sends everything waiting, in batches. Stats go with the last batch, and only once this phone has the full history.
  const push = useCallback(async (withStats: boolean) => {
    const who = uidRef.current;
    if (!backend || !who) return;
    for (;;) {
      const s = storeRef.current, o = s.outbox.current;
      const sent: Outbox = { answers: o.answers.slice(0, BATCH), cases: o.cases.slice(0, BATCH), messages: o.messages.slice(0, 50), rounds: o.rounds.slice(0, 50), quizzes: [...o.quizzes], profile: { ...o.profile }, reset: o.reset };
      const last = sent.answers.length === o.answers.length && sent.cases.length === o.cases.length && sent.messages.length === o.messages.length && sent.rounds.length === o.rounds.length;
      const p: Record<string, unknown> = { ...sent.profile, platform: Platform.OS, answers: sent.answers, cases: sent.cases, messages: sent.messages, rounds: sent.rounds, quizzes: sent.quizzes, reset: !!sent.reset };
      if (last && withStats) {
        const r = readiness(s.log, s.caseLog);
        p.stats = { diagnostic: s.diagnosticDone, readiness: REFRESHER ? null : r.pct, coreDone: r.coreAnswered, coreNeeded: r.coreNeeded, casesDone: r.casesDone, casesNeeded: r.casesNeeded };
      }
      const { data, error } = await backend.rpc('sync', { p });
      if (error) throw error;
      if (uidRef.current !== who) return;      // signed out while this was on its way
      storeRef.current.settle(sent);
      const acc = data as Access;
      setAccess(acc); AsyncStorage.setItem(K.access, JSON.stringify(acc)).catch(() => {});
      if (!storeRef.current.outbox.current.profile.level) setLevel(acc.level);
      if (last) {
        if (acc.instructor && (await AsyncStorage.getItem(K.index)) !== BANK_VERSION) {
          const r = await backend.rpc('admin_set_questions', { items: questionIndex() });
          if (!r.error) AsyncStorage.setItem(K.index, BANK_VERSION).catch(() => {});
        }
        return;
      }
    }
  }, [setLevel]);

  // One sync at a time; a request made during a sync runs right after it.
  const running = useRef<Promise<void> | null>(null);
  const sync = useCallback((): Promise<void> => {
    const run = async () => {
      const who = uidRef.current;
      if (!backend || !who || !storeRef.current.ready) return;
      const owner = await AsyncStorage.getItem(K.owner);
      if (owner !== who) {
        // First time this student is on this phone. Work done before signing in joins the account;
        // anything left by a different student does not.
        if (owner) await storeRef.current.clearLocal();
        storeRef.current.outbox.current.reset = null;
        await push(false);
        const { data, error } = await backend.rpc('my_progress');
        if (error) throw error;
        if (uidRef.current !== who) return;
        storeRef.current.restore(data);
        setName(data.name || ''); AsyncStorage.setItem(K.name, data.name || '').catch(() => {});
        await AsyncStorage.setItem(K.owner, who);
        setLinkedTo(who);                        // runs again below, now with stats
        return;
      }
      setLinkedTo(who);
      await push(true);
    };
    const next = (running.current ?? Promise.resolve()).catch(() => {}).then(run);
    running.current = next;
    return next;
  }, [push]);

  const quietSync = useCallback(() => { sync().catch(() => {}); }, [sync]);   // offline is normal: the outbox keeps it for next time
  useEffect(() => { if (uid && store.ready) quietSync(); }, [uid, store.ready, linked, quietSync]);
  useEffect(() => {
    if (!uid || !store.outboxTick) return;
    const t = setTimeout(quietSync, 2500);
    return () => clearTimeout(t);
  }, [uid, store.outboxTick, quietSync]);
  useEffect(() => {
    const s = AppState.addEventListener('change', st => {
      if (st === 'active') { backend?.auth.startAutoRefresh(); quietSync(); } else backend?.auth.stopAutoRefresh();
    });
    return () => s.remove();
  }, [quietSync]);

  const clean = (e: string) => e.trim().toLowerCase();
  const sendCode = useCallback(async (email: string) => {
    try {
      const { error } = await backend!.auth.signInWithOtp({ email: clean(email), options: { shouldCreateUser: true } });
      if (!error) return null;
      return error.status === 429 ? 'Please wait a minute before asking for another code.' : error.status ? 'That email address did not work. Check it and try again.' : OFFLINE;
    } catch { return OFFLINE; }
  }, []);
  const verifyCode = useCallback(async (email: string, code: string) => {
    try {
      const { error } = await backend!.auth.verifyOtp({ email: clean(email), token: code.trim(), type: 'email' });
      return !error ? null : error.status ? 'That code is wrong or has expired. Check it, or send a new one.' : OFFLINE;
    } catch { return OFFLINE; }
  }, []);
  const passwordSignIn = useCallback(async (email: string, password: string) => {
    try {
      const { error } = await backend!.auth.signInWithPassword({ email: clean(email), password });
      return !error ? null : error.status ? 'That email and password do not match.' : OFFLINE;
    } catch { return OFFLINE; }
  }, []);

  const saveProfile = useCallback((p: { name?: string; level?: Level }) => {
    if (p.name) { setName(p.name); AsyncStorage.setItem(K.name, p.name).catch(() => {}); }
    if (p.level) setLevel(p.level);
    storeRef.current.queue(o => { o.profile = { ...o.profile, ...p }; });
  }, [setLevel]);
  const sendMessage = useCallback((kind: 'request' | 'report' | 'feedback', subject: string, body: string) => {
    if (!uidRef.current) return false;
    storeRef.current.queue(o => { o.messages.push({ id: newId(), kind, subject, body, at: Date.now() }); });
    return true;
  }, []);

  // Sends a round that has just finished before asking, so the board includes it.
  const highScores = useCallback(async (game: string, week: boolean) => {
    try {
      if (storeRef.current.outbox.current.rounds.length) await sync();
      const { data, error } = await backend!.rpc('high_scores', { game, week });
      return error ? null : data as Board;
    } catch { return null; }
  }, [sync]);
  const setPlayer = useCallback(async (t: Tag) => {
    try {
      const { error } = await backend!.rpc('set_player', { p_initials: t.initials, p_city: t.city, p_state: t.state });
      return !error ? null : error.code === '22023' ? 'Those initials aren’t allowed. Try different ones.' : OFFLINE;
    } catch { return OFFLINE; }
  }, []);

  const forget = async () => {
    await backend!.auth.signOut({ scope: 'local' }).catch(() => {});
    setSession(null); setAccess(null); setName(''); setLinkedTo(null); setLevelState('Paramedic');
    await AsyncStorage.multiRemove(Object.values(K)).catch(() => {});
    await storeRef.current.clearLocal();
  };
  const signOut = async () => {
    try { await sync(); } catch { return 'Connect to the internet first, so your latest answers are saved before you sign out.'; }
    await forget(); return null;
  };
  const deleteAccount = async () => {
    try { const { error } = await backend!.rpc('delete_my_account'); if (error) return OFFLINE; } catch { return OFFLINE; }
    await forget(); return null;
  };

  const freeAccess = !!uid && !!access?.free && (!access.expires || access.expires > Date.now());
  let classQuiz: ClassQuizState | null = null;
  const qa = freeAccess ? access?.quiz : undefined;
  if (qa?.first) {
    // A quiz finished without a signal counts straight away, before the server has it.
    const taken = (s: Stage) => qa[s] ?? store.outbox.current.quizzes.find(x => x.stage === s) ?? null;
    const before = taken('before'), after = taken('after'), lvl = before?.level ?? level;
    const form: Form = !before ? qa.first : before.form === 'A' ? 'B' : 'A';
    // Someone who joins after the second quiz opens has nothing to compare it with, so they get neither.
    const stage = !hasClassQuiz(lvl) ? null : !before && !qa.open ? 'before' : before && !after && qa.open ? 'after' : null;
    if (before || stage) classQuiz = { stage, form, level: lvl, before, after };
  }
  // Held for instructors too, so a class game on the big screen never gives a quiz question away.
  applyLevel(level, (!!classQuiz && !classQuiz.after) || (!!uid && !!access?.instructor));
  return <Ctx.Provider value={{
    enabled: !!backend, loading, user: session ? { id: session.user.id, email: session.user.email || '' } : null, name, level,
    levelLocked: !!uid && !!access?.levelLocked, freeAccess, group: uid ? access?.group ?? null : null, classQuiz, needsProfile: linked && !name,
    instructor: !!uid && !!access?.instructor,
    sendCode, verifyCode, passwordSignIn, saveProfile, sendMessage, highScores, setPlayer, signOut, deleteAccount,
  }}>{children}</Ctx.Provider>;
}
