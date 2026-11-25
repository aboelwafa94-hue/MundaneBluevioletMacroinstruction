---
name: Brush Studio reference limits
description: Constraints for expanding the app's reference-based brush catalog and renderer.
---

Treat GoPaint screenshots as visual references only. Simulate observable stroke qualities procedurally; do not use screenshot images as textures or claim undocumented nib mechanics. Use pressure or tilt only when the input event reports real data. Keep catalog additions opt-in, local, and separate from existing saved strokes.

**Why:** The screenshots show names and appearance, not the hardware behavior or implementation behind each brush. The app must remain compatible with M-Pencil, Welcome Pen, and pressure-free TACT.

**How to apply:** When adding Brush Studio presets, review the catalog for existing equivalents, preview through the same renderer used by annotations, keep user selections out of document ink data, and preserve legacy strokes that lack a preset id.
