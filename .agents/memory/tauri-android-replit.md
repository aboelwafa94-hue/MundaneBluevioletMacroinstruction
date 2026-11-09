---
name: Tauri Android builds on Replit
description: Replit-specific Android SDK setup and reliable validation of generated Tauri APKs.
---

For Android builds in this workspace:
- If the Android SDK package is unavailable through the Replit Nix index, use official Android command-line tools in the ignored workspace cache and verify downloads before installation.
- Tauri's Android build may invoke Vite without the app's required `PORT` and `BASE_PATH`; set them in the build command.
- System `unzip -t` can reject a valid Gradle APK because of extra fields in native `.so` ZIP entries. Validate archive contents with Python `zipfile.testzip()`, then verify its signature and package metadata with Android `apksigner` and `aapt`.

**Why:** The initial Android build hit missing frontend environment variables, and the standard ZIP check failed on a signed APK that passed Android signature verification.

**How to apply:** Prefer the project's Android build script and its Python ZIP check; do not treat `unzip -t` alone as evidence that a Gradle-produced APK is corrupt.
