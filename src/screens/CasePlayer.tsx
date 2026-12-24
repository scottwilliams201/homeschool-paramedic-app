import React, { useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Alert, Platform } from 'react-native';
import { C } from '../theme';
import { Screen, H1, H2, T, Btn, Card, Pill, Row, pct } from '../ui';
import { Case, Question } from '../bank';
import { isCorrect } from '../model';
import { useStore } from '../store';
import { ItemView, Answer, blankAnswer, isComplete, typeHint, Strip, describe, key } from '../ItemView';
import { useFeedback } from '../Feedback';

interface Done { q: Question; a: Answer; ok: boolean; phase: string }

export function CasePlayer({ c, close }: { c: Case; close: () => void }) {
  const { record, recordCase } = useStore();
  const feedback = useFeedback();
  const [phase, setPhase] = useState(0);          // furthest phase reached
  const [view, setView] = useState(0);            // phase whose case text is shown
  const [item, setItem] = useState(0);
  const [a, setA] = useState<Answer>(() => blankAnswer(c.phases[0].items[0]));
  const done = useRef<Done[]>([]);
  const [review, setReview] = useState<Done[] | null>(null);
  const [infoOpen, setInfoOpen] = useState(true);

  const p = c.phases[phase];
  const q = p.items[item];
  const total = c.phases.reduce((n, x) => n + x.items.length, 0);
  const number = c.phases.slice(0, phase).reduce((n, x) => n + x.items.length, 0) + item + 1;

  const next = () => {
    const ok = isCorrect(q, a.sel, a.ord);
    done.current.push({ q, a, ok, phase: p.name });
    let ph = phase, it = item + 1;
    while (ph < c.phases.length && it >= c.phases[ph].items.length) { ph++; it = 0; }
    if (ph >= c.phases.length) {
      done.current.forEach(d => record(d.q, d.ok));
      recordCase(c, done.current.filter(d => d.ok).length / done.current.length);
      setReview(done.current); return;
    }
    if (ph !== phase) { setPhase(ph); setView(ph); setInfoOpen(true); }
    setItem(it); setA(blankAnswer(c.phases[ph].items[it]));
  };
  const quit = () => Platform.OS === 'web' ? close() : Alert.alert('Leave this case?', 'Your answers in this case will not be saved.', [
    { text: 'Stay', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: close }]);

  if (review) {
    const right = review.filter(d => d.ok).length;
    return (
      <Screen>
        <H1>{c.title}</H1>
        <Row style={{ gap: 16, marginVertical: 6 }}>
          <Text style={s.big}>{pct(right / review.length)}</Text>
          <T mute style={{ flex: 1 }}>{right} of {review.length} correct. Each item is all-or-nothing, like the exam.</T>
        </Row>
        {review.map((d, k) => (
          <Card key={d.q.id} style={{ borderColor: d.ok ? C.ok : C.bad }}>
            <Row style={{ gap: 6 }}>
              <Pill text={`${k + 1}. ${d.phase}`} />
              <Pill text={d.ok ? 'Correct' : 'Incorrect'} color={d.ok ? C.ok : C.bad} />
              {d.q.cj ? <Pill text={d.q.cj} /> : null}
            </Row>
            <T style={{ marginTop: 8, fontWeight: '600' }}>{d.q.stem}</T>
            {!d.ok && <>
              <Text style={s.lbl}>Your answer</Text>
              {describe(d.q, d.a.sel, d.a.ord).map((l, i) => <T key={i} small>{l}</T>)}
            </>}
            <Text style={s.lbl}>{d.ok ? 'Answer' : 'Correct answer'}</Text>
            {describe(d.q, key(d.q).sel, key(d.q).ord).map((l, i) => <T key={i} small>{l}</T>)}
            <Text style={s.lbl}>Why</Text>
            <T small>{d.q.rationale}</T>
            <Btn kind="link" title="Report this question" onPress={() => feedback({ kind: 'report', id: d.q.id, stem: d.q.stem })} />
          </Card>
        ))}
        <Btn title="Back to case studies" onPress={close} style={{ marginTop: 16 }} />
      </Screen>
    );
  }

  const shown = c.phases[view];
  return (
    <Screen key={`${phase}-${item}`}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pill text={`Question ${number} of ${total}`} />
        <Btn kind="link" title="Leave case" onPress={quit} />
      </Row>
      <H2 style={{ marginTop: 6 }}>{c.title}</H2>
      <View style={s.tabs} accessibilityRole="tablist">
        {c.phases.map((x, k) => (
          <Pressable key={x.name} disabled={k > phase} onPress={() => { setView(k); setInfoOpen(true); }}
            accessibilityRole="tab" accessibilityState={{ selected: k === view, disabled: k > phase }}
            style={[s.tab, k === view && s.tabOn, k > phase && { opacity: 0.35 }]}>
            <Text style={[s.tabT, k === view && { color: '#fff' }]}>{x.name}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.info}>
        <Pressable onPress={() => setInfoOpen(!infoOpen)} accessibilityRole="button" accessibilityState={{ expanded: infoOpen }}>
          <Text style={s.infoH}>{infoOpen ? '▾' : '▸'} Case information · {shown.name}</Text>
        </Pressable>
        {infoOpen && <>
          <T style={{ marginTop: 6 }}>{shown.info}</T>
          <Strip id={shown.image} />
        </>}
        {view !== phase && <Btn kind="link" title={`Back to ${p.name}`} onPress={() => setView(phase)} />}
      </View>

      <Row style={{ gap: 6, marginTop: 16 }}>
        <Pill text={typeHint[q.type] || 'Question'} color={C.warn} />
        {q.cj ? <Pill text={q.cj} /> : null}
      </Row>
      <Text style={s.stem}>{q.stem}</Text>
      <Strip id={q.image} />
      <ItemView q={q} a={a} set={setA} />
      <Btn title={number === total ? 'Finish case' : 'Next'} disabled={!isComplete(q, a)} onPress={next} style={{ marginTop: 16 }} />
      <T small mute style={{ marginTop: 8 }}>You cannot change this answer after you tap {number === total ? 'Finish' : 'Next'}.</T>
    </Screen>
  );
}
const s = StyleSheet.create({
  big: { color: C.blue2, fontSize: 52, fontWeight: '800' },
  lbl: { color: C.silver, fontWeight: '700', marginTop: 10, marginBottom: 2 },
  tabs: { flexDirection: 'row', gap: 6, marginTop: 10 },
  tab: { flex: 1, minHeight: 44, borderRadius: 8, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel },
  tabOn: { backgroundColor: C.blue, borderColor: C.blue },
  tabT: { color: C.ink, fontWeight: '700', fontSize: 14 },
  info: { backgroundColor: C.panel, borderRadius: 12, padding: 14, marginTop: 8, borderWidth: 1, borderColor: C.line },
  infoH: { color: C.silver, fontWeight: '700', fontSize: 15, minHeight: 28 },
  stem: { color: C.ink, fontSize: 19, lineHeight: 27, fontWeight: '500', marginVertical: 12 },
});
