import type { Brush } from './annotations';

export type BrushStudioFamily = 'pencil' | 'pen' | 'marker' | 'brush' | 'arabic';
export type BrushStudioSection = 'line-art' | 'sketching' | 'painting' | 'watercolor' | 'materials' | 'arabic';
export type BrushRenderStyle =
  | 'solid' | 'writing' | 'fountain' | 'fine' | 'marker' | 'marker-rotation' | 'gradient-line'
  | 'ballpoint' | 'rollerball' | 'gel' | 'brush-pen'
  | 'pencil-hb' | 'pencil-2b' | 'pencil-6b' | 'art-pencil' | 'charcoal' | 'hatching'
  | 'round-brush' | 'hard-edge' | 'soft-edge' | 'round-paint' | 'square-gradient' | 'flat-paint' | 'chalk'
  | 'crayon' | 'texture' | 'grain'
  | 'shallow-watercolor' | 'dry-streak' | 'worn-brush' | 'watermark-outline' | 'watercolor-paint'
  | 'saturated' | 'blend-1' | 'blend-2' | 'blend-3' | 'fluffy' | 'synthetic' | 'hair-1' | 'hair-2' | 'hair-strands'
  | 'arabic-ruqah' | 'arabic-diwani' | 'arabic-thuluth' | 'arabic-naskh' | 'arabic-nastaliq'
  | 'arabic-free' | 'arabic-retouch' | 'arabic-ends' | 'arabic-smudge' | 'arabic-powder';

export interface BrushStudioPreset {
  id: string;
  family: BrushStudioFamily;
  section: BrushStudioSection;
  nameAr: string;
  nameEn: string;
  lookAr: string;
  lookEn: string;
  baseBrush: Brush;
  renderStyle: BrushRenderStyle;
  /** Exact built-in equivalent; these remain in the catalog but are not copied into My brushes. */
  existingEquivalent?: Brush;
  /** Nib angle is an inferred style parameter, not a claim about device orientation data. */
  nibAngle?: number;
}

const preset = (
  id: string,
  family: BrushStudioFamily,
  section: BrushStudioSection,
  nameAr: string,
  nameEn: string,
  lookAr: string,
  lookEn: string,
  baseBrush: Brush,
  renderStyle: BrushRenderStyle,
  nibAngle?: number,
  existingEquivalent?: Brush,
): BrushStudioPreset => ({
  id, family, section, nameAr, nameEn, lookAr, lookEn, baseBrush, renderStyle,
  ...(existingEquivalent ? { existingEquivalent } : {}),
  ...(nibAngle === undefined ? {} : { nibAngle }),
});

/** Catalog descriptions are visual observations; hidden device mechanics are not inferred. */
export const BRUSH_STUDIO_PRESETS: readonly BrushStudioPreset[] = [
  preset('drawing-pen', 'pen', 'line-art', 'قلم رسم', 'Drawing pen', 'خط حبر متدرج العرض مع حركة السن.', 'Ink line with visible body-width changes.', 'pen', 'writing', 34),
  preset('writing-pen', 'pen', 'line-art', 'قلم كتابة', 'Writing pen', 'خط انسيابي يتغير سمكه بسلاسة.', 'Smooth stroke with flowing width variation.', 'pen', 'writing', 42),
  preset('solid-line', 'pen', 'line-art', 'خط ثابت', 'Solid line', 'خط متصل بسمك متجانس.', 'Continuous stroke with even thickness.', 'pen', 'solid', undefined, 'pen'),
  preset('fineliner', 'pen', 'line-art', 'قلم رفيع', 'Fineliner', 'خط دقيق وواضح قليل التغير.', 'Fine, crisp stroke with little variation.', 'felt-tip', 'fine', undefined, 'felt-tip'),
  preset('classic-fountain', 'pen', 'line-art', 'قلم حبر ريشة', 'Classic fountain pen', 'تباين واضح مع اتجاه السن.', 'Clear width contrast from nib direction.', 'fountain', 'fountain', 42, 'fountain'),
  preset('ballpoint-pen', 'pen', 'line-art', 'قلم حبر جاف', 'Ballpoint', 'خط جاف متصل وحاد بحواف واضحة.', 'Crisp, dry, continuous line with a compact core.', 'pen', 'ballpoint'),
  preset('rollerball-pen', 'pen', 'line-art', 'قلم رولربول', 'Rollerball', 'خط حبر سائل متجانس مع قلب أغمق قليلًا.', 'Even liquid-ink line with a slightly denser center.', 'pen', 'rollerball'),
  preset('gel-pen', 'pen', 'line-art', 'قلم جل', 'Gel pen', 'أثر مشبع ومتصل بحواف نظيفة.', 'Saturated, opaque line with clean edges.', 'pen', 'gel'),
  preset('brush-pen', 'pen', 'line-art', 'قلم فرشاة', 'Brush pen', 'سن مرن يتسع مع الضغط والميل المبلغ عنه.', 'Flexible nib; width follows reported pressure and tilt.', 'brush', 'brush-pen', 38),
  preset('art-marker', 'marker', 'line-art', 'ماركر فني', 'Art marker', 'خط عريض بسن مائل.', 'Broad stroke from a chisel-like tip.', 'marker', 'marker', 20, 'marker'),
  preset('gradient-line', 'pen', 'line-art', 'خط متدرج', 'Gradient line', 'حافة لينة تتدرج حول قلب الخط.', 'Soft-edged stroke with a denser center.', 'pen', 'gradient-line'),
  preset('extra-fine-tip', 'pen', 'line-art', 'سن فائق الدقة', 'Extra fine tip', 'خط بالغ الرفع مع بقاء الحواف واضحة.', 'Very thin stroke with crisp edges.', 'felt-tip', 'fine', undefined, 'felt-tip'),
  preset('art-marker-rotation', 'marker', 'line-art', 'ماركر بسن دوّار', 'Art marker (Rotation)', 'يتبدل عرض السن بحسب اتجاه المسار.', 'Chisel width follows the drawn direction.', 'marker', 'marker-rotation', 22),
  preset('hb-pencil', 'pencil', 'sketching', 'قلم رصاص HB', 'HB pencil', 'رصاص فاتح بخامة جافة خفيفة.', 'Light graphite with a restrained dry grain.', 'pencil', 'pencil-hb'),
  preset('2b-pencil', 'pencil', 'sketching', 'قلم رصاص 2B', '2B pencil', 'رصاص أغمق وأكثر كثافة من HB.', 'Darker, denser graphite than HB.', 'pencil-2b', 'pencil-2b'),
  preset('6b-pencil', 'pencil', 'sketching', 'قلم رصاص 6B', '6B pencil', 'رصاص داكن لين وأعرض.', 'Soft, dark graphite with a broad mark.', 'pencil-2b', 'pencil-6b'),
  preset('art-pencil', 'pencil', 'sketching', 'قلم رصاص فني', 'Art pencil', 'أثر رصاص مرن تتفاوت كثافته.', 'Graphite mark with flexible density.', 'pencil-2b', 'art-pencil'),
  preset('charcoal-stick', 'pencil', 'sketching', 'قلم فحم', 'Charcoal stick', 'أثر فحمي مطفأ وخشن الحواف.', 'Matte charcoal with rough edges.', 'pencil-2b', 'charcoal'),
  preset('crayon-stick', 'brush', 'materials', 'باستيل شمعي', 'Crayon', 'أثر شمعي خشن بحبيبات ومساحات غير متساوية.', 'Waxy, rough mark with irregular pigment coverage.', 'brush', 'crayon'),
  preset('textured-brush', 'brush', 'materials', 'فرشاة خامة', 'Texture brush', 'ملمس متكرر ومتفاوت داخل جسم الأثر.', 'Varied procedural grain across the brush body.', 'brush', 'texture'),
  preset('grain-brush', 'brush', 'materials', 'فرشاة حبيبية', 'Grain brush', 'حبيبات دقيقة موزعة على طول المسار.', 'Fine, distributed grain along the stroke.', 'brush', 'grain'),
  preset('hatching', 'pencil', 'sketching', 'تظليل بخطوط', 'Hatching', 'مجموعة خطوط دقيقة متوازية.', 'Fine, parallel marks for hatching.', 'pencil', 'hatching'),
  preset('ink-pen', 'pen', 'painting', 'قلم حبر', 'Ink pen', 'خط حبر ناعم ومتصل.', 'Smooth, continuous ink stroke.', 'pen', 'solid'),
  preset('round-brush', 'brush', 'painting', 'فرشاة دائرية', 'Round brush', 'جسم مرن ومستدير الأطراف.', 'Flexible body with rounded ends.', 'brush', 'round-brush'),
  preset('pressure-hard-edge', 'brush', 'painting', 'فرشاة ضغط حادة', 'Pressure — hard edge', 'تغير السمك مع حواف حادة.', 'Width variation with crisp edges.', 'brush', 'hard-edge'),
  preset('pressure-soft-edge', 'brush', 'painting', 'فرشاة ضغط ناعمة', 'Pressure — soft edge', 'تغير السمك مع حواف لينة.', 'Width variation with soft edges.', 'brush', 'soft-edge'),
  preset('round-paint-brush', 'brush', 'painting', 'فرشاة طلاء دائرية', 'Round paint brush', 'خط طلاء ممتلئ ومستدير.', 'Full, rounded paint stroke.', 'brush', 'round-paint'),
  preset('square-gradient', 'brush', 'painting', 'تدرج مربع', 'Square gradient', 'شريط عريض بحافة أقرب للمسطحة.', 'Broad band with a flatter edge.', 'brush', 'square-gradient'),
  preset('flat-paint-brush', 'brush', 'painting', 'فرشاة طلاء مسطحة', 'Flat paint brush', 'أثر عريض ذو طرف مسطح.', 'Wide mark with a flat-ended profile.', 'brush', 'flat-paint'),
  preset('chalk', 'brush', 'painting', 'طباشير', 'Chalk', 'حبيبات متقطعة على مسار الخط.', 'Broken, granular marks along the path.', 'brush', 'chalk'),
  preset('shallow-mark', 'brush', 'watercolor', 'أثر مائي خفيف', 'Shallow mark', 'أثر رفيع بتدرج خفيف.', 'Fine mark with gentle tonal variation.', 'brush', 'shallow-watercolor'),
  preset('dry-streak', 'brush', 'watercolor', 'فرشاة جافة', 'Dry streak', 'مسارات لونية متقطعة داخل الأثر.', 'Dry, broken streaks within the mark.', 'brush', 'dry-streak'),
  preset('worn-out-brush', 'brush', 'watercolor', 'فرشاة مهترئة', 'Worn-out brush', 'أثر خشن غير منتظم الحافة.', 'Rough stroke with an uneven edge.', 'brush', 'worn-brush'),
  preset('water-mark-outline', 'brush', 'watercolor', 'حافة مائية', 'Water mark outline', 'قلب أخف وحافة أوضح.', 'Lighter center with a more visible rim.', 'brush', 'watermark-outline'),
  preset('watercolor-paint', 'brush', 'watercolor', 'فرشاة ألوان مائية', 'Paint brush', 'طبقة لينة شبه شفافة.', 'Soft, partially translucent wash.', 'brush', 'watercolor-paint'),
  preset('saturated', 'brush', 'watercolor', 'صبغة مشبعة', 'Saturated', 'أثر كثيف ومركز اللون.', 'Dense, pigment-rich mark.', 'brush', 'saturated'),
  preset('blend-1', 'brush', 'watercolor', 'مزج 1', 'Blend 1', 'أثر عريض ناعم المزج.', 'Broad mark with soft blending.', 'brush', 'blend-1'),
  preset('blend-2', 'brush', 'watercolor', 'مزج 2', 'Blend 2', 'تدرج أكثر وضوحًا داخل الأثر.', 'More visible tonal variation.', 'brush', 'blend-2'),
  preset('blend-3', 'brush', 'watercolor', 'مزج 3', 'Blend 3', 'مزج خشن متعدد الحبيبات.', 'Rougher, granular blending.', 'brush', 'blend-3'),
  preset('fluffy', 'brush', 'materials', 'فرشاة زغبية', 'Fluffy', 'أثر ناعم منتشر الحواف.', 'Soft, feathery edges.', 'brush', 'fluffy'),
  preset('synthetic-brush', 'brush', 'materials', 'فرشاة صناعية', 'Synthetic brush', 'مسارات رفيعة متوازية داخل الفرشاة.', 'Fine parallel tracks within the body.', 'brush', 'synthetic'),
  preset('hair-1', 'brush', 'materials', 'شعر 1', 'Hair 1', 'خط مرن رفيع مع تفاوت بسيط.', 'Flexible fine line with slight variation.', 'brush', 'hair-1'),
  preset('hair-2', 'brush', 'materials', 'شعر 2', 'Hair 2', 'حزمة خطوط شعرية دقيقة.', 'Small bundle of fine hair-like lines.', 'brush', 'hair-2'),
  preset('hair-strands', 'brush', 'materials', 'خصل شعر', 'Hair strands', 'مسارات متوازية رفيعة ومتقاربة.', 'Several fine, closely spaced tracks.', 'brush', 'hair-strands'),
  preset('arabic-ruqah', 'arabic', 'arabic', 'رقعة', 'Ruq’ah', 'سن مائل بتباين واضح بين الاتجاهات.', 'Angled nib with strong directional contrast.', 'fountain', 'arabic-ruqah', 32),
  preset('arabic-diwani', 'arabic', 'arabic', 'ديواني', 'Diwani', 'سن أرفع وانحناءات لينة.', 'Finer nib feel with flowing curves.', 'fountain', 'arabic-diwani', 48),
  preset('arabic-thuluth', 'arabic', 'arabic', 'ثلث', 'Thuluth', 'سن عريض وتباين قوي في العرض.', 'Broad nib with pronounced width contrast.', 'fountain', 'arabic-thuluth', 35),
  preset('arabic-naskh', 'arabic', 'arabic', 'نسخ', 'Naskh', 'عرض متوازن وحواف محددة.', 'Balanced width with defined edges.', 'fountain', 'arabic-naskh', 42),
  preset('arabic-nastaliq', 'arabic', 'arabic', 'نستعليق', 'Nastaliq', 'سن مائل وأثر متدرج مرن.', 'Slanted nib with a fluid mark.', 'fountain', 'arabic-nastaliq', 28),
  preset('arabic-free', 'arabic', 'arabic', 'حر', 'Free style', 'فرشاة مرنة واسعة التغير.', 'Flexible brush with strong variation.', 'brush', 'arabic-free', 40),
  preset('arabic-retouch', 'arabic', 'arabic', 'رتوش', 'Retouch', 'خطوط رفيعة دقيقة.', 'Thin, precise finishing marks.', 'felt-tip', 'arabic-retouch'),
  preset('arabic-ends', 'arabic', 'arabic', 'نهايات', 'Ends', 'تضييق تدريجي لطرف الخط.', 'Gradual taper toward stroke ends.', 'fountain', 'arabic-ends', 38),
  preset('arabic-smudge', 'arabic', 'arabic', 'مزج ناعم', 'Smudge Blend', 'أثر لين واسع المزج.', 'Soft, broadly blended mark.', 'brush', 'arabic-smudge'),
  preset('arabic-powder', 'arabic', 'arabic', 'مسحوق لوني', 'Pigmented Powder', 'حبيبات دقيقة موزعة على المسار.', 'Fine pigment-like grain along the path.', 'brush', 'arabic-powder'),
];

const presetsById = new Map(BRUSH_STUDIO_PRESETS.map((entry) => [entry.id, entry]));
export const getBrushStudioPreset = (id: string | null | undefined) => id ? presetsById.get(id) : undefined;
const installableBrushIds = new Set(BRUSH_STUDIO_PRESETS.filter((entry) => !entry.existingEquivalent).map((entry) => entry.id));

export const BRUSH_STUDIO_SECTIONS: readonly { id: BrushStudioSection; nameAr: string; nameEn: string }[] = [
  { id: 'line-art', nameAr: 'فن الخط', nameEn: 'Line art' },
  { id: 'sketching', nameAr: 'الرسم والتخطيط', nameEn: 'Sketching' },
  { id: 'painting', nameAr: 'الطلاء', nameEn: 'Painting' },
  { id: 'watercolor', nameAr: 'الألوان المائية', nameEn: 'Watercolor' },
  { id: 'materials', nameAr: 'الخامات', nameEn: 'Materials' },
  { id: 'arabic', nameAr: 'الخط العربي', nameEn: 'Arabic calligraphy' },
];

export interface BrushStudioState {
  /** Only these catalog entries are added to the user's personal brush list. Array order is user order. */
  installedIds: string[];
  /** Hidden entries stay installed and can be restored from Studio. */
  hiddenIds: string[];
}

export const BRUSH_STUDIO_STORAGE_KEY = 'aew:brush-studio:v1';
export const BRUSH_STUDIO_DEFAULTS_MIGRATION_KEY = 'aew:brush-studio:installable-presets-v1';
export const BRUSH_STUDIO_REFERENCE_MIGRATION_KEY = 'aew:brush-studio:reference-presets-v2';
const allInstallableBrushIds = BRUSH_STUDIO_PRESETS
  .filter((entry) => !entry.existingEquivalent)
  .map((entry) => entry.id);
const newlyInstallableReferenceBrushIds = ['hb-pencil', '2b-pencil', 'ink-pen', 'round-brush'];
export const DEFAULT_BRUSH_STUDIO_STATE: BrushStudioState = {
  installedIds: allInstallableBrushIds,
  hiddenIds: [],
};
const knownBrushIds = new Set(BRUSH_STUDIO_PRESETS.map((entry) => entry.id));

export function normalizeBrushStudioState(value: unknown): BrushStudioState {
  const record = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<BrushStudioState>
    : {};
  const uniqueKnown = (ids: unknown, installableOnly = false): string[] => {
    if (!Array.isArray(ids)) return [];
    return [...new Set(ids.filter((id): id is string => typeof id === 'string'
      && knownBrushIds.has(id) && (!installableOnly || installableBrushIds.has(id))))];
  };
  const installedIds = uniqueKnown(record.installedIds, true);
  const installedSet = new Set(installedIds);
  const hiddenIds = uniqueKnown(record.hiddenIds).filter((id) => installedSet.has(id));
  return { installedIds, hiddenIds };
}

export function addBrushStudioPreset(state: BrushStudioState, id: string): BrushStudioState {
  if (!installableBrushIds.has(id) || state.installedIds.includes(id)) return state;
  return { ...state, installedIds: [...state.installedIds, id] };
}

export function removeBrushStudioPreset(state: BrushStudioState, id: string): BrushStudioState {
  return {
    installedIds: state.installedIds.filter((item) => item !== id),
    hiddenIds: state.hiddenIds.filter((item) => item !== id),
  };
}

export function hideBrushStudioPreset(state: BrushStudioState, id: string, hidden: boolean): BrushStudioState {
  if (!state.installedIds.includes(id)) return state;
  const hiddenIds = new Set(state.hiddenIds);
  if (hidden) hiddenIds.add(id);
  else hiddenIds.delete(id);
  return { ...state, hiddenIds: [...hiddenIds] };
}

export function moveBrushStudioPreset(state: BrushStudioState, id: string, direction: -1 | 1): BrushStudioState {
  const index = state.installedIds.indexOf(id);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= state.installedIds.length) return state;
  const installedIds = [...state.installedIds];
  [installedIds[index], installedIds[nextIndex]] = [installedIds[nextIndex]!, installedIds[index]!];
  return { ...state, installedIds };
}

export function readBrushStudioState(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage,
): BrushStudioState {
  if (!storage) return DEFAULT_BRUSH_STUDIO_STATE;
  try {
    const raw = storage.getItem(BRUSH_STUDIO_STORAGE_KEY);
    let state = raw ? normalizeBrushStudioState(JSON.parse(raw)) : DEFAULT_BRUSH_STUDIO_STATE;
    if (storage.getItem(BRUSH_STUDIO_DEFAULTS_MIGRATION_KEY) !== 'done') {
      // Populate the catalog's installable brushes once for existing and new
      // users. Later empty lists are intentional and must remain empty.
      state = normalizeBrushStudioState({
        ...state,
        installedIds: [...state.installedIds, ...allInstallableBrushIds],
      });
      storage.setItem(BRUSH_STUDIO_STORAGE_KEY, JSON.stringify(state));
      storage.setItem(BRUSH_STUDIO_DEFAULTS_MIGRATION_KEY, 'done');
    }
    if (storage.getItem(BRUSH_STUDIO_REFERENCE_MIGRATION_KEY) !== 'done') {
      // These visible reference brushes were previously routed to built-in
      // tools, so add them once without repopulating brushes the user removed.
      state = normalizeBrushStudioState({
        ...state,
        installedIds: [...state.installedIds, ...newlyInstallableReferenceBrushIds],
      });
      storage.setItem(BRUSH_STUDIO_STORAGE_KEY, JSON.stringify(state));
      storage.setItem(BRUSH_STUDIO_REFERENCE_MIGRATION_KEY, 'done');
    }
    return state;
  } catch {
    return DEFAULT_BRUSH_STUDIO_STATE;
  }
}

export function writeBrushStudioState(
  state: BrushStudioState,
  storage: Pick<Storage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage,
): void {
  if (!storage) return;
  try {
    storage.setItem(BRUSH_STUDIO_STORAGE_KEY, JSON.stringify(normalizeBrushStudioState(state)));
    storage.setItem(BRUSH_STUDIO_DEFAULTS_MIGRATION_KEY, 'done');
    storage.setItem(BRUSH_STUDIO_REFERENCE_MIGRATION_KEY, 'done');
  } catch {
    // Brush shortcuts are optional local preferences and must not interrupt drawing.
  }
}
