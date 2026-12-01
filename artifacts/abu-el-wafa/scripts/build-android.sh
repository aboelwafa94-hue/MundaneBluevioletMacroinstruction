#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
WORKSPACE_ROOT="$(cd "$APP_DIR/../.." && pwd)"
SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$WORKSPACE_ROOT/.cache/android-sdk}}"

if [[ ! -d "$SDK_ROOT/platforms" || ! -d "$SDK_ROOT/ndk" ]]; then
  echo "Android SDK/NDK not found at $SDK_ROOT. Install the Android SDK, accept its licenses, then set ANDROID_HOME." >&2
  exit 1
fi

if [[ -z "${JAVA_HOME:-}" ]]; then
  JAVA_BIN="$(command -v java || true)"
  if [[ -z "$JAVA_BIN" ]]; then
    echo "Java is required. Set JAVA_HOME to a supported JDK." >&2
    exit 1
  fi
  JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$JAVA_BIN")")")"
fi
export JAVA_HOME
export ANDROID_HOME="$SDK_ROOT"
export ANDROID_SDK_ROOT="$SDK_ROOT"

if [[ -z "${NDK_HOME:-}" ]]; then
  NDK_HOME="$SDK_ROOT/ndk/27.0.12077973"
  if [[ ! -d "$NDK_HOME" ]]; then
    NDK_HOME="$(find "$SDK_ROOT/ndk" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1)"
  fi
fi
if [[ ! -d "$NDK_HOME" ]]; then
  echo "Android NDK not found. Install an NDK with sdkmanager and set NDK_HOME." >&2
  exit 1
fi
export NDK_HOME
export ANDROID_NDK_HOME="$NDK_HOME"
export PATH="$SDK_ROOT/platform-tools:$SDK_ROOT/cmdline-tools/latest/bin:$PATH"
export PORT="${PORT:-22088}"
export BASE_PATH="${BASE_PATH:-/}"
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$WORKSPACE_ROOT/.cache/gradle}"

if command -v rustup >/dev/null 2>&1; then
  if ! rustup toolchain list | grep -q '^1\.90\.0'; then
    rustup toolchain install 1.90.0 --profile minimal
  fi
  export RUSTUP_TOOLCHAIN=1.90.0
  if ! rustup target list --toolchain 1.90.0 --installed | grep -qx 'aarch64-linux-android'; then
    rustup target add --toolchain 1.90.0 aarch64-linux-android
  fi
else
  echo "rustup is required to select the pinned Rust 1.90.0 Android toolchain." >&2
  exit 1
fi

# ANDROID_BUILD_TYPE=release produces the release APK, which must be signed
# with the project keystore exported through the ANDROID_KEYSTORE_* variables.
# The default stays the debug build so existing runs keep working unchanged.
BUILD_TYPE="${ANDROID_BUILD_TYPE:-debug}"
if [[ "$BUILD_TYPE" != "debug" && "$BUILD_TYPE" != "release" ]]; then
  echo "ANDROID_BUILD_TYPE must be debug or release." >&2
  exit 1
fi

if [[ "$BUILD_TYPE" == "release" ]]; then
  for REQUIRED_VAR in ANDROID_KEYSTORE_PATH ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_ALIAS ANDROID_KEY_PASSWORD; do
    if [[ -z "${!REQUIRED_VAR:-}" ]]; then
      echo "Release build requires $REQUIRED_VAR to be exported." >&2
      exit 1
    fi
  done
  if [[ ! -f "$ANDROID_KEYSTORE_PATH" ]]; then
    echo "Keystore file not found at ANDROID_KEYSTORE_PATH." >&2
    exit 1
  fi
  BUILD_ARGS=(--apk --target aarch64 --ci)
  DEFAULT_APK_NAME="abu-el-wafa-studio-arm64-release.apk"
  APK_SOURCE="$APP_DIR/src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk"
else
  BUILD_ARGS=(--debug --apk --target aarch64 --ci)
  DEFAULT_APK_NAME="abu-el-wafa-studio-arm64-debug.apk"
  APK_SOURCE="$APP_DIR/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk"
fi

cd "$WORKSPACE_ROOT"
pnpm --filter @workspace/abu-el-wafa exec tauri android build "${BUILD_ARGS[@]}"

if [[ ! -f "$APK_SOURCE" ]]; then
  APK_SOURCE="$(find "$APP_DIR/src-tauri/gen/android/app/build/outputs/apk" -type f -name "*-${BUILD_TYPE}.apk" ! -name '*-unsigned.apk' -print -quit)"
fi
if [[ -z "$APK_SOURCE" || ! -f "$APK_SOURCE" ]]; then
  echo "Android build finished without a signed $BUILD_TYPE APK." >&2
  exit 1
fi

OUTPUT_DIR="$WORKSPACE_ROOT/generated-artifacts/android"
APK_OUTPUT_NAME="${ANDROID_APK_OUTPUT_NAME:-$DEFAULT_APK_NAME}"
if [[ ! "$APK_OUTPUT_NAME" =~ ^[A-Za-z0-9._-]+\.apk$ ]]; then
  echo "ANDROID_APK_OUTPUT_NAME must be a simple .apk filename." >&2
  exit 1
fi
OUTPUT_APK="$OUTPUT_DIR/$APK_OUTPUT_NAME"
mkdir -p "$OUTPUT_DIR"
cp "$APK_SOURCE" "$OUTPUT_APK"
python3 - "$OUTPUT_APK" <<'PY'
import sys
import zipfile

apk_path = sys.argv[1]
with zipfile.ZipFile(apk_path) as apk:
    invalid_member = apk.testzip()
    if invalid_member:
        raise SystemExit(f"APK archive integrity check failed at {invalid_member}")
    if "AndroidManifest.xml" not in apk.namelist():
        raise SystemExit("APK is missing AndroidManifest.xml")
PY
APKSIGNER="$(find "$SDK_ROOT/build-tools" -mindepth 2 -maxdepth 2 -type f -name apksigner | sort -V | tail -n 1)"
if [[ -z "$APKSIGNER" ]]; then
  echo "apksigner was not found in Android build-tools." >&2
  exit 1
fi
# Print the signing certificate so the run log shows which key signed the
# APK, and fail if verification does not pass.
"$APKSIGNER" verify --print-certs "$OUTPUT_APK"
sha256sum "$OUTPUT_APK"
ls -lh "$OUTPUT_APK"
