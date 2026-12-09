import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const REPO_ROOT = path.resolve(APP_ROOT, "../..");

function read(relative: string): string {
  return readFileSync(path.join(REPO_ROOT, relative), "utf8");
}

const GRADLE = "artifacts/abu-el-wafa/src-tauri/gen/android/app/build.gradle.kts";
const BUILD_SCRIPT = "artifacts/abu-el-wafa/scripts/build-android.sh";
const WORKFLOW = ".github/workflows/build-windows-installer.yml";

test("release signing config reads the keystore from the environment", () => {
  const gradle = read(GRADLE);
  assert.match(gradle, /signingConfigs\s*\{/);
  assert.match(gradle, /create\("release"\)/);
  for (const variable of [
    "ANDROID_KEYSTORE_PATH",
    "ANDROID_KEYSTORE_PASSWORD",
    "ANDROID_KEY_ALIAS",
    "ANDROID_KEY_PASSWORD",
  ]) {
    assert.ok(
      gradle.includes(`System.getenv("${variable}")`),
      `gradle must read ${variable} from the environment`,
    );
  }
  // The release build type only attaches the config when a keystore exists,
  // so builds without secrets keep producing an unsigned APK instead of failing.
  assert.match(
    gradle,
    /getByName\("release"\)[\s\S]*?signingConfig = signingConfigs\.getByName\("release"\)/,
  );
});

test("no keystore material is committed except the pinned debug key", () => {
  const allowed = new Set(["scripts/android/debug.keystore"]);
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      if (entry === "node_modules" || entry === "build" || entry === "target" || entry === ".git") continue;
      const full = path.join(dir, entry);
      const stats = statSync(full);
      if (stats.isDirectory()) walk(full);
      else if (/\.(keystore|jks|p12|pfx)$/i.test(entry)) found.push(path.relative(APP_ROOT, full));
    }
  };
  walk(APP_ROOT);
  for (const relative of found) {
    assert.ok(allowed.has(relative), `unexpected committed key material: ${relative}`);
  }
});

test("build script refuses a release build without the keystore variables", () => {
  const script = read(BUILD_SCRIPT);
  assert.match(script, /ANDROID_BUILD_TYPE/);
  assert.match(script, /BUILD_TYPE="\$\{ANDROID_BUILD_TYPE:-debug\}"/);
  for (const variable of [
    "ANDROID_KEYSTORE_PATH",
    "ANDROID_KEYSTORE_PASSWORD",
    "ANDROID_KEY_ALIAS",
    "ANDROID_KEY_PASSWORD",
  ]) {
    assert.ok(script.includes(`for REQUIRED_VAR in`) && script.includes(variable), `script must require ${variable}`);
  }
  // Release builds must not pass --debug, and must name the release artifact.
  assert.match(script, /BUILD_ARGS=\(--apk --target aarch64 --ci\)/);
  assert.match(script, /DEFAULT_APK_NAME="abu-el-wafa-studio-arm64-release\.apk"/);
  assert.match(script, /abu-el-wafa-studio-arm64-debug\.apk/);
  // A release APK must be verified and its certificate printed in the log.
  assert.match(script, /apksigner"? verify --print-certs|"\$APKSIGNER" verify --print-certs/);
  assert.match(script, /-name "\*-\$\{BUILD_TYPE\}\.apk"/);
});

test("workflow decodes the keystore from secrets into the runner temp directory", () => {
  const workflow = read(WORKFLOW);
  assert.match(workflow, /android_release:/);
  assert.match(workflow, /default: true/);
  assert.match(workflow, /secrets\.ANDROID_KEYSTORE_BASE64/);
  assert.match(workflow, /RUNNER_TEMP\/release\.keystore/);
  assert.match(workflow, /ANDROID_BUILD_TYPE: \$\{\{ inputs\.android_release && 'release' \|\| 'debug' \}\}/);
  assert.match(workflow, /secrets\.ANDROID_KEYSTORE_PASSWORD/);
  assert.match(workflow, /secrets\.ANDROID_KEY_PASSWORD/);
  assert.match(workflow, /secrets\.ANDROID_KEY_ALIAS/);
  // The debug keystore install must be skipped for release builds.
  assert.match(workflow, /Install pinned debug keystore\n\s+if: \$\{\{ !inputs\.android_release \}\}/);
});
