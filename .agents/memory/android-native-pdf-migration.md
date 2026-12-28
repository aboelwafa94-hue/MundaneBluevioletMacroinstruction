---
name: Android native PDF migration
description: Staged migration from the Android WebView PDF renderer to a native Android viewer.
---

Keep the existing WebView PDF reader available until the Android-native replacement is complete. The migration is Android-only; web and Windows behavior must stay unchanged.

Stage 1 is view, scroll, and zoom, with an APK built for device testing. Stage 2 adds stylus writing while retaining and displaying annotations already stored by the app. Stage 3 moves the remaining PDF tools. Keep each stage isolated so the existing reader remains a usable fallback and rollback path.

For the native stage-one viewer, draw only cached page bitmaps from the UI thread; keep PdfRenderer and rasterization on one background worker. Remove queued work for pages that leave the visible-plus-neighbor window and discard an in-flight result if its page is no longer wanted. On zoom, keep drawing the last cached bitmap while requesting higher resolution. Do not manually recycle a bitmap after caching or drawing it: Android's render thread may retain it in a submitted display list, so drop the app's reference and let GC reclaim it.

**Why:** the user approved a gradual native-renderer migration to improve Android responsiveness without disrupting current users or losing saved annotations.

**Why:** scrolling must remain independent of PDF raster time, and recycling an image before Android finishes the submitted frame can cause blank or corrupted pages.

**How to apply:** gate the native viewer to Android, avoid changing or replacing the local annotation store, and do not retire the WebView path until the user validates the native implementation through the remaining stages.

**How to apply:** keep UI-owned cache/rendering state separate from the worker-owned PdfRenderer, and preserve cached images across interaction while higher-quality replacements are generated.
