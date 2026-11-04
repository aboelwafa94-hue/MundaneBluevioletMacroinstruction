---
name: PDF.js WebView compatibility
description: PDF.js fingerprint generation can rely on newer typed-array APIs missing from installed Windows WebView2 runtimes.
---

PDF.js 6.4 formats the document's MD5 fingerprint bytes with `Uint8Array.prototype.toHex()` while opening a document and calls `Map.prototype.getOrInsertComputed()` in parsing/rendering paths. Older Windows WebView2 runtimes can lack either API. Persisted pen colors do not enter the PDF import path; `inspectPdf` reads the PDF before any color preferences are used.

The user reported that the same installed app and exact same PDF succeed on a second Windows PC, while the first PC fails with multiple PDFs. Treat this as a per-machine runtime or local-state issue rather than a filename/document-specific failure; collect local runtime diagnostics before suggesting any reset.

**Why:** the Windows installer uses the machine's WebView2 runtime, which can lag current Chromium and fail during fingerprinting or page rendering. Module evaluation order also matters: compatibility helpers must run before PDF.js's main module and before the PDF worker module in its separate realm.

**How to apply:** when changing PDF.js versions or worker bundling, install and behavior-test both APIs before PDF.js runs in both contexts; verify built main and worker bundles keep the compatibility prelude ahead of PDF.js use. Report runtime versions/API checks locally, and do not clear local settings as a PDF troubleshooting step.
