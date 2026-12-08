Source: https://github.com/mozilla/pdf.js/releases/tag/v6.5.438
Title: Release v6.5.438 · mozilla/pdf.js · GitHub
Fetched: 2026-12-08T15:39:58.011Z

[Skip to content](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438#start-of-content)

You signed in with another tab or window. [Reload](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438) to refresh your session.You signed out in another tab or window. [Reload](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438) to refresh your session.You switched accounts on another tab or window. [Reload](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438) to refresh your session.Dismiss alert

{{ message }}

# v6.5.438

[Latest](https://github.com/mozilla/pdf.js/releases/latest)

[Latest](https://github.com/mozilla/pdf.js/releases/latest)

Compare

# Choose a tag to compare

## Sorry, something went wrong.

Filter

Loading

## Sorry, something went wrong.

### Uh oh!

There was an error while loading. [Please reload this page](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438).

## No results found

[View all tags](https://github.com/mozilla/pdf.js/tags)

![@timvandermeij](https://avatars.githubusercontent.com/u/1993262?s=40&v=4)[timvandermeij](https://github.com/timvandermeij)

released this

Nov 1
01 Nov 18:15


·
[376 commits](https://github.com/mozilla/pdf.js/compare/v6.5.438...master)
to master
since this release


[v6.5.438](https://github.com/mozilla/pdf.js/tree/v6.5.438)

[`0a41533`](https://github.com/mozilla/pdf.js/commit/0a4153349dc473ba950fc17941c5ca7eda43c1de)

This commit was created on GitHub.com and signed with GitHub’s **verified signature**.


GPG key ID: B5690EEEBB952194

Verified
on Oct 31, 2026, 05:49 PM

[Learn about vigilant mode](https://docs.github.com/github/authenticating-to-github/displaying-verification-statuses-for-all-of-your-commits).


This release contains improvements for accessibility, annotation editing, annotation rendering, font conversion, image conversion, performance, scripting, tiling pattern rendering and the viewer.

## Changes since v6.4.299

- Bump the stable version in `pdfjs.config` by [@timvandermeij](https://github.com/timvandermeij) in [#22066](https://github.com/mozilla/pdf.js/pull/22066)
- Fix a few edge cases when converting RGB images in `convertRGBToRGBA` and `ImageResizer` by [@calixteman](https://github.com/calixteman) in [#22046](https://github.com/mozilla/pdf.js/pull/22046)
- Directly call `Set.prototype.delete` in the `ChunkedStreamManager` code by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22065](https://github.com/mozilla/pdf.js/pull/22065)
- Don't stop at the first broken /Kids entry in `Catalog.getAllPageDicts` (issue 22011) by [@xjtu-ctgg](https://github.com/xjtu-ctgg) in [#22013](https://github.com/mozilla/pdf.js/pull/22013)
- Keep the sign of negative numbers greater than -1 in `util.printf` by [@kwy404](https://github.com/kwy404) in [#22017](https://github.com/mozilla/pdf.js/pull/22017)
- Downscale large images without a full-size RGBA buffer by [@calixteman](https://github.com/calixteman) in [#22067](https://github.com/mozilla/pdf.js/pull/22067)
- Create the `LIGATURE_TO_UNICODE` Map only once by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22068](https://github.com/mozilla/pdf.js/pull/22068)
- Replace `gulp-replace` with `transform` for the Chromium manifest by [@calixteman](https://github.com/calixteman) in [#22072](https://github.com/mozilla/pdf.js/pull/22072)
- \[api-minor\] Don't re-layout the `textLayer` on update (PR 20492 follow-up) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22045](https://github.com/mozilla/pdf.js/pull/22045)
- Bump library version to `6.5` by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22073](https://github.com/mozilla/pdf.js/pull/22073)
- Remove the explicit `gulp-cli` dependency by [@calixteman](https://github.com/calixteman) in [#22077](https://github.com/mozilla/pdf.js/pull/22077)
- Replace `ttest` with a local Welch's t-test by [@calixteman](https://github.com/calixteman) in [#22075](https://github.com/mozilla/pdf.js/pull/22075)
- Add a reference test for issue 7802 by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22074](https://github.com/mozilla/pdf.js/pull/22074)
- Replace webpack-stream with the Webpack API by [@calixteman](https://github.com/calixteman) in [#22070](https://github.com/mozilla/pdf.js/pull/22070)
- Match the whole string in the `getCharUnicodeCategory` regular expression (issue 21890) by [@Om-singhaI](https://github.com/Om-singhaI) in [#21960](https://github.com/mozilla/pdf.js/pull/21960)
- Add pull request viewer previews by [@calixteman](https://github.com/calixteman) in [#22090](https://github.com/mozilla/pdf.js/pull/22090)
- \[api-minor\] Offload canvas drawing operations to a worker by [@Aditi-1400](https://github.com/Aditi-1400) in [#21860](https://github.com/mozilla/pdf.js/pull/21860)
- Check preview deployment before posting links by [@calixteman](https://github.com/calixteman) in [#22093](https://github.com/mozilla/pdf.js/pull/22093)
- Bump source-map-js from 1.2.1 to 1.2.2 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22091](https://github.com/mozilla/pdf.js/pull/22091)
- Bump github/codeql-action/init from 4.38.1 to 4.38.2 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22084](https://github.com/mozilla/pdf.js/pull/22084)
- Bump github/codeql-action/analyze from 4.38.1 to 4.38.2 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22085](https://github.com/mozilla/pdf.js/pull/22085)
- Bump github/codeql-action/autobuild from 4.38.1 to 4.38.2 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22086](https://github.com/mozilla/pdf.js/pull/22086)
- Ensure that errors in the Optional Content won't prevent all rendering by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22082](https://github.com/mozilla/pdf.js/pull/22082)
- Replace Metalsmith with a `docs` gulp task by [@calixteman](https://github.com/calixteman) in [#22081](https://github.com/mozilla/pdf.js/pull/22081)
- Don't swallow `postMessage` errors when replying to `sendWithPromise` messages (issue 22079) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22080](https://github.com/mozilla/pdf.js/pull/22080)
- Collect renderer worker coverage by [@calixteman](https://github.com/calixteman) in [#22094](https://github.com/mozilla/pdf.js/pull/22094)
- Extract viewer preview checks and preparation into scripts by [@calixteman](https://github.com/calixteman) in [#22095](https://github.com/mozilla/pdf.js/pull/22095)
- Use CharCodeMap for font character mappings (bug 2077176) by [@calixteman](https://github.com/calixteman) in [#22092](https://github.com/mozilla/pdf.js/pull/22092)
- Ensure that the `RendererWorker` version matches the API version, and reduce the size of the _built_`pdf.renderer.mjs` file (PR 21860 follow-up) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22097](https://github.com/mozilla/pdf.js/pull/22097)
- Fix the `DOMCanvasFactory` import in the new debugger (PR 22097 follow-up) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22098](https://github.com/mozilla/pdf.js/pull/22098)
- Resolve PDF.js aliases when linting imports by [@calixteman](https://github.com/calixteman) in [#22099](https://github.com/mozilla/pdf.js/pull/22099)
- A couple of `RendererWorker` improvements (PR 21860 follow-up) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22103](https://github.com/mozilla/pdf.js/pull/22103)
- Move renderer worker support out of api.js (PR 21860 follow-up) by [@calixteman](https://github.com/calixteman) in [#22105](https://github.com/mozilla/pdf.js/pull/22105)
- Always check if `crypto.randomUUID` is available in the `getUuid` helper (issue 22107) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22108](https://github.com/mozilla/pdf.js/pull/22108)
- Split the `src/display/display_utils.js` file into multiple ones (PR 21860 follow-up) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22101](https://github.com/mozilla/pdf.js/pull/22101)
- Reduce duplication in the `type1FontGlyphMapping` function by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22104](https://github.com/mozilla/pdf.js/pull/22104)
- Create `canvasFactory` and `filterFactory` just once in the `RendererMessageHandler` (PR 21860 follow-up) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22114](https://github.com/mozilla/pdf.js/pull/22114)
- Cache decoded page images in the worker in Firefox (PR 22105 follow-up) by [@calixteman](https://github.com/calixteman) in [#22112](https://github.com/mozilla/pdf.js/pull/22112)
- Test main-thread and worker rendering paths by [@calixteman](https://github.com/calixteman) in [#22096](https://github.com/mozilla/pdf.js/pull/22096)
- Use the main-thread pixel ratio for worker image smoothing by [@calixteman](https://github.com/calixteman) in [#22120](https://github.com/mozilla/pdf.js/pull/22120)
- Fit the Nova zoom select in the compact toolbar (bug 2075731) by [@calixteman](https://github.com/calixteman) in [#22118](https://github.com/mozilla/pdf.js/pull/22118)
- Add unit-tests for the `StatTimer.prototype.toString` method by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22109](https://github.com/mozilla/pdf.js/pull/22109)
- Add a method in `BaseCanvasFactory` for getting a no-alpha canvas context by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22116](https://github.com/mozilla/pdf.js/pull/22116)
- Update the thumbnail status label and controls together (bug 2080269) by [@calixteman](https://github.com/calixteman) in [#22119](https://github.com/mozilla/pdf.js/pull/22119)
- Keep scripting internals out of the global scope (issue 22121) by [@calixteman](https://github.com/calixteman) in [#22122](https://github.com/mozilla/pdf.js/pull/22122)
- Parse structure trees without a ParentTree by [@calixteman](https://github.com/calixteman) in [#22115](https://github.com/mozilla/pdf.js/pull/22115)
- Cache operator lists in the renderer worker (PR 21860 follow-up) by [@calixteman](https://github.com/calixteman) in [#22126](https://github.com/mozilla/pdf.js/pull/22126)
- Fix repeated `util.scand` calls (PR 21681 follow-up) by [@calixteman](https://github.com/calixteman) in [#22146](https://github.com/mozilla/pdf.js/pull/22146)
- Fix choice-field currentValueIndices (PR 12826 follow-up) by [@calixteman](https://github.com/calixteman) in [#22147](https://github.com/mozilla/pdf.js/pull/22147)
- Fix initial radio button selection (PR 12637 follow-up) by [@calixteman](https://github.com/calixteman) in [#22148](https://github.com/mozilla/pdf.js/pull/22148)
- Run OpenAction once on document open (PR [#15822](https://github.com/mozilla/pdf.js/pull/15822) follow-up) by [@calixteman](https://github.com/calixteman) in [#22149](https://github.com/mozilla/pdf.js/pull/22149)
- Ensure that Wasm-decoding of images work if multiple PDFs are parsed in parallel in one worker-thread (fixes issue 22131) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22145](https://github.com/mozilla/pdf.js/pull/22145)
- Keep Path2D caches out of nested operator lists (PR 21860 follow-up) by [@calixteman](https://github.com/calixteman) in [#22156](https://github.com/mozilla/pdf.js/pull/22156)
- Fix render completion after errors in nested operators by [@calixteman](https://github.com/calixteman) in [#22153](https://github.com/mozilla/pdf.js/pull/22153)
- Use MessageChannel to yield in the renderer worker (PR 21860 follow-up) by [@calixteman](https://github.com/calixteman) in [#22161](https://github.com/mozilla/pdf.js/pull/22161)
- Handle non-object message handler failures by [@calixteman](https://github.com/calixteman) in [#22154](https://github.com/mozilla/pdf.js/pull/22154)
- Use the canvas factory for worker frame contexts (PR 21860 follow-up) by [@calixteman](https://github.com/calixteman) in [#22157](https://github.com/mozilla/pdf.js/pull/22157)
- Use the interactive border color for the Nova zoom select (bug 2071594) by [@calixteman](https://github.com/calixteman) in [#22152](https://github.com/mozilla/pdf.js/pull/22152)
- Use Nova text color for toggled controls (bug 2071599) by [@calixteman](https://github.com/calixteman) in [#22151](https://github.com/mozilla/pdf.js/pull/22151)
- Only register the window "updatefromsandbox" listener if necessary, when using the standalone viewer-components (issue 22133) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22136](https://github.com/mozilla/pdf.js/pull/22136)
- \[Editor\] Fix saving stamps after removing alt text by [@calixteman](https://github.com/calixteman) in [#22135](https://github.com/mozilla/pdf.js/pull/22135)
- Ignore collapsed selections after pointer release by [@calixteman](https://github.com/calixteman) in [#22137](https://github.com/mozilla/pdf.js/pull/22137)
- \[Editor\] Defer signature undo until a signature is added by [@calixteman](https://github.com/calixteman) in [#22138](https://github.com/mozilla/pdf.js/pull/22138)
- Preserve page deletions when restoring page order by [@calixteman](https://github.com/calixteman) in [#22139](https://github.com/mozilla/pdf.js/pull/22139)
- Report PDF modifications to Firefox (bug 2076546) by [@calixteman](https://github.com/calixteman) in [#22162](https://github.com/mozilla/pdf.js/pull/22162)
- Handle invalid canvas sizes in worker rendering (PR 21860 follow-up) by [@calixteman](https://github.com/calixteman) in [#22155](https://github.com/mozilla/pdf.js/pull/22155)
- Fall back after renderer worker failures (PR 21860 follow-up) by [@calixteman](https://github.com/calixteman) in [#22163](https://github.com/mozilla/pdf.js/pull/22163)
- Prevent "uncaught exceptions" from the `PDFFetchStreamRangeReader` and `PDFNodeStreamRangeReader` classes (issue 22171) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22173](https://github.com/mozilla/pdf.js/pull/22173)
- Catch `getPermissions` errors in `PDFViewer.prototype.setDocument` by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22168](https://github.com/mozilla/pdf.js/pull/22168)
- Fix JPX images with subsampled components or mismatched component counts by [@calixteman](https://github.com/calixteman) in [#22169](https://github.com/mozilla/pdf.js/pull/22169)
- Fix the PostScript Wasm compiler for a mod by a constant zero by [@calixteman](https://github.com/calixteman) in [#22174](https://github.com/mozilla/pdf.js/pull/22174)
- Fix script error reporting by [@calixteman](https://github.com/calixteman) in [#22166](https://github.com/mozilla/pdf.js/pull/22166)
- Handle document destruction during a hanging range request (issue 22051) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22164](https://github.com/mozilla/pdf.js/pull/22164)
- Preserve decoded data in truncated FlateDecode streams (issue 22044) by [@calixteman](https://github.com/calixteman) in [#22182](https://github.com/mozilla/pdf.js/pull/22182)
- Load documents without waiting for renderer startup (PR 21860 follow-up) by [@calixteman](https://github.com/calixteman) in [#22167](https://github.com/mozilla/pdf.js/pull/22167)
- Ship the QuickJS license files with the sandbox by [@calixteman](https://github.com/calixteman) in [#22185](https://github.com/mozilla/pdf.js/pull/22185)
- Improve the performances of the jpx decoder and reduce its size and the jbig2 one by [@calixteman](https://github.com/calixteman) in [#22175](https://github.com/mozilla/pdf.js/pull/22175)
- Add CodSpeed performance benchmarks by [@codspeed](https://github.com/codspeed)\[bot\] in [#22187](https://github.com/mozilla/pdf.js/pull/22187)
- Fix radio button and checkbox scripting by [@calixteman](https://github.com/calixteman) in [#22160](https://github.com/mozilla/pdf.js/pull/22160)
- Don't parse inferred link-annotations if textLayer rendering was aborted (issue 22179) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22184](https://github.com/mozilla/pdf.js/pull/22184)
- Bump actions/upload-artifact from 7.0.1 to 7.0.2 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22188](https://github.com/mozilla/pdf.js/pull/22188)
- Bump actions/download-artifact from 8.0.1 to 8.0.2 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22189](https://github.com/mozilla/pdf.js/pull/22189)
- Ignore invalid scripting timer handles by [@calixteman](https://github.com/calixteman) in [#22176](https://github.com/mozilla/pdf.js/pull/22176)
- Use the original eval for PDF actions by [@calixteman](https://github.com/calixteman) in [#22177](https://github.com/mozilla/pdf.js/pull/22177)
- Simplify scripting helpers by [@calixteman](https://github.com/calixteman) in [#22181](https://github.com/mozilla/pdf.js/pull/22181)
- Avoid integer conversion traps in PostScript Wasm by [@calixteman](https://github.com/calixteman) in [#22191](https://github.com/mozilla/pdf.js/pull/22191)
- Hide the page background behind the main canvas (bug 2070624) by [@calixteman](https://github.com/calixteman) in [#22196](https://github.com/mozilla/pdf.js/pull/22196)
- Add gulp benchmark task by [@calixteman](https://github.com/calixteman) in [#22197](https://github.com/mozilla/pdf.js/pull/22197)
- l10n: Update locale files by @sync-l10n-for-pdf-js\[bot\] in [#22200](https://github.com/mozilla/pdf.js/pull/22200)
- Add scripting API regression tests by [@calixteman](https://github.com/calixteman) in [#22178](https://github.com/mozilla/pdf.js/pull/22178)
- Use a `DataView` when populating the `w` array in the `calculateMD5` function by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22201](https://github.com/mozilla/pdf.js/pull/22201)
- Use a `DataView` when populating the `w` array in the `calculateSHA256` function by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22203](https://github.com/mozilla/pdf.js/pull/22203)
- Use `DataView`s when reading/writing data in the `calculateSHA512` function by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22204](https://github.com/mozilla/pdf.js/pull/22204)
- Let Nova Tools menu rows shrink before scrolling (bug 2076522) by [@calixteman](https://github.com/calixteman) in [#22205](https://github.com/mozilla/pdf.js/pull/22205)
- Reuse existing popups when saving edited comments by [@calixteman](https://github.com/calixteman) in [#22206](https://github.com/mozilla/pdf.js/pull/22206)
- Change the `codeLenCodeMap`, used with `FlateStream`, into a Uint8Array by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22217](https://github.com/mozilla/pdf.js/pull/22217)
- Avoid unnecessary wrapping in multiline text fields (bug 2065923) by [@calixteman](https://github.com/calixteman) in [#22214](https://github.com/mozilla/pdf.js/pull/22214)
- Fix stream encryption and metadata decryption by [@calixteman](https://github.com/calixteman) in [#22216](https://github.com/mozilla/pdf.js/pull/22216)
- Use `copyWithin`, rather than a manual loop, for non-overlapping data in `FlateStream.prototype.#readBlock` by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22220](https://github.com/mozilla/pdf.js/pull/22220)
- Use `fill`, rather than a manual loop, for repeated data in `FlateStream.prototype.#readBlock` by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22221](https://github.com/mozilla/pdf.js/pull/22221)
- Add some benchmarks by [@calixteman](https://github.com/calixteman) in [#22199](https://github.com/mozilla/pdf.js/pull/22199)
- Use the renderer workers preloaded by Firefox (bug [`2079251`](https://github.com/mozilla/pdf.js/commit/207925143271df625b865664b40e283f72d9cc41)) by [@calixteman](https://github.com/calixteman) in [#22165](https://github.com/mozilla/pdf.js/pull/22165)
- Compute the table entry once in the `FlateStream.prototype.generateHuffmanTable` method by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22219](https://github.com/mozilla/pdf.js/pull/22219)
- Avoid some `String.fromCharCode` calls in the `Lexer.prototype.getString` method by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22227](https://github.com/mozilla/pdf.js/pull/22227)
- Distinguish PostScript booleans from numbers by [@calixteman](https://github.com/calixteman) in [#22226](https://github.com/mozilla/pdf.js/pull/22226)
- Serialize indirect strings when extracting pages by [@calixteman](https://github.com/calixteman) in [#22223](https://github.com/mozilla/pdf.js/pull/22223)
- Compile benchmark WebAssembly with TurboFan only by [@calixteman](https://github.com/calixteman) in [#22228](https://github.com/mozilla/pdf.js/pull/22228)
- Wait for structure trees in accessibility tests by [@calixteman](https://github.com/calixteman) in [#22222](https://github.com/mozilla/pdf.js/pull/22222)
- Avoid showing an empty canvas when worker rendering pauses by [@calixteman](https://github.com/calixteman) in [#22230](https://github.com/mozilla/pdf.js/pull/22230)
- Anchor NoRotate annotations at the top-left corner of their rect (bug 2082236) by [@calixteman](https://github.com/calixteman) in [#22195](https://github.com/mozilla/pdf.js/pull/22195)
- Don't remove a `MessageHandler` shared by multiple `BasePdfManager` instances (PR 22145 follow-up) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22186](https://github.com/mozilla/pdf.js/pull/22186)
- Skip invalid and pure XFA documents when extracting pages by [@calixteman](https://github.com/calixteman) in [#22232](https://github.com/mozilla/pdf.js/pull/22232)
- Don't compress metadata streams when writing by [@calixteman](https://github.com/calixteman) in [#22234](https://github.com/mozilla/pdf.js/pull/22234)
- Drop PDF/X and PDF/E claims from extracted document info by [@calixteman](https://github.com/calixteman) in [#22235](https://github.com/mozilla/pdf.js/pull/22235)
- Wait for the link to be visible before clicking it in presentation mode by [@calixteman](https://github.com/calixteman) in [#22233](https://github.com/mozilla/pdf.js/pull/22233)
- Test Wasm fetching after page extraction (PR 22186) by [@calixteman](https://github.com/calixteman) in [#22237](https://github.com/mozilla/pdf.js/pull/22237)
- Update `actions/setup-node` to version 7.1.0 by [@timvandermeij](https://github.com/timvandermeij) in [#22239](https://github.com/mozilla/pdf.js/pull/22239)
- Update dependencies to the most recent versions by [@timvandermeij](https://github.com/timvandermeij) in [#22238](https://github.com/mozilla/pdf.js/pull/22238)
- Tweak the `copyWithin` threshold in `FlateStream.prototype.#readBlock` (PR 22220 follow-up) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22240](https://github.com/mozilla/pdf.js/pull/22240)
- Wait for the WillSave actions to run before saving by [@calixteman](https://github.com/calixteman) in [#22241](https://github.com/mozilla/pdf.js/pull/22241)
- Bound the work and recursion depth of PostScript Type 4 compilation by [@calixteman](https://github.com/calixteman) in [#22231](https://github.com/mozilla/pdf.js/pull/22231)
- Support XRef stream offsets larger than 2 GiB by [@buondevid](https://github.com/buondevid) in [#22172](https://github.com/mozilla/pdf.js/pull/22172)
- Compile benchmark JavaScript with Sparkplug on first call by [@calixteman](https://github.com/calixteman) in [#22245](https://github.com/mozilla/pdf.js/pull/22245)
- Release discarded canvases by [@calixteman](https://github.com/calixteman) in [#22248](https://github.com/mozilla/pdf.js/pull/22248)
- Use the `toHexDigit` parser-helper in the `Type1Parser` code by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22253](https://github.com/mozilla/pdf.js/pull/22253)
- Deflate small streams synchronously by [@nicolo-ribaudo](https://github.com/nicolo-ribaudo) in [#22273](https://github.com/mozilla/pdf.js/pull/22273)
- Simplify the `Parser.prototype.findASCII85DecodeInlineStreamEnd` method by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22274](https://github.com/mozilla/pdf.js/pull/22274)
- Reset the alpha of colored Type3 glyphs in the glyph's graphics state by [@calixteman](https://github.com/calixteman) in [#22282](https://github.com/mozilla/pdf.js/pull/22282)
- Start directly drawn tiling pattern cells from the initial graphics state by [@calixteman](https://github.com/calixteman) in [#22283](https://github.com/mozilla/pdf.js/pull/22283)
- Bound format 12 cmap expansion by [@calixteman](https://github.com/calixteman) in [#22255](https://github.com/mozilla/pdf.js/pull/22255)
- Add a `Util` helper for creating a Uint8Array identity-map with 256 elements by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22236](https://github.com/mozilla/pdf.js/pull/22236)
- Reset the alpha of colored Type3 glyphs in their operator list by [@calixteman](https://github.com/calixteman) in [#22284](https://github.com/mozilla/pdf.js/pull/22284)
- Speed up asyncGetBytesFromDecompressionStream by [@calixteman](https://github.com/calixteman) in [#22276](https://github.com/mozilla/pdf.js/pull/22276)
- Render the existing page in the issue10491-partial reftest by [@calixteman](https://github.com/calixteman) in [#22287](https://github.com/mozilla/pdf.js/pull/22287)
- Keep pending clip and fill-rule state out of pattern tiles by [@calixteman](https://github.com/calixteman) in [#22286](https://github.com/mozilla/pdf.js/pull/22286)
- Fix Type3 text advances by [@calixteman](https://github.com/calixteman) in [#22285](https://github.com/mozilla/pdf.js/pull/22285)
- Use `TypedArray.prototype.set` in the `meshPackData` function by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22250](https://github.com/mozilla/pdf.js/pull/22250)
- Avoid five-argument Math.min/max calls in Util.axialAlignedBoundingBox by [@calixteman](https://github.com/calixteman) in [#22290](https://github.com/mozilla/pdf.js/pull/22290)
- Use the font bbox to extend the head table bounds (bug 1888084) by [@calixteman](https://github.com/calixteman) in [#22298](https://github.com/mozilla/pdf.js/pull/22298)
- Use codspeed macro runners for running the perf benchmarks by [@calixteman](https://github.com/calixteman) in [#22302](https://github.com/mozilla/pdf.js/pull/22302)
- Bump markdown-it from 14.3.2 to 14.3.3 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22292](https://github.com/mozilla/pdf.js/pull/22292)
- Bump @vitest/mocker and vitest by [@dependabot](https://github.com/dependabot)\[bot\] in [#22293](https://github.com/mozilla/pdf.js/pull/22293)
- Bump actions/create-github-app-token from 3.2.0 to 3.3.0 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22269](https://github.com/mozilla/pdf.js/pull/22269)
- Bump github/codeql-action/init from 4.38.2 to 4.38.3 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22268](https://github.com/mozilla/pdf.js/pull/22268)
- Bump github/codeql-action/autobuild from 4.38.2 to 4.38.3 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22267](https://github.com/mozilla/pdf.js/pull/22267)
- Bump github/codeql-action/analyze from 4.38.2 to 4.38.3 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22266](https://github.com/mozilla/pdf.js/pull/22266)
- Fall back to the Identity crypt filter without a /CF dictionary by [@calixteman](https://github.com/calixteman) in [#22249](https://github.com/mozilla/pdf.js/pull/22249)
- Use Canvas for toggled controls on LinkText in forced-colors mode (bug 2083002) by [@calixteman](https://github.com/calixteman) in [#22281](https://github.com/mozilla/pdf.js/pull/22281)
- Avoid loops when initializing data in the `calculateMD5`, `calculateSHA256`, and `calculateSHA512` functions by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22301](https://github.com/mozilla/pdf.js/pull/22301)
- Include the final NFKC range when searching by [@calixteman](https://github.com/calixteman) in [#22297](https://github.com/mozilla/pdf.js/pull/22297)
- l10n: Update locale files by @sync-l10n-for-pdf-js\[bot\] in [#22305](https://github.com/mozilla/pdf.js/pull/22305)
- Set walltime mode in codspeed by [@calixteman](https://github.com/calixteman) in [#22311](https://github.com/mozilla/pdf.js/pull/22311)
- Bound CFF and Type1 charstring work by [@calixteman](https://github.com/calixteman) in [#22303](https://github.com/mozilla/pdf.js/pull/22303)
- Limit whitespace backtracking in find by [@calixteman](https://github.com/calixteman) in [#22314](https://github.com/mozilla/pdf.js/pull/22314)
- Ignore the search terms reduced to nothing in a multiple term search by [@calixteman](https://github.com/calixteman) in [#22316](https://github.com/mozilla/pdf.js/pull/22316)
- Keep fullscreen inside the browser window in the Firefox integration tests by [@calixteman](https://github.com/calixteman) in [#22318](https://github.com/mozilla/pdf.js/pull/22318)
- Avoid quadratic autolinking on pages with many links by [@calixteman](https://github.com/calixteman) in [#22319](https://github.com/mozilla/pdf.js/pull/22319)
- Rewrite comment in autolinker by [@calixteman](https://github.com/calixteman) in [#22322](https://github.com/mozilla/pdf.js/pull/22322)
- Use `Array.prototype.fill` more in the `src/core/bidi.js` code by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22312](https://github.com/mozilla/pdf.js/pull/22312)
- Use fixed V8 hash and random seeds in the benchmarks by [@calixteman](https://github.com/calixteman) in [#22323](https://github.com/mozilla/pdf.js/pull/22323)
- Render glyph 0 in full CFF fonts by [@calixteman](https://github.com/calixteman) in [#22326](https://github.com/mozilla/pdf.js/pull/22326)
- Reuse shared CFF Private DICTs and Subrs by [@calixteman](https://github.com/calixteman) in [#22324](https://github.com/mozilla/pdf.js/pull/22324)
- Skip unnecessary parsing in `Autolinker.processLinks` by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22327](https://github.com/mozilla/pdf.js/pull/22327)
- Apply annotation changes when extracting pages by [@calixteman](https://github.com/calixteman) in [#22252](https://github.com/mozilla/pdf.js/pull/22252)
- Improve the find bar integration tests by [@timvandermeij](https://github.com/timvandermeij) in [#22069](https://github.com/mozilla/pdf.js/pull/22069)
- Upgrade Vitest to version 5 by [@timvandermeij](https://github.com/timvandermeij) in [#22242](https://github.com/mozilla/pdf.js/pull/22242)
- Update `getTextContent` to use `getReader` instead by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22329](https://github.com/mozilla/pdf.js/pull/22329)
- Remove extra operands from CFF stack-clearing operators by [@calixteman](https://github.com/calixteman) in [#22328](https://github.com/mozilla/pdf.js/pull/22328)
- Update dependencies to the most recent versions by [@timvandermeij](https://github.com/timvandermeij) in [#22330](https://github.com/mozilla/pdf.js/pull/22330)
- \[Editor\] Smooth ink strokes with a sliding time window by [@calixteman](https://github.com/calixteman) in [#22304](https://github.com/mozilla/pdf.js/pull/22304)
- Use Python 3.15 in the GitHub workflows by [@timvandermeij](https://github.com/timvandermeij) in [#22331](https://github.com/mozilla/pdf.js/pull/22331)
- \[JS\] Hide implementation details in the scripting sandbox by [@calixteman](https://github.com/calixteman) in [#21081](https://github.com/mozilla/pdf.js/pull/21081)
- Add a `PDFDocument` helper method for creating a `Page` instance by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22332](https://github.com/mozilla/pdf.js/pull/22332)
- Rotate fallback glyphs in non-embedded vertical fonts by [@calixteman](https://github.com/calixteman) in [#22334](https://github.com/mozilla/pdf.js/pull/22334)
- Avoid more unused code in the _built_`pdf.renderer.mjs` file (PR 22101 follow-up) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22337](https://github.com/mozilla/pdf.js/pull/22337)
- Skip more unnecessary parsing when parsing inferred links (PR 22327 follow-up) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22336](https://github.com/mozilla/pdf.js/pull/22336)
- Wait for the link annotations to be injected in the autolinker integration tests by [@calixteman](https://github.com/calixteman) in [#22340](https://github.com/mozilla/pdf.js/pull/22340)
- Use the `Util.pointBoundingBox` helper in the `meshUpdateBounds` function by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22299](https://github.com/mozilla/pdf.js/pull/22299)
- Keep tiling patterns aligned on scaled fallback glyphs by [@calixteman](https://github.com/calixteman) in [#22333](https://github.com/mozilla/pdf.js/pull/22333)
- \[GeckoView\] Style the signature editor and keep existing annotations non-editable (bug 2068989) by [@calixteman](https://github.com/calixteman) in [#22247](https://github.com/mozilla/pdf.js/pull/22247)
- Shorten the `calculationOrderIds` getter a little bit by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22344](https://github.com/mozilla/pdf.js/pull/22344)
- Only set the `Glyph.prototype.originalCharCode` property when debugging by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22350](https://github.com/mozilla/pdf.js/pull/22350)
- Avoid an infinite loop when parsing a truncated format 1 CFF charset by [@calixteman](https://github.com/calixteman) in [#22357](https://github.com/mozilla/pdf.js/pull/22357)
- Hide Nova toolbar items at wider breakpoints (bug 2084084) by [@calixteman](https://github.com/calixteman) in [#22356](https://github.com/mozilla/pdf.js/pull/22356)
- Bump github/codeql-action/autobuild from 4.38.3 to 4.39.0 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22353](https://github.com/mozilla/pdf.js/pull/22353)
- Bump github/codeql-action/analyze from 4.38.3 to 4.39.0 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22352](https://github.com/mozilla/pdf.js/pull/22352)
- Bump github/codeql-action/init from 4.38.3 to 4.39.0 by [@dependabot](https://github.com/dependabot)\[bot\] in [#22351](https://github.com/mozilla/pdf.js/pull/22351)
- Align tiling patterns on rotated fallback glyphs by [@calixteman](https://github.com/calixteman) in [#22343](https://github.com/mozilla/pdf.js/pull/22343)
- Only wait for WebGPU after receiving mesh patterns (bug 2086057) by [@calixteman](https://github.com/calixteman) in [#22358](https://github.com/mozilla/pdf.js/pull/22358)
- Don't wait for WebGPU during document loading (bug 2086057) by [@calixteman](https://github.com/calixteman) in [#22361](https://github.com/mozilla/pdf.js/pull/22361)
- Advance the position in the PostScript `Lexer` on invalid operators/numbers (bug 2086012) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22365](https://github.com/mozilla/pdf.js/pull/22365)
- Reduce duplication in the PostScript `Lexer.prototype.next` method by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22377](https://github.com/mozilla/pdf.js/pull/22377)
- Fix the vertical offset of text selections in Firefox by [@calixteman](https://github.com/calixteman) in [#22360](https://github.com/mozilla/pdf.js/pull/22360)
- Pause translation when changing scroll/spread modes in the viewer by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22382](https://github.com/mozilla/pdf.js/pull/22382)
- Prevent errors when extracting textContent with zero initial font size (issue 22381) by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22384](https://github.com/mozilla/pdf.js/pull/22384)
- Decode small Flate streams through asyncGetBytes (bug 2086217) by [@calixteman](https://github.com/calixteman) in [#22385](https://github.com/mozilla/pdf.js/pull/22385)
- l10n: Update locale files by @sync-l10n-for-pdf-js\[bot\] in [#22395](https://github.com/mozilla/pdf.js/pull/22395)
- Add PDFs for the Talos rendering corpus by [@calixteman](https://github.com/calixteman) in [#22363](https://github.com/mozilla/pdf.js/pull/22363)
- Lazily create a single `DOMSVGFactory` for all annotationLayers by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22408](https://github.com/mozilla/pdf.js/pull/22408)
- Regenerate button appearances for NeedAppearances (bug 2084610) by [@calixteman](https://github.com/calixteman) in [#22386](https://github.com/mozilla/pdf.js/pull/22386)
- Handle truncated RGB data in convertRGBToRGBA by [@calixteman](https://github.com/calixteman) in [#22402](https://github.com/mozilla/pdf.js/pull/22402)
- Inline the `AnnotationLayerBuilder.prototype.#initAnnotationLayer` method by [@Snuffleupagus](https://github.com/Snuffleupagus) in [#22409](https://github.com/mozilla/pdf.js/pull/22409)
- Discard the state of a corrupt XRef table/stream before parsing the next one by [@andrewfader](https://github.com/andrewfader) in [#22375](https://github.com/mozilla/pdf.js/pull/22375)
- Prevent unhandled rejections when cancelling an errored stream reader by [@andrewfader](https://github.com/andrewfader) in [#22371](https://github.com/mozilla/pdf.js/pull/22371)

### Contributors

- [![@andrewfader](https://avatars.githubusercontent.com/u/565924?s=64&v=4)](https://github.com/andrewfader)
- [![@timvandermeij](https://avatars.githubusercontent.com/u/1993262?s=64&v=4)](https://github.com/timvandermeij)
- [![@Snuffleupagus](https://avatars.githubusercontent.com/u/2692120?s=64&v=4)](https://github.com/Snuffleupagus)
- [![@calixteman](https://avatars.githubusercontent.com/u/5641725?s=64&v=4)](https://github.com/calixteman)
- [![@nicolo-ribaudo](https://avatars.githubusercontent.com/u/7000710?s=64&v=4)](https://github.com/nicolo-ribaudo)
- [![@dependabot](https://avatars.githubusercontent.com/u/27347476?s=64&v=4)](https://github.com/dependabot)
- [![@buondevid](https://avatars.githubusercontent.com/u/36935593?s=64&v=4)](https://github.com/buondevid)
- [![@Aditi-1400](https://avatars.githubusercontent.com/u/62544124?s=64&v=4)](https://github.com/Aditi-1400)
- [![@kwy404](https://avatars.githubusercontent.com/u/64209066?s=64&v=4)](https://github.com/kwy404)
- [![@xjtu-ctgg](https://avatars.githubusercontent.com/u/76393514?s=64&v=4)](https://github.com/xjtu-ctgg)
- [![@codspeed](https://avatars.githubusercontent.com/u/86448905?s=64&v=4)](https://github.com/codspeed)
- [![@Om-singhaI](https://avatars.githubusercontent.com/u/91667160?s=64&v=4)](https://github.com/Om-singhaI)

andrewfader, timvandermeij, and 10 other contributors


Assets4

- [pdfjs-6.5.438-dist.zip](https://github.com/mozilla/pdf.js/releases/download/v6.5.438/pdfjs-6.5.438-dist.zip)



sha256:fcbe9ba21d9911843e3502adc178a7f549a524a4055f887bedc942e5490c6ba1



6.24 MBNov 12026-11-01T18:07:28Z

- [pdfjs-6.5.438-legacy-dist.zip](https://github.com/mozilla/pdf.js/releases/download/v6.5.438/pdfjs-6.5.438-legacy-dist.zip)



sha256:55138aa33b5f1f6f68809895338b947f395f344eb6381d424b2420d6daa6a844



6.59 MBNov 12026-11-01T18:07:29Z

- [Source code (zip)](https://github.com/mozilla/pdf.js/archive/refs/tags/v6.5.438.zip)

Oct 312026-10-31T21:49:42Z

- [Source code (tar.gz)](https://github.com/mozilla/pdf.js/archive/refs/tags/v6.5.438.tar.gz)

Oct 312026-10-31T21:49:42Z


👍6xplosionmind, Gitoffthelawn, m3thom, RihitoIzutsu, andreasrosdal, and HI-Choi-git reacted with thumbs up emoji❤️3Gitoffthelawn, RihitoIzutsu, and andreasrosdal reacted with heart emoji🚀1abanoubha reacted with rocket emoji👀3xplosionmind, minhtd19196, and andreasrosdal reacted with eyes emoji

All reactions

- 👍6 reactions
- ❤️3 reactions
- 🚀1 reaction
- 👀3 reactions

8 people reacted

You can’t perform that action at this time.