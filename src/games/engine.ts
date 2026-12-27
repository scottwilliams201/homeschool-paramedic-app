// The shared engine for timed games: what a game is, dealing a round, points and the board.
// src/screens/Game.tsx plays any Game. The database works out points with the same rule
// (round_points in supabase/schema.sql), so change both together.

import type { Log } from '../model';

export interface GameQ {
  id: string;
  stem: string;
  choices: string[];        // 2 to 4; shown in a new order every time
  answer: number;           // index into choices
  rationale: string;        // shown after each answer
  strip?: string;           // optional six-second rhythm strip, as SVG text with a viewBox
  once?: string;            // questions sharing this value never land in the same round
}
export interface Game {
  id: string;               // up to 30 letters, digits or dashes. Each id has its own high score board; never change it once people have played
  title: string;
  pitch: string;            // one line on the home screen card
  intro: string;            // how to play, on the start screen
  pool: () => GameQ[];      // everything that may be asked, for the student's current level; an empty list hides the game
  locked?: (log: Log) => string | null;   // why the student can't play yet, shown in place of the Play button; null when open
  home?: false;             // leave it off the home screen, for games opened from somewhere else
}

export const ROUND = 10;
export const SECONDS = 20;
export type Hit = [ok: 0 | 1, ms: number];      // one answer: right or wrong, and how long it took

export function points(ok: boolean, ms: number, streak: number) { // streak counts this answer
  if (!ok) return 0;
  const t = Math.min(SECONDS * 1000, Math.max(0, ms));
  return 500 + Math.round(500 - t / 40) + 100 * Math.min(5, streak - 1);
}
export function tally(hits: Hit[]) {
  let total = 0, streak = 0, best = 0, correct = 0;
  for (const [ok, ms] of hits) {
    streak = ok ? streak + 1 : 0;
    if (ok) correct++;
    best = Math.max(best, streak);
    total += points(!!ok, ms, streak);
  }
  return { total, streak, best, correct };
}

const shuffle = <T,>(a: T[]): T[] => {
  const n = [...a];
  for (let i = n.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [n[i], n[j]] = [n[j], n[i]]; }
  return n;
};
export function deal(game: Game, count = ROUND): GameQ[] {
  const seen = new Set<string>(), out: GameQ[] = [];
  for (const q of shuffle(game.pool())) {
    if (out.length === count) break;
    const key = q.once ?? q.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const order = shuffle(q.choices.map((_, k) => k));
    out.push({ ...q, choices: order.map(k => q.choices[k]), answer: order.indexOf(q.answer) });
  }
  return out;
}

// Players show as three initials, like an old arcade machine, with a city and state only if they chose to add one.
export interface Tag { initials: string; city: string | null; state: string | null }
export interface Player extends Tag { rank: number; points: number; me: boolean }
export interface Board { rows: Player[]; me: { initials: string | null; city: string | null; state: string | null; rank: number | null; points: number | null } }

export const STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR GU VI AS MP'.split(' ');
export const cityOk = (c: string) => /^[A-Za-z][A-Za-z .'-]{0,27}$/.test(c);
export const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] || 'TH');
