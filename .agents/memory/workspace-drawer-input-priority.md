---
name: Workspace drawer input priority
description: Stacking order between workspace drawers and edge-swipe targets.
---

Keep workspace toolbar buttons above edge-swipe hit areas so users can open a drawer reliably. When either file drawer is open, it must sit above both layers; otherwise an edge target can capture pointer-down before a visible book card or drag handle.

Keep Android swipe strips slightly inside both edges so Android's system-back gesture retains priority; keep Windows and web strips flush with the workspace edge. Make the settings preview match each platform's actual geometry.

**Why:** Edge hit areas previously interfered with visible controls near the edge, making the file sidebar harder to open; Android must also preserve its system-back gesture instead of competing for the same screen edge.

**How to apply:** Keep toolbar click targets above the edge zones and both open drawers above the zones; leave transparent edge zones active when drawers are closed. Verify toolbar open/close, whole-card drags, and edge swipes separately.

The configured gold strip's full width and length define the complete touch-start area. Do not silently narrow it with a second Android-only width cap; keep the system-back inset separate and keep swipe-distance choices independent.

**Why:** The user set the visible strip wider and longer, but Android accepted starts only in a narrower hidden sub-area.

**How to apply:** Use the rendered strip's bounds as the hit target on both sides. Use Android settings only for the inward movement distance, not to clip the configured strip.
