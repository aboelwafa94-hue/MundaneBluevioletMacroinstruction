---
name: Android signing key safety
description: Keep signing credentials out of candidate branches and distinguish debug APKs from upgrade-compatible releases.
---

Never copy Android signing key files from an upstream branch into an integration candidate or source pull request. Keep release signing credentials outside Git; use disposable debug signing for test builds. A debug-signed APK may not update an installation signed with a different key.

**Why:** Branch integration can accidentally republish a keystore blob, and changing signing keys breaks in-place installation upgrades.

**How to apply:** Before pushing native integration branches, verify signing files are not tracked. For an upgrade-compatible release, use the protected release-signing flow rather than a new debug key.
