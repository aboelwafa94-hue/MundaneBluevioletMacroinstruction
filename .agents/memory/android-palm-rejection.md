---
name: Android palm rejection
description: Android M-Pencil palm rejection must use native cancellation signals and MatePad validation.
---

Treat real palm rejection as an Android-native capability, not a JavaScript `pointerType` filter. Android `MotionEvent` cancellation signals can identify unintended touches when the device/OS actually supplies them; Android 13+ also provides `FLAG_CANCELED` on relevant cancellation/pointer-up events. The WebView pointer API does not expose that native flag directly.

MatePad 12X diagnostic results on SDK 31 distinguish finger (`source=0x1002`, `toolType=finger`) from M-Pencil (`source=0x5002`, `toolType=stylus`) and expose stylus hover. Five finger `ACTION_CANCEL` events were followed by stylus hover/down within 1–156 ms, suggesting event arbitration but not proving palm rejection. `flags=0` and `classification=0` do not identify the cancellation cause. The diagnostic logger omitted single-pointer `ACTION_MOVE` and `ACTION_HOVER_MOVE`, so their absence cannot be interpreted as missing pen motion.

**Why:** The user requires real Huawei M-Pencil palm rejection on the Android APK, with finger navigation preserved and no change to Windows WRITE/SCROLL behavior; false claims or generic touch suppression are not acceptable.

**How to apply:** Keep any native input handling Android-only. Correlate controlled palm-contact tests with native `MotionEvent` and app events before applying rejection; rate-limit logging of single-pointer moves and hover moves when extending diagnostics. If Huawei does not supply cancellation signals, identify the device/OS limitation or verify a supported public Huawei API rather than inferring palms from size, position, or `pointerType`.
