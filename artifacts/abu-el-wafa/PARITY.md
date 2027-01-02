# Android native PDF reader parity

## Audit scope and status rules

This inventory compares the current React workspace/PDF reader with the isolated
Android `NativePdfReaderActivity`, embedded `NativePdfWorkspaceOverlay`, and
`NativePdfReaderView`.

| Status | Meaning |
| --- | --- |
| `منقولة` | Implemented in the native path and verified by automated checks and Android device testing. |
| `ناقصة` | Missing, partial, or not yet verified on an Android device. |
| `لا يمكن` | A confirmed platform/runtime constraint prevents the feature; include the evidence. |

No feature is marked `منقولة` in this initial audit. The current native activity
contains partial implementations, but this environment has no connected Android
device (`adb` is not installed), so device behavior has not been verified.
No feature is currently proven `لا يمكن`.

## Completion gate and Android fallback rule

A feature can be marked `منقولة` only after all three checks pass:

1. Native Android implementation exists.
2. Its automated tests pass.
3. Its actual behavior passes on a MatePad 12X.

Keep a feature `ناقصة` if any check is missing. Compilation is not a substitute
for behavioral tests. Record each level's evidence separately before changing
the status.

Android PDF workspaces now expose the native reader only. The legacy reader's
implementation remains in the project as a recovery path, but its switch is
hidden while parity is incomplete; it has not been deleted. When an Android
native viewport owns a PDF pane, do not render a React/PDF.js page underneath
it or use PDF.js as a fallback. React presenter controls may still overlay the
native page; their complete native interaction parity remains unverified.

## Next implementation order

1. **Fullscreen and auto-hide:** native immersive system-bar behavior is now
   wired to the Android fullscreen state; verify the transient-bar swipe,
   fullscreen controls, and return behavior on MatePad 12X.
2. **Handwriting to text:** Android now exposes a toolbar action for selected
   native ink, runs local recognition, and opens a native review dialog before
   writing the existing canonical text annotation while keeping source strokes
   restorable. Verify the end-to-end route and real Arabic/English/mixed samples
   on MatePad 12X before closing this item.
3. **Whiteboard tools:** the current tools, pages, and settings remain React
   features, not native PDF-viewer tools. Check native viewport visibility,
   pointer routing, and mini-board interactions on Android; port only behavior
   that the native PDF overlay actually blocks or that must own PDF points.
4. **Brush Studio:** verify native size, opacity, smoothing, stabilization, and
   the actual differences among brush presets on MatePad 12X. A visible settings
   panel alone is not parity.
5. **Teacher crop on Android:** the user reports the crop is correct on MatePad.
   Confirm the specific inside/outside pixel, alignment, stylus, and finger cases
   before closing the remaining crop checks.
6. **Smart shape recognition:** the first native recognizer now covers lines,
   circles/ellipses, axis-aligned rectangles, triangles, closed polygons, and
   exact right angles. Extend missing recognition types and test pen input,
   preview, undo, redo, and restoration on MatePad.
7. **Mini Map:** show the full page, mark the current viewport, and let the
   user jump directly to any page region in the native view.
8. **Tabs, split panes, and floating PDFs:** test multiple documents, split
   modes, tab dragging/reordering, floating-window interaction, and stylus
   input while the native viewport bounds and z-order change.

Keep each item `ناقصة` until its code, automated tests, and MatePad test all pass.

## Architecture assessment

**Reuse is feasible as a prototype, not yet verified as a production design.**
Keep the React `Workspace` mounted in the existing Tauri WebView for its
toolbars, document tabs, library, whiteboard, split/compare layouts, and floating
windows. Attach native PDF viewport views to the Android activity's content
overlay, with one view per visible PDF pane. Each native view can own
`PdfRenderer`, cached page images, scrolling, zoom, and stylus input. Send
document bytes and annotation snapshots when opening a pane; send discrete
commands and completed annotation journal records; do not send every scroll
frame or pen sample through JavaScript.

The embedded-host batches add `NativePdfWorkspaceOverlay` above the existing
WebView and give each React PDF pane a stable viewport key. The Web shell stays
mounted; the native view receives the local PDF and initial annotation
snapshot, then receives discrete bounds, z-order, tool, page, and zoom commands.
The isolated `NativePdfReaderActivity` remains available as a fallback path.
This is source- and compile-verified only; it has not been exercised on Android
hardware.

On Android, the workspace attaches the native reader automatically when a PDF
is ready; opening a library PDF does not depend on a separate preview/try action.
The old-reader switch is hidden in both the workspace and fullscreen controls.
The existing React/PDF.js implementation remains in source for recovery and for
Web/Windows, but the Android PDF workspace does not display its page canvas as a
fallback if the native viewport is delayed or fails to attach. Automated source
tests cover this routing; Android attachment and back-to-library behavior still
require device verification.

### Prototype risks to measure

- Overlay bounds can drift or be clipped while split dividers, floating windows,
  fullscreen controls, system insets, or screen orientation change.
- Z-order and Android touch dispatch must keep React controls clickable while
  the native viewport owns page gestures; pen writing and finger scrolling must
  not compete with WebView pointer handlers. Floating-window order is passed to
  the overlay but remains unverified on hardware.
- The native view covers the page rectangle above the WebView. Shared workspace
  chrome remains mounted. Ruler, protractor, compass, teacher region selection,
  and translator/OCR region gestures now originate in the native view. Teacher
  crop images now rasterize from `PdfRenderer` on the native worker and return
  to the existing React whiteboard flow; this source path still needs hardware
  verification. Android digital-text extraction uses the local native parser,
  and OCR receives a region image rendered by `PdfRenderer`. Mini-board
  placement and presenter overlays still need native gestures.
  A temporary PDF.js path does not count as parity; the Android release target is
  the native reader.
- A native viewport can scroll and render independently, but React page labels,
  saved view anchors, fit settings, rotation, and synchronized split-pane
  controls need a well-defined low-frequency state contract.
- Multiple panes multiply PDF descriptors, render workers, page caches, and
  annotation image caches; memory limits must hold on the target tablet.
- Annotation snapshots and journal updates must remain atomic and canonical in
  IndexedDB. Pending native journal records must merge before a later viewport
  snapshot; switching reader paths must not lose edits or create duplicates.
- Whiteboard mode must remove or cover PDF overlays without obscuring React
  ink, menus, or floating tools.
- The native PDF overlay is above WebView content, so a React review dialog
  cannot be assumed to appear over a selected native page. Handwriting review
  must use an Android-visible path without revealing PDF.js as a fallback.

The next implementation batches must test the embedded viewport on a physical
Android device, then address reader state, layer ordering, and missing React
tools. Until those checks pass, the architecture remains `ناقصة`.

## Feature inventory

### PDF viewing, navigation, and state

| Feature | Existing React workspace | Current Android native path | Status | Evidence / missing verification |
| --- | --- | --- | --- | --- |
| Open a local library PDF | Opens document by library ID | Native is the default and attaches automatically when the workspace PDF is ready; there is no separate preview/try button | `ناقصة` | Entry and preference source tests pass; no device test |
| Return to library from the native workspace | Workspace header back button | Flushes pane state and the native annotation journal before navigating to the library | `ناقصة` | Source regression test passes; Android device/back-button behavior is not verified |
| Open a PDF shared from Android | React can import incoming URIs into the library | Native Android activity accepts `ACTION_SEND` and `ACTION_VIEW` for `application/pdf`; it streams the URI into app-private storage and launches `NativePdfReaderActivity` without asking React to open the document. Native share-session annotations are stored beside the PDF snapshot and restored when the same URI and file contents are shared again. This opens an isolated native session; it does not import the PDF into the React library. | `ناقصة` | Both actions pass the native intent unit test, Kotlin compile/unit checks, and Android test-source compilation in [run 108](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53284969029). APK building was skipped. Share-provider behavior, large PDFs, reopen behavior, annotation persistence, and MatePad interaction still need device testing. |
| Display every PDF page | PDF.js page slots, lazy raster rendering | `PdfRenderer` worker and visible-page bitmap cache; Android suppresses the React `PdfCanvas` while the native viewport is attaching or active and sends chunked native page dimensions to workspace layout | `ناقصة` | Page-geometry collector tests, focused native-reader tests, and full typecheck passed; Kotlin checks for the native-only routing batch are running in [run 95](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53166891629). PDF.js remains in source for Web/Windows and recovery; Android display/performance still need MatePad verification |
| Recover from visible-page raster failures | Existing reader retries its page rendering path | Native retries a failed visible-page raster at most twice with backoff; it stops retrying pages that leave the visible request set | `ناقصة` | Source regression checks and typecheck pass; Kotlin checks are running in [run 95](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53166891629). Failure injection and MatePad reproduction remain untested |
| Continuous page scrolling | React scroll container, cached preview/full-quality scheduling | One native view scrolls a vertical page stack | `ناقصة` | Native view uses `OverScroller`; page geometry parity not checked |
| Finger drag and fling | Existing Android PDF touch route | Native touch handler scrolls and flings | `ناقصة` | No target-tablet touch/velocity test |
| Pinch zoom and zoom buttons | React zoom state, fit controls, pinch anchoring | React zoom controls route to native; settled pinch zoom and zoom-lock state update React; native viewport uses the same page transform | `ناقصة` | Source and transform tests exist; pinch-anchor parity and split-pane zoom behavior still need device verification |
| Page label and previous/next | Workspace page state and controls | React page controls target the native viewport; native page changes update React page state | `ناقصة` | Source path added; no device test or saved-state comparison |
| Page-number jump and scrubber | React page input and scrubber | React controls stay visible and route page jumps to the native view | `ناقصة` | Routing is source-verified; no device test |
| Mini Map page overview | A page-number scrubber exists; no dedicated full-page mini map was found in the current workspace | Native overlay reuses the active page's cached bitmap, draws the viewport polygon, and maps tap/drag navigation through canonical PDF points; it does not invoke `PdfRenderer` on the UI thread | `ناقصة` | Canonical transform tests for 0/90/180/270 degrees passed Kotlin CI on `d5bea34`; map rendering, tap/drag feel, and MatePad 12X behavior remain unverified |
| Fit width/page/fill/stretch and custom fit modes | Per-document page settings | React width/page/fill/stretch commands update native scale; fill uses the larger viewport scale while stretch scales each axis independently | `ناقصة` | Transform and canonical-point unit tests exist; visual alignment and saved settings still need device verification |
| Per-page rotation and mixed page geometry | Page settings and page-flow geometry | Native per-page rotation settings feed the reversible PDF-point transform and page dimensions | `ناقصة` | Quarter-turn mapping has unit coverage; mixed-size page layout and drawing alignment still need device verification |
| Book/flip reading mode | PDF book mode, page-turn gestures, and React curl animation | Native single-page layout, PDF-point annotation mapping, RTL edge swipe detection, and native page-sweep transition; no PDF.js page rendering is used | `ناقصة` | Kotlin unit tests cover RTL/LTR direction, invalid swipes, sweep progress, and canonical point alignment; React-to-native mode routing has a source regression test. The native sweep is not the original 3D curl, and MatePad 12X behavior is not verified |
| Text selection, copy, search, and OCR | PDF text layer, selection UI, OCR tools | Android native selection extracts digital text locally; scanned regions rasterize from `PdfRenderer` and use the bundled local Tesseract engine; four-corner tilted OCR selections are rectified in the native rasterizer | `ناقصة` | Kotlin tests and instrumentation-test compilation cover canonical corner retention and image rectification; OCR result accuracy, copy/search parity, and MatePad behavior remain unverified. A separate Android text-order test failed in [run 114](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53333403895): extracted Arabic words were reversed; this is not part of PDF export. |
| Translation and dictionary lookup | Reader selection and local dictionary panels | Android native digital-text extraction feeds the existing local dictionary and translation panel | `ناقصة` | Native text and OCR image routing are implemented but need Android device verification and Arabic sample checks |
| Persist and restore page, zoom, scroll anchor | Per-document and per-layer React state | Native sends a normalized top-visible page anchor after scroll settles; next native viewport starts from the saved anchor | `ناقصة` | Close/reopen, orientation, and exact page alignment need device testing |
| Fullscreen reader controls and auto-hide | React reader and workspace fullscreen controls; compact floating toolbar can auto-collapse | Fullscreen state now reaches Android's native system-bar controller; fullscreen hides status and navigation bars and Android can reveal them transiently by swipe; React reader controls remain in the WebView shell | `ناقصة` | Source regression test added; immersive behavior, toolbar hit areas, and return from transient bars still need MatePad testing |
| PDF page export and annotated PDF export | Existing PDF export flow | Android uses the native page-scope picker, `PdfRenderer`, and `NativePdfAnnotationRenderer`; it writes a separate flattened copy, applies the native per-page rotation, and merges pending journal upserts/deletes into the export snapshot without acknowledging or changing the saved records | `ناقصة` | All 4 `NativePdfExportTest` instrumentation cases passed on an API 36 x86_64 emulator in [run 115](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53335384958); Kotlin/JVM checks, Android test-source compilation, TypeScript typecheck/focused tests, and ARM64 APK build passed. Test coverage includes blank pages, pen/text/shape/image marks (Arabic annotation glyphs checked for visibility), mixed page sizes, 90/180/270-degree rotation, journal edits across re-export, page count, and source-byte integrity. GitHub Artifact [android-apk-115](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53335384958) (ID `18481811667`) contains the ARM64 APK. MatePad visual output, true Arabic shaping/font fidelity, very large PDFs, and Mini Whiteboard placement/export still need device validation. Output is intentionally flattened, so exported marks are not editable objects. |

### Workspace navigation and document management

| Feature | Existing React workspace | Current Android native path | Status | Evidence / missing verification |
| --- | --- | --- | --- | --- |
| Multiple open-document tabs | `openIds` and workspace tab bar | React tab bar remains visible above the native viewport; each opened PDF pane receives a separate native viewport and viewport cache target | `ناقصة` | Test several PDFs, switching and closing tabs, and dragging tabs to reorder; verify each reading state, memory use, and pen target on MatePad 12X |
| Switch/close tabs while preserving each view | Pane view state and tab actions | Page, zoom, and normalized scroll anchor flow into React per-pane state and back on attach | `ناقصة` | Tab switching and exact restore are not device-tested |
| Single, split, and compare layouts | React workspace modes | Separate native viewports attach per React pane; page and annotation bitmap cache targets are recalculated when the number of open native panes changes | `ناقصة` | Unit tests cover the per-pane allocation and workspace target; test split entry/exit, side-by-side and top/bottom modes, divider resizing, pane focus, memory, and pen input without PDF.js fallback on MatePad 12X |
| Split orientation, divider, and pane focus | Adjustable React split panes | React controls remain; viewport bounds are updated from the pane | `ناقصة` | Divider motion and focus/z-order require device tests |
| Split scroll/zoom synchronization | React optional sync | Settled native page anchors route to the other native pane when Sync is enabled; zoom lock remains routed | `ناقصة` | Scroll matching is page-anchor based, not per-frame; split-device validation is missing |
| Floating PDF windows, drag, resize, pin, opacity | React floating-window state | Viewport bounds and stack order update with floating-window layout changes; cache targets are shared across attached PDF viewports | `ناقصة` | Shared cache targets are soft while visible pages must remain drawable; test drag, resize, pin, opacity, overlap/z-order, memory, and stylus interaction while multiple floating PDFs are active on MatePad 12X |
| Workspace file drawer and drag-to-pane | React drawer and drop targets | React drawer remains in the mounted shell; native viewport bounds track the active PDF pane | `ناقصة` | Verify drawer z-order, drop targets, and native viewport reattachment on device |
| Workspace snapshots and restore | Local snapshot flow | React snapshot actions remain in the mounted shell; native journal merge before restore is not device-verified | `ناقصة` | Test restore while native edits are pending |
| Library search, folders, favorites, sorting, and recent files | React library and IndexedDB | Remains in the mounted WebView workspace | `ناقصة` | In-workspace switching has not been tested on device |
| Import PDFs, PPTX, images, and notes | React library import paths | Existing React import actions remain available; selected PDFs can attach to native viewports | `ناقصة` | Verify all imports and switching away from an open native PDF on device |
| Trash, restore, backup, and local sync | React/Tauri local workflows | Existing React/Tauri workflows remain in the mounted workspace shell | `ناقصة` | Verify native edits merge before document restore, backup, and local sync |
| PPTX and note documents | React workspace renderers | Not supported by the native PDF renderer | `ناقصة` | These remain React-rendered; Android regression still needs a device check |

### Annotation model and tools

The canonical model is `AnnObj` in `src/lib/annotations.ts`, stored per document
and page in IndexedDB. The native path loads JSON snapshots and persists edits
through an operation journal. Automated storage tests cover merge/idempotency
and metadata retention; they do not verify visual or interactive parity on a
device.

| Feature | Existing React workspace | Current Android native path | Status | Evidence / missing verification |
| --- | --- | --- | --- | --- |
| Display saved strokes and annotation objects | SVG renderer supports the full `AnnObj` set | Loads the IndexedDB snapshot and applies later React page updates | `ناقصة` | Update path is source-verified; no visual comparison for all object variants |
| Pen, pencil, and highlighter input | Brush presets, pressure/tilt, predicted samples, smart-shape options | Native stylus records only reported tilt and nib-orientation samples in canonical PDF-point strokes; fountain and marker use directional nib outlines, brush uses pressure/tilt-aware width factors | `ناقصة` | Source and Kotlin geometry tests cover axis normalization and rendering geometry; target-device axis reporting, visible quality, predicted samples, smart-shape options, and eraser tip remain unverified or missing |
| Finger scroll while pen writes | Platform input adapters separate finger and stylus | Native finger scroll and stylus drawing | `ناقصة` | Requires target stylus and finger test |
| Brush studio and per-surface presets | Per-tool styles, presets, color, size, opacity, smoothing, and stabilization | Native receives the selected preset, size, opacity, smoothing, stabilizer, speed/latency profile, and handwriting-enhancement setting; Kotlin maps all 54 catalog IDs to native width/alpha, grain/track, or nib-angle rendering profiles while strokes remain in canonical PDF coordinates | `ناقصة` | Full TypeScript typecheck and 16 focused tests passed; GitHub Actions Kotlin/unit tests, instrumentation-test compilation, and APK verification passed; visual differences, pressure behavior, and per-surface switching still need MatePad verification |
| Selection, lasso, and multi-select | Multi-object selection and lasso | Stylus lasso and taps honor persisted `groupId`, draw per-object outlines, move the selected set, and send all IDs to the matching React pane | `ناقصة` | Lasso/group hit testing, group-drag undo behavior, shared toolbar actions, and device interaction remain unverified |
| Resize, rotate, and edit handles | Shape, image, curve, and geometry handles | Image rotation grip and rotated-bounds resize; single-selection rotation grips rotate lines, arrows, rectangles, ellipses, triangles, polylines, angles, curves, solution covers, and saved crystal projections; corner resize remains available for supported objects; text width only | `ناقصة` | Crystal rotation now updates saved X/Y angles and canonical projected PDF points; parameter editing, handle feel, rotation centers, and visual results need MatePad testing |
| Copy, cut, paste, duplicate, grouping, and layer order | Selection actions and annotation layer model | Native group-aware selection reaches React state and can feed shared clipboard, duplicate, and grouping controls; native move/resize gestures now save one undo/redo batch for the complete changed selection | `ناقصة` | Shared actions, grouped undo/redo, and layer-order controls still need device validation and parity work |
| Hide/restore objects and scientific diagram layers | React annotation/diagram editor | The mounted React layer controls update canonical `hidden` and `diagramLayer` fields; native rendering omits hidden objects | `ناقصة` | Source paths exist, but native selection, layer controls, and visual sync need device testing |
| Stroke/area/object eraser and partial erasure | Geometry-aware erase modes, highlighter-only filtering, pressure, sensitivity, and partial stroke edits | Stroke mode uses sampled path hits; area mode splits pen/highlighter strokes, straight lines, arrows, unfilled open polylines, Bezier curves, and safe unfilled closed outlines into canonical PDF-coordinate fragments; arrowheads remain only at surviving original endpoints; eraser edits on a page share one undo/redo batch; object mode removes intersecting objects | `ناقصة` | Filled shapes and special cloud/heart/crystal outlines still lack partial vector erasure because the shared annotation schema has no cross-reader mask representation; Kotlin fragment tests were added, but gesture/pressure need MatePad verification |
| 2D shapes, lines, arrows, polygons, and curves | Complete shape catalog and style settings | Native shape factory applies the active shape color, width, fill, dash, stroke opacity, and overall opacity | `ناقصة` | Shape editing handles and all shape variants remain unverified |
| Angles and measured labels | Geometry handles, measurement labels, right-angle display | Native rays, degree label, arc for non-right angles, and square marker for right angles | `ناقصة` | Kotlin compilation and React geometry reference tests pass; visual parity, opacity, and angle edge cases need device testing |
| 3D solids and seven crystal systems | Parametric controls, rotation, labels, stored vertices | Native paths render stored wireframes and saved crystal axis/angle labels, including angles derived from older vertex-only records; the selection handle now rotates crystal X/Y projection from its stored vertices and edges | `ناقصة` | Crystal parameter editing remains React-only; rotation, label appearance, and all seven models need MatePad testing |
| Shape opacity, fills, dashed/dotted lines, and arrow variants | React controls and complete render model | Native renderer applies saved stroke/fill opacity, line style, filled/open single/double arrow heads, and the live highlight-behind-ink preference | `ناقصة` | Automated source checks pass; rendered arrow proportions, fill edge cases, and live style changes need device verification |
| Editable text and handwriting conversion | Text editor and review-only offline conversion | Double-tap opens a native multiline editor; selected ink can run the local native Tesseract engine, then open an Android review dialog; confirmation writes the canonical text object with `handwritingSourceIds` and hides, rather than deletes, source strokes | `ناقصة` | Selection-filter and model-store tests pass; Kotlin compile/unit tests pass in [run 530140](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53014087065). The new toolbar/review/save path, undo/restore, Arabic word order, mixed handwriting accuracy, and MatePad behavior remain unverified |
| Images, crop, rotation, and placement layers | Non-destructive crop/transform and front/behind placement | Double-tap crop stores canonical fractions; images rotate/resize and honor front/behind; local asset-ID images transfer in bounded chunks to temporary files without changing annotation records; closing the viewport or removing the last page reference invalidates transfer state so undo/re-add can transfer again | `ناقصة` | Image data is capped at 30 MiB per asset and downsampled for the bounded bitmap cache; crop, layering, transfer, and cleanup require Android device validation |
| Exam question creation, choice, and answer reveal | Teacher tools and selection UI | Double-tap editing for question/options/correct index/reveal state; answer selection and reveal paths are available | `ناقصة` | Dialog keyboard, answer hit areas, creation flow, and export parity need device validation |
| Teacher crop and solution-cover region selection | Rectangle or freehand region selection before crop/cover | Android native view captures gestures; `PdfRenderer` rasterizes and masks the canonical PDF-point crop on its background worker, then sends a bounded PNG into the existing React whiteboard workflow | `ناقصة` | User confirmed the crop is correct on MatePad; the exact inside/outside pixel, alignment, stylus/finger, rotation, memory, and saved-image cases were not itemized and remain unverified |
| Solution cover reveal handle and eye control | Persistent edge handle, quarter-step reveal, separate delete | Finger/stylus drag on the grip stores quarter-step `revealProgress`; eye-area tap toggles full reveal/cover; stylus tap on the cover reveals it | `ناقصة` | Native rendering and persistence compile; target-device drag, eye hit area, and cancellation still need testing |
| Geometry tools and drawing guides | Ruler/protractor/compass overlays, adjustment handles, and guided drawing | All three guides are rendered and adjusted natively. Locked ruler strokes follow the ruler; protractor creates snapped rays; compass creates circles or pen-traced arcs. Resulting marks use the current canonical annotation journal | `ناقصة` | Source regression coverage is present; Android interaction, snap behavior, guide alignment, and annotation cross-viewer compatibility still need device verification |
| Smart shape recognition | Optional recognition, reversible, pressure-independent | Android reads the existing enabled/hold-delay/sensitivity settings; native recognition previews high-confidence lines, circles/ellipses, axis-aligned rectangles, triangles, closed polygons, coordinate axes/right angles, chevron, single-wing, and curved arrows, straight double-headed arrows, regular five-point stars, fitted arcs, scalloped clouds, parametric hearts, open check/X/bracket/infinity templates, and closed rounded-rectangle, plus, semicircle, crescent, speech-bubble, block-arrow, infinity, and bolt templates in canonical PDF points. Variable pressure affects width only when reported. Native undo restores the original stroke; an eight-second button restores it directly if the recognized annotation is unchanged. Recognition now selects the new shape and switches the Android tool to Select; the first blank stylus contact clears this temporary selection, restores the original pen/pencil/highlighter style, and is consumed without starting a stroke. Explicit Select remains persistent. | `ناقصة` | Curved-arrow tests passed in [GitHub Actions run 67](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/52988151725); restore behavior passed Kotlin CI in [run 70](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/52991465476). TypeScript tests and typecheck passed; Kotlin compile, JVM tests, and Android instrumentation-test compilation for temporary auto-selection passed in [run 72](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/52994391587). Run 71 exposed and run 72 verified the bridge-argument correction. No APK or device run; MatePad pen/undo behavior remains unverified |
| Undo/redo and edit recovery | React history and recovery records | Workspace undo/redo actions route to the native view; edits persist through the journal | `ناقصة` | Tool routing and recovery still need device validation |
| Clear/restore annotations and per-page state | React clear, restore, and recovery UI | React page snapshots are diffed into the native view and journal; sync runs before switching back | `ناقصة` | Large pages can exceed the 8 MiB bridge update cap; device testing required |
| Stickers and scientific-library images | React sticker and scientific-library dialogs create canonical image annotations backed by local blobs | Existing native image-asset bridge transfers the blob and annotation into the native viewport | `ناقصة` | Source route exists, but selection, placement, save/undo, and cross-viewer rendering need device verification; diagram editing beyond image insertion is not transferred |

### Whiteboard and shared workspace surfaces

| Feature | Existing React workspace | Current Android native path | Status | Evidence / missing verification |
| --- | --- | --- | --- | --- |
| Switch between PDF and board layers | Per-document page/board layer state | Android creates a local, vector-only PDF surface for the board and attaches it to the same `PdfRenderer` native viewport; changing layers replaces the viewport source while keeping the PDF pane separate | `ناقصة` | Generated board pages and native-layer routing have automated coverage; visibility, touch ownership, page anchor, and switching on MatePad still need device tests |
| Multi-page whiteboard creation, reorder, and delete | Whiteboard page manager and persisted page records | React manager remains the workspace control; native board PDF is regenerated when page order/count, dimensions, or page appearance changes | `ناقصة` | Signature-triggered native refresh is source-tested; reorder/delete continuity and current-page behavior need device testing |
| Paper size, orientation, templates, split guides, and backgrounds | Whiteboard settings and persisted page appearance | The native board PDF preserves page dimensions, paper colors, ruled/grid lines, and supported split guides. Android can place a local photo as a full-page, cropped image annotation behind ink; the canonical image asset stays editable and journaled | `ناقصة` | TypeScript source/geometry tests pass and Kotlin compilation/unit tests passed in [run 96](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53179763101); verify rotation, opacity, resizing/editing, photo visibility, and overlay bounds on device |
| Draw and annotate on board pages | Shared React annotation format | Android's native PDF view owns board-page input and drawing; native journal operations retain the existing `board` layer and shared-board document ID, so saved objects stay in the current IndexedDB annotation store | `ناقصة` | Native board snapshot and journal tests pass, including shared-board storage isolation; stylus/finger input, undo/redo, and Android/Web/Windows compatibility need MatePad verification |
| Whiteboard images, source-page references, and photo/template libraries | React local asset and reference flows | Board image annotations use the native reader's existing local-asset path. When source-page overlay is enabled, mapped pages are sent as a temporary PDF sidecar; after the first board raster is ready, one background worker uses a second `PdfRenderer` and a 24 MiB bounded cache to draw them beneath canonical board annotations | `ناقصة` | TypeScript transfer tests and source-page mapping tests pass; GitHub Kotlin compile/JVM tests and MatePad 12X overlay visibility, alignment, scrolling, and memory behavior remain unverified |
| Mini whiteboard and resize/scroll gestures | React mini-board extension | Android now creates a native paper surface for each extension, supports native placement, pen writing, finger pass-through scrolling, rotation-aware bounds, resize, collapse/expand, and delete controls; React still owns extension metadata and keeps ink in the existing `docId::mini-whiteboard::ink::extensionId` record | `ناقصة` | TypeScript tests, Kotlin/JVM tests, and Android test-source compilation passed in GitHub run 93. MatePad 12X behavior is not tested. Verify ruled/grid/dot-grid, background image limits, resize anchoring, pen/finger routing, collapse, delete/undo, rotations, and Android/Web/Windows ink compatibility |
| Whiteboard PDF/image export | React export dialogs and rendering | Existing React export workflow remains in the mounted shell | `ناقصة` | Verify export keeps annotations and does not export native viewport artifacts |
| Shared board across split/compare panes | React shared workspace state | Native panes can load the shared board's existing annotation snapshot and append changes under its shared board ID | `ناقصة` | Snapshot and journal owner routing pass automated tests; simultaneous split-pane updates and device behavior remain unverified |

## Verification ledger

| Check | Result | Evidence |
| --- | --- | --- |
| Code inventory | Done for the React workspace, library, annotation model, current native Activity/View, transfer bridge, and native journal | Source review on the current experiment branch |
| Existing native transfer/journal unit tests | Passed: 9/9 | `android-native-pdf`, annotation storage, journal, and preference tests |
| Native whiteboard PDF and layer-aware annotation tests | Passed: 23 focused tests after the board-surface batch | `android-native-whiteboard-pdf.test.ts`, `android-native-pdf-journal.test.ts`, `android-native-pdf-entry.test.mjs`, transfer and preference tests |
| Mini Whiteboard placement, persistence, and journal tests | Passed: 35/35 focused tests | Mini Whiteboard geometry/storage/export tests and the native journal test that merges into the existing extension ink key; Android Kotlin/JVM and Android test-source compilation passed in run 93; physical testing is pending |
| Native-only Android entry and hidden legacy reader | Passed: focused source regression tests and GitHub Actions run 95; physical-device behavior pending | Android opens and renders through its native viewport, hides the old-reader control, prevents React/PDF.js page display fallback, and retains legacy source code without exposing it |
| Android native whiteboard photo background | Passed: TypeScript typecheck, 25 focused tests, and Kotlin compile/unit checks in GitHub Actions run 96; physical-device behavior pending | Android adds a selected local photo as a cropped, full-page canonical image annotation behind ink; its image asset still uses the existing native transfer path |
| Native PDF export on Android | Passed: 4/4 focused instrumentation tests on an API 36 x86_64 emulator; Kotlin/JVM checks, instrumentation-source compilation, and ARM64 APK verification passed | GitHub Actions [run 115](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53335384958); artifact ID `18481811667`. Emulator export tests intentionally omit the Tauri Rust host library and call the native Android export service directly. MatePad 12X is not connected or verified. |
| Native whiteboard source-page references | TypeScript typecheck and 21 focused transfer/journal/whiteboard tests passed | Original PDF bytes use a bounded temporary sidecar transfer; Android displays the board's first raster before opening the source PDF, then renders only visible mapped pages on its single worker and constrains the raster cache to 24 MiB; Kotlin CI and MatePad verification are pending |
| Android native teacher-crop pipeline | User reports the crop is correct on MatePad; exact subcases were not itemized | Canonical PDF-point crop mapping and native handoff are covered; do not mark complete until inside/outside pixels, alignment, stylus/finger, and saved-image behavior are recorded |
| React typecheck | Passed | `pnpm run typecheck` |
| Android Kotlin compile | Passed on GitHub Actions for the native text/OCR, whiteboard, Mini Whiteboard, native-only entry, and whiteboard photo-background batches | Runs `52699554566`, `52700789733`, `53134131948`, [53145737458](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53145737458), [95](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53166891629), and [96](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53179763101); APK steps were skipped in runs 95 and 96 |
| Android physical-device testing | Blocked in this environment | `adb` is not installed and no device is connected |
| Embedded overlay prototype | Implemented in source; device verification pending | Per-pane host, transfer API, bounds/z-order/tool/page/zoom commands |
| In-workspace transfer test | Passed | `android-native-pdf.test.ts` asserts pane ID and viewport bounds are forwarded |
| Page/zoom/lock state bridge | Implemented in source; device verification pending | Native page and settled pinch zoom update React; React zoom lock reaches native |
| Fit-width/page bridge | Implemented in source; device verification pending | React fit requests set native reference-page fit mode |
| React annotation update bridge | Implemented in source; device verification pending | React page edits, deletes, undo, and restore update the native viewport and journal |
| Scroll-anchor bridge | Implemented in source; device verification pending | Native persists top-visible page and normalized offset after page changes/140 ms idle; next attach restores it |
| Split native scroll bridge | Implemented in source; device verification pending | Sync-enabled active pane sends settled anchor to the paired native viewport |
| Brush opacity bridge | Implemented in source; device verification pending | Active pen/highlighter opacity reaches native stroke creation and selected annotation style |
| Shape style bridge | Implemented in source; device verification pending | Supported native shape creation uses the selected React shape style |
| Native solution-cover handle | Implemented in source; device verification pending | Native handle uses the canonical `revealProgress`/`revealed` fields; partial reveal and eye toggle are wired to the annotation journal |
| Native selection resize handles | Implemented in source; device verification pending | Supported rectangles, ellipses, unrotated images, exam questions, and text width can be resized and saved through the existing annotation journal |
| Native-to-React selection bridge | Implemented in source; device verification pending | Sends selected object IDs only on discrete selection changes so React pane controls can target the object without per-frame messages |
| Native Mini Whiteboard surface | Implemented in source; automated and device verification pending | Native paper PDF plus child native reader; extension ink journals into the existing mini-whiteboard IndexedDB key; no PDF.js gesture fallback for placement or resize |
| Native partial stroke eraser | Implemented in source; device verification pending | Android area eraser clips pen/highlighter paths into saved runs; highlighter-only filtering, pressure radius, and sweep sensitivity now follow React settings |
| Native stylus pressure | Implemented in source; device verification pending | Auto pressure and per-brush sensitivity reach native input; canonical `widths` are persisted only when actual variation is observed |
| Native image rotation handle | Implemented in source; device verification pending | Selected image exposes a rotated grip; drag updates its canonical `rotation` value and commit journals the same annotation |
| Native text editing dialog | Implemented in source; device verification pending | Double-tapping selected text opens a multiline Android editor; save or blank-delete uses canonical journal operations |
| Native geometry resize | Implemented in source; device verification pending | Corner handles scale endpoints, polygon points, angle vertices, and curve anchors/handles without replacing unrelated annotation metadata |
| Native image crop | Implemented in source; device verification pending | Double-tap image sliders update normalized crop fractions and journal the existing image annotation |
| Native exam-question editing | Implemented in source; device verification pending | Double-tap editor updates question, all existing choices, correct index, and revealed state without truncating extra choices |
| Native lasso selection | Implemented in source; device verification pending | Stylus lasso selects by annotation bounds, returns multiple IDs to React, and supports moving selected annotations together |
| Native angle measurements | Implemented in source; device verification pending | Renders degree labels, a curved measurement arc, and the square marker for right angles using the current canonical angle fields |
| Native group-aware selection | Implemented in source; device verification pending | Selecting one member or lassoing any group member includes visible annotations with the same canonical `groupId` |
| Native rotated-image resizing | Implemented in source; device verification pending | Rotated image handles use the same axis-aligned selection bounds as React and preserve quarter-turn dimensions and aspect-lock metadata |
| Native arrow variants | Implemented in source; device verification pending | Renders open chevrons and double heads for supported arrows and polylines, with matching head-length/spread constants |
| Native annotation layer ordering | Implemented in source; device verification pending | Passes the live highlight-behind-ink preference and renders behind-images, regular ink, then front-images |
| Native local image assets | Implemented in source; device verification pending | Streams image assets referenced by `assetId` to a temporary file, decodes them off the UI thread, and removes those files when no longer used or the viewport closes |
| Native image transfer cancellation | Implemented in source; device verification pending | Invalidates and cancels in-flight image chunk transfers when a viewport closes |
| Native image asset re-transfer after undo | Implemented in source; automated regression test passed, device verification pending | Removing the last tracked page reference invalidates its cached transfer key; restoring the same asset queues a fresh transfer |
| Native multiline text bounds | Implemented in source; device verification pending | Uses the shared annotation line-height rule for text hit testing, lasso selection, and resize handles |
| Native ruler guide | Implemented in source; automated source regression test passed, device verification pending | Ruler drawing, move/rotate/resize gestures, and constrained strokes use the native viewport and canonical annotation journal |
| Native protractor and compass guides | Implemented in source; automated source regression test passed, device verification pending | Protractor placement/rotation and snapped angle rays plus compass center/radius placement, circles, and arcs use native gestures and canonical annotations |
| Native area eraser for lines and arrows | Implemented in source; device verification pending | Splits intersected lines and arrows into visible records and keeps arrowheads on surviving endpoints |
| Native area eraser for open polylines | Implemented in source; geometry regression tests passed, device verification pending | Splits unfilled, non-arrow open polylines into visible runs; closed shapes and arrowed paths are deliberately excluded |
| Native crystal lattice labels | Implemented in source; device verification pending | Renders axis and lattice-angle labels from saved cell geometry and keeps them clamped inside the cell frame |
| Native geometry rotation | Implemented in source; device verification pending | Adds a rotation grip and rotates editable 2D geometry and curve control handles around their shared geometry center |
| Native eraser undo grouping | Implemented in source; device verification pending | Treats all affected objects and split records on one page as one undo/redo history entry |
| Android native-only entry | Implemented in source; device verification pending | Library PDFs auto-attach to the native viewport; the old reader remains in source but is not selectable in the Android UI |
| Android return-to-library flush | Implemented in source; device verification pending | The workspace back button flushes pane state and native annotation operations before leaving the reader |
| Native Brush Studio batch | Passed automated checks; device verification pending | `pnpm run typecheck`, 16 focused TypeScript tests, GitHub Actions run 54 passed Kotlin/unit tests, Android test compilation, and APK verification; [run 54](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/52908207630); artifact `android-apk-54` (ID `18306838216`) |
| Native Smart Shapes batch | Curved-arrow Kotlin CI passed; device verification pending | Recognition consumes canonical PDF-point strokes after the configurable hold, previews the detected geometry, and records the original stroke before the replacement so one undo restores it |
| Native Smart Shape restore action | Kotlin CI passed; device verification pending | Adds an accessible, eight-second button to restore the original stroke only while the recognized record is unchanged |
| Native Smart Shape auto-selection | Kotlin CI pending; device verification pending | Selects the recognized annotation, then restores its original ink style after one blank stylus contact |

## Batch history

| Batch | Commit | Change | Verification |
| --- | --- | --- | --- |
| Initial audit | `6d55880` | Feature inventory, overlay proposal, and risks | Source inspection; 8 focused tests and typecheck passed; no device validation |
| Embedded viewport host | `c6f37c6` | Native view host mounted above the React workspace | Kotlin compile passed; no device validation |
| React pane integration | Per-pane integration commit | Per-pane PDF transfers, page/tool/zoom/undo routing, workspace bounds and z-order | Kotlin compile, React typecheck, and 9 focused tests passed; no device validation |
| Reader view-state bridge | Per-view-state commit | Persist current page and settled pinch zoom, route zoom lock and split zoom | Kotlin compile, React typecheck, and 9 focused tests passed; no device validation |
| React annotation bridge | Per-annotation-sync commit | Keep native canvas in sync with React page edits without per-frame messages | Kotlin compile, React typecheck, and 9 focused tests passed; no device validation |
| Native fit modes | Per-fit-mode commit | Apply React Fit width/page requests with anchored page geometry | Kotlin compile, React typecheck, and fit-style transfer test passed; device fit comparison pending |
| Native scroll anchors | Per-scroll-anchor commit | Persist normalized top-visible page offset into React per-pane state and restore on attach | Typecheck, Kotlin compile, and 9 focused tests passed; device restore comparison pending |
| Split scroll sync | Per-split-scroll commit | Apply the active native pane's settled page anchor to its peer when Sync is enabled | Typecheck, Kotlin compile, and 9 focused tests passed; split-device test pending |
| Native brush opacity | `bd1263f` | Pass current brush opacity into native strokes and annotation edits | Typecheck, Kotlin compile, and 9 focused tests passed; device opacity comparison pending |
| Native shape styles | `baf5d92` | Apply shape color, width, fill, line style, and opacity to supported native creation | Typecheck, Kotlin compile, and transfer style test passed; device drawing comparison pending |
| Native solution-cover reveal | `f59bd77` | Add the draggable quarter-step handle and full reveal/cover eye action using canonical annotation fields | Kotlin compile and 4 canonical behavior tests passed; Android device interaction pending |
| Native annotation resize handles | `df57b30` | Add resize handles for basic bounded annotations while preserving unsupported tools as missing | Typecheck, Kotlin compile, and 9 native bridge/journal tests passed; Android device resize test pending |
| Native-to-React selection | `2be9835` | Forward one selected annotation ID to the matching React pane for shared toolbar actions | Typecheck, Kotlin compile, and 9 native bridge/journal tests passed; workspace action flow pending device testing |
| Native partial stroke eraser | `265861b` | Clip pen/highlighter strokes along an area eraser gesture and persist resulting runs | Kotlin compile, 8 reference geometry tests, and 9 native bridge/journal tests passed; native gesture behavior pending device testing |
| Native stylus pressure | `2a5cc9e` | Pass Auto pressure and per-brush sensitivity into native input; preserve variable samples in canonical stroke widths | Kotlin compile, typecheck, and 18 focused bridge/settings/drawing tests passed; hardware pressure validation pending |
| Native image rotation handle | `3f9254e` | Add a rotation grip for selected images and save the canonical angle without changing other annotation fields | Kotlin compile and 11 shape/selection tests passed; image rotation and round-trip visual validation pending on Android |
| Native text editing | `f0bcdb7` | Add double-tap editing for existing text annotations with canonical width updates and journaled save/delete | Kotlin compile passed; keyboard interaction, undo, and cross-viewer rendering need Android device validation |
| Native geometry resize | `062c153` | Expand corner resize from basic boxes to the native line, polygon, angle, curve, and solution-cover coordinate models | Kotlin compile passed; per-tool resize and annotation round-trip tests pending on Android |
| Native image crop | `30096ba` | Add a crop dialog for selected images and store changes in the current fractional crop schema | Kotlin compile passed; crop edges and cross-viewer compatibility require Android device testing |
| Native eraser settings | `a5adf24` | Sync highlighter-only mode, pressure radius, and sweep sensitivity to the native eraser | Typecheck, Kotlin compile, 25 bridge/settings/shape tests, and 8 eraser geometry tests passed; native device gestures remain pending |
| Native exam-question editing | `c33dcc7` | Add double-tap editing for question text, choices, correct answer, and reveal state | Kotlin compile passed; dialog input, answer selection, and data round-trip require Android device testing |
| Native lasso selection | `604c230` | Add native multi-selection and group movement, then forward all selected IDs to React actions | Typecheck, Kotlin compile, and 15 focused tests passed; lasso geometry, shared toolbar actions, and group-drag behavior need Android device testing |
| Native angle measurements | `b4cef90` | Match angle degree labels, non-right arcs, and right-angle markers in Android | Kotlin compile and 14 React geometry/angle tests passed; rendered pixel comparison and angle interactions need Android device testing |
| Native group-aware selection | `cc311f2` | Select grouped annotations together on tap or lasso and move their selected set | Typecheck, Kotlin compile, and 22 selection/geometry tests passed; group selection, clipboard actions, and group movement need Android device testing |
| Native rotated-image resizing | `9c41274` | Resize rotated images from the same bounds used by the React selection model | Typecheck, Kotlin compile, and 17 scale/geometry/style tests passed; rotated handle alignment and image visual checks need Android device testing |
| Native arrow variants | `55fecb6` | Draw React-compatible filled and chevron arrow heads, including double chevrons | Kotlin compile and 24 arrow/shape-renderer tests passed; output shape and opacity need Android device testing |
| Native annotation layer ordering | `a1bf01f` | Match image placement order and sync highlight-behind-ink into native rendering | Typecheck, Kotlin compile, and 36 focused bridge/shape tests passed; layered images and live preference changes need Android device testing |
| Native local image assets | `abd9ef6` | Transfer local image assets to Android separately from canonical annotation JSON | Typecheck, Kotlin compile, and 7 storage/transfer tests passed; photo insertion, resizing, rendering quality, and cleanup need Android device testing |
| Native image transfer cancellation | `5170995` | Stop chunk transfer work after its native viewport closes | Typecheck and 8 existing native PDF bridge/journal tests passed; close-during-transfer behavior needs Android device testing |
| Native image asset re-transfer | `1372eb1` | Allow an image asset to transfer again after removal and undo/re-add | Full typecheck and 9 focused bridge/storage/image tests passed; image remove/undo rendering needs Android device testing |
| Native multiline text bounds | `a77cf0e` | Match text annotation hit and selection height for every line | Typecheck, Kotlin compile, and 24 shape/selection tests passed; multiline hit targets and handles need Android device testing |
| Native area eraser for lines and arrows | `5ff00f8` | Split area-erased lines and arrows while retaining visible arrowheads | Typecheck, Kotlin compile, and 6 Android unit tests passed; touch precision, undo, and saved-record compatibility need device testing |
| Native crystal lattice labels | `8ef6eda` | Render saved axis and angle labels on Android crystal wireframes | Typecheck, Kotlin compile, and 14 crystal geometry tests passed; label appearance and rotations need Android device testing |
| Native geometry rotation | `55021de` | Rotate selected native 2D geometry from a dedicated grip | Typecheck, Kotlin compile, and 25 reference geometry/selection tests passed; native grip precision and per-shape results need Android device testing |
| Native eraser undo grouping | `ca250e7` | Group multiple eraser changes on a page into one undo/redo action | Typecheck, Kotlin compile, and 6 line/arrow clipping tests passed; grouped undo/redo and persistence still need Android device testing |
| Native open-polyline area eraser | `4524712` | Split unfilled open multi-point paths while leaving closed or arrowed paths untouched | Typecheck, Kotlin compile, and 8 eraser unit tests passed; on-device precision, undo, and persistence remain untested |
| Android native-first entry | `fbf9329` | Open library PDFs directly in the native view and flush before returning to the library | Typecheck and 11 focused tests passed; device checks remain pending |
| Android reader exit flush | `1d33be8` | Flush React annotation saves and the native journal before using the fullscreen or inner-toolbar back controls | Typecheck and 11 focused tests passed; Android return flow still needs device verification |
| Native PDF export journal and rotation coverage | `7c6b96b8` | Merge pending native journal edits into a separate flattened PDF copy and apply per-page rotation | Focused export instrumentation passed 4/4, Kotlin checks and ARM64 APK build passed on GitHub run 115; artifact ID `18481811667`; MatePad behavior remains unverified |
| Fullscreen legacy-reader switch | `ea5e180` | Added the Android old/native reader switch for fullscreen; the native-only batch later hid it without deleting the legacy implementation | Historical behavior; Android now presents the native reader only |
| Native geometry guides | `78cf428` | Render and operate ruler, protractor, and compass directly over Android native PDF pages | Typecheck, Kotlin compilation, and 18 source/unit tests passed; device gestures remain unverified |
| Android React page-overlay compatibility path | `ae1231c` | Previously revealed the React PDF page for presenter input; the native-only batch removed that PDF.js surface fallback | React presenter controls may overlay the native page; full native interaction parity remains unverified |
| Native digital-text extraction | `69d4c8e` + `69a7597` | Extract selected PDF text locally with the native Android parser | GitHub Actions run `52699554566` built `android-apk-34`; typecheck and focused tests passed; no Android device verification |
| Android native OCR raster source | `0b7634e` | Render selected regions with native `PdfRenderer` and feed the bundled local Tesseract engine without a PDF.js raster request | GitHub Actions run `52700789733` built `android-apk-35`; typecheck and focused tests passed; Android OCR accuracy not device-tested |
| Android native fit/rotation/selection transform | this batch | Support Fit, Fill, Stretch, and per-page rotation with one reversible PDF-point transform; preserve tilted selection corners and rectify its local OCR crop | Earlier TypeScript and geometry checks passed; GitHub check and Android device verification pending |
| Native stylus tilt and nib direction | this batch | Store only reported Android stylus tilt/orientation in canonical annotation arrays and render built-in fountain, marker, and brush geometry from those arrays | Typecheck, Kotlin compile/unit tests, and instrumentation-test compilation pass locally; GitHub check and target-device axis/appearance verification pending |
| Native teacher crop rasterization | this batch | Render and mask selected PDF regions with native `PdfRenderer` and hand the PNG to the existing whiteboard insertion flow without PDF.js on Android | Typecheck, 18 React/source tests, 3 Kotlin geometry tests, Kotlin compile, JVM tests, and instrumentation-test compile passed; GitHub Actions and tablet crop appearance/memory checks pending |
| Native teacher region selection | `3fe5dda` | Capture crop and solution-cover rectangles/freehand paths in the native PDF view, then reuse the current workflows | Typecheck and 11 focused tests passed; current Kotlin compilation passes; actual crop/cover gestures and compatibility remain unverified |
| Native translator and OCR region gestures | `a6cafb2` plus the text/OCR batches | Capture regions natively, extract digital text locally, and feed locally rendered region images to bundled Tesseract | Typecheck and focused tests passed; GitHub Actions text and OCR batches passed; Android device behavior remains unverified |
| Native Brush Studio rendering and stabilization | `2c8c26d9` | Forward all 54 preset IDs and active drawing settings to Kotlin; render native preset profiles and filter samples after conversion to canonical PDF coordinates | Typecheck and 16 focused tests passed; GitHub Actions run 54 passed Kotlin/unit tests and built/verified APK artifact `android-apk-54` (ID `18306838216`); MatePad visual and pen-response testing remains pending |
| Native smart-shape restore button | `b970ecff` + `18b0bee4` + `ba3f4a52` | Restore the original pen stroke from an accessible button without losing later edits to the same shape | GitHub Actions run 70 passed Kotlin compilation, unit tests, and instrumentation-test compilation with the matching eight-second window; no APK built; MatePad interaction remains pending |
| Native smart-shape auto-selection | `f5a483ee` + `663a93ac` | Select the converted annotation and restore the previous ink tool after a consumed blank contact | TypeScript tests and typecheck passed; GitHub Actions run 72 passed Kotlin compilation, JVM tests, and instrumentation-test compilation after run 71 exposed a missing bridge argument; no APK; MatePad target verification remains pending |
| Native tilted OCR region rectification | `e49dba7f` + `f959de2a` + `80274412` | Preserve a selected quadrilateral through the Android bridge and rectify it to an upright image before local OCR | GitHub Actions runs 83 and 84 passed Kotlin compilation, JVM tests, and Android instrumentation-test compilation; source tests verify the actual OCR bridge preserves four corners. The instrumentation fixture was not run on a device, and MatePad OCR accuracy remains unverified |
| Suppress hidden PDF.js page canvases | `0cb1663d` | Stop React PDF page raster work once the native viewport owns Android rendering | 54 focused tests, full typecheck, Kotlin compilation, JVM tests, and instrumentation-test compilation passed in GitHub Actions run 73; no APK or MatePad performance check |
| Native page geometry source | `29f75cd1` | Return chunked native page dimensions to the Android workspace instead of relying on PDF.js dimensions for layout | 55 focused tests and full typecheck passed; GitHub Actions run 74 passed Kotlin compilation, JVM tests, and instrumentation-test compilation; no APK or MatePad layout test |
| Native geometry chunk collection | `04907c0b` | Reassemble page dimensions safely in order for the matching document and pane | 2 collector tests, focused source tests, and full typecheck passed; GitHub Actions run 75 passed Kotlin compilation, JVM tests, and instrumentation-test compilation; no APK or MatePad run |
| Android immersive fullscreen | `3494f622` | Mirror reader fullscreen into Android's system UI so both system bars hide and can temporarily reappear by swipe | Typecheck and 7 fullscreen tests passed; GitHub Actions run 76 passed Kotlin compilation, JVM tests, and instrumentation-test compilation; no APK or MatePad interaction test |
| Native tilted OCR region rectification | `e49dba7f` + `f959de2a` | Carry the selected PDF quadrilateral through native rasterization and deskew the selected region before OCR | Run 82 exposed normalized test inputs where PDF page-point coordinates were required; corrected in `f959de2a`. Run 83 passed Kotlin compilation, 54 JVM tests, and instrumentation-test compilation; no APK or MatePad OCR test |
| Native tilted OCR bridge fix | `80274412` | Preserve tilted corners in the bridge that actually rasterizes the OCR image | 14 focused source tests and full typecheck passed; GitHub Actions run 84 passed Kotlin compilation, JVM tests, and instrumentation-test compilation; no APK or MatePad run |
| Native multi-viewport cache allocation | `ea6a88c2` | Recalculate page-raster and annotation-image cache targets as native tabs, split panes, and floating PDFs attach or close; target at most 512 MiB across viewport budgets while preserving current single-pane limits | 3 source regressions, full typecheck, Kotlin compilation, and Android JVM tests passed in [run 85](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53107636742); APK steps were skipped; real multi-pane memory behavior remains untested on MatePad |

## Canonical coordinate contract

Every annotation, pen sample, selection region, and tool anchor is stored in
the PDF page's canonical point coordinates. Page rotation, Fit/Fill/Stretch,
zoom, scroll, and pane placement are display transforms only. Pointer input is
converted from viewport coordinates back to PDF points before it is saved;
rendering applies the inverse presentation transform. Never persist screen or
overlay coordinates as annotation data.

`NativePdfPageTransformTest` checks reversible point mapping for quarter-turn
rotation and Fit/Fill/Stretch/zoom/scroll, matrix agreement between drawing and
pointer transforms, and a quarter-turn OCR selection crop. These are unit
checks, not evidence that pen, OCR text, or selection visuals work on hardware.

## Requested acceptance tests

| Test | Current coverage | Status |
| --- | --- | --- |
| Select Arabic PDF text and extract it without changing logical word order | Added an Android instrumentation test that builds an Arabic PDF with an Android system font and compares exact extracted text; GitHub compiled the test, but did not execute it on a device | `ناقصة` |
| Select a tilted or rotated OCR region and verify the result comes only from that region | Unit tests verify quarter-turn crop mapping, tilted selection corners, and affine crop rectification; Tesseract output on an actual document has not been checked | `ناقصة` |
| Switch Fit, Fill, and Stretch without moving annotations | Unit test round-trips canonical PDF points through every fit transform and scroll offset; native overlay alignment needs hardware verification | `ناقصة` |
| Rotate by 90°, 180°, and 270° and keep drawing and selection aligned | Unit tests verify bounds and reversible PDF coordinates for each quarter turn; visible pen/selection behavior needs hardware verification | `ناقصة` |
| Scroll a large PDF while repeating OCR and measure memory | Added an Android instrumentation test for 180 pages, 48 scroll/OCR cycles, OCR image cap, and PSS growth; GitHub compiled the test, but no emulator or tablet executed it | `ناقصة` |

GitHub Actions [run 85](https://github.com/aboelwafa94-hue/MundaneBluevioletMacroinstruction/actions/runs/53107636742)
compiled Kotlin, passed the Android JVM unit tests, and compiled the Android
instrumentation tests. It intentionally did not build an APK or execute
instrumentation tests; it was a compile/test validation run only.
