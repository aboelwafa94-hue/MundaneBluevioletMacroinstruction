---
name: Per-tool drawing settings
description: Preserve selected ink, pencil, and custom brush options independently while switching tools.
---

Switching tools must not silently replace the user's selected ink or pencil tip, custom Brush Studio preset, width, color, opacity, or tool-specific style. Restore the correct tool's own choices when returning to it; selecting a different built-in tip explicitly replaces that tool's remembered preset. Marker and highlighter settings remain distinct, as do eraser settings and each shape tool's style. Keep all remembered drawing choices within the same document and input-source tool profile.

**Why:** A shared current-tool value or size level can make one tool overwrite another tool's choices, even when the style data itself is stored separately.

**How to apply:** Store ink and pencil tip/preset choices independently, derive quick-size selection from the active tool's saved width, and verify the shared floating toolbar, overlay, radial, and document/input-profile persistence paths.

Keep the selected tip indicator consistent between the collapsed Floating Bar and Huawei Radial. In Modern 3D mode, use one shared brush-tip icon mapping and matching bundled artwork for ballpoint, fountain, brush, felt-tip, and pencil; include the active color/width sample where the center control has room.

**Why:** The user approved a single visual language and wants brush and felt-tip selections to remain identifiable in both toolbar layouts.

**How to apply:** Derive both controls from the active document/input profile without changing its saved tool settings; keep classic icon styling intact when Modern 3D is not selected.

The Floating Bar's three quick-width choices should preview horizontal strokes whose visible thickness follows each saved width, rather than dots. Keep the same touch targets, values, labels, and active-selection treatment.

**Why:** The user wants to compare the three line weights at a glance without changing how width selection works.

**How to apply:** Render each sample in the current tool color, preserve the actual saved width on selection, and keep very thin samples visible without changing their effective drawing values.
