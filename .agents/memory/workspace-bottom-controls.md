---
name: Fullscreen workspace controls
description: Preserve fullscreen dock and top utility control behavior across platforms.
---

In fullscreen, combine the page navigation/zoom dock and WRITE/SCROLL status into one floating overlay bar anchored at the far left; it must never reserve reader space. When collapsed, show only the Whiteboard, calculator, page-settings buttons, and the small reveal handle, preserving the three-stage tap cycle. Keep both lower handles attached to their screen edges, 44px high, and aligned on one baseline. Pulling inward opens a compact side drawer from that edge: a short pull reveals its first stage, a longer pull reveals its second stage, and tapping continues to cycle through the existing stages. Never let either drawer become a full-width bottom bar. Only the second-stage left drawer scrolls horizontally inside its own clipped row; the first-stage shortcuts stay static and visible, and controls never wrap into a second row. The independent bottom-right PDF controls also float over the page; keep the counter nearest the lower-right edge, its arrow on the inward side, and the two targets separate. The left tongue is about 64px wide; the right tongue can be slightly wider to fit the counter and arrow. Keep the counter separate from the side scrubber. Do not change the scrubber's size or drag behavior. Keep the shared translucent drawer background and fully visible icons.

**Why:** The user wants both lower controls to stay visibly attached to the screen edges and extend inward when pulled, rather than changing into a full-width toolbar. They also want only the fully opened left drawer to scroll internally so it stays compact while the first-stage shortcuts remain directly visible.

**How to apply:** In fullscreen, keep the lower drawers over the viewport, preserve navigation, zoom, board, calculator, quick controls, and fullscreen exit, and do not add reader insets or fit/zoom adjustments. Keep the right-side cycle independent from the left dock's collapse state. Keep normal-workspace page-number placement unchanged.

In side-by-side split and compare modes, hide only the quick input-mode button in the inactive pane's bottom status row because it changes sides as focus changes and can overlap that pane's dock. Keep the active pane's floating pen/touch toggle and all single-pane and floating-mode controls.

**Why:** The user approved hiding the duplicate bottom shortcut only in split mode; they still need the active pane's floating toggle to switch pen/touch behavior.

**How to apply:** If revising split-pane status controls, preserve the pen/touch setting and active-pane shortcut; do not globally hide the input control or change single-pane behavior.

For the fullscreen top-left utility buttons and the top-right back button, keep the 40px touch targets while using smaller 16px icons and a softer translucent background. Keep the icons fully opaque and high-contrast.

**Why:** The user asked for a more balanced appearance across Android, Windows, and web without making the controls harder to reach.

**How to apply:** Adjust icon and surface styling independently; do not shrink the buttons or fade their glyphs.
