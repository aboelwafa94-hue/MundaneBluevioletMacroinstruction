---
name: Workspace drawer input priority
description: Stacking order between workspace drawers and edge-swipe targets.
---

When either file drawer is open, it must sit above workspace edge-swipe hit areas; otherwise an edge target can capture pointer-down before a visible book card or drag handle.

**Why:** The library drawer already followed this stacking rule, but the open-documents drawer was below the edge targets, which could intercept drags near the screen edge.

**How to apply:** Keep both open drawers above the edge targets, while leaving the transparent edge zones active when drawers are closed. Verify whole-card drags and edge swipes separately.
