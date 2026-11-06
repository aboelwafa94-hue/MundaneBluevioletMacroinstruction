---
name: IndexedDB across rollbacks
description: Prevent older app builds from failing against a newer persisted browser database.
---

Open the app's existing IndexedDB database without requesting a fixed older version. For a new database, keep creating the required baseline stores during `onupgradeneeded`; for an existing database, use its current version and leave extra stores intact.

**Why:** a code rollback does not roll back IndexedDB stored in the user's browser. Requesting version 1 when the existing database is version 2 throws `VersionError` and blocks library access.

**How to apply:** when changing local schema or recovery code, never delete/reset user storage to resolve a version mismatch. Test by pre-creating a higher-version database with documents, blobs, folders, annotations, and an extra store, then confirm the older app opens it and preserves all records.
