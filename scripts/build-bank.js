// Packs the question bank and ECG strips into assets/bank.json for the app.
// Usage: node scripts/build-bank.js <question-bank folder>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/build-bank.js <question-bank dir>'); process.exit(1); }
const AREAS = ["Airway, Respiration & Ventilation","Cardiology & Resuscitation","Trauma","Medical & OB/GYN","EMS Operations"];
const read = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const out = { version: new Date().toISOString().slice(0, 10), questions: [], ecg: {}, cases: [] };
const diff = d => [1, 2, 3].includes(d) ? d : 2;
// EMT/AEMT refresher items carry a track and a level; paramedic items carry neither.
const tag = x => x.track === 'refresher' && ['EMT', 'AEMT'].includes(x.level) ? { track: 'refresher', level: x.level } : {};
const base = x => ({ id: String(x.id), area: x.area, topic: String(x.topic_title || x.subtopic), detail: String(x.subtopic || ''),
  difficulty: diff(x.difficulty), stem: String(x.stem), choices: x.choices.map(String), rationale: String(x.rationale || ''),
  cj: x.clinical_judgment ? String(x.clinical_judgment) : undefined, ...tag(x) });
// The paramedic bank, then the EMT/AEMT refresher set if it exists. Only approved (main) files are read, never drafts.
const load = f => { const all = read(f); try { all.push(...read('refresher/' + f)); } catch (e) { if (e.code !== 'ENOENT') throw e; } return all; };
for (const x of load('questions.json')) {
  if (!x || !AREAS.includes(x.area) || !Array.isArray(x.choices) || x.choices.length < 2) continue;
  if (!(x.answer >= 0 && x.answer < x.choices.length)) continue;
  out.questions.push({ ...base(x), type: 'single', answer: x.answer });
}
// Packs an image (ECG strip, capnography waveform) under a hashed name so the name never gives the answer away.
function packImage(rel) {
  if (typeof rel !== 'string') return undefined;
  const file = [path.join(dir, rel), path.join(dir, 'refresher', rel)].find(f => fs.existsSync(f));
  if (!file) return undefined;
  const key = crypto.createHash('sha256').update('pst-' + rel.replace(/^ecg\//, '')).digest('hex').slice(0, 10);
  if (!out.ecg[key]) out.ecg[key] = fs.readFileSync(file, 'utf8')
    .replace(/<title[^>]*>[\s\S]*?<\/title>/g, '').replace(/<desc[^>]*>[\s\S]*?<\/desc>/g, '').replace(/<metadata[\s\S]*?<\/metadata>/g, '')
    .replace(/\s(role|aria-labelledby|aria-describedby)="[^"]*"/g, '');
  return key;
}
// Converts one bank item of any type to the app's format, or returns null if it is malformed.
function item(x) {
  if (!x || !AREAS.includes(x.area)) return null;
  const n = Array.isArray(x.choices) ? x.choices.length : 0;
  const ok = (a, max) => Array.isArray(a) && a.length && a.every(i => Number.isInteger(i) && i >= 0 && i < max);
  const b = () => ({ ...base({ ...x, choices: x.choices || [] }), image: x.image ? packImage(x.image) : undefined });
  if ((x.type === 'single' || !x.type) && n >= 2 && x.answer >= 0 && x.answer < n) return { ...b(), type: 'single', answer: x.answer };
  if (x.type === 'ecg' && n >= 2 && x.answer >= 0 && x.answer < n) { const q = b(); return q.image ? { ...q, type: 'ecg', answer: x.answer } : null; }
  if (x.type === 'multi' && ok(x.answers, n)) return { ...b(), type: 'multi', answers: x.answers };
  if (x.type === 'order' && ok(x.answer_order, n) && x.answer_order.length === n) return { ...b(), type: 'order', answerOrder: x.answer_order };
  if (x.type === 'dragdrop' && Array.isArray(x.options) && Array.isArray(x.slots) && x.slots.length &&
      x.slots.every(sl => Number.isInteger(sl.answer) && sl.answer >= 0 && sl.answer < x.options.length))
    return { ...b(), type: 'dragdrop', options: x.options.map(o => ({ text: String(o.text), group: o.group ? String(o.group) : undefined })),
      slots: x.slots.map(sl => ({ label: String(sl.label), answer: sl.answer })) };
  if (x.type === 'matrix' && Array.isArray(x.rows) && Array.isArray(x.columns) && ok(x.answers, x.columns.length) && x.answers.length === x.rows.length)
    return { ...b(), type: 'matrix', rows: x.rows.map(String), columns: x.columns.map(String), answers: x.answers };
  return null;
}
let adv = [];
try { adv = load('questions-advanced.json'); } catch (e) {}
for (const x of adv) { const q = item(x); if (q) out.questions.push(q); }
let cases = [];
try { cases = load('questions-cases.json'); } catch (e) {}
let dropped = 0;
for (const c of cases) {
  if (!c || !AREAS.includes(c.area) || !Array.isArray(c.phases)) continue;
  const phases = c.phases.map(p => {
    const items = (p.items || []).map(x => item({ area: c.area, track: c.track, level: c.level, ...x })).filter(Boolean);
    dropped += (p.items || []).length - items.length;
    return { name: String(p.name), info: String(p.info || ''), image: p.image ? packImage(p.image) : undefined, items };
  }).filter(p => p.items.length || p.info);
  if (!phases.some(p => p.items.length)) continue;
  out.cases.push({ id: String(c.id), title: String(c.title), area: c.area, topic: String(c.topic_title || c.topic), difficulty: diff(c.difficulty), phases, ...tag(c) });
}
// The before and after class quiz: matched pairs of question ids. Left out until every question in it is approved.
try {
  const { common, EMT, AEMT } = read('refresher/quiz-pairs.json');
  const have = new Set(out.questions.filter(q => q.type === 'single').map(q => q.id));
  const ids = [...common, ...EMT, ...AEMT].flat(), waiting = ids.filter(i => !have.has(i));
  if (waiting.length) console.log('class quiz left out:', waiting.length, 'of', ids.length, 'questions not approved yet');
  else out.quiz = { common, EMT, AEMT };
} catch (e) { if (e.code !== 'ENOENT') throw e; }
fs.writeFileSync(path.join(__dirname, '..', 'assets', 'bank.json'), JSON.stringify(out));
const counts = {}; out.questions.forEach(q => counts[q.type] = (counts[q.type] || 0) + 1);
console.log('bank.json:', out.questions.length, 'questions', counts, out.cases.length, 'cases', out.cases.reduce((s, c) => s + c.phases.reduce((t, p) => t + p.items.length, 0), 0), 'case items', dropped, 'dropped', Object.keys(out.ecg).length, 'images');

// Run the Call: approved calls only. The folder's own build script has already set the drafts aside.
let calls = [];
try { calls = read('calls/calls.json').filter(c => c.status === 'approved'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
fs.writeFileSync(path.join(__dirname, '..', 'assets', 'calls.json'), JSON.stringify(calls));
console.log('calls.json:', calls.length, 'calls');
