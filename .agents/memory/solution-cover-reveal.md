---
name: Solution-cover reveal
description: Persistent, stepwise solution-cover controls that preserve annotations.
---

Solution covers keep a persistent edge handle after selection changes. Dragging it downward reveals the masked solution from top to bottom in 25% increments; dragging upward restores the cover. The eye toggles between fully revealed and fully covered. Deletion stays a separate action, shown as an X icon with a minimum 44px touch target and an accessible delete label. Keep explanation ink fixed and untouched.

**Why:** The user approved gradual reveal because selection-dependent controls disappeared after changing tools, and later requested a clear X delete icon with a larger touch target for TACT pen use.

**How to apply:** Keep reveal state on the cover annotation, render controls independently of selection, keep delete separate from reveal, and update only the cover record so existing handwriting remains unchanged.
