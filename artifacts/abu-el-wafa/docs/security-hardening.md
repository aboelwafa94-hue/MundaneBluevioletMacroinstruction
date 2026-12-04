# Security hardening notes

Status of the local-data security checklist, as implemented on `instinct-fixes`.
Everything here is local to the device: the app has no accounts, no cloud
backend, and no remote API. The only network surface is LAN sync.

## 1. Backup encryption (optional, opt-in)

- Plain export is unchanged: `abu-el-wafa-local-backup`, `version: 1`, same
  fields, same file name, same import path. Backups written by older builds
  import exactly as before.
- Opt-in encryption wraps the same JSON text in a versioned envelope:
  `abu-el-wafa-encrypted-backup`, `version: 1`, `content: abu-el-wafa-local-backup`,
  `cipher: AES-256-GCM`, `kdf: PBKDF2/SHA-256` with 310,000 iterations and a
  16-byte random salt, 12-byte random IV.
- Import detects the envelope, asks for the passphrase, decrypts, and then runs
  the identical validation and restore path. A wrong passphrase or a tampered
  payload aborts before anything is written.
- The passphrase is never stored. Losing it means the file cannot be opened.

## 2. Audit log (additive, separate storage)

- Stored in its own IndexedDB database (`abu-el-wafa-audit`). The library
  schema is untouched and no migration runs.
- Survives "erase library"; never written into a backup file.
- Records: backup export (plain and encrypted), backup import, failed import,
  library erase, document delete, document restore, trash purge/empty, device
  pairing approval, device revocation. Best-effort: a logging failure never
  fails the action it records.
- Capped at 500 entries; Settings > Data shows the latest 20 with download and
  clear.

## 3. Undo for deletes (additive, migration-free)

- Deleting a document first snapshots its record, original bytes and
  annotations into a separate `abu-el-wafa-trash` database, then removes it from
  the library.
- Keeps the newest 20 documents (250 MB cap). Restore writes the same record,
  bytes and annotations back through the normal `db.ts` paths and refuses to
  overwrite a document whose id exists again.
- Erasing the library also empties the trash. If trash storage is unavailable
  the delete behaves exactly as it did before this feature.

## 4. zod advisory

`zod@3.25.76` was declared in the app but never imported by any app source
file, so it never reached the shipped bundle. The advisory is only fixed in
zod 4, while the shared server libraries (`lib/db` through `drizzle-zod@0.8`,
`lib/api-zod`) require zod 3. The app-side declaration was removed; migrating
the server libraries to zod 4 is a separate change on the Replit side.

## 5. Android CSP

Confirmed, no change needed. `src-tauri/tauri.conf.json` sets
`app.security.csp`; Tauri merges platform config files into the base config
with JSON Merge Patch (RFC 7396), and `tauri.android.conf.json` only overrides
`bundle.fileAssociations`, so the same CSP applies to Android builds.
Reference: <https://v2.tauri.app/develop/configuration-files/>.

Current policy: `default-src 'self' http://tauri.localhost; script-src 'self'
'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self'
http://tauri.localhost data: blob:; font-src 'self' http://tauri.localhost
data:; connect-src 'self' ipc: http://ipc.localhost http://tauri.localhost
blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self';
form-action 'self'`.

## 6. Sync token expiry (proposed, not shipped)

LAN sync peers hold a random 256-bit bearer token (stored as a SHA-256 hash on
the receiving side). Tokens currently never expire.

Expiry is not shipped yet because any expiry that rejects a live peer forces a
surprise re-pairing, and this environment has no Rust toolchain to compile and
test `src-tauri` changes. Proposed design, to ship behind a build that verifies
it:

- Per-device `expires_at`, off by default, enabled from the device list.
- Sliding renewal on use: once a token is older than half its lifetime the
  server returns a rotated token in a response header, the client persists it,
  and the previous token stays valid for a 7-day grace window so an offline
  device never breaks.
- Expired tokens are rejected with a clear "re-pair this device" message, and
  the device stays listed so re-pairing is one tap.
