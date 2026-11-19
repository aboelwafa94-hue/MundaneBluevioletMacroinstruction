---
name: Workspace bottom controls
description: Keep fullscreen page/zoom controls and mode status in one collapsible workspace dock.
---

In fullscreen, combine the page navigation/zoom dock and WRITE/SCROLL status into one floating overlay bar anchored at the far left; it must never reserve reader space. When collapsed, show only the Whiteboard, calculator, page-settings buttons, and the small reveal handle, preserving the three-stage collapse cycle. The independent bottom-right PDF controls also float over the page and cycle through fully collapsed, page counter only, all zoom controls plus the page counter, then fully collapsed; preserve icon size while keeping touch targets at least 56px. Adjust the left dock's background alpha only; do not fade its icons.

**Why:** The user identified the separate bottom-left page/zoom controls and bottom-right mode/status controls, then specified the bar should sit at the far left and collapse to three frequent actions without a page number. They later asked for a separate bottom-right page counter that is also a quick page-jump control, and clarified the bar must float without consuming screen area. On 2026-11-19, they requested a three-state right-side cycle—page only, all controls plus page, then collapsed—and larger TACT-friendly hit targets without changing icon size or fading left-side icons.

**How to apply:** In fullscreen, extend the shared bar rather than duplicating its navigation controls; preserve navigation, zoom, board, calculator, quick controls, and fullscreen exit when expanded. Keep it positioned over the viewport, with no reader inset or fit/zoom adjustment. Keep the right-side cycle independent from the left dock's collapse state. Keep normal-workspace page-number placement unchanged.
