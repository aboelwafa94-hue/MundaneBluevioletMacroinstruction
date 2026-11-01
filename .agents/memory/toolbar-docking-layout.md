---
name: Toolbar docking layout
description: Keep pinned annotation toolbars separate from the PDF scroll viewport.
---

The annotation toolbar must remain a floating overlay in every position. Top, bottom, left, and right settings change placement only; they never reserve space from the PDF reader. Keep the SCROLL/WRITE switch available when the bar is collapsed, and keep exactly one fullscreen page counter with navigation at the lower left; hide duplicate page numbers in fullscreen status/footer UI.

**Why:** The user asked for a slimmer, collapsible toolbar and bottom-left page controls, then noticed duplicate fullscreen page numbers and asked to remove the right-side copy.

**How to apply:** Keep the reader viewport at the available content bounds and place all toolbar positions over it. Do not add a gutter or content padding when the toolbar is docked; preserve mode switching in the collapsed handle and expose a page number in one fullscreen control only.
