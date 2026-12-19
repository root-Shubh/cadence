# Cadence (cross-platform)

One TypeScript and React app for Android, iOS and desktop (epic STEPW-69). The Kotlin app in
`../app` stays the shipped app until this one matches it.

## Layout

- `src/domain`: step, distance, BMR/RMR, calorie and trend maths. No platform imports.
- `src/data`: storage, profiles, goals, history, routes, CSV.
- `src/platform`: the step counter and location contracts, with a fallback for browsers.
- `src/ui`: view models and actions (plain functions) and the React screens (`screens.tsx`).
- `src/app`: the app shell that owns state and talks to storage and the device.
- `design/tokens.json` -> `src/styles/tokens.css` (generated): the only place colours and sizes live.
- `android/`, `ios/`, `desktop/`: the platform shells. See `native/README.md`.

## Run

```sh
npm install
npm run dev          # Vite dev server
npm run typecheck
npm test             # node:test for logic, vitest for the screens
npm run build        # dist/, loaded by every shell
npm run e2e          # browser test (needs Chrome, or Edge via Playwright's channel option)
npm run tokens       # regenerate src/styles/tokens.css after editing design/tokens.json
```

Node 22.18 or newer.
