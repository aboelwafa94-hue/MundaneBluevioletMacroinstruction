---
name: Annotation eraser safety
description: Safety rules for clearing annotations across PDFs, notes, presentations, and exporting annotated copies.
---

Never edit or replace source document bytes when clearing annotations or exporting a marked-up copy. Current-page clearing affects only the active page and layer. PDF-wide clearing affects only PDF page annotations, not the whiteboard. Notes and presentations clear their page and whiteboard annotation layers. Full-document clearing must keep a recoverable local snapshot and behave as one undoable action. Exported PDFs are separate files.

**Why:** The user's source documents, existing marks, and reading progress are primary data and must remain intact through annotation maintenance.

**How to apply:** Keep eraser operations confined to annotation records in every document type, retain page-level recovery, and export from rendered pages into a new local file.
