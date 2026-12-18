---
name: Android keep-screen-on setting
description: Scope and lifecycle requirements for the Android screen-awake preference.
---

Keep the screen-awake option Android-only, off by default, and limited to the foreground app window. Persist the user's selection, restore it on Activity start or recreation, and clear the window flag when the Activity stops. Use `FLAG_KEEP_SCREEN_ON`, not a wake lock or additional permission. Do not change Windows behavior or the PDF, drawing, or performance systems to implement this feature.

**Why:** the user explicitly required the setting to remain limited to Android foreground use without side effects on Windows or the reader's rendering/input systems.

**How to apply:** keep future changes within Android settings, the native Activity lifecycle, and the small bridge between them. Verify screen-timeout behavior on a real device separately from code-level lifecycle checks.
