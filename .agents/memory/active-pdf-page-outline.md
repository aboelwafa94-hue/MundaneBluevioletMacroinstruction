---
name: Active PDF page outline
description: Visual treatment of the current PDF page in continuous reading mode.
---

Keep PDF page edges free of both a colored outline and a drop shadow. Preserve visible spacing between pages and the current-page state used by navigation and annotation logic.

**Why:** The user asked to make the outline transparent after asking what benefit it provides.

**How to apply:** Remove page-slot shadows in standard and Android fullscreen PDF reading, without changing page layout, page separation, or the current-page state.
