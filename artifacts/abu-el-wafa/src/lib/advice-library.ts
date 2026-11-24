import { getBlob, putBlob, deleteBlob, uid } from './db';

export const ADVICE_LIBRARY_KEY = 'aew:advice-library:v1';
export const ADVICE_SETTINGS_KEY = 'aew:advice-settings:v1';
export const ADVICE_HISTORY_KEY = 'aew:advice-history:v1';
export const ADVICE_IMAGE_PREFIX = 'aew:advice-image:';
export const ADVICE_LIBRARY_EVENT = 'aew:advice-library-change';

export const ADVICE_CATEGORIES = [
  'الاجتهاد',
  'النجاح',
  'الثقة بالنفس',
  'الصبر',
  'التفوق',
  'تنظيم الوقت',
  'طلب العلم',
  'نصائح قبل الامتحان',
  'المذاكرة والمراجعة',
  'رسائل تشجيعية من المدرس',
] as const;

export type AdviceImageFit = 'contain' | 'cover';
export type AdviceImage = { id: string; name: string; alt: string; fit: AdviceImageFit };
export type AdviceItem = {
  id: string;
  title: string;
  text: string;
  description: string;
  category: string;
  groupId: string | null;
  images: AdviceImage[];
  enabled: boolean;
  favorite: boolean;
  order: number;
  createdAt: number;
  updatedAt: number;
};
export type AdviceGroup = { id: string; name: string; createdAt: number };
export type AdviceLibrary = { version: 1; items: AdviceItem[]; groups: AdviceGroup[]; categories: string[] };
export type AdviceStartupNoticeDuration = 0 | 30 | 60 | 90 | 120;
export type AdviceDisplaySettings = {
  showOnStartup: boolean;
  startupNoticeDurationSeconds: AdviceStartupNoticeDuration;
  animationsEnabled: boolean;
  animationSpeed: 'slow' | 'normal' | 'fast';
  animationStyle: 'zoom-fade' | 'fade' | 'slide';
  floatingButtonEnabled: boolean;
  floatingButtonPosition: { x: number; y: number } | null;
  floatingButtonSize: number;
  floatingButtonOpacity: number;
  floatingButtonLongPressLabel: boolean;
  studentControlsAutoHide: boolean;
  studentControlsHideDelay: 3 | 4 | 5;
  presentationFontScale: number;
};
export type AdviceImportMode = 'merge' | 'replace';
export type AdviceExport = {
  format: 'abu-el-wafa-advice-library';
  version: 1;
  exportedAt: string;
  library: AdviceLibrary;
  images: Array<{ id: string; name: string; type: string; data: string }>;
};

export const DEFAULT_ADVICE_DISPLAY_SETTINGS: AdviceDisplaySettings = {
  showOnStartup: true,
  startupNoticeDurationSeconds: 90,
  animationsEnabled: true,
  animationSpeed: 'normal',
  animationStyle: 'zoom-fade',
  floatingButtonEnabled: false,
  floatingButtonPosition: null,
  floatingButtonSize: 48,
  floatingButtonOpacity: 94,
  floatingButtonLongPressLabel: true,
  studentControlsAutoHide: true,
  studentControlsHideDelay: 4,
  presentationFontScale: 100,
};

const starterAdvice: Array<[string, string, string]> = [
  ['الاجتهاد', 'خطوة ثابتة كل يوم', 'الاجتهاد اليومي، ولو كان قليلًا، يصنع فرقًا كبيرًا مع الوقت.'],
  ['الاجتهاد', 'ابدأ بما تستطيع', 'لا تنتظر الظروف المثالية؛ ابدأ بالجزء الذي تقدر عليه الآن.'],
  ['الاجتهاد', 'التدريب يصنع الإتقان', 'كل محاولة جديدة تمنحك خبرة لم تكن لديك من قبل.'],
  ['الاجتهاد', 'الجهد لا يضيع', 'قد لا تظهر نتيجة تعبك فورًا، لكن كل جهد صادق يضيف إلى خبرتك.'],
  ['الاجتهاد', 'استمر بعد البداية', 'الحماس يبدأ الطريق، والاستمرار هو ما يوصلك إلى نهايته.'],
  ['النجاح', 'النجاح مسار', 'النجاح ليس لحظة واحدة؛ إنه مجموعة اختيارات صغيرة تتكرر.'],
  ['النجاح', 'تعلم من المحاولة', 'كل نتيجة تخبرك بما نجح وما يمكنك تحسينه في المرة القادمة.'],
  ['النجاح', 'عرّف هدفك', 'حين تعرف ما تريد إنجازه، يصبح اختيار الخطوة التالية أسهل.'],
  ['النجاح', 'احتفل بالتقدم', 'لاحظ ما أنجزته، فالتقدّم الصغير يستحق أن تراه وتقدّره.'],
  ['النجاح', 'النجاح يناسبك', 'لا تقارن بدايتك بمنتصف طريق شخص آخر؛ لكل متعلم مساره.'],
  ['الثقة بالنفس', 'ثق بقدرتك على التعلم', 'ليس مطلوبًا أن تعرف كل شيء الآن؛ ثق أنك قادر على التعلم.'],
  ['الثقة بالنفس', 'السؤال قوة', 'السؤال الواضح علامة اهتمام وفهم، وليس علامة ضعف.'],
  ['الثقة بالنفس', 'أخطاؤك لا تعرّفك', 'الخطأ جزء من التعلم، ولا يحدد قيمتك أو إمكاناتك.'],
  ['الثقة بالنفس', 'تحدث إلى نفسك بلطف', 'عامل نفسك كما تعامل صديقًا يتعلم ويحاول بجد.'],
  ['الثقة بالنفس', 'لكل شخص نقطة قوة', 'اكتشف الطريقة التي تتعلم بها أفضل، وابنِ عليها.'],
  ['الصبر', 'امنح الفهم وقته', 'بعض الأفكار تحتاج إلى أكثر من قراءة حتى تتضح.'],
  ['الصبر', 'توقف ثم تابع', 'استراحة قصيرة واعية قد تساعدك على العودة بتركيز أفضل.'],
  ['الصبر', 'التقدم لا يكون خطيًا', 'قد تتقدم بسرعة أحيانًا وببطء أحيانًا؛ كلاهما جزء من الطريق.'],
  ['الصبر', 'قسّم الصعب', 'حوّل المهمة الكبيرة إلى أجزاء صغيرة يسهل التعامل معها.'],
  ['الصبر', 'واصل بهدوء', 'الهدوء والصبر يساعدانك على رؤية الحل عندما يبدو بعيدًا.'],
  ['التفوق', 'افهم قبل أن تحفظ', 'الفهم الجيد يجعل المعلومات أسهل في التذكر والتطبيق.'],
  ['التفوق', 'راجع طريقة تفكيرك', 'اسأل نفسك: لماذا اخترت هذه الخطوة؟ فالتفسير يعمّق الفهم.'],
  ['التفوق', 'التفاصيل تصنع الفرق', 'راجع خطوات الحل، فقد تكشف لك ملاحظة صغيرة فكرة مهمة.'],
  ['التفوق', 'طبّق ما تعلمت', 'استخدم الفكرة في مثال جديد لترى مدى فهمك لها.'],
  ['التفوق', 'كن فضوليًا', 'السؤال الإضافي قد يفتح لك بابًا لفهم أوسع.'],
  ['تنظيم الوقت', 'خطط لخطوة واحدة', 'اكتب أهم مهمة الآن، وابدأ بها قبل الانتقال إلى غيرها.'],
  ['تنظيم الوقت', 'وقت للتركيز ووقت للراحة', 'التوازن بين الدراسة والاستراحة يساعد على استمرار التركيز.'],
  ['تنظيم الوقت', 'قدّر وقت المهمة', 'اختر مدة واقعية لكل مهمة واترك وقتًا قصيرًا للمراجعة.'],
  ['تنظيم الوقت', 'أبعد المشتتات', 'اجعل أدوات الدراسة قريبة والإشعارات غير الضرورية بعيدة.'],
  ['تنظيم الوقت', 'ابدأ بالأولوية', 'رتّب مهامك حسب الأهمية والموعد، لا حسب سهولة البدء فقط.'],
  ['طلب العلم', 'العلم ينمو بالمشاركة', 'اشرح فكرة لزميلك؛ فقد تكتشف أثناء الشرح ما لم تلحظه.'],
  ['طلب العلم', 'اسأل عن السبب', 'فهم السبب وراء القاعدة يجعل استخدامها أيسر من حفظها وحدها.'],
  ['طلب العلم', 'المعرفة رحلة', 'كل معلومة جديدة قد تربط بين أفكار كنت تعرفها من قبل.'],
  ['طلب العلم', 'اقرأ بتركيز', 'قراءة فقرة بفهم أفضل من المرور على صفحات كثيرة دون انتباه.'],
  ['طلب العلم', 'استفد من مصادر متعددة', 'إذا لم تتضح الفكرة، جرّب مثالًا أو رسمًا أو شرحًا مختلفًا.'],
  ['نصائح قبل الامتحان', 'استعد بهدوء', 'جهّز أدواتك ونم جيدًا؛ فالاستعداد يشمل راحتك أيضًا.'],
  ['نصائح قبل الامتحان', 'اقرأ السؤال مرتين', 'تأكد من المطلوب قبل اختيار القانون أو كتابة الإجابة.'],
  ['نصائح قبل الامتحان', 'ابدأ بما تعرف', 'حل الأسئلة الواضحة أولًا ثم عد إلى الأسئلة التي تحتاج وقتًا.'],
  ['نصائح قبل الامتحان', 'راقب الوقت', 'وزّع وقتك على الأسئلة واترك دقائق للمراجعة النهائية.'],
  ['نصائح قبل الامتحان', 'تنفس وخذ وقتك', 'إذا شعرت بالتوتر، توقف لحظة وخذ نفسًا بطيئًا ثم تابع.'],
  ['المذاكرة والمراجعة', 'راجع على فترات', 'المراجعة المتباعدة تساعدك على استرجاع المعلومات مدة أطول.'],
  ['المذاكرة والمراجعة', 'اختبر نفسك', 'أغلق الكتاب وحاول تذكر الفكرة قبل أن تعود إلى الإجابة.'],
  ['المذاكرة والمراجعة', 'نوّع طريقة المراجعة', 'استخدم أسئلة أو خرائط أو شرحًا بصوتك بدل إعادة القراءة فقط.'],
  ['المذاكرة والمراجعة', 'صحح فهمك', 'دوّن ما أخطأت فيه، ثم أعد المحاولة بعد مراجعة السبب.'],
  ['المذاكرة والمراجعة', 'اربط الأفكار', 'ارسم علاقة بين المفاهيم؛ الروابط تساعدك على استدعائها.'],
  ['رسائل تشجيعية من المدرس', 'أنا أرى تقدمك', 'لاحظت اجتهادك؛ واصل المحاولة فأنت تتقدم خطوة بعد خطوة.'],
  ['رسائل تشجيعية من المدرس', 'سؤالك مهم', 'سؤالك أضاف إلى النقاش وساعدنا على توضيح الفكرة للجميع.'],
  ['رسائل تشجيعية من المدرس', 'محاولتك محل تقدير', 'أقدّر شجاعتك في المحاولة، وسنصل للحل معًا.'],
  ['رسائل تشجيعية من المدرس', 'تعلمك أهم من السرعة', 'خذ وقتك في الفهم؛ المهم أن تبني معرفة تثق بها.'],
  ['رسائل تشجيعية من المدرس', 'واصل فضولك', 'فضولك ورغبتك في معرفة السبب بداية ممتازة للتعلم.'],
];

function emptyLibrary(): AdviceLibrary {
  return { version: 1, items: [], groups: [], categories: [...ADVICE_CATEGORIES] };
}

function makeStarterLibrary(): AdviceLibrary {
  const now = Date.now();
  return {
    version: 1,
    items: starterAdvice.map(([category, title, text], index) => ({
      id: `starter-${String(index + 1).padStart(2, '0')}`,
      title,
      text,
      description: '',
      category,
      groupId: null,
      images: [],
      enabled: true,
      favorite: false,
      order: index,
      createdAt: now,
      updatedAt: now,
    })),
    groups: [],
    categories: [...ADVICE_CATEGORIES],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function normalizeLibrary(value: unknown): AdviceLibrary {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.items)
    || !Array.isArray(value.groups) || !Array.isArray(value.categories)) {
    throw new Error('بيانات مكتبة النصائح المحلية غير صالحة؛ لم يتم استبدالها.');
  }
  const groups = value.groups.map((group) => {
    if (!isRecord(group) || typeof group.id !== 'string' || typeof group.name !== 'string') {
      throw new Error('تحتوي مكتبة النصائح على مجموعة غير صالحة.');
    }
    return { id: group.id, name: group.name, createdAt: typeof group.createdAt === 'number' ? group.createdAt : Date.now() };
  });
  const groupIds = new Set(groups.map((group) => group.id));
  const items = value.items.map((entry, index): AdviceItem => {
    if (!isRecord(entry) || typeof entry.id !== 'string' || typeof entry.title !== 'string'
      || typeof entry.text !== 'string' || typeof entry.description !== 'string'
      || typeof entry.category !== 'string' || !Array.isArray(entry.images)) {
      throw new Error('تحتوي مكتبة النصائح على نصيحة غير صالحة.');
    }
    const images = entry.images.map((image): AdviceImage => {
      if (!isRecord(image) || typeof image.id !== 'string' || typeof image.name !== 'string'
        || typeof image.alt !== 'string' || (image.fit !== 'contain' && image.fit !== 'cover')) {
        throw new Error('تحتوي مكتبة النصائح على صورة غير صالحة.');
      }
      return { id: image.id, name: image.name, alt: image.alt, fit: image.fit };
    });
    const groupId = typeof entry.groupId === 'string' && groupIds.has(entry.groupId) ? entry.groupId : null;
    const hasContent = entry.text.trim().length > 0 || images.length > 0;
    if (!hasContent) throw new Error('كل نصيحة يجب أن تحتوي على نص أو صورة واحدة على الأقل.');
    return {
      id: entry.id,
      title: entry.title,
      text: entry.text,
      description: entry.description,
      category: entry.category.trim() || 'غير مصنف',
      groupId,
      images,
      enabled: entry.enabled !== false,
      favorite: entry.favorite === true,
      order: typeof entry.order === 'number' && Number.isFinite(entry.order) ? entry.order : index,
      createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : Date.now(),
      updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : Date.now(),
    };
  });
  const categories = [...new Set([
    ...ADVICE_CATEGORIES,
    ...value.categories.filter((category): category is string => typeof category === 'string' && !!category.trim()).map((category) => category.trim()),
    ...items.map((item) => item.category),
  ])];
  return { version: 1, items, groups, categories };
}

function notifyChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ADVICE_LIBRARY_EVENT));
}

export function readAdviceLibrary(): AdviceLibrary {
  const raw = localStorage.getItem(ADVICE_LIBRARY_KEY);
  if (raw === null) {
    const initial = makeStarterLibrary();
    localStorage.setItem(ADVICE_LIBRARY_KEY, JSON.stringify(initial));
    return initial;
  }
  return normalizeLibrary(JSON.parse(raw));
}

export function saveAdviceLibrary(library: AdviceLibrary): AdviceLibrary {
  const normalized = normalizeLibrary(library);
  localStorage.setItem(ADVICE_LIBRARY_KEY, JSON.stringify(normalized));
  notifyChanged();
  return normalized;
}

export function subscribeAdviceLibrary(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(ADVICE_LIBRARY_EVENT, listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === ADVICE_LIBRARY_KEY || event.key === ADVICE_SETTINGS_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(ADVICE_LIBRARY_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function readAdviceDisplaySettings(): AdviceDisplaySettings {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(ADVICE_SETTINGS_KEY) ?? 'null');
    if (!isRecord(value)) return { ...DEFAULT_ADVICE_DISPLAY_SETTINGS };
    return {
      showOnStartup: value.showOnStartup !== false,
      startupNoticeDurationSeconds: value.startupNoticeDurationSeconds === 0
        || value.startupNoticeDurationSeconds === 30
        || value.startupNoticeDurationSeconds === 60
        || value.startupNoticeDurationSeconds === 120
        ? value.startupNoticeDurationSeconds : 90,
      animationsEnabled: value.animationsEnabled !== false,
      animationSpeed: value.animationSpeed === 'slow' || value.animationSpeed === 'fast' ? value.animationSpeed : 'normal',
      animationStyle: value.animationStyle === 'fade' || value.animationStyle === 'slide' ? value.animationStyle : 'zoom-fade',
      floatingButtonEnabled: value.floatingButtonEnabled === true,
      floatingButtonPosition: normalizeFloatingButtonPosition(value.floatingButtonPosition),
      floatingButtonSize: clampNumber(value.floatingButtonSize, 36, 64, DEFAULT_ADVICE_DISPLAY_SETTINGS.floatingButtonSize),
      floatingButtonOpacity: clampNumber(value.floatingButtonOpacity, 25, 100, DEFAULT_ADVICE_DISPLAY_SETTINGS.floatingButtonOpacity),
      floatingButtonLongPressLabel: value.floatingButtonLongPressLabel !== false,
      studentControlsAutoHide: value.studentControlsAutoHide !== false,
      studentControlsHideDelay: value.studentControlsHideDelay === 3 || value.studentControlsHideDelay === 5
        ? value.studentControlsHideDelay : 4,
      presentationFontScale: clampNumber(value.presentationFontScale, 70, 160, DEFAULT_ADVICE_DISPLAY_SETTINGS.presentationFontScale),
    };
  } catch {
    return { ...DEFAULT_ADVICE_DISPLAY_SETTINGS };
  }
}

export function saveAdviceDisplaySettings(settings: AdviceDisplaySettings): AdviceDisplaySettings {
  const normalized: AdviceDisplaySettings = {
    showOnStartup: settings.showOnStartup !== false,
    startupNoticeDurationSeconds: settings.startupNoticeDurationSeconds === 0
      || settings.startupNoticeDurationSeconds === 30
      || settings.startupNoticeDurationSeconds === 60
      || settings.startupNoticeDurationSeconds === 120
      ? settings.startupNoticeDurationSeconds : 90,
    animationsEnabled: settings.animationsEnabled !== false,
    animationSpeed: settings.animationSpeed === 'slow' || settings.animationSpeed === 'fast' ? settings.animationSpeed : 'normal',
    animationStyle: settings.animationStyle === 'fade' || settings.animationStyle === 'slide' ? settings.animationStyle : 'zoom-fade',
    floatingButtonEnabled: settings.floatingButtonEnabled === true,
    floatingButtonPosition: normalizeFloatingButtonPosition(settings.floatingButtonPosition),
    floatingButtonSize: clampNumber(settings.floatingButtonSize, 36, 64, DEFAULT_ADVICE_DISPLAY_SETTINGS.floatingButtonSize),
    floatingButtonOpacity: clampNumber(settings.floatingButtonOpacity, 25, 100, DEFAULT_ADVICE_DISPLAY_SETTINGS.floatingButtonOpacity),
    floatingButtonLongPressLabel: settings.floatingButtonLongPressLabel !== false,
    studentControlsAutoHide: settings.studentControlsAutoHide !== false,
    studentControlsHideDelay: settings.studentControlsHideDelay === 3 || settings.studentControlsHideDelay === 5
      ? settings.studentControlsHideDelay : 4,
    presentationFontScale: clampNumber(settings.presentationFontScale, 70, 160, DEFAULT_ADVICE_DISPLAY_SETTINGS.presentationFontScale),
  };
  localStorage.setItem(ADVICE_SETTINGS_KEY, JSON.stringify(normalized));
  notifyChanged();
  return normalized;
}

export async function storeAdviceImage(file: File): Promise<AdviceImage> {
  if (!file.type.startsWith('image/')) throw new Error('اختر ملف صورة صالحًا.');
  if (file.size > 30 * 1024 * 1024) throw new Error('حجم الصورة الواحدة يجب ألا يتجاوز 30 ميجابايت.');
  const id = `${ADVICE_IMAGE_PREFIX}${uid()}`;
  await putBlob(id, file);
  return { id, name: file.name || 'صورة', alt: '', fit: 'contain' };
}

export async function removeAdviceItem(itemId: string): Promise<void> {
  const library = readAdviceLibrary();
  const item = library.items.find((entry) => entry.id === itemId);
  if (!item) return;
  saveAdviceLibrary({ ...library, items: library.items.filter((entry) => entry.id !== itemId) });
  for (const image of item.images) await deleteBlob(image.id);
}

function normalizeFloatingButtonPosition(value: unknown): { x: number; y: number } | null {
  if (!isRecord(value) || !Number.isFinite(value.x) || !Number.isFinite(value.y)) return null;
  return {
    x: Math.max(0, Math.min(1, Number(value.x))),
    y: Math.max(0, Math.min(1, Number(value.y))),
  };
}

function clampNumber(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
}

export function setAdviceFavorite(itemId: string, favorite: boolean): AdviceItem | null {
  const library = readAdviceLibrary();
  const target = library.items.find((item) => item.id === itemId);
  if (!target || target.favorite === favorite) return target ?? null;
  const updated = { ...target, favorite, updatedAt: Date.now() };
  saveAdviceLibrary({
    ...library,
    items: library.items.map((item) => item.id === itemId ? updated : item),
  });
  return updated;
}

export function rememberAdviceForDisplay(itemId: string, recentLimit = 10): void {
  let recent: string[] = [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(ADVICE_HISTORY_KEY) ?? '[]');
    if (Array.isArray(stored)) recent = stored.filter((id): id is string => typeof id === 'string').slice(-recentLimit);
  } catch {
    recent = [];
  }
  try {
    localStorage.setItem(ADVICE_HISTORY_KEY, JSON.stringify([...recent.filter((id) => id !== itemId), itemId].slice(-Math.max(1, recentLimit))));
  } catch {
    // A temporary storage failure should not prevent the selected advice from displaying.
  }
}

export async function chooseAdviceForDisplay(recentLimit = 10, category?: string): Promise<AdviceItem | null> {
  const library = readAdviceLibrary();
  const active = library.items.filter((item) => item.enabled && (!category || item.category === category));
  if (!active.length) return null;
  let recent: string[] = [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(ADVICE_HISTORY_KEY) ?? '[]');
    if (Array.isArray(stored)) recent = stored.filter((id): id is string => typeof id === 'string').slice(-recentLimit);
  } catch {
    recent = [];
  }
  const candidates = active.filter((item) => !recent.includes(item.id));
  const pool = candidates.length ? candidates : active;
  const selected = pool[Math.floor(Math.random() * pool.length)];
  rememberAdviceForDisplay(selected.id, recentLimit);
  return selected;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const comma = result.indexOf(',');
      if (comma < 0) reject(new Error('تعذر تجهيز صورة للتصدير.'));
      else resolve(result.slice(comma + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('تعذر قراءة صورة للتصدير.'));
    reader.readAsDataURL(blob);
  });
}

export async function exportAdviceLibrary(): Promise<Blob> {
  const library = readAdviceLibrary();
  const uniqueImages = new Map<string, AdviceImage>();
  for (const item of library.items) for (const image of item.images) uniqueImages.set(image.id, image);
  const images: AdviceExport['images'] = [];
  for (const image of uniqueImages.values()) {
    const blob = await getBlob(image.id);
    if (!blob) throw new Error(`الصورة «${image.name}» غير موجودة في التخزين المحلي.`);
    images.push({ id: image.id, name: image.name, type: blob.type || 'application/octet-stream', data: await blobToBase64(blob) });
  }
  const payload: AdviceExport = {
    format: 'abu-el-wafa-advice-library',
    version: 1,
    exportedAt: new Date().toISOString(),
    library,
    images,
  };
  return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

function decodeBase64(value: string): Uint8Array {
  if (value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw new Error('بيانات صورة غير صالحة في ملف المكتبة.');
  }
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function importAdviceLibrary(file: File, mode: AdviceImportMode): Promise<{ imported: number; images: number }> {
  if (file.size > 200 * 1024 * 1024) throw new Error('ملف المكتبة أكبر من الحد المسموح (200 ميجابايت).');
  const value: unknown = JSON.parse(await file.text());
  if (!isRecord(value) || value.format !== 'abu-el-wafa-advice-library' || value.version !== 1
    || !Array.isArray(value.images)) {
    throw new Error('ملف مكتبة النصائح غير صالح أو غير مدعوم.');
  }
  const importedLibrary = normalizeLibrary(value.library);
  const imageRecords: Array<{ id: string; name: string; type: string; data: string; bytes: Uint8Array }> = value.images.map((image) => {
    if (!isRecord(image) || typeof image.id !== 'string' || typeof image.name !== 'string'
      || typeof image.type !== 'string' || !image.type.startsWith('image/') || typeof image.data !== 'string') {
      throw new Error('يحتوي ملف المكتبة على صورة غير صالحة.');
    }
    return {
      id: image.id,
      name: image.name,
      type: image.type,
      data: image.data,
      bytes: decodeBase64(image.data),
    };
  });
  const imageById = new Map(imageRecords.map((image) => [image.id, image]));
  const referencedImages = new Set(importedLibrary.items.flatMap((item) => item.images.map((image) => image.id)));
  if ([...referencedImages].some((id) => !imageById.has(id))) throw new Error('هناك صورة ناقصة في ملف المكتبة.');
  const existing = readAdviceLibrary();
  const nextImageId = new Map<string, string>();
  for (const image of imageRecords) nextImageId.set(image.id, `${ADVICE_IMAGE_PREFIX}${uid()}`);
  const nextGroupId = new Map(importedLibrary.groups.map((group) => [group.id, mode === 'replace' ? group.id : uid()]));
  const nextItemId = new Map(importedLibrary.items.map((item) => [item.id, mode === 'replace' ? item.id : uid()]));
  const nextItems = importedLibrary.items.map((item) => ({
    ...item,
    id: nextItemId.get(item.id)!,
    groupId: item.groupId ? nextGroupId.get(item.groupId) ?? null : null,
    images: item.images.map((image) => ({ ...image, id: nextImageId.get(image.id)! })),
    order: mode === 'merge' ? existing.items.length + item.order : item.order,
    updatedAt: Date.now(),
  }));
  const nextGroups = importedLibrary.groups.map((group) => ({ ...group, id: nextGroupId.get(group.id)! }));
  const library: AdviceLibrary = {
    version: 1,
    items: mode === 'replace' ? nextItems : [...existing.items, ...nextItems],
    groups: mode === 'replace' ? nextGroups : [...existing.groups, ...nextGroups],
    categories: [...new Set([...(mode === 'replace' ? [] : existing.categories), ...importedLibrary.categories])],
  };
  const storedImageIds: string[] = [];
  try {
    for (const image of imageRecords) {
      const id = nextImageId.get(image.id)!;
      const imageBuffer = new ArrayBuffer(image.bytes.byteLength);
      new Uint8Array(imageBuffer).set(image.bytes);
      await putBlob(id, new Blob([imageBuffer], { type: image.type }));
      storedImageIds.push(id);
    }
    saveAdviceLibrary(library);
  } catch (error) {
    for (const id of storedImageIds) await deleteBlob(id);
    throw error;
  }
  if (mode === 'replace') {
    const oldImages = existing.items.flatMap((item) => item.images.map((image) => image.id));
    for (const id of oldImages) await deleteBlob(id);
  }
  return { imported: nextItems.length, images: imageRecords.length };
}

export function canAnimateAdvice(settings: AdviceDisplaySettings, reduceMotion?: boolean): boolean {
  if (!settings.animationsEnabled) return false;
  if (reduceMotion ?? (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) return false;
  return true;
}
