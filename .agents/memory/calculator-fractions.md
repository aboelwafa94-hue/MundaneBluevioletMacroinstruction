---
name: Calculator fractions
description: Keep calculator division visually natural and safe to edit.
---

Only the dedicated fraction key creates an editable stacked numerator and denominator. When inserted after multiplication or division, keep it grouped as its own factor so a preceding coefficient stays outside the fraction. Hide redundant outer grouping in the preview while retaining it for evaluation. The ordinary division key and typed division symbol stay inline as ÷, including when used inside a fraction's numerator or denominator. Keep each fraction part clickable and provide dedicated up/down controls to jump between numerator and denominator. Bound preview parsing by expression length and nesting depth so malformed or unusually complex local expressions cannot monopolize the UI thread.

**Why:** The user wants a clear distinction between inserting a stacked fraction and entering ordinary division, and expects `1 × 2/3` to show 1 outside a stacked 2-over-3. The calculator must preserve that grouping, keep nested inline division clear, and remain responsive for incomplete or unusually complex local expressions.

**How to apply:** Reserve the structural slash in the fraction template for stacked rendering and fraction-part navigation; render ÷ inline and keep it mathematically equivalent to `/` during evaluation. Preserve pointer selection, left/right caret movement, and explicit numerator/denominator navigation. Regression-test a coefficient multiplied by a fraction, ordinary division, division nested inside a fraction, incomplete expressions, and unusually long expressions.
