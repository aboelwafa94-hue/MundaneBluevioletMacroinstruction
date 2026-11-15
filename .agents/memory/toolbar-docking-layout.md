---
name: Toolbar docking layout
description: Keep pinned annotation toolbars separate from the PDF scroll viewport.
---

The annotation toolbar must remain a floating overlay in every position; docking never reserves space from the PDF reader. In compact Floating Bar, expanded top and bottom docks attach flush to the edge and fill the workspace width; dragging away from a full-width dock switches to a compact-width floating bar with the core tools visible. Side docks are vertical, narrow to approximately the horizontal bar height, stack internal groups vertically, and scroll within the screen. A docked bar remains expanded after tool selection; only a free-floating bar auto-collapses to the active-tool icon, and tapping that icon expands it in place. Keep the toolbar within the visible workspace bounds after dragging or resizing. Other toolbar layouts keep their own collapsed controls. Keep exactly one fullscreen page counter with navigation at the lower left; hide duplicate page numbers in fullscreen status/footer UI.

**Why:** The user asked the Floating Bar to match the reference behavior, then clarified that auto-collapse is only for free-floating mode; edge-docked mode must stay open after tool selection.

**How to apply:** Keep the reader viewport at the available content bounds and place all toolbar positions over it. Do not add a gutter or content padding when the toolbar is docked. For compact Floating Bar, auto-collapse after a tool change only when `dock === 'float'`; at top, bottom, left, or right edge docks, remain expanded. Keep only the active-tool icon visible when floating and expand on tap. A drag drop at an edge can initially expand the toolbar. Lay out left/right docks vertically and top/bottom docks horizontally. Keep input-mode switching available in the expanded bar, but let it scroll with the horizontal tools so icons never pass underneath it. Use a compact pill-shaped drag mark aligned with the bar's long axis instead of a large circular grip. Do not copy this compact behavior into other layouts without a request. Expose a page number in one fullscreen control only. For Smart Dock, keep the frame and its menus in the document-level layer: workspace stacking contexts can otherwise leave a bottom dock beneath the calculator even when its own z-index is higher.

## Huawei-style radial appearance

For the preferred radial layout, closely follow the user's reference: a compact dark charcoal C-shaped ring open to the right, evenly spaced light icons, one colored swatch at the upper-right end, and a small circular center control for close/drag. Keep it as real interactive UI, not a static image.

**Why:** The user explicitly asked for a carbon-copy version of the attached radial toolbar rather than a generic radial menu.

**How to apply:** Preserve this geometry and visual hierarchy when refining the radial layout; keep its tools, submenus, navigation, and customization functional.

## Segmented radial appearance

The alternate segmented radial should follow the user's second reference: an eight-sector dark outer ring, a bright circular inner canvas, labeled tools arranged around a small branded center, and left/right page arrows. Keep radial tool order and visibility editable, and provide a compact, continuous custom size control because the preset sizes felt too large.

**Why:** The user asked for this radial option to match the screenshot closely while remaining customizable, then said its preset sizes were still too large.

**How to apply:** Keep the segmented design distinct from the Huawei C-ring and Smart Dock, while reusing the supported tools, submenus, and saved radial preferences.
