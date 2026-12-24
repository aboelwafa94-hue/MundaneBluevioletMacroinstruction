---
name: Floating Bar tool customization
description: Which utility controls should be configurable in the Floating Bar and how their legacy settings migrate.
---

The Floating Bar settings must let users show, hide, and reorder the My Pens and Strokes shortcut and the pen and scroll settings actions. Keep them visible by default.

**Why:** The user wants these controls managed like the other Floating Bar tools rather than remaining fixed.

**How to apply:** Keep My Pens and Strokes as its own Floating Bar entry. Reuse the existing main-toolbar catalog entries for pen and scroll settings to avoid duplicate options or duplicate controls. Preserve the classic toolbar's existing settings buttons outside Floating Bar mode, and migrate older Floating Bar preferences to include the new items by default.

When the Floating Bar is collapsed, show the selected drawing tip clearly (including brush versus ink pen) with its current color and a small width sample. Keep this display read-only and synchronized with the active tool profile.

**Why:** The user wants to identify the active pen or brush without expanding the Floating Bar.

**How to apply:** Use the selected tip's icon and label, and show a compact color/width stroke sample without changing any tool settings.
