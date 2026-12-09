---
name: Local advice library storage
description: Keep editable advice and its images offline, portable, and safe across app updates.
---

Store the editable advice catalog in the existing local `aew:` preference storage and image bytes in the existing IndexedDB blob store. Initialize the starter advice only when no catalog exists; never overwrite a user's catalog during an app update. Preserve the catalog when resetting settings or clearing document files.

**Why:** the full local backup already exports `aew:` preferences and IndexedDB blobs, so this keeps the advice library portable between Windows and Android without a schema migration or risking existing document data.

**How to apply:** when changing advice records or cleanup flows, keep individual advice export/import and full-backup round trips working, and do not delete advice image blobs as part of document-only cleanup.

Keep inspiration display as an in-app overlay, not a browser/native fullscreen transition, and track recent selections locally so random suggestions avoid immediate repeats. Persist the optional floating trigger's position as normalized screen coordinates.

**Why:** the presenter must be able to show advice without changing the active PDF/whiteboard state, while the floating control should adapt to each device's screen.

**How to apply:** keep opening and closing the inspiration view independent of document navigation, and test recent-choice and position normalization when changing its display controls. The startup notice may have a configurable auto-hide timer, but that timer must never close the separate student presentation.
