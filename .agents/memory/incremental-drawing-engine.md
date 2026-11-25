---
name: Incremental drawing-engine development
description: Preserve Abu El Wafa Studio's current drawing architecture while improving it in focused stages.
---

Extend the existing SVG/AnnShape/PenStroke renderer incrementally. Do not replace the drawing engine or broaden a focused brush feature into a rewrite. Keep the annotation point model and saved stroke data compatible, and avoid forcing Android and Windows to share platform-specific input behavior.

**Why:** The user asked for gradual development of the current engine, with no broad replacement and no loss of existing platform behavior.

**How to apply:** For drawing-engine requests, identify the smallest renderer layer that can deliver the requested geometry or behavior, then verify the existing annotation and export paths still use it.
