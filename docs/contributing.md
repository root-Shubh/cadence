# Contributing

## Process

1. Every change has a Jira ticket in project `STEPW`.
2. Branch from `develop` as `feature-STEPW-<n>`.
3. Commit as `STEPW-<n> #comment <summary>`.
4. Add tests for new behaviour and a regression test for every fix.
5. Run the checks, then open a pull request into `develop`. Merge once CI is green.
6. Promote `develop` to `qa`, `staging`, `release` and `master` with one pull request each.

Never push directly to a protected branch.

## Checks

```sh
cd web
npm install
npm run typecheck
npm test
npm run build && npm run e2e
node scripts/gradle.mjs testDebugUnitTest lintRelease assembleDebug
```

With a device or emulator attached, also run
`cd web/android && ./gradlew :app:connectedDebugAndroidTest`. A passing browser test does not show
that the native bridge works, so try native changes on Android.

## CI

The web checks, the Android build with unit tests and lint, an unsigned iOS simulator build and a
desktop start-up test on three operating systems.
