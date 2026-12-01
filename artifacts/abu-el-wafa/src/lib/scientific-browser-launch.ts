import { invoke } from '@tauri-apps/api/core';
import { isWindowsDesktopRuntime } from '@/lib/system-control-bar';

export type BrowserLaunchResult = 'opened' | 'unsupported' | 'failed';

export function scientificBrowserAvailable(): boolean {
  return isWindowsDesktopRuntime();
}

/** Opens the Scientific Browser. The PDF reader window is not touched: the browser is its own window. */
export async function openScientificBrowser(url?: string): Promise<BrowserLaunchResult> {
  if (!scientificBrowserAvailable()) return 'unsupported';
  try {
    await invoke('browser_open', { url: url ?? null });
    return 'opened';
  } catch {
    return 'failed';
  }
}
