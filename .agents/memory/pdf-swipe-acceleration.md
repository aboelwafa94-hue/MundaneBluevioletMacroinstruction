---
name: PDF swipe acceleration
description: Expected scroll behavior for fast and repeated reader swipes.
---

On Android, keep one-finger contact movement 1:1 with the page; use release momentum, not extra gain during the drag, for longer travel. Preserve fast/repeated swipes across multiple pages and keep pinch-centering movement capped separately. Keep the custom touch route while the full-page annotation surface handles pen, palm rejection, and pinch; do not enable native WebView scrolling without device validation.

**Why:** The user wants Huawei-like finger tracking without speed amplification, while retaining natural momentum and existing pen/multitouch behavior. Native WebView scrolling can claim or cancel the same pointer stream used by the full-page annotation overlay.

**How to apply:** Keep Android direct touch at unity gain and base release velocity on actual movement. Preserve acceleration settings for other input paths; test touch panning, wheel scrolling, pinch-centering, writing, and palm rejection separately.
