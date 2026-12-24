// Competency model carried over from the web tutor: recency-weighted Bayesian score per topic.
import { QUESTIONS, TOPICS, CASES, ITEMS, Question } from './bank';
import { AREAS } from './theme';

export type Log = Record<string, number[]>; // question id -> last 5 results, 1 right, 0 wrong
export type Status = 'new' | 'weak' | 'dev' | 'strong';
export interface TopicStat { m: number; a: number; st: Status }

const W = [0.6, 0.7, 0.8, 0.9, 1];

export function topicStat(log: Log, name: string): TopicStat {
  let c = 0, n = 0, a = 0;
  for (const q of ITEMS) {
    if (q.topic !== name) continue;
    const L = log[q.id] || []; const off = W.length - L.length;
    L.forEach((v, i) => { const w = W[off + i] * (0.8 + q.difficulty * 0.2); n += w; c += v * w; a++; });
  }
  const m = (c + 1) / (n + 2);
  const st: Status = a < 2 ? 'new' : m < 0.6 ? 'weak' : m < 0.8 ? 'dev' : 'strong';
  return { m, a, st };
}

export function areaStat(log: Log, area: string): { m: number | null; a: number } {
  const ts = TOPICS.filter(t => t.area === area).map(t => topicStat(log, t.name)).filter(t => t.a > 0);
  if (!ts.length) return { m: null, a: 0 };
  return { m: ts.reduce((s, t) => s + t.m, 0) / ts.length, a: ts.reduce((s, t) => s + t.a, 0) };
}

const shuffle = <T,>(xs: T[]) => xs.map(x => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]);

// Adaptive pick: weak and untested topics first, unseen or missed questions first, difficulty matched to mastery.
export function pick(log: Log, n: number, filter: (q: Question) => boolean = () => true): Question[] {
  const cache: Record<string, TopicStat> = {};
  const ts = (name: string) => cache[name] || (cache[name] = topicStat(log, name));
  const score = (q: Question) => {
    const t = ts(q.topic); const L = log[q.id] || [];
    let s = t.st === 'new' ? 3 : t.st === 'weak' ? 2.6 : t.st === 'dev' ? 1.6 : 0.5;
    if (!L.length) s += 1; else if (L[L.length - 1] === 0) s += 1.4; else s -= 0.6 * L.length;
    const target = t.m < 0.55 ? 1 : t.m < 0.75 ? 2 : 3; s -= Math.abs(q.difficulty - target) * 0.35;
    return s + Math.random() * 0.8;
  };
  return shuffle(QUESTIONS.filter(filter).map(q => [score(q), q] as const).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]));
}

// Diagnostic: 20 questions, round-robin across the five areas, least-tested topics first, moderate difficulty.
export function diagnostic(log: Log, size = 20): Question[] {
  const by = AREAS.map(a => TOPICS.filter(t => t.area === a)
    .map(t => ({ t, s: topicStat(log, t.name).a + Math.random() })).sort((x, y) => x.s - y.s).map(x => x.t));
  const picked = [];
  for (let i = 0; picked.length < size && by.some(l => l.length); i++) { const l = by[i % by.length]; if (l.length) picked.push(l.shift()!); }
  const out: Question[] = [];
  for (const t of picked) {
    const qs = QUESTIONS.filter(q => q.topic === t.name && q.type === 'single')
      .sort((a, b) => Math.abs(a.difficulty - 2) - Math.abs(b.difficulty - 2) || Math.random() - 0.5);
    if (qs[0]) out.push(qs[0]);
  }
  return shuffle(out);
}

// My Misses: a question goes on the list when it's answered wrong and comes off after this many right answers in a row.
// Worked out from the log, so it follows the student to a new phone. The log keeps the last 5 answers, which is enough.
export const GOT_IT = 2;
export function rightInARow(L: number[] = []) { let n = 0; while (n < L.length && L[L.length - 1 - n]) n++; return n; }
export const isMiss = (L: number[] = []) => L.includes(0) && rightInARow(L) < GOT_IT;
export const misses = (log: Log) => ITEMS.filter(q => isMiss(log[q.id]));
// Questions still missed on the last try come before ones that need just one more right answer.
export const pickMisses = (log: Log, n: number) =>
  shuffle(misses(log)).sort((a, b) => rightInARow(log[a.id]) - rightInARow(log[b.id])).slice(0, n);

// sel holds: single/ecg [choice]; multi chosen choices; dragdrop option index per slot (-1 empty); matrix column per row (-1 empty).
export function isCorrect(q: Question, sel: number[], order: number[] | null): boolean {
  if (q.type === 'dragdrop') return !!q.slots && q.slots.every((sl, k) => sel[k] === sl.answer);
  if (q.type === 'matrix') return !!q.answers && q.answers.every((a, k) => sel[k] === a);
  if (q.type === 'multi') return [...(q.answers || [])].sort().join() === [...sel].sort().join();
  if (q.type === 'order') return (order || []).join() === (q.answerOrder || []).join();
  return sel[0] === q.answer;
}

// "Ready to test" estimate, shown only after the student has done the work.
// Gate (Scott, 2026-12-17): a major portion of the core bank AND most of the exam-format case studies.
// Score: core knowledge weighted like the National Registry paramedic exam's content areas (midpoints of the
// published ranges, clinical judgment spread over the clinical areas), blended with case-study performance,
// which stands in for the exam's clinical judgment share (34-38%).
// Source: https://nremt.org/Handbooks/Certification-Examinations/Examinations-Content
export const READY = {
  target: 0.8,             // aim for this before booking the exam
  coreShare: 0.6,          // answer at least 60% of the core bank at least once
  casesShare: 0.75,        // complete at least 75% of the case studies...
  casesMax: 20,            // ...but never more than 20 of them
  caseWeight: 0.36,        // share of the score that comes from case studies
  fullCreditAnswers: 4,    // a topic earns full credit after about 4 answers
};
const BLUEPRINT: Record<string, number> = (() => {
  const mid: Record<string, number> = { 'Airway, Respiration & Ventilation': 10, 'Cardiology & Resuscitation': 12, 'Trauma': 8, 'Medical & OB/GYN': 26, 'EMS Operations': 10 };
  const cj = 36, clinical = ['Airway, Respiration & Ventilation', 'Cardiology & Resuscitation', 'Trauma', 'Medical & OB/GYN'];
  const clinTotal = clinical.reduce((s, a) => s + mid[a], 0);
  const w: Record<string, number> = {};
  for (const a of AREAS) w[a] = mid[a] + (clinical.includes(a) ? cj * mid[a] / clinTotal : 0);
  const total = Object.values(w).reduce((s, x) => s + x, 0);
  for (const a of AREAS) w[a] /= total;
  return w;
})();

export type CaseLog = Record<string, { score: number; at: number; tries: number }>;
export interface Readiness {
  unlocked: boolean; pct: number | null;
  coreAnswered: number; coreNeeded: number; coreDone: boolean;
  casesDone: number; casesNeeded: number; casesComplete: boolean;
  covered: number; topics: number; caseScore: number | null; coreScore: number;
}
export function readiness(log: Log, caseLog: CaseLog): Readiness {
  let coreScore = 0, covered = 0;
  for (const area of AREAS) {
    const ts = TOPICS.filter(t => t.area === area).map(t => topicStat(log, t.name));
    const score = ts.length ? ts.reduce((s, t) => s + (t.a ? t.m * Math.min(1, t.a / READY.fullCreditAnswers) : 0), 0) / ts.length : 0;
    ts.forEach(t => { if (t.a >= 2) covered++; });
    coreScore += BLUEPRINT[area] * score;
  }
  const coreAnswered = QUESTIONS.filter(q => log[q.id]?.length).length;
  const coreNeeded = Math.ceil(QUESTIONS.length * READY.coreShare);
  const done = CASES.filter(c => caseLog[c.id]);
  const casesNeeded = Math.min(READY.casesMax, Math.ceil(CASES.length * READY.casesShare));
  const caseScore = done.length ? done.reduce((s, c) => s + caseLog[c.id].score, 0) / done.length : null;
  const coreDone = coreAnswered >= coreNeeded;
  const casesComplete = done.length >= casesNeeded;
  const unlocked = coreDone && casesComplete;
  const pct = unlocked ? (1 - READY.caseWeight) * coreScore + READY.caseWeight * (caseScore ?? 0) : null;
  return { unlocked, pct, coreAnswered, coreNeeded, coreDone, casesDone: done.length, casesNeeded, casesComplete, covered, topics: TOPICS.length, caseScore, coreScore };
}
