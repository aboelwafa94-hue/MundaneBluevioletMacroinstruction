function getUint8ArrayToHexMethod() {
  try {
    const descriptor = Object.getOwnPropertyDescriptor(Uint8Array.prototype, 'toHex');
    if (!descriptor) return null;
    if ('value' in descriptor) return typeof descriptor.value === 'function' ? descriptor.value : null;
    if (typeof descriptor.get !== 'function') return null;
    const method = descriptor.get.call(Uint8Array.prototype);
    return typeof method === 'function' ? method : null;
  } catch {
    return null;
  }
}

function hasExpectedBehavior() {
  const method = getUint8ArrayToHexMethod();
  if (!method) return false;
  try {
    return method.call(new Uint8Array([0, 15, 16, 255])) === '000f10ff';
  } catch {
    return false;
  }
}

export const nativeUint8ArrayToHexAvailable = hasExpectedBehavior();

/**
 * PDF.js 6.4 uses Uint8Array.prototype.toHex() for PDF fingerprints.
 * Older Windows WebView2 runtimes do not implement this newer API.
 */
export function installUint8ArrayToHex() {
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
  return hasExpectedBehavior();
}
