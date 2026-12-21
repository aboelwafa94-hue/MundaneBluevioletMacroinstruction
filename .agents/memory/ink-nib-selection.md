---
name: Per-tool drawing settings
description: Preserve selected ink, pencil, and custom brush options independently while switching tools.
---

Switching tools must not silently replace the user's selected ink or pencil tip, custom Brush Studio preset, width, color, opacity, or tool-specific style. Restore the correct tool's own choices when returning to it; selecting a different built-in tip explicitly replaces that tool's remembered preset. Marker and highlighter settings remain distinct, as do eraser settings and each shape tool's style. Keep all remembered drawing choices within the same document and input-source tool profile.

**Why:** A shared current-tool value or size level can make one tool overwrite another tool's choices, even when the style data itself is stored separately.

**How to apply:** Store ink and pencil tip/preset choices independently, derive quick-size selection from the active tool's saved width, and verify the shared floating toolbar, overlay, radial, and document/input-profile persistence paths.
