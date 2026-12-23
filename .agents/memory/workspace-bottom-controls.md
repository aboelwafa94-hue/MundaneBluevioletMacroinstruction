---
name: Fullscreen workspace controls
description: Preserve fullscreen dock and top utility control behavior across platforms.
---

In fullscreen, combine the page navigation/zoom dock and WRITE/SCROLL status into one floating overlay bar anchored at the far left; it must never reserve reader space. When collapsed, show only the Whiteboard, calculator, page-settings buttons, and the small reveal handle, preserving the three-stage tap cycle. Keep both lower handles attached to their screen edges, 44px high, and aligned on one baseline; the left handle is 44px wide and sits flush at the left edge. Pulling inward opens a compact side drawer from that edge: a short pull reveals its first stage, a longer pull reveals its second stage, and tapping continues to cycle through the existing stages. Expand each stage by transitioning its width from the current size, not by restarting a clipped-list animation; preserve rounded free ends after each open/close. Never let either drawer become a full-width bottom bar. The first-stage left shortcuts stay static and visible. The second-stage left drawer is a single horizontal row: hide the scrollbar, show a subtle cue that more tools are available, and support touch dragging from anywhere inside the row, including the status controls. Do not wrap controls into another row. Draw both lower chevrons directly on their drawer surfaces without circular badges, matching the right counter's attached arrow. The independent bottom-right PDF controls also float over the page; keep the closed counter compact and its inward cap rounded in every state, place the arrow directly on the pill, keep the counter nearest the lower-right edge, and keep the arrow on the inward side with the two targets separate. Keep the counter separate from the side scrubber. Do not change the scrubber's size or drag behavior. Keep the shared translucent drawer background and fully visible icons.

**Why:** The user wants both lower controls to stay visibly attached to the screen edges and extend inward when pulled, rather than changing into a full-width toolbar. They also want a continuous rounded drawer motion, a left handle reachable at the edge, reliable direct swiping through the fully opened left controls, and a compact right counter with its arrow directly on the pill.

**How to apply:** In fullscreen, keep the lower drawers over the viewport, preserve navigation, zoom, board, calculator, quick controls, and fullscreen exit, and do not add reader insets or fit/zoom adjustments. Keep normal-workspace page-number placement unchanged. Place the left toggle as a fixed sibling of its scrollable tool row and start that row 56px inward, so RTL layout and horizontal dragging never carry icons beneath the handle. In the full stage, reserve a separate trailing lane for the scroll cue too.

For the closed right PDF counter, size the tongue to its page-number digits so long counts (including four-digit pages) fit without blank space before the arrow. Keep the right edge anchored, preserve the 44px arrow touch target, and shrink only its glyph or internal spacing.

**Why:** The user wants the counter-and-arrow tongue shorter while retaining room for books with 1000+ pages and easy arrow taps.

**How to apply:** Keep the number and arrow visually connected, let width respond to current/total digits, and do not reduce the touch target.

In side-by-side split and compare modes, hide only the quick input-mode button in the inactive pane's bottom status row because it changes sides as focus changes and can overlap that pane's dock. Keep the active pane's floating pen/touch toggle and all single-pane and floating-mode controls.

**Why:** The user approved hiding the duplicate bottom shortcut only in split mode; they still need the active pane's floating toggle to switch pen/touch behavior.

**How to apply:** If revising split-pane status controls, preserve the pen/touch setting and active-pane shortcut; do not globally hide the input control or change single-pane behavior.

For the fullscreen top-left utility buttons and the top-right back button, keep the 40px touch targets while using smaller 16px icons and a softer translucent background. Keep the icons fully opaque and high-contrast.

**Why:** The user asked for a more balanced appearance across Android, Windows, and web without making the controls harder to reach.

**How to apply:** Adjust icon and surface styling independently; do not shrink the buttons or fade their glyphs.

Bottom-tongue tool visibility and order are independently customizable for the left first/second openings and right zoom/rotation openings. Keep both reveal handles fixed, keep left page navigation as one group, and keep the right arrow and page-counter position fixed; the page number itself may be hidden.

**Why:** The user approved per-side, per-stage customization while preserving the established drawer and counter geometry.

**How to apply:** Persist visibility/order locally, preserve current defaults, and do not make the arrow, handle, or page-navigation group reorderable.
