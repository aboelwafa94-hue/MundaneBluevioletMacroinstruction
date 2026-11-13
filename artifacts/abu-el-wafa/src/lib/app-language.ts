export type AppLanguage = 'ar' | 'en';

export function normalizeAppLanguage(value: unknown): AppLanguage {
  return value === 'en' ? 'en' : 'ar';
}

export function localizeText(arabic: string, english: string, language: AppLanguage, showSecondaryEnglish = false) {
  if (language === 'en') return english;
  return showSecondaryEnglish ? `${arabic} · ${english}` : arabic;
}

export function applyAppLanguage(root: HTMLElement, language: AppLanguage) {
  root.lang = language;
  root.dir = language === 'ar' ? 'rtl' : 'ltr';
  root.dataset.appLanguage = language;
}
