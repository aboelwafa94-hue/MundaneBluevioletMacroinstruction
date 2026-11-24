---
name: Settings sidebar state
description: Preserve the user's manual sidebar expansion choice while navigating settings.
---

Selecting a settings group or an item within it must not change the overall sidebar width. The user owns expanded/collapsed state; navigation may open the selected group's item list but must not collapse or expand the sidebar automatically.

**Why:** The user needs to browse categories while keeping the sidebar open and must be the one who chooses when it collapses.

**How to apply:** Keep sidebar-width updates in the explicit expand/collapse controls and persistence logic only. Do not call the sidebar-width setter from group or item selection handlers.
