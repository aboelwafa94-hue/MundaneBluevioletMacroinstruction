---
name: Annotation eraser safety
description: Safety rules for erasing PDF annotations and exporting annotated copies.
---

Never edit or replace source PDF bytes when erasing annotations or exporting a marked-up copy. Page clearing must affect only that page's annotation records; document-wide clearing must have a recoverable local snapshot and behave as one undoable action. Exported PDFs are separate files.

**Why:** The user's PDFs, existing marks, and reading progress are primary data and must remain intact through annotation maintenance.

**How to apply:** Keep eraser operations confined to annotation records, retain page-level recovery, and export from rendered pages into a new local file.
