---
name: Visual customization scope
description: User-approved boundaries for app theme wallpapers and icon refinements.
---

Keep custom theme wallpapers local to this device and show them only on the library and settings surfaces, never on PDF pages, the whiteboard, or annotation layers. App palette changes may recolor interface chrome and optionally the calculator, but must not alter document, whiteboard-paper, ink, or annotation colors. Refine icons across the app without changing their actions, placement, or sizing; keep visual changes easy to reverse. The floating pen/hand mode switch uses the user's full circular image pairs, selecting the light or dark pair from the app theme.

Treat the user's uploaded startup portrait as the primary opening image, and keep it replaceable and adjustable after saving.

**Why:** The user approved personal theme images and an app-wide icon refresh, while explicitly asking to preserve the established document and whiteboard experience and retain the option to roll back visual changes. They also supplied separate circular hand/pen images for each app theme, asked to keep interface palette colors independent from document and annotation colors, and wants the uploaded startup image to be the main image they can edit later.

**How to apply:** For future theme or icon work, keep the customization behind library/settings surfaces, keep light and dark wallpaper choices separate, and avoid touching PDF/whiteboard rendering, annotation data, or control behavior. Do not repurpose shared paper/ink tokens for app palettes. Keep the mode switch's existing size, position, drag handling, and mode mapping when updating its artwork. Preserve the primary startup image's local storage and in-app replacement/positioning controls.
