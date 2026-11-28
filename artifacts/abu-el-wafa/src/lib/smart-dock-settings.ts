export type SmartDockEdge = 'top' | 'bottom' | 'left' | 'right';
export type SmartDockState = 'expanded' | 'compact' | 'collapsed';
export type SmartDockSize = 'small' | 'medium' | 'large';

export type SmartDockToolId =
  | 'mode' | 'select' | 'pen' | 'pencil' | 'highlight' | 'eraser' | 'shapes' | 'text'
  | 'color' | 'width' | 'undo' | 'redo' | 'laser' | 'clearLaser'
  | 'prevPage' | 'nextPage' | 'calculator' | 'files' | 'board'
  | 'scientificLibrary' | 'fullscreen' | 'clear' | 'delete' | 'toggleToolbar' | 'toolbarSettings' | 'penSettings' | 'scrollSettings' | 'teacherTools' | 'previousTool';

export type SmartDockEntry = SmartDockToolId | 'separator' | 'group';

export interface SmartDockConfig {
  edge: SmartDockEdge;
  state: SmartDockState;
  autoHide: boolean;
  locked: boolean;
  opacity: number;
  size: SmartDockSize;
  spacing: number;
  iconSize: number;
  revision?: number;
  position: { x: number; y: number };
  items: SmartDockEntry[];
}

export const SMART_DOCK_KEY = 'aew:smart-dock';

export const SMART_DOCK_CATALOG: Array<{
  id: SmartDockToolId;
  ar: string;
  en: string;
  shortcut?: string;
}> = [
  { id: 'mode', ar: 'تبديل تمرير / كتابة', en: 'Toggle Scroll / Write', shortcut: 'toggleMode' },
  { id: 'select', ar: 'تحديد / لاسو', en: 'Select / lasso', shortcut: 'toolSelect' },
  { id: 'pen', ar: 'القلم وإعداداته', en: 'Pen & options', shortcut: 'toolPen' },
  { id: 'pencil', ar: 'قلم الرصاص وإعداداته', en: 'Pencil & options' },
  { id: 'highlight', ar: 'قلم التظليل', en: 'Highlighter', shortcut: 'toolHighlight' },
  { id: 'eraser', ar: 'الممحاة', en: 'Eraser', shortcut: 'toolEraser' },
  { id: 'shapes', ar: 'مكتبة الأشكال', en: 'Shape library', shortcut: 'shapeLine' },
  { id: 'text', ar: 'النص', en: 'Text', shortcut: 'toolText' },
  { id: 'color', ar: 'لون القلم', en: 'Pen color' },
  { id: 'width', ar: 'سماكة الخط', en: 'Stroke width' },
  { id: 'undo', ar: 'تراجع', en: 'Undo', shortcut: 'undo' },
  { id: 'redo', ar: 'إعادة', en: 'Redo', shortcut: 'redo' },
  { id: 'laser', ar: 'مؤشر العرض', en: 'Presenter pointer', shortcut: 'toggleLaser' },
  { id: 'clearLaser', ar: 'إخفاء نقطة الليزر', en: 'Hide laser dot', shortcut: 'clearLaser' },
  { id: 'prevPage', ar: 'الصفحة السابقة', en: 'Previous page', shortcut: 'prevPage' },
  { id: 'nextPage', ar: 'الصفحة التالية', en: 'Next page', shortcut: 'nextPage' },
  { id: 'calculator', ar: 'الآلة الحاسبة', en: 'Calculator', shortcut: 'calculator' },
  { id: 'files', ar: 'قائمة الملفات', en: 'File sidebar', shortcut: 'toggleFiles' },
  { id: 'board', ar: 'PDF / السبورة', en: 'PDF / whiteboard', shortcut: 'toggleBoard' },
  { id: 'scientificLibrary', ar: 'المكتبة العلمية', en: 'Scientific library' },
  { id: 'fullscreen', ar: 'ملء الشاشة', en: 'Fullscreen', shortcut: 'fullscreen' },
  { id: 'clear', ar: 'مسح تعليقات الصفحة', en: 'Clear page annotations', shortcut: 'clearPage' },
  { id: 'delete', ar: 'حذف التحديد', en: 'Delete selection', shortcut: 'deleteSelection' },
  { id: 'toggleToolbar', ar: 'إخفاء الشريط', en: 'Hide toolbar', shortcut: 'toolbar' },
  { id: 'toolbarSettings', ar: 'إعدادات الشريط', en: 'Toolbar settings', shortcut: 'openToolbarSettings' },
  { id: 'penSettings', ar: 'إعدادات القلم', en: 'Pen settings', shortcut: 'openPenSettings' },
  { id: 'scrollSettings', ar: 'إعدادات التمرير', en: 'Scroll settings', shortcut: 'openScrollSettings' },
  { id: 'teacherTools', ar: 'أدوات المعلم', en: 'Teacher tools' },
  { id: 'previousTool', ar: 'التبديل بين آخر أداتين', en: 'Toggle last two tools', shortcut: 'togglePreviousTool' },
];

export const DEFAULT_SMART_DOCK: SmartDockConfig = {
  edge: 'top',
  state: 'compact',
  autoHide: false,
  locked: false,
  opacity: 90,
  size: 'small',
  spacing: 2,
  iconSize: 16,
  revision: 1,
  position: { x: 0, y: 0 },
  items: [
    'mode', 'separator', 'select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes',
    'separator', 'color', 'width', 'undo', 'redo',
  ],
};

const TOOL_IDS = new Set<string>(SMART_DOCK_CATALOG.map((item) => item.id));
const ENTRY_IDS = new Set<string>([...TOOL_IDS, 'separator', 'group']);

export function normalizeSmartDock(value: Partial<SmartDockConfig> | null | undefined): SmartDockConfig {
  const rawItems = Array.isArray(value?.items) ? value.items : [];
  const seenTools = new Set<SmartDockToolId>();
  const items = rawItems.filter((item): item is SmartDockEntry => {
    if (typeof item !== 'string' || !ENTRY_IDS.has(item)) return false;
    if (item === 'separator' || item === 'group') return true;
    if (seenTools.has(item as SmartDockToolId)) return false;
    seenTools.add(item as SmartDockToolId);
    return true;
  });
  if (value?.revision !== 1 && !items.includes('pencil')) {
    const penIndex = items.indexOf('pen');
    items.splice(penIndex < 0 ? items.length : penIndex + 1, 0, 'pencil');
  }
  const position = value?.position;
  return {
    edge: value?.edge === 'bottom' || value?.edge === 'left' || value?.edge === 'right' ? value.edge : 'top',
    state: value?.state === 'expanded' || value?.state === 'collapsed' ? value.state : 'compact',
    autoHide: typeof value?.autoHide === 'boolean' ? value.autoHide : DEFAULT_SMART_DOCK.autoHide,
    locked: typeof value?.locked === 'boolean' ? value.locked : DEFAULT_SMART_DOCK.locked,
    opacity: Number.isFinite(value?.opacity) ? Math.max(0, Math.min(100, Number(value?.opacity))) : DEFAULT_SMART_DOCK.opacity,
    size: value?.size === 'medium' || value?.size === 'large' ? value.size : 'small',
    spacing: Number.isFinite(value?.spacing) ? Math.max(0, Math.min(12, Number(value?.spacing))) : DEFAULT_SMART_DOCK.spacing,
    iconSize: Number.isFinite(value?.iconSize) ? Math.max(12, Math.min(32, Number(value?.iconSize))) : DEFAULT_SMART_DOCK.iconSize,
    revision: 1,
    position: {
      x: Number.isFinite(position?.x) ? Math.max(0, Number(position!.x)) : DEFAULT_SMART_DOCK.position.x,
      y: Number.isFinite(position?.y) ? Math.max(0, Number(position!.y)) : DEFAULT_SMART_DOCK.position.y,
    },
    items: Array.isArray(value?.items) ? items : [...DEFAULT_SMART_DOCK.items],
  };
}
