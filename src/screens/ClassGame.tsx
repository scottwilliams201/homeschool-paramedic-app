// Class games: joining on a phone, and what an instructor can put on the big screen.
// Nobody races or gets ranked in class: see Class games in the README before adding anything here.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../theme';
import { Btn, Card, H1, H2, Row, Screen, T } from '../ui';
import { GAMES } from '../games';
import { deal, GameQ } from '../games/engine';
import { live, Shift, useLive } from '../live';
import { applyLevel, Level } from '../bank';
import { useAccount } from '../account';
import { confirm } from '../dialog';
import { Chip } from './Home';
import { CallItOut } from './CallItOut';
import { CallHost } from '../calls/CallHost';
import { CallPad } from '../calls/CallPad';
import { CALLS, callsFor } from '../calls/engine';

const OFFLINE = 'Could not connect. Check your internet connection and try again.';
const WHY = { code: 'That code didn’t work. Check the big screen.', host: 'You’re hosting this game. To play too, sign in on your phone with a different email.', full: 'This game is full.', removed: 'The instructor removed you from this game.', name: 'Enter a name with at least one letter.' };

export function ClassGame({ close }: { close: () => void }) {
  const { instructor, name, level } = useAccount();
  const [joined, setJoined] = useState<string | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [aloud, setAloud] = useState<{ title: string; qs: GameQ[] } | null>(null);
  const [resume, setResume] = useState<{ code: string; title: string } | null>(null);
  const [code, setCode] = useState('');
  const [as, setAs] = useState(() => { const w = name.trim().split(/\s+/); return (w[0] + (w.length > 1 ? ` ${w[w.length - 1][0].toUpperCase()}.` : '')).slice(0, 16); });
  const [shift, setShift] = useState<Shift | null>(null);
  const [askShift, setAskShift] = useState(false);
  const [byShift, setByShift] = useState(true);
  const [lv, setLv] = useState<Level>(level);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (instructor && !room) live.hosting().then(h => setResume(h?.kind === 'call' ? h : null)).catch(() => {}); }, [instructor, room]);

  if (joined) return <Pad code={joined} leave={() => setJoined(null)} />;
  if (room) return <CallHost code={room} calls={callsFor(lv)} leave={() => { setResume(null); setRoom(null); }} />;
  if (aloud) return <CallItOut {...aloud} close={() => setAloud(null)} />;

  const run = async (f: () => Promise<string | null>) => {
    setBusy(true); setErr('');
    try { const e = await f(); if (e) setErr(e); } catch { setErr(OFFLINE); }
    setBusy(false);
  };
  // The class may be at a different level from the instructor's own setting.
  const atLevel = <R,>(f: () => R): R => { applyLevel(lv); try { return f(); } finally { applyLevel(level); } };
  const join = () => run(async () => { const why = await live.join(code, as, shift); if (why === 'team') { setAskShift(true); return null; } if (why) return WHY[why]; setJoined(code); return null; });
  const hostCall = () => run(async () => { setRoom(await live.open('call', 'Run the Call', byShift, null)); return null; });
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
          <H2>Lead the class</H2>
          <T mute>Open this on the computer you’ll project from.</T>
          <Row style={{ gap: 8, marginTop: 12 }}>{(['EMT', 'AEMT', 'Paramedic'] as Level[]).map(l => <Chip key={l} on={lv === l} text={l === 'AEMT' ? 'Advanced EMT' : l} onPress={() => setLv(l)} />)}</Row>
          {CALLS.length > 0 && <>
            <T style={{ marginTop: 18, fontWeight: '700' }}>Run the Call</T>
            <T mute small>The class saves one patient together. With shifts, each one works part of the call and hands the patient to the next.</T>
            {resume && <Btn title={`Go back to your game (${resume.code})`} onPress={() => setRoom(resume.code)} style={{ marginTop: 10 }} />}
            <Row style={{ gap: 8, marginTop: 10 }}><Chip on={byShift} text="A, B and C shift" onPress={() => setByShift(true)} /><Chip on={!byShift} text="One crew" onPress={() => setByShift(false)} /></Row>
            <Btn kind={resume ? 'sec' : undefined} title={resume ? 'Start a new game' : 'Start Run the Call'} disabled={busy} onPress={hostCall} style={{ marginTop: 10 }} />
          </>}
          <T style={{ marginTop: 18, fontWeight: '700' }}>Call it out</T>
          <T mute small>Put questions on the big screen and let the class answer out loud. No phones needed.</T>
          {atLevel(() => GAMES.filter(g => g.pool().length)).map(g => <Btn key={g.id} kind="sec" title={g.title} onPress={() => setAloud({ title: g.title, qs: atLevel(() => deal(g, Infinity)) })} style={{ marginTop: 8 }} />)}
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
  const mid = (big: string, small?: string) => <View style={s.mid}><Text style={s.huge}>{big}</Text>{!!small && <T mute style={{ textAlign: 'center' }}>{small}</T>}</View>;
  const over = gone || g?.phase === 'done' || g?.phase === 'removed';
  return (
    <View style={[s.fill, { paddingTop: ins.top + 12, paddingBottom: Math.max(ins.bottom, 14), paddingHorizontal: 18 }]}>
      <Pressable onPress={over ? leave : () => confirm('Leave the game?', 'You can come back in with the same code.', 'Leave', leave)} accessibilityRole="button" style={s.exit}><T mute>{over ? 'Close' : 'Leave'}</T></Pressable>
      {lost && <T style={{ color: C.warn, textAlign: 'center' }}>Reconnecting…</T>}
      {gone ? mid('Game over', 'The instructor closed this game.') : !g ? mid('Joining…') : g.phase === 'removed' ? mid('Removed', WHY.removed)
        : g.kind !== 'call' ? mid('Update needed', 'This game is newer than your app. Update the app, then join again with the same code.')
        : <CallPad g={g} opensAt={opensAt} submit={async m => { const ok = await live.submit(code, g.n, m); refresh(); return ok; }} />}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  mid: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  huge: { color: C.ink, fontSize: 42, lineHeight: 52, fontWeight: '800', textAlign: 'center' },
  exit: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-end' },
  input: { minHeight: 50, borderWidth: 2, borderColor: C.line, borderRadius: 10, paddingHorizontal: 12, color: C.ink, fontSize: 18, marginTop: 6 },
  code: { fontSize: 32, fontWeight: '800', letterSpacing: 8, textAlign: 'center', minHeight: 64 },
  shift: { flex: 1, alignItems: 'center', paddingVertical: 10, borderWidth: 2, borderColor: C.line, borderRadius: 12, backgroundColor: C.panel2 },
});
