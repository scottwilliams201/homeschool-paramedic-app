# Paramedic Student Homeschool app

iPhone app (Expo / React Native). Built in Expo's cloud, so no Mac is needed.

- `assets/bank.json` is generated from the project's question bank:
  `node scripts/build-bank.js <path to question-bank folder>`
- Settings that change without code (support email, privacy/terms links, video list URL,
  request endpoint, RevenueCat key) are in `app.json` under `expo.extra`.
- Release: GitHub Actions tab, "iOS release", Run workflow. Needs the `EXPO_TOKEN` secret.
- Purchases: RevenueCat entitlement `pro`; the paywall sells the current offering's first package.
