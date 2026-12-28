---
name: Android native PDF migration
description: Staged migration from the Android WebView PDF renderer to a native Android viewer.
---

Keep the existing WebView PDF reader available until the Android-native replacement is complete. The migration is Android-only; web and Windows behavior must stay unchanged.

Stage 1 is view, scroll, and zoom, with an APK built for device testing. Stage 2 adds stylus writing while retaining and displaying annotations already stored by the app. Stage 3 moves the remaining PDF tools. Keep each stage isolated so the existing reader remains a usable fallback and rollback path.

**Why:** the user approved a gradual native-renderer migration to improve Android responsiveness without disrupting current users or losing saved annotations.

**How to apply:** gate the native viewer to Android, avoid changing or replacing the local annotation store, and do not retire the WebView path until the user validates the native implementation through the remaining stages.
