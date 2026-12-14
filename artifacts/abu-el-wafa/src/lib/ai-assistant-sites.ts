import { isAllowedBrowserUrl, isBlockedBrowserHost } from '@/lib/scientific-browser';

export const AI_ASSISTANT_SETTINGS_KEY = 'aew:ai-assistant-sites';
export const AI_ASSISTANT_SETTINGS_CHANGED_EVENT = 'aew:ai-assistant-sites-changed';
export const AI_ASSISTANT_SITE_LIMIT = 10;

export type AiAssistantIcon = 'chatgpt' | 'gemini' | 'claude' | 'custom';
export type AiAssistantSite = {
  id: string;
  name: string;
  url: string;
  icon: AiAssistantIcon;
  enabled: boolean;
  builtIn: boolean;
};
export type AiAssistantSettings = {
  sites: AiAssistantSite[];
  defaultSiteId: string;
};
export type AiAssistantUrlError = 'empty' | 'invalid' | 'https' | 'credentials' | 'private-host';
export type AiAssistantUrlResult = { ok: true; url: string } | { ok: false; error: AiAssistantUrlError };

export const DEFAULT_AI_ASSISTANT_SITES: AiAssistantSite[] = [
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/', icon: 'chatgpt', enabled: true, builtIn: true },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/app', icon: 'gemini', enabled: true, builtIn: true },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai/', icon: 'claude', enabled: true, builtIn: true },
];

export const AI_ASSISTANT_URL_ERROR_TEXT: Record<AiAssistantUrlError, [string, string]> = {
  empty: ['أدخل رابط الموقع.', 'Enter a website URL.'],
  invalid: ['الرابط غير صالح.', 'The URL is invalid.'],
  https: ['استخدم رابط HTTPS آمنًا.', 'Use a secure HTTPS URL.'],
  credentials: ['احذف اسم المستخدم وكلمة المرور من الرابط.', 'Remove the username and password from the URL.'],
  'private-host': ['استخدم اسم موقع عام، وليس عنوان جهاز أو شبكة محلية.', 'Use a public website, not a device or local-network address.'],
};

export function validateAiAssistantUrl(raw: string): AiAssistantUrlResult {
  const text = raw.trim();
  if (!text) return { ok: false, error: 'empty' };
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, error: 'invalid' };
  }
  if (url.protocol !== 'https:') return { ok: false, error: 'https' };
  if (url.username || url.password) return { ok: false, error: 'credentials' };
  const host = url.hostname.toLowerCase();
  if (isBlockedBrowserHost(host) || host.includes(':') || !host.includes('.') || !isAllowedBrowserUrl(url.href)) {
    return { ok: false, error: 'private-host' };
  }
  return { ok: true, url: url.href };
}

export function normalizeAiAssistantSettings(value: unknown): AiAssistantSettings {
  const input = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const storedSites = Array.isArray(input.sites) ? input.sites : [];
  const storedById = new Map<string, Record<string, unknown>>();
  for (const value of storedSites) {
    if (!value || typeof value !== 'object') continue;
    const entry = value as Record<string, unknown>;
    if (typeof entry.id === 'string') storedById.set(entry.id, entry);
  }

  const sites = DEFAULT_AI_ASSISTANT_SITES.map((site) => ({
    ...site,
    enabled: storedById.get(site.id)?.enabled === false ? false : true,
  }));
  const knownIds = new Set(sites.map(({ id }) => id));
  for (const entry of storedSites) {
    if (!entry || typeof entry !== 'object' || sites.length >= AI_ASSISTANT_SITE_LIMIT) continue;
    const stored = entry as Record<string, unknown>;
    const id = typeof stored.id === 'string' ? stored.id : '';
    if (!id.startsWith('custom-') || knownIds.has(id)) continue;
    const name = typeof stored.name === 'string' ? stored.name.trim().slice(0, 40) : '';
    const validation = typeof stored.url === 'string' ? validateAiAssistantUrl(stored.url) : null;
    if (!name || !validation?.ok) continue;
    sites.push({ id, name, url: validation.url, icon: 'custom', enabled: stored.enabled !== false, builtIn: false });
    knownIds.add(id);
  }

  if (!sites.some(({ enabled: isEnabled }) => isEnabled) && sites[0]) {
    sites[0] = { ...sites[0], enabled: true };
  }
  const enabled = sites.filter(({ enabled: isEnabled }) => isEnabled);
  const requestedDefault = typeof input.defaultSiteId === 'string' ? input.defaultSiteId : '';
  const defaultSiteId = enabled.some(({ id }) => id === requestedDefault)
    ? requestedDefault
    : enabled[0]?.id ?? sites[0]?.id ?? DEFAULT_AI_ASSISTANT_SITES[0].id;
  return { sites, defaultSiteId };
}

export function readAiAssistantSettings(storage?: Pick<Storage, 'getItem'>): AiAssistantSettings {
  try {
    const target = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage);
    const raw = target?.getItem(AI_ASSISTANT_SETTINGS_KEY);
    return normalizeAiAssistantSettings(raw ? JSON.parse(raw) as unknown : null);
  } catch {
    return normalizeAiAssistantSettings(null);
  }
}

export function writeAiAssistantSettings(
  settings: AiAssistantSettings,
  storage?: Pick<Storage, 'setItem'>,
): AiAssistantSettings {
  const normalized = normalizeAiAssistantSettings(settings);
  const target = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage);
  if (!target) throw new Error('Local storage is unavailable.');
  target.setItem(AI_ASSISTANT_SETTINGS_KEY, JSON.stringify(normalized));
  if (typeof window !== 'undefined' && !storage) {
    window.dispatchEvent(new CustomEvent(AI_ASSISTANT_SETTINGS_CHANGED_EVENT, { detail: normalized }));
  }
  return normalized;
}

export function enabledAiAssistantSites(settings: AiAssistantSettings): AiAssistantSite[] {
  const enabled = settings.sites.filter((site) => site.enabled);
  return enabled.sort((left, right) => Number(right.id === settings.defaultSiteId) - Number(left.id === settings.defaultSiteId));
}
