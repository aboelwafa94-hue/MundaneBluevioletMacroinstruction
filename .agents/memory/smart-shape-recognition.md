---
name: Smart shape recognition
description: Product behavior and safety constraints for converting stylus strokes into geometric annotations.
---

Keep shape recognition off by default and convert only high-confidence lines and shapes. When enabled, start the configurable pause after the pen stops while still touching the page (500 ms by default, adjustable from 0–2000 ms); lifting early or moving again cancels conversion. Preview the shape during sustained contact, then commit it on release. Cancel pending conversion if another page interaction or tool change begins. Preserve the original freehand stroke and provide a visible restore path.

**Why:** The user wants to opt in by pausing with the pen tip down; lifting a finished circle or line alone must not convert it unexpectedly.

**How to apply:** When adjusting recognition timing or adding shape classes, prefer false negatives over converting ambiguous strokes; use the same behavior on PDF pages and the whiteboard without changing Android or Windows input safeguards.
