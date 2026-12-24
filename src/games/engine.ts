// The shared engine for timed games: what a game is, dealing a round, points and player names.
// src/screens/Game.tsx plays any Game. The database works out points with the same rule
// (round_points in supabase/schema.sql), so change both together.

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
export function deal(game: Game): GameQ[] {
  const seen = new Set<string>(), out: GameQ[] = [];
  for (const q of shuffle(game.pool())) {
    if (out.length === ROUND) break;
    const key = q.once ?? q.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const order = shuffle(q.choices.map((_, k) => k));
    out.push({ ...q, choices: order.map(k => q.choices[k]), answer: order.indexOf(q.answer) });
  }
  return out;
}

export interface Player { rank: number; points: number; correct: number; name: string | null; call: number; me: boolean }
export interface Board { rows: Player[]; me: { rank: number | null; points: number | null; showName: boolean; name: string | null; call: number } }

// Players go by a made-up call sign unless they choose to show their name.
const SIGNS = ['Rescue', 'Medic', 'Ladder', 'Engine', 'Falcon', 'Ranger', 'Beacon', 'Summit', 'Maverick', 'Echo', 'Comet', 'Bravo', 'Granite', 'Raven',
  'Lifeline', 'Phoenix', 'Thunder', 'Cobalt', 'Sierra', 'Atlas', 'Compass', 'Delta', 'Harbor', 'Nomad', 'Orbit'];
export const callSign = (n: number) => `${SIGNS[n % SIGNS.length]} ${Math.floor(n / SIGNS.length) % 90 + 10}`;
export const playerName = (p: { name: string | null; call: number }) => p.name || callSign(p.call);
