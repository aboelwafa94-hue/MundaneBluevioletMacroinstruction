---
name: Smart shape recognition
description: Product behavior and safety constraints for converting stylus strokes into geometric annotations.
---

Enable smart shape recognition by default, but keep a clear setting to turn it off or on. Convert only high-confidence lines and shapes after the pointer remains still while touching the page (500 ms by default, adjustable from 0–2000 ms); lifting early or moving again cancels conversion. Mouse and stylus strokes use the same recognition behavior; pressure is optional and may affect width only when the device reports real variation. Preview the shape during sustained contact, commit it on release, and preserve a visible way to restore the original freehand stroke. Recognized right-angle gestures must become two straight segments at exactly 90°, preserving the corner, arm lengths, and drawing direction while correcting only the angle. Accept rounded corners only when there is clear two-arm intent. Show a square right-angle marker and optional 90° label during adjustment, not a persistent curved arc.

**Why:** The user explicitly chose automatic recognition on first use while retaining direct control to disable it; they require an exact right angle that preserves the drawn intersection and lengths, and corrected earlier results that left an approximate curve. False conversions still disrupt handwriting, and devices differ in pressure support.

**How to apply:** When adjusting recognition timing or shape classes, prefer false negatives over converting ambiguous strokes. For right angles, tolerate rounded corners only with a strong two-arm fit, preserve the detected vertex and both arm lengths, correct both directions minimally to exact perpendicularity, and render the committed geometry as straight segments rather than the app's smoothed freehand path. Keep pause/commit/restore behavior consistent in PDF and whiteboard, and do not require pressure or weaken platform-specific palm and touch safeguards.
