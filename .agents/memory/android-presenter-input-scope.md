---
name: Android Presenter input scope
description: Product behavior for laser pointer routing when Android Pen and Finger inputs are enabled together.
---

In Android Pen + Finger mode, the Presenter laser follows only the input source that enabled it. The other source keeps its normal, independently configured tool; the laser is not shared across both sources. Turn the laser off and enable it again with the other input to change its owner.

**Why:** The user asked to keep the pen and hand behaviors separate so the pen can write while the hand points, or the reverse.

**How to apply:** Limit this source-specific routing to Android's combined Pen + Finger mode. Preserve the existing global Presenter behavior on Windows and web.
