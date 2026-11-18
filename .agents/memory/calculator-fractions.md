---
name: Calculator fractions
description: Keep calculator division visually natural and safe to edit.
---

Only the dedicated fraction key creates an editable stacked numerator and denominator. The ordinary division key and typed division symbol stay inline as ÷, including when used inside a fraction's numerator or denominator. Preserve mathematical division semantics by normalizing ÷ only for evaluation. Keep each fraction part clickable and provide dedicated up/down controls to jump between numerator and denominator. Bound preview parsing by expression length and nesting depth so malformed or unusually complex local expressions cannot monopolize the UI thread.

**Why:** The user wants a clear distinction between inserting a stacked fraction and entering ordinary division; nested division in a denominator should not look like another stacked fraction. The calculator must also remain responsive for incomplete or unusually complex local expressions.

**How to apply:** Reserve the structural slash in the fraction template for stacked rendering and fraction-part navigation; render ÷ inline and keep it mathematically equivalent to `/` during evaluation. Preserve pointer selection, left/right caret movement, and explicit numerator/denominator navigation. Regression-test ordinary division, division nested inside a fraction, incomplete expressions, and unusually long expressions.
