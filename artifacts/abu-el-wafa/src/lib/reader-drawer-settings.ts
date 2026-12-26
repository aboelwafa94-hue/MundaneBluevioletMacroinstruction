export const READER_DRAWER_CATALOG = {
  leftQuick: [
    { id: 'whiteboard', labelAr: 'السبورة البيضاء', labelEn: 'Whiteboard' },
    { id: 'mini-whiteboard', labelAr: 'السبورة المصغرة', labelEn: 'Mini Whiteboard' },
    { id: 'calculator', labelAr: 'الآلة الحاسبة', labelEn: 'Calculator' },
    { id: 'stickers', labelAr: 'مكتبة الملصقات', labelEn: 'Sticker library' },
  ],
  leftFull: [
    { id: 'mini-whiteboard-tools', labelAr: 'أدوات السبورة المصغرة', labelEn: 'Mini Whiteboard tools' },
    { id: 'scientific-library', labelAr: 'المكتبة العلمية', labelEn: 'Scientific library' },
    { id: 'document-tools', labelAr: 'قفل التحريك والعدسة ووضع الطالب', labelEn: 'Pan lock, magnifier and student mode' },
    { id: 'board-add-page', labelAr: 'إضافة صفحة سبورة', labelEn: 'Add whiteboard page' },
    { id: 'insert-image', labelAr: 'إدراج صورة', labelEn: 'Insert image' },
    { id: 'page-navigation', labelAr: 'التنقل ورقم الصفحة', labelEn: 'Page navigation and number' },
    { id: 'zoom-controls', labelAr: 'التكبير والتصغير', labelEn: 'Zoom controls' },
    { id: 'page-settings', labelAr: 'إعدادات الصفحة', labelEn: 'Page settings' },
    { id: 'page-turning', labelAr: 'تقليب الصفحات', labelEn: 'Page turning' },
    { id: 'board-tools', labelAr: 'إدارة السبورة وإعداداتها', labelEn: 'Whiteboard management and settings' },
    { id: 'workspace-tools', labelAr: 'إعدادات مساحة العمل والتحكم السريع', labelEn: 'Workspace settings and quick controls' },
    { id: 'workspace-status', labelAr: 'حالة الكتابة والتمرير', labelEn: 'Writing and scrolling status' },
  ],
  rightZoom: [
    { id: 'zoom-in', labelAr: 'تكبير الصفحة', labelEn: 'Zoom in' },
    { id: 'zoom-out', labelAr: 'تصغير الصفحة', labelEn: 'Zoom out' },
    { id: 'zoom-lock', labelAr: 'قفل التكبير', labelEn: 'Zoom lock' },
    { id: 'fit-width', labelAr: 'ملاءمة العرض', labelEn: 'Fit width' },
  ],
  rightRotation: [
    { id: 'rotate-left', labelAr: 'تدوير لليسار', labelEn: 'Rotate left' },
    { id: 'rotate-right', labelAr: 'تدوير لليمين', labelEn: 'Rotate right' },
    { id: 'rotate-custom', labelAr: 'تدوير بزاوية مخصصة', labelEn: 'Custom rotation' },
  ],
} as const;

export type ReaderDrawerSectionId = keyof typeof READER_DRAWER_CATALOG;
type CatalogItem<Section extends ReaderDrawerSectionId> =
  (typeof READER_DRAWER_CATALOG)[Section][number]['id'];
export type ReaderDrawerItemId = {
  [Section in ReaderDrawerSectionId]: CatalogItem<Section>
}[ReaderDrawerSectionId];

export type ReaderDrawerSectionSettings = {
  order: ReaderDrawerItemId[];
  hidden: ReaderDrawerItemId[];
};

export type ReaderDrawerSettings = Record<ReaderDrawerSectionId, ReaderDrawerSectionSettings> & {
  showPageNumber: boolean;
};

export const READER_DRAWER_SECTION_META: Record<ReaderDrawerSectionId, {
  labelAr: string;
  labelEn: string;
  descriptionAr: string;
  descriptionEn: string;
}> = {
  leftQuick: {
    labelAr: 'اللسان الأيسر · الفتحة الأولى',
    labelEn: 'Left tongue · first opening',
    descriptionAr: 'اختصارات الفتحة الأولى فقط.',
    descriptionEn: 'Shortcuts shown in the first opening.',
  },
  leftFull: {
    labelAr: 'اللسان الأيسر · الفتحة الثانية',
    labelEn: 'Left tongue · second opening',
    descriptionAr: 'أدوات إضافية تظهر عند فتح اللسان بالكامل.',
    descriptionEn: 'Additional tools shown when the tongue is fully opened.',
  },
  rightZoom: {
    labelAr: 'اللسان الأيمن · الفتحة الأولى',
    labelEn: 'Right tongue · first opening',
    descriptionAr: 'أدوات التكبير وملاءمة الصفحة.',
    descriptionEn: 'Zoom and page-fit tools.',
  },
  rightRotation: {
    labelAr: 'اللسان الأيمن · الفتحة الثانية',
    labelEn: 'Right tongue · second opening',
    descriptionAr: 'أدوات تدوير الصفحة.',
    descriptionEn: 'Page rotation tools.',
  },
};

const defaultSection = <Section extends ReaderDrawerSectionId>(
  section: Section,
): ReaderDrawerSectionSettings => ({
  order: READER_DRAWER_CATALOG[section].map((item) => item.id),
  hidden: [],
});

export const DEFAULT_READER_DRAWER_SETTINGS: ReaderDrawerSettings = {
  leftQuick: defaultSection('leftQuick'),
  leftFull: { ...defaultSection('leftFull'), hidden: ['scientific-library'] },
  rightZoom: defaultSection('rightZoom'),
  rightRotation: defaultSection('rightRotation'),
  showPageNumber: true,
};

function normalizeSection<Section extends ReaderDrawerSectionId>(
  section: Section,
  raw: unknown,
): ReaderDrawerSectionSettings {
  const allowed = new Set<string>(READER_DRAWER_CATALOG[section].map((item) => item.id));
  const value = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const seen = new Set<string>();
  const order = [
    ...(Array.isArray(value.order) ? value.order : []),
    ...READER_DRAWER_CATALOG[section].map((item) => item.id),
  ].filter((id): id is ReaderDrawerItemId => {
    if (typeof id !== 'string' || !allowed.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const hidden = Array.isArray(value.hidden)
    ? [...new Set(value.hidden.filter((id): id is ReaderDrawerItemId => typeof id === 'string' && allowed.has(id)))]
    : [];
  return { order, hidden };
}

export function normalizeReaderDrawerSettings(raw: unknown): ReaderDrawerSettings {
  const value = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const leftQuick = normalizeSection('leftQuick', value.leftQuick);
  const savedLeftQuick = value.leftQuick && typeof value.leftQuick === 'object'
    ? value.leftQuick as Record<string, unknown>
    : {};
  const legacyQuickOrder = Array.isArray(savedLeftQuick.order) ? savedLeftQuick.order : [];
  const legacyQuickHidden = Array.isArray(savedLeftQuick.hidden) ? savedLeftQuick.hidden : [];
  const leftFull = normalizeSection('leftFull', value.leftFull);
  const savedLeftFull = value.leftFull && typeof value.leftFull === 'object'
    ? value.leftFull as Record<string, unknown>
    : {};
  const savedLeftFullOrder = Array.isArray(savedLeftFull.order) ? savedLeftFull.order : [];
  if (legacyQuickOrder.includes('page-turning') && !savedLeftFullOrder.includes('page-turning')) {
    leftFull.order = leftFull.order.filter((item) => item !== 'page-turning');
    const pageSettingsIndex = leftFull.order.indexOf('page-settings');
    leftFull.order.splice(pageSettingsIndex < 0 ? leftFull.order.length : pageSettingsIndex + 1, 0, 'page-turning');
  }
  if (legacyQuickHidden.includes('page-turning') && !leftFull.hidden.includes('page-turning')) {
    leftFull.hidden.push('page-turning');
  }
  return {
    leftQuick,
    leftFull,
    rightZoom: normalizeSection('rightZoom', value.rightZoom),
    rightRotation: normalizeSection('rightRotation', value.rightRotation),
    showPageNumber: typeof value.showPageNumber === 'boolean' ? value.showPageNumber : true,
  };
}

export function visibleReaderDrawerItems(
  settings: ReaderDrawerSettings,
  section: ReaderDrawerSectionId,
): ReaderDrawerItemId[] {
  const sectionSettings = settings[section];
  const hidden = new Set(sectionSettings.hidden);
  return sectionSettings.order.filter((item) => !hidden.has(item));
}

export function setReaderDrawerItemVisible(
  settings: ReaderDrawerSettings,
  section: ReaderDrawerSectionId,
  item: ReaderDrawerItemId,
  visible: boolean,
): ReaderDrawerSettings {
  const sectionSettings = settings[section];
  const hidden = new Set(sectionSettings.hidden);
  if (visible) hidden.delete(item);
  else hidden.add(item);
  return { ...settings, [section]: { ...sectionSettings, hidden: [...hidden] } };
}

export function moveReaderDrawerItem(
  settings: ReaderDrawerSettings,
  section: ReaderDrawerSectionId,
  item: ReaderDrawerItemId,
  direction: -1 | 1,
): ReaderDrawerSettings {
  const order = [...settings[section].order];
  const index = order.indexOf(item);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= order.length) return settings;
  [order[index], order[nextIndex]] = [order[nextIndex], order[index]];
  return { ...settings, [section]: { ...settings[section], order } };
}
