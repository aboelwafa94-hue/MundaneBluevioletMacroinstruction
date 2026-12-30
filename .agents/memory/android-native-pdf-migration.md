---
name: Android native PDF migration
description: Staged migration from the Android WebView PDF renderer to a native Android viewer.
---

Keep the existing WebView PDF reader available until the Android-native replacement is complete. The migration is Android-only; web and Windows behavior must stay unchanged.

Stage 1 is view, scroll, and zoom, with an APK built for device testing. Stage 2 adds stylus writing while retaining and displaying annotations already stored by the app. Stage 3 moves the remaining PDF tools. Keep each stage isolated so the existing reader remains a usable fallback and rollback path.

The target is the official, permanent Android-native PDF reader, replacing PDF.js on Android after all features are moved and verified. Do not count per-tool WebView fallback routing as parity; implement and verify the missing behavior in the native path before retiring the legacy viewer. The old reader is only a migration fallback until native parity is tested.

For workspace parity, keep the React WebView shell mounted and place a native PDF viewport over each active PDF pane instead of navigating to `NativePdfReaderActivity` as the normal reader route. Send pane bounds and discrete commands only; keep scroll frames and stylus samples native.

For the native stage-one viewer, draw only cached page bitmaps from the UI thread; keep PdfRenderer and rasterization on one background worker. Remove queued work for pages that leave the visible-plus-neighbor window and discard an in-flight result if its page is no longer wanted. On zoom, keep drawing the last cached bitmap while requesting higher resolution. Do not manually recycle a bitmap after caching or drawing it: Android's render thread may retain it in a submitted display list, so drop the app's reference and let GC reclaim it.

**Why:** the user approved a gradual native-renderer migration to improve Android responsiveness without disrupting current users or losing saved annotations.

**Why:** the user clarified that the completed Android app must permanently replace the WebView PDF reader; temporary per-tool routing does not meet that goal.

**Why:** reusing the React shell keeps tabs, split panes, library, whiteboard, and existing controls available while native rendering and input stay off the JavaScript frame path.

**Why:** scrolling must remain independent of PDF raster time, and recycling an image before Android finishes the submitted frame can cause blank or corrupted pages.

All tool and annotation coordinates must use one canonical PDF page coordinate system. Rotation, fit mode, zoom, scroll, and split-pane placement are presentation transforms; never save screen or overlay coordinates.

**Why:** the user requires annotations and tools to stay aligned when the native viewport is layered over the React workspace, especially during zoom, rotation, and split-screen layout.

**How to apply:** gate the native viewer to Android, avoid changing or replacing the local annotation store, and do not retire the WebView path until the user validates the native implementation through the remaining stages.

**How to apply:** port each missing Android tool into the native viewport and keep its canonical annotation format; do not solve native gaps by switching only that tool back to PDF.js.

**How to apply:** attach native views to the Android activity above the WebView using measured pane bounds; validate touch routing, clipping, z-order, and lifecycle on device before treating any pane mode as transferred.

**How to apply:** keep UI-owned cache/rendering state separate from the worker-owned PdfRenderer, and preserve cached images across interaction while higher-quality replacements are generated.

**How to apply:** convert pointer positions into canonical PDF points before saving; apply the same reversible display transform to page pixels, annotation rendering, selection, and tool geometry.

Every migrated feature needs all three release gates before it can be called complete: native implementation exists, automated tests pass, and real behavior passes on the MatePad 12X. Compilation alone is not behavioral verification. Android-native operations must not silently route to PDF.js; keep the whole-reader legacy switch explicit only while parity work remains.

**Why:** The user set these three checks as the acceptance standard and explicitly rejected visually equivalent PDF.js fallback for functions assigned to the native reader.

**How to apply:** Record code, automated-test, and MatePad evidence separately in `PARITY.md`; keep a feature `ناقصة` until each gate has evidence. Port the operation into the native view before removing any React/PDF.js compatibility path that currently owns its gestures.
