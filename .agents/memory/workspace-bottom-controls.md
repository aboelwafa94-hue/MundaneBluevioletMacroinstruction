---
name: Workspace bottom controls
description: Keep fullscreen page/zoom controls and mode status in one collapsible workspace dock.
---

In fullscreen, combine the page navigation/zoom dock and WRITE/SCROLL status into one floating overlay bar anchored at the far left; it must never reserve reader space. When collapsed, show only the Whiteboard, calculator, page-settings buttons, and the small reveal handle, preserving the three-stage collapse cycle. Keep a separate, always-visible page/total counter at the bottom right that can open a quick page-jump input.

**Why:** The user identified the separate bottom-left page/zoom controls and bottom-right mode/status controls, then specified the bar should sit at the far left and collapse to three frequent actions without a page number. They later asked for a separate bottom-right page counter that is also a quick page-jump control, and clarified the bar must float without consuming screen area.

**How to apply:** In fullscreen, extend the shared bar rather than duplicating its navigation controls; preserve navigation, zoom, board, calculator, quick controls, and fullscreen exit when expanded. Keep it positioned over the viewport, with no reader inset or fit/zoom adjustment. The independent page counter belongs at bottom right, stays visible when the bar is collapsed, and should jump through the existing page-navigation path. Keep normal-workspace page-number placement unchanged.
