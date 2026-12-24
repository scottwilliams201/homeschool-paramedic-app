-- Homeschool Paramedic: student accounts, progress and the instructor dashboard.
-- Safe to run more than once. Run it in the Supabase SQL editor (or through the connector).
--
-- How access is protected: nobody, signed in or not, can touch the tables directly.
-- Everything goes through the functions below. Student functions only ever act on the
-- caller's own rows; admin_* functions refuse anyone who is not in the instructors table.

create table if not exists public.instructors (
  email text primary key check (email = lower(btrim(email)))
);

-- People who get full access without paying (beta testers, classes, guests).
create table if not exists public.free_access (
  email      text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  group_name text not null default 'Beta',
  level      text check (level in ('EMT', 'AEMT', 'Paramedic')),   -- null: the student picks
  expires_at timestamptz,
  added_at   timestamptz not null default now()
);

create table if not exists public.students (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text not null,
  name          text not null default '',
  joined_at     timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  platform      text,
  level         text not null default 'Paramedic' check (level in ('EMT', 'AEMT', 'Paramedic')),
  diagnostic_at timestamptz,
  readiness     real,                            -- 0..1, null until the student unlocks it
  core_done     int not null default 0,
  core_needed   int not null default 0,
  cases_done    int not null default 0,
  cases_needed  int not null default 0
);

-- Paid subscriptions, written only by the store's messages (functions/subscriptions), never by the app.
create table if not exists public.subscriptions (
  user_id     uuid primary key references public.students(id) on delete cascade,
  store       text,
  product     text,
  expires_at  timestamptz,
  will_renew  boolean not null default true,
  event_at    timestamptz not null,
  reminded_at timestamptz                        -- last "still using this?" email
);

create table if not exists public.answers (
  user_id     uuid not null references public.students(id) on delete cascade,
  client_id   text not null,                     -- made on the phone, so a resend never counts twice
  question_id text not null,
  area        text not null,
  topic       text not null,
  correct     boolean not null,
  answered_at timestamptz not null,
  primary key (user_id, client_id)
);
create index if not exists answers_user_time on public.answers (user_id, answered_at);
create index if not exists answers_question on public.answers (question_id);

create table if not exists public.case_results (
  user_id   uuid not null references public.students(id) on delete cascade,
  client_id text not null,
  case_id   text not null,
  title     text not null,
  score     real not null check (score between 0 and 1),
  done_at   timestamptz not null,
  primary key (user_id, client_id)
);

-- How a student appears on the high score boards. Nobody is listed until they enter initials,
-- and city and state are only stored for students who choose to show them.
alter table public.students add column if not exists initials text check (initials ~ '^[A-Z]{3}$');
alter table public.students add column if not exists city text check (city ~ '^[A-Za-z][A-Za-z .''-]{0,27}$');
alter table public.students add column if not exists state text check (state ~ '^[A-Z]{2}$');

-- Finished rounds of the timed games. game is the id in src/games.
create table if not exists public.game_rounds (
  user_id   uuid not null references public.students(id) on delete cascade,
  client_id text not null,
  game      text not null,
  points    int not null,
  correct   int not null,
  played_at timestamptz not null,
  primary key (user_id, client_id)
);
create index if not exists game_rounds_time on public.game_rounds (game, played_at);

-- The class quiz: a 20-question quiz before using the app and a matched one after. Which version a student gets first
-- is shared out evenly within the class, so a difference in difficulty between the two versions cancels out.
alter table public.students add column if not exists quiz_first text check (quiz_first in ('A', 'B'));
create table if not exists public.quiz_results (
  user_id    uuid not null references public.students(id) on delete cascade,
  stage      text not null check (stage in ('before', 'after')),
  form       text not null check (form in ('A', 'B')),
  level      text not null check (level in ('EMT', 'AEMT')),
  group_name text,                               -- the class at the time, so results outlive the free access list
  correct    int not null,
  total      int not null,
  answers    jsonb not null,                     -- [{q, area, pick, ok}]
  done_at    timestamptz not null,
  primary key (user_id, stage)                   -- the first try counts
);
-- Classes whose second quiz is open.
create table if not exists public.quiz_groups (
  group_name text primary key,
  opened_at  timestamptz not null default now()
);

create table if not exists public.messages (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.students(id) on delete cascade,
  client_id  text not null,
  kind       text not null check (kind in ('request', 'report', 'feedback')),
  subject    text not null,                      -- topic, question id, or blank
  body       text not null default '',
  sent_at    timestamptz not null,
  handled_at timestamptz,
  unique (user_id, client_id)
);

-- Question text for the dashboard's "most missed" list. Filled by the app itself when an instructor opens it with a new bank.
create table if not exists public.question_index (
  id text primary key, stem text not null, topic text not null, area text not null
);

do $$
declare t text;
begin
  foreach t in array array['instructors','free_access','students','subscriptions','answers','case_results','messages','game_rounds','quiz_results','quiz_groups','question_index'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- helpers

create or replace function public.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

create or replace function public.is_instructor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.instructors i where i.email = public.my_email())
$$;

create or replace function public.require_instructor() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_instructor() then raise exception 'Instructor access only' using errcode = '42501'; end if;
end $$;

-- A phone's clock can be wrong: never accept a time in the future, or before the app existed.
create or replace function public.clean_time(ms double precision) returns timestamptz
language sql stable set search_path = '' as $$
  select greatest('2026-12-01'::timestamptz, least(now(), to_timestamp(least(greatest(coalesce(ms, 0), 0), 32503680000000) / 1000.0)))
$$;

-- Points for one round, from [[right 0/1, milliseconds], ...]. Same rule as src/games/engine.ts; the phone's own total is never trusted.
create or replace function public.round_points(hits jsonb) returns table (points int, correct int)
language plpgsql immutable set search_path = '' as $$
declare h jsonb; streak int := 0; ms numeric;
begin
  points := 0; correct := 0;
  for h in select value from jsonb_array_elements(hits) limit 10 loop
    if h->>0 = '1' then
      streak := streak + 1; correct := correct + 1;
      ms := least(20000, greatest(0, coalesce((h->>1)::numeric, 20000)));
      points := points + 500 + floor(500 - ms / 40 + 0.5)::int + 100 * least(5, streak - 1);
    else streak := 0; end if;
  end loop;
  return next;
end $$;

-- ---------------------------------------------------------------- used by the app

-- One of the caller's own class quizzes, in the shape the app keeps it. Null when not taken.
create or replace function public.my_quiz(p_stage text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('form', form, 'level', level, 'at', (extract(epoch from done_at) * 1000)::bigint, 'answers', answers)
  from public.quiz_results where user_id = auth.uid() and stage = p_stage
$$;

-- One call does it all: updates the student's row, stores anything new, and says whether access is free.
create or replace function public.sync(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); mail text := public.my_email(); fa public.free_access; me public.students;
begin
  if uid is null or mail is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(p->'answers', '[]')) > 500 or jsonb_array_length(coalesce(p->'cases', '[]')) > 500
     or jsonb_array_length(coalesce(p->'messages', '[]')) > 100
     or jsonb_array_length(coalesce(p->'rounds', '[]')) > 100
     or jsonb_array_length(coalesce(p->'quizzes', '[]')) > 4 then raise exception 'Batch too large'; end if;

  insert into public.students as s (id, email, name, platform, level)
  values (uid, mail, left(btrim(coalesce(p->>'name', '')), 80), left(p->>'platform', 20), coalesce(p->>'level', 'Paramedic'))
  on conflict (id) do update set
    email = excluded.email,
    name = case when excluded.name <> '' then excluded.name else s.name end,
    platform = coalesce(excluded.platform, s.platform),
    level = coalesce(p->>'level', s.level),
    last_seen_at = now();

  if coalesce((p->>'reset')::boolean, false) then
    delete from public.answers where user_id = uid;
    delete from public.case_results where user_id = uid;
    update public.students set diagnostic_at = null, readiness = null, core_done = 0, cases_done = 0 where id = uid;
  end if;

  insert into public.answers (user_id, client_id, question_id, area, topic, correct, answered_at)
  select uid, left(x.id, 40), left(x.q, 60), left(x.area, 80), left(x.topic, 120), x.ok, public.clean_time(x.at)
  from jsonb_to_recordset(coalesce(p->'answers', '[]')) as x(id text, q text, area text, topic text, ok boolean, at double precision)
  on conflict do nothing;

  insert into public.case_results (user_id, client_id, case_id, title, score, done_at)
  select uid, left(x.id, 40), left(x.c, 60), left(x.title, 160), least(1, greatest(0, x.score)), public.clean_time(x.at)
  from jsonb_to_recordset(coalesce(p->'cases', '[]')) as x(id text, c text, title text, score real, at double precision)
  on conflict do nothing;

  insert into public.messages (user_id, client_id, kind, subject, body, sent_at)
  select uid, left(x.id, 40), x.kind, left(x.subject, 160), left(coalesce(x.body, ''), 2000), public.clean_time(x.at)
  from jsonb_to_recordset(coalesce(p->'messages', '[]')) as x(id text, kind text, subject text, body text, at double precision)
  on conflict do nothing;

  insert into public.game_rounds (user_id, client_id, game, points, correct, played_at)
  select uid, left(x.id, 40), left(x.game, 30), r.points, r.correct, public.clean_time(x.at)
  from jsonb_to_recordset(coalesce(p->'rounds', '[]')) as x(id text, game text, hits jsonb, at double precision), public.round_points(x.hits) r
  on conflict do nothing;

  -- Sent only when the phone holds the student's full history, so a fresh sign-in can't blank these.
  if p ? 'stats' then
    update public.students set
      diagnostic_at = case when (p->'stats'->>'diagnostic')::boolean then coalesce(diagnostic_at, now()) else diagnostic_at end,
      readiness = least(1, greatest(0, (p->'stats'->>'readiness')::real)),
      core_done = coalesce((p->'stats'->>'coreDone')::int, 0), core_needed = coalesce((p->'stats'->>'coreNeeded')::int, 0),
      cases_done = coalesce((p->'stats'->>'casesDone')::int, 0), cases_needed = coalesce((p->'stats'->>'casesNeeded')::int, 0)
    where id = uid;
  end if;

  select * into fa from public.free_access f where f.email = mail and (f.expires_at is null or f.expires_at > now());
  -- A level set on the free access list wins, so a whole class gets the right questions.
  if fa.level is not null then update public.students set level = fa.level where id = uid; end if;

  insert into public.quiz_results (user_id, stage, form, level, group_name, correct, total, answers, done_at)
  select uid, x.stage, x.form, x.level, fa.group_name, a.correct, a.total, a.answers, public.clean_time(x.at)
  from jsonb_to_recordset(coalesce(p->'quizzes', '[]')) as x(stage text, form text, level text, at double precision, answers jsonb),
    lateral (select count(*) filter (where y.ok) correct, count(*) total,
        jsonb_agg(jsonb_build_object('q', left(y.q, 60), 'area', left(y.area, 80), 'pick', y.pick, 'ok', coalesce(y.ok, false)) order by y.n) answers
      from rows from (jsonb_to_recordset(x.answers) as (q text, area text, pick int, ok boolean)) with ordinality as y(q, area, pick, ok, n) where y.n <= 60) a
  where a.total > 0
  on conflict do nothing;

  select * into me from public.students where id = uid;
  if fa.email is not null and me.quiz_first is null and me.level in ('EMT', 'AEMT') then
    perform pg_advisory_xact_lock(hashtext('quiz:' || fa.group_name));   -- a whole class can sign in at once
    update public.students set quiz_first = (
      select case when count(*) filter (where s.quiz_first = 'A') <= count(*) filter (where s.quiz_first = 'B') then 'A' else 'B' end
      from public.students s join public.free_access f on f.email = s.email where f.group_name = fa.group_name and s.level = me.level)
    where id = uid returning * into me;
  end if;

  return jsonb_build_object('free', fa.email is not null or public.is_instructor(), 'instructor', public.is_instructor(), 'group', fa.group_name,
    'level', me.level, 'levelLocked', fa.level is not null,
    'quiz', case when fa.email is not null then jsonb_build_object('first', me.quiz_first,
      'open', exists (select 1 from public.quiz_groups g where g.group_name = fa.group_name),
      'before', public.my_quiz('before'), 'after', public.my_quiz('after')) end,
    'expires', (extract(epoch from fa.expires_at) * 1000)::bigint);
end $$;

-- Everything needed to rebuild a student's progress on a new phone.
create or replace function public.my_progress() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', (select name from public.students where id = auth.uid()),
    'diagnostic', (select diagnostic_at is not null from public.students where id = auth.uid()),
    'bests', coalesce((select jsonb_object_agg(game, best) from (
        select game, max(points) best from public.game_rounds where user_id = auth.uid() group by game) b), '{}'),
    'log', coalesce((select jsonb_object_agg(question_id, r) from (
        select question_id, jsonb_agg(case when correct then 1 else 0 end order by answered_at, client_id) r
        from (select *, row_number() over (partition by question_id order by answered_at desc, client_id desc) n
              from public.answers where user_id = auth.uid()) a
        where n <= 5 group by question_id) g), '{}'),
    'cases', coalesce((select jsonb_object_agg(case_id, jsonb_build_object('score', score, 'at', (extract(epoch from done_at) * 1000)::bigint, 'tries', tries)) from (
        select distinct on (case_id) case_id, score, done_at, count(*) over (partition by case_id) tries
        from public.case_results where user_id = auth.uid() order by case_id, done_at desc) c), '{}'),
    'requests', coalesce((select jsonb_object_agg(subject, jsonb_build_object('at', (extract(epoch from sent_at) * 1000)::bigint, 'note', nullif(body, ''))) from (
        select distinct on (subject) subject, body, sent_at from public.messages
        where user_id = auth.uid() and kind = 'request' order by subject, sent_at desc) m), '{}'))
$$;

-- One game's board, top ten: each player's best round, this week (from Monday) or ever. Says which row is the caller's,
-- and gives nobody's name, email or id.
create or replace function public.high_scores(game text, week boolean default true) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if not exists (select 1 from public.students where id = uid) then raise exception 'Sign in first' using errcode = '42501'; end if;
  return (with best as (
    select distinct on (user_id) user_id, points, played_at from public.game_rounds g
    where g.game = high_scores.game and (not week or played_at >= date_trunc('week', now()))
    order by user_id, points desc, played_at),
  ranked as (
    select b.*, rank() over (order by b.points desc) as rank, s.initials, s.city, s.state
    from best b join public.students s on s.id = b.user_id where s.initials is not null)
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(jsonb_build_object('rank', r.rank, 'points', r.points, 'initials', r.initials,
        'city', r.city, 'state', r.state, 'me', r.user_id = uid) order by r.points desc, r.played_at)
      from (select * from ranked order by points desc, played_at limit 10) r), '[]'),
    'me', (select jsonb_build_object('rank', r.rank, 'points', r.points, 'initials', s.initials, 'city', s.city, 'state', s.state)
      from public.students s left join ranked r on r.user_id = s.id where s.id = uid)));
end $$;

-- City and state go together: leaving either out erases both.
create or replace function public.set_player(p_initials text, p_city text default null, p_state text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare i text := upper(p_initials); c text := nullif(btrim(p_city), ''); st text := upper(nullif(btrim(p_state), ''));
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if i is null or i !~ '^[A-Z]{3}$' or i = any (array['ASS','FUK','FUC','FUX','FCK','FAG','KKK','NIG','NGR','CUM','SEX','TIT','CNT','CUN','DIK','DIC','COK','COC','JIZ','VAG','JAP','GOK','KYK','WOP','SPC','SPK','HOE','PIS','SHT','WTF','STD','GAY','JEW','NAZ','RAP','POO','PEE','SUK','XXX'])
    then raise exception 'Pick other initials' using errcode = '22023'; end if;
  if c is null or st is null then c := null; st := null; end if;
  update public.students set initials = i, city = c, state = st where id = auth.uid();
end $$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  delete from auth.users where id = auth.uid();   -- everything else goes with it
end $$;

-- ---------------------------------------------------------------- live class games
-- A host starts a game and gets a code; players join with it and answer on their phones. The phones never
-- receive the right answer until the host shows it, and points are timed here. Phones ask for the state
-- about once a second. Games older than a day are erased whenever a new one starts.

create table if not exists public.live_games (
  code       text primary key,
  host       uuid not null references public.students(id) on delete cascade,
  kind       text not null default 'quiz',       -- 'quiz' uses questions; any other kind runs on shared and live_moves
  shared     jsonb,                              -- what the host wants every phone to see (not used by quizzes)
  game       text not null,
  title      text not null,
  teams      boolean not null default false,     -- players pick A, B or C shift
  questions  jsonb not null,                     -- [{stem, choices, answer, rationale, strip}]
  n          int not null default -1,            -- question on screen, from 0
  phase      text not null default 'lobby' check (phase in ('lobby', 'ask', 'reveal', 'done')),
  asked_at   timestamptz,                        -- when this question opens; a few seconds ahead, so every phone is ready
  created_at timestamptz not null default now()
);
create table if not exists public.live_players (
  code    text not null references public.live_games(code) on delete cascade,
  user_id uuid not null references public.students(id) on delete cascade,
  seat    int generated always as identity,      -- how the host refers to a player
  name    text not null,
  team    text check (team in ('A', 'B', 'C')),
  role    text,                                  -- set by the host, for kinds that hand out jobs
  removed boolean not null default false,
  primary key (code, user_id)
);
create table if not exists public.live_answers (
  code    text not null,
  n       int not null,
  user_id uuid not null,
  pick    int not null,
  correct boolean not null,
  streak  int not null,
  points  int not null,
  primary key (code, n, user_id),
  foreign key (code, user_id) references public.live_players(code, user_id) on delete cascade
);
create table if not exists public.live_moves (   -- what each player sent at each step, for kinds other than quiz
  code    text not null,
  n       int not null,
  user_id uuid not null,
  value   jsonb not null,
  primary key (code, n, user_id),
  foreign key (code, user_id) references public.live_players(code, user_id) on delete cascade
);
do $$
declare t text;
begin
  foreach t in array array['live_games','live_players','live_answers','live_moves'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- Who may host. Only instructors for now; widen this one function to let other teachers in.
create or replace function public.can_host() returns boolean
language sql stable security definer set search_path = '' as $$ select public.is_instructor() $$;

create or replace function public.live_start(p_game text, p_title text, p_questions jsonb, p_teams boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare c text; q jsonb; k int;
begin
  if not public.can_host() then raise exception 'Only instructors can host' using errcode = '42501'; end if;
  if jsonb_array_length(p_questions) not between 1 and 20 or length(p_questions::text) > 2000000 then raise exception 'Bad question list'; end if;
  for q in select value from jsonb_array_elements(p_questions) loop
    k := jsonb_array_length(q->'choices');
    if k is null or k not between 2 and 4 or (q->>'answer')::int not between 0 and k - 1 then raise exception 'Bad question'; end if;
  end loop;
  delete from public.live_games where created_at < now() - interval '1 day' or host = auth.uid();
  loop
    c := lpad(floor(random() * 1000000)::int::text, 6, '0');
    insert into public.live_games (code, host, game, title, teams, questions)
    values (c, auth.uid(), left(p_game, 30), left(p_title, 80), coalesce(p_teams, false), p_questions) on conflict do nothing;
    if found then return c; end if;
  end loop;
end $$;

-- Opens a room for any other kind of class game. The host's screen runs the game; the room keeps everyone in step.
create or replace function public.live_open(p_kind text, p_title text, p_teams boolean default false, p_shared jsonb default null) returns text
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  if not public.can_host() then raise exception 'Only instructors can host' using errcode = '42501'; end if;
  if p_kind is null or p_kind !~ '^[a-z-]{1,30}$' or p_kind = 'quiz' then raise exception 'Bad kind'; end if;
  if length(p_shared::text) > 20000 then raise exception 'Too much to share'; end if;
  delete from public.live_games where created_at < now() - interval '1 day' or host = auth.uid();
  loop
    c := lpad(floor(random() * 1000000)::int::text, 6, '0');
    insert into public.live_games (code, host, kind, game, title, teams, shared, questions)
    values (c, auth.uid(), p_kind, p_kind, left(p_title, 80), coalesce(p_teams, false), p_shared, '[]') on conflict do nothing;
    if found then return c; end if;
  end loop;
end $$;

-- The host sets the step, the phase and what the phones see, all at once. Every phone receives p_shared, so no secrets in it.
create or replace function public.live_share(p_code text, p_n int, p_phase text, p_shared jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if length(p_shared::text) > 20000 then raise exception 'Too much to share'; end if;
  update public.live_games set asked_at = case when p_n <> n then now() else asked_at end, n = p_n, phase = p_phase, shared = p_shared
  where code = p_code and host = auth.uid() and kind <> 'quiz' and phase <> 'done';
end $$;

create or replace function public.live_role(p_code text, p_seat int, p_role text) returns void
language sql security definer set search_path = '' as $$
  update public.live_players p set role = left(p_role, 30) from public.live_games g
  where g.code = p.code and p.code = p_code and p.seat = p_seat and g.host = auth.uid()
$$;

-- One move per player per step, while the step is open. True when it counted.
create or replace function public.live_submit(p_code text, p_n int, p_value jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_value is null or length(p_value::text) > 1000 then return false; end if;
  insert into public.live_moves (code, n, user_id, value)
  select g.code, g.n, p.user_id, p_value from public.live_games g join public.live_players p on p.code = g.code
  where g.code = p_code and g.kind <> 'quiz' and g.phase = 'ask' and g.n = p_n and p.user_id = auth.uid() and not p.removed
  on conflict do nothing;
  return found;
end $$;

-- The host's own game, to load the questions or pick up again after closing the page.
create or replace function public.live_hosting() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', code, 'kind', kind, 'title', title, 'questions', questions) from public.live_games
  where host = auth.uid() and phase <> 'done' and created_at > now() - interval '6 hours'
$$;

-- Moves to a question, its answer, or the end. Asking for the same step twice changes nothing.
create or replace function public.live_move(p_code text, p_n int, p_phase text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.live_games g set n = p_n, phase = p_phase,
    asked_at = case when p_phase = 'ask' then now() + interval '4 seconds' else g.asked_at end
  where g.code = p_code and g.host = auth.uid() and g.kind = 'quiz' and (
    (p_phase = 'ask' and g.phase in ('lobby', 'reveal') and p_n = g.n + 1 and p_n < jsonb_array_length(g.questions))
    or (p_phase = 'reveal' and g.phase = 'ask' and p_n = g.n)
    or (p_phase = 'done' and g.phase <> 'done' and p_n = g.n));
end $$;

create or replace function public.live_remove(p_code text, p_seat int) returns void
language sql security definer set search_path = '' as $$
  update public.live_players p set removed = true from public.live_games g
  where g.code = p.code and p.code = p_code and p.seat = p_seat and g.host = auth.uid()
$$;

-- Returns null when it worked, or why not: 'code', 'host', 'full', 'removed', 'name', or 'team' when a shift is needed.
-- Joining again just updates the name and shift.
create or replace function public.live_join(p_code text, p_name text, p_team text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare nm text := left(btrim(regexp_replace(p_name, '\s+', ' ', 'g')), 16);
begin
  if not exists (select 1 from public.students where id = auth.uid()) then raise exception 'Sign in first' using errcode = '42501'; end if;
  if nm is null or nm !~ '[[:alnum:]]' then return 'name'; end if;
  if not exists (select 1 from public.live_games where code = p_code and phase <> 'done') then return 'code'; end if;
  if exists (select 1 from public.live_games where code = p_code and host = auth.uid()) then return 'host'; end if;
  if exists (select 1 from public.live_players where code = p_code and user_id = auth.uid() and removed) then return 'removed'; end if;
  if not (select teams from public.live_games where code = p_code) then p_team := null;
  elsif p_team is null or p_team not in ('A', 'B', 'C') then return 'team'; end if;
  if (select count(*) from public.live_players where code = p_code) >= 200 then return 'full'; end if;
  insert into public.live_players as p (code, user_id, name, team) values (p_code, auth.uid(), nm, p_team)
  on conflict (code, user_id) do update set name = excluded.name, team = excluded.team;
  return null;
end $$;

-- True when it counted. Only the first answer to the open question does.
create or replace function public.live_answer(p_code text, p_n int, p_pick int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare g public.live_games; ms numeric; ok boolean; st int;
begin
  select * into g from public.live_games where code = p_code and kind = 'quiz' and phase = 'ask' and n = p_n;
  if not found or not exists (select 1 from public.live_players where code = p_code and user_id = auth.uid() and not removed) then return false; end if;
  ms := extract(epoch from now() - g.asked_at) * 1000;
  if ms < 0 or ms > 21000 then return false; end if;       -- a second of grace for a slow signal
  if p_pick is null or p_pick not between 0 and jsonb_array_length(g.questions->p_n->'choices') - 1 then return false; end if;
  ok := p_pick = (g.questions->p_n->>'answer')::int;
  st := case when ok then 1 + coalesce((select streak from public.live_answers where code = p_code and user_id = auth.uid() and n = p_n - 1), 0) else 0 end;
  insert into public.live_answers (code, n, user_id, pick, correct, streak, points)
  values (p_code, p_n, auth.uid(), p_pick, ok, st,          -- same rule as round_points
    case when ok then 500 + floor(500 - least(20000, ms) / 40 + 0.5)::int + 100 * least(5, st - 1) else 0 end)
  on conflict do nothing;
  return found;
end $$;

-- Shifts are rarely the same size, so a shift's score is the average of its players, not the sum.
create or replace function public.live_teams(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_agg(to_jsonb(t) order by t.rank, t.team) from (
    select team, count(*) players, round(avg(points))::int points, rank() over (order by round(avg(points)) desc) as rank
    from (select p.team, p.user_id, coalesce(sum(x.points), 0) points
      from public.live_players p left join public.live_answers x using (code, user_id)
      where p.code = p_code and not p.removed and p.team is not null group by p.team, p.user_id) e
    group by team) t
$$;

-- What a phone or the big screen should show right now. Null when the game is over and gone, or the caller isn't in it.
create or replace function public.live_state(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.live_games; me public.live_players; q jsonb; r jsonb; a public.live_answers;
begin
  select * into g from public.live_games where code = p_code;
  if not found then return null; end if;
  q := g.questions->g.n;
  r := jsonb_build_object('phase', g.phase, 'n', g.n, 'total', jsonb_array_length(g.questions), 'title', g.title, 'kind', g.kind, 'shared', g.shared,
    'teams', case when g.teams then coalesce(public.live_teams(p_code), '[]') end,
    'opensIn', (extract(epoch from g.asked_at - now()) * 1000)::int,
    'players', (select count(*) from public.live_players where code = p_code and not removed));

  if g.host = auth.uid() then
    return r || jsonb_build_object('host', true,
      'answered', (select count(*) from public.live_answers x join public.live_players p using (code, user_id) where x.code = p_code and x.n = g.n and not p.removed),
      'picks', case when g.phase = 'reveal' then (select jsonb_agg((select count(*) from public.live_answers x join public.live_players p using (code, user_id)
          where x.code = p_code and x.n = g.n and x.pick = c and not p.removed) order by c)
        from generate_series(0, jsonb_array_length(q->'choices') - 1) c) end,
      'list', coalesce((select jsonb_agg(to_jsonb(t)) from (
        select p.seat, p.name, p.team, p.role, (select m.value from public.live_moves m where m.code = p_code and m.n = g.n and m.user_id = p.user_id) as move, coalesce(sum(x.points), 0)::int points, rank() over (order by coalesce(sum(x.points), 0) desc) as rank
        from public.live_players p left join public.live_answers x using (code, user_id)
        where p.code = p_code and not p.removed group by p.seat, p.name, p.team, p.role, p.user_id order by points desc, p.seat) t), '[]'),
      'missed', case when g.phase = 'done' then (select jsonb_agg(jsonb_build_object('n', i,
          'right', (select count(*) from public.live_answers x where x.code = p_code and x.n = i and x.correct)) order by i)
        from generate_series(0, g.n) i) end);
  end if;

  select * into me from public.live_players where code = p_code and user_id = auth.uid();
  if not found then return null; end if;
  if me.removed then return jsonb_build_object('phase', 'removed'); end if;
  select * into a from public.live_answers where code = p_code and n = g.n and user_id = auth.uid();
  return r || jsonb_build_object('host', false, 'name', me.name, 'team', me.team, 'role', me.role,
      'move', (select value from public.live_moves where code = p_code and n = g.n and user_id = auth.uid()), 'choices', case when g.phase in ('ask', 'reveal') then q->'choices' end, 'pick', a.pick)
    || case when g.phase in ('reveal', 'done') then (
      select jsonb_build_object('points', t.points, 'rank', t.rank) from (
        select p.user_id, coalesce(sum(x.points), 0)::int points, rank() over (order by coalesce(sum(x.points), 0) desc) as rank
        from public.live_players p left join public.live_answers x using (code, user_id)
        where p.code = p_code and not p.removed group by p.user_id) t where t.user_id = auth.uid()) else '{}' end
    || case when g.phase = 'reveal' then jsonb_build_object('answer', q->'answer', 'gained', coalesce(a.points, 0), 'streak', coalesce(a.streak, 0)) else '{}' end;
end $$;

-- ---------------------------------------------------------------- used by the instructor dashboard

create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_instructor();
  return jsonb_build_object(
    'students', coalesce((select jsonb_agg(to_jsonb(r) order by r.last_seen_at desc) from (
      select s.*, f.group_name as "group", f.email is not null and (f.expires_at is null or f.expires_at > now()) as free,
        b.user_id is not null as paying, b.expires_at as paid_until, b.will_renew, b.store, b.reminded_at,
        coalesce(a.n, 0) answers, coalesce(a.ok, 0) correct, coalesce(a.week, 0) answers_week, a.last_answer_at,
        (select jsonb_agg(w.topic) from (
          select topic from public.answers where user_id = s.id group by topic
          having count(*) >= 2 and avg(correct::int) < 0.6 order by avg(correct::int), count(*) desc limit 3) w) weak
      from public.students s
      left join public.free_access f on f.email = s.email
      left join public.subscriptions b on b.user_id = s.id and b.expires_at > now()
      left join (select user_id, count(*) n, count(*) filter (where correct) ok,
          count(*) filter (where answered_at > now() - interval '7 days') week, max(answered_at) last_answer_at
        from public.answers group by user_id) a on a.user_id = s.id
      where not exists (select 1 from public.instructors i where i.email = s.email)) r), '[]'),
    -- Usage across every student, week by week.
    'usage', (select jsonb_agg(to_jsonb(r) order by r.week) from (
      select w::date as week,
        (select count(distinct a.user_id) from public.answers a join public.students s on s.id = a.user_id
          where a.answered_at >= w and a.answered_at < w + interval '7 days'
            and not exists (select 1 from public.instructors i where i.email = s.email)) active,
        (select count(*) from public.answers a join public.students s on s.id = a.user_id
          where a.answered_at >= w and a.answered_at < w + interval '7 days'
            and not exists (select 1 from public.instructors i where i.email = s.email)) answers,
        (select count(*) from public.students s where s.joined_at >= w and s.joined_at < w + interval '7 days'
            and not exists (select 1 from public.instructors i where i.email = s.email)) joined
      from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w) r),
    'access', coalesce((select jsonb_agg(to_jsonb(r) order by r.group_name, r.email) from (
      select f.*, exists (select 1 from public.students s where s.email = f.email) as signed_up from public.free_access f) r), '[]'),
    'messages', coalesce((select jsonb_agg(to_jsonb(r) order by r.sent_at desc) from (
      select m.id, m.kind, m.subject, m.body, m.sent_at, m.handled_at, m.user_id, s.name, s.email, q.stem
      from public.messages m join public.students s on s.id = m.user_id
      left join public.question_index q on m.kind = 'report' and q.id = m.subject
      order by m.sent_at desc limit 1000) r), '[]'));
end $$;

-- What a set of students struggles with. grp null = everyone.
create or replace function public.admin_topics(grp text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_instructor();
  return (with a as (
    select x.* from public.answers x join public.students s on s.id = x.user_id
    left join public.free_access f on f.email = s.email
    where (grp is null or f.group_name = grp)
      and not exists (select 1 from public.instructors i where i.email = s.email))
  select jsonb_build_object(
    'topics', coalesce((select jsonb_agg(to_jsonb(t) order by t.correct::real / t.answers, t.answers desc) from (
      select area, topic, count(*) answers, count(*) filter (where correct) correct, count(distinct user_id) students
      from a group by area, topic) t), '[]'),
    'questions', coalesce((select jsonb_agg(to_jsonb(t)) from (
      select a.question_id, a.topic, q.stem, count(*) answers, count(*) filter (where not a.correct) missed, count(distinct user_id) students
      from a left join public.question_index q on q.id = a.question_id
      group by a.question_id, a.topic, q.stem having count(distinct user_id) >= 2 and count(*) filter (where not a.correct) > 0
      order by avg((not a.correct)::int) desc, count(*) desc limit 25) t), '[]')));
end $$;

create or replace function public.admin_student(sid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_instructor();
  return jsonb_build_object(
    'topics', coalesce((select jsonb_agg(to_jsonb(t) order by t.correct::real / t.answers, t.answers desc) from (
      select area, topic, count(*) answers, count(*) filter (where correct) correct
      from public.answers where user_id = sid group by area, topic) t), '[]'),
    'weeks', coalesce((select jsonb_agg(to_jsonb(t) order by t.week) from (
      select (date_trunc('week', answered_at))::date as week, count(*) answers, count(*) filter (where correct) correct
      from public.answers where user_id = sid and answered_at > now() - interval '12 weeks' group by 1) t), '[]'),
    'cases', coalesce((select jsonb_agg(to_jsonb(t) order by t.done_at desc) from (
      select title, score, done_at from public.case_results where user_id = sid) t), '[]'),
    'games', coalesce((select jsonb_agg(to_jsonb(t) order by t.game) from (
      select game, count(*) rounds, max(points) best, max(played_at) as last from public.game_rounds where user_id = sid group by game) t), '[]'));
end $$;

-- Everyone in a class at EMT or Advanced EMT level, with both quizzes and how much they practiced before and between them.
create or replace function public.admin_quiz() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_instructor();
  return jsonb_build_object(
    'open', coalesce((select jsonb_object_agg(group_name, opened_at) from public.quiz_groups), '{}'),
    'rows', coalesce((select jsonb_agg(to_jsonb(r) order by lower(coalesce(nullif(r.name, ''), r.email))) from (
      select s.id, s.name, s.email, coalesce(b.level, s.level) as level, coalesce(b.group_name, a.group_name, f.group_name) as "group",
        to_jsonb(b) - 'user_id' as before, to_jsonb(a) - 'user_id' as after,
        (select count(*) from public.answers x where x.user_id = s.id and x.answered_at < b.done_at) as practiced_before,
        (select count(*) from public.answers x where x.user_id = s.id and x.answered_at >= b.done_at
          and x.answered_at < coalesce(a.done_at, 'infinity')) as practiced
      from public.students s
      left join public.free_access f on f.email = s.email
      left join public.quiz_results b on b.user_id = s.id and b.stage = 'before'
      left join public.quiz_results a on a.user_id = s.id and a.stage = 'after'
      where (b.user_id is not null or a.user_id is not null or (f.email is not null and s.level in ('EMT', 'AEMT')))
        and not exists (select 1 from public.instructors i where i.email = s.email)) r), '[]'));
end $$;

create or replace function public.admin_open_quiz(grp text, is_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_instructor();
  if is_open then insert into public.quiz_groups (group_name) values (grp) on conflict do nothing;
  else delete from public.quiz_groups where group_name = grp; end if;
end $$;

-- For a score that can't be real, or a place name that shouldn't be on the board.
create or replace function public.admin_clear_scores(sid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_instructor();
  delete from public.game_rounds where user_id = sid;
  update public.students set initials = null, city = null, state = null where id = sid;
end $$;

create or replace function public.admin_add_access(emails text[], grp text, expires timestamptz default null, lvl text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform public.require_instructor();
  insert into public.free_access (email, group_name, expires_at, level)
  select distinct lower(btrim(e)), coalesce(nullif(left(btrim(grp), 60), ''), 'Beta'), expires, lvl
  from unnest(emails) e where btrim(e) <> ''
  on conflict (email) do update set group_name = excluded.group_name, expires_at = excluded.expires_at, level = excluded.level;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.admin_remove_access(mail text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_instructor();
  delete from public.free_access where email = lower(btrim(mail));
end $$;

create or replace function public.admin_set_questions(items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform public.require_instructor();
  insert into public.question_index (id, stem, topic, area)
  select distinct on (x.id) x.id, x.stem, x.topic, x.area
  from jsonb_to_recordset(items) as x(id text, stem text, topic text, area text)
  on conflict (id) do update set stem = excluded.stem, topic = excluded.topic, area = excluded.area;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.admin_handle_message(mid bigint, done boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_instructor();
  update public.messages set handled_at = case when done then now() end where id = mid;
end $$;

-- ---------------------------------------------------------------- used by the server functions only

-- Paying students who have not opened the app for two months, not yet reminded in the last two months.
create or replace function public.idle_subscribers() returns table (user_id uuid, email text, name text, store text, last_seen_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.email, s.name, b.store, s.last_seen_at
  from public.students s join public.subscriptions b on b.user_id = s.id
  where b.expires_at > now() and b.will_renew
    and s.last_seen_at < now() - interval '60 days'
    and (b.reminded_at is null or b.reminded_at < now() - interval '60 days')
  order by s.last_seen_at limit 200
$$;

create or replace function public.mark_reminded(uid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.subscriptions set reminded_at = now() where user_id = uid
$$;

-- Store messages can arrive late or twice: an older one never overwrites a newer one.
create or replace function public.set_subscription(uid uuid, p_store text, p_product text, p_expires timestamptz, p_renew boolean, p_event_at timestamptz) returns void
language sql security definer set search_path = '' as $$
  insert into public.subscriptions as b (user_id, store, product, expires_at, will_renew, event_at)
  select uid, p_store, p_product, p_expires, p_renew, p_event_at where exists (select 1 from public.students where id = uid)
  on conflict (user_id) do update set store = excluded.store, product = excluded.product, expires_at = excluded.expires_at,
    will_renew = excluded.will_renew, event_at = excluded.event_at
  where b.event_at <= excluded.event_at
$$;

-- ---------------------------------------------------------------- who may call what

do $$
declare f text;
begin
  foreach f in array array['can_host()','live_open(text,text,boolean,jsonb)','live_share(text,int,text,jsonb)','live_role(text,int,text)','live_submit(text,int,jsonb)','live_teams(text)','live_start(text,text,jsonb,boolean)','live_hosting()','live_move(text,int,text)','live_remove(text,int)',
    'live_join(text,text,text)','live_answer(text,int,int)','live_state(text)','my_email()','is_instructor()','require_instructor()','clean_time(double precision)','sync(jsonb)','my_progress()',
    'round_points(jsonb)','high_scores(text,boolean)','set_player(text,text,text)','admin_clear_scores(uuid)','my_quiz(text)','admin_quiz()','admin_open_quiz(text,boolean)',
    'delete_my_account()','admin_overview()','admin_topics(text)','admin_student(uuid)','admin_add_access(text[],text,timestamptz,text)',
    'admin_remove_access(text)','admin_handle_message(bigint,boolean)','admin_set_questions(jsonb)','idle_subscribers()','mark_reminded(uuid)',
    'set_subscription(uuid,text,text,timestamptz,boolean,timestamptz)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['live_open(text,text,boolean,jsonb)','live_share(text,int,text,jsonb)','live_role(text,int,text)','live_submit(text,int,jsonb)',
    'live_start(text,text,jsonb,boolean)','live_hosting()','live_move(text,int,text)','live_remove(text,int)','live_join(text,text,text)',
    'live_answer(text,int,int)','live_state(text)','is_instructor()','sync(jsonb)','my_progress()','high_scores(text,boolean)','set_player(text,text,text)','admin_clear_scores(uuid)','admin_quiz()','admin_open_quiz(text,boolean)','delete_my_account()','admin_overview()','admin_topics(text)',
    'admin_student(uuid)','admin_add_access(text[],text,timestamptz,text)','admin_remove_access(text)','admin_handle_message(bigint,boolean)','admin_set_questions(jsonb)'] loop
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['idle_subscribers()','mark_reminded(uuid)','set_subscription(uuid,text,text,timestamptz,boolean,timestamptz)'] loop
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

insert into public.instructors (email) values ('scott@homeschoolparamedic.com') on conflict do nothing;
