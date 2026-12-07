import type { AnnObj } from '@/components/annotation-layer';
import { getAnnotations, readMiniWhiteboardLocalState, saveAnnotationBatch, saveMiniWhiteboardLocalState } from '@/lib/db';
import {
  normalizeMiniWhiteboardDocumentState,
  normalizeMiniWhiteboardTemplateLibrary,
  type MiniWhiteboardDocumentState,
  type MiniWhiteboardTemplatePreset,
} from '@/lib/mini-whiteboard';

const TEMPLATE_LIBRARY_KEY = 'abu-el-wafa-mini-whiteboard-templates-v1';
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

export function miniWhiteboardInkStorageKey(docId: string, extensionId: string): string {
  return inkKey(docId, extensionId);
}
