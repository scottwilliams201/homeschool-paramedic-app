// Run the Call on the big screen: the scene, whose turn it is, and one patient getting better or worse.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { C } from '../theme';
import { LiveState, Seat, useSeconds } from '../live';
import { assign, band, Call, CALLS, cover, CrewId, crewName, crewOf, mark, onDuty, ROLE, ROLES, resolve, rolesOf, Shared, START, turnsFor, vitals, Vitals } from './engine';

const STATE = [{ t: 'Doing well', c: C.ok }, { t: 'Serious', c: C.warn }, { t: 'Critical', c: C.bad }];
export const SHIFT_TINT: Record<string, string> = { A: C.bad, B: C.blue2, C: C.ok, all: C.silver };

export interface Actions {
  share: (n: number, phase: 'ask' | 'reveal' | 'done', shared: Shared) => Promise<void>;
  role: (seat: number, role: string) => Promise<void>;
  remove: (p: Seat) => void;                        // asks first
  end: () => void;                                  // asks first, then closes the game for everyone
  leave: () => void;
}

// k scales everything with the projector. `calls` is what the host can pick from.
export function CallBoard({ g, opensAt, k, code, calls, act }: { g: LiveState; opensAt: number; k: number; code: string; calls: Call[]; act: Actions }) {
  const sh = g.shared as Shared | null, list = g.list || [];
  const [secs, setSecs] = useState(sh?.secs || 60);
  const [review, setReview] = useState(-1);         // the beat being gone over after the call
  const [busy, setBusy] = useState(false);
  const small = useWindowDimensions().width < 700;  // hosting from a phone: stack instead of side by side
  const left = useSeconds(opensAt + (sh?.secs || 0) * 1000);
  const call = sh && CALLS.find(c => c.id === sh.call);
  const x = (size: number, more: object = {}) => ({ color: C.ink, fontSize: size * k, lineHeight: size * k * 1.28, fontWeight: '700' as const, ...more });
  const once = async (f: () => Promise<void>) => { if (busy) return; setBusy(true); try { await f(); } finally { setBusy(false); } };

  const here = [...new Set(list.map(crewOf))].sort();
  const seat = (turn?: number) => Promise.all([...assign(list, turn)].filter(([n, r]) => list.find(p => p.seat === n)!.role !== r).map(([n, r]) => act.role(n, r)));
  const pick = (c: Call) => once(async () => {
    const played = sh?.played || [];
    setReview(-1);
    await seat(played.length);
    await act.share(g.n + 1, 'reveal', { stage: 'brief', call: c.id, beat: 0, secs, turns: turnsFor(c.beats.length, here, played.length), health: START, log: [], played: [...played, c.id] });
  });
  const ask = (beat: number) => once(async () => {
    await seat();
    await act.share(g.n + 1, 'ask', { ...sh!, stage: 'beat', beat, turns: sh!.turns.map((t, i) => i === beat ? cover(t, here) : t) });
  });
  const reveal = () => once(async () => { await act.share(g.n, 'reveal', resolve(sh!, call!.beats[sh!.beat], list)); });
  const stage = (to: 'handoff' | 'end') => once(async () => { await act.share(g.n, 'reveal', { ...sh!, stage: to }); });

  // Reveals once everyone on duty has decided, or shortly after time runs out so late phones can send what they have.
  const turn = sh?.turns[sh.beat] ?? 'all';
  const asking = g.phase === 'ask' && !!call, inPlay = list.filter(p => rolesOf(p.role).length && onDuty(turn, p));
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
  // Who has had the patient, who has it now, and who is next. `at` is the beat being worked.
  const relay = (at: number) => sh!.turns.some(t => t !== 'all') && (
    <View style={[s.row, { gap: 10 * k, marginBottom: 14 * k }]}>{sh!.turns.map((t, i) => {
      const on = i === at;
      return (
        <View key={i} style={[s.leg, { paddingHorizontal: 14 * k, paddingVertical: 8 * k }, on && { borderColor: SHIFT_TINT[t], backgroundColor: SHIFT_TINT[t] + '22' }, i < at && { opacity: 0.5 }]}>
          <Text style={x(20, { color: SHIFT_TINT[t], fontWeight: '800' })}>{crewName(t)}</Text>
          <Text style={x(15, { color: C.mute, fontWeight: '500' })}>{on ? 'Has the patient' : i < at ? 'Gave report' : i === at + 1 ? 'Up next' : 'Standing by'}</Text>
        </View>
      );
    })}</View>
  );
  const patient = (extra?: React.ReactNode) => {
    const st = STATE[band(sh!.health)];
    return (
      <View style={[s.panel, { padding: 18 * k, marginTop: 14 * k }]}>
        <View style={[s.row, { justifyContent: 'space-between', gap: 16 * k }]}>
          <Text style={x(20, { color: C.mute, flexShrink: 1 })} numberOfLines={1}>{call!.patient}</Text>
          <Text style={x(24, { color: st.c, fontWeight: '800' })}>{st.t}</Text>
        </View>
        <View style={{ height: 12 * k, borderRadius: 6 * k, backgroundColor: C.line, marginVertical: 10 * k, overflow: 'hidden' }} accessibilityLabel={`Patient condition: ${st.t}`}>
          <View style={{ width: `${Math.max(2, sh!.health)}%`, height: '100%', backgroundColor: st.c }} />
        </View>
        <Vitalsigns v={vitals(call!, sh!)} k={k} />
        {extra}
      </View>
    );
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
        <Text style={x(19, { color: C.mute, marginBottom: 8 * k })}>{list.length ? `${list.length} here. Click a name to remove it.` : 'Waiting for the first person…'}</Text>
        <Box style={!small && { flex: 1 }}>{here.map(id => (
          <View key={id} style={[s.row, { flexWrap: 'wrap', gap: 8 * k, marginBottom: 10 * k }]}>
            <Text style={x(21, { color: SHIFT_TINT[id], fontWeight: '800' })}>{crewName(id)}</Text>
            {list.filter(p => crewOf(p) === id).map(p => (
              <Pressable key={p.seat} onPress={() => act.remove(p)} accessibilityRole="button" accessibilityLabel={`${p.name}. Remove`} style={[s.name, { paddingHorizontal: 12 * k }]}><Text style={x(19)}>{p.name}</Text></Pressable>))}
          </View>))}
        </Box>
      </View>
      <View style={!small && { flex: 1.2 }}><Text style={x(24, { marginBottom: 10 * k })}>Pick a call to start</Text>{menu()}</View>
    </ScrollView>
  </>;
  if (!call) return <View style={s.mid}><Text style={x(28)}>This call isn’t in this version of the app.</Text>{btn('End game', act.end)}</View>;

  if (sh.stage === 'end') {
    const b = call.beats[review], last = review + 1 === call.beats.length;
    if (b) return <>
      {top(`${call.title}: ${b.title}`)}
      <ScrollView style={{ flex: 1 }}>
        {ROLES.map((r, i) => {
          const j = b.jobs[r], c = sh.log[review]?.[i] ?? null, ok = mark(j, c) === 'right';
          return (
            <View key={r} style={[s.row, s.line, { gap: 18 * k, paddingVertical: 12 * k, alignItems: 'flex-start' }]}>
              <Text style={x(21, { color: ROLE[r].tint, width: 105 * k, fontWeight: '800' })}>{ROLE[r].name}</Text>
              <View style={{ flex: 1 }}>
                <Text style={x(18, { color: C.mute, fontWeight: '500' })}>{j.ask}</Text>
                <Text style={x(23)}>{j.choices[j.marks.indexOf('right')]}</Text>
                <Text style={x(19, { fontWeight: '500', marginTop: 2 * k })}>{j.why}</Text>
                {!ok && <Text style={x(18, { fontWeight: '500', color: C.warn, marginTop: 4 * k })}>{c == null ? 'No decision was made on this one.' : `On this call: ${j.choices[c]}`}</Text>}
              </View>
            </View>
          );
        })}
      </ScrollView>
      {foot(btn(last ? 'Done' : 'Next part', () => setReview(last ? -1 : review + 1)))}
    </>;
    return <>
      {top(call.title)}
      <ScrollView style={{ flex: 1 }}>
        <Text style={x(38, { textAlign: 'center', fontWeight: '800' })} accessibilityRole="header">{call.beats[call.beats.length - 1].ends[band(sh.health)].text}</Text>
        {patient()}
        <View style={{ alignItems: 'center', marginTop: 20 * k }}>{btn('Go over the call', () => setReview(0))}</View>
        <View style={{ marginTop: 28 * k }}><Text style={x(24, { marginBottom: 10 * k })}>Run another? Everyone gets a new job.</Text>{menu()}</View>
      </ScrollView>
    </>;
  }
  if (sh.stage === 'brief') return <>
    {top(call.title)}
    <ScrollView style={{ flex: 1 }}>
      {relay(0)}
      <Text style={x(22, { color: C.mute })}>Dispatch</Text>
      <Text style={x(40, { fontWeight: '800' })} accessibilityRole="header">{call.dispatch}</Text>
      <Text style={x(24, { fontWeight: '500', marginTop: 8 * k })}>{here.length > 1 ? 'One patient, and every shift has a hand in this. Each phone knows something nobody else does. Say it out loud, decide, then pass it all on.' : 'Each phone knows something the rest of the crew doesn’t. Say it out loud, then decide.'}</Text>
      <View style={[s.row, { gap: 16 * k, alignItems: 'stretch', marginTop: 16 * k }]}>{here.map(id => (
        <View key={id} style={[s.panel, { flex: 1, padding: 16 * k, borderColor: SHIFT_TINT[id] + '88' }]}>
          <Text style={x(24, { color: SHIFT_TINT[id], fontWeight: '800', marginBottom: 6 * k })}>{crewName(id)}</Text>
          {ROLES.map(r => <Text key={r} style={x(21, { marginTop: 6 * k, fontWeight: '500' })}><Text style={{ color: ROLE[r].tint, fontWeight: '800' }}>{ROLE[r].name}  </Text>{list.filter(p => crewOf(p) === id && rolesOf(p.role).includes(r)).map(p => p.name).join(', ')}</Text>)}
        </View>))}
      </View>
    </ScrollView>
    {foot(btn('Go', () => ask(0)))}
  </>;

  const b = call.beats[sh.beat], next = sh.turns[sh.beat + 1] as CrewId | undefined, passes = !!next && next !== turn;
  if (g.phase === 'ask') return <>
    {top(`${call.title}: ${b.title}`, <Text style={x(48, { color: left <= 10 ? C.warn : C.ink, minWidth: 80 * k, textAlign: 'right', fontVariant: ['tabular-nums'] })} accessibilityLabel={`${left} seconds left`}>{left}</Text>)}
    <ScrollView style={{ flex: 1 }}>
      {relay(sh.beat)}
      <Text style={x(32)} accessibilityRole="header">{b.scene}</Text>
      {patient(<View style={[s.row, { gap: 8 * k, marginTop: 14 * k, flexWrap: 'wrap' }]}>
        {ROLES.map(r => {
          const who = inPlay.filter(p => rolesOf(p.role).includes(r)), ok = who.length > 0 && who.every(p => p.move != null);
          return <View key={r} style={[s.tag, { paddingHorizontal: 10 * k, borderColor: ok ? ROLE[r].tint : C.line }]}><Text style={x(16, { color: ok ? ROLE[r].tint : C.mute })}>{ok ? '✓ ' : ''}{ROLE[r].name}</Text></View>;
        })}
      </View>)}
    </ScrollView>
    {foot(btn('Show what happens', reveal), 'Talk to your crew. A ? on the monitor means someone has to say it out loud.')}
  </>;
  if (sh.stage === 'handoff') return <>
    {top(`${call.title}: handoff`)}
    <ScrollView style={{ flex: 1 }}>
      {relay(sh.beat)}
      <Text style={x(38, { fontWeight: '800' })} accessibilityRole="header">{next === 'all' ? `${crewName(turn)}, tell everyone what you know` : `${crewName(turn)}, give ${crewName(next!)} your report`}</Text>
      {['What did you find?', 'What have you done so far?', 'What worries you, and what still needs doing?'].map(q => <Text key={q} style={x(27, { fontWeight: '500', marginTop: 12 * k })}>{q}</Text>)}
      {patient()}
    </ScrollView>
    {foot(btn(next === 'all' ? 'Everyone has the patient' : `${crewName(next!)} has the patient`, () => ask(sh.beat + 1)), next === 'all' ? 'Every shift works the last part together.' : `${crewName(next!)}: your phones won’t show what they found. Ask.`)}
  </>;
  return <>
    {top(`${call.title}: ${b.title}`)}
    <ScrollView style={{ flex: 1 }}>
      {relay(sh.beat)}
      <Text style={x(22, { color: C.mute })}>What happened</Text>
      <Text style={x(34)} accessibilityRole="header">{b.ends[band(sh.health)].text}</Text>
      {patient()}
    </ScrollView>
    {foot(!next ? btn('Finish the call', () => stage('end')) : passes ? btn(next === 'all' ? 'Bring in every shift' : `Hand off to ${crewName(next)}`, () => stage('handoff')) : btn('Keep going', () => ask(sh.beat + 1)))}
  </>;
}

function Vitalsigns({ v: [hr, bp, rr, o2], k }: { v: Vitals; k: number }) {
  const cell = (label: string, val: string | number | null, color: string) => (
    <View style={{ minWidth: 130 * k }}>
      <Text style={{ color: C.mute, fontSize: 17 * k, lineHeight: 22 * k, fontWeight: '600' }}>{label}</Text>
      <Text style={{ color: val == null ? C.warn : color, fontSize: 44 * k, lineHeight: 54 * k, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{val ?? '?'}</Text>
    </View>
  );
  return (
    <View style={{ backgroundColor: '#05070a', borderRadius: 10, padding: 10 * k }}>
      <Trace hr={hr} h={74 * k} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 * k, marginTop: 8 * k }}>{cell('Pulse', hr, C.ok)}{cell('Pressure', bp, C.ink)}{cell('Breaths', rr, '#f0d68a')}{cell('SpO2', o2 == null ? null : `${o2}%`, C.blue2)}</View>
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
  panel: { borderWidth: 2, borderColor: C.line, borderRadius: 14, backgroundColor: C.panel },
  leg: { flex: 1, borderWidth: 2, borderColor: C.line, borderRadius: 10 },
  name: { backgroundColor: C.panel2, borderRadius: 8, minHeight: 40, justifyContent: 'center' },
  tag: { borderWidth: 2, borderRadius: 8, paddingVertical: 2 },
  line: { borderBottomWidth: 1, borderBottomColor: C.line },
});
