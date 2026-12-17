---
name: Selection-to-pen transition
description: How blank-space contact resumes freehand drawing after selecting or creating a shape.
---

Keep two selection behaviors distinct. After smart recognition converts an ink stroke into a shape, the first blank-space contact only clears the temporary selection and restores the original ink tool (including marker/highlighter or pencil); consume that contact so it cannot also draw. The next contact starts the next stroke. When the user explicitly chooses the Select tool, keep it active on blank space: a blank drag starts a lasso, a blank tap clears selection without switching tools, and Shift adds items to the current multi-selection. Tapping or dragging an annotation must still select or move it; do not treat empty corners inside an annotation's bounding box as a hit.

**Why:** The user wants a clean dismissal tap after shape recognition before resuming the saved pen or marker, plus a separate, persistent selection mode for selecting multiple annotations without unexpectedly switching tools.

**How to apply:** Capture the original ink style before smart-shape selection; the first blank contact restores it without drafting, and the following contact draws. Mark toolbar-selected Select as persistent. Test pen, pencil, marker, blank taps, lasso drags, Shift-additive selection, and pen/touch input separately.
