# Verification

Date: 2026-08-11

## Passed

- `node node_modules\next\dist\bin\next build --webpack`
  - Result: passed.
- `node scripts\web-smoke.mjs`
  - Result: passed.
  - Covered: smart views, channel panel, detail workflow, read/clear behavior, corrupted storage fallback, no main-list `OK/SLA/Neden` clutter.
- `npm run lint`
  - Result: passed with 2 existing Next `<img>` warnings, 0 errors.
- `npx cap sync android`
  - Result: passed.
- Android Gradle debug build with JDK 21
  - Result: passed.
- `aapt dump badging android\app\build\outputs\apk\debug\app-debug.apk`
  - Package: `com.pofuduk.mantar`
  - Label: `Pofuduk Mantar`
  - Activity: `com.karpuztost.makinesi.MainActivity`

## Blocked

- Device install was attempted after ADB saw `hauct4q8ino7wgvw`.
- `adb uninstall com.pofuduk.mantar` succeeded.
- `adb install -r -g app-debug.apk` failed with `INSTALL_FAILED_USER_RESTRICTED: Install canceled by user`.
- After that failure the phone disappeared from `adb devices`.
- Action needed: reconnect phone, approve USB debugging, and enable MIUI install via USB, then reinstall APK.
