---
name: Fullscreen workspace controls
description: Preserve fullscreen dock and top utility control behavior across platforms.
---

In fullscreen, combine the page navigation/zoom dock and WRITE/SCROLL status into one floating overlay bar anchored at the far left; it must never reserve reader space. When collapsed, show only the Whiteboard, calculator, page-settings buttons, and the small reveal handle, preserving the three-stage collapse cycle. At collapse level 0, the bottom-left toggle is only a chevron: no square, circle, border, or background; retain its large touch target. The colored dock surface appears when expanded. The independent bottom-right PDF controls also float over the page and cycle through fully collapsed, page counter only, all zoom controls plus the page counter, then fully collapsed; preserve icon size while keeping touch targets at least 56px. Keep a compact current/total PDF counter visible at the lower right when the controls are collapsed, separate from the side scrubber. Do not change the scrubber's size or drag behavior. Adjust the left dock's background alpha only; do not fade its icons.

**Why:** The user identified the separate bottom-left page/zoom controls and bottom-right mode/status controls, then specified the bar should sit at the far left and collapse to three frequent actions without a page number. They later asked for a separate bottom-right page counter that is also a quick page-jump control, and clarified the bar must float without consuming screen area. They subsequently requested a persistent page count at the lower right, separate from the side scrubber, without changing the scrubber's size or behavior. On 2026-11-19, they requested a three-state right-side cycle—page only, all controls plus page, then collapsed—and larger TACT-friendly hit targets without changing icon size or fading left-side icons. On 2026-11-23, they clarified repeatedly that the collapsed left chevron itself must have no colored backing, while the touch target remains large and the backing returns when the dock expands.

**How to apply:** In fullscreen, extend the shared bar rather than duplicating its navigation controls; preserve navigation, zoom, board, calculator, quick controls, and fullscreen exit when expanded. Keep it positioned over the viewport, with no reader inset or fit/zoom adjustment. Keep the right-side cycle independent from the left dock's collapse state. Keep normal-workspace page-number placement unchanged.

In side-by-side split and compare modes, hide only the quick input-mode button in the inactive pane's bottom status row because it changes sides as focus changes and can overlap that pane's dock. Keep the active pane's floating pen/touch toggle and all single-pane and floating-mode controls.

**Why:** The user approved hiding the duplicate bottom shortcut only in split mode; they still need the active pane's floating toggle to switch pen/touch behavior.

**How to apply:** If revising split-pane status controls, preserve the pen/touch setting and active-pane shortcut; do not globally hide the input control or change single-pane behavior.

For the fullscreen top-left utility buttons and the top-right back button, keep the 40px touch targets while using smaller 16px icons and a softer translucent background. Keep the icons fully opaque and high-contrast.

**Why:** The user asked for a more balanced appearance across Android, Windows, and web without making the controls harder to reach.

**How to apply:** Adjust icon and surface styling independently; do not shrink the buttons or fade their glyphs.
