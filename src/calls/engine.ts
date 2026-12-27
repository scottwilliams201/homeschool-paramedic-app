// Run the Call: the whole class saves one patient, handed from shift to shift. This file is the rules: whose turn
// it is, who does what, how votes are counted, and how the patient responds. It touches no screen and no database.
// Shifts work together here and never compete, and there are no points: see Class games in the README before changing that.
import raw from '../../assets/calls.json';
import type { Level } from '../bank';
import type { Seat, Shift } from '../live';

export type Role = 'lead' | 'airway' | 'meds' | 'monitor';
export const ROLES: Role[] = ['lead', 'airway', 'meds', 'monitor'];
export const ROLE: Record<Role, { name: string; job: string; tint: string }> = {
  lead: { name: 'Lead', job: 'Scene, family, radio and destination', tint: '#ffb547' },
  airway: { name: 'Airway', job: 'Breathing and oxygen', tint: '#7fb0ff' },
  meds: { name: 'Meds', job: 'Medicines and hands-on treatment', tint: '#4fd18b' },
  monitor: { name: 'Monitor', job: 'Vital signs and exam', tint: '#d9a0ff' },
};
export type Vitals = [hr: number | null, bp: string | null, rr: number | null, spo2: number | null];   // null: someone has to say it out loud
export interface Job { intel: string; ask: string; choices: string[]; marks: ('right' | 'weak' | 'harm')[]; why: string; key?: true }
export interface Beat { title: string; scene: string; mon?: Vitals; ends: { mon: Vitals; text: string }[]; jobs: Record<Role, Job> }   // ends: doing well, so-so, badly
export interface Call { id: string; level: 'EMT' | 'AEMT'; title: string; topic: string; dispatch: string; patient: string; mon: Vitals; beats: Beat[] }

// Approved calls only: scripts/build-bank.js copies them in.
export const CALLS = raw as unknown as Call[];
export const callsFor = (l: Level) => CALLS.filter(c => l !== 'EMT' || c.level === 'EMT');

// What the host shares with every phone. The big screen can pick up from this alone after a reload.
export type CrewId = Shift | 'all';
export interface Shared {
  stage: 'brief' | 'beat' | 'handoff' | 'end'; call: string; beat: number; secs: number;
  turns: CrewId[];                    // who works each beat
  health: number;
  log: (number | null)[][];           // log[beat][role]: the choice that was made
  played: string[];
}
export type Move = Partial<Record<Role, number>>;

export const crewName = (id: CrewId) => id === 'all' ? 'Everyone' : `${id} shift`;
export const crewOf = (p: { team?: Shift | null }): CrewId => p.team ?? 'all';
export const onDuty = (turn: CrewId, p: { team?: Shift | null }) => turn === 'all' || crewOf(p) === turn;
// Shifts take turns and all work the last beat together. `first` moves the opening shift along from call to call.
export function turnsFor(beats: number, crews: CrewId[], first = 0): CrewId[] {
  return Array.from({ length: beats }, (_, i) => i === beats - 1 || !crews.length ? 'all' : crews[(i + first) % crews.length]);
}
// If the shift that is up has nobody left in the room, someone who is there covers for it.
export function cover(turn: CrewId, crews: CrewId[]): CrewId {
  return turn === 'all' || crews.includes(turn) || !crews.length ? turn : crews.find(c => c > turn) ?? crews[0];
}
export const rolesOf = (role?: string | null) => ROLES.filter(r => (role || '').split(',').includes(r));

// Hands out jobs, crew by crew. With `turn` everyone gets a fresh job, moved along by that much; without it people
// keep theirs, newcomers join the job with the fewest hands, and a job left empty by someone who dropped out is filled.
export function assign(players: Pick<Seat, 'seat' | 'team' | 'role'>[], turn?: number): Map<number, string> {
  const out = new Map<number, string>();
  for (const id of new Set(players.map(crewOf))) {
    const crew = players.filter(p => crewOf(p) === id).sort((a, b) => a.seat - b.seat);
    const has = new Map(crew.map(p => [p.seat, turn == null ? rolesOf(p.role) : [] as Role[]]));
    const start = (turn || 0) % 4, order = [...ROLES.slice(start), ...ROLES.slice(0, start)];
    const hands = (r: Role) => crew.filter(p => has.get(p.seat)!.includes(r)).length;
    for (const p of crew) if (!has.get(p.seat)!.length) has.set(p.seat, [order.reduce((a, r) => hands(r) < hands(a) ? r : a)]);
    for (const r of order) if (!hands(r)) {
      const spare = crew.find(p => has.get(p.seat)!.length === 1 && hands(has.get(p.seat)![0]) > 1);
      if (spare) has.set(spare.seat, [r]);
      else { const p = crew.reduce((a, b) => has.get(b.seat)!.length < has.get(a.seat)!.length ? b : a); has.set(p.seat, [...has.get(p.seat)!, r]); }
    }
    for (const p of crew) out.set(p.seat, ROLES.filter(r => has.get(p.seat)!.includes(r)).join(','));
  }
  return out;
}

export const START = 60;
// A key decision counts double, so a perfect call ends at exactly 100. Class size never matters: each job makes one decision.
const WORTH = { right: 2, weak: -3, harm: -7, none: -5 };
export const band = (health: number) => health >= 60 ? 0 : health >= 35 ? 1 : 2;

// Most votes wins. On a tie, the pick of whoever joined first among those tied stands.
export function vote(players: Seat[], role: Role, choices: number): number | null {
  const picks = players.filter(p => rolesOf(p.role).includes(role)).sort((a, b) => a.seat - b.seat)
    .map(p => (p.move as Move | null)?.[role]).filter((k): k is number => Number.isInteger(k) && k! >= 0 && k! < choices);
  const count = (k: number) => picks.filter(x => x === k).length;
  return picks.length ? picks.reduce((a, k) => count(k) > count(a) ? k : a) : null;
}
export const mark = (job: Job, pick: number | null) => pick == null ? 'none' as const : job.marks[pick];
export function resolve(sh: Shared, beat: Beat, players: Seat[]): Shared {
  const crew = players.filter(p => onDuty(sh.turns[sh.beat], p));
  const picks = ROLES.map(r => vote(crew, r, beat.jobs[r].choices.length));
  const change = ROLES.reduce((n, r, i) => n + WORTH[mark(beat.jobs[r], picks[i])] * (beat.jobs[r].key ? 2 : 1), 0);
  return { ...sh, health: Math.max(0, Math.min(100, sh.health + change)), log: [...sh.log.slice(0, sh.beat), picks] };
}
// What the monitor shows: how the last beat ended, unless the new scene changes it.
export function vitals(call: Call, { beat, health, log }: Pick<Shared, 'beat' | 'health' | 'log'>): Vitals {
  if (log.length > beat) return call.beats[beat].ends[band(health)].mon;
  return call.beats[beat].mon ?? (beat ? call.beats[beat - 1].ends[band(health)].mon : call.mon);
}
