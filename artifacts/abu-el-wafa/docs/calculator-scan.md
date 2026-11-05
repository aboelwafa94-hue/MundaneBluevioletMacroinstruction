# Calculator SCAN: local capabilities and limits

## What happens

1. SCAN asks the browser/WebView for permission to share a selected monitor or
   window. The app does not begin capture until the user picks one.
2. A single-pointer drag selects a rectangle over the live preview. The rectangle
   can be moved or resized; crop coordinates use the stream's native
   `videoWidth`/`videoHeight`, not the CSS preview size.
3. Capture briefly hides the app's selection UI and crops directly from the
   screen-share video frame. The image is deskewed conservatively, converted to
   grayscale, contrast-adjusted, lightly denoised, and upscaled within a
   1.5-megapixel processing limit.
4. The crop is passed to the locally bundled Tesseract.js 7 LSTM OCR worker with
   English and Arabic models. The result is editable and must be explicitly
   confirmed before it is evaluated by the calculator's existing engine.

## Offline files

The app regenerates OCR files from the lockfile before development and production
builds. The complete local set is about 24.5 MiB: roughly 4.5 MiB of compressed
English/Arabic trained data, a 112 KiB worker, and three WebAssembly runtime
variants (SIMD, relaxed SIMD, and scalar fallback). No model is downloaded when
SCAN runs. The third-party license notice is included beside the assets.

The OCR worker is created only when recognition is requested, then terminated
when the scanner closes or a new screen is selected. No OCR result, screenshot,
or diagnostic is sent to a service. The optional local history stores at most 20
text expressions in browser storage; it never stores the cropped image.

## Recognition limits

Tesseract is a general printed-text OCR engine, not a mathematical-layout or
handwriting model. It can read ordinary printed Arabic/English text and may
recognize common digits and symbols. Character normalization handles Arabic
digits and common operators, roots, powers, subscripts, pi, and common Arabic
trigonometric labels when they are recognized. This is best-effort only:

- stacked numerator/denominator layout, nested fractions, and spatially arranged
  powers or subscripts are not reconstructed reliably;
- handwritten equations, diagrams, and low-resolution or skewed print can be
  wrong or empty;
- the confidence score is a text-OCR score, not proof that a formula is correct.

Users should inspect and edit every recognized expression before confirming it.
The scanner keeps a manual-entry path when permission, OCR, or model loading
fails. It does not auto-run an unconfirmed expression.

## Verification limits

Automated tests cover pointer-independent selection geometry, crop scaling,
normalization, preprocessing, local text-only history, and confirmation wiring.
The Replit/Linux environment cannot verify the installed Windows WebView2 capture
picker, multiple physical monitors, Windows DPI scaling, TACT pen behavior, or
OCR accuracy and memory on the target Core i5/8 GB PC. Those remain manual
Windows checks; no hardware performance claim is made.
