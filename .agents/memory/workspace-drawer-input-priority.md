---
name: Workspace drawer input priority
description: Stacking order between workspace drawers and edge-swipe targets.
---

When the library files drawer is open, it must sit above workspace edge-swipe hit areas; otherwise an edge target can capture pointer-down before the visible file drag handle.

**Why:** Browser testing showed the edge gesture layer intercepted drags started on the drawer's handle, even though the drop-target logic itself was correct.

**How to apply:** Keep edge-swipe gestures below open drawers and verify real pointer drags from the visible handle, not only helper-level drop transitions.
