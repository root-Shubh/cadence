# Cadence web layer

The cross-platform version of Cadence: web code in a Capacitor shell for Android and
iOS. This is phase 1 (STEPW-70); the Kotlin app in `../app` is still the shipped app.

## What is here

- `src/domain`: step, distance, BMR/RMR, calorie and trend maths, ported from Kotlin
  with the same tests. No platform imports.
- `src/platform`: the step counter contract (`stepCounter.ts`), a fallback for the web
  and tests, and the registration of the native plugin (`index.ts`).
- `capacitor.config.ts`: offline app, no server URL.

## Run

```sh
npm install
npm run typecheck
npm test
```

`npm test` uses Node's built-in test runner (Node 22.18 or newer) and needs no extra
packages for the domain tests.

## Not here yet

The `android/` and `ios/` shells are generated with `npx cap add android` and
`npx cap add ios` once the UI exists (STEPW-72). Native step counting is STEPW-73.
