---
name: PDF.js WebView compatibility
description: PDF.js fingerprint generation can rely on newer typed-array APIs missing from installed Windows WebView2 runtimes.
---

PDF.js 6.4 calls `Uint8Array.prototype.toHex()` on fingerprint bytes while opening a document. Older Chromium/WebView2 builds may not provide it, so a compatibility implementation must be available in both the main window and PDF worker.

The user reported that the same installed app and exact same PDF succeed on a second Windows PC, while the first PC fails with multiple PDFs. Treat this as a per-machine runtime or local-state issue rather than a filename/document-specific failure; collect local runtime diagnostics before suggesting any reset.

**Why:** the Windows installer uses the machine's WebView2 runtime, which can lag current Chromium and fail before the PDF's first page is rendered.

**How to apply:** when changing PDF.js versions or worker bundling, keep the byte-array polyfill imported before PDF.js runs in both contexts and test opening a PDF with native `toHex` deliberately removed.
