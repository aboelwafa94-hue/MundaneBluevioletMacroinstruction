// Keep this side-effect import before PDF.js: module evaluation installs the
// compatibility method in the worker realm before PDF.js reads fingerprints.
import './uint8array-to-hex.js';
import 'pdfjs-dist/build/pdf.worker.min.mjs';
