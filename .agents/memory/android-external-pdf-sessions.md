---
name: Android external PDF sessions
description: Product rule for opening shared PDFs in an independent Android app task.
---

When the user opens a PDF from Telegram or another Android app, open it in its own app task/session. Keep the already-open Abu El Wafa Studio task and its current document available and unchanged; both tasks must be resumable independently.

**Why:** The user explicitly chose two separate working sessions so the normal app and the shared PDF can stay open at the same time.

**How to apply:** Keep external-file routing, Android task identity, and workspace restoration isolated from the regular app task. The local document library and imported PDF data may remain shared.
