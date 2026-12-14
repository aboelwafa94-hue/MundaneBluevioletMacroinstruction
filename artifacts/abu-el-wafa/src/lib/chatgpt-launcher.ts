import { isTauri } from '@tauri-apps/api/core';
import { openScientificBrowser } from '@/lib/scientific-browser-launch';

export const CHATGPT_OFFICIAL_URL = 'https://chatgpt.com/';
export type ChatGPTLaunchResult = 'opened' | 'blocked' | 'unsupported' | 'failed';

type BrowserPopup = Pick<Window, 'opener'>;
type OpenNewTab = (url: string, target: string) => BrowserPopup | null;

/**
 * Open the fixed official site in a separate web tab. Clearing opener prevents
 * the external page from navigating the Abu El Wafa tab back to another URL.
 */
export function openChatGPTWebTab(
  openWindow: OpenNewTab = (url, target) => window.open(url, target),
): boolean {
  const popup = openWindow(CHATGPT_OFFICIAL_URL, '_blank');
  if (!popup) return false;
  popup.opener = null;
  return true;
}

/**
 * Native builds use the persistent, isolated assistant-site profile. The browser
 * version falls back to a separate tab because remote sites can reject embedding.
 */
export async function openChatGPT(): Promise<ChatGPTLaunchResult> {
  if (isTauri()) {
    const result = await openScientificBrowser(CHATGPT_OFFICIAL_URL, {
      focusedPanel: true,
      persistentSiteData: true,
    });
    return result;
  }
  return openChatGPTWebTab() ? 'opened' : 'blocked';
}
