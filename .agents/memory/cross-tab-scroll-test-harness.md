---
name: Cross-tab scroll test harness
description: Browser automation constraints for validating shared scroll settings across tabs.
---

For cross-tab scroll-settings tests, change preferences through one tab's UI and keep a same-origin reader open in another tab. Dispatch `WheelEvent` directly on the reader's scroll container because Playwright mouse-wheel input may not reach a background page reliably. Bring the reader tab to the foreground for smooth-scroll `requestAnimationFrame` checks, and close it before later tests that mutate shared workspace layout state.

**Why:** The headless browser did not reliably deliver mouse-wheel input or advance smooth-scroll animation in a background tab, and leaving both app instances open caused shared local workspace state to interfere with later layout checks.

**How to apply:** Keep the storage write and storage event real across same-origin tabs; synthesize only the reader's wheel event. Assert page, scroll position, and zoom remain unchanged when settings arrive, then validate the resulting wheel movement.
