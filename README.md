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

## Browser version

`npm run build:web -- <folder>` builds the app for homeschoolparamedic.com/app/. Copy the result to `app/` in the website.
It uses the same accounts. There is no way to pay in it, so students need to be on the free access list for full access.
The question bank is part of the page's code, so anyone who can open the page could dig the questions out of it.

## Class games

An instructor opens the app in a browser on a computer, picks Class game on the home screen, chooses any listed game and projects it.
Students sign in on their phones and join with the six-digit code. The big screen shows the question; the phones are the answer pads.
Teams are the three shifts, A, B and C; a shift's score is its players' average, so a small shift isn't at a disadvantage.
Hosting is limited to the `instructors` table by `can_host()`. The database holds the answers and does the timing, and phones ask it
for news about once a second, so 40 players make roughly 40 small requests a second. Class points don't go on the high score boards.

## Games

Timed games on the home screen: ten questions, 20 seconds each. `src/games/engine.ts` holds the rules and says what a game needs,
`src/screens/Game.tsx` plays any of them, and `src/games/index.ts` lists them. A new game is one file with its questions, a line in
that list, and its name in `GAMES` in `dashboard/app.js`. Beat the Monitor uses every approved rhythm-strip question in the bank. `src/Monitor.tsx` plays the strip's own points as a
live monitor trace, six seconds across; the paper strip shows once the question is answered.

Each game id has its own high score board. Boards need accounts; without them each player only sees their own best. Points are
worked out in the database (`round_points`) with the same rule as the engine, but the phone says which answers were right, so
treat scores as friendly competition, not a grade. Players enter three initials to get on the board, and can choose to show
their city and state. An instructor can take someone off the boards from the student's page on the dashboard.

## Drug library and medication games

`src/drugs` holds one record per drug. The drug library, flashcards and medication games (`src/games/meds.ts`) all read it.

- Only ids listed in `src/drugs/approved.json` reach students. A game appears once 10 suitable drugs are approved.
- `EXPO_PUBLIC_ALL_DRUGS=1 npx expo export -p web` builds a preview that includes unreviewed drugs. Never set it for a store build.
- `node scripts/drug-review.js drugs.json` writes the data for the review page.
