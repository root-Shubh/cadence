# Releasing Cadence

## Android (Google Play)

1. Signing key: `~/.android/release/cadence.properties` (or the file named by `CADENCE_SIGNING`)
   with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. **Back up the key and this file.**
2. Raise `versionCode` and `versionName` in `web/android/app/build.gradle` (and `web/package.json`).
3. `cd web && npm run android:release`. The bundle is in
   `android/app/build/outputs/bundle/release/`.
4. In Play Console: create the app `com.cadence`, enrol in Play App Signing, upload the bundle,
   and use [store-listing.md](store-listing.md). Declare the two foreground service types.
   Play may refuse the package name `com.cadence` if another app owns it; change
   `applicationId` before the first upload if so.

## iOS (App Store)

Needs an Apple Developer account and a Mac: open `web/ios/App/App.xcodeproj`, choose your team,
archive and upload. The iOS build has no Home Screen widget or background route recording.
