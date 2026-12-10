---
name: Brush Studio reference limits
description: Constraints for expanding the app's reference-based brush catalog and renderer.
---

Treat GoPaint screenshots as visual references only. Simulate observable stroke qualities procedurally; do not use screenshot images as textures or claim undocumented nib mechanics. Use pressure or tilt only when the input event reports real data. Seed every installable Brush Studio preset into the personal tool list once, skip presets already represented by built-in tools, and respect later user removals and hidden states. Keep tool choices local and separate from existing saved strokes.

**Why:** The screenshots show names and appearance, not the hardware behavior or implementation behind each brush. The user chose to start with all non-duplicate presets available in the toolbar instead of an empty personal list. The app must remain compatible with M-Pencil, Welcome Pen, and pressure-free TACT.

**How to apply:** Seed the current installable catalog with a one-time local migration; do not repopulate it after the user deliberately clears tools. Review each new preset for built-in equivalents, preview through the annotation renderer, keep choices out of document ink data, and preserve legacy strokes that lack a preset id.
