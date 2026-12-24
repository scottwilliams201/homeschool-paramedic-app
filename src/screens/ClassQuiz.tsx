// The class quiz: 20 questions before using the app and 20 matched ones after, so the instructor can see what changed.
// No answers are shown until both are done, because the same topics come up in the second quiz.
import React, { useRef, useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import { C, SHORT } from '../theme';
import { Screen, H1, H2, T, Btn, Card, Pill, Row, Bar } from '../ui';
import { classQuiz as questions, questionById } from '../bank';
import { isCorrect } from '../model';
import { newId, QuizTaken, useStore } from '../store';
import { ClassQuizState } from '../account';
import { confirm } from '../dialog';
import { ItemView, Strip } from '../ItemView';

const score = (t: { answers: { ok: boolean }[] }) => t.answers.filter(a => a.ok).length;

export function ClassQuiz({ quiz, close }: { quiz: ClassQuizState; close: () => void }) {
  const { queue } = useStore();
  // Fixed when the student starts: finishing changes what quiz.stage says.
  const [run, setRun] = useState<Pick<QuizTaken, 'stage' | 'form' | 'level'> & { qs: ReturnType<typeof questions> } | null>(null);
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const answers = useRef<QuizTaken['answers']>([]);

  if (!run && quiz.stage) {
    const first = quiz.stage === 'before', qs = questions(quiz.level, quiz.form);
    return (
      <Screen>
        <H1>{first ? 'Before you start' : 'The second class quiz'}</H1>
        <T>{first ? `Take this ${qs.length}-question quiz before you use the rest of the app. You’ll take another one at the end, and the two together show how much the app helped.`
          : `${qs.length} new questions on the same topics as your first quiz. When you finish, you’ll see both scores and every answer.`}</T>
        <Card>
          <T>• It takes about 15 minutes.</T>
          <T>• Answer from memory. If you don’t know one, take your best guess.</T>
          <T>• Once you go to the next question, you can’t go back.</T>
          <T>• Your instructor sees your score. The point is to test the app, not you.</T>
        </Card>
        <Btn title="Start the quiz" onPress={() => { answers.current = []; setI(0); setPick(null); setRun({ stage: quiz.stage!, form: quiz.form, level: quiz.level, qs }); }} style={{ marginTop: 16 }} />
        <Btn kind="link" title="Not now" onPress={close} style={{ alignItems: 'center' }} />
      </Screen>
    );
  }

  if (run && i < run.qs.length) {
    const q = run.qs[i], last = i + 1 === run.qs.length;
    const next = () => {
      answers.current.push({ q: q.id, area: q.area, pick: pick!, ok: isCorrect(q, [pick!], null) });
      if (last) queue(o => { o.quizzes.push({ id: newId(), stage: run.stage, form: run.form, level: run.level, at: Date.now(), answers: answers.current }); });
      setPick(null); setI(i + 1);
    };
    return (
      <Screen key={i}>
        <Bar value={i / run.qs.length} h={6} />
        <Row style={{ justifyContent: 'space-between', marginVertical: 8 }}>
          <Pill text={`${i + 1} of ${run.qs.length}`} />
          <Btn kind="link" title="Leave quiz" onPress={() => confirm('Leave the quiz?', 'Your answers so far won’t be saved, and you’ll start over next time.', 'Leave', close)} />
        </Row>
        <Text style={s.stem}>{q.stem}</Text>
        <Strip id={q.image} />
        <ItemView q={q} a={{ sel: pick === null ? [] : [pick], ord: null }} set={a => setPick(a.sel[0])} />
        <Btn title={last ? 'Finish' : 'Next'} disabled={pick === null} onPress={next} style={{ marginTop: 16 }} />
      </Screen>
    );
  }

  const { before, after } = quiz;
  if (!before) return null;
  if (!after) return (
    <Screen>
      <H1>First quiz done</H1>
      <Row style={{ gap: 20, marginVertical: 10 }}>
        <Text style={s.big}>{score(before)}</Text>
        <T mute style={{ flex: 1 }}>of {before.answers.length} correct. That’s your starting point.</T>
      </Row>
      <T>You’ll go over the answers after the second quiz, which your instructor opens at the end. Until then, the app is yours: practice, play the games and work on your weak spots.</T>
      <Btn title="Start studying" onPress={close} style={{ marginTop: 16 }} />
    </Screen>
  );

  const gain = score(after) - score(before);
  return (
    <Screen>
      <H1>{gain > 0 ? `You got ${gain} more right` : 'Your class quizzes'}</H1>
      <Row style={{ gap: 28, marginVertical: 10 }}>
        {([['Before', before], ['After', after]] as const).map(([name, t]) => (
          <Text key={name} style={{ color: C.mute, fontSize: 16 }}><Text style={s.big}>{score(t)}</Text> of {t.answers.length}{'\n'}{name}</Text>
        ))}
      </Row>
      <Btn title="Back to my progress" onPress={close} style={{ marginVertical: 6 }} />
      {([['Second quiz', after], ['First quiz', before]] as const).map(([name, t]) => (
        <React.Fragment key={name}>
          <H2 style={{ marginTop: 20 }}>{name}</H2>
          {t.answers.map((a, k) => {
            const q = questionById(a.q);
            return q && (
              <Card key={a.q} style={{ borderColor: a.ok ? C.ok : C.bad }}>
                <Row style={{ gap: 6 }}>
                  <Pill text={`${k + 1}. ${SHORT[q.area]}`} />
                  <Pill text={a.ok ? 'Correct' : 'Incorrect'} color={a.ok ? C.ok : C.bad} />
                </Row>
                <T style={{ marginTop: 8, fontWeight: '600' }}>{q.stem}</T>
                {!a.ok && <><Text style={s.lbl}>Your answer</Text><T small>{q.choices[a.pick]}</T></>}
                <Text style={s.lbl}>{a.ok ? 'Answer' : 'Correct answer'}</Text>
                <T small>{q.choices[q.answer!]}</T>
                <Text style={s.lbl}>Why</Text>
                <T small>{q.rationale}</T>
              </Card>
            );
          })}
        </React.Fragment>
      ))}
    </Screen>
  );
}
const s = StyleSheet.create({
  big: { color: C.blue2, fontSize: 60, fontWeight: '800' },
  stem: { color: C.ink, fontSize: 19, lineHeight: 27, fontWeight: '500', marginBottom: 12 },
  lbl: { color: C.silver, fontWeight: '700', marginTop: 10, marginBottom: 2 },
});
