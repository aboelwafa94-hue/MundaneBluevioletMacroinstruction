// PDF.js runs in a separate worker global, so the WebView compatibility
// helper must be installed there as well as in the main window.
import './uint8array-to-hex.js';
import 'pdfjs-dist/build/pdf.worker.min.mjs';
