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
