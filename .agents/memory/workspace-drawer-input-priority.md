---
name: Workspace drawer input priority
description: Stacking order between workspace drawers and edge-swipe targets.
---

Keep workspace toolbar buttons above edge-swipe hit areas so users can open a drawer reliably. When either file drawer is open, it must sit above both layers; otherwise an edge target can capture pointer-down before a visible book card or drag handle.

Place both swipe strips against the actual screen boundary, and make the settings preview use that same geometry; an inset strip misses gestures that begin at the edge.

**Why:** Edge hit areas previously interfered with visible controls near the edge, making the file sidebar harder to open; drawers also need to receive input before edge gestures once open.

**How to apply:** Keep toolbar click targets above the edge zones and both open drawers above the zones; leave transparent edge zones active when drawers are closed. Verify toolbar open/close, whole-card drags, and edge swipes separately.
