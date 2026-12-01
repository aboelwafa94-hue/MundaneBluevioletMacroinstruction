import { useEffect } from 'react';
import { runAutoBackup } from '@/lib/auto-backup';

/** Wait for the first paint and any startup document open before touching storage. */
const FIRST_RUN_DELAY_MS = 45_000;
const CHECK_INTERVAL_MS = 30 * 60_000;

/**
 * Runs the due automatic snapshot in the background. A failure is recorded in
 * Data settings and never interrupts drawing.
 */
export function AutoBackupRunner() {
  useEffect(() => {
    let disposed = false;
    const run = () => {
      if (disposed) return;
      void runAutoBackup().catch(() => undefined);
    };
    const first = window.setTimeout(run, FIRST_RUN_DELAY_MS);
    const interval = window.setInterval(run, CHECK_INTERVAL_MS);
    const onFocus = () => run();
    window.addEventListener('focus', onFocus);
    return () => {
      disposed = true;
      window.clearTimeout(first);
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);
  return null;
}
