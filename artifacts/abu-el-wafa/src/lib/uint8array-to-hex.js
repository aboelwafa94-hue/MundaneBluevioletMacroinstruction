export const nativeUint8ArrayToHexAvailable = typeof Uint8Array.prototype.toHex === 'function';

/**
 * PDF.js 6.4 uses Uint8Array.prototype.toHex() for PDF fingerprints.
 * Older Windows WebView2 runtimes do not implement this newer API.
 */
export function installUint8ArrayToHex() {
  if (typeof Uint8Array.prototype.toHex === 'function') return;

  Object.defineProperty(Uint8Array.prototype, 'toHex', {
    configurable: true,
    writable: true,
    value: function toHex() {
      let hex = '';
      for (const byte of this) hex += byte.toString(16).padStart(2, '0');
      return hex;
    },
  });
}

installUint8ArrayToHex();
