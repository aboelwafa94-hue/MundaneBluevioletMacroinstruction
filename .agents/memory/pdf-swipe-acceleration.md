---
name: PDF swipe acceleration
description: Expected scroll behavior for fast and repeated reader swipes.
---

On Android, keep one-finger contact movement 1:1 with the page; use release momentum, not extra gain during the drag, for longer travel. Treat each new touch release as its own measured velocity rather than adding a fixed share of a cancelled fling, so repeated swipes do not restart deceleration at stepped speeds. During delayed frames, bound one visible movement but decay velocity using the full elapsed time; preserve fractional scroll offsets. Keep pinch-centering movement capped separately and preserve the custom touch route while the full-page annotation surface handles pen, palm rejection, and pinch; do not enable native WebView scrolling without device validation.

**Why:** The user wants Huawei-like finger tracking without speed amplification, while retaining natural momentum and existing pen/multitouch behavior. Stacking residual velocity across repeated Android swipes made slowdown feel stepped. Native WebView scrolling can claim or cancel the same pointer stream used by the full-page annotation overlay.

**How to apply:** Keep Android direct touch at unity gain and base release velocity on actual movement. Keep burst carry on non-Android paths unchanged; test repeated touch swipes, wheel scrolling, pinch-centering, writing, and palm rejection separately.

Keep Android PDF raster work held until the input layer explicitly ends a fling, then begin the 140ms idle settle. Scroll-event silence alone is not proof that the low-speed fling ended.

**Why:** Coalesced scroll events during the quiet tail can otherwise release raster work while momentum is still active and introduce a visible hitch.

**How to apply:** Keep scroll events from arming the release timer while a fling is active; arm the timer on the explicit fling-end signal and test that intermediate scroll silence does not release the hold.
