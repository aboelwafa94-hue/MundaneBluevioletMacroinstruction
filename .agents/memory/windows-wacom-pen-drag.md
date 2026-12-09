---
name: Windows Wacom pen dragging
description: Handle Windows Wacom pen-tip Pointer Events reliably while preserving Android touch behavior.
---

On Windows, a Wacom DTU stylus may select controls but fail drag gestures when the browser reports `isPrimary: false` or `button: -1` even though the pen tip is down (`buttons & 1`). TACT may be exposed as a generic mouse or touch pointer instead of a pen. Use a Windows-only fallback for those reported pointer states in toolbar drags, calculator resize, and teacher-selection overlays. Do not relax Android touch-pointer checks or Android selection behavior.

Pointer Events do not reliably identify the pen manufacturer, and other tracked pens may appear as a mouse. Use the event's reported pointer type and contact state rather than manufacturer-specific detection.

**Why:** The user reported that Wacom taps and tool changes worked while dragging toolbar controls and calculator resize handles failed, and explicitly asked to avoid Android regressions.

**How to apply:** Reuse the Windows-scoped contact rule for UI drag handles, toolbar panning, teacher selection, floating Scroll/Write controls, and canvas point-pick actions such as fullscreen PDF zoom. Keep Windows touch acceptance limited to the teacher cover workflow; validate with touch-only tests as well as physical Wacom and TACT devices when available.
