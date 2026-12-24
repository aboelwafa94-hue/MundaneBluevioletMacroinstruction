---
name: Workspace state lifecycle
description: Split and floating readers must isolate DOM refs and wait for PDF layout before persisting view state.
---

Use separate React refs for the persistent workspace body and conditionally mounted split pane; do not alias them. Mark view state ready only after PDF geometry and restored scroll are applied. Persist a normalized page/within-page scroll anchor as well as the absolute offset: lazy page geometry can make a pixel-only offset reopen on a different page. Do not overwrite saved state from the initial empty layout.

Persist the last fullscreen choice with each document/pane view. Restore fullscreen only after that view's layout and reading anchor are ready. When restoring a fullscreen PDF, reuse its saved fit, zoom, page, and normalized in-page pan anchor instead of applying the fresh-entry defaults. Android uses soft fullscreen; web and Windows may need that layout fallback when the native fullscreen request is denied, and Windows must also synchronize the native window state.

**Why:** The user asked to reopen PDFs, PowerPoint, and whiteboards in the last viewing mode and at the last position, including fullscreen.

**How to apply:** Save both entry and exit transitions, allow explicit exit to overwrite the saved choice with normal mode, and avoid auto-entering fullscreen before document geometry is ready.

PDF fullscreen keeps every page in a continuous vertical flow and tracks the active page while scrolling. Fill uses a proportional cover scale with two-axis panning; Fit Page and Fit Width preserve page ratios, while Stretch is explicit and separate. Restore the normal workspace view on exit and retain the fullscreen zoom/pan choice when returning in the same session.

In Scroll mode, pointer dragging pans both horizontal and vertical overflow together, including when zoomed; Write mode stays dedicated to ink. Keep the free-drag page setting respected, and leave wheel/remote axis selection independent from two-axis pointer panning.

Keep the existing whiteboard entry action and page geometry/size stable when adding board presentation controls; change those only when explicitly requested.

Keep PDF and whiteboard page, zoom, fit, scroll axis, and normalized scroll anchor in separate per-document layer states. Whiteboard orientation and Stretch affect presentation geometry only; keep annotations stored in their existing document/layer/page coordinate space and map them at render/export time rather than rewriting strokes.

Before changing the whiteboard scroll axis, capture the current page-relative anchor from the old layout, apply the same page and normalized offset to the new axis, then persist the view after the new layout is applied.

**Why:** A raw vertical scroll offset does not identify the same reading position in a horizontal flow, and a stale anchor can restore another page after switching or reopening.

**How to apply:** Test vertical-to-horizontal and horizontal-to-vertical changes at a nonzero within-page offset, reload the same document, and confirm page, zoom, PDF view data, and annotations remain unchanged.

Keep split-pane zoom linking explicitly optional and separate from scroll synchronization. When zoom linking is off, each document retains its own zoom and reading anchor; when on, the active pane controls the other pane without replacing either document's saved view.

In normal PDF reading, keep Fit Page anchored to the page where the user explicitly applied it; scrolling to another page must not repeatedly change zoom. Recalculate on a new fit request or viewport/geometry change, not on passive page tracking.

**Why:** Mixed page dimensions can feed fit zoom changes back into visible-page detection, making the first page appear to jump or oscillate near a page boundary.

**How to apply:** Test a PDF with different first and second page ratios, start in Fit Page, and scroll away and back; verify page position and zoom stay stable while explicit Fit Page still uses the page where it was selected.

Dropping a second library document into a single-reader workspace should open a side-by-side split. In split/compare mode, the center divider should offer document swapping and orientation switching; swapping exchanges which document occupies each pane size, while orientation changes preserve the current ratio.

Show one shared annotation toolbar across multiple open panes. Pointer activation of a pane switches the toolbar to that document's independently saved tool, brush, color, width, eraser, preset, and quick-color state; keep toolbar placement and appearance shared.

For split-divider controls, keep the visible glyph small and high-contrast while retaining a transparent 48px touch target; use theme-aware foreground color and opposing shadow for varied document backgrounds.

Dragging the split divider to either screen edge may reduce a pane to 0%, but must keep its document mounted and the divider handle reversible. Keep divider tracking 1:1 with the pointer and stop immediately on release, with no post-release inertia. During pointer resizing, lock each pane's inner content to its starting dimensions and clip it within the moving pane so PDF layout and rendering do not run on every movement; let a collapsed pane grow normally when dragged back from 0%. On release, unlock content and fit visible side-by-side panes to width and top-and-bottom panes to page, without refitting a fully collapsed pane.

**Why:** The user wants an edge-drag to hide one file without closing it, then restore it by pulling the same divider inward. They chose immediate stopping over a glide after release, and repeated fit recalculation while dragging risks visible redraws.

**Why:** On touch web, divider controls that allow native manipulation gestures can cause the browser to cancel the active pointer drag. Using `touch-action: none` on the controls and suppressing a post-drag click only when release returns to the same button resolved the freeze, as the user confirmed.

**How to apply:** Test both orientations in RTL and LTR, drag from the handle and both overlaid buttons, verify no pointer cancellation or accidental swap/orientation click, drag each pane to 0% and restore it, verify its page/annotations survive and remain visible while restoring, confirm the divider stops at the release point, and confirm fitting runs only after release for visible PDF panes.

In a split workspace, fullscreen is shared by both panes and the bottom reader controls follow the active pane. The shared whiteboard is a separate workspace layer scoped to the current document pair, independent of either PDF's page count; each document's page view and drawing preferences remain independent.

The same PDF may occupy both split panes using one document/library ID. Keep page, zoom, fit, scroll anchor, and zoom lock isolated by pane; keep annotations and document-level drawing preferences shared by document ID. Closing one pane keeps the other view and the single library entry.

**Why:** The user compares different pages from one PDF at once and explicitly does not want a second imported copy or duplicate tab.

**How to apply:** Drag the open PDF to a split edge, navigate and zoom each pane independently, switch the active pane and confirm its toolbar state, then close either pane and reopen the layout to verify the surviving view is restored.

Put a dedicated “End split” action on the center divider. It closes only the pane opposite the active document and expands the active document to the full workspace; keep the source PDF, annotations, and saved pane positions. Flush pending annotation writes before changing the layout, and keep the action reachable when a divider has collapsed to an edge.

**Why:** The user approved ending the split from the center divider, with the document they are using kept open.

**How to apply:** In side-by-side, top-and-bottom, fullscreen, and edge-collapsed layouts, activate each pane in turn and confirm End split keeps that pane, closes only the other workspace tab, and restores its own reading position.

When the same PDF is mounted in two panes, apply annotation-update events to the receiving pane's cache even if its lazy page read has not completed yet. If that pane already has a pending write for the page, replace its pending value with the latest complete annotation list so an older queued version cannot overwrite an undo or deletion.

**Why:** A page can finish loading after its paired pane has already drawn, undone, or deleted a mark; ignoring that event leaves one pane stale.

**How to apply:** In a same-PDF split, draw in one pane and verify the other updates immediately; then undo and delete from the first pane, wait for persistence, and reopen the same library entry to confirm the final annotation state.

Keep a fullscreen toggle visible at the upper-right in normal and fullscreen views, using the same compact icon treatment with an expanded touch target. In normal view, dock the floating toolbar just below the workspace header rather than leaving a large top gap.

When the optional Floating Bar view/navigation group is enabled, keep page navigation, zoom, fit, and its fullscreen shortcut inside the horizontally scrollable bar; hide matching top-left toolbar items but retain the persistent upper-right fullscreen toggle.

**Why:** Unmounting a conditional child clears a shared ref and disabled floating-window dragging; persisting too early stored a zero scroll position. Absolute offsets can also drift when page sizes are discovered lazily and reconstructed on reopen.

**Why:** The user asked to preserve how the whiteboard opens and its current size while extending its controls.

Whiteboard paper size, orientation, and template are presentation settings. Keep source PDF bytes and annotation coordinates unchanged; A4 and A3 use PDF point dimensions, while the "current dimensions" choice follows the source page. Draw ruled, grid, divider, and margin guides only on the whiteboard background, beneath ink, and use the same paper/template choices when exporting.

**Why:** The user explicitly requested ready-made page sizes and writing/comparison layouts without modifying the PDF or saved comments.

**How to apply:** Recalculate whiteboard fit and guide spacing when size or orientation changes. Verify app defaults, per-file overrides, reset-to-app-defaults, light/dark/custom board backgrounds, and export dimensions without changing PDF-page behavior.

**Why:** The user wants whiteboard navigation independent from PDF reading state while retaining the original editable annotations and source files.

**Why:** The user explicitly required aspect-ratio-safe PDF fullscreen, movable crop, and a separate opt-in Stretch mode without losing the saved reading view.

**Why:** The user wants the existing hand/Scroll mode to reposition a zoomed page in any direction, while Write mode continues to draw and never pans.

**Why:** The user chose optional zoom locking because paired documents may need independent magnification; preserving each file's saved view remains the default.

**Why:** The user asked to open both documents on file drop, swap which document occupies the larger/smaller pane, and switch between side-by-side and top/bottom layouts from the divider.

**Why:** The user wants a single toolbar to follow the pane touched by pen, finger, or mouse, while each document keeps its own annotation choices.

**Why:** The user asked for compact divider icons with a larger invisible touch area, and raised dark-mode contrast concerns.

**Why:** The user approved one fullscreen workspace, one active-pane reader bar, and one whiteboard that can cover both documents without replacing or mixing their PDF pages.

**Why:** The user asked to enter and leave fullscreen from a persistent upper-right control and to keep the floating toolbar flush near the top.

**Why:** The user approved moving top-left viewing controls into the Floating Bar scroll area to free workspace width, with one-click add/remove and no duplicate controls.

**How to apply:** When changing split/floating layout or per-document view persistence, test mode changes and reload after scrolling; confirm the same page and within-page position return, and floating-window drag behavior remains intact. For PDF fullscreen, scroll through multiple portrait, landscape, long, and rotated pages; verify the active page indicator, Fill/Fit Page/Fit Width, explicit Stretch, pan, cursor-anchored zoom, recenter, annotations, and page navigation. Keep zoom linking separate from scroll synchronization: when linked, test that the active pane controls the other; when unlinked, confirm each document keeps its own zoom and anchor. With scroll sync enabled, compare normalized progress rather than pixel offsets across PDFs with different zoom or geometry. New page overlays should initialize inside the visible intersection of the page and workspace viewport, not at document center, which can be off-screen at high zoom. For whiteboard settings work, verify the existing entry action and page dimensions are unchanged, and check that changing orientation or display mode does not rewrite stored annotation coordinates.

**How to apply:** In split mode, verify fullscreen covers both panes and the reader controls track pointer activation without overwriting each file's saved page, zoom, or tools. Open and close the shared whiteboard from either pane; confirm the same board remains visible across the pair, its marks stay outside the PDFs, and each document returns to its own reading position.
