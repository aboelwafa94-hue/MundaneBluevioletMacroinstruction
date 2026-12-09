---
name: Handwriting conversion safety
description: Product constraints for local handwriting-to-text conversion and enabling automation.
---

Keep handwriting recognition fully offline and make conversion a deliberate, reviewed action. Never enable automatic conversion until representative Arabic, English, and mixed-script handwriting samples demonstrate reliable results on supported devices. Treat OCR confidence as a diagnostic signal, not an accuracy guarantee, and keep original ink recoverable through restore and undo.

**Why:** Tesseract is designed for printed text, and real handwriting can produce blank or misleading output even when the language model loads correctly.

**How to apply:** When changing the handwriting recognizer, review flow, or enabling automatic conversion, require language-specific sample evaluation, preserve source strokes, and state unsupported cases plainly.
