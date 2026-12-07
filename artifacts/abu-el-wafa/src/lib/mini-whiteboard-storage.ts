import type { AnnObj } from '@/lib/annotations';
import { getAnnotations, readMiniWhiteboardLocalState, saveAnnotationBatch, saveMiniWhiteboardLocalState } from '@/lib/db';
import {
  normalizeMiniWhiteboardDocumentState,
  normalizeMiniWhiteboardTemplateLibrary,
  type MiniWhiteboardDocumentState,
  type MiniWhiteboardTemplatePreset,
} from '@/lib/mini-whiteboard';

const TEMPLATE_LIBRARY_KEY = 'abu-el-wafa-mini-whiteboard-templates-v1';
const GLOBAL_PRESET_KEY = 'abu-el-wafa-mini-whiteboard-global-preset-v1';
const GLOBAL_PRESET_CHANGE_EVENT = 'aew:mini-whiteboard-global-preset-change';
const inkKey = (docId: string, extensionId: string) => `${docId}::mini-whiteboard::ink::${extensionId}`;

export async function loadMiniWhiteboardDocument(docId: string): Promise<{
  state: MiniWhiteboardDocumentState;
  inkByExtension: Record<string, AnnObj[]>;
}> {
  const state = normalizeMiniWhiteboardDocumentState(await readMiniWhiteboardLocalState(docId));
  const entries = await Promise.all(state.extensions.map(async ({ id }) => [id, await getAnnotations(inkKey(docId, id))] as const));
  return { state, inkByExtension: Object.fromEntries(entries) };
}

export async function saveMiniWhiteboardDocumentState(docId: string, state: MiniWhiteboardDocumentState): Promise<void> {
  await saveMiniWhiteboardLocalState(docId, normalizeMiniWhiteboardDocumentState(state));
}

export async function saveMiniWhiteboardInk(docId: string, extensionId: string, objects: AnnObj[]): Promise<void> {
  await saveAnnotationBatch(docId, [[inkKey(docId, extensionId), objects]]);
}

export function readMiniWhiteboardTemplateLibrary(): MiniWhiteboardTemplatePreset[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(TEMPLATE_LIBRARY_KEY) ?? '[]');
    return normalizeMiniWhiteboardTemplateLibrary(parsed).slice(0, 12);
  } catch {
    return [];
  }
}

export function writeMiniWhiteboardTemplateLibrary(templates: MiniWhiteboardTemplatePreset[]): void {
  const normalized = normalizeMiniWhiteboardTemplateLibrary(templates).slice(0, 12);
  const encoded = JSON.stringify(normalized);
  if (encoded.length > 3_800_000) throw new Error('حجم قوالب السبورة كبير جدًا؛ احذف صورة أو اختر صورة أصغر.');
  localStorage.setItem(TEMPLATE_LIBRARY_KEY, encoded);
}

export function readMiniWhiteboardGlobalPreset(): MiniWhiteboardTemplatePreset | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(GLOBAL_PRESET_KEY) ?? 'null');
    return normalizeMiniWhiteboardTemplateLibrary([parsed])[0] ?? null;
  } catch {
    return null;
  }
}

export function subscribeMiniWhiteboardGlobalPreset(
  onChange: (preset: MiniWhiteboardTemplatePreset | null) => void,
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const refresh = () => onChange(readMiniWhiteboardGlobalPreset());
  const onStorage = (event: StorageEvent) => {
    if (event.key === GLOBAL_PRESET_KEY) refresh();
  };
  window.addEventListener(GLOBAL_PRESET_CHANGE_EVENT, refresh);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(GLOBAL_PRESET_CHANGE_EVENT, refresh);
    window.removeEventListener('storage', onStorage);
  };
}

export function writeMiniWhiteboardGlobalPreset(preset: Partial<MiniWhiteboardTemplatePreset>): MiniWhiteboardTemplatePreset {
  const normalized = normalizeMiniWhiteboardTemplateLibrary([{
    ...preset,
    id: 'mini-whiteboard-global-default',
    name: 'الإعداد العام',
    isDefault: true,
    createdAt: Date.now(),
  }])[0];
  if (!normalized) throw new Error('تعذر حفظ إعدادات الميني بورد العامة.');
  const encoded = JSON.stringify(normalized);
  if (encoded.length > 3_800_000) throw new Error('حجم إعدادات السبورة كبير جدًا؛ اختر صورة أصغر.');
  localStorage.setItem(GLOBAL_PRESET_KEY, encoded);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(GLOBAL_PRESET_CHANGE_EVENT));
  return normalized;
}

export function miniWhiteboardInkStorageKey(docId: string, extensionId: string): string {
  return inkKey(docId, extensionId);
}
