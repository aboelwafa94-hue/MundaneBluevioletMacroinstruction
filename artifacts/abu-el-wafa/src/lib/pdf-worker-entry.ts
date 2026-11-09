// Install compatibility APIs in this worker realm before PDF.js evaluates.
import './map-get-or-insert-computed.js';
import './uint8array-to-hex.js';
import 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';
