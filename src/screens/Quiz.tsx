import React, { useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { C, SHORT } from '../theme';
import { Screen, T, Btn, Pill, Row } from '../ui';
import { caseOf, Question } from '../bank';
import { GOT_IT, isCorrect, isMiss, rightInARow } from '../model';
import { useStore } from '../store';
import { useFeedback } from '../Feedback';
import { blankAnswer, describe, isComplete, ItemView, key, Strip } from '../ItemView';

export interface Session { qs: Question[]; label: string; kind: 'diag' | 'practice' | 'misses' }
export interface Result { q: Question; ok: boolean }

const KIND: Record<string, string> = { multi: 'Select all that apply', order: 'Put in order', ecg: 'ECG strip', dragdrop: 'Drag and drop', matrix: 'Options box' };
const L = 'ABCDEF';

export function Quiz({ session, onDone, onRequest, needPro }: { session: Session; onDone: (r: Result[]) => void; onRequest: (t: string) => void; needPro: () => boolean }) {
  const { log, record, videos, reqs } = useStore();
  const feedback = useFeedback();
  const [i, setI] = useState(0);
  const [qs, setQs] = useState(session.qs);       // grows in My Misses: a question missed again goes to the back of the line
  const [sel, setSel] = useState<number[]>(() => blankAnswer(qs[0]).sel);
  const [ord, setOrd] = useState<number[] | null>(() => blankAnswer(qs[0]).ord);
  const [storyOpen, setStoryOpen] = useState(true);
  const [done, setDone] = useState(false);
  const [ok, setOk] = useState(false);
  const res = useRef<Result[]>([]);
  const q = qs[i];
  const story = caseOf(q.id);

  const grade = (s: number[], o: number[] | null) => {
    const good = isCorrect(q, s, o);
    setOk(good); setDone(true); record(q, good); res.current.push({ q, ok: good });
    if (!good && session.kind === 'misses') setQs(all => [...all, q]);
  };
  const tap = (k: number) => {
    if (done) return;
    if (q.type === 'multi') { setSel(p => p.includes(k) ? p.filter(x => x !== k) : [...p, k]); return; }
    setSel([k]); grade([k], null);
  };
  const move = (p: number, d: number) => setOrd(o => { if (!o) return o; const n = [...o]; [n[p], n[p + d]] = [n[p + d], n[p]]; return n; });
  const next = () => {
    if (i + 1 >= qs.length) { onDone(res.current); return; }
    const a = blankAnswer(qs[i + 1]);
    setI(i + 1); setSel(a.sel); setOrd(a.ord); setDone(false); setStoryOpen(true);
  };
  const v = videos[q.topic];
  const right = (k: number) => q.type === 'multi' ? !!q.answers?.includes(k) : k === q.answer;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Screen key={i}>
        <View style={s.prog}><View style={[s.progFill, { width: `${(i / qs.length) * 100}%` }]} /></View>
        <Row style={{ gap: 6, marginBottom: 12 }}>
          <Pill text={`${i + 1} of ${qs.length}`} />
          {KIND[q.type] && <Pill text={KIND[q.type]} color={C.warn} />}
          <Pill text={SHORT[q.area]} />
          <Pill text={q.topic} />
          <Pill text={['', 'Easy', 'Moderate', 'Hard'][q.difficulty]} />
        </Row>
        {story && (
          <View style={[s.fb, { marginTop: 0, marginBottom: 14 }]}>
            <Pressable onPress={() => setStoryOpen(!storyOpen)} accessibilityRole="button" accessibilityState={{ expanded: storyOpen }}>
              <Text style={s.story}>{storyOpen ? '▾' : '▸'} From the case: {story.c.title}</Text>
            </Pressable>
            {storyOpen && story.c.phases.slice(0, story.phase + 1).map(p => (
              <View key={p.name} style={{ marginTop: 8 }}>
                <T small mute>{p.name}</T>
                <T>{p.info}</T>
                {p.image !== q.image && <Strip id={p.image} />}
              </View>
            ))}
          </View>
        )}
        <Text style={s.stem}>{q.stem}</Text>

        <Strip id={q.image} />

        {q.type === 'order' && ord ? (
          <View>
            <T small mute>Use the arrows to move each step. Top is first.</T>
            {ord.map((ci, p) => {
              const st = done ? (q.answerOrder![p] === ci ? C.ok : C.bad) : C.line;
              return (
                <View key={ci} style={[s.ord, { borderColor: st }]}>
                  <Text style={s.num}>{p + 1}</Text>
                  <Text style={[s.choiceT, { flex: 1 }]}>{q.choices[ci]}</Text>
                  {!done && <>
                    <Btn kind="sec" title="▲" onPress={() => move(p, -1)} disabled={p === 0} style={s.mv} />
                    <Btn kind="sec" title="▼" onPress={() => move(p, 1)} disabled={p === ord.length - 1} style={s.mv} />
                  </>}
                </View>
              );
            })}
            {done && !ok && (
              <View style={s.fb}>
                <Text style={s.fbH}>Correct order</Text>
                {q.answerOrder!.map((ci, n) => <T key={ci}>{n + 1}. {q.choices[ci]}</T>)}
              </View>
            )}
            {!done && <Btn title="Check order" onPress={() => grade([], ord)} style={{ marginTop: 10 }} />}
          </View>
        ) : q.type === 'dragdrop' || q.type === 'matrix' ? (
          done ? (
            <View style={s.fb}>
              {!ok && <><Text style={s.story}>Your answer</Text>{describe(q, sel, null).map(l => <T key={l}>{l}</T>)}</>}
              <Text style={[s.story, !ok && { marginTop: 10 }]}>Correct answer</Text>
              {describe(q, key(q).sel, null).map(l => <T key={l}>{l}</T>)}
            </View>
          ) : (
            <View>
              <ItemView q={q} a={{ sel, ord: null }} set={a => setSel(a.sel)} />
              <Btn title="Check answer" disabled={!isComplete(q, { sel, ord: null })} onPress={() => grade(sel, null)} style={{ marginTop: 10 }} />
            </View>
          )
        ) : (
          <View>
            {q.choices.map((c, k) => {
              const picked = sel.includes(k);
              let border = picked && !done ? C.blue : C.line, bg = picked && !done ? C.blue + '22' : C.bg;
              if (done && right(k)) { border = C.ok; bg = C.ok + '1f'; } else if (done && picked) { border = C.bad; bg = C.bad + '1f'; }
              return (
                <Pressable key={k} onPress={() => tap(k)} disabled={done} accessibilityRole={q.type === 'multi' ? 'checkbox' : 'button'}
                  accessibilityState={{ checked: q.type === 'multi' ? picked : undefined, disabled: done }}
                  style={[s.choice, { borderColor: border, backgroundColor: bg }]}>
                  {q.type === 'multi' && <View style={s.box}><Text style={{ color: C.blue2, fontWeight: '800' }}>{picked ? '✓' : ''}</Text></View>}
                  <Text style={[s.choiceT, { flex: 1 }]}>{L[k]}. {c}{done && q.type === 'multi' && right(k) && !picked ? '  (missed)' : ''}</Text>
                </Pressable>
              );
            })}
            {q.type === 'multi' && !done && <Btn title="Check answer" disabled={!sel.length} onPress={() => grade(sel, null)} style={{ marginTop: 6 }} />}
          </View>
        )}

        {done && (
          <View style={s.fb}>
            <Text style={[s.fbH, { color: ok ? C.ok : C.bad }]}>{ok ? 'Correct.' : 'Not quite.'}</Text>
            <T style={{ marginTop: 4 }}>{q.rationale}</T>
            {session.kind === 'misses' && <T style={{ marginTop: 10, fontWeight: '700' }}>{!ok ? 'You’ll see this one again before you finish.'
              : isMiss(log[q.id]) ? `${rightInARow(log[q.id])} of ${GOT_IT} right in a row. Get it right again next time and it’s off your list.` : 'Got it. That one is off your list.'}</T>}
            {!ok && (
              <View style={s.vid}>
                {v ? <Btn title={`Watch: ${v.title || q.topic}`} onPress={() => { if (needPro()) WebBrowser.openBrowserAsync(v.url); }} />
                  : <>
                    <T mute small>No video on {q.topic} yet.</T>
                    {reqs[q.topic] ? <T mute small>You requested one.</T> : <Btn kind="sec" title="Request a video" onPress={() => onRequest(q.topic)} />}
                  </>}
              </View>
            )}
            <Btn kind="link" title="Report this question" onPress={() => feedback({ kind: 'report', id: q.id, stem: q.stem })} />
          </View>
        )}

        <Row style={{ justifyContent: 'space-between', marginTop: 18 }}>
          <Btn kind="sec" title="End session" onPress={() => onDone(res.current)} />
          {done && <Btn title={i + 1 < qs.length ? 'Next question' : 'See results'} onPress={next} />}
        </Row>
      </Screen>
    </View>
  );
}

const s = StyleSheet.create({
  prog: { height: 6, backgroundColor: C.line, borderRadius: 3, overflow: 'hidden', marginBottom: 14 },
  progFill: { height: '100%', backgroundColor: C.blue },
  stem: { color: C.ink, fontSize: 19, lineHeight: 27, fontWeight: '500', marginBottom: 14 },
  ecg: { marginBottom: 12, borderRadius: 8, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff7f7' },
  choice: { flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderRadius: 10, padding: 14, marginVertical: 5, minHeight: 52 },
  choiceT: { color: C.ink, fontSize: 16, lineHeight: 22 },
  box: { width: 24, height: 24, borderWidth: 2, borderColor: C.mute, borderRadius: 5, marginRight: 10, alignItems: 'center', justifyContent: 'center' },
  ord: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 2, borderRadius: 10, padding: 8, marginVertical: 5 },
  num: { color: C.blue2, fontSize: 20, fontWeight: '800', width: 24, textAlign: 'center' },
  mv: { minHeight: 44, paddingHorizontal: 12 },
  fb: { backgroundColor: C.panel, borderRadius: 12, padding: 16, marginTop: 14 },
  fbH: { color: C.ink, fontSize: 20, fontWeight: '800' },
  story: { color: C.silver, fontWeight: '700', fontSize: 15, minHeight: 24 },
  vid: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line, gap: 8 },
});
