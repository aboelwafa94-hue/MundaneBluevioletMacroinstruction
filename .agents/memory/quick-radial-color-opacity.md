---
name: Quick radial color opacity
description: Per-slot opacity behavior for saved radial quick colors.
---

Each saved quick-color slot stores its own color and can store an optional opacity. An unset opacity inherits the active drawing profile rather than forcing full opacity. Selecting a customized slot updates the active profile's color and opacity for pen/highlighter tools; shapes use a separate saved shape-opacity preference so their alpha never changes pen settings. Existing shape fill and stroke opacity still compose with the shape's overall alpha, and older annotations without that alpha stay fully opaque. Text opacity remains a separate feature.

**Why:** Quick-color opacity must remain independent by slot and must not unexpectedly alter an unrelated pen profile. Treating overall shape alpha separately preserves legacy annotations and existing fill/stroke settings.

**How to apply:** Keep color and opacity local to each quick-color slot. Change only the explicitly selected slot; preserve other saved colors. For shapes, store alpha on new geometry and render legacy records as opaque; keep text excluded until its separate implementation.
