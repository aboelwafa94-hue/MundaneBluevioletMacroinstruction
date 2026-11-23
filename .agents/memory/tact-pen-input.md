---
name: TACT pen input
description: Treat tracked stylus capabilities as browser-reported, not assumed from the device name.
---

TACT's optical/tracked stylus may appear to the browser as a generic mouse and may not provide pressure. Use variable stroke width only after receiving real, varying pressure values from `pointerType: pen`; otherwise keep the stroke uniform and describe pressure as unavailable or not detected. Never simulate pressure from movement speed.

Drawing-tool profiles (tip, color, opacity, thickness, each of three quick sizes, smoothing, and stabilization) apply independently of the input device. Pointer Events report a generic `pointerType`, not a manufacturer, so the app cannot reliably distinguish Wacom from TACT. Keep those settings available to mouse, TACT, and Wacom; use pressure only for pen events with measured variation, and describe results by reported input type rather than brand.

Keep smoothing and stabilization optional with low-latency behavior as the default. A pointer-up always ends the stroke. Optional gap repair may interpolate only within one active press and under its configured distance; gaps above that limit start a separate path segment rather than drawing a long connector.

The separate floating quick button is for the TACT pen's SCROLL/WRITE mode, not for choosing finger input. Keep it synchronized with the existing Scroll/Write control and preserve ordinary touch drawing behavior. The user uses the Windows app on a touchscreen with a TACT pen, so touch and pen controls must not depend on mouse hover.

**Why:** The user clarified that the floating button should quickly switch the pen between writing and scrolling; the prior finger-writing control was intended for touch tablets. They also specified Windows touchscreen and TACT pen as a regular app environment.

**How to apply:** Keep the pen mode toggle separate from the toolbar and persisted Scroll/Write state. Persist drawing preferences by tool profile, not device. Check actual Pointer Events; use uniform width unless variable pen pressure is observed, and preserve pointer-up boundaries. Make Windows touch/pen actions visible without hover and keep horizontal tab swipes distinct from taps.
