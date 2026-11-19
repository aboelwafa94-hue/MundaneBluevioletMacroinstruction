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
