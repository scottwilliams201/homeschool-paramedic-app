import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { C, AREAS, SHORT } from '../theme';
import { Screen, H1, H2, T, Card, Pill, Row, Bar, pct } from '../ui';
import { CASES, Case, REFRESHER } from '../bank';
import { readiness } from '../model';
import { useStore } from '../store';

export const freeCase = () => CASES[0]?.id; // one case is free so students can try the format

export function Cases({ open, pro }: { open: (c: Case) => void; pro: boolean }) {
  const { log, caseLog } = useStore();
  const r = useMemo(() => readiness(log, caseLog), [log, caseLog]);
  return (
    <Screen>
      <H1>Exam-format case studies</H1>
      <T mute>{REFRESHER ? 'Work one' : 'Practice the way the National Registry paramedic exam now tests you: one'} patient that unfolds en route, on scene and after you leave the scene, with drag-and-drop, options-box, select-all and put-in-order questions.</T>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={s.k}>Your progress</Text>
          <Text style={s.k}>{Math.min(r.casesDone, r.casesNeeded)} / {r.casesNeeded}</Text>
        </Row>
        <View style={{ marginVertical: 8 }}><Bar value={r.casesNeeded ? r.casesDone / r.casesNeeded : 0} color={r.casesComplete ? C.ok : C.blue} /></View>
        <T small mute>
          {r.casesComplete ? 'Case requirement met. Keep going to raise your case score.' : REFRESHER ? `Complete ${r.casesNeeded} cases to finish this section.` : `Complete ${r.casesNeeded} cases to unlock your Ready to test score (with the core test prep).`}
          {!r.coreDone ? ' Tip: warm up with the core questions first; cases are harder.' : ''}
        </T>
        <T small mute style={{ marginTop: 6 }}>Like the real exam, you move forward only. You can reread earlier parts of the case, but you cannot change earlier answers. Answers and explanations are shown at the end.</T>
      </Card>
      {AREAS.map(a => {
        const cs = CASES.filter(c => c.area === a);
        if (!cs.length) return null;
        return (
          <Card key={a}>
            <H2>{SHORT[a]}</H2>
            {cs.map((c, i) => {
              const done = caseLog[c.id];
              const locked = !pro && c.id !== freeCase();
              const items = c.phases.reduce((n, p) => n + p.items.length, 0);
              return (
                <Pressable key={c.id} onPress={() => open(c)} style={[s.row, i > 0 && s.border]} accessibilityRole="button"
                  accessibilityLabel={`${c.title}, ${items} questions${done ? `, last score ${pct(done.score)}` : ''}${locked ? ', needs full access' : ''}`}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.title}>{c.title}</Text>
                    <T small mute>{c.topic} · {items} questions · {['', 'Easy', 'Moderate', 'Hard'][c.difficulty]}</T>
                  </View>
                  {done ? <Pill text={pct(done.score)} color={done.score >= 0.8 ? C.ok : done.score >= 0.6 ? C.warn : C.bad} />
                    : locked ? <Pill text="Full access" /> : c.id === freeCase() && !pro ? <Pill text="Free" color={C.ok} /> : <Text style={s.go}>›</Text>}
                </Pressable>
              );
            })}
          </Card>
        );
      })}
    </Screen>
  );
}
const s = StyleSheet.create({
  k: { color: C.silver, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, minHeight: 56 },
  border: { borderTopWidth: 1, borderTopColor: C.line },
  title: { color: C.ink, fontSize: 16, fontWeight: '700' },
  go: { color: C.mute, fontSize: 26 },
});
