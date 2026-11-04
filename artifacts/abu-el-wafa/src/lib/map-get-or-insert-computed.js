function getMapGetOrInsertComputedMethod() {
  try {
    const descriptor = Object.getOwnPropertyDescriptor(Map.prototype, 'getOrInsertComputed');
    if (!descriptor) return null;
    if ('value' in descriptor) return typeof descriptor.value === 'function' ? descriptor.value : null;
    if (typeof descriptor.get !== 'function') return null;
    const method = descriptor.get.call(Map.prototype);
    return typeof method === 'function' ? method : null;
  } catch {
    return null;
  }
}

function hasExpectedBehavior() {
  const method = getMapGetOrInsertComputedMethod();
  if (!method) return false;
  try {
    const map = new Map([['existing', undefined]]);
    let calls = 0;
    const existing = method.call(map, 'existing', () => {
      calls += 1;
      return 'incorrect';
    });
    const inserted = method.call(map, 'new', (key) => {
      calls += 1;
      return `${key}-value`;
    });
    return existing === undefined && inserted === 'new-value'
      && map.get('new') === 'new-value' && calls === 1;
  } catch {
    return false;
  }
}

export const nativeMapGetOrInsertComputedAvailable = hasExpectedBehavior();

/**
 * PDF.js 6.4 uses the recent Map.prototype.getOrInsertComputed API while
 * parsing and rendering pages. Older Windows WebView2 runtimes lack it.
 */
export function installMapGetOrInsertComputed() {
  if (hasExpectedBehavior()) return true;

  const fallback = function getOrInsertComputed(key, callback) {
    if (typeof callback !== 'function') {
      throw new TypeError('Map.prototype.getOrInsertComputed callback must be callable');
    }
    // These built-in calls validate the Map receiver, including cross-realm Maps.
    if (Map.prototype.has.call(this, key)) return Map.prototype.get.call(this, key);
    const value = callback.call(undefined, key);
    Map.prototype.set.call(this, key, value);
    return value;
  };

  try {
    Object.defineProperty(Map.prototype, 'getOrInsertComputed', {
      configurable: true,
      writable: true,
      value: fallback,
    });
  } catch {
    try {
      Map.prototype.getOrInsertComputed = fallback;
    } catch {
      // Leave the compatibility check visible to PDF open/render boundaries.
    }
  }
  return hasExpectedBehavior();
}

installMapGetOrInsertComputed();

export function mapGetOrInsertComputedWorks() {
  return hasExpectedBehavior();
}
