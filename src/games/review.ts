// End-of-topic review games: one timed game for each of the five areas, unlocked when a student has worked
// through most of that area. Each level has its own ids, so EMTs, Advanced EMTs and paramedic students
// never share a high score board. Don't change an id once people have played.
import { ECG, wide, LEVEL, Level, QUESTIONS, Question, REFRESHER } from '../bank';
import { AREAS, SHORT } from '../theme';
import type { Log } from '../model';
import type { Game, GameQ } from './engine';

type Area = typeof AREAS[number];
const SLUG: Record<Area, string> = {
  'Airway, Respiration & Ventilation': 'airway', 'Cardiology & Resuscitation': 'cardiology', 'Trauma': 'trauma',
  'Medical & OB/GYN': 'medical', 'EMS Operations': 'operations',
};
const SUFFIX: Record<Level, string> = { Paramedic: '', EMT: '-emt', AEMT: '-aemt' };

export const FINISH_SHARE = 0.6;  // same share of the questions that the readiness score calls core prep done
const MAX_READING = 300;          // characters of question plus choices that are fair to read against a 20-second clock
const MIN_POOL = 10;              // one full round

function toGame(q: Question): GameQ | null {
  if ((q.type !== 'single' && q.type !== 'ecg') || q.answer === undefined || q.choices.length > 4) return null;
  if (q.stem.length + q.choices.join('').length > MAX_READING) return null;
  const strip = q.image ? ECG[q.image] : undefined;
  if (strip && !wide(strip)) return null;   // 12-leads are too tall for the game's picture slot
  return { id: q.id, stem: q.stem, choices: q.choices, answer: q.answer, rationale: q.rationale, ...(strip ? { strip } : {}) };
}

// The bank shows paramedic questions to EMTs until their own are approved. A timed game shouldn't,
// so review games stay hidden for them until then.
const showing = (level: Level) => LEVEL === level && REFRESHER === (level !== 'Paramedic');

export function areaProgress(log: Log, area: string) {
  const qs = QUESTIONS.filter(q => q.area === area);
  const needed = Math.ceil(qs.length * FINISH_SHARE);
  const answered = qs.filter(q => log[q.id]?.length).length;
  return { answered, needed, left: Math.max(0, needed - answered) };
}

const make = (area: Area, level: Level): Game => ({
  id: `review-${SLUG[area]}${SUFFIX[level]}`,
  title: `${SHORT[area]} review`,
  pitch: `You finished ${SHORT[area]}. See how fast you know it.`,
  intro: `Ten questions from across ${SHORT[area]}, 20 seconds each.`,
  home: false,   // opened from the topic list and the results screen instead
  pool: () => {
    if (!showing(level)) return [];
    const qs = QUESTIONS.filter(q => q.area === area).map(toGame).filter((q): q is GameQ => !!q);
    return qs.length >= MIN_POOL ? qs : [];
  },
  locked: log => {
    const { left } = areaProgress(log, area);
    return left ? `Answer ${left} more ${SHORT[area]} question${left === 1 ? '' : 's'} to unlock` : null;
  },
});

export const REVIEW_GAMES: Game[] = (['Paramedic', 'EMT', 'AEMT'] as Level[]).flatMap(l => AREAS.map(a => make(a, l)));

// The current student's review game for an area, or undefined when their level has none yet.
export const reviewGame = (area: string) => REVIEW_GAMES.find(g => g.id === `review-${SLUG[area as Area]}${SUFFIX[LEVEL]}` && g.pool().length > 0);
