// A live class game: the instructor's big screen, and the phone as an answer pad.
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useFonts } from 'expo-font';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../theme';
import { Btn, Card, H1, H2, Row, Screen, T } from '../ui';
import { GAMES } from '../games';
import { deal, Game, ordinal, SECONDS } from '../games/engine';
import { live, LiveQ, Seat, Shift, Team, useLive, useSeconds } from '../live';
import { applyLevel, Level } from '../bank';
import { useAccount } from '../account';
import { confirm } from '../dialog';
import { Chip } from './Home';
import { PIXEL, Tracing } from './Game';
import { CallHost } from '../calls/CallHost';
import { CallPad } from '../calls/CallPad';
import { CALLS, callsFor } from '../calls/engine';

const L = 'ABCD';
const OFFLINE = 'Could not connect. Check your internet connection and try again.';
const WHY = { code: 'That code didn’t work. Check the big screen.', host: 'You’re hosting this game. To play too, sign in on your phone with a different email.', full: 'This game is full.', removed: 'The instructor removed you from this game.', name: 'Enter a name with at least one letter.' };

export function ClassGame({ close }: { close: () => void }) {
  useFonts({ [PIXEL]: require('@expo-google-fonts/press-start-2p/400Regular/PressStart2P_400Regular.ttf') });
  const { instructor, name, level } = useAccount();
  const [joined, setJoined] = useState<string | null>(null);
  const [room, setRoom] = useState<{ code: string; kind: string; qs: LiveQ[] } | null>(null);
  const [resume, setResume] = useState<{ code: string; kind: string; title: string; questions: LiveQ[] } | null>(null);
  const [code, setCode] = useState('');
  const [as, setAs] = useState(() => { const w = name.trim().split(/\s+/); return (w[0] + (w.length > 1 ? ` ${w[w.length - 1][0].toUpperCase()}.` : '')).slice(0, 16); });
  const [shift, setShift] = useState<Shift | null>(null);
  const [askShift, setAskShift] = useState(false);
  const [count, setCount] = useState(10);
  const [byShift, setByShift] = useState(true);
  const [lv, setLv] = useState<Level>(level);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (instructor && !room) live.hosting().then(h => setResume(h?.kind === 'quiz' || h?.kind === 'call' ? h : null)).catch(() => {}); }, [instructor, room]);

  if (joined) return <Pad code={joined} leave={() => setJoined(null)} />;
  if (room?.kind === 'call') return <CallHost code={room.code} calls={callsFor(lv)} leave={() => { setResume(null); setRoom(null); }} />;
  if (room) return <Host code={room.code} qs={room.qs} leave={() => { setResume(null); setRoom(null); }} />;

  const run = async (f: () => Promise<string | null>) => {
    setBusy(true); setErr('');
    try { const e = await f(); if (e) setErr(e); } catch { setErr(OFFLINE); }
    setBusy(false);
  };
  // The class may be at a different level from the instructor's own setting.
  const atLevel = <R,>(f: () => R): R => { applyLevel(lv); try { return f(); } finally { applyLevel(level); } };
  const join = () => run(async () => { const why = await live.join(code, as, shift); if (why === 'team') { setAskShift(true); return null; } if (why) return WHY[why]; setJoined(code); return null; });
  const host = (g: Game) => run(async () => { const qs = atLevel(() => deal(g, count)); setRoom({ code: await live.start(g.id, g.title, qs, byShift), kind: 'quiz', qs }); return null; });
  const hostCall = () => run(async () => { setRoom({ code: await live.open('call', 'Run the Call', byShift, null), kind: 'call', qs: [] }); return null; });
  return (
    <Screen>
      <Btn kind="link" title="← Back" onPress={close} style={{ alignSelf: 'flex-start' }} />
      <H1>Class game</H1>
      {!!err && <T style={{ color: C.bad }}>{err}</T>}
      <Card>
        <H2>Join a game</H2>
        <T mute>Enter the code on the big screen.</T>
        <TextInput value={code} onChangeText={x => { setCode(x.replace(/\D/g, '').slice(0, 6)); setAskShift(false); }} keyboardType="number-pad" placeholder="000000" placeholderTextColor={C.line} accessibilityLabel="Game code" style={[s.input, s.code]} />
        <T small mute style={{ marginTop: 12 }}>The whole class will see you as</T>
        <TextInput value={as} onChangeText={setAs} maxLength={16} accessibilityLabel="Your name in this game" style={s.input} />
        {askShift && <>
          <T style={{ marginTop: 14, fontWeight: '700' }}>Which shift are you on?</T>
          <Shifts value={shift} set={setShift} />
        </>}
        <Btn title={busy ? 'One moment…' : 'Join'} disabled={busy || code.length < 6 || !as.trim() || (askShift && !shift)} onPress={join} style={{ marginTop: 14 }} />
      </Card>
      {instructor && (
        <Card>
          <H2>Host a game</H2>
          <T mute>Open this on the computer you’ll project from. Starting a new game ends your last one.</T>
          {resume && <Btn title={`Go back to ${resume.title} (${resume.code})`} onPress={() => setRoom({ code: resume.code, kind: resume.kind, qs: resume.questions })} style={{ marginTop: 12 }} />}
          <Row style={{ gap: 8, marginTop: 12 }}>{(['EMT', 'AEMT', 'Paramedic'] as Level[]).map(l => <Chip key={l} on={lv === l} text={l === 'AEMT' ? 'Advanced EMT' : l} onPress={() => setLv(l)} />)}</Row>
          <Row style={{ gap: 8, marginTop: 8 }}><Chip on={byShift} text="Teams: A, B and C shift" onPress={() => setByShift(true)} /><Chip on={!byShift} text="No teams" onPress={() => setByShift(false)} /></Row>
          {CALLS.length > 0 && <>
            <T style={{ marginTop: 18, fontWeight: '700' }}>Work a patient together</T>
            <T mute small>Every phone gets a job on the crew. With teams, each shift works its own copy of the same patient.</T>
            <Btn kind="sec" title="Run the Call" disabled={busy} onPress={hostCall} style={{ marginTop: 8 }} />
          </>}
          <T style={{ marginTop: 18, fontWeight: '700' }}>Race through questions</T>
          <Row style={{ gap: 8, marginVertical: 8 }}>{[5, 10, 15].map(n => <Chip key={n} on={count === n} text={`${n} questions`} onPress={() => setCount(n)} />)}</Row>
          {atLevel(() => GAMES.filter(g => g.pool().length)).map(g => <Btn key={g.id} kind="sec" title={g.title} disabled={busy} onPress={() => host(g)} style={{ marginTop: 8 }} />)}
        </Card>
      )}
    </Screen>
  );
}

const SHIFTS: Shift[] = ['A', 'B', 'C'];
const TINT: Record<Shift, string> = { A: C.bad, B: C.blue2, C: C.ok };
const Shifts = ({ value, set }: { value: Shift | null; set: (s: Shift) => void }) => (
  <Row style={{ flexWrap: 'nowrap', marginTop: 8 }}>{SHIFTS.map(t => (
    <Pressable key={t} onPress={() => set(t)} accessibilityRole="radio" accessibilityState={{ checked: value === t }} accessibilityLabel={`${t} shift`}
      style={[s.shift, value === t && { borderColor: TINT[t], backgroundColor: TINT[t] + '2a' }]}>
      <Text style={{ color: TINT[t], fontSize: 28, fontWeight: '800' }}>{t}</Text><T small mute>shift</T>
    </Pressable>))}</Row>
);

/* ---------------------------------------------------------------- the phone */
function Pad({ code, leave }: { code: string; leave: () => void }) {
  const { state: g, opensAt, gone, lost, refresh } = useLive(code);
  const ins = useSafeAreaInsets();
  const wait = useSeconds(opensAt), left = useSeconds(opensAt + SECONDS * 1000);
  const [mine, setMine] = useState<{ n: number; pick: number } | null>(null);     // shown at once, before the server confirms
  const [late, setLate] = useState<number | null>(null);
  const pick = g ? g.pick ?? (mine?.n === g.n ? mine.pick : null) : null;
  const tap = async (k: number) => {
    if (!g || pick != null) return;
    const n = g.n;
    setMine({ n, pick: k });
    let ok: boolean | null = null;
    for (let i = 0; i < 3 && ok == null; i++) try { ok = await live.answer(code, n, k); } catch {}
    if (ok == null) setMine(null);            // never reached the server: let them tap again
    else if (!ok) setLate(n);
    refresh();
  };
  const mid = (big: string, small?: string, color: string = C.ink) => <View style={s.mid}><Text style={[s.huge, { color }]}>{big}</Text>{!!small && <T mute style={{ textAlign: 'center' }}>{small}</T>}</View>;
  const place = g && g.rank ? `${ordinal(g.rank).toLowerCase()} of ${g.players}, ${g.points!.toLocaleString()} points` : '';
  const crew = g?.teams?.find(t => t.team === g.team), crewLine = crew && g!.teams!.length > 1 ? ` ${crew.team} shift is ${ordinal(crew.rank).toLowerCase()}.` : '';

  let body: React.ReactNode;
  if (gone) body = mid('Game over', 'The instructor closed this game.');
  else if (!g) body = mid('Joining…');
  else if (g.phase === 'removed') body = mid('Removed', WHY.removed);
  else if (g.kind === 'call') body = <CallPad g={g} opensAt={opensAt} submit={async m => { const ok = await live.submit(code, g.n, m); refresh(); return ok; }} />;
  else if (g.phase === 'lobby') body = mid('You’re in!', `Playing as ${g.name}${g.team ? ` for ${g.team} shift` : ''}. Watch the big screen.`, C.ok);
  else if (g.phase === 'done') body = mid(g.rank! <= 10 ? `${ordinal(g.rank!).toLowerCase()} place` : 'Good game!', `${place}.${crewLine}`, g.rank! <= 3 ? C.warn : C.ink);
  else if (g.phase === 'reveal') body = pick == null ? mid('No answer', `It was ${L[g.answer!]}: ${g.choices![g.answer!]}. You’re ${place}.${crewLine}`)
    : g.gained ? mid(`+${g.gained.toLocaleString()}`, `${g.streak! > 1 ? `${g.streak} in a row! ` : ''}You’re ${place}.${crewLine}`, C.ok)
    : mid(late === g.n ? 'Too late' : 'Not this time', `It was ${L[g.answer!]}: ${g.choices![g.answer!]}. You’re ${place}.${crewLine}`, C.bad);
  else if (Date.now() < opensAt) body = mid(String(wait), 'Look at the big screen');
  else if (pick != null) body = mid(L[pick], late === g.n ? 'Time ran out before that one arrived.' : 'Locked in. Waiting for everyone else.', C.blue2);
  else if (left === 0) body = mid('Time’s up');
  else body = <View style={{ flex: 1, gap: 10 }}>{g.choices!.map((c, k) => (
    <Pressable key={k} onPress={() => tap(k)} accessibilityRole="button" accessibilityLabel={`${L[k]}. ${c}`} style={({ pressed }) => [s.pad, pressed && { borderColor: C.blue2 }]}>
      <View style={s.badge}><Text style={s.badgeT}>{L[k]}</Text></View><Text style={s.padT}>{c}</Text>
    </Pressable>))}</View>;

  const over = gone || g?.phase === 'done' || g?.phase === 'removed';
  const open = g?.kind === 'quiz' && g.phase === 'ask' && Date.now() >= opensAt;
  return (
    <View style={[s.fill, { paddingTop: ins.top + 12, paddingBottom: Math.max(ins.bottom, 14), paddingHorizontal: 18 }]}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <T mute>{g && g.kind === 'quiz' && g.n >= 0 && !over ? `${g.n + 1} of ${g.total}` : ' '}</T>
        {open && <Text style={[s.sec, left <= 5 && { color: C.warn }]}>{left}</Text>}
        <Pressable onPress={over ? leave : () => confirm('Leave the game?', 'You can come back in with the same code.', 'Leave', leave)} accessibilityRole="button" style={s.exit}><T mute>{over ? 'Close' : 'Leave'}</T></Pressable>
      </Row>
      {lost && <T style={{ color: C.warn, textAlign: 'center' }}>Reconnecting…</T>}
      {body}
    </View>
  );
}

/* ---------------------------------------------------------------- the big screen */
function Host({ code, qs, leave }: { code: string; qs: LiveQ[]; leave: () => void }) {
  const { state: g, opensAt, gone, lost, refresh } = useLive(code);
  const { width, height } = useWindowDimensions();
  const k = Math.max(0.55, Math.min(2, width / 1280, height / 720));      // everything grows with the projector
  const wait = useSeconds(opensAt), left = useSeconds(opensAt + SECONDS * 1000);
  const [scores, setScores] = useState(-1);                               // the question whose standings are up
  const [failed, setFailed] = useState(false);
  const go = async (n: number, phase: 'ask' | 'reveal' | 'done') => { try { await live.move(code, n, phase); setFailed(false); } catch { setFailed(true); } refresh(); };

  // Shows the answer once everyone is in, or a moment after time runs out.
  const everyone = !!g && g.phase === 'ask' && g.players > 0 && g.answered! >= g.players;
  const n = g?.n ?? -1, asking = g?.phase === 'ask';
  useEffect(() => {
    if (!asking) return;
    const t = setInterval(() => { if (everyone || Date.now() > opensAt + SECONDS * 1000 + 1200) go(n, 'reveal'); }, 500);
    return () => clearInterval(t);
  }, [asking, everyone, n, opensAt]);

  const x = (size: number, more: object = {}) => ({ color: C.ink, fontSize: size * k, lineHeight: size * k * 1.25, fontWeight: '700' as const, ...more });
  const quit = () => confirm('End this game?', 'Everyone will see their final place.', 'End game', async () => { await go(n, 'done'); });
  const top = (right?: React.ReactNode) => (
    <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap', marginBottom: 14 * k }}>
      <Text style={x(20, { color: C.mute })}>Code <Text style={{ color: C.ink }}>{code}</Text></Text>{right}
      <Pressable onPress={quit} accessibilityRole="button" style={s.exit}><Text style={x(16, { color: C.mute })}>End game</Text></Pressable>
    </Row>
  );
  const big = (title: string, press: () => void, off?: boolean) => (
    <Pressable onPress={press} disabled={off} accessibilityRole="button" style={[s.go, { paddingHorizontal: 36 * k, paddingVertical: 14 * k }, off && { opacity: 0.4 }]}><Text style={x(24, { color: '#fff' })}>{title}</Text></Pressable>
  );
  const foot = (main: React.ReactNode, side?: React.ReactNode) => <View style={[s.foot, { paddingTop: 12 * k }]}><View style={{ flex: 1 }}>{side}</View>{main}</View>;
  const last = !!g && g.n + 1 >= g.total;

  let body: React.ReactNode;
  if (gone) body = <View style={s.mid}><Text style={x(36)}>This game has ended.</Text><Btn title="Close" onPress={leave} style={{ marginTop: 20 }} /></View>;
  else if (!g) body = <View style={s.mid}><Text style={x(28)}>Opening…</Text></View>;
  else if (g.phase === 'lobby') body = <>
    <Row style={{ justifyContent: 'flex-end' }}><Pressable onPress={quit} accessibilityRole="button" style={s.exit}><Text style={x(16, { color: C.mute })}>End game</Text></Pressable></Row>
    <View style={{ alignItems: 'center' }}>
      <Text style={x(30)} accessibilityRole="header">{g.title}</Text>
      <Text style={x(22, { color: C.mute, fontWeight: '500', marginTop: 10 * k, textAlign: 'center' })}>In the app, open Class game and enter this code</Text>
      <Text style={{ fontFamily: PIXEL, fontSize: 84 * k, lineHeight: 120 * k, color: C.warn }} accessibilityLabel={`Code ${code.split('').join(' ')}`}>{code}</Text>
    </View>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={s.names}>
      {[...g.list!].sort((a, b) => a.seat - b.seat).map(p => (
        <Pressable key={p.seat} onPress={() => confirm(`Remove ${p.name}?`, 'They can’t rejoin this game.', 'Remove', () => { live.remove(code, p.seat).catch(() => setFailed(true)).then(refresh); })}
          accessibilityRole="button" accessibilityLabel={`${p.name}. Remove`} style={[s.seat, p.team && { borderColor: TINT[p.team] }]}><Text style={x(22)}>{p.name}{p.team ? <Text style={{ color: TINT[p.team] }}>  {p.team}</Text> : null}</Text></Pressable>))}
    </ScrollView>
    {foot(big('Start', () => go(0, 'ask'), !g.players), <Text style={x(20, { color: C.mute })}>{g.players ? `${g.players} in. Click a name to remove it.` : 'Waiting for the first player…'}</Text>)}
  </>;
  else if (g.phase === 'done') {
    const hard = (g.missed || []).map(m => ({ ...m, q: qs[m.n] })).filter(m => m.q && m.right < g.players).sort((a, b) => a.right - b.right).slice(0, 3);
    body = <ScrollView style={{ flex: 1 }}>
      <Text style={{ fontFamily: PIXEL, fontSize: 34 * k, lineHeight: 50 * k, color: C.bad, textAlign: 'center', marginVertical: 16 * k }} accessibilityRole="header">FINAL SCORES</Text>
      {!!g.teams?.length && <Crews teams={g.teams} k={k} final />}
      <Standings list={g.list!.slice(0, 10)} k={k} />
      {hard.length > 0 && <View style={{ marginTop: 28 * k, maxWidth: 900 * k, width: '100%', alignSelf: 'center' }}>
        <Text style={x(22)}>Worth going over again</Text>
        {hard.map(m => <Text key={m.n} style={x(18, { fontWeight: '500', marginTop: 8 * k })}><Text style={{ color: C.warn }}>{m.right} of {g.players} right  </Text>{m.q.stem} <Text style={{ color: C.ok }}>{m.q.choices[m.q.answer]}</Text></Text>)}
      </View>}
      <View style={{ alignItems: 'center', marginVertical: 24 * k }}>{big('Close', leave)}</View>
    </ScrollView>;
  } else if (g.phase === 'reveal' && scores === g.n) body = <>
    {top(<Text style={x(20, { color: C.mute })}>{g.n + 1} of {g.total}</Text>)}
    <Text style={{ fontFamily: PIXEL, fontSize: 30 * k, lineHeight: 46 * k, color: C.bad, textAlign: 'center', marginBottom: 12 * k }} accessibilityRole="header">TOP FIVE</Text>
    <ScrollView style={{ flex: 1 }}><Standings list={g.list!.slice(0, 5)} k={k} />{!!g.teams?.length && <Crews teams={g.teams} k={k} />}</ScrollView>
    {foot(big('Next question', () => go(g.n + 1, 'ask')))}
  </>;
  else if (g.phase === 'ask' && Date.now() < opensAt) body = <>
    {top()}<View style={s.mid}><Text style={x(30, { color: C.mute })}>Question {g.n + 1} of {g.total}</Text><Text style={x(140)}>{wait}</Text></View>
  </>;
  else {
    const q = qs[g.n], shown = g.phase === 'reveal';
    body = <>
      {top(<Text style={x(20, { color: C.mute })}>{g.n + 1} of {g.total}</Text>)}
      <ScrollView style={{ flex: 1 }}>
        <Row style={{ flexWrap: 'nowrap', gap: 24 * k }}>
          <Text style={x(32, { flex: 1 })} accessibilityRole="header">{q.stem}</Text>
          {!shown && <Text style={x(56, { color: left <= 5 ? C.warn : C.ink, minWidth: 80 * k, textAlign: 'right' })}>{left}</Text>}
        </Row>
        {q.strip && <View style={{ width: '100%', maxWidth: 1150 * k, alignSelf: 'center' }}><Tracing key={g.n} xml={q.strip} sweep /></View>}
        <View style={[s.grid, { gap: 14 * k, marginTop: 10 * k }]}>
          {q.choices.map((c, i) => {
            const good = shown && i === q.answer;
            return (
              <View key={i} style={[s.opt, { padding: 14 * k, minHeight: 78 * k }, good && { borderColor: C.ok }, shown && !good && { opacity: 0.45 }]}>
                <View style={[s.badge, { width: 46 * k, height: 46 * k }, good && { backgroundColor: C.ok }]}><Text style={x(24, { color: good ? C.bg : '#fff' })}>{good ? '✓' : L[i]}</Text></View>
                <Text style={x(24, { flex: 1 })}>{c}</Text>
                {shown && g.picks && <Text style={x(24)}>{g.picks[i]}</Text>}
              </View>
            );
          })}
        </View>
      </ScrollView>
      {shown
        ? foot(big(last ? 'Final scores' : 'Scores', () => last ? go(g.n, 'done') : setScores(g.n)), <Text style={x(20, { fontWeight: '500', paddingRight: 20 })}>{q.rationale}</Text>)
        : foot(big('Show answer', () => go(g.n, 'reveal')), <Text style={x(22, { color: C.mute })}>{g.answered} of {g.players} answered</Text>)}
    </>;
  }
  return (
    <View style={[s.fill, { padding: 28 * k }]}>
      {(lost || failed) && <Text style={x(18, { color: C.warn, textAlign: 'center' })}>Trouble connecting. Trying again…</Text>}
      {body}
    </View>
  );
}

function Crews({ teams, k, final }: { teams: Team[]; k: number; final?: boolean }) {
  const lead = teams.filter(t => t.rank === 1), top = Math.max(1, teams[0].points), who = lead.map(t => `${t.team} shift`).join(' and ');
  return (
    <View style={{ maxWidth: 900 * k, width: '100%', alignSelf: 'center', marginVertical: (final ? 18 : 10) * k }}>
      <Text style={{ color: C.ink, fontSize: 24 * k, lineHeight: 32 * k, fontWeight: '800' }}>{lead.length > 1 ? `${who} are tied` : final ? `${who} wins` : `${who} is ahead`}</Text>
      {teams.map(t => (
        <View key={t.team} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 * k, marginTop: 8 * k }}>
          <Text style={{ color: TINT[t.team], fontSize: 28 * k, lineHeight: 36 * k, fontWeight: '800', width: 30 * k }}>{t.team}</Text>
          <View style={{ flex: 1, height: 22 * k, borderRadius: 6, backgroundColor: C.panel2 }}><View style={{ height: '100%', borderRadius: 6, backgroundColor: TINT[t.team], width: `${t.points / top * 100}%` }} /></View>
          <Text style={{ color: C.ink, fontSize: 22 * k, lineHeight: 30 * k, fontWeight: '700', width: 90 * k, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{t.points.toLocaleString()}</Text>
        </View>
      ))}
      {final && <Text style={{ color: C.mute, fontSize: 16 * k, lineHeight: 22 * k, marginTop: 8 * k }}>Average points per player, so every shift has a fair shot.</Text>}
    </View>
  );
}

const MEDAL = [C.warn, C.silver, '#e08a4f'];
function Standings({ list, k }: { list: Seat[]; k: number }) {
  return (
    <View style={{ maxWidth: 900 * k, width: '100%', alignSelf: 'center' }}>
      {list.map(p => {
        const t = { color: MEDAL[p.rank - 1] || C.blue2, fontSize: 28 * k, lineHeight: 38 * k, fontWeight: '800' as const };
        return (
          <View key={p.seat} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 * k, borderBottomWidth: 1, borderBottomColor: C.line }}>
            <Text style={[t, { width: 90 * k }]}>{ordinal(p.rank).toLowerCase()}</Text>
            <Text style={[t, { flex: 1 }]} numberOfLines={1}>{p.name}{p.team ? <Text style={{ color: TINT[p.team] }}>  {p.team}</Text> : null}</Text>
            <Text style={[t, { fontVariant: ['tabular-nums'] }]}>{p.points.toLocaleString()}</Text>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  mid: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  huge: { fontSize: 52, lineHeight: 62, fontWeight: '800', textAlign: 'center' },
  sec: { color: C.ink, fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  exit: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  input: { minHeight: 50, borderWidth: 2, borderColor: C.line, borderRadius: 10, paddingHorizontal: 12, color: C.ink, fontSize: 18, marginTop: 6 },
  code: { fontSize: 32, fontWeight: '800', letterSpacing: 8, textAlign: 'center', minHeight: 64 },
  pad: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 2, borderColor: C.line, borderRadius: 14, backgroundColor: C.panel2, paddingHorizontal: 16 },
  padT: { color: C.ink, fontSize: 19, lineHeight: 25, fontWeight: '700', flex: 1 },
  badge: { width: 48, height: 48, borderRadius: 10, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  badgeT: { color: '#fff', fontSize: 24, fontWeight: '800' },
  names: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, paddingVertical: 16 },
  shift: { flex: 1, alignItems: 'center', paddingVertical: 10, borderWidth: 2, borderColor: C.line, borderRadius: 12, backgroundColor: C.panel2 },
  seat: { borderWidth: 2, borderColor: 'transparent', backgroundColor: C.panel2, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
  go: { backgroundColor: C.blue, borderRadius: 12 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  opt: { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 2, borderColor: C.line, borderRadius: 14, backgroundColor: C.panel2 },
});
