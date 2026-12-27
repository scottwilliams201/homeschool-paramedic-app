// Run the Call on a phone: your job, what only you can see, your decision, and what to pass on at handoff.
// No clock, score or right-or-wrong mark here during play: see Class games in the README.
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C } from '../theme';
import { T } from '../ui';
import { LiveState, useSeconds } from '../live';
import { CALLS, Call, CrewId, crewName, Move, onDuty, Role, ROLE, ROLES, rolesOf, Shared } from './engine';

export function CallPad({ g, opensAt, submit }: { g: LiveState; opensAt: number; submit: (m: Move) => Promise<boolean> }) {
  const sh = g.shared as Shared | null;
  const mid = (big: string, small: string, color: string = C.ink) => <View style={s.mid}><Text style={[s.huge, { color }]}>{big}</Text><T mute style={{ textAlign: 'center' }}>{small}</T></View>;
  if (g.phase === 'done') return mid('Good work!', 'Thanks for playing.');
  if (g.phase === 'lobby' || !sh) return mid('You’re in!', `Playing as ${g.name}${g.team ? ` on ${g.team} shift` : ''}. Watch the big screen.`, C.ok);
  const call = CALLS.find(c => c.id === sh.call);
  if (!call) return mid('Update needed', 'This call is newer than your app. Update the app, then join again with the same code.');
  if (sh.stage === 'end') return mid('Call complete', 'Go over it together on the big screen. Stay here for the next call.');
  const mine = rolesOf(g.role);
  if (!mine.length) return mid('Almost there', 'You joined partway through. You’ll get a job soon.');

  const turn = sh.turns[sh.beat], next = sh.turns[sh.beat + 1] as CrewId | undefined, on = onDuty(turn, g);
  if (sh.stage === 'brief') return (
    <View style={s.mid}>
      <T mute>Your job is</T>
      {mine.map(r => <View key={r} style={{ alignItems: 'center' }}><Text style={[s.huge, { color: ROLE[r].tint }]}>{ROLE[r].name}</Text><T style={{ textAlign: 'center' }}>{ROLE[r].job}</T></View>)}
      <T mute style={{ textAlign: 'center', marginTop: 12 }}>{on ? 'You take this call first. Your phone will show you things your crew can’t see. Say them out loud.' : `${crewName(turn)} takes this call first. Listen closely, because the patient is coming to you.`}</T>
    </View>
  );
  if (g.phase === 'ask' && on) return <Decide key={g.n} roles={mine} beat={call.beats[sh.beat]} opensAt={opensAt} secs={sh.secs} sent={g.move as Move | null} submit={submit} />;
  if (g.phase === 'ask') return next && onDuty(next, g)
    ? mid('You’re next', `${crewName(turn)} will hand this patient to you. Your phone won’t tell you what they found, so listen to their report.`, C.ok)
    : mid('Standing by', `${crewName(turn)} has the patient. Keep listening. Every shift works the end of the call.`);
  // Between beats: the crew coming off gets its notes for the report, and nobody is told yet what the best choice was.
  if (!next) return mid('That’s the call', 'Watch the big screen to see how the patient did.');
  if (on && next !== turn) return <Report call={call} sh={sh} roles={mine} to={next} />;
  if (sh.stage === 'handoff' && onDuty(next, g)) return mid('Listen up', `${crewName(turn)} is giving you the patient. Ask about anything they leave out.`, C.ok);
  return mid('Watch the big screen', on ? 'Your crew still has the patient.' : 'See how the patient is doing.');
}

const Head = ({ role }: { role: Role }) => <Text style={[s.role, { color: ROLE[role].tint }]}>{ROLE[role].name.toUpperCase()}</Text>;

function Report({ call, sh, roles, to }: { call: Call; sh: Shared; roles: Role[]; to: CrewId }) {
  return (
    <ScrollView style={{ flex: 1 }}>
      <Text style={s.ask}>{to === 'all' ? 'Tell everyone' : `Tell ${to} shift`}</Text>
      <T mute>Their phones won’t show any of this.</T>
      {roles.map(r => {
        const j = call.beats[sh.beat].jobs[r], k = sh.log[sh.beat]?.[ROLES.indexOf(r)] ?? null;
        return (
          <View key={r} style={s.card}>
            <Head role={r} />
            <T small mute style={{ marginTop: 6 }}>What you knew</T>
            <T style={{ fontSize: 17, lineHeight: 25 }}>{j.intel}</T>
            <T small mute style={{ marginTop: 10 }}>What your crew decided</T>
            <T style={{ fontSize: 17, lineHeight: 25, fontWeight: '700' }}>{k == null ? 'Nothing yet. Tell them it still needs a decision.' : j.choices[k]}</T>
          </View>
        );
      })}
    </ScrollView>
  );
}

function Decide({ roles, beat, opensAt, secs, sent, submit }: { roles: Role[]; beat: Call['beats'][number]; opensAt: number; secs: number; sent: Move | null; submit: (m: Move) => Promise<boolean> }) {
  const [picks, setPicks] = useState<Move>({});
  const [state, setState] = useState<'open' | 'sending' | 'in' | 'late' | 'failed'>('open');
  const left = useSeconds(opensAt + secs * 1000);      // the big screen shows the clock; the phone only needs to know when to stop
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
      <T mute small style={{ marginBottom: 8 }}>{sent || state === 'in' ? 'Locked in. Keep helping your crew.' : state === 'late' ? 'That one arrived too late to count.' : state === 'failed' ? 'That didn’t send. Tap your choice again.' : !left ? 'This decision is closed.' : roles.length > 1 ? 'You have more than one job. Decide on each one.' : 'Talk to your crew before you decide.'}</T>
      <ScrollView style={{ flex: 1 }}>
        {roles.map(r => {
          const j = beat.jobs[r];
          return (
            <View key={r} style={{ marginBottom: 18 }}>
              <View style={[s.card, { borderColor: ROLE[r].tint, marginTop: 0 }]}>
                <Head role={r} />
                <T small mute>Only you can see this. Say it out loud.</T>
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
  card: { backgroundColor: C.panel, borderRadius: 14, borderWidth: 2, borderColor: C.line, padding: 14, marginTop: 10 },
  role: { fontSize: 17, fontWeight: '800', letterSpacing: 1 },
  ask: { color: C.ink, fontSize: 19, lineHeight: 26, fontWeight: '800', marginTop: 14, marginBottom: 2 },
  choice: { borderWidth: 2, borderColor: C.line, borderRadius: 12, backgroundColor: C.panel2, paddingHorizontal: 14, paddingVertical: 12, minHeight: 54, justifyContent: 'center', marginTop: 8 },
  choiceT: { color: C.ink, fontSize: 17, lineHeight: 23, fontWeight: '600' },
});
