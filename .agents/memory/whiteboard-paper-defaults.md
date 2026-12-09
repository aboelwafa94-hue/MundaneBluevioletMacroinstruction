---
name: Whiteboard paper defaults
description: Product rules for new-board defaults, custom sizing, and existing annotation preservation.
---

Treat application-level whiteboard settings as defaults for boards created afterward; keep each existing board's captured defaults stable. Applying a size change to an existing board must be an explicit per-board action with confirmation. Preserve its annotations and keep board appearance separate from PDF pages and ink colors.

**Why:** the user specifically wants new-board defaults without unexpected changes to active or previously opened boards, and wants resizing to be safe for existing writing.

**How to apply:** when changing whiteboard defaults, snapshot them for newly created boards. For an existing board, apply dimensions only after the user confirms and never rewrite its annotation objects or source PDF.
