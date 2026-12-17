import { invoke, isTauri } from '@tauri-apps/api/core';
import { androidBridge, scientificBrowserPlatform } from '@/lib/staged-downloads';
import { openScientificBrowser, restoreScientificBrowserPanel } from '@/lib/scientific-browser-launch';
import { validateAiAssistantUrl, type AiAssistantSite } from '@/lib/ai-assistant-sites';

export type AiAssistantOpenResult = 'opened' | 'blocked' | 'unsupported' | 'failed';
type BrowserPopup = Pick<Window, 'opener'>;
type OpenNewTab = (url: string, target: string) => BrowserPopup | null;

export function openAiAssistantWebTab(
  url: string,
  openWindow: OpenNewTab = (target, windowTarget) => window.open(target, windowTarget),
): boolean {
  const result = validateAiAssistantUrl(url);
  if (!result.ok) return false;
  const popup = openWindow(result.url, '_blank');
  if (!popup) return false;
  popup.opener = null;
  return true;
}

export async function openAiAssistantSite(
  site: AiAssistantSite,
  openWindow?: OpenNewTab,
): Promise<AiAssistantOpenResult> {
  const result = validateAiAssistantUrl(site.url);
  if (!result.ok) return 'blocked';
  if (isTauri()) {
    const opened = await openScientificBrowser(result.url, {
      focusedPanel: true,
      persistentSiteData: true,
    });
    return opened;
  }
  return openAiAssistantWebTab(result.url, openWindow) ? 'opened' : 'blocked';
}

export function restoreAiAssistantSite(
  url: string | undefined,
  panelBounds?: { width?: number; height?: number; x?: number; y?: number },
): Promise<AiAssistantOpenResult> {
  if (!url) return Promise.resolve('failed');
  return restoreScientificBrowserPanel(url, true, panelBounds);
}

export async function clearAiAssistantSiteData(): Promise<void> {
  const platform = scientificBrowserPlatform();
  if (platform === 'android') {
    const bridge = androidBridge();
    if (typeof bridge?.clearAssistantWebsiteData !== 'function' || !bridge.clearAssistantWebsiteData()) {
      throw new Error('Assistant browser data could not be cleared.');
    }
    return;
  }
  if (platform === 'windows') {
    await invoke('browser_clear_assistant_website_data');
    return;
  }
  throw new Error('This browser controls website data outside the app.');
}
