---
name: Radial tool settings access
description: Use a repeat tap on an active radial tool as an alternative path to its settings.
---

For a radial entry that has settings, the first tap selects the tool and a later tap on the already-selected tool opens its settings. Keep the small visible arrow as a discoverable direct route. Do not use a timed double-click.

**Why:** The user approved the repeat-tap behavior to make settings easier to reach with the TACT stylus while preserving a clear direct affordance.

**How to apply:** When handling a radial entry with an `option`, open its settings only if it is already active; otherwise select it normally. Preserve the toolbar's existing auto-close preference.

On Huawei Radial's first arc, a repeat tap opens the active tool's settings without revealing the second arc. Keep slot changes free of staggered icon entrances; suppress hover motion and tooltips during radial gestures.

**Why:** The user wants direct access to active-tool settings from the compact arc and a clean, uninterrupted swipe without icons popping or tooltips covering them.

**How to apply:** Keep the first-level radial visible while its settings panel is open. Suppress swipe-time motion and tooltip content during drag, then restore it after the gesture.

Anchor tool settings near the control that opened them and flip/clamp them within the viewport instead of pinning them to a distant screen edge.

**Why:** A far-edge settings sheet separates the controls from the selected pen or tool and is harder to follow while teaching.

**How to apply:** Use the trigger's live screen position, keep the panel's header visible, and scroll only its contents when the panel is tall.

Huawei Radial offers stacked same-side arcs and the original opposing-side arcs. Keep the stacked arrangement as the default for new settings; if an older saved presentation has no arrangement value, retain its opposing layout. Keep the existing first-arc → second-arc → closed tap cycle and swipe behavior.

**Why:** The user approved both arrangements and asked to preserve the earlier layout as an option rather than remove it.

**How to apply:** Store the selected arrangement in toolbar presentation settings. Place the second stacked arc toward the screen interior so it remains usable near top and bottom docks.

Keep the open Huawei Radial tool arc and fixed-control arc independently positionable around the same center. Preserve internal swiping in the tool arc to reveal hidden entries; changing arc placement must not change swipe semantics.

**Why:** The user wants to tune each arc's placement separately while retaining the established swipe-to-reveal behavior.

**How to apply:** Persist bounded horizontal and vertical offsets per arc in toolbar presentation settings, and apply the same offset to each arc's controls and track.

Each Huawei Radial arc has its own configurable item list and continuous swipe position. Swiping one arc must not move the other, and closing/reopening the arcs must restore each arc's last saved scroll position. Keep icon spacing even within each arc.

**Why:** The user wants to control which icons appear on each arc and use the two arcs as independent tool lists.

**How to apply:** Persist each list and its fractional scroll offset separately in toolbar presentation settings; clamp an offset when its list changes, and do not reset the other arc's list or position.

Huawei Radial pinning has three modes: automatic (default), keep the first arc, or keep both arcs. In pinned modes, choosing a tool must not auto-collapse below the saved level; manual center taps can still change or close the menu.

**Why:** The user asked to choose whether zero, one, or both arcs remain open while preserving internal swipe navigation.

**How to apply:** Normalize missing or invalid values to automatic, persist the mode with toolbar presentation settings, and keep pin behavior separate from the gesture that scrolls hidden tools.

Radial swipes should follow pointer movement continuously through fractional positions in both compact and expanded arcs. Open and close the arcs as whole layers; do not stagger individual icons, and honor reduced-motion preferences.

**Why:** The user asked for smooth, uninterrupted scrolling and polished arc transitions without steps or visual popping.

**How to apply:** Keep fractional swipe offsets in the rendered positions, make vertical icon motion follow the finger (accounting for reversed angle order in the opposed tool arc), reserve easing for opening and closing, suppress incidental hover motion during gestures, and remove transitions when reduced motion is enabled.

The opening ripple must use colors that contrast with the selected toolbar theme: deep petrol with restrained gold on light surfaces, and luminous aqua with warm gold on dark surfaces.

**Why:** The user specifically asked how the effect would remain visible in the light theme.

**How to apply:** Scope ripple colors to the toolbar theme, use app theme tokens when toolbar theme is automatic, and keep the ripple transparent and pointer-inert.

Use one saved arc-opening animation choice for both arcs: Ripple by default, with Expand, Accordion, Slide, Spring, Fade, and None as alternatives. Keep the previews and animations lightweight and honor reduced-motion preferences.

**Why:** The user chose a shared setting for both arcs and asked for a broader gallery of familiar opening and closing effects.

**How to apply:** Normalize missing or invalid saved values to Ripple; changing the selection should immediately update both arcs.

Compact Huawei Radial by reducing orbit radii, not by shrinking tool buttons or icons. Keep the center fixed through closed, first-arc, and second-arc states. If a configured side handle actually overlaps the collapsed edge radial, raise the radial above it and nudge the collapsed control inward only enough to clear the handle before touch; anchor opening to that displayed center and never shift it after contact or while dragging. Retain the selected facing side for floating placements so a state transition cannot shift the center.

**Why:** The user chose radius-only compaction and emphasized that both arcs and the center must stay visually consistent and aligned with touch, while also requiring the Huawei radial and side handle to remain independently usable when they overlap.

**How to apply:** Preserve button dimensions and per-arc scrolling; calculate open-drag positions in viewport coordinates and persist the selected side with the floating toolbar position. Include the closed surface's transform-origin offset when mapping its scaled center to open geometry, and use that same rendered center in drag metrics. Keep the central surface at a visible 48px in every state: compensate for the closed radial's parent scale around the center, or render the center outside the scaled layer. Keep both the outer toolbar and its inner radial surface expanded through the closing animation, with the center control explicitly at the canvas midpoint. Capture the actual center's screen point before state changes, then correct any measured residual offset after layout; clear that correction on drag or viewport resize. For side-handle conflicts, compare the actual control and handle hit rectangles and apply a pre-touch-only inward offset.

Target six simultaneously visible tools on each Huawei arc, using the compact shortcut-sized faces with tighter even spacing and no overlapping touch targets. Keep additional tools reachable by swiping; reduce the visible count only when the viewport cannot safely fit six.

**Why:** The user explicitly chose six icons per arc, the shortcut icon size as the reference, and reduced spacing without overlap.

**How to apply:** Fit each arc using center-to-center chord distance for its radius, keep both arc lists and scroll positions independent, and avoid enlarging the radial footprint to add capacity.

Apply at most one measured center correction per captured touch anchor. A screen-edge clamp can make part of the correction impossible; feeding that residual back into the same layout effect can create an infinite React update loop.

**Why:** Opening the web radial near a side edge triggered repeated center updates and an error boundary instead of showing the arcs.

**How to apply:** Reset the one-correction guard only when capturing a new anchor, and clear the correction on drag or viewport resize. Do not recursively retry the residual from the prior clamped layout.

When both Huawei arcs are open, transparent full-canvas arc layers must not block taps on the other arc; only actual icon/settings buttons should capture pointer input. Keep the six-icon layout and keep Modern 3D's selected icon and one-pixel gold marker inside the existing 36px touch target.

**Why:** The user reported that the second arc made first-arc tools difficult to select and that the active gold outline crowded the neighboring arc.

**How to apply:** Let empty arc-layer regions pass pointer events through, explicitly enable pointer events on each arc's real controls, and verify taps on both arcs with the second arc open. Preserve the 36px hit target; reduce only the Modern 3D selected art and its ring, and keep the center anchored through opening and closing both arcs.

In Huawei Radial, show tool-name tooltips only for mouse input. Hide them for touch and pen interaction while retaining each control's accessible name.

**Why:** The user reported that labels appearing while touching the radial tools made selection confusing.

**How to apply:** Track pointer type on the radial surface and render its tool and options tooltip only while the current pointer is a mouse; keep `aria-label` values on every control.
