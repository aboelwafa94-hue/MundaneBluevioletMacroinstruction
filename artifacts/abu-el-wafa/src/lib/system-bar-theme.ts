export type SystemBarTheme = 'dark' | 'light';
export const APP_SETTINGS_KEY = 'aew:settings';

/** The app's own light/dark choice, so the system bar matches it. 'system' follows the OS. */
export function readSystemBarTheme(
  storage: Pick<Storage, 'getItem'> = localStorage,
  prefersLight: () => boolean = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: light)').matches,
): SystemBarTheme {
  try {
    const saved = JSON.parse(storage.getItem(APP_SETTINGS_KEY) ?? '{}') as { themePreference?: unknown; theme?: unknown };
    if (saved.themePreference === 'light') return 'light';
    if (saved.themePreference === 'dark') return 'dark';
    if (saved.themePreference === 'system') return prefersLight() ? 'light' : 'dark';
    return saved.theme === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}
