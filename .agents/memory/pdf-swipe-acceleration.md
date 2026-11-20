---
name: PDF swipe acceleration
description: Expected scroll behavior for fast and repeated reader swipes.
---

Keep slow finger drags precise, but let a fast long swipe or several quick consecutive swipes travel across multiple PDF pages. Keep pinch-centering movement capped separately so stronger scroll acceleration does not make zoom gestures jump.

**Why:** The user said reaching a distant page through one-by-one scrolling is too slow and asked for full-screen flicks and quick repeated swipes to advance several pages.

**How to apply:** When changing reader acceleration, verify touch panning, wheel scrolling, and pinch-centering separately; preserve the user-facing acceleration toggle.
