import { useCallback, useEffect, useState } from 'react';
import { readJSON, writeJSON } from '@/lib/settings';

const TOUCH_WRITING_KEY = 'aew:touch-writing';
const TOUCH_WRITING_EVENT = 'aew:touch-writing-change';

type TouchWritingPreference = { enabled?: boolean };

export function useTouchWritingPreference() {
  const [enabled, setEnabledState] = useState(() =>
    readJSON<TouchWritingPreference>(TOUCH_WRITING_KEY, { enabled: true }).enabled !== false,
  );

  useEffect(() => {
    const sync = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === 'boolean') {
        setEnabledState(event.detail);
        return;
      }
      setEnabledState(readJSON<TouchWritingPreference>(TOUCH_WRITING_KEY, { enabled: true }).enabled !== false);
    };
    window.addEventListener(TOUCH_WRITING_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TOUCH_WRITING_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    writeJSON(TOUCH_WRITING_KEY, { enabled: next });
    setEnabledState(next);
    window.dispatchEvent(new CustomEvent(TOUCH_WRITING_EVENT, { detail: next }));
  }, []);

  return [enabled, setEnabled] as const;
}
