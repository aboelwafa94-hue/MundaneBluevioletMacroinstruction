import { useCallback, useEffect, useState } from 'react';
import { deleteBlob, getBlob, putBlob, uid } from './db';
import { SCIENTIFIC_DIAGRAMS, renderScientificDiagramSvg } from './scientific-diagram-assets';
import {
  SCIENTIFIC_CATEGORIES,
  type LocalizedText,
  type ScientificCategory,
  type ScientificDiagramEntry,
  type ScientificDiagramMetadata,
  type ScientificDiagramMetadataPatch,
  type ScientificDiagramSeed,
  type ScientificSource,
} from './scientific-library-types';

const STORAGE_KEY = 'aew:scientific-library:v1';
const ASSET_KEY_PREFIX = 'aew:science-library:asset:';
const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
const allowedImageTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']);
const allowedImageExtensions = /\.(png|jpe?g|webp|svg)$/i;
const categorySet = new Set<string>(SCIENTIFIC_CATEGORIES);
const seedById = new Map(SCIENTIFIC_DIAGRAMS.map((diagram) => [diagram.id, diagram]));

type UserOverride = Partial<ScientificDiagramMetadata> & {
  favorite?: boolean;
  lastOpenedAt?: number | null;
  updatedAt?: number;
};

type CustomDiagram = ScientificDiagramMetadata & {
  id: string;
  keyPoints: LocalizedText[];
  source: ScientificSource;
  assetKey: string | null;
  basedOnId: string | null;
  favorite: boolean;
  lastOpenedAt: number | null;
  createdAt: number;
  updatedAt: number;
};

type SavedLibrary = {
  version: 1;
  overrides: Record<string, UserOverride>;
  custom: CustomDiagram[];
};

const emptyState = (): SavedLibrary => ({ version: 1, overrides: {}, custom: [] });
const normalizeLocalized = (value: unknown, fallback: LocalizedText): LocalizedText => {
  if (!value || typeof value !== 'object') return fallback;
  const candidate = value as Partial<LocalizedText>;
  return {
    ar: typeof candidate.ar === 'string' ? candidate.ar.slice(0, 180).trim() : fallback.ar,
    en: typeof candidate.en === 'string' ? candidate.en.slice(0, 180).trim() : fallback.en,
  };
};
const normalizeKeywords = (value: unknown, fallback: string[] = []) => (
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string').map((item) => item.trim().slice(0, 48)).filter(Boolean).slice(0, 24)
    : fallback
);
const normalizeCategory = (value: unknown, fallback: ScientificCategory): ScientificCategory => (
  typeof value === 'string' && categorySet.has(value) ? value as ScientificCategory : fallback
);
const normalizeText = (value: unknown, fallback: string, max = 120) => (
  typeof value === 'string' ? value.trim().slice(0, max) : fallback
);

function readSavedLibrary(): SavedLibrary {
  if (typeof localStorage === 'undefined') throw new Error('التخزين المحلي غير متاح؛ لم يتم تغيير المكتبة العلمية.');
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return emptyState();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('تعذر قراءة بيانات المكتبة العلمية المحلية. لم يتم تعديلها.');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('بيانات المكتبة العلمية غير صالحة. لم يتم تعديلها.');
  const value = parsed as Partial<SavedLibrary>;
  if (value.version !== 1 || !value.overrides || typeof value.overrides !== 'object' || !Array.isArray(value.custom)) {
    throw new Error('إصدار بيانات المكتبة العلمية غير مدعوم. لم يتم تعديلها.');
  }
  return {
    version: 1,
    overrides: value.overrides as Record<string, UserOverride>,
    custom: value.custom.filter((entry): entry is CustomDiagram => (
      !!entry && typeof entry.id === 'string' && typeof entry.title === 'object' &&
      typeof entry.category === 'string' && categorySet.has(entry.category) &&
      Array.isArray(entry.keywords) && Array.isArray(entry.keyPoints) &&
      (entry.assetKey === null || typeof entry.assetKey === 'string') &&
      (entry.basedOnId === null || typeof entry.basedOnId === 'string')
    )),
  };
}

function writeSavedLibrary(state: SavedLibrary) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('aew:scientific-library-change'));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      throw new Error('مساحة التخزين المحلي ممتلئة. لم يتم حفظ التغيير.');
    }
    throw error;
  }
}

function normalizeSeed(seed: ScientificDiagramSeed, saved: SavedLibrary): ScientificDiagramEntry {
  const override = saved.overrides[seed.id] ?? {};
  return {
    id: seed.id,
    title: normalizeLocalized(override.title, seed.title),
    description: normalizeLocalized(override.description, seed.description),
    category: normalizeCategory(override.category, seed.category),
    stage: normalizeText(override.stage, seed.stage, 80),
    grade: normalizeText(override.grade, seed.grade, 100),
    curriculumYear: normalizeText(override.curriculumYear, seed.curriculumYear, 80),
    chapter: normalizeText(override.chapter, seed.chapter, 120),
    lesson: normalizeText(override.lesson, seed.lesson, 120),
    topic: normalizeText(override.topic, seed.topic, 120),
    keywords: normalizeKeywords(override.keywords, seed.keywords),
    keyPoints: seed.keyPoints,
    illustration: seed.illustration,
    source: seed.source,
    favorite: override.favorite === true,
    lastOpenedAt: typeof override.lastOpenedAt === 'number' && Number.isFinite(override.lastOpenedAt) ? override.lastOpenedAt : null,
    isCustom: false,
    assetKey: null,
    basedOnId: null,
    createdAt: 0,
    updatedAt: typeof override.updatedAt === 'number' ? override.updatedAt : 0,
  };
}

function normalizeCustom(entry: CustomDiagram): ScientificDiagramEntry {
  const seed = entry.basedOnId ? seedById.get(entry.basedOnId) : undefined;
  return {
    ...entry,
    title: normalizeLocalized(entry.title, seed?.title ?? { ar: 'رسم مستورد', en: 'Imported diagram' }),
    description: normalizeLocalized(entry.description, seed?.description ?? { ar: '', en: '' }),
    category: normalizeCategory(entry.category, seed?.category ?? 'general-science'),
    stage: normalizeText(entry.stage, seed?.stage ?? '', 80),
    grade: normalizeText(entry.grade, seed?.grade ?? '', 100),
    curriculumYear: normalizeText(entry.curriculumYear, seed?.curriculumYear ?? '', 80),
    chapter: normalizeText(entry.chapter, seed?.chapter ?? '', 120),
    lesson: normalizeText(entry.lesson, seed?.lesson ?? '', 120),
    topic: normalizeText(entry.topic, seed?.topic ?? '', 120),
    keywords: normalizeKeywords(entry.keywords),
    keyPoints: Array.isArray(entry.keyPoints) ? entry.keyPoints : seed?.keyPoints ?? [],
    illustration: seed?.illustration ?? '',
    source: entry.source ?? seed?.source ?? {
      title: 'استيراد شخصي',
      license: 'Imported by the user; rights not verified by the app.',
      attribution: 'Provided by the user; verify usage rights before sharing.',
    },
    favorite: entry.favorite === true,
    lastOpenedAt: typeof entry.lastOpenedAt === 'number' && Number.isFinite(entry.lastOpenedAt) ? entry.lastOpenedAt : null,
    isCustom: true,
    assetKey: entry.assetKey,
    basedOnId: entry.basedOnId,
    createdAt: Number.isFinite(entry.createdAt) ? entry.createdAt : Date.now(),
    updatedAt: Number.isFinite(entry.updatedAt) ? entry.updatedAt : Date.now(),
  };
}

export function listScientificDiagramEntries(): ScientificDiagramEntry[] {
  const saved = readSavedLibrary();
  const builtIn = SCIENTIFIC_DIAGRAMS.map((seed) => normalizeSeed(seed, saved));
  const custom = saved.custom.map(normalizeCustom);
  return [...builtIn, ...custom];
}

function persistBuiltInOverride(id: string, patch: UserOverride) {
  const saved = readSavedLibrary();
  if (!seedById.has(id)) throw new Error('الرسم العلمي غير موجود.');
  saved.overrides[id] = { ...saved.overrides[id], ...patch, updatedAt: Date.now() };
  writeSavedLibrary(saved);
}

function persistCustomEntry(id: string, patch: Partial<CustomDiagram>) {
  const saved = readSavedLibrary();
  const index = saved.custom.findIndex((entry) => entry.id === id);
  if (index < 0) throw new Error('الرسم المخصص غير موجود.');
  saved.custom[index] = { ...saved.custom[index], ...patch, updatedAt: Date.now() };
  writeSavedLibrary(saved);
}

function normalizeMetadataPatch(entry: ScientificDiagramEntry, patch: ScientificDiagramMetadataPatch): ScientificDiagramMetadata {
  const next = { ...entry, ...patch };
  const title = normalizeLocalized(next.title, entry.title);
  if (!title.ar && !title.en) throw new Error('اكتب اسم الرسم بالعربية أو الإنجليزية.');
  if (!categorySet.has(next.category)) throw new Error('اختر فئة علمية صحيحة.');
  return {
    title,
    description: normalizeLocalized(next.description, entry.description),
    category: next.category,
    stage: normalizeText(next.stage, '', 80),
    grade: normalizeText(next.grade, '', 100),
    curriculumYear: normalizeText(next.curriculumYear, '', 80),
    chapter: normalizeText(next.chapter, '', 120),
    lesson: normalizeText(next.lesson, '', 120),
    topic: normalizeText(next.topic, '', 120),
    keywords: normalizeKeywords(next.keywords),
  };
}

export function saveScientificDiagramMetadata(id: string, patch: ScientificDiagramMetadataPatch) {
  const entry = listScientificDiagramEntries().find((item) => item.id === id);
  if (!entry) throw new Error('الرسم العلمي غير موجود.');
  const metadata = normalizeMetadataPatch(entry, patch);
  if (entry.isCustom) persistCustomEntry(id, metadata);
  else persistBuiltInOverride(id, metadata);
}

export function setScientificDiagramFavorite(id: string, favorite: boolean) {
  const entry = listScientificDiagramEntries().find((item) => item.id === id);
  if (!entry) throw new Error('الرسم العلمي غير موجود.');
  if (entry.isCustom) persistCustomEntry(id, { favorite });
  else persistBuiltInOverride(id, { favorite });
}

export function markScientificDiagramOpened(id: string, openedAt = Date.now()) {
  const entry = listScientificDiagramEntries().find((item) => item.id === id);
  if (!entry) throw new Error('الرسم العلمي غير موجود.');
  if (entry.isCustom) persistCustomEntry(id, { lastOpenedAt: openedAt });
  else persistBuiltInOverride(id, { lastOpenedAt: openedAt });
}

export function getScientificDiagramSeed(id: string): ScientificDiagramSeed | undefined {
  return seedById.get(id);
}

export async function getScientificDiagramBlob(entry: ScientificDiagramEntry, language: 'ar' | 'en' = 'ar'): Promise<Blob | undefined> {
  if (entry.assetKey) return getBlob(entry.assetKey);
  const baseId = entry.basedOnId ?? entry.id;
  const seed = seedById.get(baseId);
  if (!seed) return undefined;
  const svg = renderScientificDiagramSvg({
    id: seed.id,
    title: entry.title,
    keyPoints: entry.keyPoints,
  }, language);
  return new Blob([svg], { type: 'image/svg+xml' });
}

export function sanitizeImportedSvg(source: string): string {
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') {
    throw new Error('لا يمكن فحص ملف SVG في هذه البيئة. جرّب PNG أو WebP.');
  }
  if (source.length > MAX_IMPORT_BYTES) throw new Error('ملف SVG أكبر من الحد الآمن.');
  const document = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (document.querySelector('parsererror')) throw new Error('ملف SVG غير صالح.');
  const root = document.documentElement;
  if (root.localName.toLowerCase() !== 'svg') throw new Error('الملف لا يحتوي على رسم SVG.');
  root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  document.querySelectorAll('script, foreignObject, iframe, object, embed, audio, video, style').forEach((node) => node.remove());
  for (const element of Array.from(document.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      const externalReference = /^(?:https?:|\/\/|javascript:|data:)/i.test(value);
      if (name.startsWith('on') || name === 'src' || name === 'srcset' || ((name === 'href' || name.endsWith(':href')) && externalReference)) {
        element.removeAttribute(attribute.name);
      } else if ((name === 'style' || value.toLowerCase().includes('url(')) && /url\(\s*["']?(?!#)/i.test(value)) {
        element.removeAttribute(attribute.name);
      }
    }
  }
  if (!root.getAttribute('viewBox')) {
    const width = Number.parseFloat(root.getAttribute('width') ?? '');
    const height = Number.parseFloat(root.getAttribute('height') ?? '');
    if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
      root.setAttribute('viewBox', `0 0 ${width} ${height}`);
    } else {
      root.setAttribute('viewBox', '0 0 800 600');
    }
  }
  return new XMLSerializer().serializeToString(root);
}

function imageFileType(file: File) {
  const name = file.name.toLowerCase();
  const extensionType = name.endsWith('.png') ? 'image/png'
    : name.endsWith('.jpg') || name.endsWith('.jpeg') ? 'image/jpeg'
      : name.endsWith('.webp') ? 'image/webp'
        : name.endsWith('.svg') ? 'image/svg+xml' : '';
  if (!extensionType || !allowedImageTypes.has(extensionType)) return '';
  if (file.type && file.type !== extensionType && !(extensionType === 'image/jpeg' && file.type === 'image/jpg')) return '';
  return extensionType;
}

async function hasExpectedRasterSignature(file: File, type: string) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (type === 'image/png') return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  if (type === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === 'image/webp') {
    return bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP';
  }
  return false;
}

export async function createCustomScientificDiagram(file: File, metadata: ScientificDiagramMetadata) {
  if (!(file instanceof File)) throw new Error('اختر ملف صورة أو SVG.');
  const type = imageFileType(file);
  if (!type || !allowedImageExtensions.test(file.name)) throw new Error('الصيغ المدعومة: SVG وPNG وJPG وWebP.');
  if (file.size <= 0 || file.size > MAX_IMPORT_BYTES) throw new Error('حجم الملف يجب أن يكون أقل من 20 ميجابايت.');
  const normalized = normalizeMetadataPatch({
    ...metadata,
    id: 'new',
    keyPoints: [],
    illustration: '',
    source: { title: '', license: '', attribution: '' },
    favorite: false,
    lastOpenedAt: null,
    isCustom: true,
    assetKey: null,
    basedOnId: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }, metadata);
  let blob: Blob = new Blob([file], { type });
  if (type === 'image/svg+xml') {
    const cleanSvg = sanitizeImportedSvg(await file.text());
    blob = new Blob([cleanSvg], { type: 'image/svg+xml' });
  } else if (!(await hasExpectedRasterSignature(file, type))) {
    throw new Error('محتوى الملف لا يطابق صيغة الصورة المختارة.');
  }
  const id = uid();
  const assetKey = `${ASSET_KEY_PREFIX}${id}`;
  const now = Date.now();
  const entry: CustomDiagram = {
    ...normalized,
    id,
    keyPoints: [],
    source: {
      title: 'استيراد شخصي',
      license: 'Imported by the user; rights not verified by the app.',
      attribution: 'Provided by the user; verify usage rights before sharing.',
    },
    assetKey,
    basedOnId: null,
    favorite: false,
    lastOpenedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await putBlob(assetKey, blob);
  try {
    const saved = readSavedLibrary();
    saved.custom.push(entry);
    writeSavedLibrary(saved);
  } catch (error) {
    await deleteBlob(assetKey).catch(() => undefined);
    throw error;
  }
  return entry.id;
}

export function duplicateScientificDiagram(id: string) {
  const entry = listScientificDiagramEntries().find((item) => item.id === id);
  if (!entry) throw new Error('الرسم العلمي غير موجود.');
  const saved = readSavedLibrary();
  const copy: CustomDiagram = {
    title: { ...entry.title },
    description: { ...entry.description },
    category: entry.category,
    stage: entry.stage,
    grade: entry.grade,
    curriculumYear: entry.curriculumYear,
    chapter: entry.chapter,
    lesson: entry.lesson,
    topic: entry.topic,
    keywords: [...entry.keywords],
    id: uid(),
    keyPoints: entry.keyPoints.map((point) => ({ ...point })),
    source: { ...entry.source },
    assetKey: entry.assetKey,
    basedOnId: entry.basedOnId ?? (entry.isCustom ? null : entry.id),
    favorite: false,
    lastOpenedAt: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  saved.custom.push(copy);
  writeSavedLibrary(saved);
  return copy.id;
}

export async function deleteCustomScientificDiagram(id: string) {
  const saved = readSavedLibrary();
  const entry = saved.custom.find((item) => item.id === id);
  if (!entry) throw new Error('لا يمكن حذف رسم مدمج أو رسم غير موجود.');
  saved.custom = saved.custom.filter((item) => item.id !== id);
  writeSavedLibrary(saved);
  if (entry.assetKey && !saved.custom.some((item) => item.assetKey === entry.assetKey)) {
    await deleteBlob(entry.assetKey);
  }
}

export type ScientificLibraryActions = {
  updateMetadata: (id: string, patch: ScientificDiagramMetadataPatch) => void;
  toggleFavorite: (id: string) => void;
  markOpened: (id: string) => void;
  createCustom: (file: File, metadata: ScientificDiagramMetadata) => Promise<string>;
  duplicate: (id: string) => string;
  remove: (id: string) => Promise<void>;
};

export function useScientificLibrary() {
  const [entries, setEntries] = useState<ScientificDiagramEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(() => {
    try {
      setEntries(listScientificDiagramEntries());
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر تحميل المكتبة العلمية.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    refresh();
    window.addEventListener('aew:scientific-library-change', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('aew:scientific-library-change', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [refresh]);
  const updateMetadata = useCallback((id: string, patch: ScientificDiagramMetadataPatch) => {
    saveScientificDiagramMetadata(id, patch);
  }, []);
  const toggleFavorite = useCallback((id: string) => {
    const current = listScientificDiagramEntries().find((entry) => entry.id === id);
    if (!current) throw new Error('الرسم العلمي غير موجود.');
    setScientificDiagramFavorite(id, !current.favorite);
  }, []);
  const markOpened = useCallback((id: string) => markScientificDiagramOpened(id), []);
  const createCustom = useCallback((file: File, metadata: ScientificDiagramMetadata) => createCustomScientificDiagram(file, metadata), []);
  const duplicate = useCallback((id: string) => duplicateScientificDiagram(id), []);
  const remove = useCallback((id: string) => deleteCustomScientificDiagram(id), []);
  return { entries, loading, error, refresh, updateMetadata, toggleFavorite, markOpened, createCustom, duplicate, remove };
}
