// Run the Call on a phone: your job, what only you can see, and your decision.
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C } from '../theme';
import { T } from '../ui';
import { LiveState, useSeconds } from '../live';
import { CALLS, Call, crewName, crewOf, mark, Move, Role, ROLE, ROLES, rolesOf, Shared, winners } from './engine';

export function CallPad({ g, opensAt, submit }: { g: LiveState; opensAt: number; submit: (m: Move) => Promise<boolean> }) {
  const sh = g.shared as Shared | null;
  const mid = (big: string, small: string, color: string = C.ink) => <View style={s.mid}><Text style={[s.huge, { color }]}>{big}</Text><T mute style={{ textAlign: 'center' }}>{small}</T></View>;
  if (g.phase === 'lobby' || !sh) return mid('You’re in!', `Playing as ${g.name}${g.team ? ` for ${g.team} shift` : ''}. Watch the big screen.`, C.ok);
  const call = CALLS.find(c => c.id === sh.call);
  if (!call) return mid('Update needed', 'This call is newer than your app. Update the app, then join again with the same code.');
  const mine = rolesOf(g.role), crew = sh.crews.find(c => c.id === crewOf(g));
  if (sh.stage === 'end' || g.phase === 'done') {
    if (!crew) return mid('Good call!', 'Watch the big screen.');
    const won = sh.crews.length > 1 && winners(sh.crews).includes(crew.id);
    return mid(won ? 'Your shift won!' : 'Call complete', `Your patient finished at ${crew.health} out of 100. ${g.phase === 'done' ? 'Thanks for playing.' : 'Stay here for the next call.'}`, won ? C.warn : C.ink);
  }
  if (!crew || !mine.length) return mid('Next one’s yours', 'You joined partway through. You’ll get a job soon.');
  if (sh.stage === 'brief') return (
    <View style={s.mid}>
      <T mute>{crewName(crew.id)}, your job is</T>
      {mine.map(r => <View key={r} style={{ alignItems: 'center' }}><Text style={[s.huge, { color: ROLE[r].tint }]}>{ROLE[r].name}</Text><T style={{ textAlign: 'center' }}>{ROLE[r].job}</T></View>)}
      <T mute style={{ textAlign: 'center', marginTop: 12 }}>Your phone will show you things your crew can’t see. Say them out loud.</T>
    </View>
  );
  const beat = call.beats[sh.beat];
  if (g.phase === 'reveal') {
    const picks = crew.log[sh.beat] || [];
    return (
      <ScrollView style={{ flex: 1 }}>
        {mine.map(r => {
          const j = beat.jobs[r], k = picks[ROLES.indexOf(r)] ?? null, m = mark(j, k), right = j.choices[j.marks.indexOf('right')];
          return (
            <View key={r} style={s.card}>
              <Head role={r} />
              <Text style={[s.result, { color: m === 'right' ? C.ok : m === 'harm' ? C.bad : C.warn }]}>{m === 'right' ? 'Good call' : m === 'none' ? 'No decision made' : m === 'harm' ? 'That hurt your patient' : 'Not the best choice'}</Text>
              {k != null && m !== 'right' && <T mute>{`You went with: ${j.choices[k]}`}</T>}
              <T style={{ fontWeight: '700', marginTop: 8 }}>{right}</T>
              <T style={{ marginTop: 6 }}>{j.why}</T>
            </View>
          );
        })}
      </ScrollView>
    );
  }
  return <Decide key={g.n} roles={mine} beat={beat} opensAt={opensAt} secs={sh.secs} sent={g.move as Move | null} submit={submit} />;
}

const Head = ({ role }: { role: Role }) => <Text style={[s.role, { color: ROLE[role].tint }]}>{ROLE[role].name.toUpperCase()}</Text>;

function Decide({ roles, beat, opensAt, secs, sent, submit }: { roles: Role[]; beat: Call['beats'][number]; opensAt: number; secs: number; sent: Move | null; submit: (m: Move) => Promise<boolean> }) {
  const [picks, setPicks] = useState<Move>({});
  const [state, setState] = useState<'open' | 'sending' | 'in' | 'late' | 'failed'>('open');
  const left = useSeconds(opensAt + secs * 1000);
  const send = async (m: Move) => {
    setState('sending');
    let ok: boolean | null = null;
    for (let i = 0; i < 3 && ok == null; i++) try { ok = await submit(m); } catch {}
    setState(ok == null ? 'failed' : ok ? 'in' : 'late');
  };
  // Someone holding two jobs still gets the one they decided counted when time runs out.
  useEffect(() => { if (!left && state === 'open' && Object.keys(picks).length) send(picks); }, [left]);
  const pick = (r: Role, k: number) => {
    const next = { ...picks, [r]: k };
    setPicks(next);
    if (roles.every(x => next[x] != null)) send(next);
  };
  const shown = sent ?? picks, locked = !!sent || state === 'sending' || state === 'in' || state === 'late' || !left;
  return (
    <View style={{ flex: 1 }}>
      <View style={s.top}>
        <T mute small style={{ flex: 1 }}>{sent || state === 'in' ? 'Locked in. Keep helping your crew.' : state === 'late' ? 'Time ran out before that one arrived.' : state === 'failed' ? 'That didn’t send. Tap your choice again.' : !left ? 'Time’s up.' : roles.length > 1 ? 'You have two or more jobs. Decide on each one.' : 'Talk to your crew before you decide.'}</T>
        <Text style={[s.sec, left <= 10 && { color: C.warn }]} accessibilityLabel={`${left} seconds left`}>{left}</Text>
      </View>
      <ScrollView style={{ flex: 1 }}>
        {roles.map(r => {
          const j = beat.jobs[r];
          return (
            <View key={r} style={{ marginBottom: 18 }}>
              <View style={[s.card, { borderColor: ROLE[r].tint, marginTop: 0 }]}>
                <Head role={r} />
                <T small mute>Only you can see this</T>
                <T style={{ fontSize: 17, lineHeight: 25, marginTop: 4 }}>{j.intel}</T>
              </View>
              <Text style={s.ask}>{j.ask}</Text>
              {j.choices.map((c, k) => {
                const on = shown[r] === k;
                return (
                  <Pressable key={k} disabled={locked} onPress={() => pick(r, k)} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: locked }}
                    style={({ pressed }) => [s.choice, on && { borderColor: ROLE[r].tint, backgroundColor: ROLE[r].tint + '22' }, pressed && { borderColor: ROLE[r].tint }, locked && !on && { opacity: 0.45 }]}>
                    <Text style={s.choiceT}>{c}</Text>
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  mid: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  huge: { fontSize: 42, lineHeight: 52, fontWeight: '800', textAlign: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  sec: { color: C.ink, fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  card: { backgroundColor: C.panel, borderRadius: 14, borderWidth: 2, borderColor: C.line, padding: 14, marginTop: 10 },
  role: { fontSize: 17, fontWeight: '800', letterSpacing: 1 },
  result: { fontSize: 24, lineHeight: 32, fontWeight: '800', marginTop: 2 },
  ask: { color: C.ink, fontSize: 19, lineHeight: 26, fontWeight: '800', marginTop: 14, marginBottom: 2 },
  choice: { borderWidth: 2, borderColor: C.line, borderRadius: 12, backgroundColor: C.panel2, paddingHorizontal: 14, paddingVertical: 12, minHeight: 54, justifyContent: 'center', marginTop: 8 },
  choiceT: { color: C.ink, fontSize: 17, lineHeight: 23, fontWeight: '600' },
});
