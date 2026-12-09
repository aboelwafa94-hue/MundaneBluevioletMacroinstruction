/**
 * Settings are not the same on every platform. The Windows System Bar controls a
 * real desktop window and keyboard shortcuts only exist where there is a keyboard,
 * so those sections are hidden on Android and in the browser instead of being
 * shown with controls that cannot do anything.
 */
export type SettingsPlatform = 'android' | 'windows' | 'other';

export function settingsPlatform(input: { platform?: string; runtime?: string }): SettingsPlatform {
  const platform = (input.platform ?? '').toLowerCase();
  const runtime = (input.runtime ?? '').toLowerCase();
  if (runtime !== 'tauri') return 'other';
  if (platform === 'android') return 'android';
  if (platform === 'windows') return 'windows';
  return 'other';
}

/** Sections that only make sense on one platform. Everything else is shown everywhere. */
export const SETTINGS_SECTION_PLATFORMS: Record<string, SettingsPlatform[]> = {
  'system-control-bar': ['windows'],
  shortcuts: ['windows'],
};

export function settingsSectionVisible(sectionId: string, platform: SettingsPlatform): boolean {
  const allowed = SETTINGS_SECTION_PLATFORMS[sectionId];
  return !allowed || allowed.includes(platform);
}

/** Pen settings are labelled and worded per platform, even though the page is shared. */
export function settingsPenSectionTitle(platform: SettingsPlatform): { ar: string; en: string } {
  return platform === 'android'
    ? { ar: 'إعدادات القلم', en: 'Pen settings' }
    : { ar: 'قلم TACT', en: 'TACT pen' };
}
