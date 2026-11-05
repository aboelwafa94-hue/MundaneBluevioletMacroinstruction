---
name: Calculator fractions
description: Keep calculator division visually natural and safe to edit.
---

Display division expressions as a stacked numerator and denominator with a fraction bar, not as slash-wrapped groups. Preserve normal mathematical division semantics and let users enter the numerator and denominator sequentially from the calculator keypad. Bound preview parsing by expression length and nesting depth so malformed or unusually complex local expressions cannot monopolize the UI thread.

**Why:** The user repeatedly requested natural fraction layout and reported the calculator freezing when selecting division. Empty fraction placeholders such as `()/()` must stop unwrapping once the grouped expression becomes empty.

**How to apply:** Keep the calculator expression preview and fraction-mode results on the same stacked rendering path; regression-test ordinary, incomplete, nested, and unusually long expressions.
