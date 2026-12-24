// Turns the medication table into four-choice questions for the timed game.
import type { Med, MedLevel, MedUse } from './meds';

export type MedAsk = 'class' | 'drug' | 'mechanism' | 'indication' | 'dose';
export interface MedQuestion {
  id: string;           // stable, so results can be tracked per drug and per kind of question
  medId: string;
  ask: MedAsk;
  prompt: string;
  choices: string[];
  answer: number;       // index into choices
  explain: string;
}

const RANK: Record<MedLevel, number> = { EMT: 0, AEMT: 1, Paramedic: 2 };
export const inLevel = (needs: MedLevel, student: MedLevel) => RANK[needs] <= RANK[student];

type Rand = () => number;
function shuffle<T>(list: T[], rand: Rand): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const treats = (m: Med, key: string) => m.uses.some(u => u.key === key) || !!m.alsoFor?.includes(key);

/** Every question the table supports at this level. Kinds without three safe wrong answers are skipped.
 *  Unreviewed drugs are left out unless includeDrafts is set, which is only for Scott's preview. */
export function buildMedQuestions(meds: Med[], level: MedLevel, rand: Rand = Math.random, includeDrafts = false): MedQuestion[] {
  const pool = meds.filter(m => (includeDrafts || m.status === 'approved') && inLevel(m.level, level));
  const usesOf = (m: Med): MedUse[] => m.uses.filter(u => inLevel(u.level ?? m.level, level));
  const out: MedQuestion[] = [];

  const add = (med: Med, ask: MedAsk, suffix: string, prompt: string, right: string, wrong: string[], explain: string) => {
    const others = shuffle([...new Set(wrong)].filter(w => w !== right), rand).slice(0, 3);
    if (others.length < 3) return;
    const choices = shuffle([right, ...others], rand);
    out.push({ id: `med-${med.id}-${suffix}`, medId: med.id, ask, prompt, choices, answer: choices.indexOf(right), explain });
  };

  for (const m of pool) {
    const otherClass = pool.filter(o => o.drugClass !== m.drugClass);
    const otherMech = otherClass.filter(o => o.mechanism !== m.mechanism);
    const about = `${m.name}: ${m.drugClass}. ${m.mechanism}.`;

    add(m, 'class', 'class', `What class of drug is ${m.name}?`, m.drugClass, otherClass.map(o => o.drugClass), about);
    add(m, 'drug', 'from-class', `Which drug is in this class: ${m.drugClass}?`, m.name, otherClass.map(o => o.name), about);
    add(m, 'mechanism', 'mechanism', `How does ${m.name} work?`, m.mechanism, otherMech.map(o => o.mechanism), about);
    add(m, 'drug', 'from-mechanism', `Which drug works this way? ${m.mechanism}.`, m.name, otherMech.map(o => o.name), about);

    for (const u of usesOf(m)) {
      const why = `${m.name} for ${lowerFirst(u.text)}: ${u.dose}. ${m.mechanism}.`;
      // A wrong indication must be one this drug does not treat; a wrong drug must not treat this condition.
      const wrongUses = pool.flatMap(usesOf).filter(o => !treats(m, o.key)).map(o => o.text);
      const wrongDrugs = pool.filter(o => o.id !== m.id && !treats(o, u.key)).map(o => o.name);
      add(m, 'indication', `use-${u.key}`, `When would you give ${m.name}?`, u.text, wrongUses, why);
      add(m, 'drug', `from-use-${u.key}`, `Which drug fits this patient? ${u.text}.`, m.name, wrongDrugs, why);
      add(m, 'dose', `dose-${u.key}`, `Adult dose of ${m.name}? ${u.text}.`, u.dose, u.wrongDoses, why);
    }
  }
  return out;
}

/** One round: mixes the kinds of question and avoids asking about the same drug twice in a row. */
export function pickMedRound(all: MedQuestion[], size: number, rand: Rand = Math.random, asks?: MedAsk[]): MedQuestion[] {
  const left = shuffle(asks ? all.filter(q => asks.includes(q.ask)) : all, rand);
  const seen = { med: new Map<string, number>(), ask: new Map<MedAsk, number>() };
  const round: MedQuestion[] = [];
  while (round.length < size && left.length) {
    const last = round[round.length - 1];
    const cost = (q: MedQuestion) =>
      (last?.medId === q.medId ? 100 : 0) + (seen.med.get(q.medId) ?? 0) * 2 + (seen.ask.get(q.ask) ?? 0);
    let best = 0;
    for (let i = 1; i < left.length; i++) if (cost(left[i]) < cost(left[best])) best = i;
    const [q] = left.splice(best, 1);
    round.push(q);
    seen.med.set(q.medId, (seen.med.get(q.medId) ?? 0) + 1);
    seen.ask.set(q.ask, (seen.ask.get(q.ask) ?? 0) + 1);
  }
  return round;
}

// "Active seizure" reads as "active seizure" mid-sentence, while "VF" and "ACS" keep their capitals.
function lowerFirst(s: string) {
  return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
}
