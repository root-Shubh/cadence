# Native layer

The platform projects are committed, like Tower of Babel's:

- `android/`: Capacitor Android shell. The Kotlin plugins live in
  `android/app/src/main/java/com/cadence/plugin/` (`StepCounterPlugin`, `CadenceWidgetPlugin`,
  `StepsWidgetProvider`) and are registered in `MainActivity`. The Kotlin Gradle plugin, the
  `ACTIVITY_RECOGNITION` and `ACCESS_FINE_LOCATION` permissions and the widget receiver are in
  place. There is no `INTERNET` permission: Cadence is offline.
- `ios/`: Capacitor iOS shell. `StepCounterPlugin.swift` and `CadenceWidgetPlugin.swift` are in the
  App target; `Info.plist` has the motion and location usage strings.
- `desktop/`: Electron shell for Linux, macOS and Windows. It has no step sensor, so it is a
  companion: trends, profile, goals, CSV import and export.
- `native/ios/StepsWidget.swift`: the WidgetKit extension. It is not wired in yet: it needs a
  Widget Extension target and an App Group (replace `group.com.example.cadence`), which need an
  Apple developer account (STEPW-80).

The native code only reports raw facts. All counting rules (reboots, midnight, which day a step
belongs to) are in `src/platform/dayTracker.ts` and `nativeSteps.ts`, which have unit tests and a
browser test with a fake phone.

| | Android | iOS |
|---|---|---|
| Source | hardware step counter (`TYPE_STEP_COUNTER`), cumulative since boot | CoreMotion pedometer, exact steps since midnight |
| Permission | `ACTIVITY_RECOGNITION` | Motion & Fitness prompt |
| Background | counts in hardware; the app reads it when opened (a foreground service comes in STEPW-80) | CoreMotion keeps about 7 days |

## Build

```sh
cd web
npm install
npm run build                 # web assets into dist/
npm run cap:sync              # copies dist/ into android/ and ios/
npm run android:debug         # APK in android/app/build/outputs/apk/debug/
npm run desktop:start         # Electron window (after npm run build)
```

Android needs a JDK 21 and an Android SDK (`android/local.properties` with `sdk.dir`, not
committed). iOS builds only on macOS with Xcode: CI builds it for the simulator without signing.

## First checks on a device

1. Open the app: Today says "Cadence needs permission to count steps." with an Allow button.
2. Tap Allow, accept the system prompt. Today shows 0 (earlier steps are unknown on Android).
3. Walk 100 steps, reopen or wait 5 seconds: Today rises by about 100.
4. Force-stop and reopen: the count is kept.
5. Deny the permission once: the notice changes to "blocked", with Try again.

Widgets, routes and what is not built yet are listed in `docs/` and the Jira epic STEPW-69.
