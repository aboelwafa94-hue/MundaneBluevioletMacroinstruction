---
name: Subagent merge verification
description: Distinguish a lost local change from one already integrated by a delegated merge.
---

After a delegated change, verify important earlier edits by checking the current source and whether the file is tracked before concluding they disappeared based only on `git status` or a narrowed `git diff`.

**Why:** A delegated merge can integrate earlier work into the current base, making it disappear from the working-tree diff while remaining present and tracked.

**How to apply:** If a previous edit seems missing after delegation, search the source and inspect the relevant `HEAD` version first; restore only if the behavior or code is actually absent.
