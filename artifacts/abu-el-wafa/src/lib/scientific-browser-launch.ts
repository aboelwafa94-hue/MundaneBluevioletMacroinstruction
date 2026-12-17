import { invoke } from '@tauri-apps/api/core';
import { androidBridge, scientificBrowserPlatform } from '@/lib/staged-downloads';

export type BrowserLaunchResult = 'opened' | 'unsupported' | 'failed';
export interface ScientificBrowserOptions {
  /** A focused in-app page hides address and tab controls while keeping navigation and resizing. */
  focusedPanel?: boolean;
  /** Use the separately stored browser profile reserved for user-selected AI assistant websites. */
  persistentSiteData?: boolean;
  /** Reopen a minimized floating panel at its previous dimensions and position. */
  panelBounds?: { width?: number; height?: number; x?: number; y?: number };
}

export function scientificBrowserAvailable(): boolean {
  return scientificBrowserPlatform() !== 'none';
}

/**
 * Opens the Scientific Browser. Windows: its own native window with tabs. Android: its own Activity.
 * The PDF reader is not touched on either platform.
 */
export async function openScientificBrowser(url?: string, options: ScientificBrowserOptions = {}): Promise<BrowserLaunchResult> {
  const platform = scientificBrowserPlatform();
  if (platform === 'none') return 'unsupported';
  try {
    if (platform === 'android') {
      const bridge = androidBridge();
      const bounds = options.panelBounds;
      const width = bounds?.width ?? -1;
      const height = bounds?.height ?? -1;
      const x = bounds?.x ?? -1;
      const y = bounds?.y ?? -1;
      if (options.persistentSiteData) {
        if (typeof bridge?.openAssistant !== 'function' || !bridge.openAssistant(url ?? null, options.focusedPanel === true, width, height, x, y)) return 'unsupported';
      }
      else bridge?.open(url ?? null, options.focusedPanel === true, width, height, x, y);
    } else {
      await invoke('browser_open', {
        url: url ?? null,
        focusedPanel: options.focusedPanel === true,
        persistentSiteData: options.persistentSiteData === true,
      });
    }
    return 'opened';
  } catch {
    return 'failed';
  }
}

/** Restores the native browser window on Windows or recreates the isolated Android WebView panel. */
export async function restoreScientificBrowserPanel(
  url: string | undefined,
  assistant: boolean,
  panelBounds?: ScientificBrowserOptions['panelBounds'],
): Promise<BrowserLaunchResult> {
  const platform = scientificBrowserPlatform();
  if (platform === 'windows') {
    try {
      await invoke('browser_restore', { assistant });
      return 'opened';
    } catch {
      return 'failed';
    }
  }
  if (platform === 'android') {
    if (!url) return 'failed';
    return openScientificBrowser(url, {
      focusedPanel: true,
      persistentSiteData: assistant,
      panelBounds,
    });
  }
  return url ? openScientificBrowser(url, { focusedPanel: true }) : 'unsupported';
}
