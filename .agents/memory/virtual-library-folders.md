---
name: Virtual library folders
description: Preserve source documents and per-document state when organizing the local educational library.
---

Library folders are virtual organization metadata. Creating, renaming, nesting, moving, or deleting a folder must not copy or delete PDF bytes, annotations, or document reading state. Moving a document changes only its folder assignment; deleting a folder reparents its direct documents and child folders one level up.

**Why:** the user explicitly wants folder organization without changing original file access or losing annotations and workspace state.

**How to apply:** keep PDF blobs, annotations, and per-document view state keyed independently of folder placement; always confirm folder deletion and explain that contents are retained.
