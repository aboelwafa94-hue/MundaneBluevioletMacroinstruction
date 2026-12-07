---
name: Tauri Android builds on Replit
description: Replit-specific Android SDK setup and reliable validation of generated Tauri APKs.
---

For Android builds in this workspace:
- If the Android SDK package is unavailable through the Replit Nix index, use official Android command-line tools in the ignored workspace cache and verify downloads before installation.
- Tauri's Android build may invoke Vite without the app's required `PORT` and `BASE_PATH`; set them in the build command.
- Check `rustup toolchain list` before native Cargo validation; this workspace may have no default Rust toolchain, causing Cargo metadata/check commands to stop before compiling.
- Tauri/Gradle may resolve Cargo directly from Nix and bypass `RUSTUP_TOOLCHAIN`. Put the selected Rustup toolchain's `bin` directory first in `PATH`, and verify `cargo --version` and `rustc --version` match before building.
- Rust commands may fail with `cannot allocate memory in static TLS block` before compilation because the Replit `LD_AUDIT` hooks conflict with rustup; run them with `env -u LD_AUDIT -u REPLIT_LD_AUDIT RUSTUP_TOOLCHAIN=stable`.
- System `unzip -t` can reject a valid Gradle APK because of extra fields in native `.so` ZIP entries. Validate archive contents with Python `zipfile.testzip()`, then verify its signature and package metadata with Android `apksigner` and `aapt`.
- Name each new APK with its build date and the next sequential revision suffix (`R1`, `R2`, and so on); preserve earlier APKs instead of reusing their names.
- If an APK is too large for the workspace file card, distribute it inside a separate compressed ZIP and verify the extracted APK hash; never recompress or replace the APK itself.

**Why:** Native Android/Windows checks can fail before reaching project code when the local Rust toolchain is absent; the initial Android build also needed frontend environment variables, and the standard ZIP check failed on a signed APK that passed Android signature verification.

**Why:** `RUSTUP_TOOLCHAIN` only selects a compiler when Cargo is launched through Rustup; a Nix Cargo earlier in `PATH` can still use an older Rust compiler.

**Why:** Rustup can terminate during startup on this Replit image when the injected audit libraries initialize static TLS; unsetting those two environment variables lets compiler checks reach the project code.

**Why:** The user asked for date-plus-revision APK names because repeated builds on one date were difficult to distinguish.

**Why:** Workspace file-card uploads can reject large APKs, while compressing a wrapper archive preserves the installable APK bytes.

**Why:** A fresh Android debug build spent over 20 minutes linking its large native library inside the 8 GiB build container, while an older APK remained in Gradle's output directory.

**How to apply:** Prefer the project's Android build script and its Python ZIP check; do not treat `unzip -t` alone as evidence that a Gradle-produced APK is corrupt. For each APK, choose the next unused `R` suffix and keep prior outputs intact. If delivery requires an outer archive, verify its contents and SHA-256 against the original APK.

**How to apply:** If Tauri reports dependencies require a newer Rust than the compiler Cargo is using, check executable paths as well as `RUSTUP_TOOLCHAIN`; prepend `$HOME/.rustup/toolchains/<version>-x86_64-unknown-linux-gnu/bin` before restarting the build.

**How to apply:** Prefix Rustup/Cargo validation commands with the environment workaround only when the static-TLS startup error appears; do not change app code to compensate.

**How to apply:** Do not mistake a pre-existing Gradle APK for a completed build. Wait for the build script's success and checksum output, then verify the APK timestamp, signature, and package metadata before delivery.
