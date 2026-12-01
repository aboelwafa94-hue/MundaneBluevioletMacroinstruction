export const MODEL_CATEGORIES = [
  { id: 'biology', label: 'أحياء' },
  { id: 'cell', label: 'خلية' },
  { id: 'human-body', label: 'جسم الإنسان' },
  { id: 'reproduction', label: 'تكاثر' },
  { id: 'plants', label: 'نبات' },
  { id: 'geology', label: 'جيولوجيا' },
  { id: 'chemistry', label: 'كيمياء' },
  { id: 'physics', label: 'فيزياء' },
  { id: 'other', label: 'أخرى' },
] as const;

export type ModelCategoryId = (typeof MODEL_CATEGORIES)[number]['id'];

export function isModelCategory(value: unknown): value is ModelCategoryId {
  return MODEL_CATEGORIES.some((category) => category.id === value);
}

export function modelCategoryLabel(id: string): string {
  return MODEL_CATEGORIES.find((category) => category.id === id)?.label ?? 'أخرى';
}

/** What the library shows for one stored model. The model bytes live in a separate store. */
export type ModelRecord = {
  id: string;
  name: string;
  category: ModelCategoryId;
  /** Where it came from, as the user entered it or the site it was downloaded from. */
  source: string;
  license: string;
  format: 'glb' | 'gltf';
  byteSize: number;
  triangles: number;
  partNames: string[];
  heavy: boolean;
  /** Small JPEG data URL made by the viewer, or null until the first thumbnail is rendered. */
  thumbnail: string | null;
  createdAt: number;
};
