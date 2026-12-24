// Run the Call on the big screen: the scene, and one patient per crew getting better or worse.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { C } from '../theme';
import { LiveState, useSeconds } from '../live';
import { assign, band, Call, CALLS, Crew, crewName, crewOf, mark, ROLE, ROLES, resolve, rightCount, rolesOf, Shared, START, vitals, Vitals, winners } from './engine';

const STATE = [{ t: 'Doing well', c: C.ok }, { t: 'Serious', c: C.warn }, { t: 'Critical', c: C.bad }];
export const SHIFT_TINT: Record<string, string> = { A: C.bad, B: C.blue2, C: C.ok, all: C.silver };

export interface Actions {
  share: (n: number, phase: 'ask' | 'reveal' | 'done', shared: Shared) => Promise<void>;
  role: (seat: number, role: string) => Promise<void>;
  end: () => void;                                  // asks first, then closes the game for everyone
  leave: () => void;
}

// k scales everything with the projector. `calls` is what the host can pick from.
export function CallBoard({ g, opensAt, k, code, calls, act }: { g: LiveState; opensAt: number; k: number; code: string; calls: Call[]; act: Actions }) {
  const sh = g.shared as Shared | null, list = g.list || [];
  const [secs, setSecs] = useState(sh?.secs || 60);
  const [review, setReview] = useState(-1);         // the step whose answers are up
  const [busy, setBusy] = useState(false);
  const small = useWindowDimensions().width < 700;  // hosting from a phone: stack instead of side by side
  const left = useSeconds(opensAt + (sh?.secs || 0) * 1000);
  const call = sh && CALLS.find(c => c.id === sh.call);
  const x = (size: number, more: object = {}) => ({ color: C.ink, fontSize: size * k, lineHeight: size * k * 1.28, fontWeight: '700' as const, ...more });
  const once = async (f: () => Promise<void>) => { if (busy) return; setBusy(true); try { await f(); } finally { setBusy(false); } };

  const seat = (turn?: number) => Promise.all([...assign(list, turn)].filter(([n, r]) => list.find(p => p.seat === n)!.role !== r).map(([n, r]) => act.role(n, r)));
  const pick = (c: Call) => once(async () => {
    const played = sh?.played || [];
    await seat(played.length);
    const ids = [...new Set(list.map(crewOf))].sort();
    await act.share(g.n + 1, 'reveal', { stage: 'brief', call: c.id, beat: 0, secs, crews: ids.map(id => ({ id, health: START, log: [] })), played: [...played, c.id], wins: sh?.wins || {} });
  });
  const ask = (beat: number) => once(async () => { await seat(); await act.share(g.n + 1, 'ask', { ...sh!, stage: 'beat', beat }); });
  const reveal = () => once(async () => { await act.share(g.n, 'reveal', { ...sh!, crews: sh!.crews.map(c => resolve(c, call!.beats[sh!.beat], list)) }); });
  const finish = () => once(async () => {
    const wins = { ...sh!.wins };
    if (sh!.crews.length > 1) for (const id of winners(sh!.crews)) wins[id] = (wins[id] || 0) + 1;
    await act.share(g.n, 'reveal', { ...sh!, stage: 'end', wins });
  });

  // Reveals once every job holder has decided, or shortly after time runs out so late phones can send what they have.
  const asking = g.phase === 'ask' && !!call, inPlay = list.filter(p => rolesOf(p.role).length && sh?.crews.some(c => c.id === crewOf(p)));
  const everyone = inPlay.length > 0 && inPlay.every(p => p.move != null);
  const now = useRef(reveal); now.current = reveal;
  useEffect(() => {
    if (!asking) return;
    const t = setInterval(() => { if (everyone || Date.now() > opensAt + sh!.secs * 1000 + 2500) now.current(); }, 500);
    return () => clearInterval(t);
  }, [asking, everyone, opensAt, g.n]);

  const btn = (title: string, press: () => void, off?: boolean) => (
    <Pressable onPress={press} disabled={off || busy} accessibilityRole="button" style={[s.go, { paddingHorizontal: 32 * k, paddingVertical: 13 * k }, (off || busy) && { opacity: 0.4 }]}><Text style={x(23, { color: '#fff' })}>{title}</Text></Pressable>
  );
  const chip = (on: boolean, text: string, press: () => void) => (
    <Pressable key={text} onPress={press} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[s.chip, { paddingHorizontal: 14 * k }, on && { borderColor: C.blue2, backgroundColor: C.blue + '44' }]}><Text style={x(17)}>{text}</Text></Pressable>
  );
  const top = (mid: string, right?: React.ReactNode) => (
    <View style={[s.row, { justifyContent: 'space-between', marginBottom: 12 * k }]}>
      <Text style={x(20, { color: C.mute })}>Code <Text style={{ color: C.ink }}>{code}</Text></Text>
      <Text style={x(20, { color: C.mute, flexShrink: 1, textAlign: 'center' })} numberOfLines={1}>{mid}</Text>
      {right || <Pressable onPress={act.end} accessibilityRole="button" style={s.exit}><Text style={x(17, { color: C.mute })}>End game</Text></Pressable>}
    </View>
  );
  const foot = (main: React.ReactNode, note?: string) => <View style={[s.row, { gap: 16 * k, paddingTop: 12 * k }]}><Text style={x(19, { color: C.mute, flex: 1, fontWeight: '500' })}>{note}</Text>{main}</View>;
  const crews = sh?.crews || [];
  const panels = (body: (c: Crew) => React.ReactNode) => (
    <View style={[s.row, { gap: 16 * k, alignItems: 'stretch', marginTop: 16 * k }]}>
      {crews.map(c => <View key={c.id} style={[s.panel, { padding: 16 * k, borderColor: SHIFT_TINT[c.id] + '88' }]}>{body(c)}</View>)}
    </View>
  );
  const patient = (c: Crew, extra?: React.ReactNode) => {
    const st = STATE[band(c.health)];
    return <>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <Text style={x(24, { color: SHIFT_TINT[c.id], fontWeight: '800' })}>{crewName(c.id)}</Text>
        <Text style={x(20, { color: st.c })}>{st.t}</Text>
      </View>
      <View style={{ height: 14 * k, borderRadius: 7 * k, backgroundColor: C.line, marginVertical: 10 * k, overflow: 'hidden' }} accessibilityLabel={`Patient condition ${c.health} of 100`}>
        <View style={{ width: `${Math.max(2, c.health)}%`, height: '100%', backgroundColor: st.c }} />
      </View>
      <Monitor v={vitals(call!, sh!.beat, c)} k={k} narrow={crews.length > 2} />
      {extra}
    </>;
  };
  const Box = small ? View : ScrollView;
  const menu = () => (
    <Box style={!small && { flex: 1 }}>
      <View style={[s.row, { gap: 10 * k, marginBottom: 12 * k, flexWrap: 'wrap' }]}>
        <Text style={x(19, { color: C.mute })}>Time for each decision</Text>
        {[45, 60, 90].map(n => chip(secs === n, `${n} seconds`, () => setSecs(n)))}
      </View>
      {calls.map(c => (
        <Pressable key={c.id} onPress={() => pick(c)} disabled={!list.length || busy} accessibilityRole="button" style={({ pressed }) => [s.call, { padding: 14 * k, marginBottom: 10 * k }, pressed && { borderColor: C.blue2 }, (!list.length || busy) && { opacity: 0.5 }]}>
          <Text style={x(24, { flex: 1 })}>{c.title}<Text style={{ color: C.mute, fontWeight: '500', fontSize: 19 * k }}>{`   ${c.dispatch}`}</Text></Text>
          <Text style={x(17, { color: C.mute })}>{sh?.played.includes(c.id) ? 'Played' : c.level === 'AEMT' ? 'Advanced EMT' : 'EMT'}</Text>
        </Pressable>
      ))}
    </Box>
  );

  if (g.phase === 'lobby' || !sh) return <>
    <View style={[s.row, { justifyContent: 'space-between' }]}>
      <Text style={x(32, { fontWeight: '800' })} accessibilityRole="header">Run the Call</Text>
      <Pressable onPress={act.end} accessibilityRole="button" style={s.exit}><Text style={x(17, { color: C.mute })}>End game</Text></Pressable>
    </View>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={small ? { gap: 24 * k } : { flex: 1, flexDirection: 'row', gap: 36 * k, marginTop: 12 * k }}>
      <View style={!small && { flex: 1 }}>
        <Text style={x(21, { color: C.mute, fontWeight: '500' })}>In the app, open Class game and enter</Text>
        <Text style={x(80, { color: C.warn, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: 6 * k })} accessibilityLabel={`Code ${code.split('').join(' ')}`}>{code}</Text>
        <Text style={x(19, { color: C.mute, marginBottom: 8 * k })}>{list.length ? `${list.length} here` : 'Waiting for the first person…'}</Text>
        <Box style={!small && { flex: 1 }}>{[...new Set(list.map(crewOf))].sort().map(id => (
          <Text key={id} style={x(21, { marginBottom: 6 * k, fontWeight: '500' })}><Text style={{ color: SHIFT_TINT[id], fontWeight: '800' }}>{crewName(id)}  </Text>{list.filter(p => crewOf(p) === id).map(p => p.name).join(', ')}</Text>))}
        </Box>
      </View>
      <View style={!small && { flex: 1.2 }}><Text style={x(24, { marginBottom: 10 * k })}>Pick a call to start</Text>{menu()}</View>
    </ScrollView>
  </>;
  if (!call) return <View style={s.mid}><Text style={x(28)}>This call isn’t in this version of the app.</Text>{btn('End game', act.end)}</View>;

  if (sh.stage === 'end') {
    const win = winners(crews), many = crews.length > 1, done = g.phase === 'done', series = Object.values(sh.wins).some(n => n! > 1) || sh.played.length > 1;
    return <>
      {top(call.title, done ? <View /> : undefined)}
      <ScrollView style={{ flex: 1 }}>
        <Text style={x(40, { textAlign: 'center', fontWeight: '800' })} accessibilityRole="header">{many ? win.length > 1 ? `${win.map(crewName).join(' and ')} tied` : `${crewName(win[0])} wins the call` : 'Call complete'}</Text>
        {panels(c => patient(c, <>
          <Text style={x(21, { marginTop: 12 * k, fontWeight: '500' })}>{call.beats[call.beats.length - 1].ends[band(c.health)].text}</Text>
          <Text style={x(18, { color: C.mute, marginTop: 8 * k, fontWeight: '500' })}>{`${rightCount(call, c)} of ${call.beats.length * 4} decisions right. Patient at ${c.health} out of 100.`}</Text>
          {many && series && <Text style={x(18, { color: C.mute, fontWeight: '500' })}>{`Calls won: ${sh.wins[c.id] || 0}`}</Text>}
        </>))}
        {!done && <View style={{ marginTop: 24 * k }}><Text style={x(24, { marginBottom: 10 * k })}>Run another? Everyone gets a new job.</Text>{menu()}</View>}
      </ScrollView>
      {done && foot(btn('Close', act.leave))}
    </>;
  }
  if (sh.stage === 'brief') return <>
    {top(call.title)}
    <ScrollView style={{ flex: 1 }}>
      <Text style={x(22, { color: C.mute })}>Dispatch</Text>
      <Text style={x(40, { fontWeight: '800' })} accessibilityRole="header">{call.dispatch}</Text>
      <Text style={x(24, { fontWeight: '500', marginTop: 8 * k })}>Each phone knows something the rest of the crew doesn’t. Say it out loud, then decide.</Text>
      {panels(c => <>
        <Text style={x(24, { color: SHIFT_TINT[c.id], fontWeight: '800', marginBottom: 6 * k })}>{crewName(c.id)}</Text>
        {ROLES.map(r => <Text key={r} style={x(21, { marginTop: 6 * k, fontWeight: '500' })}><Text style={{ color: ROLE[r].tint, fontWeight: '800' }}>{ROLE[r].name}  </Text>{list.filter(p => crewOf(p) === c.id && rolesOf(p.role).includes(r)).map(p => p.name).join(', ')}</Text>)}
      </>)}
    </ScrollView>
    {foot(btn('Go', () => ask(0)))}
  </>;

  const b = call.beats[sh.beat], last = sh.beat + 1 === call.beats.length;
  if (g.phase === 'ask') return <>
    {top(`${call.title}: ${b.title}`, <Text style={x(48, { color: left <= 10 ? C.warn : C.ink, minWidth: 80 * k, textAlign: 'right', fontVariant: ['tabular-nums'] })}>{left}</Text>)}
    <ScrollView style={{ flex: 1 }}>
      <Text style={x(18, { color: C.mute })}>{call.patient}</Text>
      <Text style={x(32)} accessibilityRole="header">{b.scene}</Text>
      {panels(c => patient(c, <View style={[s.row, { gap: 8 * k, marginTop: 12 * k, flexWrap: 'wrap' }]}>
        {ROLES.map(r => {
          const who = inPlay.filter(p => crewOf(p) === c.id && rolesOf(p.role).includes(r)), ok = who.length > 0 && who.every(p => p.move != null);
          return <View key={r} style={[s.tag, { paddingHorizontal: 10 * k, borderColor: ok ? ROLE[r].tint : C.line }]}><Text style={x(16, { color: ok ? ROLE[r].tint : C.mute })}>{ok ? '✓ ' : ''}{ROLE[r].name}</Text></View>;
        })}
      </View>))}
    </ScrollView>
    {foot(btn('Show what happens', reveal), 'Talk to your crew. A ? on the monitor means someone has to say it out loud.')}
  </>;
  if (review !== g.n) return <>
    {top(`${call.title}: ${b.title}`)}
    <ScrollView style={{ flex: 1 }}>
      <Text style={x(32)} accessibilityRole="header">What happened</Text>
      {panels(c => patient(c, <Text style={x(24, { marginTop: 14 * k })}>{b.ends[band(c.health)].text}</Text>))}
    </ScrollView>
    {foot(btn('Go over it', () => setReview(g.n)))}
  </>;
  return <>
    {top(`${call.title}: ${b.title}`)}
    <ScrollView style={{ flex: 1 }}>
      {ROLES.map((r, i) => {
        const j = b.jobs[r];
        return (
          <View key={r} style={[s.row, s.line, { gap: 18 * k, paddingVertical: 12 * k, alignItems: 'flex-start' }]}>
            <Text style={x(21, { color: ROLE[r].tint, width: 105 * k, fontWeight: '800' })}>{ROLE[r].name}</Text>
            <View style={{ flex: 1 }}>
              <Text style={x(18, { color: C.mute, fontWeight: '500' })}>{j.ask}</Text>
              <Text style={x(23)}>{j.choices[j.marks.indexOf('right')]}</Text>
              <Text style={x(19, { fontWeight: '500', marginTop: 2 * k })}>{j.why}</Text>
            </View>
            {crews.map(c => { const ok = mark(j, c.log[sh.beat]?.[i] ?? null) === 'right'; return (
              <Text key={c.id} style={x(23, { color: ok ? C.ok : C.bad, width: 58 * k, textAlign: 'right' })} accessibilityLabel={`${crewName(c.id)} ${ok ? 'right' : 'missed it'}`}>{c.id === 'all' ? '' : c.id + ' '}{ok ? '✓' : '✗'}</Text>); })}
          </View>
        );
      })}
    </ScrollView>
    {foot(last ? btn('Final result', finish) : btn('Keep going', () => ask(sh.beat + 1)))}
  </>;
}

function Monitor({ v: [hr, bp, rr, o2], k, narrow }: { v: Vitals; k: number; narrow: boolean }) {
  const cell = (label: string, val: string | number | null, color: string) => (
    <View style={{ minWidth: (narrow ? 72 : 96) * k }}>
      <Text style={{ color: C.mute, fontSize: 14 * k, lineHeight: 18 * k, fontWeight: '600' }}>{label}</Text>
      <Text style={{ color: val == null ? C.warn : color, fontSize: (narrow ? 25 : 34) * k, lineHeight: (narrow ? 32 : 42) * k, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{val ?? '?'}</Text>
    </View>
  );
  return (
    <View style={{ backgroundColor: '#05070a', borderRadius: 10, padding: 10 * k }}>
      <Trace hr={hr} h={52 * k} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 * k, marginTop: 6 * k }}>{cell('Pulse', hr, C.ok)}{cell('Pressure', bp, C.ink)}{cell('Breaths', rr, '#f0d68a')}{cell('SpO2', o2 == null ? null : `${o2}%`, C.blue2)}</View>
    </View>
  );
}

// A heartbeat line that scrolls at the patient's real rate. Decoration only: not a rhythm to read.
function Trace({ hr, h }: { hr: number | null; h: number }) {
  const [w, setW] = useState(0);
  const slide = useRef(new Animated.Value(0)).current;
  const [still, setStill] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {}); }, []);
  const gap = hr ? 60 / hr * h * 2.4 : 0;
  useEffect(() => {
    slide.setValue(0);
    if (!hr || still || !w) return;
    const a = Animated.loop(Animated.timing(slide, { toValue: -gap, duration: 60000 / hr, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
    a.start();
    return () => a.stop();
  }, [hr, gap, still, w]);
  let d = `M0 ${h * 0.65}`;
  if (hr && w) for (let x = 0; x < w + gap; x += gap) {
    const p = (dx: number, y: number) => ` L${(x + dx * h).toFixed(1)} ${(h * y).toFixed(1)}`;
    d += p(0.1, 0.65) + p(0.18, 0.55) + p(0.26, 0.65) + p(0.36, 0.65) + p(0.4, 0.72) + p(0.46, 0.08) + p(0.53, 0.9) + p(0.58, 0.65) + p(0.74, 0.65) + p(0.86, 0.48) + p(0.98, 0.65);
  }
  return (
    <View style={{ height: h, overflow: 'hidden' }} onLayout={e => setW(e.nativeEvent.layout.width)} importantForAccessibility="no-hide-descendants" aria-hidden>
      {hr && w ? <Animated.View style={{ width: w + gap * 2, height: h, transform: [{ translateX: slide }] }}><Svg width={w + gap * 2} height={h}><Path d={d} stroke={C.ok} strokeWidth={Math.max(1.5, h / 22)} fill="none" strokeLinejoin="round" /></Svg></Animated.View>
        : <View style={{ position: 'absolute', left: 0, right: 0, top: h * 0.65, borderTopWidth: 2, borderColor: C.line }} />}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  mid: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
  exit: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  go: { backgroundColor: C.blue, borderRadius: 12 },
  chip: { borderWidth: 2, borderColor: C.line, borderRadius: 99, minHeight: 44, justifyContent: 'center' },
  call: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderColor: C.line, borderRadius: 12, backgroundColor: C.panel2 },
  panel: { flex: 1, borderWidth: 2, borderRadius: 14, backgroundColor: C.panel },
  tag: { borderWidth: 2, borderRadius: 8, paddingVertical: 2 },
  line: { borderBottomWidth: 1, borderBottomColor: C.line },
});
