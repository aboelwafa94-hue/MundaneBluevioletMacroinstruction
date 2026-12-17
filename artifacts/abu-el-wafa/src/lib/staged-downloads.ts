import { invoke } from '@tauri-apps/api/core';
import { isWindowsDesktopRuntime } from '@/lib/system-control-bar';

export type StagedDownload = { fileName: string; size: number };

/** The Android-only bridge exposed by MainActivity to the app's own local pages. */
export type AndroidSciBrowserBridge = {
  open(url: string | null, focusedPanel: boolean, width: number, height: number, x: number, y: number): void;
  openAssistant(url: string | null, focusedPanel: boolean, width: number, height: number, x: number, y: number): boolean;
  clearAssistantWebsiteData(): boolean;
  assistantWebsiteStorageSupported(): boolean;
  listStaged(): string;
  readStagedChunk(fileName: string, offset: number, length: number): string;
  discardStaged(fileName: string): void;
};

const CHUNK = 1024 * 1024;

export function androidBridge(): AndroidSciBrowserBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { AewSciBrowser?: AndroidSciBrowserBridge }).AewSciBrowser;
  return bridge && typeof bridge.open === 'function' ? bridge : null;
}

export function scientificBrowserPlatform(): 'windows' | 'android' | 'none' {
  if (isWindowsDesktopRuntime()) return 'windows';
  return androidBridge() ? 'android' : 'none';
}

export function assistantWebsiteStorageSupported(): boolean {
  const platform = scientificBrowserPlatform();
  if (platform === 'windows') return true;
  if (platform === 'android') {
    const bridge = androidBridge();
    return typeof bridge?.assistantWebsiteStorageSupported === 'function' && bridge.assistantWebsiteStorageSupported() === true;
  }
  return false;
}

export function decodeBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function listStagedDownloads(): Promise<StagedDownload[]> {
  const platform = scientificBrowserPlatform();
  if (platform === 'windows') return invoke<StagedDownload[]>('browser_list_downloads');
  const bridge = androidBridge();
  if (platform === 'android' && bridge) {
    const parsed: unknown = JSON.parse(bridge.listStaged());
    return Array.isArray(parsed)
      ? parsed.filter((item): item is StagedDownload => !!item && typeof item.fileName === 'string' && typeof item.size === 'number')
      : [];
  }
  return [];
}

export async function readStagedDownload(download: StagedDownload): Promise<Uint8Array> {
  const platform = scientificBrowserPlatform();
  if (platform === 'windows') return new Uint8Array(await invoke<ArrayBuffer>('browser_read_download', { fileName: download.fileName }));
  const bridge = androidBridge();
  if (!bridge) throw new Error('no browser bridge');
  const out = new Uint8Array(download.size);
  let offset = 0;
  while (offset < download.size) {
    const chunk = decodeBase64(bridge.readStagedChunk(download.fileName, offset, CHUNK));
    if (chunk.length === 0) throw new Error('short read');
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export async function discardStagedDownload(fileName: string): Promise<void> {
  const platform = scientificBrowserPlatform();
  if (platform === 'windows') await invoke('browser_discard_download', { fileName });
  else androidBridge()?.discardStaged(fileName);
}
