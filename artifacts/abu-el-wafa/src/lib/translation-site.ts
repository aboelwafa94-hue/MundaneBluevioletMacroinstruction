import { isAllowedBrowserUrl, isBlockedBrowserHost } from '@/lib/scientific-browser';

export const DEFAULT_TRANSLATION_SITE_URL = 'https://translate.google.com/';
export const TRANSLATION_SITE_URL_KEY = 'aew:translator-site-url';

export type TranslationSiteUrlError = 'required' | 'invalid' | 'https-only' | 'credentials' | 'private-host';
export type TranslationSiteUrlResult =
  | { ok: true; url: string }
  | { ok: false; error: TranslationSiteUrlError };

export const TRANSLATION_SITE_URL_ERROR_TEXT: Record<TranslationSiteUrlError, [string, string]> = {
  required: ['أدخل رابط موقع الترجمة.', 'Enter a translation website URL.'],
  invalid: ['الرابط غير صالح. أدخل رابط موقع كاملًا.', 'The URL is invalid. Enter a complete website address.'],
  'https-only': ['استخدم رابطًا يبدأ بـ https:// فقط.', 'Use an address that starts with https://.'],
  credentials: ['احذف اسم المستخدم أو كلمة المرور من الرابط.', 'Remove any username or password from the URL.'],
  'private-host': ['استخدم اسم موقع عام، ولا تضع عنوان جهاز أو شبكة محلية.', 'Use a public site name, not a device or local-network address.'],
};

export function validateTranslationSiteUrl(value: unknown): TranslationSiteUrlResult {
  if (typeof value !== 'string' || !value.trim()) return { ok: false, error: 'required' };

  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return { ok: false, error: 'invalid' };
  }

  if (url.protocol !== 'https:') return { ok: false, error: 'https-only' };
  if (url.username || url.password) return { ok: false, error: 'credentials' };

  const hostname = url.hostname.toLowerCase();
  if (isBlockedBrowserHost(hostname) || hostname.includes(':') || !hostname.includes('.')) {
    return { ok: false, error: 'private-host' };
  }
  if (!isAllowedBrowserUrl(url.href)) return { ok: false, error: 'invalid' };

  return { ok: true, url: url.href };
}
