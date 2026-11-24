---
name: Local sticker library storage
description: Reusable stickers must stay local, portable, and independent from document cleanup.
---

The sticker catalog and image bytes are reusable local assets, not document attachments. Keep them available offline and transferable between Windows and Android. Clearing or deleting document data must not remove library content. Preserve image originals separately from processed copies, and keep crop edits non-destructive when stickers are inserted into PDFs or whiteboards. Favorites, last-used timestamps, and group names/icons/order are library metadata and should travel with full and group ZIP exports.

**Why:** the user wants to reuse and transfer stickers without losing original images, useful categories, or group organization, and without changing source documents.

**How to apply:** changes to cleanup, backups, import/export, or image insertion must preserve the catalog, originals, edited images, crop metadata, favorites, recency, and group metadata. Do not add cloud storage or a database schema migration without approval.
