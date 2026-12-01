# Scientific Browser and 3D models: first-run device checklist

Nothing below has been run. Rust and Kotlin were never compiled when this was written.

## Windows (Tauri/WebView2)
1. Build compiles (CI). If `add_child` or the `unstable` feature fails, stop and report.
2. Library > المجسمات > المتصفح العلمي opens a separate window; the PDF reader window keeps its page, zoom and annotations.
3. Open 3 tabs, switch, close one, back/forward/refresh/home work; 9th tab is refused.
4. Negative IPC test: open any external site in a tab and run in its devtools-less console via a bookmarklet-style address `javascript:` (blocked) or a test page that calls `window.__TAURI_INTERNALS__.invoke('browser_open')` and `invoke('plugin:fs|read_file')`. Expected: denied. Any success means STOP, security failure.
5. Open http://localhost, 192.168.x.x, file:// in the URL bar: refused.
6. Direct .glb link: approval prompt appears; decline stores nothing; approve stages the file; library imports only after the import dialog.
7. Non-glb download (zip, exe): refused with a message.
8. Close browser window, reopen library: staged file still offered; app exit removes staging folder.
9. Cookies/logins gone after closing the window (incognito).
10. i5 3rd-gen: open the 13 MB plant cell model, rotate 60 seconds, check frame rate and RAM in Task Manager.

## Android
1. Library > المجسمات > المتصفح العلمي opens a separate screen. Back button goes back in the page, then returns to the app on the same screen.
2. Return to a book in the PDF reader: same page, zoom, annotations.
3. Direct https .glb link: dialog, then toast; the app screen offers the import dialog on return.
4. http:// download, zip: refused.
5. Pages calling `AewSciBrowser` in the console: must be undefined in the browser screen.
6. Touch rotate, pinch zoom, two-finger pan, pen rotate; fullscreen button.
7. Airplane mode: saved model opens and rotates.
