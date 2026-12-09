---
name: Radial laser migration
description: Preserve the user's laser shortcut choice across the one-time settings migration.
---

When loading legacy collapsed-radial settings without the laser shortcut, add it during the first migration and save the new settings revision. After that revision is saved, removing the laser must remain effective through toolbar-style changes and app reopening.

**Why:** A legacy default should be upgraded once, but must not override a user's later explicit choice.

**How to apply:** When changing radial settings or their schema, seed a legacy preference, verify the laser is added once, remove it, then change toolbar style and reopen before confirming it stays removed.
