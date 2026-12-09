Source: https://github.com/shittim-plana/tauri-geckoview-template
Title: GitHub - shittim-plana/tauri-geckoview-template: Embed GeckoView (Firefox engine) in Tauri 2.0 Android apps. Maybe First known integration. · GitHub
Fetched: 2026-12-08T10:04:20.744Z

[Skip to content](https://github.com/shittim-plana/tauri-geckoview-template#start-of-content)

You signed in with another tab or window. [Reload](https://github.com/shittim-plana/tauri-geckoview-template) to refresh your session.You signed out in another tab or window. [Reload](https://github.com/shittim-plana/tauri-geckoview-template) to refresh your session.You switched accounts on another tab or window. [Reload](https://github.com/shittim-plana/tauri-geckoview-template) to refresh your session.Dismiss alert

{{ message }}

main

[**1** Branch](https://github.com/shittim-plana/tauri-geckoview-template/branches) [**0** Tags](https://github.com/shittim-plana/tauri-geckoview-template/tags)

[Go to Branches page](https://github.com/shittim-plana/tauri-geckoview-template/branches)[Go to Tags page](https://github.com/shittim-plana/tauri-geckoview-template/tags)

Go to file

Code

Open more actions menu

## Latest commit

[![shittim-plana](https://avatars.githubusercontent.com/u/207408831?v=4&size=40)](https://github.com/shittim-plana)[shittim-plana](https://github.com/shittim-plana/tauri-geckoview-template/commits?author=shittim-plana)

[fix: update layream link to archived repo name](https://github.com/shittim-plana/tauri-geckoview-template/commit/77c68e204c7e5627a8fb957ca02100f89596cda2)

6 months agoJun 20, 2026

[77c68e2](https://github.com/shittim-plana/tauri-geckoview-template/commit/77c68e204c7e5627a8fb957ca02100f89596cda2) · 6 months agoJun 20, 2026

## History

[4 Commits](https://github.com/shittim-plana/tauri-geckoview-template/commits/main/)

Open commit details

[View commit history for this file.](https://github.com/shittim-plana/tauri-geckoview-template/commits/main/) 4 Commits

## Folders and files

| Name | Name | Last commit message | Last commit date |
| --- | --- | --- | --- |
| [assets/ipc-extension](https://github.com/shittim-plana/tauri-geckoview-template/tree/main/assets/ipc-extension "This path skips through empty directories") | [assets/ipc-extension](https://github.com/shittim-plana/tauri-geckoview-template/tree/main/assets/ipc-extension "This path skips through empty directories") | [Initial release: Tauri 2.0 + GeckoView 128 ESR integration template](https://github.com/shittim-plana/tauri-geckoview-template/commit/d67e068e198726fc42692a7a3c643f5453b63740 "Initial release: Tauri 2.0 + GeckoView 128 ESR integration template") | 7 months agoMay 20, 2026 |
| [src](https://github.com/shittim-plana/tauri-geckoview-template/tree/main/src "src") | [src](https://github.com/shittim-plana/tauri-geckoview-template/tree/main/src "src") | [feat: add NavigationDelegate example (URL intercept, custom scheme ha…](https://github.com/shittim-plana/tauri-geckoview-template/commit/6718e1822e96461db326eeed78d3379b4d842f12 "feat: add NavigationDelegate example (URL intercept, custom scheme handling)") | 7 months agoMay 21, 2026 |
| [LICENSE](https://github.com/shittim-plana/tauri-geckoview-template/blob/main/LICENSE "LICENSE") | [LICENSE](https://github.com/shittim-plana/tauri-geckoview-template/blob/main/LICENSE "LICENSE") | [Initial release: Tauri 2.0 + GeckoView 128 ESR integration template](https://github.com/shittim-plana/tauri-geckoview-template/commit/d67e068e198726fc42692a7a3c643f5453b63740 "Initial release: Tauri 2.0 + GeckoView 128 ESR integration template") | 7 months agoMay 20, 2026 |
| [README.md](https://github.com/shittim-plana/tauri-geckoview-template/blob/main/README.md "README.md") | [README.md](https://github.com/shittim-plana/tauri-geckoview-template/blob/main/README.md "README.md") | [fix: update layream link to archived repo name](https://github.com/shittim-plana/tauri-geckoview-template/commit/77c68e204c7e5627a8fb957ca02100f89596cda2 "fix: update layream link to archived repo name") | 6 months agoJun 20, 2026 |
| [build-apk.sh](https://github.com/shittim-plana/tauri-geckoview-template/blob/main/build-apk.sh "build-apk.sh") | [build-apk.sh](https://github.com/shittim-plana/tauri-geckoview-template/blob/main/build-apk.sh "build-apk.sh") | [add: build-apk.sh — full build + sign script for GeckoView apps](https://github.com/shittim-plana/tauri-geckoview-template/commit/0c6adf2f6c7364c1405510bf91c42475fc04af1a "add: build-apk.sh — full build + sign script for GeckoView apps") | 7 months agoMay 21, 2026 |
| View all files |

## Repository files navigation

# tauri-geckoview-template

[Permalink: tauri-geckoview-template](https://github.com/shittim-plana/tauri-geckoview-template#tauri-geckoview-template)

**Embed GeckoView (Firefox engine) in a Tauri 2.0 Android app.**

Replace Android's system WebView with Mozilla's GeckoView — a full Firefox rendering engine bundled inside your APK. No dependency on the device's WebView version, no Google OAuth blocks, consistent behavior everywhere.

> First known public integration of GeckoView with Tauri 2.0 on Android.

## Why?

[Permalink: Why?](https://github.com/shittim-plana/tauri-geckoview-template#why)

| Problem | Solution |
| --- | --- |
| Google blocks OAuth in system WebView | GeckoView is a real browser — OAuth works |
| System WebView varies by device/version | GeckoView 128 ESR — same engine everywhere |
| WebView rendering quirks | Firefox rendering — battle-tested |
| Dependency on Google Chrome updates | Self-contained, ships with your app |

## Architecture

[Permalink: Architecture](https://github.com/shittim-plana/tauri-geckoview-template#architecture)

```
┌──────────────────────────────────┐
│  Tauri 2.0 Android App           │
│                                  │
│  ┌──────────┐   ┌──────────────┐ │
│  │ Rust .so │   │  GeckoView   │ │
│  │ backend  │   │  (Firefox)   │ │
│  │          │   │              │ │
│  │ your     │   │  your web    │ │
│  │ commands │   │  frontend    │ │
│  └────┬─────┘   └──────┬───────┘ │
│       │                │         │
│  ┌────┴─────┐   ┌──────┴───────┐ │
│  │ Rust.kt  │   │ AssetServer  │ │
│  │ JNI      │←→ │ localhost    │ │
│  └──────────┘   └──────────────┘ │
│       ↕                ↕         │
│  ┌──────────────────────────────┐│
│  │  IPC WebExtension bridge    ││
│  │  (content.js ↔ native msg)  ││
│  └──────────────────────────────┘│
└──────────────────────────────────┘
```

## Quick Start

[Permalink: Quick Start](https://github.com/shittim-plana/tauri-geckoview-template#quick-start)

### 1\. Add GeckoView to your existing Tauri 2.0 Android project

[Permalink: 1. Add GeckoView to your existing Tauri 2.0 Android project](https://github.com/shittim-plana/tauri-geckoview-template#1-add-geckoview-to-your-existing-tauri-20-android-project)

**`app/build.gradle.kts`** — Add Mozilla Maven repo + dependency:

```
repositories {
    maven { url = uri("https://maven.mozilla.org/maven2") }
}

dependencies {
    // GeckoView 128 ESR (Firefox Long-Term Support)
    implementation("org.mozilla.geckoview:geckoview-arm64-v8a:128.0.20240725162350")
}

android {
    defaultConfig {
        ndk {
            // GeckoView artifact is architecture-specific
            abiFilters += listOf("arm64-v8a")
        }
    }
}
```

### 2\. Copy the integration files

[Permalink: 2. Copy the integration files](https://github.com/shittim-plana/tauri-geckoview-template#2-copy-the-integration-files)

Copy from this template into your Tauri Android project:

```
your-app/src-tauri/gen/android/app/src/main/
├── java/com/yourpackage/
│   ├── MainActivity.kt          ← modify your existing one
│   └── AssetServer.kt           ← copy from template/
└── assets/
    └── ipc-extension/
        ├── manifest.json         ← copy from template/
        └── content.js            ← copy from template/
```

**Important:** Place `AssetServer.kt` in your package directory, NOT in `generated/`. Tauri overwrites `generated/` on every build.

### 3\. Modify MainActivity.kt

[Permalink: 3. Modify MainActivity.kt](https://github.com/shittim-plana/tauri-geckoview-template#3-modify-mainactivitykt)

See [`src/MainActivity.kt`](https://github.com/shittim-plana/tauri-geckoview-template/blob/main/src/MainActivity.kt) for the full implementation. Key changes:

```
class MainActivity : TauriActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)  // Tauri Rust backend initializes
        initGeckoView()                     // Overlay GeckoView on top
    }

    private fun initGeckoView() {
        // 1. Start localhost asset server
        val server = AssetServer(applicationContext)
        val port = server.start()

        // 2. Create GeckoRuntime (singleton per process)
        val runtime = getOrCreateRuntime(this)

        // 3. Create session + view
        val session = GeckoSession(...)
        session.open(runtime)
        val view = GeckoView(this)
        view.setSession(session)

        // 4. Set as content view (replaces Tauri's WebView)
        val container = FrameLayout(this)
        container.fitsSystemWindows = true
        container.addView(view, ...)
        setContentView(container)

        // 5. Install IPC bridge + load app
        installIpcExtension(runtime, port)
        session.loadUri("http://localhost:$port/")
    }
}
```

### 4\. Add ProGuard rules

[Permalink: 4. Add ProGuard rules](https://github.com/shittim-plana/tauri-geckoview-template#4-add-proguard-rules)

**`app/proguard-rules.pro`:**

```
-keep class org.mozilla.geckoview.** { *; }
-keep class org.mozilla.gecko.** { *; }
-dontwarn java.beans.**
```

### 5\. Build

[Permalink: 5. Build](https://github.com/shittim-plana/tauri-geckoview-template#5-build)

```
# Build frontend
npm run build

# Copy to Android assets
cp -r dist/* src-tauri/gen/android/app/src/main/assets/

# Build APK
CARGO_BUILD_JOBS=2 npm run tauri android build -- --apk --target aarch64
```

## Template Files

[Permalink: Template Files](https://github.com/shittim-plana/tauri-geckoview-template#template-files)

| File | Description |
| --- | --- |
| [`src/AssetServer.kt`](https://github.com/shittim-plana/tauri-geckoview-template/blob/main/src/AssetServer.kt) | Localhost HTTP server for serving frontend |
| [`src/MainActivity.kt`](https://github.com/shittim-plana/tauri-geckoview-template/blob/main/src/MainActivity.kt) | GeckoView setup with IPC bridge |
| [`assets/ipc-extension/content.js`](https://github.com/shittim-plana/tauri-geckoview-template/blob/main/assets/ipc-extension/content.js) | WebExtension IPC bridge (page ↔ native) |
| [`assets/ipc-extension/manifest.json`](https://github.com/shittim-plana/tauri-geckoview-template/blob/main/assets/ipc-extension/manifest.json) | WebExtension manifest |

## GeckoView Versions

[Permalink: GeckoView Versions](https://github.com/shittim-plana/tauri-geckoview-template#geckoview-versions)

| Channel | Artifact | Use case |
| --- | --- | --- |
| **Release (recommended)** | `geckoview-arm64-v8a:128.0.x` | Stable, ESR |
| Beta | `geckoview-beta-arm64-v8a:151.0.x` | Testing new features |
| Nightly | `geckoview-nightly-arm64-v8a:152.0.x` | Bleeding edge |

Browse versions: [Maven Repository](https://maven.mozilla.org/maven2/org/mozilla/geckoview/)

## How IPC Works

[Permalink: How IPC Works](https://github.com/shittim-plana/tauri-geckoview-template#how-ipc-works)

Tauri's default IPC uses `@JavascriptInterface` (Android WebView only). GeckoView doesn't support this. Instead:

1. **Content script** (`content.js`) exposes `window.ipc.postMessage()` to page JavaScript using Gecko's `cloneInto`/`exportFunction`
2. Content script sends messages via `browser.runtime.sendNativeMessage("ipc", ...)`
3. **Native MessageDelegate** (registered in `MainActivity.kt`) receives messages and calls `Rust.ipc()`

This preserves Tauri's IPC contract — your Rust commands work unchanged.

## Limitations

[Permalink: Limitations](https://github.com/shittim-plana/tauri-geckoview-template#limitations)

- **APK size**: +~170MB (Firefox engine). GeckoView 128 ESR is ~170MB for arm64.
- **Single architecture**: Each `geckoview-{arch}` artifact covers one ABI. Add multiple for multi-arch support.
- **Cookies**: `getCookies()` returns empty (GeckoView's cookie API is async, Tauri's JNI expects sync).
- **`generated/` files**: Tauri overwrites these on build. Keep custom code outside `generated/`.

## Future: Servo/Verso

[Permalink: Future: Servo/Verso](https://github.com/shittim-plana/tauri-geckoview-template#future-servoverso)

GeckoView is the pragmatic solution today. The long-term goal is [Servo](https://servo.org/) / [Verso](https://github.com/nickel-org/nickel.rs) — a Rust-native browser engine that would make the entire stack Rust, with smaller binary size and no dependency on any external browser engine.

See [tauri-runtime-verso](https://github.com/nickel-org/nickel.rs) for desktop progress.

## License

[Permalink: License](https://github.com/shittim-plana/tauri-geckoview-template#license)

- GeckoView: [Mozilla Public License 2.0](https://www.mozilla.org/en-US/MPL/2.0/)
- Tauri: [MIT](https://github.com/nickel-org/nickel.rs) / [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0)
- This template: MIT / Apache 2.0 (dual-licensed)

## Credits

[Permalink: Credits](https://github.com/shittim-plana/tauri-geckoview-template#credits)

- [Mozilla GeckoView](https://mozilla.github.io/geckoview/)
- [Tauri](https://tauri.app/)
- First implemented in [Layream](https://github.com/shittim-plana/layream-tauri-geckoview) — prompt editor & AI testing studio

## About

Embed GeckoView (Firefox engine) in Tauri 2.0 Android apps. Maybe First known integration.

### Resources

[Readme](https://github.com/shittim-plana/tauri-geckoview-template#readme-ov-file)

[License](https://github.com/shittim-plana/tauri-geckoview-template#License-1-ov-file)

[Activity](https://github.com/shittim-plana/tauri-geckoview-template/activity)

### Stars

**2** stars

### Watchers

**0** watching

### Forks

[**0** forks](https://github.com/shittim-plana/tauri-geckoview-template/forks)

[Report repository](https://github.com/contact/report-content?content_url=https%3A%2F%2Fgithub.com%2Fshittim-plana%2Ftauri-geckoview-template&report=shittim-plana+%28user%29)

## [Releases](https://github.com/shittim-plana/tauri-geckoview-template/releases)

No releases published

## [Contributors](https://github.com/shittim-plana/tauri-geckoview-template/graphs/contributors) 2 (2)

- [![@shittim-plana](https://avatars.githubusercontent.com/u/207408831?s=64&v=4)](https://github.com/shittim-plana) [**shittim-plana**](https://github.com/shittim-plana)
- [![@web-flow](https://avatars.githubusercontent.com/u/19864447?s=64&v=4)](https://github.com/web-flow) [**web-flow** GitHub Web Flow](https://github.com/web-flow)

## Languages

- [Kotlin79.1%](https://github.com/shittim-plana/tauri-geckoview-template/search?l=kotlin)
- [Shell16.8%](https://github.com/shittim-plana/tauri-geckoview-template/search?l=shell)
- [JavaScript4.1%](https://github.com/shittim-plana/tauri-geckoview-template/search?l=javascript)

You can’t perform that action at this time.