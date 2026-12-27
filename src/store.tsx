import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Log, CaseLog } from './model';
import { Case, Level, Question } from './bank';
import { CONFIG } from './config';
import { Hit, tally } from './games/engine';

export interface Video { url: string; title?: string }
export interface Req { at: number; note?: string }

export interface GameRound { id: string; game: string; at: number; hits: Hit[] }

// Things that happened on this phone and have not reached the server yet. Kept across restarts,
// so studying works without a signal and catches up later.
export interface Outbox {
  answers: { id: string; q: string; area: string; topic: string; ok: boolean; at: number }[];
  cases: { id: string; c: string; title: string; score: number; at: number }[];
  messages: { id: string; kind: 'request' | 'report' | 'feedback'; subject: string; body: string; at: number }[];
  rounds: GameRound[];
  profile: { name?: string; level?: Level };
  reset: string | null; // id of a "reset my progress" the server has not heard about
}
const emptyOutbox = (): Outbox => ({ answers: [], cases: [], messages: [], rounds: [], profile: {}, reset: null });

export interface Progress { log: Log; cases: CaseLog; requests: Record<string, Req>; diagnostic: boolean; bests?: Record<string, number> }

interface State {
  ready: boolean;
  log: Log;
  record: (q: Question, ok: boolean) => void;
  reset: () => void;
  videos: Record<string, Video>;
  reqs: Record<string, Req>;
  addReq: (topic: string, note: string) => void;
  diagnosticDone: boolean;
  caseLog: CaseLog;
  recordCase: (c: Case, score: number) => void;
  setDiagnosticDone: () => void;
  bests: Record<string, number>;                        // best score in each game, by game id
  recordRound: (r: GameRound, total: number) => void;
  known: Record<string, 1>;                             // flashcards marked "I know it", by drug id. Kept on this phone only
  setKnown: (ids: string[], on: boolean) => void;
  outbox: React.MutableRefObject<Outbox>;
  outboxTick: number;                                   // goes up whenever something new needs sending
  queue: (change: (o: Outbox) => void) => void;
  settle: (sent: Outbox) => void;                       // drop what the server has confirmed
  restore: (p: Progress) => void;                       // replace local progress with the server's, keeping unsent work
  clearLocal: () => Promise<void>;                      // sign-out: leave nothing behind on the phone
}

const K = { log: 'psh.log.v1', reqs: 'psh.reqs.v1', videos: 'psh.videos.v1', diag: 'psh.diag.v1', cases: 'psh.cases.v1', outbox: 'psh.outbox.v1', bests: 'psh.bests.v1', cards: 'psh.cards.v1' };
const Ctx = createContext<State | null>(null);
export const useStore = () => useContext(Ctx)!;

export const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
const save = (k: string, v: unknown) => { AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {}); };
const safeParse = <T,>(s: string | null, d: T): T => { try { return s ? JSON.parse(s) ?? d : d; } catch { return d; } };
const httpsOnly = (m: Record<string, Video>) => {
  const out: Record<string, Video> = {};
  for (const [k, v] of Object.entries(m || {})) if (v && typeof v.url === 'string' && /^https:\/\//i.test(v.url)) out[k] = { url: v.url, title: typeof v.title === 'string' ? v.title : undefined };
  return out;
};
const addAnswer = (log: Log, qid: string, ok: boolean): Log => ({ ...log, [qid]: [...(log[qid] || []), ok ? 1 : 0].slice(-5) });
const addCase = (log: CaseLog, id: string, score: number, at: number): CaseLog => ({ ...log, [id]: { score, at, tries: (log[id]?.tries || 0) + 1 } });

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [log, setLog] = useState<Log>({});
  const [reqs, setReqs] = useState<Record<string, Req>>({});
  const [videos, setVideos] = useState<Record<string, Video>>({});
  const [diagnosticDone, setDiag] = useState(false);
  const [caseLog, setCaseLog] = useState<CaseLog>({});
  const [bests, setBests] = useState<Record<string, number>>({});
  const [known, setKnownState] = useState<Record<string, 1>>({});
  const outbox = useRef<Outbox>(emptyOutbox());
  const [outboxTick, setTick] = useState(0);

  useEffect(() => {
    (async () => {
      const [l, r, v, d, c, o, b, k] = await Promise.all([K.log, K.reqs, K.videos, K.diag, K.cases, K.outbox, K.bests, K.cards].map(k => AsyncStorage.getItem(k).catch(() => null)));
      setLog(safeParse(l, {})); setReqs(safeParse(r, {})); setVideos(httpsOnly(safeParse(v, {}))); setDiag(d === '1'); setCaseLog(safeParse(c, {})); setBests(safeParse(b, {})); setKnownState(safeParse(k, {}));
      outbox.current = { ...emptyOutbox(), ...safeParse<Partial<Outbox>>(o, {}) };
      setReady(true);
      if (CONFIG.videosUrl) {
        try {
          const res = await fetch(CONFIG.videosUrl, { cache: 'no-store' } as RequestInit);
          if (res.ok) { const m = httpsOnly(await res.json()); setVideos(m); save(K.videos, m); }
        } catch {}
      }
    })();
  }, []);

  const queue = useCallback((change: (o: Outbox) => void) => {
    change(outbox.current); save(K.outbox, outbox.current); setTick(t => t + 1);
  }, []);
  const settle = useCallback((sent: Outbox) => {
    const o = outbox.current;
    const without = <T extends { id: string }>(all: T[], gone: T[]) => { const ids = new Set(gone.map(x => x.id)); return all.filter(x => !ids.has(x.id)); };
    outbox.current = {
      answers: without(o.answers, sent.answers), cases: without(o.cases, sent.cases), messages: without(o.messages, sent.messages), rounds: without(o.rounds, sent.rounds),
      profile: {
        ...(o.profile.name !== sent.profile.name ? { name: o.profile.name } : {}),
        ...(o.profile.level !== sent.profile.level ? { level: o.profile.level } : {}),
      },
      reset: o.reset === sent.reset ? null : o.reset,
    };
    save(K.outbox, outbox.current);
  }, []);

  const record = useCallback((q: Question, ok: boolean) => {
    setLog(prev => { const next = addAnswer(prev, q.id, ok); save(K.log, next); return next; });
    queue(o => { o.answers.push({ id: newId(), q: q.id, area: q.area, topic: q.topic, ok, at: Date.now() }); });
  }, [queue]);
  const recordCase = useCallback((c: Case, score: number) => {
    const at = Date.now();
    setCaseLog(prev => { const next = addCase(prev, c.id, score, at); save(K.cases, next); return next; });
    queue(o => { o.cases.push({ id: newId(), c: c.id, title: c.title, score, at }); });
  }, [queue]);
  const beat = useCallback((scores: [string, number][]) => setBests(prev => {
    const next = { ...prev };
    for (const [g, total] of scores) next[g] = Math.max(next[g] || 0, total);
    save(K.bests, next); return next;
  }), []);
  const recordRound = useCallback((r: GameRound, total: number) => {
    beat([[r.game, total]]);
    queue(o => { o.rounds.push(r); });
  }, [queue, beat]);
  const setKnown = useCallback((ids: string[], on: boolean) => setKnownState(prev => {
    const next = { ...prev };
    for (const id of ids) if (on) next[id] = 1; else delete next[id];
    save(K.cards, next); return next;
  }), []);
  const reset = useCallback(() => {
    setLog({}); setDiag(false); setCaseLog({});
    AsyncStorage.multiRemove([K.log, K.diag, K.cases]).catch(() => {});
    queue(o => { o.answers = []; o.cases = []; o.reset = newId(); });
  }, [queue]);
  const addReq = useCallback((topic: string, note: string) => {
    setReqs(prev => { const next = { ...prev, [topic]: { at: Date.now(), note: note.slice(0, 500) || undefined } }; save(K.reqs, next); return next; });
  }, []);
  const setDiagnosticDone = useCallback(() => { setDiag(true); AsyncStorage.setItem(K.diag, '1').catch(() => {}); }, []);

  const restore = useCallback((p: Progress) => {
    let l = p.log, c = p.cases;
    for (const a of outbox.current.answers) l = addAnswer(l, a.q, a.ok);
    for (const x of outbox.current.cases) c = addCase(c, x.c, x.score, x.at);
    setLog(l); save(K.log, l);
    setCaseLog(c); save(K.cases, c);
    setReqs(prev => { const next = { ...prev, ...p.requests }; save(K.reqs, next); return next; });
    beat([...Object.entries(p.bests || {}), ...outbox.current.rounds.map((r): [string, number] => [r.game, tally(r.hits).total])]);
    if (p.diagnostic) { setDiag(true); AsyncStorage.setItem(K.diag, '1').catch(() => {}); }
  }, [beat]);
  const clearLocal = useCallback(async () => {
    outbox.current = emptyOutbox();
    setLog({}); setDiag(false); setCaseLog({}); setReqs({}); setBests({}); setKnownState({});
    await AsyncStorage.multiRemove([K.log, K.diag, K.cases, K.reqs, K.outbox, K.bests, K.cards]).catch(() => {});
  }, []);

  return <Ctx.Provider value={{ ready, log, record, reset, videos, reqs, addReq, diagnosticDone, setDiagnosticDone, caseLog, recordCase, bests, recordRound, known, setKnown,
    outbox, outboxTick, queue, settle, restore, clearLocal }}>{children}</Ctx.Provider>;
}
