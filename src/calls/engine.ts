// Run the Call: a crew works one patient together. This file is the rules: who does what, how votes are
// counted, and how the patient responds. It touches no screen and no database.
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
export interface Crew { id: CrewId; health: number; log: (number | null)[][] }    // log[beat][role]: the choice the crew went with
export interface Shared { stage: 'brief' | 'beat' | 'end'; call: string; beat: number; secs: number; crews: Crew[]; played: string[]; wins: Partial<Record<CrewId, number>> }
export type Move = Partial<Record<Role, number>>;

export const crewName = (id: CrewId) => id === 'all' ? 'The crew' : `${id} shift`;
export const crewOf = (p: { team?: Shift | null }): CrewId => p.team ?? 'all';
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
// A key decision counts double, so a perfect call ends at exactly 100. Crew size never matters: each role makes one decision.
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
export function resolve(crew: Crew, beat: Beat, players: Seat[]): Crew {
  const mine = players.filter(p => crewOf(p) === crew.id);
  const picks = ROLES.map(r => vote(mine, r, beat.jobs[r].choices.length));
  const change = ROLES.reduce((n, r, i) => n + WORTH[mark(beat.jobs[r], picks[i])] * (beat.jobs[r].key ? 2 : 1), 0);
  return { ...crew, health: Math.max(0, Math.min(100, crew.health + change)), log: [...crew.log, picks] };
}
export const rightCount = (call: Call, crew: Crew) => crew.log.reduce((n, picks, b) => n + picks.filter((k, i) => mark(call.beats[b].jobs[ROLES[i]], k) === 'right').length, 0);
// Best patient first; all crews tied for the best win.
export function winners(crews: Crew[]): CrewId[] {
  const top = Math.max(...crews.map(c => c.health));
  return crews.filter(c => c.health === top).map(c => c.id);
}
// What a crew's monitor shows: how the last beat ended, unless the new scene changes it.
export function vitals(call: Call, beat: number, crew: Crew): Vitals {
  if (crew.log.length > beat) return call.beats[beat].ends[band(crew.health)].mon;
  return call.beats[beat].mon ?? (beat ? call.beats[beat - 1].ends[band(crew.health)].mon : call.mon);
}
