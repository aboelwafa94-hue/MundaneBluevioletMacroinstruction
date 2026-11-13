---
name: Quick radial color opacity
description: Per-slot opacity behavior for saved radial quick colors.
---

Each saved quick-color slot can store an optional opacity. An unset opacity inherits the active pen or highlighter profile rather than forcing full opacity. Selecting a customized slot updates that profile's color and opacity together. Shape and text annotations currently do not consume this per-slot opacity.

**Why:** The user asked to replace radial quick-color swatches with chosen colors and control their transparency; preserving the prior tool opacity for untouched slots avoids surprising changes to existing ink behavior.

**How to apply:** Keep quick-color opacity local and per-slot. If extending opacity to shapes or text, treat that as a separate annotation-model change and preserve existing saved annotation records.
