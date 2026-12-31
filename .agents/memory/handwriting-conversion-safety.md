---
name: Handwriting conversion safety
description: Product constraints for local handwriting-to-text conversion and enabling automation.
---

Keep handwriting recognition fully offline and make conversion a deliberate, reviewed action. Never enable automatic conversion until representative Arabic, English, and mixed-script handwriting samples demonstrate reliable results on supported devices. Treat OCR confidence as a diagnostic signal, not an accuracy guarantee, and keep original ink recoverable through restore and undo.

**Why:** Tesseract is designed for printed text, and real handwriting can produce blank or misleading output even when the language model loads correctly.

**How to apply:** When changing the handwriting recognizer, review flow, or enabling automatic conversion, require language-specific sample evaluation, preserve source strokes, and state unsupported cases plainly.

For Android-native conversion, ML Kit Digital Ink Recognition runs offline after
its language model is installed, but the official setup dynamically downloads
about 20 MB per language. The current Tesseract.js implementation is WebView
code; native Tesseract would need a local native library and local Arabic and
English trained-data files. Neither engine should be presented as validated
handwriting recognition without representative device samples.

**Why:** Native implementation alone does not guarantee first-launch offline
availability or reliable Arabic handwriting results.

**How to apply:** Choose a native engine only after confirming how its models
are available offline on a clean install, and keep the user review step and
recoverable source ink.
