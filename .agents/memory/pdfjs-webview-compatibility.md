---
name: PDF.js WebView compatibility
description: Keep PDF.js legacy entry points and compatibility APIs aligned for older Android or Windows WebViews.
---

PDF.js uses modern `Promise`, typed-array, `Map`, and iterator APIs in its main bundle and worker. Older Windows WebView2 and Android WebView runtimes may lack these APIs. The app's compatibility prelude must load before both entry points; persisted pen colors do not enter the PDF import path.

The app currently uses `pdfjs-dist` 6.5.438. Its legacy main entry and worker still require the app's compatibility setup for the target WebViews. The 6.5.438 legacy import test passes with `Iterator`, `Promise.withResolvers`, `Uint8Array.toHex`, and `Map.getOrInsertComputed` removed, and the production bundle verification confirms the compatibility APIs are installed before both entry points. Keep using `legacy/build/pdf.mjs` with its matching `legacy/build/pdf.worker.min.mjs`; changing Vite's syntax target alone does not polyfill built-ins.

The user reported that the same installed app and exact same PDF succeed on a second Windows PC, while the first PC fails with multiple PDFs. Treat this as a per-machine runtime or local-state issue rather than a filename/document-specific failure; collect local runtime diagnostics before suggesting any reset.

**Why:** desktop WebView2 and Huawei WebView runtimes can lag current Chromium and fail during module evaluation, fingerprinting, PDF loading, or page rendering. PDF.js runtime features and compatibility helpers must be available before the main module and worker module execute in their separate realms.

**How to apply:** keep the PDF.js main and worker entries on the same version and compatibility track. When changing versions or worker bundling, test `Iterator`, `Promise.withResolvers`, `Uint8Array.toHex`, and `Map.getOrInsertComputed` with missing-runtime simulations in both contexts; verify the built bundles place compatibility code before PDF.js use. The 6.5 canvas-renderer worker is an additional API path and is not activated by a package upgrade alone. Report runtime versions/API checks locally, and do not clear local settings as a PDF troubleshooting step.
