---
name: Toolbar docking layout
description: Keep pinned annotation toolbars separate from the PDF scroll viewport.
---

The annotation toolbar must remain a floating overlay in every position. Top, bottom, left, and right settings change placement only; they never reserve space from the PDF reader. Keep the SCROLL/WRITE switch available when the bar is collapsed, and keep exactly one fullscreen page counter with navigation at the lower left; hide duplicate page numbers in fullscreen status/footer UI.

**Why:** The user asked for a slimmer, collapsible toolbar and bottom-left page controls, then noticed duplicate fullscreen page numbers and asked to remove the right-side copy.

**How to apply:** Keep the reader viewport at the available content bounds and place all toolbar positions over it. Do not add a gutter or content padding when the toolbar is docked; preserve mode switching in the collapsed handle and expose a page number in one fullscreen control only. For Smart Dock, keep the frame and its menus in the document-level layer: workspace stacking contexts can otherwise leave a bottom dock beneath the calculator even when its own z-index is higher.

## Huawei-style radial appearance

For the preferred radial layout, closely follow the user's reference: a compact dark charcoal C-shaped ring open to the right, evenly spaced light icons, one colored swatch at the upper-right end, and a small circular center control for close/drag. Keep it as real interactive UI, not a static image.

**Why:** The user explicitly asked for a carbon-copy version of the attached radial toolbar rather than a generic radial menu.

**How to apply:** Preserve this geometry and visual hierarchy when refining the radial layout; keep its tools, submenus, navigation, and customization functional.

## Segmented radial appearance

The alternate segmented radial should follow the user's second reference: an eight-sector dark outer ring, a bright circular inner canvas, labeled tools arranged around a small branded center, and left/right page arrows. Keep radial tool order and visibility editable, and provide a compact, continuous custom size control because the preset sizes felt too large.

**Why:** The user asked for this radial option to match the screenshot closely while remaining customizable, then said its preset sizes were still too large.

**How to apply:** Keep the segmented design distinct from the Huawei C-ring and Smart Dock, while reusing the supported tools, submenus, and saved radial preferences.

## Fullscreen page fill

Fullscreen must never stretch a PDF page or place artificial white paper around it. Offer Fill Screen (cover, preserve aspect ratio, and allow panning over cropped overflow), Fit Width, and Fit Page; choose Fill Screen by default only when the current page/spread ratio is reasonably close to the viewport, otherwise choose Fit Width. Keep overflow areas on a dark neutral reader background, and keep toolbars as overlays so hiding them never changes the viewport or resets zoom/center. Restore the normal workspace zoom/fit when exiting fullscreen.

**Why:** The user clarified that black gutters should not be replaced by white margins and that page/text proportions must remain exact; portrait pages on widescreen displays must not be stretched horizontally.

**How to apply:** Compute proportional cover/contain scales from the viewport and page dimensions, including spread pairs and rotation. Clip only through the scroll viewport, preserve annotation/canvas alignment, provide zoom and recenter controls, and keep floating controls from reserving content space.
