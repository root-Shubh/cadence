# Native plugins (STEPW-73 and STEPW-74)

These are plain source files for the Capacitor `StepCounter` plugin and, later, the widgets and
location. **They have never been compiled or run.** They were written in a session with no Android
or Xcode build available, so the first build on your machine is their first test.

## What they do and do not do

The native code only reports raw facts. All counting rules (reboots, midnight, which day a step
belongs to) are in `web/src/platform/dayTracker.ts` and `nativeSteps.ts`, which have unit tests and
a browser test with a fake phone.

| | Android | iOS |
|---|---|---|
| Source | hardware step counter (`TYPE_STEP_COUNTER`), cumulative since boot | CoreMotion pedometer, exact steps since midnight |
| Permission | `ACTIVITY_RECOGNITION` | Motion & Fitness prompt |
| Background | counts in hardware; the app reads it when opened | CoreMotion keeps about 7 days |
| Limit | steps taken before the first reading of a day are unknown; the gap across midnight is credited to the earlier day | none |

This is simpler than the existing native Android app, which runs its own accelerometer step
detector in a foreground service. That detector, stride estimation, vehicle detection and the
notification are **not** ported; the hardware counter is what the web layer uses.

## Wiring it up (needs network, so it was not done in the session that wrote this)

```
cd web
npm install
npm run build
npx cap add android      # and/or: npx cap add ios
```

Android:
1. Copy `native/android/StepCounterPlugin.kt` into the app module, package `com.cadence.plugin`.
2. Register it in `MainActivity`: `registerPlugin(StepCounterPlugin::class.java)` before `super.onCreate`.
3. Add `<uses-permission android:name="android.permission.ACTIVITY_RECOGNITION" />` to `AndroidManifest.xml`.

iOS:
1. Add `native/ios/StepCounterPlugin.swift` to the App target.
2. Add `NSMotionUsageDescription` to `Info.plist`, for example "Cadence counts your steps."
3. Make sure the plugin is registered (Capacitor 6 and later finds `CAPBridgedPlugin` classes
   in the app target automatically; older versions need a `.m` file).

## First checks on a device

1. Open the app: Today says "Cadence needs permission to count steps." with an Allow button.
2. Tap Allow, accept the system prompt. Today shows 0 (earlier steps are unknown on Android).
3. Walk 100 steps, reopen or wait 5 seconds: Today rises by about 100.
4. Force-stop and reopen: the count is kept.
5. Deny the permission once: the notice changes to "blocked", with Try again.
