import React, { useMemo, useState } from 'react';
import { View, Text, Image, Pressable, StyleSheet } from 'react-native';
import { C, AREAS, SHORT } from '../theme';
import { Screen, H1, H2, T, Btn, Card, Bar, Row, pct } from '../ui';
import { areaStat, GOT_IT, misses, readiness, topicStat, READY } from '../model';
import { TOPICS, QUESTIONS, REFRESHER } from '../bank';
import { useStore } from '../store';
import { TopicRow, Nav } from '../TopicRow';
import { GAMES } from '../games';
import { Game } from '../games/engine';
import { useAccount } from '../account';
import { useFeedback } from '../Feedback';

export const INTRO = 'Study at your own pace, on your own schedule. Homeschool Paramedic works like a personal tutor: it learns which topics you have down and which ones are tripping you up, then gives you the questions and instructor videos you need next. If a topic still doesn’t click, request a video and your instructor will make it.';

export function Home({ nav, startSmart, startMisses, openQuiz, startDiag, startArea, openCases, openRequest, openGame, openClass, signIn }: { nav: Nav; startSmart: () => void; startMisses: () => void; openQuiz: () => void; startDiag: () => void; startArea: (area: string, n: number) => void; openCases: () => void; openRequest: () => void; openGame: (g: Game) => void; openClass: () => void; signIn: () => void }) {
  const { log, caseLog, bests } = useStore();
  const { enabled, user, freeAccess, classQuiz, instructor } = useAccount();
  const feedback = useFeedback();
  const any = Object.keys(log).length > 0;
  const r = useMemo(() => readiness(log, caseLog), [log, caseLog]);
  const missed = useMemo(() => misses(log).length, [log, QUESTIONS]);
  const weak = useMemo(() => TOPICS.map(t => ({ ...t, ...topicStat(log, t.name) })).filter(t => t.a > 0 && t.st !== 'strong').sort((a, b) => a.m - b.m).slice(0, 5), [log]);
  const [area, setArea] = useState<string>(AREAS[0]);
  const [len, setLen] = useState(10);
  const readyPct = Math.round((r.pct ?? 0) * 100);
  const ready = r.unlocked && (r.pct ?? 0) >= READY.target;

  return (
    <Screen>
      <Row style={{ flexWrap: 'nowrap', marginBottom: 14 }}>
        <Image source={require('../../assets/logo.png')} style={{ width: 46, height: 49 }} accessibilityIgnoresInvertColors />
        <Text style={s.brand}>Homeschool Paramedic</Text>
      </Row>
      {!any && (
        <Card style={{ borderColor: C.blue, marginTop: 0, marginBottom: 14 }}>
          <Text style={s.kicker}>Your personal paramedic tutor</Text>
          <T style={{ marginTop: 6 }}>{INTRO}</T>
        </Card>
      )}
      <H1>{any ? 'Here’s where you stand.' : REFRESHER ? 'Find your weak spots.' : 'Find your weak spots before the registry exam does.'}</H1>
      <T mute>{any ? 'Your tutor picks your next questions from your weakest and untested topics.' : 'Start with the free 20-question diagnostic. It covers all five exam areas and shows where to study first.'}</T>

      {classQuiz?.stage && (
        <Card style={{ borderColor: C.warn }}>
          <H2>{classQuiz.stage === 'before' ? 'Take the class quiz first' : 'Time for the second class quiz'}</H2>
          <T mute>{classQuiz.stage === 'before' ? 'Twenty questions before you start studying, so you can see how far you’ve come later.' : 'Twenty new questions on the same topics. See how much you’ve picked up.'}</T>
          <Btn title="Take the quiz" onPress={openQuiz} style={{ marginTop: 10 }} />
        </Card>
      )}
      {classQuiz?.after && (
        <Card>
          <H2>Your class quizzes</H2>
          <T mute>See your two scores and go over the answers.</T>
          <Btn kind="sec" title="See my results" onPress={openQuiz} style={{ marginTop: 10 }} />
        </Card>
      )}
      {enabled && !user && (
        <Card>
          <T>Sign in to save your progress and keep it when you change phones.</T>
          <Btn kind="sec" title="Sign in or create an account" onPress={signIn} style={{ marginTop: 10 }} />
        </Card>
      )}
      {freeAccess && (
        <Card>
          <H2>You’re helping test the app</H2>
          <T mute>Something confusing, wrong or missing? Say so, and be blunt.</T>
          <Btn kind="sec" title="Send feedback" onPress={() => feedback({ kind: 'feedback' })} style={{ marginTop: 10 }} />
        </Card>
      )}

      {REFRESHER ? null : r.unlocked ? (
        <Card style={{ borderColor: ready ? C.ok : C.blue }}>
          <Text style={s.kicker}>Ready to test</Text>
          <Row style={{ alignItems: 'flex-end' }}>
            <Text style={[s.big, { color: ready ? C.ok : C.blue2 }]} accessibilityLabel={`${readyPct} percent ready to test`}>{readyPct}%</Text>
            <T mute small style={{ marginBottom: 10, flex: 1 }}>{ready ? 'You are in the range where students are ready to book the exam.' : `Aim for ${Math.round(READY.target * 100)}% before you book your exam.`}</T>
          </Row>
          <View style={{ marginVertical: 8 }}>
            <Bar value={r.pct ?? 0} color={ready ? C.ok : C.blue} h={12} />
            <View style={[s.target, { left: `${READY.target * 100}%` }]} />
          </View>
          <T small mute>Core knowledge {pct(r.coreScore)} · Case studies {pct(r.caseScore)}. Weighted like the National Registry paramedic exam. An estimate for study planning, not a guarantee of passing.</T>
        </Card>
      ) : (
        <Card style={{ borderColor: C.blue }}>
          <Text style={s.kicker}>Ready to test</Text>
          <T style={{ marginTop: 4 }}>Your score unlocks when you finish both steps. That way it reflects the whole exam, not one good quiz.</T>
          <Step n={1} title="Core test prep" done={r.coreDone} value={r.coreAnswered / r.coreNeeded}
            text={`${Math.min(r.coreAnswered, r.coreNeeded)} of ${r.coreNeeded} questions answered`} />
          <Step n={2} title="Exam-format case studies" done={r.casesComplete} value={r.casesNeeded ? r.casesDone / r.casesNeeded : 0}
            text={`${Math.min(r.casesDone, r.casesNeeded)} of ${r.casesNeeded} cases completed`} />
          <T small mute style={{ marginTop: 10 }}>Warm up with the core questions first. You can start the case studies any time.</T>
          <Btn kind="sec" title="Go to case studies" onPress={openCases} style={{ marginTop: 10 }} />
        </Card>
      )}

      <Card>
        <H2>Strength by area</H2>
        {AREAS.map(a => {
          const st = areaStat(log, a);
          return (
            <View key={a} style={s.ar}>
              <Text style={s.arName}>{SHORT[a]}</Text>
              <View style={{ flex: 1 }}><Bar value={st.m ?? 0} /></View>
              <Text style={s.arPct}>{pct(st.m)}</Text>
            </View>
          );
        })}
        <T small mute style={{ marginTop: 4 }}>{r.covered} of {r.topics} topics tested so far.</T>
      </Card>

      <View style={{ gap: 10, marginTop: 16 }}>
        <Btn title={any ? 'Smart practice' : 'Take the free diagnostic'} onPress={any ? startSmart : startDiag} />
        <Btn kind="sec" title={any ? 'Retake the diagnostic' : 'Smart practice'} onPress={any ? startDiag : startSmart} />
      </View>

      {any && (
        <Card style={missed ? { borderColor: C.warn } : undefined}>
          <H2>My Misses{missed ? `: ${missed}` : ''}</H2>
          <T mute>{missed ? `${missed === 1 ? 'A question' : 'Questions'} you got wrong. Get one right ${GOT_IT === 2 ? 'twice' : `${GOT_IT} times`} in a row and it’s off the list.`
            : 'All clear. Any question you get wrong will wait for you here until you’ve got it.'}</T>
          {missed > 0 && <Btn kind="sec" title="Practice my misses" onPress={startMisses} style={{ marginTop: 10 }} />}
        </Card>
      )}

      {enabled && (
        <Card style={{ borderColor: C.blue }}>
          <H2>Class game</H2>
          <T mute>{instructor ? 'Put a game on the big screen and let the class answer on their phones.' : 'Playing in class? Join with the code on the screen.'}</T>
          <Btn kind="sec" title={!user ? 'Sign in to join' : instructor ? 'Host or join' : 'Join a class game'} onPress={user ? openClass : signIn} style={{ marginTop: 10 }} />
        </Card>
      )}
      {GAMES.filter(g => g.home !== false && g.pool().length).map(g => ({ g, locked: g.locked?.(log) })).map(({ g, locked }) => (
        <Card key={g.id} style={{ borderColor: C.blue }}>
          <H2>{g.title}</H2>
          <T mute>{bests[g.id] ? `Your best is ${bests[g.id].toLocaleString()}. Think you can beat it?` : g.pitch}</T>
          {locked ? <T small mute style={{ marginTop: 10 }}>{locked}</T>
            : <Btn kind="sec" title={`Play ${g.title}`} onPress={() => openGame(g)} style={{ marginTop: 10 }} />}
        </Card>
      ))}

      <Card>
        <H2>Work on these next</H2>
        {weak.length ? weak.map((t, i) => <TopicRow key={t.name} name={t.name} nav={nav} first={i === 0} />)
          : <T mute>{any ? 'Nothing weak right now. Keep practicing to cover untested topics.' : 'No answers yet. Take the diagnostic to find your starting point.'}</T>}
      </Card>

      <Card>
        <H2>Stuck on a topic?</H2>
        <T mute>Ask for a video and your instructor will explain it. The topics students ask for most get made first.</T>
        <Btn kind="sec" title="Request a video" onPress={openRequest} style={{ marginTop: 10 }} />
      </Card>

      <Card>
        <H2>Practice one area</H2>
        <View style={s.chips}>
          {AREAS.map(a => <Chip key={a} on={a === area} text={SHORT[a]} onPress={() => setArea(a)} />)}
        </View>
        <View style={[s.chips, { marginTop: 4 }]}>
          {[5, 10, 20].map(n => <Chip key={n} on={n === len} text={`${n} questions`} onPress={() => setLen(n)} />)}
        </View>
        <Btn title="Start" onPress={() => startArea(area, len)} style={{ marginTop: 12 }} />
        <T small mute style={{ marginTop: 10 }}>{QUESTIONS.length} practice questions across {TOPICS.length} topics.</T>
      </Card>
    </Screen>
  );
}

function Step({ n, title, text, value, done }: { n: number; title: string; text: string; value: number; done: boolean }) {
  return (
    <View style={{ marginTop: 14 }}>
      <Row style={{ flexWrap: 'nowrap' }}>
        <View style={[s.stepN, done && { backgroundColor: C.ok, borderColor: C.ok }]}><Text style={{ color: done ? C.bg : C.ink, fontWeight: '800' }}>{done ? '✓' : n}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontWeight: '700', fontSize: 16 }}>{title}</Text>
          <T small mute>{text}</T>
        </View>
      </Row>
      <View style={{ marginTop: 6 }}><Bar value={value} color={done ? C.ok : C.blue} /></View>
    </View>
  );
}

export function Chip({ on, text, onPress }: { on: boolean; text: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={[s.chip, on && { backgroundColor: C.blue, borderColor: C.blue }]}>
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600' }}>{text}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  brand: { color: C.silver, fontWeight: '800', fontSize: 17, flex: 1 },
  kicker: { color: C.silver, fontWeight: '700', fontSize: 15, textTransform: 'uppercase', letterSpacing: 1 },
  big: { fontSize: 64, fontWeight: '800', lineHeight: 70 },
  target: { position: 'absolute', top: -4, width: 2, height: 20, backgroundColor: C.silver },
  ar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 5 },
  arName: { color: C.ink, width: 98, fontWeight: '600' },
  arPct: { color: C.ink, width: 44, textAlign: 'right', fontWeight: '600' },
  stepN: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { minHeight: 40, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 99, borderWidth: 1, borderColor: C.line },
});
