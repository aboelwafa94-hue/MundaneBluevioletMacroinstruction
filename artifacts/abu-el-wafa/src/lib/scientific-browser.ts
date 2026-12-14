// Scientific Browser: pure logic shared by the Windows and Android browser screens.
// No DOM, no Tauri, no storage. Remote pages never see this code.

export const SCIENTIFIC_BROWSER_HOME_URL = 'https://www.google.com/';
export const SCIENTIFIC_BROWSER_SEARCH_URL = 'https://www.google.com/search?q=';
export const SCIENTIFIC_BROWSER_MAX_TABS = 8;
export const SCIENTIFIC_BROWSER_QUICK_SITES = [
  { id: 'sketchfab', label: 'Sketchfab', url: 'https://sketchfab.com/' },
  { id: 'nih3d', label: 'NIH 3D', url: 'https://3d.nih.gov/' },
  { id: 'nasa3d', label: 'NASA 3D', url: 'https://science.nasa.gov/3d-resources/' },
] as const;

export type BrowserUrlResult =
  | { ok: true; url: string; kind: 'url' | 'search' }
  | { ok: false; reason: 'empty' | 'blocked-scheme' | 'invalid' };

const SCHEME_RE = /^([a-z][a-z0-9+.-]*):/i;
const HOST_LIKE_RE = /^([a-z0-9-]+(\.[a-z0-9-]+)+|(\d{1,3}\.){3}\d{1,3})(:\d+)?([/?#].*)?$/i;

/**
 * Hosts that must never load in the browser. Tauri treats `tauri.localhost` and any `<protocol>.localhost`
 * as the app's own (local, privileged) origin on Windows and Android, so every `.localhost` name is blocked,
 * plus loopback and private network addresses.
 */
export function isBlockedBrowserHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')
    || host.endsWith('.lan') || host.endsWith('.home') || host.endsWith('.home.arpa')) return true;
  if (host === '::1' || host === '::' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) return host.includes(':');
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168);
  }
  return false;
}

/** Only plain web pages may be opened. Everything else (file:, data:, javascript:, tauri:, ipc:, blob:, about:) is refused. */
export function isAllowedBrowserUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.length > 0 && !url.username && !url.password && !isBlockedBrowserHost(url.hostname);
  } catch {
    return false;
  }
}

/** Turns what the user typed in the address bar into a URL, or a web search when it is not an address. */
export function resolveBrowserInput(input: string): BrowserUrlResult {
  const text = input.trim();
  if (!text) return { ok: false, reason: 'empty' };
  const scheme = SCHEME_RE.exec(text);
  const hasAuthorityScheme = scheme && /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  if (scheme && (hasAuthorityScheme || !/^[^:\s]+:\d+/.test(text))) {
    const name = scheme[1].toLowerCase();
    if (name === 'http' || name === 'https') {
      return isAllowedBrowserUrl(text) ? { ok: true, url: new URL(text).toString(), kind: 'url' } : { ok: false, reason: 'invalid' };
    }
    return { ok: false, reason: 'blocked-scheme' };
  }
  if (!/\s/.test(text) && HOST_LIKE_RE.test(text)) {
    const candidate = `https://${text}`;
    if (isAllowedBrowserUrl(candidate)) return { ok: true, url: new URL(candidate).toString(), kind: 'url' };
  }
  return { ok: true, url: `${SCIENTIFIC_BROWSER_SEARCH_URL}${encodeURIComponent(text)}`, kind: 'search' };
}

export type BrowserTab = {
  id: string;
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
};

export type BrowserTabsState = {
  tabs: BrowserTab[];
  activeId: string | null;
  nextSeq: number;
};

export const emptyBrowserTabsState: BrowserTabsState = { tabs: [], activeId: null, nextSeq: 1 };

export function browserTabLabel(seq: number): string {
  return `sci-tab-${seq}`;
}

export function openBrowserTab(state: BrowserTabsState, url: string = SCIENTIFIC_BROWSER_HOME_URL): { state: BrowserTabsState; tab: BrowserTab | null } {
  if (state.tabs.length >= SCIENTIFIC_BROWSER_MAX_TABS || !isAllowedBrowserUrl(url)) return { state, tab: null };
  const tab: BrowserTab = { id: browserTabLabel(state.nextSeq), url, title: '', loading: true, canGoBack: false, canGoForward: false };
  return { state: { tabs: [...state.tabs, tab], activeId: tab.id, nextSeq: state.nextSeq + 1 }, tab };
}

/** Tab ids come from the native side (it owns the webviews). Registers a tab it announced. */
export function registerBrowserTab(state: BrowserTabsState, id: string, url: string, activate = true): BrowserTabsState {
  if (state.tabs.some((tab) => tab.id === id)) return activate ? activateBrowserTab(state, id) : state;
  if (state.tabs.length >= SCIENTIFIC_BROWSER_MAX_TABS || !/^sci-tab-\d+$/.test(id)) return state;
  const tab: BrowserTab = { id, url: isAllowedBrowserUrl(url) ? url : '', title: '', loading: true, canGoBack: false, canGoForward: false };
  return { tabs: [...state.tabs, tab], activeId: activate ? id : state.activeId, nextSeq: state.nextSeq };
}

export function closeBrowserTab(state: BrowserTabsState, id: string): BrowserTabsState {
  const index = state.tabs.findIndex((tab) => tab.id === id);
  if (index < 0) return state;
  const tabs = state.tabs.filter((tab) => tab.id !== id);
  let activeId = state.activeId;
  if (activeId === id) activeId = tabs.length ? tabs[Math.min(index, tabs.length - 1)].id : null;
  return { ...state, tabs, activeId };
}

export function activateBrowserTab(state: BrowserTabsState, id: string): BrowserTabsState {
  return state.tabs.some((tab) => tab.id === id) ? { ...state, activeId: id } : state;
}

export function patchBrowserTab(state: BrowserTabsState, id: string, patch: Partial<Omit<BrowserTab, 'id'>>): BrowserTabsState {
  if (patch.url !== undefined && !isAllowedBrowserUrl(patch.url)) return state;
  return { ...state, tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, ...patch } : tab)) };
}

export function browserTabTitle(tab: BrowserTab): string {
  if (tab.title.trim()) return tab.title.trim().slice(0, 40);
  try {
    return new URL(tab.url).hostname.replace(/^www\./, '');
  } catch {
    return '...';
  }
}
