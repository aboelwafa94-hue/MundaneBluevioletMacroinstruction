---
name: Toolbar docking layout
description: Keep pinned annotation toolbars separate from the PDF scroll viewport.
---

The annotation toolbar must remain a floating overlay in every position; docking never reserves space from the PDF reader. In compact Floating Bar, top and bottom docks are horizontal, side docks are vertical, and any edge-docked state stays expanded. A free-floating bar may collapse to one icon for the selected tool; tapping expands it, and dragging the bar or icon moves it and snaps it to screen edges. Auto-collapse after tool selection is configurable and applies only while free-floating. Other toolbar layouts keep their own collapsed controls. Keep exactly one fullscreen page counter with navigation at the lower left; hide duplicate page numbers in fullscreen status/footer UI.

**Why:** The user asked the Floating Bar to match the reference behavior, where the folded bar leaves only the selected tool icon and can be dragged to an edge. They later approved an expanded docked state, vertical side docks, and configurable auto-collapse while floating. This supersedes the earlier request to keep the SCROLL/WRITE switch in the compact bar's collapsed state.

**How to apply:** Keep the reader viewport at the available content bounds and place all toolbar positions over it. Do not add a gutter or content padding when the toolbar is docked. For compact Floating Bar, use a single active-tool icon only while `dock === 'float'`; expand on tap, use it as the drag handle, and force `collapsed: false` when snapping to an edge. Lay out left/right docks vertically and top/bottom docks horizontally. Keep input-mode switching available in the expanded bar. Do not copy this compact behavior into other layouts without a request. Expose a page number in one fullscreen control only. For Smart Dock, keep the frame and its menus in the document-level layer: workspace stacking contexts can otherwise leave a bottom dock beneath the calculator even when its own z-index is higher.

## Huawei-style radial appearance

For the preferred radial layout, closely follow the user's reference: a compact dark charcoal C-shaped ring open to the right, evenly spaced light icons, one colored swatch at the upper-right end, and a small circular center control for close/drag. Keep it as real interactive UI, not a static image.

**Why:** The user explicitly asked for a carbon-copy version of the attached radial toolbar rather than a generic radial menu.

**How to apply:** Preserve this geometry and visual hierarchy when refining the radial layout; keep its tools, submenus, navigation, and customization functional.

## Segmented radial appearance

The alternate segmented radial should follow the user's second reference: an eight-sector dark outer ring, a bright circular inner canvas, labeled tools arranged around a small branded center, and left/right page arrows. Keep radial tool order and visibility editable, and provide a compact, continuous custom size control because the preset sizes felt too large.

**Why:** The user asked for this radial option to match the screenshot closely while remaining customizable, then said its preset sizes were still too large.

**How to apply:** Keep the segmented design distinct from the Huawei C-ring and Smart Dock, while reusing the supported tools, submenus, and saved radial preferences.
