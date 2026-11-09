---
name: Tauri Windows installer downloads
description: Reliable, checksum-verified provisioning of NSIS tools in Windows Actions.
---

**Rule:** Don't let Tauri fetch NSIS assets directly during the Windows workflow; stage the local tools cache with official, hash-verified files and retain licensing notices for bundled plugins.

**Why:** Windows Actions repeatedly returned HTTP 504 for NSIS 3.13 and Tauri's NSIS plugin release assets despite retries. The official NSIS mirror matched Tauri's pinned archive hash, while the plugin was more reliable as a verified build input.

**How to apply:** When updating Tauri or NSIS, re-check the expected versions, checksums, file layout, and licenses. Verify a Windows runner uses the staged cache rather than making those external release downloads.
