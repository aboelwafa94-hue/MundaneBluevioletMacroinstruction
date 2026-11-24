---
name: Android palm rejection
description: Android M-Pencil palm rejection must use native cancellation signals and MatePad validation.
---

Treat real palm rejection as an Android-native capability, not a JavaScript `pointerType` filter. Android `MotionEvent` cancellation signals can identify unintended touches when the device/OS actually supplies them; Android 13+ also provides `FLAG_CANCELED` on relevant cancellation/pointer-up events. The WebView pointer API does not expose that native flag directly.

MatePad 12X diagnostic results on SDK 31 distinguish finger (`source=0x1002`, `toolType=finger`) from M-Pencil (`source=0x5002`, `toolType=stylus`) and expose stylus hover. Five finger `ACTION_CANCEL` events were followed by stylus hover/down within 1–156 ms, suggesting event arbitration but not proving palm rejection. `flags=0` and `classification=0` do not identify the cancellation cause. The diagnostic logger omitted single-pointer `ACTION_MOVE` and `ACTION_HOVER_MOVE`, so their absence cannot be interpreted as missing pen motion.

An expanded MatePad sample (2026-11-09, SDK 31) captured 270 events: stylus events from device 5 and finger events from device 4, but no `ACTION_CANCEL` and no event combining stylus and finger pointers. Two finger interactions began about 0.74–0.96 seconds after stylus hover-exit, which is proximity only, not evidence they were palms. M-Pencil pressure varied within its reported 0–1 range and scalar tilt was present. Finger pressure and size values exceeded their reported 0–1 ranges, so neither should be treated as a normalized classifier; the attached segment also lacked the startup device-capability records.

A Huawei raw-input capture (2026-11-09) shows separate Linux nodes: `event1` for multi-touch and `event2` for the digitizer, with the latter reporting `BTN_DIGI`, pressure, and X/Y tilt. Across 11 stylus `BTN_TOUCH` intervals, no `event1` `SYN_REPORT` frames appeared; touch frames resumed in pen-up gaps and after the last stroke. If the palm was continuously touching during those intervals, this is consistent with suppression at/before the kernel input node, but the trace alone cannot prove contact was maintained or explain OEM bits in `ABS_MT_TOUCH_MAJOR` (`0x00800000`/`0x01000000`/`0x40000000`). It contains no explicit palm/tool-type event; do not decode those bits without public Huawei/kernel documentation.

The user confirmed the palm remained on the screen during the stylus strokes in that Huawei Notes capture. This makes the absence of event1 frames during the 11 pen-down intervals strong evidence that touch suppression occurred at or before the raw touchscreen event node in that tested Huawei Notes setup; it still does not identify the exact layer/API or explain the OEM bit fields.

**Why:** The user requires real Huawei M-Pencil palm rejection on the Android APK, with finger navigation preserved and no change to Windows WRITE/SCROLL behavior; false claims or generic touch suppression are not acceptable.

**How to apply:** Keep any native input handling Android-only. Correlate controlled palm-contact tests with native `MotionEvent` and app events before applying rejection; rate-limit logging of single-pointer moves and hover moves when extending diagnostics. If Huawei does not supply cancellation signals, identify the device/OS limitation or verify a supported public Huawei API rather than inferring palms from size, position, or `pointerType`.

Do not treat `lostpointercapture` as proof that the stylus tip was lifted. Keep the Android-only active-stylus guard briefly while waiting for `pointerup` or `pointercancel`; release immediately on either terminal event and use only a short bounded fallback if neither arrives.

**Why:** Pointer capture can be lost while a contact is still active, so clearing the guard there can let a concurrent touch through; delaying normal pointer-up would make finger navigation feel sluggish.

**How to apply:** Keep `lostpointercapture` recovery isolated to Android and test that actual up/cancel restores finger navigation immediately.

**Platform isolation:** Android-only input preferences, gesture handling, and settings must stay gated to the Android Tauri runtime. Do not change Windows WRITE/SCROLL behavior, TACT/Wacom settings, or the Windows build for an Android tablet feature; use a separate Android preference key and preserve existing Windows settings.

**Why:** The user explicitly wants Android tablet work without risking the Windows application or its established input workflow.

**How to apply:** Keep the Android preference and event route separate, and verify the Windows resolver still returns the selected mode unchanged whenever Android auto-routing is off.

**Stylus tip double-tap:** When tip taps are used for a configurable shortcut, buffer a short stationary first tap until the double-tap interval expires; replay it as a normal dot if no second tap arrives. Start a stroke immediately when motion crosses the tap threshold.

**Why:** A tip tap and a deliberate single-dot mark are indistinguishable until the double-tap interval passes; the delay is the tradeoff that prevents shortcut taps from leaving ink.

**How to apply:** Make the shortcut opt-in, expose the interval, and tell users that isolated dots are delayed while it is enabled. Do not delay strokes after meaningful movement or enable any shortcut by default.
