---
name: Incremental drawing-engine development
description: Preserve Abu El Wafa Studio's current drawing architecture while improving it in focused stages.
---

Extend the existing SVG/AnnShape/PenStroke renderer incrementally. Do not replace the drawing engine or broaden a focused brush feature into a rewrite. Keep the annotation point model and saved stroke data compatible, and avoid forcing Android and Windows to share platform-specific input behavior.

Keep display-only predicted samples separate from real/saved points. Render the prediction as a short replaceable tail instead of copying the growing stroke on every pointer event.

**Why:** The user asked for gradual development of the current engine, with no broad replacement and no loss of existing platform behavior. Copying a growing point array on each move makes work grow with stroke length and adds garbage-collection pressure.

**How to apply:** For drawing-engine requests, identify the smallest renderer layer that can deliver the requested geometry or behavior, then verify saved points remain unchanged and the existing annotation and export paths still use it.
