# Windows desktop preparation

This version is a browser-based development prototype, not a Windows EXE.

## Product constraints

- Arabic-first, RTL educational PDF annotation workspace.
- Target machine: Intel Core i5 third generation, 8 GB RAM, Windows 11.
- No accounts, cloud synchronization, analytics, remote APIs, or server-side document storage.
- Keep document bytes and annotations on the device.
- Bundle PDF rendering code, its worker, fonts, and all other runtime resources. Do not replace these with CDN URLs.

## Local data

Browser storage belongs to the browser profile and the application's origin. Clearing site data or using a different browser, origin, or private session can remove or hide the library. Local storage is not a backup.

An installed desktop wrapper has its own origin and profile. Existing preview data will not automatically migrate to it. Plan an explicit local export/import workflow before distributing a desktop build.

## Future Tauri wrapper

1. Build the existing frontend into static assets and configure Tauri to load those assets, not a hosted URL.
2. Keep PDF rendering and calculator logic on the client. No API server is needed for document handling.
3. Add native file dialogs and a storage adapter if filesystem-backed document persistence is needed. Keep that adapter separate from the UI and preserve existing IndexedDB data during migration.
4. Grant the minimum filesystem permissions required; avoid broad shell or network capabilities.
5. Review the production content security policy for the bundled PDF worker and fonts.
6. Package and sign a Windows installer on a supported Windows build environment.
7. Verify a cold start with networking disabled, PDF import, annotation recovery after restart, calculator keyboard input, and recovery from storage failures.
8. Measure memory and interaction latency on the target PC. Limit active PDF pages and canvas resolution rather than pre-rendering every page.

Do not describe the development preview as a fully offline-installed application. A static desktop build can be made independent of a hosted server; that packaging and its Windows verification are separate work.

## Presentation input verification on Windows

Use the actual wireless air-mouse remote for final hardware checks. A remote button is assignable only when Windows and the browser deliver a keyboard event for it. Buttons reserved by Windows, device firmware, or the browser may not be capturable. A browser test can verify dispatch and saved bindings, not whether the physical remote exposes each button.

Verify the local shortcut capture panel, media buttons that the remote actually reports, pointer tracking at the display's scaling factor, and controls while full-screen. Laser/spotlight motion must remain transient and must never be serialized into PDF or whiteboard annotation records.
