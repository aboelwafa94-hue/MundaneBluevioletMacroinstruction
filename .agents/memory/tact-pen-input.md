---
name: TACT pen input
description: Treat tracked stylus capabilities as browser-reported, not assumed from the device name.
---

TACT's optical/tracked stylus may appear to the browser as a generic mouse and may not provide pressure. Use variable stroke width only after receiving real, varying pressure values from `pointerType: pen`; otherwise keep the stroke uniform and describe pressure as unavailable or not detected. Never simulate pressure from movement speed.

Keep smoothing and stabilization optional with low-latency behavior as the default. A pointer-up always ends the stroke. Optional gap repair may interpolate only within one active press and under its configured distance; gaps above that limit start a separate path segment rather than drawing a long connector.

Keep the finger/touch-writing quick switch separate from SCROLL/WRITE. It only controls whether `pointerType: touch` can draw while WRITE is active; if Windows reports the TACT stylus as touch, touch writing must remain enabled for that device.

**Why:** The user explicitly said the TACT device's pressure and stylus reporting capabilities are unknown and asked to avoid false pressure support or accidental joins.

**How to apply:** Check actual Pointer Events in the annotation and test-pad paths; use uniform width unless variable pen pressure is observed, preserve pointer-up boundaries, and never present touch filtering as hardware-level palm rejection.
