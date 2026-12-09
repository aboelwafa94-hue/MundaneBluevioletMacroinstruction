---
name: Native build approval
description: The user's approval rule for producing Android APKs and Windows installers in this project.
---

Do not build Android APKs or Windows installers unless the user explicitly asks for that build.

**Why:** The user asked not to rebuild versions without explicit approval.

**How to apply:** Code review, tests, type checks, and web builds may proceed as needed; do not run `android:build`, `desktop:windows:build`, or dispatch a Windows build workflow unless the user requests a native build.
