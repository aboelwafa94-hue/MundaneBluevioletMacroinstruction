# Research Notes: Android WebView PDF scrolling

**Status:** researching
**Depth:** Standard

## Plan

- **Question:** Why does PDF scrolling in the installed Android app feel less smooth than Chrome web on the same tablet, and is Chromium, PDF.js, or GitHub Actions responsible?
- **Scope:** Compare the supplied Android diagnostics and screenshots, current rendering/build code, official Android/Tauri/WebView documentation, and viable engine alternatives. No APK build, engine migration, or additional app changes beyond the accepted blank-page fix.
- **Audience:** App owner making a technical decision.
- **Deliverable:** Arabic report with evidence, uncertainty labels, root-cause ranking, and next-step recommendation.

## Focus Areas

| # | Area | Status | Sources |
|---|---|---|---|
| 1 | Android WebView vs Chrome runtime | pending | -- |
| 2 | PDF rendering, scroll scheduling, and memory | pending | -- |
| 3 | Tauri Android engine and alternatives | pending | -- |
| 4 | GitHub APK build provenance | pending | -- |
| 5 | Measurements, root-cause confidence, and test plan | pending | -- |

## Coverage Checklist

- [ ] Which runtime and version does the APK actually use, and how does that compare to Chrome?
- [ ] Which render and scheduling differences are confirmed in the code?
- [ ] What do the provided performance snapshots establish, and what do they not establish?
- [ ] Can the GitHub build workflow itself explain a slower scroll, or only select stale/wrong code?
- [ ] Is PDF.js or the native WebView the likely bottleneck?
- [ ] Would GeckoView or another engine plausibly help, and what would migration cost?
- [ ] What controlled on-device measurements would isolate the cause?

## Findings Log

_[@key] markers reference sources in research/sources.json; they become numbered citations in the final report._

### Android WebView vs Chrome

- Local diagnostic reports Android Tauri on Android 12, Chromium 114.0.5735.196, PDF.js 6.4.299; the supplied Chrome capture reports Chromium 155.0.0.0. These are user-supplied observations, not a controlled benchmark.

### PDF rendering, scheduling, and memory

- Local code uses a single Android PDF render slot, fast-motion low-resolution preview jobs, full-raster holds, and bounded shared caches. The browser uses two render slots and different hold behavior.
- An unavailable Android page preview previously left a pale canvas surface; the accepted fix changes this fallback to dark and dims active motion without changing browser colors.

### Tauri engine and alternatives

- Verify the Android WebView backend and GeckoView integration requirements with official documentation.

### GitHub build provenance

- The Android workflow checks out the selected ref and runs the build script; check whether release signing or generated artifacts alter app behavior.

### Measurements and diagnosis

- Same-device screenshots show a large runtime version gap and lower reported frame cadence in the APK, but dates, test conditions, and workload alignment are not sufficient for causal attribution.

## Conflicts & Open Questions

- The screenshots compare an installed app report with a Chrome web report but do not establish identical PDF, zoom, scroll path, temperature, battery state, refresh-rate mode, cache state, or WebView provider.
- The Android diagnostic has only a small number of page-render events and no corresponding browser scroll run; it cannot prove whether the bottleneck is WebView, scheduling, rasterization, GPU composition, or system load.

## Gaps

- Need official documentation confirming Android System WebView/Chrome versioning and provider updates, Tauri Android WebView backend, GeckoView integration, and GitHub Actions checkout behavior.
- Cannot reproduce the user's Android APK or obtain a same-device profile from this workspace; report these as limitations and propose a controlled test.
