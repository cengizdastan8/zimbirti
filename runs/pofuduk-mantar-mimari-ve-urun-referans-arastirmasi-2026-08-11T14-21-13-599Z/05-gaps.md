# Gaps

## Supported

- Android notification listener architecture.
- Local-first inbox architecture.
- Shared inbox triage concepts.
- Mobile task inbox smart-view patterns.
- Current app package/build identity.

## Partial

- Native persistent history with Room/SQLite was researched but not implemented in this iteration. Current bounded SharedPreferences queue is acceptable for V1 capture handoff.
- Full feature-module refactor was documented but not implemented to avoid a wide risky rewrite in the same pass.

## Missing

- Device install verification is blocked until the phone reappears in ADB and MIUI permits USB install.
- YouTube research was not used because the user specifically prioritized repos/code/systems and repository evidence was enough for this architecture pass.
