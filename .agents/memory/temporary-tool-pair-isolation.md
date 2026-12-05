---
name: Temporary tool pair isolation
description: Keep long-press tool overrides separate from the user's last-two-tools toggle.
---

A long-press tool action such as the eraser is temporary: restore the tool that was active when the gesture began on pointer release, cancellation, or lost capture. It must not enter or replace the pair used by double-tap to switch between the user's intentionally selected tools.

**Why:** The user may choose two drawing tools for regular switching while reserving a long-press eraser for temporary corrections; recording the eraser in the pair breaks that workflow.

**How to apply:** Preserve the selected-tool pair across temporary overrides and verify cleanup in both WRITE and SCROLL gesture paths.
