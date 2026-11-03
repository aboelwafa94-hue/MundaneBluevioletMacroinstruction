export const nativeUint8ArrayToHexAvailable = typeof Uint8Array.prototype.toHex === 'function';

/**
 * PDF.js 6.4 uses Uint8Array.prototype.toHex() for PDF fingerprints.
 * Older Windows WebView2 runtimes do not implement this newer API.
 */
export function installUint8ArrayToHex() {
  const hasExpectedBehavior = () => {
    try {
      return new Uint8Array([0, 15, 16, 255]).toHex() === '000f10ff';
    } catch {
      return false;
    }
  };
  if (hasExpectedBehavior()) return true;

  const fallback = function toHex() {
    if (!ArrayBuffer.isView(this) || this.BYTES_PER_ELEMENT !== 1) {
      throw new TypeError('Uint8Array.toHex requires a byte-array receiver');
    }
    let hex = '';
    for (const byte of this) hex += byte.toString(16).padStart(2, '0');
    return hex;
  };

  try {
    Object.defineProperty(Uint8Array.prototype, 'toHex', {
      configurable: true,
      writable: true,
      value: fallback,
    });
  } catch {
    try {
      Uint8Array.prototype.toHex = fallback;
    } catch {
      // Leave the failed compatibility check visible to the import boundary.
    }
  }
  return hasExpectedBehavior();
}

installUint8ArrayToHex();

export function uint8ArrayToHexWorks() {
  try {
    return new Uint8Array([0, 15, 16, 255]).toHex() === '000f10ff';
  } catch {
    return false;
  }
}
