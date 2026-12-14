export const CHATGPT_OFFICIAL_URL = 'https://chatgpt.com/';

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
