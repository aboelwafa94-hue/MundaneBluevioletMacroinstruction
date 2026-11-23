import { useCallback, useEffect, useState } from 'react';
import { deleteBlob, getBlob, putBlob, uid } from './db';
import { SCIENTIFIC_DIAGRAMS, renderScientificDiagramSvg } from './scientific-diagram-assets';
import {
  SCIENTIFIC_CATEGORIES,
  SCIENTIFIC_GRADES_BY_STAGE,
  SCIENTIFIC_STAGES,
  SCIENTIFIC_TERMS,
  type LocalizedText,
  type ScientificCategory,
  type ScientificDiagramEntry,
  type ScientificDiagramMetadata,
  type ScientificDiagramMetadataPatch,
  type ScientificDiagramSeed,
  type ScientificLesson,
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
  lessons: ScientificLesson[];
};

type PortableAssetDescriptor = {
  type: string;
  offset: number;
  length: number;
};

type PortableDiagram = {
  entry: Omit<CustomDiagram, 'assetKey'>;
  asset: PortableAssetDescriptor | null;
};

type PortableLibraryManifest = {
  format: 'abu-el-wafa-scientific-library';
  version: 1;
  exportedAt: string;
  overrides: Record<string, UserOverride>;
  custom: PortableDiagram[];
  lessons: ScientificLesson[];
};

type PreparedPortableDiagram = {
  entry: Omit<CustomDiagram, 'assetKey'>;
  asset: Blob | null;
};

export type ScientificLibraryTransferSummary = {
  diagramCount: number;
  newDiagrams: number;
  alreadyPresent: number;
  customUpdates: number;
  conflictingDiagrams: number;
  conflictingItems: ScientificLibraryTransferConflict[];
  conflictingItemCount: number;
  conflictingItemsTruncated: boolean;
  overridesToMerge: number;
  conflictingOverrides: number;
  unsupportedOverrides: number;
  assetCount: number;
  assetBytes: number;
  lessonsAdded: number;
};

export type ScientificLibraryTransferConflict = {
  id: string;
  title: LocalizedText;
  diagramConflict: boolean;
  metadataConflict: boolean;
};

export type ScientificLibraryTransferResult = ScientificLibraryTransferSummary & {
  importedDiagrams: number;
  mergedOverrides: number;
};

const emptyState = (): SavedLibrary => ({ version: 1, overrides: {}, custom: [], lessons: [] });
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
const lessonStageSet = new Set<string>(SCIENTIFIC_STAGES.map((stage) => stage.value));
const lessonTermSet = new Set<string>(SCIENTIFIC_TERMS.map((term) => term.value));
const gradeValuesByStage = new Map<string, Set<string>>(
  Object.entries(SCIENTIFIC_GRADES_BY_STAGE).map(([stage, grades]) => [stage, new Set(grades.map((grade) => grade.value))]),
);

function normalizeScientificLesson(value: unknown): ScientificLesson {
  if (!value || typeof value !== 'object') throw new Error('بيانات الدرس غير صالحة.');
  const candidate = value as Partial<ScientificLesson>;
  if (typeof candidate.category !== 'string' || !categorySet.has(candidate.category)) throw new Error('اختر مادة صحيحة للدرس.');
  if (typeof candidate.stage !== 'string' || !lessonStageSet.has(candidate.stage)) throw new Error('اختر مرحلة صحيحة للدرس.');
  if (typeof candidate.grade !== 'string' || !gradeValuesByStage.get(candidate.stage)?.has(candidate.grade)) throw new Error('اختر صفًا صحيحًا للدرس.');
  if (typeof candidate.term !== 'string' || !lessonTermSet.has(candidate.term)) throw new Error('اختر ترمًا صحيحًا للدرس.');
  const name = normalizeText(candidate.name, '', 120);
  if (!name) throw new Error('اكتب اسم الدرس.');
  return {
    category: candidate.category as ScientificCategory,
    stage: candidate.stage as ScientificLesson['stage'],
    grade: candidate.grade,
    term: candidate.term as ScientificLesson['term'],
    name,
  };
}

function scientificLessonKey(lesson: ScientificLesson) {
  return [lesson.category, lesson.stage, lesson.grade, lesson.term, lesson.name.toLocaleLowerCase()].join('\u0000');
}

function normalizeScientificLessons(value: unknown): ScientificLesson[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 5000) throw new Error('قائمة دروس المكتبة العلمية غير صالحة.');
  const lessons = new Map<string, ScientificLesson>();
  for (const candidate of value) {
    const lesson = normalizeScientificLesson(candidate);
    const key = scientificLessonKey(lesson);
    if (!lessons.has(key)) lessons.set(key, lesson);
  }
  return [...lessons.values()];
}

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
    lessons: normalizeScientificLessons(value.lessons),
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
    term: normalizeText(override.term, seed.term ?? '', 40),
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
    term: normalizeText(entry.term, seed?.term ?? '', 40),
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
    term: normalizeText(next.term, '', 40),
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

export function listScientificLessons() {
  return readSavedLibrary().lessons;
}

export function createScientificLesson(input: ScientificLesson) {
  const lesson = normalizeScientificLesson(input);
  const saved = readSavedLibrary();
  const key = scientificLessonKey(lesson);
  if (saved.lessons.some((entry) => scientificLessonKey(entry) === key)) return false;
  if (saved.lessons.length >= 5000) throw new Error('وصلت إلى الحد الأقصى لعدد الدروس في المكتبة.');
  saved.lessons.push(lesson);
  writeSavedLibrary(saved);
  return true;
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

const LIBRARY_BACKUP_MAGIC = 'AEWSLIB1';
const LIBRARY_BACKUP_HEADER_BYTES = 12;
const MAX_LIBRARY_BACKUP_BYTES = 220 * 1024 * 1024;
const MAX_LIBRARY_BACKUP_ASSET_BYTES = 20 * 1024 * 1024;
const MAX_LIBRARY_BACKUP_PAYLOAD_BYTES = 200 * 1024 * 1024;
const MAX_LIBRARY_BACKUP_MANIFEST_BYTES = 5 * 1024 * 1024;
const MAX_LIBRARY_BACKUP_ENTRIES = 500;
const MAX_REPORTED_LIBRARY_CONFLICTS = 100;
const portableIdPattern = /^[a-zA-Z0-9_-]{1,128}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function portableString(value: unknown, label: string, max: number, allowEmpty = true): string {
  if (typeof value !== 'string' || value.length > max || (!allowEmpty && !value.trim())) {
    throw new Error(`بيانات ${label} غير صالحة في نسخة المكتبة.`);
  }
  return value.trim();
}

function portableLocalized(value: unknown, label: string): LocalizedText {
  if (!isRecord(value)) throw new Error(`بيانات ${label} غير صالحة في نسخة المكتبة.`);
  return {
    ar: portableString(value.ar, `${label} بالعربية`, 180),
    en: portableString(value.en, `${label} بالإنجليزية`, 180),
  };
}

function portableDiagramEntry(value: unknown, hasAsset: boolean): Omit<CustomDiagram, 'assetKey'> {
  if (!isRecord(value) || 'assetKey' in value) throw new Error('بيانات رسم غير صالحة في نسخة المكتبة.');
  const id = portableString(value.id, 'معرّف الرسم', 128, false);
  if (!portableIdPattern.test(id)) throw new Error('معرّف رسم غير صالح في نسخة المكتبة.');
  if (!isRecord(value.source)) throw new Error('بيانات مصدر الرسم غير صالحة في نسخة المكتبة.');
  const sourceUrl = value.source.url === undefined ? undefined : portableString(value.source.url, 'رابط المصدر', 2048);
  if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) throw new Error('رابط المصدر يجب أن يبدأ بـ HTTPS أو HTTP.');
  const category = typeof value.category === 'string' && categorySet.has(value.category)
    ? value.category as ScientificCategory
    : null;
  if (!category) throw new Error('فئة رسم غير مدعومة في نسخة المكتبة.');
  if (!Array.isArray(value.keywords) || value.keywords.length > 24) throw new Error('الكلمات المفتاحية غير صالحة في نسخة المكتبة.');
  if (!Array.isArray(value.keyPoints) || value.keyPoints.length > 100) throw new Error('نقاط الرسم غير صالحة في نسخة المكتبة.');
  const keyPoints = value.keyPoints.map((point) => portableLocalized(point, 'نقطة الرسم'));
  const basedOnId = value.basedOnId === null
    ? null
    : portableString(value.basedOnId, 'الرسم الأصلي', 128, false);
  if (basedOnId && !seedById.has(basedOnId) && !hasAsset) {
    throw new Error('نسخة المكتبة تشير إلى رسم أصلي غير موجود ولا تتضمن ملفًا بديلًا.');
  }
  if (!hasAsset && !basedOnId) throw new Error('يوجد رسم مخصص بلا ملف صورة في نسخة المكتبة.');
  if (typeof value.favorite !== 'boolean') throw new Error('حالة المفضلة غير صالحة في نسخة المكتبة.');
  const lastOpenedAt = value.lastOpenedAt === null
    ? null
    : typeof value.lastOpenedAt === 'number' && Number.isFinite(value.lastOpenedAt) && value.lastOpenedAt >= 0
      ? value.lastOpenedAt
      : null;
  if (value.lastOpenedAt !== null && lastOpenedAt === null) throw new Error('تاريخ فتح الرسم غير صالح في نسخة المكتبة.');
  const timestamp = (candidate: unknown, label: string) => {
    if (typeof candidate !== 'number' || !Number.isFinite(candidate) || candidate < 0) {
      throw new Error(`تاريخ ${label} غير صالح في نسخة المكتبة.`);
    }
    return candidate;
  };
  const source: ScientificSource = {
    title: portableString(value.source.title, 'اسم المصدر', 180),
    license: portableString(value.source.license, 'ترخيص المصدر', 2000),
    attribution: portableString(value.source.attribution, 'نسبة المصدر', 2000),
    ...(sourceUrl ? { url: sourceUrl } : {}),
  };
  const title = portableLocalized(value.title, 'اسم الرسم');
  if (!title.ar && !title.en) throw new Error('يجب أن يحتوي اسم الرسم على العربية أو الإنجليزية.');
  return {
    id,
    title,
    description: portableLocalized(value.description, 'وصف الرسم'),
    category,
    stage: portableString(value.stage, 'المرحلة', 80),
    grade: portableString(value.grade, 'الصف', 100),
    term: portableString(value.term ?? '', 'الترم', 40),
    curriculumYear: portableString(value.curriculumYear, 'السنة الدراسية', 80),
    chapter: portableString(value.chapter, 'الباب', 120),
    lesson: portableString(value.lesson, 'الدرس', 120),
    topic: portableString(value.topic, 'الموضوع', 120),
    keywords: value.keywords.map((word) => portableString(word, 'كلمة مفتاحية', 48, false)),
    keyPoints,
    source,
    basedOnId: basedOnId && seedById.has(basedOnId) ? basedOnId : null,
    favorite: value.favorite,
    lastOpenedAt,
    createdAt: timestamp(value.createdAt, 'إنشاء الرسم'),
    updatedAt: timestamp(value.updatedAt, 'تحديث الرسم'),
  };
}

function portableOverride(id: string, value: unknown): UserOverride | null {
  if (!isRecord(value)) throw new Error('تعديل رسم مدمج غير صالح في نسخة المكتبة.');
  const seed = seedById.get(id);
  if (!seed) return null;
  const allowedFields = new Set([
    'title', 'description', 'category', 'stage', 'grade', 'term', 'curriculumYear',
    'chapter', 'lesson', 'topic', 'keywords', 'favorite', 'lastOpenedAt', 'updatedAt',
  ]);
  if (Object.keys(value).some((key) => !allowedFields.has(key))) {
    throw new Error('تحتوي نسخة المكتبة على حقول تعديل غير مدعومة.');
  }
  const result: UserOverride = {};
  for (const field of ['title', 'description'] as const) {
    if (field in value) result[field] = portableLocalized(value[field], `تعديل ${field === 'title' ? 'الاسم' : 'الوصف'}`);
  }
  if ('category' in value) {
    if (typeof value.category !== 'string' || !categorySet.has(value.category)) throw new Error('فئة تعديل غير صالحة في نسخة المكتبة.');
    result.category = value.category as ScientificCategory;
  }
  const textLimits = { stage: 80, grade: 100, term: 40, curriculumYear: 80, chapter: 120, lesson: 120, topic: 120 } as const;
  for (const [field, max] of Object.entries(textLimits) as Array<[keyof typeof textLimits, number]>) {
    if (field in value) result[field] = portableString(value[field], field, max);
  }
  if ('keywords' in value) {
    if (!Array.isArray(value.keywords) || value.keywords.length > 24) throw new Error('كلمات مفتاحية غير صالحة في نسخة المكتبة.');
    result.keywords = value.keywords.map((word) => portableString(word, 'كلمة مفتاحية', 48, false));
  }
  if ('favorite' in value) {
    if (typeof value.favorite !== 'boolean') throw new Error('حالة المفضلة غير صالحة في نسخة المكتبة.');
    result.favorite = value.favorite;
  }
  if ('lastOpenedAt' in value) {
    if (value.lastOpenedAt !== null && (typeof value.lastOpenedAt !== 'number' || !Number.isFinite(value.lastOpenedAt) || value.lastOpenedAt < 0)) {
      throw new Error('تاريخ فتح الرسم غير صالح في نسخة المكتبة.');
    }
    result.lastOpenedAt = value.lastOpenedAt as number | null;
  }
  if ('updatedAt' in value) {
    if (typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt) || value.updatedAt < 0) {
      throw new Error('تاريخ تعديل غير صالح في نسخة المكتبة.');
    }
    result.updatedAt = value.updatedAt;
  }
  return result;
}

function validatePortableAssetDescriptor(value: unknown, payloadBytes: number): PortableAssetDescriptor {
  if (!isRecord(value) || typeof value.type !== 'string' || !allowedImageTypes.has(value.type)
    || typeof value.offset !== 'number' || !Number.isSafeInteger(value.offset) || value.offset < 0
    || typeof value.length !== 'number' || !Number.isSafeInteger(value.length)
    || value.length <= 0 || value.length > MAX_LIBRARY_BACKUP_ASSET_BYTES
    || value.offset + value.length > payloadBytes) {
    throw new Error('ملف رسم مرفق غير صالح أو خارج حدود نسخة المكتبة.');
  }
  return { type: value.type, offset: value.offset, length: value.length };
}

function normalizeImportedOverrides(value: unknown): { overrides: Record<string, UserOverride>; unsupported: number } {
  if (!isRecord(value) || Object.keys(value).length > SCIENTIFIC_DIAGRAMS.length + 50) {
    throw new Error('قائمة تعديلات المكتبة غير صالحة.');
  }
  const overrides: Record<string, UserOverride> = {};
  let unsupported = 0;
  for (const [id, entry] of Object.entries(value)) {
    if (!portableIdPattern.test(id)) throw new Error('معرّف تعديل غير صالح في نسخة المكتبة.');
    const normalized = portableOverride(id, entry);
    if (normalized) overrides[id] = normalized;
    else unsupported++;
  }
  return { overrides, unsupported };
}

function importedAssetBlob(file: Blob, payloadStart: number, asset: PortableAssetDescriptor): Promise<Blob> {
  return (async () => {
    const blob = file.slice(payloadStart + asset.offset, payloadStart + asset.offset + asset.length, asset.type);
    if (asset.type === 'image/svg+xml') {
      const cleanSvg = sanitizeImportedSvg(await blob.text());
      const sanitized = new Blob([cleanSvg], { type: asset.type });
      if (!sanitized.size || sanitized.size > MAX_LIBRARY_BACKUP_ASSET_BYTES) throw new Error('حجم رسم SVG غير صالح في نسخة المكتبة.');
      return sanitized;
    }
    if (!(await hasExpectedRasterSignature(blob, asset.type))) throw new Error('محتوى صورة في نسخة المكتبة لا يطابق صيغتها.');
    return blob;
  })();
}

async function readPortableLibrary(file: Blob): Promise<{
  manifest: PortableLibraryManifest;
  diagrams: PreparedPortableDiagram[];
  unsupportedOverrides: number;
  assetBytes: number;
}> {
  if (file.size < LIBRARY_BACKUP_HEADER_BYTES || file.size > MAX_LIBRARY_BACKUP_BYTES) {
    throw new Error('حجم ملف نسخة المكتبة غير صالح أو يتجاوز الحد الآمن.');
  }
  const header = new Uint8Array(await file.slice(0, LIBRARY_BACKUP_HEADER_BYTES).arrayBuffer());
  if (new TextDecoder().decode(header.subarray(0, 8)) !== LIBRARY_BACKUP_MAGIC) {
    throw new Error('هذا الملف ليس نسخة مكتبة علمية صالحة.');
  }
  const manifestBytes = new DataView(header.buffer, header.byteOffset, header.byteLength).getUint32(8, true);
  if (manifestBytes <= 1 || manifestBytes > MAX_LIBRARY_BACKUP_MANIFEST_BYTES
    || LIBRARY_BACKUP_HEADER_BYTES + manifestBytes > file.size) {
    throw new Error('تعذر قراءة فهرس نسخة المكتبة.');
  }
  const payloadStart = LIBRARY_BACKUP_HEADER_BYTES + manifestBytes;
  const payloadBytes = file.size - payloadStart;
  let raw: unknown;
  try {
    raw = JSON.parse(await file.slice(LIBRARY_BACKUP_HEADER_BYTES, payloadStart).text());
  } catch {
    throw new Error('فهرس نسخة المكتبة تالف أو غير مكتمل.');
  }
  if (!isRecord(raw) || raw.format !== 'abu-el-wafa-scientific-library' || raw.version !== 1
    || typeof raw.exportedAt !== 'string' || !Number.isFinite(Date.parse(raw.exportedAt))
    || !Array.isArray(raw.custom) || raw.custom.length > MAX_LIBRARY_BACKUP_ENTRIES) {
    throw new Error('إصدار نسخة المكتبة غير مدعوم أو بياناتها غير مكتملة.');
  }
  const { overrides, unsupported } = normalizeImportedOverrides(raw.overrides);
  const ranges: Array<[number, number]> = [];
  let assetBytes = 0;
  const ids = new Set<string>();
  const diagrams: PreparedPortableDiagram[] = [];
  for (const value of raw.custom) {
    if (!isRecord(value)) throw new Error('تحتوي نسخة المكتبة على رسم غير صالح.');
    const descriptor = value.asset === null ? null : validatePortableAssetDescriptor(value.asset, payloadBytes);
    const entry = portableDiagramEntry(value.entry, !!descriptor);
    if (ids.has(entry.id)) throw new Error('تحتوي نسخة المكتبة على معرّفات رسوم مكررة.');
    ids.add(entry.id);
    let asset: Blob | null = null;
    if (descriptor) {
      const end = descriptor.offset + descriptor.length;
      ranges.push([descriptor.offset, end]);
      assetBytes += descriptor.length;
      if (assetBytes > MAX_LIBRARY_BACKUP_PAYLOAD_BYTES) throw new Error('إجمالي ملفات الرسوم يتجاوز الحد الآمن.');
      asset = await importedAssetBlob(file, payloadStart, descriptor);
    }
    diagrams.push({ entry, asset });
  }
  ranges.sort((a, b) => a[0] - b[0]);
  let expectedOffset = 0;
  for (const [start, end] of ranges) {
    if (start !== expectedOffset || end <= start) throw new Error('ملفات الرسوم في نسخة المكتبة متداخلة أو ناقصة.');
    expectedOffset = end;
  }
  if (expectedOffset !== payloadBytes) throw new Error('تحتوي نسخة المكتبة على بيانات زائدة أو ملف رسم ناقص.');
  const lessons = normalizeScientificLessons(raw.lessons);
  const manifest: PortableLibraryManifest = {
    format: 'abu-el-wafa-scientific-library',
    version: 1,
    exportedAt: raw.exportedAt,
    overrides,
    custom: [],
    lessons,
  };
  return { manifest, diagrams, unsupportedOverrides: unsupported, assetBytes };
}

function portableEntryContent(entry: CustomDiagram | Omit<CustomDiagram, 'assetKey'>): string {
  return JSON.stringify({
    id: entry.id,
    title: entry.title,
    description: entry.description,
    category: entry.category,
    stage: entry.stage,
    grade: entry.grade,
    term: entry.term,
    curriculumYear: entry.curriculumYear,
    chapter: entry.chapter,
    lesson: entry.lesson,
    topic: entry.topic,
    keywords: entry.keywords,
    keyPoints: entry.keyPoints,
    source: entry.source,
    basedOnId: entry.basedOnId,
  });
}

async function blobsMatch(first: Blob | null, second: Blob | null): Promise<boolean> {
  if (!first || !second) return first === second;
  if (first.type !== second.type || first.size !== second.size) return false;
  const [left, right] = await Promise.all([first.arrayBuffer(), second.arrayBuffer()]);
  const a = new Uint8Array(left);
  const b = new Uint8Array(right);
  for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return false;
  return true;
}

function mergeOverrideFields(
  target: UserOverride,
  incoming: UserOverride,
): { value: UserOverride; changes: number; conflicts: number } {
  const value = { ...target };
  let changes = 0;
  let conflicts = 0;
  for (const key of Object.keys(incoming) as Array<keyof UserOverride>) {
    if (key === 'updatedAt') continue;
    const incomingValue = incoming[key];
    if (incomingValue === undefined) continue;
    const targetValue = value[key];
    if (targetValue === undefined) {
      (value as Record<string, unknown>)[key] = incomingValue;
      changes++;
    } else if (JSON.stringify(targetValue) !== JSON.stringify(incomingValue)) {
      conflicts++;
    }
  }
  if (changes) value.updatedAt = Math.max(target.updatedAt ?? 0, incoming.updatedAt ?? 0, Date.now());
  return { value, changes, conflicts };
}

async function prepareScientificLibraryMerge(file: Blob) {
  const portable = await readPortableLibrary(file);
  const current = readSavedLibrary();
  const currentById = new Map(current.custom.map((entry) => [entry.id, entry]));
  const conflictDetails = new Map<string, ScientificLibraryTransferConflict>();
  const seenConflictIds = new Set<string>();
  let conflictingItemCount = 0;
  const conflictTitle = (id: string, fallback?: LocalizedText): LocalizedText => {
    const custom = currentById.get(id);
    if (custom) return custom.title;
    const seed = seedById.get(id);
    if (seed) return normalizeSeed(seed, current).title;
    return fallback ?? { ar: id, en: id };
  };
  const recordConflict = (id: string, title: LocalizedText, kind: 'diagram' | 'metadata') => {
    const existing = conflictDetails.get(id);
    if (existing) {
      if (kind === 'diagram') existing.diagramConflict = true;
      else existing.metadataConflict = true;
      return;
    }
    if (seenConflictIds.has(id)) return;
    seenConflictIds.add(id);
    conflictingItemCount++;
    if (conflictDetails.size < MAX_REPORTED_LIBRARY_CONFLICTS) {
      conflictDetails.set(id, {
        id,
        title: { ...title },
        diagramConflict: kind === 'diagram',
        metadataConflict: kind === 'metadata',
      });
    }
  };
  const additions: Array<{ entry: CustomDiagram; asset: Blob | null }> = [];
  const duplicateUpdates: Array<{ id: string; favorite: boolean; lastOpenedAt: number | null }> = [];
  let alreadyPresent = 0;
  let conflictingDiagrams = 0;
  for (const diagram of portable.diagrams) {
    const incoming = diagram.entry;
    const existing = currentById.get(incoming.id);
    if (seedById.has(incoming.id)) {
      conflictingDiagrams++;
      recordConflict(incoming.id, conflictTitle(incoming.id, incoming.title), 'diagram');
      continue;
    }
    if (!existing) {
      const assetKey = diagram.asset ? `${ASSET_KEY_PREFIX}${incoming.id}` : null;
      if (assetKey && await getBlob(assetKey)) {
        conflictingDiagrams++;
        recordConflict(incoming.id, conflictTitle(incoming.id, incoming.title), 'diagram');
        continue;
      }
      additions.push({ entry: { ...incoming, assetKey }, asset: diagram.asset });
      continue;
    }
    const currentAsset = existing.assetKey ? await getBlob(existing.assetKey) ?? null : null;
    const sameContent = portableEntryContent(existing) === portableEntryContent(incoming)
      && await blobsMatch(currentAsset, diagram.asset);
    if (!sameContent) {
      conflictingDiagrams++;
      recordConflict(incoming.id, conflictTitle(incoming.id, incoming.title), 'diagram');
      continue;
    }
    alreadyPresent++;
    const favorite = existing.favorite || incoming.favorite;
    const lastOpenedAt = Math.max(existing.lastOpenedAt ?? 0, incoming.lastOpenedAt ?? 0) || null;
    if (favorite !== existing.favorite || lastOpenedAt !== existing.lastOpenedAt) {
      duplicateUpdates.push({ id: existing.id, favorite, lastOpenedAt });
    }
  }
  const mergedOverrides: Record<string, UserOverride> = {};
  let overridesToMerge = 0;
  let conflictingOverrides = 0;
  for (const [id, incoming] of Object.entries(portable.manifest.overrides)) {
    const result = mergeOverrideFields(current.overrides[id] ?? {}, incoming);
    if (result.changes) {
      mergedOverrides[id] = result.value;
      overridesToMerge++;
    }
    conflictingOverrides += result.conflicts;
    if (result.conflicts) recordConflict(id, conflictTitle(id), 'metadata');
  }
  const mergedLessons = [...current.lessons];
  const lessonKeys = new Set(mergedLessons.map(scientificLessonKey));
  for (const lesson of portable.manifest.lessons) {
    const key = scientificLessonKey(lesson);
    if (lessonKeys.has(key)) continue;
    lessonKeys.add(key);
    mergedLessons.push(lesson);
  }
  const summary: ScientificLibraryTransferSummary = {
    diagramCount: portable.diagrams.length,
    newDiagrams: additions.length,
    alreadyPresent,
    customUpdates: duplicateUpdates.length,
    conflictingDiagrams,
    conflictingItems: [...conflictDetails.values()],
    conflictingItemCount,
    conflictingItemsTruncated: conflictingItemCount > conflictDetails.size,
    overridesToMerge,
    conflictingOverrides,
    unsupportedOverrides: portable.unsupportedOverrides,
    assetCount: portable.diagrams.filter((diagram) => diagram.asset).length,
    assetBytes: portable.assetBytes,
    lessonsAdded: mergedLessons.length - current.lessons.length,
  };
  return { current, additions, duplicateUpdates, mergedOverrides, mergedLessons, summary };
}

export async function exportScientificLibraryBackup(selectedDiagramIds?: readonly string[]): Promise<Blob> {
  const saved = readSavedLibrary();
  let diagramsToExport = saved.custom;
  const selectedOnly = selectedDiagramIds !== undefined;
  if (selectedOnly) {
    const selectedIds = new Set(selectedDiagramIds);
    if (selectedIds.size === 0) throw new Error('حدد رسمًا واحدًا على الأقل للتصدير.');
    if (selectedIds.size > MAX_LIBRARY_BACKUP_ENTRIES) throw new Error('عدد الرسوم المحددة يتجاوز الحد الآمن للتصدير.');
    const customIds = new Set(saved.custom.map((entry) => entry.id));
    if ([...selectedIds].some((id) => !customIds.has(id))) {
      throw new Error('يمكن تصدير الرسوم التي أُضيفت إلى المكتبة فقط.');
    }
    diagramsToExport = saved.custom.filter((entry) => selectedIds.has(entry.id));
  }
  if (diagramsToExport.length > MAX_LIBRARY_BACKUP_ENTRIES) throw new Error('عدد الرسوم المخصصة يتجاوز الحد الآمن للتصدير.');
  const assets: Blob[] = [];
  const custom: PortableDiagram[] = [];
  let offset = 0;
  for (const entry of diagramsToExport) {
    const { assetKey, ...portableEntry } = entry;
    let descriptor: PortableAssetDescriptor | null = null;
    if (assetKey) {
      const asset = await getBlob(assetKey);
      if (!asset) throw new Error(`ملف الرسم «${entry.title.ar || entry.title.en}» غير موجود؛ لم تُنشأ نسخة ناقصة.`);
      if (!allowedImageTypes.has(asset.type) || asset.size <= 0 || asset.size > MAX_LIBRARY_BACKUP_ASSET_BYTES) {
        throw new Error(`ملف الرسم «${entry.title.ar || entry.title.en}» غير صالح أو يتجاوز 20 ميجابايت.`);
      }
      if (offset + asset.size > MAX_LIBRARY_BACKUP_PAYLOAD_BYTES) throw new Error('إجمالي ملفات الرسوم يتجاوز حد النسخة البالغ 200 ميجابايت.');
      descriptor = { type: asset.type, offset, length: asset.size };
      offset += asset.size;
      assets.push(asset);
    } else if (!entry.basedOnId || !seedById.has(entry.basedOnId)) {
      throw new Error(`الرسم «${entry.title.ar || entry.title.en}» لا يملك ملفًا يمكن نقله.`);
    }
    custom.push({ entry: portableEntry, asset: descriptor });
  }
  const manifest: PortableLibraryManifest = {
    format: 'abu-el-wafa-scientific-library',
    version: 1,
    exportedAt: new Date().toISOString(),
    overrides: selectedOnly ? {} : saved.overrides,
    custom,
    lessons: selectedOnly ? [] : saved.lessons,
  };
  const encodedManifest = new TextEncoder().encode(JSON.stringify(manifest));
  if (encodedManifest.byteLength > MAX_LIBRARY_BACKUP_MANIFEST_BYTES) throw new Error('بيانات المكتبة تتجاوز حد الفهرس الآمن.');
  const header = new Uint8Array(LIBRARY_BACKUP_HEADER_BYTES);
  header.set(new TextEncoder().encode(LIBRARY_BACKUP_MAGIC), 0);
  new DataView(header.buffer).setUint32(8, encodedManifest.byteLength, true);
  const totalSize = LIBRARY_BACKUP_HEADER_BYTES + encodedManifest.byteLength + offset;
  if (totalSize > MAX_LIBRARY_BACKUP_BYTES) throw new Error('حجم نسخة المكتبة يتجاوز الحد الآمن البالغ 220 ميجابايت.');
  return new Blob([header, encodedManifest, ...assets], { type: 'application/vnd.abu-el-wafa.scientific-library' });
}

export async function inspectScientificLibraryBackup(file: Blob): Promise<ScientificLibraryTransferSummary> {
  return (await prepareScientificLibraryMerge(file)).summary;
}

export async function importScientificLibraryBackup(file: Blob): Promise<ScientificLibraryTransferResult> {
  const plan = await prepareScientificLibraryMerge(file);
  const next: SavedLibrary = {
    ...plan.current,
    overrides: { ...plan.current.overrides, ...plan.mergedOverrides },
    custom: [...plan.current.custom],
    lessons: plan.mergedLessons,
  };
  for (const update of plan.duplicateUpdates) {
    const index = next.custom.findIndex((entry) => entry.id === update.id);
    if (index >= 0) next.custom[index] = { ...next.custom[index], favorite: update.favorite, lastOpenedAt: update.lastOpenedAt };
  }
  const writtenAssetKeys: string[] = [];
  let importedDiagrams = 0;
  try {
    for (const addition of plan.additions) {
      if (addition.asset && addition.entry.assetKey) {
        await putBlob(addition.entry.assetKey, addition.asset);
        writtenAssetKeys.push(addition.entry.assetKey);
      }
      next.custom.push(addition.entry);
      importedDiagrams++;
    }
    if (importedDiagrams || Object.keys(plan.mergedOverrides).length || plan.duplicateUpdates.length || plan.summary.lessonsAdded) {
      writeSavedLibrary(next);
    }
  } catch (error) {
    await Promise.all(writtenAssetKeys.map((key) => deleteBlob(key).catch(() => undefined)));
    throw error;
  }
  return {
    ...plan.summary,
    importedDiagrams,
    mergedOverrides: plan.summary.overridesToMerge,
  };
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

async function hasExpectedRasterSignature(file: Blob, type: string) {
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
    term: entry.term,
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
