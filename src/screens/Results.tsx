import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { C } from '../theme';
import { Screen, H1, H2, T, Btn, Card, Row } from '../ui';
import { Result, Session } from './Quiz';
import { TopicRow, Nav } from '../TopicRow';
import { isMiss, misses, readiness } from '../model';
import { useStore } from '../store';
import { Game } from '../games/engine';
import { areaProgress, reviewGame } from '../games/review';
import { SHORT } from '../theme';

export function Results({ openGame, results, label, kind, pro, nav, again, startMisses, home, upgrade }: { openGame: (g: Game) => void; results: Result[]; label: string; kind: Session['kind']; pro: boolean; nav: Nav; again: () => void; startMisses: () => void; home: () => void; upgrade: () => void }) {
  const { log, caseLog } = useStore();
  const right = results.filter(r => r.ok).length;
  const topics = [...new Set(results.map(r => r.q.topic))];
  const r = readiness(log, caseLog);
  // Areas this session finished. A question with one logged answer was new to the student this time.
  const finished = [...new Set(results.map(x => x.q.area))].filter(a => {
    const p = areaProgress(log, a), fresh = results.filter(x => x.q.area === a && log[x.q.id]?.length === 1).length;
    return p.left === 0 && p.answered - fresh < p.needed;
  }).map(a => ({ a, g: reviewGame(a) }));
  const left = misses(log).length;
  if (kind === 'misses') {
    const seen = [...new Map(results.map(x => [x.q.id, x.q])).values()];
    const cleared = seen.filter(q => !isMiss(log[q.id])).length, close = seen.filter(q => isMiss(log[q.id]) && log[q.id].at(-1) === 1).length;
    return (
      <Screen>
        <H1>{left ? 'My Misses' : 'You cleared them all'}</H1>
        <Row style={{ gap: 20, marginVertical: 10 }}>
          <Text style={s.big}>{cleared || close}</Text>
          <T mute style={{ flex: 1 }}>{cleared || !close ? `${cleared === 1 ? 'question' : 'questions'} off your list.` : 'right this time. Get each one right once more to clear it.'}{left ? `\n${left} still to go.` : ' Anything you miss from here on will show up again.'}{cleared && close ? ` ${close} ${close === 1 ? 'needs' : 'need'} just one more right answer.` : ''}</T>
        </Row>
        <Card>
          <H2>Topics in this session</H2>
          {topics.map((t, i) => <TopicRow key={t} name={t} nav={nav} first={i === 0} />)}
        </Card>
        <Row style={{ marginTop: 16 }}>
          {left > 0 && <Btn title="Keep going" onPress={startMisses} />}
          <Btn kind={left ? 'sec' : 'pri'} title="Back to my progress" onPress={home} />
        </Row>
      </Screen>
    );
  }
  const wrong = new Set(results.filter(x => !x.ok).map(x => x.q.id)).size;
  return (
    <Screen>
      <H1>Session complete</H1>
      <Row style={{ gap: 20, marginVertical: 10 }}>
        <Text style={s.big}>{results.length ? Math.round(right / results.length * 100) : 0}%</Text>
        <T mute style={{ flex: 1 }}>{right} of {results.length} correct · {label}{r.pct != null ? `\nReady to test: ${Math.round(r.pct * 100)}%` : `\nCore questions answered: ${Math.min(r.coreAnswered, r.coreNeeded)} of ${r.coreNeeded}`}</T>
      </Row>
      {finished.map(({ a, g }) => g && (
        <Card key={a} style={{ borderColor: C.ok }}>
          <H2>You unlocked the {SHORT[a]} review</H2>
          <T mute>You’ve worked through most of {SHORT[a]}. Now see how fast you know it, and go for the high score.</T>
          <Btn title="Play it now" onPress={() => openGame(g)} style={{ marginTop: 12 }} />
        </Card>
      ))}
      {wrong > 0 && pro && (
        <Card>
          <H2>{wrong === 1 ? 'One question' : `${wrong} questions`} added to My Misses</H2>
          <T mute>{wrong === 1 ? 'It’ll' : 'They’ll'} keep coming back until you’ve got {wrong === 1 ? 'it' : 'them'}.</T>
          <Btn kind="sec" title="Practice my misses" onPress={startMisses} style={{ marginTop: 12 }} />
        </Card>
      )}
      {kind === 'diag' && !pro && (
        <Card style={{ borderColor: C.blue }}>
          <H2>Your study plan is ready</H2>
          <T mute>Unlock the full question bank to drill the topics you missed, track your readiness, and watch the instructor videos.</T>
          <Btn title="See plans" onPress={upgrade} style={{ marginTop: 12 }} />
        </Card>
      )}
      <Card>
        <H2>Topics in this session</H2>
        {topics.map((t, i) => <TopicRow key={t} name={t} nav={nav} first={i === 0} />)}
      </Card>
      <Row style={{ marginTop: 16 }}>
        <Btn title="Keep practicing" onPress={again} />
        <Btn kind="sec" title="Back to my progress" onPress={home} />
      </Row>
    </Screen>
  );
}
const s = StyleSheet.create({ big: { color: C.blue2, fontSize: 60, fontWeight: '800' } });
