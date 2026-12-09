---
name: Calculator size persistence
description: Persist the calculator's last chosen dimensions across app restarts.
---

The calculator's last chosen width and height must survive closing and reopening the app. Keep independent saved dimensions for windowed and fullscreen modes, stored locally per device. Fit-to-screen is also an explicit size choice and should persist; clamp only the displayed dimensions to the available viewport, never overwrite the saved preference just because the viewport temporarily shrank.

**Why:** The user adjusts the calculator to fit their Windows screen and does not want to resize it again after every app restart. They also asked for separate last-used sizes on a tablet versus laptop and in fullscreen versus normal view.

**How to apply:** Persist dimensions independently from transient calculator expression state and separately for each display mode in the device's local storage. Restore the matching preference before opening and clamp its rendered size without changing the saved preference. Test alternating normal/fullscreen modes and viewport sizes.
