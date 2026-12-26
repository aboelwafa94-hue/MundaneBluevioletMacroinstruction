---
name: PDF swipe acceleration
description: Expected scroll behavior for fast and repeated reader swipes.
---

On Android, keep one-finger contact movement 1:1 with the page; use release momentum, not extra gain during the drag, for longer travel. Treat each new touch release as its own measured velocity rather than adding a fixed share of a cancelled fling, so repeated swipes do not restart deceleration at stepped speeds. During delayed frames, bound one visible movement but decay velocity using the full elapsed time; preserve fractional scroll offsets. Keep pinch-centering movement capped separately and preserve the custom touch route while the full-page annotation surface handles pen, palm rejection, and pinch; do not enable native WebView scrolling without device validation.

**Why:** The user wants Huawei-like finger tracking without speed amplification, while retaining natural momentum and existing pen/multitouch behavior. Stacking residual velocity across repeated Android swipes made slowdown feel stepped. Native WebView scrolling can claim or cancel the same pointer stream used by the full-page annotation overlay.

**How to apply:** Keep Android direct touch at unity gain and base release velocity on actual movement. Keep burst carry on non-Android paths unchanged; test repeated touch swipes, wheel scrolling, pinch-centering, writing, and palm rejection separately.

For Android one-finger scrolling, apply the first movement sample immediately, then coalesce any additional samples that arrive before the next display frame into one frame-aligned write. Flush queued movement on release so the total remains exactly 1:1 and fractional offsets are preserved; do not interpolate or extrapolate pointer motion.

**Why:** Multiple high-rate touch events can produce redundant main-thread scroll writes before a display paint, while deferring every sample adds a visible frame of lag. This is a targeted way to reduce excess writes without changing total touch distance.

**How to apply:** Limit this to exact Android touch scrolling. Keep writing, two-finger gestures, Windows/web input, and release momentum unchanged, and confirm the behavior on a physical Android device before claiming the visible hitch is resolved.

Keep Android PDF raster work held until the input layer explicitly ends a fling, then begin the 140ms idle settle. Scroll-event silence alone is not proof that the low-speed fling ended.

**Why:** Coalesced scroll events during the quiet tail can otherwise release raster work while momentum is still active and introduce a visible hitch.

**How to apply:** Keep scroll events from arming the release timer while a fling is active; arm the timer on the explicit fling-end signal and test that intermediate scroll silence does not release the hold.

During Android release flings, skip the immediate visible-range calculation when the frame-coalesced measure is already scheduled. Keep immediate synchronization during finger contact and on other runtimes, and retain the raster hold through the fling.

**Why:** The user reports smooth motion while touching and jitter only during the released glide. The scroll path was synchronizing visible pages immediately and then measuring them again on the next frame. This optimization is a low-risk hypothesis, not a device-verified fix.

**How to apply:** Gate only the immediate range sync on Android fling state; keep the coalesced frame measure and the 140ms post-fling settle. Test page-boundary transitions and confirm on the target tablet before claiming a hardware improvement.

The user now confirms that direct 1:1 Android finger dragging feels good. Preserve that path while tuning release momentum and the transition into settled rendering.

**Why:** The user wants further smoothness without losing the improved in-contact drag.

**How to apply:** Avoid changing direct finger movement when working on fling decay, frame work, or post-fling raster timing.
