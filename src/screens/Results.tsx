import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { C } from '../theme';
import { Screen, H1, H2, T, Btn, Card, Row } from '../ui';
import { Result } from './Quiz';
import { TopicRow, Nav } from '../TopicRow';
import { readiness } from '../model';
import { useStore } from '../store';

export function Results({ results, label, isDiag, pro, nav, again, home, upgrade }: { results: Result[]; label: string; isDiag: boolean; pro: boolean; nav: Nav; again: () => void; home: () => void; upgrade: () => void }) {
  const { log, caseLog } = useStore();
  const right = results.filter(r => r.ok).length;
  const topics = [...new Set(results.map(r => r.q.topic))];
  const r = readiness(log, caseLog);
  return (
    <Screen>
      <H1>Session complete</H1>
      <Row style={{ gap: 20, marginVertical: 10 }}>
        <Text style={s.big}>{results.length ? Math.round(right / results.length * 100) : 0}%</Text>
        <T mute style={{ flex: 1 }}>{right} of {results.length} correct · {label}{r.pct != null ? `\nReady to test: ${Math.round(r.pct * 100)}%` : `\nCore questions answered: ${Math.min(r.coreAnswered, r.coreNeeded)} of ${r.coreNeeded}`}</T>
      </Row>
      {isDiag && !pro && (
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
