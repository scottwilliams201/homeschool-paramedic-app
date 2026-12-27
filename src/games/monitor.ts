import { ECG, STRIPS } from '../bank';
import { Game } from './engine';

// Every approved six-second strip in the question bank, so newly approved ones join by themselves.
export const MONITOR: Game = {
  id: 'monitor',
  title: 'Beat the Monitor',
  pitch: 'Call the rhythm off a running monitor before the clock runs out.',
  intro: '10 rhythms, each running on a live monitor. 20 seconds each. Read it, call it, and beat the clock.',
  pool: () => STRIPS.map(q => ({ id: q.id, stem: q.stem, choices: q.choices, answer: q.answer!, rationale: q.rationale, strip: ECG[q.image!], once: q.image })),
};
