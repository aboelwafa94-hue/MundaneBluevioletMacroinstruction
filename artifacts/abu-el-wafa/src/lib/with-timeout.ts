/**
 * Rejects with a TimeoutError if `promise` has not settled within `ms`.
 * `onTimeout` runs once when the timer fires (cancel a render, destroy a task)
 * so the stuck work can release what it holds. The original promise is left
 * to settle on its own and its late rejection is swallowed.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, message: string, onTimeout?: () => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let finished = false;
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      try { onTimeout?.(); } catch { /* Best effort cleanup. */ }
      const error = new Error(message);
      error.name = 'TimeoutError';
      reject(error);
    }, ms);
    promise.then(
      (value) => { if (finished) return; finished = true; clearTimeout(timer); resolve(value); },
      (error) => { if (finished) return; finished = true; clearTimeout(timer); reject(error); },
    );
  });
}
