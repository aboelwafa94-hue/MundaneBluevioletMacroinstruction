---
name: Selection-to-pen transition
description: How blank-space contact resumes freehand drawing after selecting or creating a shape.
---

Keep two selection behaviors distinct. After smart recognition converts an ink stroke into a shape, its temporary selection should resume the original ink tool (including marker/highlighter or pencil) on the first blank-space contact, starting the next stroke at that same contact. When the user explicitly chooses the Select tool, keep it active on blank space: a blank drag starts a lasso, a blank tap clears selection without switching tools, and Shift adds items to the current multi-selection. Tapping or dragging an annotation must still select or move it; do not treat empty corners inside an annotation's bounding box as a hit.

**Why:** The user wants quick continuation with the same pen or marker after shape recognition, plus a separate, persistent selection mode for selecting multiple annotations without unexpectedly switching tools.

**How to apply:** Capture the original ink style before smart-shape selection; resume it on blank contact. Mark toolbar-selected Select as persistent. Test pen, pencil, marker, blank taps, lasso drags, Shift-additive selection, and pen/touch input separately.
