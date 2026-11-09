function getPromiseWithResolversMethod() {
  try {
    const descriptor = Object.getOwnPropertyDescriptor(Promise, 'withResolvers');
    if (!descriptor) return null;
    if ('value' in descriptor) return typeof descriptor.value === 'function' ? descriptor.value : null;
    if (typeof descriptor.get !== 'function') return null;
    const method = descriptor.get.call(Promise);
    return typeof method === 'function' ? method : null;
  } catch {
    return null;
  }
}

function hasExpectedBehavior() {
  const method = getPromiseWithResolversMethod();
  if (!method) return false;
  try {
    const { promise, resolve, reject } = method.call(Promise);
    return promise instanceof Promise && typeof resolve === 'function' && typeof reject === 'function';
  } catch {
    return false;
  }
}

export const nativePromiseWithResolversAvailable = hasExpectedBehavior();

/**
 * PDF.js 6.4 uses Promise.withResolvers in both its main bundle and worker.
 * Older Android WebViews do not implement this standard Promise API.
 */
export function installPromiseWithResolvers() {
  if (hasExpectedBehavior()) return true;

  const fallback = function withResolvers() {
    const Constructor = this;
    let resolve;
    let reject;
    const promise = new Constructor((resolvePromise, rejectPromise) => {
      resolve = resolvePromise;
      reject = rejectPromise;
    });
    return { promise, resolve, reject };
  };

  try {
    Object.defineProperty(Promise, 'withResolvers', {
      configurable: true,
      writable: true,
      value: fallback,
    });
  } catch {
    try {
      Promise.withResolvers = fallback;
    } catch {
      // Leave compatibility failure visible to PDF open/render boundaries.
    }
  }
  return hasExpectedBehavior();
}

installPromiseWithResolvers();

export function promiseWithResolversWorks() {
  return hasExpectedBehavior();
}
