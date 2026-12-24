import raw from '../assets/bank.json';
import { AREAS } from './theme';

export type QType = 'single' | 'multi' | 'order' | 'ecg' | 'dragdrop' | 'matrix';
export interface Question {
  id: string; type: QType; area: string; topic: string; detail: string; difficulty: 1 | 2 | 3;
  stem: string; choices: string[]; rationale: string; cj?: string;
  answer?: number; answers?: number[]; answerOrder?: number[]; image?: string;
  options?: { text: string; group?: string }[]; slots?: { label: string; answer: number }[];
  rows?: string[]; columns?: string[];
  track?: string; level?: string;
}
export type Level = 'EMT' | 'AEMT' | 'Paramedic';
export interface Phase { name: string; info: string; image?: string; items: Question[] }
export interface Case { id: string; title: string; area: string; topic: string; difficulty: 1 | 2 | 3; phases: Phase[]; track?: string; level?: string }
export type Form = 'A' | 'B';
type Pair = [string, string]; // the version A question and its version B match
export interface Topic { name: string; area: string }

const data = raw as unknown as { version: string; questions: Question[]; ecg: Record<string, string>; cases: Case[]; quiz?: { common: Pair[]; EMT: Pair[]; AEMT: Pair[] } };
export const ECG: Record<string, string> = data.ecg;
export const BANK_VERSION = data.version;

// What the current student studies. EMTs get EMT refresher items, Advanced EMTs get EMT and AEMT items,
// paramedic students get the paramedic bank. Set by applyLevel before anything is drawn.
export let QUESTIONS: Question[] = [];
export let CASES: Case[] = [];
export let TOPICS: Topic[] = [];
export let ITEMS: Question[] = []; // every scored item: the core bank plus the items inside case studies
export let REFRESHER = false;      // true when showing EMT/AEMT content
export let LEVEL: Level = 'Paramedic'; // the student's own level, even while REFRESHER is false for lack of questions

const fits = (x: { track?: string; level?: string }, l: Level) =>
  l === 'Paramedic' ? x.track !== 'refresher' : x.track === 'refresher' && (l === 'AEMT' || x.level === 'EMT');

// The before and after class quiz for EMTs and Advanced EMTs: two matched versions, so the second one isn't a memory test.
const quizPairs = (l: Level) => l === 'Paramedic' || !data.quiz ? [] : [...data.quiz.common, ...data.quiz[l]];
export const hasClassQuiz = (l: Level) => quizPairs(l).length > 0;
export const questionById = (id: string) => data.questions.find(q => q.id === id);
export const classQuiz = (l: Level, form: Form) =>
  quizPairs(l).map(p => questionById(p[form === 'A' ? 0 : 1])).filter((q): q is Question => !!q);

let current = '';
// holdQuiz keeps the class quiz questions out of practice until the student has taken both quizzes.
export function applyLevel(l: Level, holdQuiz = false) {
  if (current === l + holdQuiz) return;
  current = l + holdQuiz;
  LEVEL = l;
  // Until EMT-level questions are in the bank, EMTs see the paramedic questions rather than an empty app.
  const use: Level = data.questions.some(q => fits(q, l)) ? l : 'Paramedic';
  REFRESHER = use !== 'Paramedic';
  const held = new Set(holdQuiz ? quizPairs(use).flat() : []);
  QUESTIONS = data.questions.filter(q => fits(q, use) && !held.has(q.id));
  CASES = (data.cases || []).filter(c => fits(c, use));
  ITEMS = [...QUESTIONS, ...CASES.flatMap(c => c.phases.flatMap(p => p.items))];
  TOPICS = [];
  for (const a of AREAS) for (const q of QUESTIONS)
    if (q.area === a && !TOPICS.some(t => t.name === q.topic)) TOPICS.push({ name: q.topic, area: a });
}
applyLevel('Paramedic');

// The case a question belongs to, and how far into it. Case questions make no sense without the patient's story.
const inCase = new Map((data.cases || []).flatMap(c => c.phases.flatMap((p, k) => p.items.map(q => [q.id, { c, phase: k }] as const))));
export const caseOf = (id: string) => inCase.get(id);

// Six-second rhythm strips for Beat the Monitor, open to every level. 12-leads are too wide to read against a clock.
export const wide = (xml?: string) => { const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(xml || ''); return !!m && +m[1] / +m[2] > 4; };
export const STRIPS = data.questions.filter(q => q.type === 'ecg' && q.choices.length === 4 && wide(ECG[q.image!]));

// Every question in the bank at any level, for the instructor dashboard's "most missed" list.
export const questionIndex = () => [...data.questions, ...(data.cases || []).flatMap(c => c.phases.flatMap(p => p.items))]
  .map(q => ({ id: q.id, stem: q.stem, topic: q.topic, area: q.area }));
