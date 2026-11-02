# Windows desktop packaging

## Current status

The project now has a Tauri v2 desktop shell and an NSIS Windows installer configuration. The Replit preview remains a browser prototype; a Windows installer has **not** yet been built or tested on a Windows machine.

The desktop build loads Vite's bundled `dist/public` assets. PDF.js, its worker, fonts, and application code are packaged locally. The frontend does not call a remote API or require the API-server artifact to open and annotate PDFs.

## Build the Windows setup executable

### Recommended: GitHub Actions (no local Rust setup)

The project includes `.github/workflows/build-windows-installer.yml`. This workspace currently has no GitHub remote or authorized GitHub connection, so this workflow exists only in the local Replit project until you connect/export it.

One-time setup: connect GitHub to Replit, then link or export this project to a GitHub repository and push the workflow file to that repository's default branch. This does not create a repository automatically.

After that:

1. Open the repository's **Actions** tab.
2. Select **Build Windows installer**, then choose **Run workflow**.
3. Open the completed run and download **Abu-El-Wafa-Studio-Windows-Setup** from its Artifacts section.

The downloadable artifact is retained for 14 days. This workflow builds an installer artifact only; it does not create a GitHub Release or publish the installer publicly.

### Build locally on Windows

If GitHub Actions is not connected, build on a supported Windows 11 machine. Install Node.js, pnpm, Rust 1.90 or newer, and the Windows C++ build tools required by Tauri. Then, from the workspace root, run:

```powershell
powershell -ExecutionPolicy Bypass -File artifacts/abu-el-wafa/scripts/build-windows.ps1
```

The script builds an x64 NSIS `*-setup.exe`. Tauri is configured to embed the WebView2 **offline installer** in the setup executable (about 127 MB extra), so installation does not need internet access even if WebView2 is missing. The build machine may need internet access to download that runtime while creating the installer. The generated installer is unsigned; Windows may show a SmartScreen warning.

The build output is under `artifacts/abu-el-wafa/src-tauri/target/` and is intentionally excluded from Git and deployment bundles.

## Moving the existing browser library

The browser preview and installed app have separate storage origins. Existing PDFs, notes, annotations, folders, and preferences will not appear in the installed app automatically.

Before switching, use **Settings Center → Data & Backup → Export local backup** in the browser preview. After installing the desktop app, use **Import local backup** there. The backup contains the original PDF bytes and annotations, so keep a second copy of the backup until import is confirmed.

## Release verification still required

Before calling an installer release-ready, test it on Windows with networking disabled:

- Install and launch from the NSIS setup executable.
- Import a local PDF, annotate it, close and reopen the app, and confirm the document and marks remain.
- Import a browser backup and verify PDFs, folders, annotations, and preferences.
- Test calculator keyboard input, TACT Scroll/Write, Air Mouse shortcuts, fullscreen controls, and file export.
- Measure opening time and memory use on the target Core i5 3rd-generation / 8 GB PC.

Do not treat a successful Vite build or a Tauri scaffold as proof that the Windows installer and offline runtime have passed these checks.
