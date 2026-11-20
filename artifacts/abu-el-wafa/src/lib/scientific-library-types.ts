export const SCIENTIFIC_CATEGORIES = [
  'biology',
  'geology',
  'integrated-science',
  'physics',
  'astronomy',
  'mathematics',
  'general-science',
] as const;

export type ScientificCategory = (typeof SCIENTIFIC_CATEGORIES)[number];

export type LocalizedText = { ar: string; en: string };

export const SCIENTIFIC_STAGES = [
  { value: 'إعدادي', ar: 'إعدادي', en: 'Preparatory' },
  { value: 'ثانوي', ar: 'ثانوي', en: 'Secondary' },
] as const;

export const SCIENTIFIC_GRADES_BY_STAGE = {
  'إعدادي': [
    { value: 'الأول الإعدادي', ar: 'الأول الإعدادي', en: 'First preparatory' },
    { value: 'الثاني الإعدادي', ar: 'الثاني الإعدادي', en: 'Second preparatory' },
    { value: 'الثالث الإعدادي', ar: 'الثالث الإعدادي', en: 'Third preparatory' },
  ],
  'ثانوي': [
    { value: 'الأول الثانوي', ar: 'الأول الثانوي', en: 'First secondary' },
    { value: 'الثاني الثانوي', ar: 'الثاني الثانوي', en: 'Second secondary' },
    { value: 'الثالث الثانوي', ar: 'الثالث الثانوي', en: 'Third secondary' },
  ],
} as const;

export const SCIENTIFIC_TERMS = [
  { value: 'الترم الأول', ar: 'الترم الأول', en: 'First term' },
  { value: 'الترم الثاني', ar: 'الترم الثاني', en: 'Second term' },
] as const;

export type ScientificStage = (typeof SCIENTIFIC_STAGES)[number]['value'];
export type ScientificTerm = (typeof SCIENTIFIC_TERMS)[number]['value'];
export type ScientificLesson = {
  category: ScientificCategory;
  stage: ScientificStage;
  grade: string;
  term: ScientificTerm;
  name: string;
};

export type ScientificSource = {
  title: string;
  url?: string;
  license: string;
  attribution: string;
};

export type ScientificDiagramSeed = {
  id: string;
  category: ScientificCategory;
  title: LocalizedText;
  description: LocalizedText;
  stage: string;
  grade: string;
  term?: string;
  curriculumYear: string;
  chapter: string;
  lesson: string;
  topic: string;
  keywords: string[];
  keyPoints: LocalizedText[];
  illustration: string;
  source: ScientificSource;
};

export type ScientificDiagramMetadata = {
  title: LocalizedText;
  description: LocalizedText;
  category: ScientificCategory;
  stage: string;
  grade: string;
  term: string;
  curriculumYear: string;
  chapter: string;
  lesson: string;
  topic: string;
  keywords: string[];
};

export type ScientificDiagramEntry = ScientificDiagramMetadata & {
  id: string;
  keyPoints: LocalizedText[];
  illustration: string;
  source: ScientificSource;
  favorite: boolean;
  lastOpenedAt: number | null;
  isCustom: boolean;
  assetKey: string | null;
  basedOnId: string | null;
  createdAt: number;
  updatedAt: number;
};

export const SCIENTIFIC_CATEGORY_LABELS: Record<ScientificCategory, LocalizedText> = {
  biology: { ar: 'الأحياء', en: 'Biology' },
  geology: { ar: 'الجيولوجيا', en: 'Geology' },
  'integrated-science': { ar: 'العلوم المتكاملة', en: 'Integrated Science' },
  physics: { ar: 'الفيزياء والكهرباء', en: 'Physics & Electricity' },
  astronomy: { ar: 'الفلك', en: 'Astronomy' },
  mathematics: { ar: 'الرياضيات', en: 'Mathematics' },
  'general-science': { ar: 'رسوم علمية عامة', en: 'General Science' },
};

export type ScientificDiagramMetadataPatch = Partial<ScientificDiagramMetadata>;
