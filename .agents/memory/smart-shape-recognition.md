---
name: Smart shape recognition
description: Product behavior and safety constraints for converting stylus strokes into geometric annotations.
---

Keep shape recognition off by default, trigger it only after a deliberate stationary hold, and convert only high-confidence lines and shapes. Preserve the original freehand stroke so the user can restore it immediately after a conversion.

**Why:** Converting ordinary handwriting or diagrams unexpectedly would damage user trust and annotation fidelity.

**How to apply:** When adjusting shape recognition or adding new shape classes, prefer false negatives over converting ambiguous strokes; maintain a visible revert path and use the same behavior on PDF pages and the whiteboard.
