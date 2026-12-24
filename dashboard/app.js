'use strict';
// Everything a student typed is put on the page as text, never as HTML.
const h = (tag, attrs, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(e.style, v);
    else if (v === true) e.setAttribute(k, '');
    else if (v != null && v !== false) e.setAttribute(k, v);
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false));
  return e;
};
const app = document.getElementById('app');
const show = (...x) => app.replaceChildren(...x);
const DAY = 864e5, IDLE_DAYS = 60;
const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '–';
const ago = t => {
  if (!t) return 'Never';
  const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DAY + 0.01);
  return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 30 ? `${d} days ago` : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};
const day = (t, o) => new Date(t + (t.length === 10 ? 'T12:00' : '')).toLocaleDateString(undefined, o || { month: 'short', day: 'numeric' });
const GAMES = { monitor: 'Beat the Monitor' };
for (const [id, area] of Object.entries({ airway: 'Airway', cardiology: 'Cardiology', trauma: 'Trauma', medical: 'Medical & OB', operations: 'Operations' }))
  for (const [end, who] of [['', 'paramedic'], ['-emt', 'EMT'], ['-aemt', 'Advanced EMT']]) GAMES[`review-${id}${end}`] = `${area} review (${who})`;
const level = l => l === 'AEMT' ? 'Advanced EMT' : l;
const plan = s => s.paying ? (s.will_renew ? 'Paying' : 'Paying, cancelled') : s.free ? `Free: ${s.group}` : 'Not paying';
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;

const cfg = window.HP_CONFIG || {};
const db = !window.HP_DEMO && cfg.url && cfg.key ? supabase.createClient(cfg.url, cfg.key) : null;
async function call(name, args) {
  if (window.HP_DEMO) return window.HP_DEMO(name, args || {});
  const { data, error } = await db.rpc(name, args || {});
  if (error) throw new Error(error.code === '42501' ? 'This account does not have instructor access.' : 'Could not load. Check your connection and try again.');
  return data;
}

/* ---------------------------------------------------------------- sign in */
function login(problem) {
  let email = '';
  const err = h('p', { class: 'err', role: 'alert' }, problem || '');
  const box = h('div', { class: 'card login' });
  const form = (title, text, label, input, button, submit, extra) => {
    const b = h('button', { class: 'btn', type: 'submit', style: { marginTop: '14px' } }, button);
    box.replaceChildren(h('h2', {}, title), h('p', { class: 'mute' }, text), h('form', { onsubmit: async ev => {
      ev.preventDefault(); b.disabled = true; err.textContent = '';
      try { await submit(input.value.trim()); } catch (e) { err.textContent = e.message; }
      b.disabled = false;
    } }, h('label', { for: input.id }, label), input, err, b, extra));
    input.focus();
  };
  const askEmail = () => form('Instructor sign-in', 'We’ll email you a code. No password needed.', 'Email', h('input', { id: 'em', type: 'email', required: true, autocomplete: 'email' }), 'Email me a code', async v => {
    const { error } = await db.auth.signInWithOtp({ email: v });
    if (error) throw new Error(error.status === 429 ? 'Please wait a minute before asking for another code.' : 'Could not send the code. Check the address and try again.');
    email = v; askCode();
  });
  const askCode = () => form('Check your email', `We sent a code to ${email}.`, 'Code', h('input', { id: 'cd', inputmode: 'numeric', required: true, autocomplete: 'one-time-code' }), 'Sign in', async v => {
    const { error } = await db.auth.verifyOtp({ email, token: v, type: 'email' });
    if (error) throw new Error('That code is wrong or has expired.');
    await load();
  }, h('button', { class: 'btn link', type: 'button', onclick: askEmail }, 'Use a different email'));
  show(box); askEmail(); err.textContent = problem || '';
}

/* ---------------------------------------------------------------- pieces */
const card = (title, sub, ...kids) => h('section', { class: 'card' }, title && h('h2', {}, title), sub && h('p', { class: 'mute small' }, sub), ...kids);
const tile = (label, value, note) => h('div', { class: 'card tile' }, h('span', { class: 'mute small' }, label), h('b', {}, value), note && h('span', { class: 'mute small' }, note));
const table = (heads, rows) => h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, heads.map(x => typeof x === 'string' ? h('th', {}, x) : x))), h('tbody', {}, rows)));
const num = x => h('td', { class: 'n' }, x);
function bars(rows) { // rows: {name, value 0..1, note}
  return h('div', { class: 'bars' }, rows.map(r => [h('div', {}, r.name, h('div', { class: 'mute small' }, r.note)),
    h('div', { class: 'track' }, h('div', { class: 'fill', style: { width: Math.round(r.value * 100) + '%' } })), h('div', { class: 'v' }, Math.round(r.value * 100) + '%')]));
}
function columns(rows, key, word) { // one column a week; the last is the week in progress
  const max = Math.max(1, ...rows.map(r => r[key])), peak = rows.findIndex(r => r[key] === max);
  return [h('div', { class: 'cols' }, rows.map((r, i) => {
    const tip = `Week of ${day(r.week)}: ${plural(r[key], word)}`;
    return h('div', { class: 'col', tabindex: 0, 'aria-label': tip }, h('div', { class: 'tip' }, tip),
      (i === peak || i === rows.length - 1) && r[key] > 0 && h('span', {}, r[key].toLocaleString()), h('i', { style: { height: (r[key] / max * 82) + '%' } }));
  })), h('div', { class: 'ax' }, h('span', {}, `Week of ${day(rows[0].week)}`), h('span', {}, 'This week')),
  h('details', {}, h('summary', {}, 'Show as a table'), table(['Week of', h('th', { class: 'n' }, 'Count')], rows.map(r => h('tr', {}, h('td', {}, day(r.week)), num(r[key].toLocaleString())))))];
}

/* ---------------------------------------------------------------- state */
let D = null, tab = 'overview', open = null;
const F = { group: '', search: '', sort: 'last_seen_at', dir: -1, topicGroup: '', quizGroup: null, kind: 'open' };
const groups = () => [...new Set(D.access.map(a => a.group_name))].sort();
const groupPicker = (value, set) => h('select', { 'aria-label': 'Group', onchange: e => set(e.target.value) },
  h('option', { value: '' }, 'Everyone'), groups().map(g => h('option', { value: g, selected: g === value }, g)));

async function load() {
  try { D = await call('admin_overview'); D.topics = await call('admin_topics', { grp: null }); D.quiz = await call('admin_quiz'); draw(); }
  catch (e) { if (D) { oops(e.message); return; } if (/instructor access/.test(e.message)) await db.auth.signOut(); if (db) login(e.message); else show(h('p', { class: 'pad err' }, e.message)); }
}
const TABS = [['overview', 'Overview'], ['students', 'Students'], ['topics', 'Topics'], ['quiz', 'Class quiz'], ['messages', 'Requests and feedback'], ['access', 'Free access']];
function draw() {
  const waiting = D.messages.filter(m => !m.handled_at).length;
  const main = h('main', {});
  show(window.HP_DEMO && h('div', { class: 'banner' }, 'Preview with made-up students. No real people or results are shown.'),
    h('header', {}, h('img', { src: 'logo.png', alt: '' }), h('h1', {}, 'Instructor dashboard'), h('span', { class: 'sp' }),
      h('button', { class: 'btn sec', onclick: load }, 'Refresh'), db && h('button', { class: 'btn link', onclick: async () => { await db.auth.signOut(); D = null; login(); } }, 'Sign out')),
    h('nav', { role: 'tablist' }, TABS.map(([id, t]) => h('button', { role: 'tab', 'aria-selected': String(tab === id), onclick: () => { tab = id; open = null; draw(); } },
      id === 'messages' && waiting ? `${t} (${waiting})` : t))), main);
  main.append(...[open ? student() : VIEWS[tab]()].flat(9).filter(Boolean));
}

/* ---------------------------------------------------------------- views */
const VIEWS = {
  overview() {
    const s = D.students, wk = s.filter(x => x.answers_week > 0).length, paying = s.filter(x => x.paying);
    const idle = paying.filter(x => x.will_renew && Date.now() - new Date(x.last_seen_at) > IDLE_DAYS * DAY);
    const quiet = s.filter(x => { const d = (Date.now() - new Date(x.last_seen_at)) / DAY; return d > 14 && (x.paying || x.free); }).sort((a, b) => a.last_seen_at < b.last_seen_at ? -1 : 1);
    const asked = {}; D.messages.filter(m => m.kind === 'request' && !m.handled_at).forEach(m => asked[m.subject] = (asked[m.subject] || 0) + 1);
    const next = D.topics.topics.filter(t => t.students >= 2).map(t => ({ ...t, asked: asked[t.topic] || 0, v: t.correct / t.answers })).sort((a, b) => a.v - b.v).slice(0, 8);
    return [
      h('div', { class: 'tiles' }, tile('Students signed up', s.length.toLocaleString(), `${plural(D.usage.at(-1).joined, 'new student')} this week`),
        tile('Studied in the last 7 days', wk.toLocaleString(), s.length ? pct(wk, s.length) + ' of students' : ''),
        tile('Paying', paying.length.toLocaleString(), idle.length ? `${idle.length} away 2+ months` : ''),
        tile('On free access', s.filter(x => x.free && !x.paying).length.toLocaleString()),
        tile('Questions this week', D.usage.at(-1).answers.toLocaleString(), 'since Monday')),
      h('div', { class: 'two' }, card('Students studying each week', 'Anyone who answered at least one question', columns(D.usage, 'active', 'student')),
        card('Questions answered each week', 'Across every student', columns(D.usage, 'answers', 'question'))),
      h('div', { class: 'two' },
        card('Videos to make next', 'Topics students get right least often, tried by at least two students', next.length
          ? bars(next.map(t => ({ name: t.topic, value: t.v, note: `${plural(t.students, 'student')}${t.asked ? `, requested ${t.asked === 1 ? 'once' : t.asked + ' times'}` : ''}` })))
          : h('p', { class: 'mute' }, 'This fills in once two or more students have answered questions.')),
        card('Gone quiet', `Students with full access who haven’t opened the app in two weeks. Paying students get an email after two months.`, quiet.length
          ? table(['Student', 'Plan', 'Last opened'], quiet.slice(0, 10).map(x => h('tr', {}, h('td', {}, nameBtn(x)), h('td', {}, plan(x)), h('td', { class: 'nw' }, ago(x.last_seen_at), x.reminded_at && h('div', { class: 'mute small' }, `Emailed ${day(x.reminded_at)}`)))))
          : h('p', { class: 'mute' }, 'Nobody right now.')))];
  },
  students() {
    const val = { name: x => (x.name || x.email).toLowerCase(), last_seen_at: x => x.last_seen_at, answers: x => x.answers, score: x => x.answers ? x.correct / x.answers : -1, readiness: x => x.readiness ?? -1 };
    const body = h('div', {});
    const list = () => {
      const q = F.search.toLowerCase();
      const rows = D.students.filter(x => (!F.group || x.group === F.group) && (x.name + ' ' + x.email).toLowerCase().includes(q))
        .sort((a, b) => { const A = val[F.sort](a), B = val[F.sort](b); return (A < B ? -1 : A > B ? 1 : 0) * F.dir; });
      const th = (k, t, n) => h('th', { class: n && 'n', 'aria-sort': F.sort === k ? (F.dir > 0 ? 'ascending' : 'descending') : null }, h('button', { onclick: () => { F.dir = F.sort === k ? -F.dir : k === 'name' ? 1 : -1; F.sort = k; list(); } }, t + (F.sort === k ? (F.dir > 0 ? ' ▲' : ' ▼') : '')));
      body.replaceChildren(rows.length ? table([th('name', 'Student'), 'Level', 'Plan', th('last_seen_at', 'Last opened'), th('answers', 'Answered', 1), th('score', 'Correct', 1), th('readiness', 'Ready to test', 1), 'Weakest topics'],
        rows.map(x => h('tr', { class: 'go', onclick: () => go(x) }, h('td', {}, nameBtn(x), x.name && h('div', { class: 'mute small' }, x.email)), h('td', { class: 'nw' }, level(x.level)), h('td', {}, plan(x)),
          h('td', { class: 'nw' }, ago(x.last_seen_at)), num(x.answers.toLocaleString()), num(pct(x.correct, x.answers)), num(x.level !== 'Paramedic' ? '–' : x.readiness == null ? 'Not yet' : Math.round(x.readiness * 100) + '%'), h('td', { class: 'small' }, (x.weak || []).join(', ') || '–'))))
        : h('p', { class: 'mute' }, D.students.length ? 'No students match.' : 'No students have signed up yet.'));
    };
    list();
    return card('Students', 'Pick a student to see how they’re doing topic by topic.', h('div', { class: 'filters' },
      h('input', { type: 'search', placeholder: 'Search name or email', 'aria-label': 'Search name or email', value: F.search, oninput: e => { F.search = e.target.value; list(); } }), groupPicker(F.group, v => { F.group = v; list(); })), body);
  },
  topics() {
    const T = F.topicGroup ? F.topicData : D.topics;
    const pick = groupPicker(F.topicGroup, async v => { F.topicData = v ? await call('admin_topics', { grp: v }) : null; F.topicGroup = v; draw(); });
    return [h('div', { class: 'filters' }, pick),
      card('How students do on each topic', 'Share of answers that were correct, weakest first', T.topics.length
        ? bars(T.topics.map(t => ({ name: t.topic, value: t.correct / t.answers, note: `${t.area} · ${plural(t.answers, 'answer')} from ${plural(t.students, 'student')}` }))) : h('p', { class: 'mute' }, 'No answers yet.')),
      card('Most missed questions', 'Tried by at least two students. A question nearly everyone misses may be worded badly.', T.questions.length
        ? table(['Question', 'Topic', h('th', { class: 'n' }, 'Missed')], T.questions.map(q => h('tr', {}, h('td', {}, q.stem || q.question_id), h('td', {}, q.topic), num(`${q.missed} of ${q.answers}`)))) : h('p', { class: 'mute' }, 'Nothing yet.'))];
  },
  quiz() {
    const all = groups().filter(g => D.quiz.rows.some(r => r.group === g) || D.access.some(a => a.group_name === g && a.level !== 'Paramedic'));
    if (F.quizGroup === null) F.quizGroup = all.length === 1 ? all[0] : '';
    const g = F.quizGroup, rows = D.quiz.rows.filter(r => !g || r.group === g), both = rows.filter(r => r.before && r.after);
    const isOpen = !!D.quiz.open[g], share = (list, k) => { const t = list.reduce((n, r) => n + r[k].total, 0); return t ? list.reduce((n, r) => n + r[k].correct, 0) / t : null; };
    const b = share(both, 'before'), a = share(both, 'after'), p = x => x == null ? '–' : Math.round(x * 100) + '%';
    const diff = (x, y) => { const d = Math.round(y * 100) - Math.round(x * 100); return (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d); };
    const areas = {};
    for (const r of both) for (const k of ['before', 'after']) for (const x of r[k].answers) { const t = (areas[x.area] ??= { before: [0, 0], after: [0, 0] })[k]; t[0] += x.ok; t[1]++; }
    const rate = t => t[1] ? t[0] / t[1] : 0;
    const toggle = () => (isOpen || confirm(`Open the second quiz for ${g}? Anyone who hasn’t taken the first quiz won’t be able to take it after this.`)) && act(() => call('admin_open_quiz', { grp: g, is_open: !isOpen }));
    return [h('div', { class: 'filters' }, groupPicker(g, v => { F.quizGroup = v; draw(); })),
      card('Did the app help?', 'EMTs and Advanced EMTs on free access take 20 questions before they start and 20 matching ones after. Nobody sees the answers until both are done. Half the class gets version A first and half gets version B.',
        g ? [h('p', {}, isOpen ? `The second quiz is open for ${g}.` : `The second quiz is closed for ${g}. Open it when the class is ready to finish.`),
          h('button', { class: isOpen ? 'btn sec' : 'btn', onclick: toggle }, isOpen ? 'Close the second quiz' : 'Open the second quiz')] : h('p', { class: 'mute' }, all.length ? 'Pick a group to open its second quiz.' : 'Add your class under Free access first.')),
      h('div', { class: 'tiles' }, tile('Took the first quiz', `${rows.filter(r => r.before).length} of ${rows.length}`), tile('Took both', String(both.length)),
        tile('Average before', p(b), both.length ? 'students who took both' : ''), tile('Average after', p(a), both.length ? `${diff(b, a)} points` : ''),
        tile('Did better the second time', both.length ? `${both.filter(r => r.after.correct / r.after.total > r.before.correct / r.before.total).length} of ${both.length}` : '–')),
      both.length > 0 && card('By area', 'Students who took both. With a small class, a few points either way can be chance.', table(['Area', h('th', { class: 'n' }, 'Before'), h('th', { class: 'n' }, 'After'), h('th', { class: 'n' }, 'Change')],
        Object.entries(areas).sort().map(([n, t]) => h('tr', {}, h('td', {}, n), num(p(rate(t.before))), num(p(rate(t.after))), num(diff(rate(t.before), rate(t.after))))))),
      card('Student by student', null, rows.length ? table(['Student', 'Level', h('th', { class: 'n' }, 'Before'), h('th', { class: 'n' }, 'After'), h('th', { class: 'n' }, 'Change'), h('th', { class: 'n' }, 'Practiced in between')],
        rows.map(r => { const s = D.students.find(x => x.id === r.id), d = r.before && r.after && r.after.correct - r.before.correct;
          return h('tr', {}, h('td', {}, s ? nameBtn(s) : r.name || r.email, r.practiced_before > 0 && h('div', { class: 'mute small' }, `Practiced ${plural(r.practiced_before, 'question')} before the first quiz`)), h('td', { class: 'nw' }, level(r.level)),
            num(r.before ? `${r.before.correct} of ${r.before.total}` : 'Not yet'), num(r.after ? `${r.after.correct} of ${r.after.total}` : 'Not yet'), num(d == null ? '–' : (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d)), num(r.before ? plural(r.practiced, 'question') : '–')); }))
        : h('p', { class: 'mute' }, 'Nobody has signed in yet.'))];
  },
  messages() {
    const KIND = { request: 'Video request', report: 'Question report', feedback: 'Feedback' };
    const rows = D.messages.filter(m => F.kind === 'all' || (F.kind === 'open' ? !m.handled_at : m.kind === F.kind));
    return card('Requests and feedback', null, h('div', { class: 'filters' }, h('select', { 'aria-label': 'Show', onchange: e => { F.kind = e.target.value; draw(); } },
      [['open', 'Not dealt with yet'], ['request', 'Video requests'], ['report', 'Question reports'], ['feedback', 'Feedback'], ['all', 'Everything']].map(([v, t]) => h('option', { value: v, selected: F.kind === v }, t)))),
      rows.length ? rows.map(m => h('div', { class: m.handled_at ? 'msg done' : 'msg' }, h('b', {}, KIND[m.kind] + (m.kind === 'request' ? `: ${m.subject}` : '')), h('span', { class: 'mute small' }, `  ${m.name || m.email}, ${ago(m.sent_at)}`),
        m.kind === 'report' && h('p', { class: 'mute' }, m.stem || m.subject), m.body && h('p', {}, m.body),
        h('button', { class: 'btn link', onclick: () => act(() => call('admin_handle_message', { mid: m.id, done: !m.handled_at })) }, m.handled_at ? 'Mark as not done' : 'Mark as done')))
        : h('p', { class: 'mute' }, 'Nothing here.'));
  },
  access() {
    const emails = h('textarea', { id: 'ems', placeholder: 'one@example.com\ntwo@example.com' }), grp = h('input', { id: 'grp', list: 'grps', placeholder: 'Firefighter refresher', maxlength: 60 });
    const lvl = h('select', { id: 'lvl' }, h('option', { value: '' }, 'Let each person choose'), ['EMT', 'AEMT', 'Paramedic'].map(l => h('option', { value: l }, level(l)))), until = h('input', { id: 'unt', type: 'date' });
    const note = h('p', { class: 'err', role: 'alert' });
    const add = () => {
      const list = [...new Set(emails.value.toLowerCase().split(/[\s,;<>]+/).filter(x => x.includes('@')))], bad = list.filter(x => !/^[^@]+@[^@]+\.[^@]+$/.test(x));
      if (!list.length) { note.textContent = 'Paste at least one email address.'; return; }
      if (bad.length) { note.textContent = `Check ${bad[0]}: it doesn’t look like an email address.`; return; }
      act(() => call('admin_add_access', { emails: list, grp: grp.value.trim() || 'Beta', expires: until.value ? new Date(until.value + 'T23:59:59').toISOString() : null, lvl: lvl.value || null }));
    };
    return [card('Give people free access', 'Anyone on this list gets the full app without paying once they sign in with that email. Remove them, or let the date pass, and the app goes back to the free version. Their progress is kept.',
      h('label', { for: 'ems' }, 'Email addresses'), emails, h('div', { class: 'two' }, h('div', {}, h('label', { for: 'grp' }, 'Group name'), grp, h('datalist', { id: 'grps' }, groups().map(g => h('option', { value: g })))),
        h('div', {}, h('label', { for: 'lvl' }, 'Level'), lvl), h('div', {}, h('label', { for: 'unt' }, 'Free until (optional)'), until)), note, h('button', { class: 'btn', onclick: add, style: { marginTop: '10px' } }, 'Give free access')),
      card('Who has free access', null, D.access.length ? table(['Email', 'Group', 'Level', 'Until', 'Signed in yet?', ''], D.access.map(a => h('tr', {}, h('td', {}, a.email), h('td', {}, a.group_name), h('td', { class: 'nw' }, a.level ? level(a.level) : 'Their choice'),
        h('td', { class: 'nw' }, a.expires_at ? (new Date(a.expires_at) < new Date() ? 'Ended ' : '') + day(a.expires_at, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No end date'), h('td', {}, a.signed_up ? 'Yes' : 'Not yet'),
        h('td', {}, h('button', { class: 'btn link', 'aria-label': `Remove ${a.email}`, onclick: () => act(() => call('admin_remove_access', { mail: a.email })) }, 'Remove'))))) : h('p', { class: 'mute' }, 'Nobody yet.'))];
  },
};
const oops = text => app.prepend(h('div', { class: 'banner', role: 'alert' }, text));
const act = async f => { try { await f(); await load(); } catch (e) { oops(e.message); } };
const nameBtn = x => h('button', { class: 'name', onclick: e => { e.stopPropagation(); go(x); } }, x.name || x.email);
async function go(x) { try { open = { ...x, more: await call('admin_student', { sid: x.id }) }; draw(); scrollTo(0, 0); } catch (e) { oops(e.message); } }
function student() {
  const x = open, m = x.more, q = D.quiz.rows.find(r => r.id === x.id), notes = D.messages.filter(y => y.user_id === x.id);
  return [h('button', { class: 'btn link', onclick: () => { open = null; draw(); } }, '← Back'),
    card(x.name || x.email, `${x.name ? x.email + ' · ' : ''}${level(x.level)} · ${plan(x)} · joined ${day(x.joined_at)} · last opened ${ago(x.last_seen_at).toLowerCase()}`),
    h('div', { class: 'tiles' }, tile('Questions answered', x.answers.toLocaleString(), `${x.answers_week} in the last 7 days`), tile('Correct', pct(x.correct, x.answers)),
      x.level === 'Paramedic' && tile('Ready to test', x.readiness == null ? 'Not yet' : Math.round(x.readiness * 100) + '%', x.readiness == null ? 'Unlocks after core prep and cases' : ''), tile('Cases done', String(x.cases_done), x.cases_needed ? `${x.cases_needed} needed` : ''), tile('Diagnostic', x.diagnostic_at ? 'Done' : 'Not yet'),
      q?.before && tile('Class quiz', q.after ? `${q.before.correct} → ${q.after.correct}` : String(q.before.correct), q.after ? `before and after, of ${q.after.total}` : `first quiz, of ${q.before.total}`)),
    card('Topic by topic', 'Share of answers that were correct, weakest first', m.topics.length ? bars(m.topics.map(t => ({ name: t.topic, value: t.correct / t.answers, note: plural(t.answers, 'answer') }))) : h('p', { class: 'mute' }, 'No answers yet.')),
    m.weeks.length > 0 && card('Week by week', null, table(['Week of', h('th', { class: 'n' }, 'Answered'), h('th', { class: 'n' }, 'Correct')], m.weeks.map(w => h('tr', {}, h('td', {}, day(w.week)), num(w.answers), num(pct(w.correct, w.answers)))))),
    m.cases.length > 0 && card('Case studies', null, table(['Case', 'When', h('th', { class: 'n' }, 'Score')], m.cases.map(c => h('tr', {}, h('td', {}, c.title), h('td', { class: 'nw' }, ago(c.done_at)), num(Math.round(c.score * 100) + '%'))))),
    m.games?.length > 0 && card('Games', null, table(['Game', 'Last played', h('th', { class: 'n' }, 'Rounds'), h('th', { class: 'n' }, 'Best score')], m.games.map(g =>
      h('tr', {}, h('td', {}, GAMES[g.game] || g.game), h('td', { class: 'nw' }, ago(g.last)), num(g.rounds), num(g.best.toLocaleString())))),
      h('button', { class: 'btn link', onclick: () => confirm(`Take ${x.name || x.email} off the high score board? This erases their game scores.`) && act(() => call('admin_clear_scores', { sid: x.id }).then(() => { open = null; })) }, 'Remove from high scores')),
    notes.length > 0 && card('Requests and notes', null, notes.map(n => h('div', { class: 'msg' }, h('b', {}, n.subject || 'Feedback'), n.body && h('p', {}, n.body))))];
}

(async () => {
  if (window.HP_DEMO) return load();
  if (!db) return show(h('p', { class: 'pad' }, 'The dashboard isn’t connected to the student database yet.'));
  const { data } = await db.auth.getSession();
  if (data.session) load(); else login();
})();
