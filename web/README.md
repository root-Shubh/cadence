# Cadence app

One TypeScript and React app, with native shells.

## Layout

- `src/domain`: step, distance, calorie, trend, pattern, calibration and route-drawing maths.
- `src/data`: storage, profiles, goals, history, time slots, routes, CSV.
- `src/platform`: the step counter, device and location contracts, with browser fallbacks.
- `src/ui`, `src/app`: React screens and the shell that owns state.
- `design/tokens.json` generates `src/styles/tokens.css`: the only place colours and sizes live.
- `android/`: foreground step service, widgets and plugin (Kotlin). `ios/`: CoreMotion plugin
  (Swift). `desktop/`: Electron window; it has no step sensor.

## Run

```sh
npm install
npm run dev               # Vite dev server
npm run typecheck
npm test
npm run build
npm run e2e               # browser test, needs Chrome
npm run tokens            # after editing design/tokens.json
npm run android:debug     # APK, needs JDK 21 and an Android SDK
npm run android:release   # AAB and APK, see ../docs/releasing.md
npm run desktop:start     # after npm run build
```

Node 22.18 or newer. iOS builds need macOS with Xcode; CI builds for the simulator unsigned.
