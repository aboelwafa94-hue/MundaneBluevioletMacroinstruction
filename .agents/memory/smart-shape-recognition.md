---
name: Smart shape recognition
description: Product behavior and safety constraints for converting stylus strokes into geometric annotations.
---

Keep shape recognition off by default and convert only high-confidence lines and shapes. When enabled, wait for the configurable pause after pen-up (500 ms by default, adjustable from 0–2000 ms); cancel a pending conversion if the user starts another page interaction or changes tools. Preserve the original freehand stroke and provide a visible restore path.

**Why:** Converting ordinary handwriting or diagrams unexpectedly would damage user trust and annotation fidelity.

**How to apply:** When adjusting recognition timing or adding shape classes, prefer false negatives over converting ambiguous strokes; avoid delayed tool changes after the user has moved on, keep conversion reversible, and use the same behavior on PDF pages and the whiteboard.
