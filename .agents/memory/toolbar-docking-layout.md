---
name: Toolbar docking layout
description: Keep pinned annotation toolbars separate from the PDF scroll viewport.
---

The annotation toolbar remains an overlay while freely floating or being dragged. When the compact Floating Bar is docked at an edge, reserve only the part of its measured footprint that overlaps the PDF reader so page content starts beyond it. Apply this in normal and fullscreen views, including each reader pane in split layouts. In compact Floating Bar, expanded top and bottom docks attach flush to the edge and fill the workspace width; dragging away from a full-width dock switches to a compact-width floating bar with the core tools visible. Side docks are vertical, narrow to approximately the horizontal bar height, stack internal groups vertically, and scroll within the screen. A compact Floating Bar remains expanded throughout normal view; in fullscreen, only a free-floating bar may auto-collapse to the active-tool icon, and tapping that icon expands it in place. Keep the toolbar within the visible workspace bounds after dragging or resizing. Other toolbar layouts keep their own collapsed controls. Keep fullscreen page navigation at the lower left and a compact current/total page counter at the lower right, separate from the right-edge scrubber; avoid other duplicate counters.

In an overflowing compact Floating Bar, allow deliberate horizontal or vertical pan gestures to start anywhere on the bar surface, including over tool buttons. Keep a movement threshold so taps still activate their controls; preserve the mouse drag-to-reorder gesture for color swatches and the dedicated toolbar drag handle.

For a bottom-docked horizontal Floating Bar, keep its drag handle visible and reachable above the bar, toward the center of the screen. This overrides the general outward-handle placement for bottom docks.

**Why:** The user asked to move the bottom-dock handle inward so it remains reachable.

**How to apply:** Keep the touch target on the workspace side of the bottom edge and align the visible grip with the bar's inner edge; do not increase the docked bar's height or cover its tools.

Keep top-docked horizontal bar corners square so the background reaches both screen edges, matching the bottom dock.

**Why:** The user asked for the top bar's rounded side corners to match the bottom bar's flush edge.

**How to apply:** Square both the top bar surface and its merged background layer without changing the inset tool lane.

**Why:** The user expects the visible Floating Bar itself to be the scroll surface, not only its central tool viewport.

**How to apply:** Route pointer gestures from the whole surface to the actual scroll viewport. Capture the pointer only after the drag threshold, suppress the resulting click only after a real pan, and retain the existing axis, RTL, pen, and touch behavior.

**Why:** The user approved reserving reader space when the Floating Bar is docked because the overlay hid PDF content, while explicitly keeping floating behavior and the bar's interactions unchanged.

**How to apply:** Measure the compact Floating Bar and each reader's viewport; reserve only their overlap at the docked edge. Reconstruct the reader's full, un-inset bounds before each measurement so the applied inset cannot feed back into the next calculation and collapse to zero. Recalculate when the bar moves, resizes, collapses, hides, changes dock, or enters/exits fullscreen, and when a pane resizes. When dock insets change, update the fitted viewport and zoom even in split mode with preserve-view enabled. Do not resize the reader for free-floating or actively dragged bars. Preserve the toolbar's drag, scrolling, tool order, placement, and interactions. For compact Floating Bar, auto-collapse after a tool change only when `dock === 'float'`; at top, bottom, left, or right edge docks, remain expanded. Keep only the active-tool icon visible when floating and expand on tap. A drag drop at an edge can initially expand the toolbar. Lay out left/right docks vertically and top/bottom docks horizontally. Keep the input-mode and presenter-pointer controls fixed outside the tool scroller so tools never pass beneath them. Hide the scrollbar while preserving touch, wheel, and keyboard scrolling. Center the horizontal tool content within its available scroll area while it fits; when it overflows, start-align it so scrolling can reach every item. In horizontal Floating Bar, show the same quick colors in one row; on vertical docks, show one narrow vertical column. Keep exactly three quick width choices in the compact Floating Bar: selecting another width changes it, and tapping the selected width opens its precise adjustment panel for that slot. In the compact palette, a tap selects a color; a mouse double-click or touch double-tap opens the custom picker and replaces that exact palette slot, and drag reorders saved colors. Keep ink and highlight palettes persisted separately; do not show a duplicate quick-color rack control there. Let users reorder palette, stroke width, and tools in Floating Bar settings; default to colors and width before pen/highlighter/eraser and other tools, and preserve old saved tool orders by inserting missing controls before tools. Mark only the active quick-width dot with a tight ring, not the whole hit target. For horizontal bars, center a longer, touch-friendly drag handle against the long edge, with its entire touch area extending outward; for vertical bars, center it on the inner long side and align the visible grip line flush against the bar edge. Neither handle may cover tools or increase bar dimensions, and floating placement must keep it within screen bounds. On a top dock, measure any overlapping fullscreen actions, reserve left and right safe areas for those buttons, and let the remaining horizontal viewport scroll when its tools overflow. In fullscreen top docking, merge the bar's surface into the existing top row without moving its controls. Keep Modern 3D tool artwork larger than the Classic artwork and allow the inner tool viewport to scroll when its content exceeds the available space. Do not copy this compact behavior into other layouts without a request. Expose a page number in one fullscreen control only. For Smart Dock, keep the frame and its menus in the document-level layer: workspace stacking contexts can otherwise leave a bottom dock beneath the calculator even when its own z-index is higher.

When a top-docked bar's tools initially appear clipped but show after dragging, treat it as stale first-layout geometry, not a hidden-tool preference. Re-measure its safe area after the first frame, nested toolbar controls mount, and top/left/right/bottom position transitions settle.

**Why:** The user reported that only two icons appeared at the edge until moving the Floating Bar and returning it to the edge.

**How to apply:** Keep the initial measurement, subtree insertion observation, and position-transition remeasurement together; do not require the user to drag the toolbar to trigger a correct layout.

In normal view, keep a compact Floating Bar expanded even if its saved state was collapsed, a tool was selected, or fullscreen was just exited. Preserve its selected tools, order, dock, and position; do not apply this rule to MatePad Radial or other toolbar styles.

**Why:** The user expects the normal reader view to retain the hand and laser controls and show the rest of the Floating Bar tools, matching fullscreen rather than restoring only the compact controls.

**How to apply:** Override only the `collapsed` flag for compact style when normal view starts, regains toolbar ownership, or returns from fullscreen, and do not schedule normal-view auto-collapse after tool selection. Keep saved tools, order, dock, position, hidden state, fullscreen behavior, and other toolbar styles unchanged.

## Huawei-style radial appearance

For the preferred radial layout, closely follow the user's reference: a compact dark charcoal C-shaped ring open to the right, evenly spaced light icons, one colored swatch at the upper-right end, and a small circular center control for close/drag. Keep it as real interactive UI, not a static image.

**Why:** The user explicitly asked for a carbon-copy version of the attached radial toolbar rather than a generic radial menu.

**How to apply:** Preserve this geometry and visual hierarchy when refining the radial layout; keep its tools, submenus, navigation, and customization functional.

## Shared toolbar artwork, separate behavior

Reuse Modern 3D artwork between Huawei Radial and Floating Bar to unify the app's visual style, but keep each layout's ordering, visibility, movement, expansion, and tool interaction state independent.

**Why:** The user asked to unify the toolbar style while keeping each bar's own system and behavior.

**How to apply:** Share icon assets and compatible tool-option semantics only; do not share drag, dock, collapse, or per-layout customization state.

## Segmented radial appearance

The alternate segmented radial should follow the user's second reference: an eight-sector dark outer ring, a bright circular inner canvas, labeled tools arranged around a small branded center, and left/right page arrows. Keep radial tool order and visibility editable, and provide a compact, continuous custom size control because the preset sizes felt too large.

**Why:** The user asked for this radial option to match the screenshot closely while remaining customizable, then said its preset sizes were still too large.

**How to apply:** Keep the segmented design distinct from the Huawei C-ring and Smart Dock, while reusing the supported tools, submenus, and saved radial preferences.

## Presenter laser modes

Keep the laser dot and laser-line as selectable presenter-pointer styles. The first Floating Bar tap activates presenter mode; while active, the next tap opens pointer choices, including style, size, color, and visibility. Selecting the pen or another drawing tool exits presenter mode and returns to writing. The laser line is a non-annotation overlay: it follows a pressed pen or pointer, stays visible for the active stroke, then fades away 10 seconds after release.

**Why:** The user asked to remove the laser's separate side arrow and make the laser behave like a tool: activate, reopen its settings by tapping again, and return to ink by choosing a drawing tool.

**How to apply:** Preserve the existing dot, ring, and spotlight modes. Keep laser trails outside saved annotations, clear them when the pointer is hidden or switched off, and restore write mode when a drawing tool replaces laser mode.

## Optional Floating Bar actions

Floating Bar settings should let users add, hide, and reorder utility actions alongside drawing tools. Undo, redo, ruler/geometry tools, and delete-selection are available choices; users can also add, reorder, or remove up to three visual separators.

**Why:** The user asked to customize the Floating Bar from settings, including adding or removing tools such as ruler, undo, and redo.

**How to apply:** Keep utility actions and separators independent from radial tool choices. The ruler opens the PDF geometry panel, undo/redo respect their available states, delete-selection remains disabled without a selection, and separators stay in the user's saved Floating Bar order.

Keep the file-tools reveal handle screen-anchored at the upper-left safe edge. If the Floating Bar occupies that lane, place the handle directly below it with a clear gap; otherwise keep it directly below the workspace header. Re-measure after toolbar resize, movement, docking, and transitions.

**Why:** The user approved moving the file-tools handle below the Floating Bar when the two would otherwise overlap.

**How to apply:** Keep one screen-anchored 44px half-pill outside the Floating Bar; blend its open state into the drawer surface. Open a left-edge horizontal drawer with a narrower first stage and a wider second stage; taps cycle through both stages and closed, while horizontal pulls expand or collapse it. Start the horizontal scroll viewport beyond the handle's 56px lane so RTL overflow and scrolling never place icons beneath the arrow. Preserve every file-tool action, and place the drawer below any overlapping top-docked bar instead of reserving an empty toolbar lane.

## Floating Bar fullscreen icon

Do not show a fullscreen icon in the Floating Bar's view-controls group. Keep a noninteractive slot at the same size so the bar's other icons retain their order and positions. The workspace-header fullscreen control and the other fullscreen paths remain available.

**Why:** The user explicitly asked to remove the redundant fullscreen icon beside the Floating Bar without changing the bar's behavior, placement, or other icons.

**How to apply:** Remove only the Floating Bar view-controls fullscreen button; preserve its separator and same-size empty slot. Do not change dock state, order, sizing, scroll behavior, or the workspace-header toggle.

## Dock-position measurement

Recalculate reader occlusion after the Floating Bar finishes its dock-position transition; `ResizeObserver` reports size changes, not position-only CSS transitions.

**Why:** Measuring only when a dock style changes can capture an intermediate position, leaving the final bar overlapping PDF content.

**How to apply:** Listen for the toolbar's `transitionend` and `transitioncancel` events on `top`, `right`, `bottom`, and `left`, then measure the final reader overlap.

## Bottom reader controls overlay

The collapsible bottom reader controls float over PDF and whiteboard viewports and never reserve reader space. Preserve the three-stage collapse behavior and translucent surface; keep this separate from the Floating Bar's docked-edge inset behavior.

**Why:** The user explicitly changed the requirement: the bottom bar may overlay content but must not consume any screen area.

**How to apply:** Do not observe the bottom controls to compute reader insets or adjust fit/zoom. The separate compact Floating Bar rule still reserves only the overlap when that bar is docked to a reader edge.

In floating PDF mode, start the shared file-tools drawer closed regardless of the saved main-toolbar style. Open it only after the user taps or pulls its handle; keep the shared handle and active-file toolbar ownership intact.

**Why:** The user said the file-tools tab opens automatically for a floating file and should appear only when needed.

**How to apply:** Initialize the drawer closed for floating-window workspaces only. Do not change normal, split, fullscreen, or toolbar-style behavior.
