import raw from '../assets/bank.json';
import { AREAS } from './theme';

export type QType = 'single' | 'multi' | 'order' | 'ecg' | 'dragdrop' | 'matrix';
export interface Question {
  id: string; type: QType; area: string; topic: string; detail: string; difficulty: 1 | 2 | 3;
  stem: string; choices: string[]; rationale: string; cj?: string;
  answer?: number; answers?: number[]; answerOrder?: number[]; image?: string;
  options?: { text: string; group?: string }[]; slots?: { label: string; answer: number }[];
  rows?: string[]; columns?: string[];
}
export interface Phase { name: string; info: string; image?: string; items: Question[] }
export interface Case { id: string; title: string; area: string; topic: string; difficulty: 1 | 2 | 3; phases: Phase[] }
export interface Topic { name: string; area: string }

const data = raw as unknown as { version: string; questions: Question[]; ecg: Record<string, string>; cases: Case[] };
export const QUESTIONS: Question[] = data.questions;
export const ECG: Record<string, string> = data.ecg;
export const BANK_VERSION = data.version;
export const CASES: Case[] = data.cases || [];
export const CASE_ITEMS = CASES.reduce((n, c) => n + c.phases.reduce((m, p) => m + p.items.length, 0), 0);

export const TOPICS: Topic[] = [];
for (const a of AREAS) for (const q of QUESTIONS)
  if (q.area === a && !TOPICS.some(t => t.name === q.topic)) TOPICS.push({ name: q.topic, area: a });
