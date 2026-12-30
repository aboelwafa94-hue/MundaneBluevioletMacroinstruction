---
name: Tauri Android builds on Replit
description: Replit-specific Android SDK setup and reliable validation of generated Tauri APKs.
---

For Android builds in this workspace:
- If the Android SDK package is unavailable through the Replit Nix index, use official Android command-line tools in the ignored workspace cache and verify downloads before installation.
- Tauri's Android build may invoke Vite without the app's required `PORT` and `BASE_PATH`; set them in the build command.
- Check `rustup toolchain list` before native Cargo validation; this workspace may have no default Rust toolchain, causing Cargo metadata/check commands to stop before compiling.
- Rust commands may fail with `cannot allocate memory in static TLS block` before compilation because the Replit `LD_AUDIT` hooks conflict with rustup; run them with `env -u LD_AUDIT -u REPLIT_LD_AUDIT RUSTUP_TOOLCHAIN=stable`.
- The Replit `rust-stable` module provides `rustc`/`cargo` but not `rustup`; the Tauri Android build script needs `rustup` to install its pinned toolchain and Android target.
- System `unzip -t` can reject a valid Gradle APK because of extra fields in native `.so` ZIP entries. Validate archive contents with Python `zipfile.testzip()`, then verify its signature and package metadata with Android `apksigner` and `aapt`.
- Name each new APK with its build date and the next sequential revision suffix (`R1`, `R2`, and so on); preserve earlier APKs instead of reusing their names.
- If an APK is too large for the workspace file card, distribute it inside a separate compressed ZIP and verify the extracted APK hash; never recompress or replace the APK itself.
- Tauri's Android build may reorder the tracked generated PDF intent filters in `AndroidManifest.xml`; restore that generated-only diff before pushing unless the manifest change was intentional.

**Why:** Native Android/Windows checks can fail before reaching project code when the local Rust toolchain is absent; the initial Android build also needed frontend environment variables, and the standard ZIP check failed on a signed APK that passed Android signature verification.

**Why:** Rustup can terminate during startup on this Replit image when the injected audit libraries initialize static TLS; unsetting those two environment variables lets compiler checks reach the project code.

**Why:** The available Rust language module does not include the `rustup` command, but this project's Android build script installs Rust 1.90 and `aarch64-linux-android` through rustup.

**Why:** The user asked for date-plus-revision APK names because repeated builds on one date were difficult to distinguish.

**Why:** Workspace file-card uploads can reject large APKs, while compressing a wrapper archive preserves the installable APK bytes.

**Why:** `tauri android build` rewrote the checked-in generated manifest during packaging even though no manifest edit was requested.

**Why:** A fresh GitHub checkout omits ignored Tauri Gradle metadata; `tauri android init` alone does not create it, and the Android Cargo build script needs the same project, WRY package/library, and NDK compiler environment as the Tauri CLI.

**How to apply:** Prefer the project's Android build script and its Python ZIP check; do not treat `unzip -t` alone as evidence that a Gradle-produced APK is corrupt. For each APK, choose the next unused `R` suffix and keep prior outputs intact. If delivery requires an outer archive, verify its contents and SHA-256 against the original APK.

**How to apply:** Prefix Rustup/Cargo validation commands with the environment workaround only when the static-TLS startup error appears; do not change app code to compensate.

**How to apply:** Before running the Tauri Android build, confirm `rustup` is present; if only `rustc` and `cargo` are installed, install the `rustup` system package before retrying.

**How to apply:** After a native build, review generated Android manifest diffs and revert only incidental generator changes before committing source updates.

**How to apply:** For a Kotlin-only Android CI check on a clean checkout, run `cargo check --target aarch64-linux-android --lib` with `TAURI_ANDROID_PROJECT_PATH`, `WRY_ANDROID_PACKAGE`, `WRY_ANDROID_LIBRARY`, `WRY_ANDROID_KOTLIN_FILES_OUT_DIR`, and the NDK linker/compiler/archive paths set before Gradle.
