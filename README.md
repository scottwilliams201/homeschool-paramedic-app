# Paramedic Student Homeschool app

iPhone app (Expo / React Native). Built in Expo's cloud, so no Mac is needed.

- `assets/bank.json` is generated from the project's question bank:
  `node scripts/build-bank.js <path to question-bank folder>`
- Settings that change without code (support email, privacy/terms links, video list URL,
  request endpoint, RevenueCat key) are in `app.json` under `expo.extra`.
- Release: GitHub Actions tab, "iOS release", Run workflow. Needs the `EXPO_TOKEN` secret.
- Purchases: RevenueCat entitlement `pro`; the paywall sells the current offering's first package.

## Accounts, progress and the instructor dashboard

Students sign in with a code sent to their email. The app works offline: answers wait on the phone and are sent
when there is a signal. With `supabaseUrl` blank in `app.json`, the app runs without accounts.

- `supabase/schema.sql`: tables, and the functions that are the only way in to them. The `instructors` table says who can open the dashboard.
- `supabase/email-code.html`: the sign-in email. Use it for both the "Confirm signup" and "Magic Link" templates; the default ones have no code in them.
- `supabase/functions/subscriptions`: RevenueCat webhook, records who is paying.
- `supabase/functions/idle-reminders` + `supabase/schedule.sql`: daily email to paying students who have been away for two months.
- `dashboard/`: the instructor dashboard, a static page. Goes on the website under `/instructor/`; put `_headers` at the site root.

Set up a new Supabase project:

1. Run `schema.sql`.
2. Auth settings: keep "Confirm email" on, code length 6, both email templates as above, custom SMTP (Supabase's own mailer only sends a few emails an hour).
3. Raise the auth email rate limit to at least 100 an hour before a whole class signs in at once.
4. Put the project URL and public key in `app.json` and `dashboard/config.js`.
5. Deploy both functions. Secrets: `SMTP_USER` and `SMTP_PASS` for idle-reminders, `REVENUECAT_WEBHOOK_SECRET` for subscriptions. Run `schedule.sql`, and point the RevenueCat webhook at `subscriptions`.
6. For app store reviewers, add a user with a password in the Supabase dashboard and put that email on the free access list.

EMT and Advanced EMT students get the items marked `track: refresher` once those are in the bank (`scripts/build-bank.js`
reads the main `refresher/` files). Until then they see the paramedic questions.

## My Misses

A question goes on the list when it's answered wrong and comes off after two right answers in a row (`GOT_IT` in `src/model.ts`).
The list is worked out from the answer log, so nothing extra is stored. In a My Misses round, a question missed again comes back
before the round ends. Missed case-study questions come back with their case story. Timed games don't count.

## Class quiz (before and after)

EMTs and Advanced EMTs on the free access list take 20 questions before they use the app and 20 matched ones after. The pairs
are in the question bank's `refresher/quiz-pairs.json`; `scripts/build-bank.js` packs them once all 48 questions are approved, and until then
the quiz stays hidden. While a student is between quizzes, those questions are kept out of practice, the review games and any class game.
The instructor opens the second quiz for each group on the dashboard's Class quiz tab. Which version comes first is shared out
evenly within each group and level, so one version being harder doesn't skew the result. The first try counts, and
"Reset my progress" keeps quiz results.

## Browser version

`npm run build:web -- <folder>` builds the app for homeschoolparamedic.com/app/. Copy the result to `app/` in the website.
It uses the same accounts. There is no way to pay in it, so students need to be on the free access list for full access.
The question bank is part of the page's code, so anyone who can open the page could dig the questions out of it.

## Class games

An instructor opens the app in a browser on a computer, picks Class game on the home screen and projects it. Hosting is limited to the
`instructors` table by `can_host()`. There are two kinds.

**Nobody races anybody in class.** Scott chose this on 2026-12-27 to stay clear of patents on online quiz competitions. Before adding to
class games, keep to these rules: shifts never compete, no points or ranking, and no clock, score or right-or-wrong mark on a phone during
play. The timed games students play alone, and their high score boards, are separate. Boards stay one person at a time, never by shift or school.

### Run the Call

In `src/calls/`. The whole class saves one patient. A shift works the first beat, gives B shift a spoken report, and so on; every shift
works the last beat together. A different shift opens each call. Every phone on duty shows a job (lead, airway, meds, monitor), information
nobody else can see, and one decision. People sharing a job vote. At a handoff the outgoing phones show only what their owner has to pass
on, and the incoming phones say to listen. The answers are gone over on the big screen after the call, so they don't spoil a handoff.
`engine.ts` holds the rules, `CallBoard.tsx` the big screen and `CallPad.tsx` the phone.

Students sign in on their phones and join with the six-digit code. The database keeps the room in step (`live_*` in `supabase/schema.sql`),
and phones ask it for news about once a second, so 40 players make roughly 40 small requests a second.

Calls are in `assets/calls.json`, copied by `scripts/build-bank.js` from the question bank's `calls/` folder. Only calls Scott has approved are included,
and the host's button stays hidden until there is at least one. Beats and choices are matched by position, so don't reorder a call while a class is playing.

### Call it out

`src/screens/CallItOut.tsx` puts questions from any game on the big screen, such as a rhythm running on the monitor. The class answers
out loud and the instructor shows the answer. No phones, clock or score, and nothing is saved.

## Games

Timed games on the home screen: ten questions, 20 seconds each. `src/games/engine.ts` holds the rules and says what a game needs,
`src/screens/Game.tsx` plays any of them, and `src/games/index.ts` lists them. A new game is one file with its questions, a line in
that list, and its name in `GAMES` in `dashboard/app.js`. Beat the Monitor uses every approved rhythm-strip question in the bank. `src/Monitor.tsx` plays the strip's own points as a
live monitor trace, six seconds across; the paper strip shows once the question is answered.

`src/games/review.ts` makes a review game for each of the five areas at each level. It unlocks once a student has answered 60% of
the area's questions (`FINISH_SHARE`) and opens from the topic list or the results screen. EMTs and Advanced EMTs get theirs once
their refresher questions are approved and in the bank.

Each game id has its own high score board. Boards need accounts; without them each player only sees their own best. Points are
worked out in the database (`round_points`) with the same rule as the engine, but the phone says which answers were right, so
treat scores as friendly competition, not a grade. Players enter three initials to get on the board, and can choose to show
their city and state. An instructor can take someone off the boards from the student's page on the dashboard.
