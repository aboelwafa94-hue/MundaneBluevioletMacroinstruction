---
name: Brush Studio reference limits
description: Constraints for expanding the app's reference-based brush catalog and renderer.
---

Treat Huawei HiCreate screenshots as visual references only. Simulate observable stroke qualities procedurally; do not use screenshot images as textures or claim undocumented nib mechanics. Use pressure or tilt only when the input event reports real data. Every named brush visible in the reference lists must be independently installable, even when it resembles a built-in tool; seed new reference brushes once, respect later user removals and hidden states, and keep tool choices local and separate from saved strokes.

**Why:** The screenshots show names and appearance, not the hardware behavior or implementation behind each brush. The user chose all visible reference brushes; treating a named brush as a duplicate can hide it from the personal list even though it has its own rendering profile. The app must remain compatible with M-Pencil, Welcome Pen, and pressure-free TACT.

**How to apply:** Seed the current reference catalog with one-time local migrations; do not repopulate it after the user deliberately clears tools. Preview every named reference preset through the annotation renderer, keep choices out of document ink data, and preserve legacy strokes that lack a preset id.
