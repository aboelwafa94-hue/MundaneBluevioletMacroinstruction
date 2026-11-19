---
name: Solution-cover reveal
description: Persistent, stepwise solution-cover controls that preserve annotations.
---

Solution covers keep a small, persistent edge handle after selection changes. Dragging it downward reveals the masked solution from top to bottom in 25% increments; dragging upward restores the cover. The eye toggles between fully revealed and fully covered, while deleting the cover remains a separate action. Keep explanation ink fixed and untouched.

**Why:** The user approved gradual reveal because selection-dependent controls disappeared after changing tools, and rejected an X icon because it could imply deleting or closing the cover.

**How to apply:** Keep reveal state on the cover annotation, render controls independently of selection, and update only the cover record so existing handwriting remains unchanged.
