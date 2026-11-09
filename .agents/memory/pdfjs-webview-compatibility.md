---
name: PDF.js WebView compatibility
description: PDF.js fingerprint generation can rely on newer typed-array APIs missing from installed Windows WebView2 runtimes.
---

PDF.js 6.4 formats the document's MD5 fingerprint bytes with `Uint8Array.prototype.toHex()` while opening a document and calls `Map.prototype.getOrInsertComputed()` in parsing/rendering paths. Older Windows WebView2 runtimes can lack either API. Persisted pen colors do not enter the PDF import path; `inspectPdf` reads the PDF before any color preferences are used.

The modern `pdfjs-dist` 6.4.299 entry also reads `Iterator.prototype.join` without checking whether the global `Iterator` exists. Huawei WebView 114 lacks that global, so module evaluation fails in both the main PDF.js bundle and the worker. Use the official `legacy/build/pdf.mjs` and matching `legacy/build/pdf.worker.min.mjs` entries from the same locked package version; their Iterator polyfill runs before the join shim. Changing Vite's syntax target alone does not polyfill built-ins.

The user reported that the same installed app and exact same PDF succeed on a second Windows PC, while the first PC fails with multiple PDFs. Treat this as a per-machine runtime or local-state issue rather than a filename/document-specific failure; collect local runtime diagnostics before suggesting any reset.

**Why:** desktop WebView2 and Huawei WebView runtimes can lag current Chromium and fail during module evaluation, fingerprinting, or page rendering. PDF.js runtime features and compatibility helpers must be available before the main module and worker module execute in their separate realms.

**How to apply:** keep the PDF.js main and worker entries on the same version and compatibility track. When changing versions or worker bundling, test `Iterator`, `Uint8Array.toHex`, and `Map.getOrInsertComputed` with missing-runtime simulations in both contexts; verify the built bundles place compatibility code before PDF.js use. Report runtime versions/API checks locally, and do not clear local settings as a PDF troubleshooting step.
