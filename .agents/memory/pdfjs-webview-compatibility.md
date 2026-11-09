---
name: PDF.js WebView compatibility
description: PDF.js 6.4 relies on newer Promise, typed-array, Map, and iterator APIs that may be missing in older Android or Windows WebViews.
---

PDF.js 6.4 formats the document's MD5 fingerprint bytes with `Uint8Array.prototype.toHex()` while opening a document, calls `Map.prototype.getOrInsertComputed()` in parsing/rendering paths, and uses `Promise.withResolvers()` throughout its main bundle and worker. Older Windows WebView2 and Android WebView runtimes may lack these APIs. Persisted pen colors do not enter the PDF import path; `inspectPdf` reads the PDF before any color preferences are used.

The modern `pdfjs-dist` 6.4.299 entry also reads `Iterator.prototype.join` without checking whether the global `Iterator` exists. Huawei WebView 114 lacks that global, so module evaluation fails in both the main PDF.js bundle and the worker. Use the official `legacy/build/pdf.mjs` and matching `legacy/build/pdf.worker.min.mjs` entries from the same locked package version; their Iterator polyfill runs before the join shim. Changing Vite's syntax target alone does not polyfill built-ins.

The user reported that the same installed app and exact same PDF succeed on a second Windows PC, while the first PC fails with multiple PDFs. Treat this as a per-machine runtime or local-state issue rather than a filename/document-specific failure; collect local runtime diagnostics before suggesting any reset.

**Why:** desktop WebView2 and Huawei WebView runtimes can lag current Chromium and fail during module evaluation, fingerprinting, PDF loading, or page rendering. PDF.js runtime features and compatibility helpers must be available before the main module and worker module execute in their separate realms.

**How to apply:** keep the PDF.js main and worker entries on the same version and compatibility track. When changing versions or worker bundling, test `Iterator`, `Promise.withResolvers`, `Uint8Array.toHex`, and `Map.getOrInsertComputed` with missing-runtime simulations in both contexts; verify the built bundles place compatibility code before PDF.js use. Report runtime versions/API checks locally, and do not clear local settings as a PDF troubleshooting step.
