---
name: Android Stylus and Finger profiles
description: Decisions for independent Android drawing settings and the three input modes.
---

Android drawing settings are independent for Stylus and Finger and scoped to the active document surface.

The user's existing settings remain the Stylus profile unchanged. Create the Finger profile as a one-time copy of Stylus, then save edits independently. Include the selected tool, brush and preset, per-tool color, width, opacity, quick colors, and shape styles. Do not copy Pressure or Tilt settings to Finger.

Keep the existing Pen Only and Pen + Finger routes, and add Finger Only. Stylus contact wins over concurrent finger contact; never allow concurrent ink strokes. Keep two-finger pan and pinch gestures out of drawing. Windows input behavior remains unchanged. Do not add a native MotionEvent bridge unless real MatePad testing proves PointerEvents insufficient.

In Pen + Finger mode, two-finger drags pan at 1:1 only after deliberate center movement; ignore initial contact-placement jitter so the page does not jump as the fingers land. Preserve pinch zoom when finger spacing changes, and keep it responsive while pan movement is waiting for its small start threshold. A fast pan release keeps Android fling momentum and may carry across multiple pages; if a gesture also changes zoom, keep the fling when the center pan was deliberate and fast, while a centered pinch alone must not fling. If the second touch converts an unfinished finger stroke to navigation, cancel that draft so it cannot leave stray ink.

**Why:** The user wants source-specific tool settings without weakening existing Android palm rejection or changing Windows behavior. They explicitly want fast two-finger releases to keep momentum rather than stop immediately.

**How to apply:** Switch the active profile before the first stroke event, keep that profile fixed for the stroke, and apply a small Android-only center-motion slop before two-finger panning while allowing pinch updates. Measure release velocity from center translation independently of finger-spacing changes. Test stationary contact placement, deliberate 1:1 pan, fast-release momentum, pinch zoom, and draft cancellation; verify regressions before real-device validation. Never claim MatePad testing unless it happened on the device.
