---
name: PPTX touch gesture routing
description: Prevent single-slide swipe handling from blocking pinch zoom or Android pen input.
---

For PPTX single-slide navigation, keep touch contacts in the shared input-mode path so a second contact can form a pinch; suppress only one-finger panning while the swipe is pending. Determine swipe eligibility from the effective pointer route, not only the displayed input-mode label.

**Why:** Intercepting the first touch prevents the input-mode handler from tracking the first finger, which disables two-finger zoom. On Android, the UI may still show scroll mode while the runtime routes stylus input to writing, so the pen must not trigger slide navigation.

**How to apply:** Validate all four one-finger swipe directions, pinch zoom, Android pen writing, Android touch-writing mode, and continuous scrolling with a real PPTX. Treat browser emulation as useful coverage, not proof of native Android behavior.
