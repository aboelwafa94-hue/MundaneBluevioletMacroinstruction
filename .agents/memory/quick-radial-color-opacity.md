---
name: Quick radial color opacity
description: Per-slot opacity behavior for saved radial quick colors.
---

Each saved quick-color slot stores its own color and can store an optional opacity. An unset opacity inherits the active pen or highlighter profile rather than forcing full opacity. Selecting a customized slot updates that profile's color and opacity together. Editing a slot changes only the slot the user chose; changing the active pen color outside the slot editor must not overwrite saved quick colors. Shape and text annotations currently do not consume this per-slot opacity.

**Why:** The user asked to choose a quick-color slot to replace. Automatically reusing an unrelated slot when changing the active pen would silently overwrite a saved color.

**How to apply:** Keep color and opacity local to each quick-color slot. Change only the explicitly selected slot; preserve other saved colors. If extending opacity to shapes or text, treat that as a separate annotation-model change and preserve existing saved annotation records.
