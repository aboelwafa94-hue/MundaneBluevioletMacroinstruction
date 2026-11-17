---
name: Motion without input delay
description: Motion boundaries for workspace controls, panels, PDF pages, and annotation input.
---

Keep motion on controls, panels, labels, and small navigation indicators. Do not animate PDF or whiteboard canvases, annotation layers, or ink strokes, and never delay pointer or stylus input. Respect the system's reduced-motion preference.

**Why:** The user wants smoother interface feedback without changing drawing, touch, pen, scroll, or document behavior.

**How to apply:** Use shared motion timing for UI chrome and selection feedback only. Keep document pixels and annotation rendering immediate; include new transitions in reduced-motion handling and verify input actions remain unchanged.
