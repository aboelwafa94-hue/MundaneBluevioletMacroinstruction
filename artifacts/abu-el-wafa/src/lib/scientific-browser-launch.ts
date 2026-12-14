import { invoke } from '@tauri-apps/api/core';
import { androidBridge, scientificBrowserPlatform } from '@/lib/staged-downloads';

export type BrowserLaunchResult = 'opened' | 'unsupported' | 'failed';
export interface ScientificBrowserOptions {
  /** A focused in-app page hides address and tab controls while keeping navigation and resizing. */
  focusedPanel?: boolean;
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
    if (platform === 'android') androidBridge()?.open(url ?? null, options.focusedPanel === true);
    else await invoke('browser_open', { url: url ?? null, focusedPanel: options.focusedPanel === true });
    return 'opened';
  } catch {
    return 'failed';
  }
}
