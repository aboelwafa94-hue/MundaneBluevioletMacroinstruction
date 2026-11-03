---
name: PDF.js WebView compatibility
description: PDF.js fingerprint generation can rely on newer typed-array APIs missing from installed Windows WebView2 runtimes.
---

PDF.js 6.4 formats the document's MD5 fingerprint bytes with `Uint8Array.prototype.toHex()` while opening a document. Persisted pen colors do not enter this import path; `inspectPdf` reads the PDF and asks PDF.js to parse it before any color preferences are used.

The user reported that the same installed app and exact same PDF succeed on a second Windows PC, while the first PC fails with multiple PDFs. Treat this as a per-machine runtime or local-state issue rather than a filename/document-specific failure; collect local runtime diagnostics before suggesting any reset.

**Why:** the Windows installer uses the machine's WebView2 runtime, which can lag current Chromium and fail before the PDF's first page is rendered. Module evaluation order also matters: the compatibility helper must run before PDF.js's main module and before the PDF worker module in its separate realm.

**How to apply:** when changing PDF.js versions or worker bundling, install and behavior-test the byte-array method before PDF.js runs in both contexts; verify the built worker keeps that prelude ahead of fingerprinting. Do not clear local settings as a PDF-import troubleshooting step.
