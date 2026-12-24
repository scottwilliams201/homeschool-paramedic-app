// The medication games. Every question is built from the drug records in src/drugs, so fixing a
// record fixes the game, the flashcard and the reference page together.
import { LEVEL } from '../bank';
import { DRUGS, LEVELS, Med, MedLevel, MedUse } from '../drugs';
import { Game, GameQ, ROUND } from './engine';

export type Ask = 'class' | 'drug' | 'mechanism' | 'indication' | 'dose';

export const inLevel = (needs: MedLevel, student: MedLevel) => LEVELS.indexOf(needs) <= LEVELS.indexOf(student);
export const usesAt = (m: Med, level: MedLevel): MedUse[] => m.uses.filter(u => inLevel(u.level ?? m.level, level));

const low = (s?: string) => (s || '').toLowerCase();
// Drugs that share a class or a family would both be right, so they are never set against each other.
const alike = (a: Med, b: Med) => {
  const x = [low(a.drugClass), low(a.family)], y = [low(b.drugClass), low(b.family)];
  return x.some(v => v && y.includes(v));
};
const treats = (m: Med, key: string) => m.uses.some(u => u.key === key) || !!m.alsoFor?.includes(key);
// "Active seizure" reads as "active seizure" mid-sentence, while "VF" keeps its capitals.
const lower = (s: string) => /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Questions about the drugs in `about`, with wrong answers drawn from `pool`. A kind of question without
 *  three safe wrong answers is skipped. */
export function buildQuestions(about: Med[], pool: Med[], level: MedLevel, asks?: Ask[]): (GameQ & { ask: Ask })[] {
  const out: (GameQ & { ask: Ask })[] = [];
  const add = (m: Med, ask: Ask, part: string, stem: string, right: string, wrong: { text: string; near?: boolean }[], rationale: string) => {
    if (asks && !asks.includes(ask)) return;
    // Two of the three wrong answers come from the same part of the drug box when possible, so guessing is harder.
    const mixed = shuffle(wrong).filter(w => w.text !== right);
    const picks: string[] = [];
    const take = (from: typeof mixed, upTo: number) => { for (const w of from) if (picks.length < upTo && !picks.includes(w.text)) picks.push(w.text); };
    take(mixed.filter(w => w.near), 2); take(mixed, 3);
    if (picks.length < 3) return;
    out.push({ id: `${m.id}-${part}`, ask, stem, choices: [right, ...picks], answer: 0, rationale, once: m.id });
  };

  for (const m of about) {
    const others = pool.filter(o => o.id !== m.id);
    const unlike = others.filter(o => !alike(o, m));
    const from = (list: Med[], text: (o: Med) => string) => list.map(o => ({ text: text(o), near: o.group === m.group }));
    const facts = `${m.name}: ${lower(m.drugClass)}. ${m.mechanism}.`;

    add(m, 'class', 'class', `What class of drug is ${m.name}?`, m.drugClass, from(unlike, o => o.drugClass), facts);
    add(m, 'drug', 'from-class', `Which drug is in this class?\n${m.drugClass}`, m.name, from(unlike, o => o.name), facts);
    add(m, 'mechanism', 'mechanism', `How does ${m.name} work?`, m.mechanism, from(unlike, o => o.mechanism), facts);
    add(m, 'drug', 'from-mechanism', `Which drug works this way?\n${m.mechanism}`, m.name, from(unlike, o => o.name), facts);

    for (const u of usesAt(m, level)) {
      const why = `${m.name}: ${lower(u.text)}${u.dose ? `, ${u.dose}` : ''}. ${m.tip}`;
      // A wrong use must be one this drug does not treat, and a wrong drug must not treat this problem.
      const wrongUses = others.flatMap(o => usesAt(o, level).filter(x => !treats(m, x.key)).map(x => ({ text: x.text, near: o.group === m.group })));
      add(m, 'indication', `use-${u.key}`, m.kind === 'home' ? `Why would a patient take ${m.name}?` : `When would you give ${m.name}?`, u.text, wrongUses, why);
      add(m, 'drug', `for-${u.key}`, `${m.kind === 'home' ? 'Which drug is the patient taking for this?' : 'Which drug fits this patient?'}\n${u.text}`, m.name,
        from(others.filter(o => !treats(o, u.key)), o => o.name), why);
      if (u.dose && u.wrongDoses) add(m, 'dose', `dose-${u.key}`, `${u.who ?? 'Adult'} dose of ${m.name}?\n${u.text}`, u.dose, u.wrongDoses.map(text => ({ text })), why);
    }
  }
  return out;
}

// A round never repeats a drug, so a game stays hidden until enough drugs are approved to fill one.
const game = (about: Med[], pool: Med[], level: MedLevel, asks?: Ask[]) => {
  const qs = buildQuestions(about, pool, level, asks);
  return new Set(qs.map(q => q.once)).size >= ROUND ? qs : [];
};
// The home screen asks for a pool every time it draws, so each one is built once per opening of the app.
const once = (make: () => GameQ[]) => { let made: GameQ[] | null = null; return () => made ??= make(); };

/** Sets up the games from any list of drugs, so the review page can try out drugs that aren't approved yet. */
export function medGames(drugs: Med[]) {
  const given = drugs.filter(m => m.kind === 'given'), home = drugs.filter(m => m.kind === 'home');
  const upTo = (l: MedLevel) => given.filter(m => inLevel(m.level, l));
  const forLevel = (id: string, l: MedLevel, name: string): { level: MedLevel; mix: Game; doses: Game } => {
    const mix = once(() => game(upTo(l), upTo(l), l)), doses = once(() => game(upTo(l), upTo(l), l, ['dose']));
    const mine = (p: () => GameQ[]) => () => LEVEL === l ? p() : [];
    return {
      level: l,
      mix: { id: `meds-${id}`, title: 'Know Your Meds', pitch: 'Class, drug, mechanism, indication or dose. Name it before the clock runs out.',
        intro: `10 ${name} drugs. 20 seconds each. You could be asked for the class, the drug, how it works, when to give it or how much.`, pool: mine(mix) },
      doses: { id: `doses-${id}`, title: 'Dose Check', pitch: 'Nothing but doses.', home: false,
        intro: `10 ${name} drugs. 20 seconds each. Pick the usual dose and route. Always follow your own protocols on a call.`, pool: mine(doses) },
    };
  };
  const levels = [forLevel('emt', 'EMT', 'EMT'), forLevel('aemt', 'AEMT', 'Advanced EMT'), forLevel('paramedic', 'Paramedic', 'paramedic')];
  const critical = once(() => game(given.filter(m => m.level === 'Critical care'), given, 'Critical care'));
  const extra: Game[] = [
    { id: 'meds-critical', title: 'Critical Care Meds', pitch: 'The drugs flight and critical care crews carry.', home: false,
      intro: '10 critical care drugs. 20 seconds each. Drips, blood products, antidotes and more.', pool: () => LEVEL === 'Paramedic' ? critical() : [] },
    { id: 'meds-home', title: 'What’s in the Pill Bag?', pitch: 'Work out the patient’s history from their home meds.', home: false,
      intro: '10 home medicines. 20 seconds each. Say what each one is and what it tells you about the patient.', pool: once(() => game(home, home, 'EMT')) },
  ];
  return [...levels.map(l => l.mix), ...levels.map(l => l.doses), ...extra];
}

export const MED_GAMES: Game[] = medGames(DRUGS);
