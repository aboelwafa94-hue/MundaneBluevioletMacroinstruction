# Research Notes: Android WebView PDF scrolling

**Status:** complete
**Depth:** Standard

## Plan

- **Question:** Why does PDF scrolling in the installed Android app feel less smooth than Chrome web on the same tablet, and is Chromium, PDF.js, or GitHub Actions responsible?
- **Scope:** Compare the supplied Android diagnostics and screenshots, current rendering/build code, official Android/Tauri/WebView documentation, and viable engine alternatives. No APK build, engine migration, or additional app changes beyond the accepted blank-page fix.
- **Audience:** App owner making a technical decision.
- **Deliverable:** Arabic report with evidence, uncertainty labels, root-cause ranking, and next-step recommendation.

## Focus Areas

| # | Area | Status | Sources |
|---|---|---|---|
| 1 | Android WebView vs Chrome runtime | done | 5 |
| 2 | PDF rendering, scroll scheduling, and memory | done | 7 |
| 3 | Tauri Android engine and alternatives | done | 5 |
| 4 | GitHub APK build provenance | done | 6 |
| 5 | Measurements, root-cause confidence, and test plan | done | 6 |

## Coverage Checklist

- [x] Which runtime and version does the APK actually use, and how does that compare to Chrome?
- [x] Which render and scheduling differences are confirmed in the code?
- [x] What do the provided performance snapshots establish, and what do they not establish?
- [x] Can the GitHub build workflow itself explain a slower scroll, or only select stale/wrong code?
- [x] Is PDF.js or the native WebView the likely bottleneck?
- [x] Would GeckoView or another engine plausibly help, and what would migration cost?
- [x] What controlled on-device measurements would isolate the cause?

## Findings Log

_[@key] markers reference sources in research/sources.json; they become numbered citations in the final report._

### Android WebView vs Chrome

- Local diagnostic reports Android Tauri on Android 12, Chromium 114.0.5735.196, PDF.js 6.4.299; the supplied Chrome capture reports Chromium 155.0.0.0. These are user-supplied observations, not a controlled benchmark.
- Tauri confirms it uses Android's selected system WebView, based on Chromium; the package/version varies by device/provider. Android exposes `WebView.getCurrentWebViewPackage()` to identify it. [@tauri-webview-versions] [@android-webview-overview] [@android-webview-package-api]
- Chromium documentation explains provider packages and that Chrome and WebView can share Chromium code while using different packaging/architecture. [@chromium-webview-providers] [@chromium-webview-architecture]

### PDF rendering, scheduling, and memory

- Local code uses a single Android PDF render slot, fast-motion low-resolution preview jobs, full-raster holds, and bounded shared caches. The browser uses two render slots and different hold behavior.
- An unavailable Android page preview previously left a pale canvas surface; the accepted fix changes this fallback to dark and dims active motion without changing browser colors.
- Android docs say GPU acceleration affects RAM use and frame composition; WebView has renderer/process memory considerations. These are possible contributors, not proof of this tablet's bottleneck. [@android-hardware-acceleration] [@android-webview-memory] [@android-jank-detection]
- PDF.js 6.5.438 (2026-11-01) lists worker-based canvas drawing, image-memory and renderer-worker changes, including a fix for an empty canvas while worker rendering pauses; the project lockfile remains at 6.4.299. This is a test candidate, not a proven fix. [@pdfjs-65438-release] [@pdfjs-api-source] [@pdfjs-rendering-queue]

### Tauri engine and alternatives

- Tauri 2.13 was announced on 2026-12-07; its listed Android feature is activity lifecycle handling, not a replacement WebView or a documented PDF-scroll fix. Current project lock resolves Tauri 2.12.5, tauri-runtime-wry 2.12.3, and Wry 0.57.1. [@tauri-213-release] [@tauri-wry-android-source]
- GeckoView has official Android embedding instructions, but the Tauri proof-of-concept is community-maintained and requires custom integration. No performance result for this app was found. [@geckoview-quick-start] [@tauri-geckoview-proof]

### GitHub build provenance

- The Android workflow is manually dispatched; GitHub allows selecting a ref, and the checked-in workflow checks out that ref, pins its toolchain, and uploads the APK artifact. This can package old/different code or build mode, but CI compute speed is not the installed app's runtime. [@github-manual-workflow] [@github-workflow-artifacts] [@github-artifact-attestations]
- Current project configuration contains two APK-producing workflows with different default build/signing modes; identify the exact run/ref/SHA and APK checksum before attributing the installed binary. Android WebView remains supplied by the device. [@android-webview-management]

### Measurements and diagnosis

- Same-device screenshots show a large runtime version gap and lower reported frame cadence in the APK, but dates, test conditions, and workload alignment are not sufficient for causal attribution.
- The Android diagnostics attachment records 31 completed page events (29 raster renders); page raster duration median 55 ms, P90 71 ms, maximum 112 ms. Initial elapsed render reached 247 ms including 158 ms queue wait. These are per-page task timings, not frame-blocking proof.
- The screenshot frame counters use app-level requestAnimationFrame estimates. Android recommends frame traces/Perfetto to identify where missed frames occur; Macrobenchmark can collect repeatable frame timing for controlled interactions. [@android-jank-detection] [@android-macrobenchmark]
- Chrome's channel and release information do not establish the selected WebView package or its version on the tablet. [@chrome-release-channels] [@chrome-two-week-release]

## Conflicts & Open Questions

- The screenshot shows Chrome on the same tablet, but the attached Chrome diagnostics identify `web-preview` / Linux while the installed app report identifies Android Tauri. The browser measurements therefore cannot be treated as a clean same-runtime comparison.
- The screenshots do not establish identical PDF, zoom, scroll path, refresh-rate mode, cache state, thermal/power conditions, or WebView provider.
- The Android report has 31 completed page events but no paired browser page-render run or native frame trace; it cannot prove whether the bottleneck is WebView, scheduling, rasterization, GPU composition, or system load.
- PDF.js 6.5.438 includes potentially relevant worker and empty-canvas changes, but the app's custom renderer and Android 12 WebView 114 have not been tested against that release.

## Gaps

- Filled: official Android, Tauri, Mozilla, PDF.js, and GitHub sources saved in `research/sources/`; deduplicated registry in `research/sources.json`.
- Limitation: cannot identify the tablet's active provider package or reproduce its APK/scroll trace from this workspace. Confirm in Android WebView implementation settings or collect `getCurrentWebViewPackage()` from the app.
- Limitation: cannot tell whether the reported Chromium 114 is merely an old provider or an OEM-managed variant without the active package/build metadata.
- Complete: the Arabic report is available at `research/android-webview-scroll-report.md`; all 22 cited sources have saved evidence and are listed in `research/sources.json`.
