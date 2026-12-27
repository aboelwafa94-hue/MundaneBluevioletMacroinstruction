import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EdgeZoneMiniPreview, EdgeZonePreview } from '@/components/edge-zone-preview';
import { EdgeSwipeDiagnosticReport } from '@/components/edge-swipe-diagnostic-report';
import { useLocation } from 'wouter';
import { isTauri } from '@tauri-apps/api/core';
import {
  Activity, BookOpen, Calculator as CalculatorIcon, Check, ChevronDown, ClipboardCopy, Clock, Database, FileText, Gauge, HardDrive, Share2, Presentation, Sigma, Sticker, Sparkles,
  Keyboard, LayoutGrid, Monitor, MousePointer2, Palette, PenLine, RotateCcw, Settings2,
  ShieldCheck, SlidersHorizontal, Upload, WandSparkles, Languages,
} from 'lucide-react';
import { SettingsCenterShell, type SettingsNavigationSection, type SettingsSearchResult } from '@/components/settings-center-shell';
import { scientificDocumentIdFromLocation, scientificLibraryHref } from '@/lib/scientific-library-navigation';
import {
  DEFAULT_LIBRARY_DENSITY, LIBRARY_PREFERENCES_KEY, normalizeLibraryDensity,
  type LibraryDensity,
} from '@/lib/library-display';
import { MAIN_TOOLBAR_CATALOG } from '@/components/main-toolbar-customizer';
import { ShortcutSettingsPanel } from '@/components/shortcut-settings';
import { TestPenWorkspace } from '@/components/pen-settings-dialog';
import { QuickControlCenter } from '@/components/quick-control-center';
import { ToolSizeControl } from '@/components/tool-size-control';
import { ThemeWallpaperEditor } from '@/components/theme-wallpaper-editor';
import { StartupScreenEditor } from '@/components/startup-screen-editor';
import { ThemePaletteGallery } from '@/components/theme-palette-gallery';
import { WhiteboardSettingsEditor } from '@/components/whiteboard-settings-editor';
import { ClosedRadialItemsControl } from '@/components/closed-radial-items-control';
import { MatepadArcAnimationPicker } from '@/components/matepad-arc-animation-picker';
import { AiAssistantSettingsPanel } from '@/components/ai-assistant-settings-panel';
import { ArabTermSettingsCard } from '@/components/arabterm-settings-card';
import { BRUSHES, BRUSH_WIDTHS, INK_COLORS, type Brush, type EraserMode, type ShapeTool } from '@/lib/annotations';
import { ConfirmDialog } from '@/components/dialogs';
import { useToast } from '@/hooks/use-toast';
import { ACTIONS, useRemote } from '@/lib/remote';
import { useCalculator, updateCalculatorPreferences } from '@/components/calculator';
import { useScrollSettings, useWhiteboardScrollSettings, DEFAULT_SCROLL_SETTINGS, DEFAULT_WHITEBOARD_SCROLL_SETTINGS, type ScrollPreset } from '@/lib/scroll-settings';
import type { WhiteboardCustomPreset } from '@/lib/whiteboard-state';
import { clearPdfDiagnostics, onPdfDiagnosticsChange, readPdfDiagnostics } from '@/lib/pdf-performance';
import {
  defaultPerformanceSettingsForRuntime, readPerformanceSettings, writePerformanceSettings, type PerformanceSettings, type RenderQuality,
} from '@/lib/performance-settings';
import {
  readAndroidKeepScreenOnPreference, saveAndroidKeepScreenOnPreference,
} from '@/lib/android-keep-screen-on';
import {
  clearFrameTiming, FRAME_TIMING_UPDATED_EVENT, MIN_COMPARABLE_FRAME_COUNT, readFrameTimingByQuality, readFrameTimingForQuality,
} from '@/lib/frame-timing';
const StickerLibraryDialog = lazy(() => import('@/components/sticker-library-dialog'));
import {
  DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS, normalizeWorkspaceFileDrawerSettings,
  WORKSPACE_EDGE_SHORTCUT_ACTIONS, WORKSPACE_FILE_DRAWER_SETTINGS_KEY, type WorkspaceFileDrawerSettings,
} from '@/lib/workspace-file-drawer';
import {
  DEFAULT_EDGE_ZONE_SETTINGS, EDGE_ZONE_DESKTOP_SIDE_INSET_PX, EDGE_ZONE_LIMITS, EDGE_ZONE_SETTINGS_KEY,
  EDGE_ZONE_SIDE_INSET_PX, normalizeEdgeZoneSettings, type EdgeZoneSettings,
} from '@/lib/edge-zone-settings';
import { getPdfRuntimeInfo, inspectPdf, isPdfFile } from '@/lib/pdf';
import {
  clearAndroidPdfCanvasBoundsSamples, clearAndroidPdfPageRenderEvents, pdfRuntimeReport,
  readPdfRuntimeEvents, recordPdfImportFailure, recordPdfRuntimeEvent,
  readAndroidPdfPageRenderEvents, readAndroidPdfCanvasBoundsSamples, subscribePdfRuntimeDiagnostics, type PdfRuntimeEvent,
  cancelAndroidPdfMotionFrameTraceCapture, clearAndroidPdfMotionFrameTraces,
  isAndroidPdfMotionFrameTraceCaptureArmed, readAndroidPdfMotionFrameTraces,
  startAndroidPdfMotionFrameTraceCapture, subscribeAndroidPdfMotionFrameTraceCapture,
} from '@/lib/pdf-runtime-diagnostics';
import {
  readAndroidFastScrollPreviewOnlyExperiment,
  setAndroidFastScrollPreviewOnlyExperimentEnabled,
} from '@/lib/pdf-motion-experiment';
import {
  isPdfCanvasBoundsCaptureEnabled, PDF_CANVAS_BOUNDS_CAPTURE_CHANGED,
  setPdfCanvasBoundsCaptureEnabled,
} from '@/lib/pdf-canvas-bounds-capture';
import { inspectAndPreserveInvalidColors, normalizeStoredColor } from '@/lib/color-safety.js';
import { normalizeToolPreferences, type ToolPreferences } from '@/lib/tool-preferences';
import {
  DEFAULT_PEN_SETTINGS, PEN_SETTINGS_KEY, TACT_OPTIMIZED_SETTINGS, normalizePenSettings,
  type PenSettings, type PressureCapability,
} from '@/lib/pen-settings';
import {
  mergeDevicePressureInputReport, mergePressureInputReport, normalizeDevicePressureInputReports,
  normalizePressureInputReports, PEN_DEVICE_PRESSURE_REPORTS_KEY, PEN_PRESSURE_REPORTS_KEY,
  type PressureInputReport,
} from '@/lib/pen-pressure-diagnostics';
import {
  detectRuntimeInputEnvironment, INPUT_DEVICE_PROFILE_KEY, inputDeviceProfilesForRuntime,
  INPUT_DEVICE_PROFILES,
  normalizeInputDeviceProfile, type InputDeviceProfile,
} from '@/lib/input-adapters';
import {
  DEFAULT_ANDROID_INPUT_PREFERENCES, normalizeAndroidInputPreferences,
  readAndroidInputPreferences, writeAndroidInputPreferences,
  ANDROID_INPUT_PREFERENCES_EVENT,
  DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES, mergeScreenTouchGestureSettings,
  normalizeWindowsScreenTouchGestures, readWindowsScreenTouchGestures,
  writeWindowsScreenTouchGestures, WINDOWS_SCREEN_TOUCH_GESTURES_EVENT,
  type AndroidInputPreferences,
  type ScreenTouchGesturePatch, type ScreenTouchGestureSettings,
} from '@/lib/android-input-preferences';
import {
  DEFAULT_SMART_SHAPE_SETTINGS, LEGACY_SMART_SHAPE_SETTINGS_KEY, loadSmartShapeSettings, normalizeSmartShapeSettings, SMART_SHAPE_SETTINGS_KEY,
  type SmartShapeSettings,
} from '@/lib/smart-shape-settings';
import {
  resetInputModeButtonPosition, SCREEN_TOUCH_GESTURE_ACTIONS, TACT_GESTURE_ACTIONS, TACT_TEMPORARY_TOOL_ACTIONS,
} from '@/lib/tact-input-shortcuts';
import { useTactInputShortcutSettings } from '@/lib/tact-input-shortcuts-store';
import { ModeButtonPositionSettings, TactInputShortcutsSettings } from '@/components/tact-input-shortcuts-settings';
import { settingsPenSectionTitle, settingsPlatform, settingsSectionVisible } from '@/lib/settings-platform';
import { SystemControlBarSettings } from '@/components/system-control-bar-settings';
import { StealthClockSettingsCard } from '@/components/stealth-clock-settings';
import { ExamClockSettingsCard } from '@/components/exam-clock-settings';
import { MatepadArcItemsSettings } from '@/components/matepad-arc-items-settings';
import {
  DEFAULT_TOOLBAR, DEFAULT_TOOLBAR_PRESENTATION, FLOATING_BAR_SEPARATORS, RADIAL_SEPARATORS, RADIAL_TOOL_CATALOG, normalizeToolbarPresentation,
  type FloatingBarItem, type FloatingBarSeparator, type FloatingBarTool, type RadialOrderItem, type RadialSeparator, type RadialToolItem,
  type ToolbarItem, type ToolbarPresentation, type ToolbarState,
} from '@/components/floating-toolbar';
import {
  DEFAULT_SMART_DOCK, normalizeSmartDock, SMART_DOCK_CATALOG, SMART_DOCK_KEY,
  type SmartDockConfig, type SmartDockEntry,
} from '@/lib/smart-dock-settings';
import {
  clearAllData, exportLocalBackup, formatBytes, importLocalBackup, isEncryptedBackupFile, requestPersistence, restoreDeletedDocument,
  storageEstimate,
} from '@/lib/db';
import type { DocMeta } from '@/lib/db';
import {
  AUTO_BACKUP_INTERVAL_OPTIONS, chooseAutoBackupFolder, deleteAutoBackup, describeAutoBackupFolder, folderBackupSupported, listAutoBackupMetas, loadAutoBackupSettings,
  restoreAutoBackupSnapshot, runAutoBackup, saveAutoBackupSettings,
  type AutoBackupMeta, type AutoBackupSettings,
} from '@/lib/auto-backup';
import {
  exportLessonPackage, importLessonPackage, isEncryptedLessonFile, listLessonChoices, readLessonPackageFile,
  type LessonImportMode,
} from '@/lib/lesson-package';
import { saveLessonPackageFile } from '@/lib/lesson-package-file';
import { MIN_BACKUP_PASSPHRASE_LENGTH } from '@/lib/backup-crypto';
import { AUDIT_LOG_LIMIT, listAuditEvents, logAuditEvent, verifyAuditChain, type AuditChainResult, type AuditEvent, type AuditEventType } from '@/lib/audit-log';
import { clearTrash, listTrashEntries, removeTrashEntry, TRASH_ENTRY_LIMIT, type TrashEntry } from '@/lib/trash';
import {
  DEFAULT_SETTINGS, readJSON, useSettings, writeJSON, type AppTheme, type Settings,
} from '@/lib/settings';
import {
  DEFAULT_ADVICE_DISPLAY_SETTINGS, readAdviceDisplaySettings, saveAdviceDisplaySettings,
  type AdviceDisplaySettings,
} from '@/lib/advice-library';
import { normalizeHexColor, readableForeground } from '@/lib/theme-appearance';
import {
  createDefaultStartupSplashDesign, normalizeStartupSplashDesign, type StartupSplashDesign,
} from '@/lib/startup-splash-design';
import { createStartupImagePreviewUrl, isSupportedStartupImage } from '@/lib/startup-image-file';
import {
  isHorizontalPageScrollDisabled, normalizePageSettings,
  readDefaultPageSettings, saveDefaultPageSettings, type PageSettings,
} from '@/lib/page-settings';
import {
  THEME_PALETTE_CATALOG, themePaletteMode, toggleThemePaletteFavoriteIds,
  type ThemePaletteColors, type ThemePaletteRecord,
} from '@/lib/theme-palette-catalog';
import { cn } from '@/lib/utils';
import {
  DEFAULT_TRANSLATION_SITE_URL, TRANSLATION_SITE_URL_ERROR_TEXT, TRANSLATION_SITE_URL_KEY,
  validateTranslationSiteUrl, type TranslationSiteUrlError,
} from '@/lib/translation-site';
import {
  DEFAULT_AI_ASSISTANT_SITES, writeAiAssistantSettings,
} from '@/lib/ai-assistant-sites';

const TOOLBAR_KEY = 'aew:toolbar';
const TOOLBAR_PRESENTATION_KEY = 'aew:toolbar-presentation';
const TOOL_PREFS_KEY = 'aew:tools';
const PEN_PRESETS_KEY = 'aew:pen-presets';
const ACTIVE_PEN_PRESET_KEY = 'aew:active-pen-preset';
const LIBRARY_KEY = LIBRARY_PREFERENCES_KEY;
const WORKSPACE_KEY = 'aew:multi-workspace';
const INPUT_MODE_KEY = 'aew:input-mode';
const CALCULATOR_KEY = 'aew:calculator';

type InputMode = 'scroll' | 'write';
type ViewState = {
  page: number; zoom: number; fit: 'width' | 'page' | null; layer: 'page' | 'board';
  overlay: boolean; scrollTop: number; prefs: ToolPreferences;
};
type ToolPrefs = ToolPreferences;
type PenPreset = { brush: Brush; color: string; level: number; width?: number };
type IsolatedPdfTest = { status: 'loading' } | { status: 'success'; pageCount: number } | { status: 'failed'; code: string };
type WorkspaceState = {
  openIds: string[]; primaryId: string; secondaryId: string | null;
  activePane: 'primary' | 'secondary'; mode: 'single' | 'split' | 'floating' | 'compare';
  orientation: 'vertical' | 'horizontal'; ratio: number; syncScroll: boolean;
  maximizedPane: 'primary' | 'secondary' | null;
  floating: { x: number; y: number; width: number; height: number; opacity: number; pinned: boolean; hidden: boolean };
};
type CalculatorPreferences = { mode: 'deg' | 'rad'; fraction: boolean; showHist: boolean; history: Array<{ expr: string; value: number }> };

const DEFAULT_TOOL_PREFS: ToolPrefs = {
  tool: 'pen', ink: '#17212b', hl: '#facc15', level: 1, brush: 'pen', lastPenBrush: 'pen', lastPencilBrush: 'pencil',
  brushPresetId: null, lastPenBrushPresetId: null, lastPencilBrushPresetId: null, lastMarkerBrushPresetId: null,
  shape: 'line', eraserMode: 'stroke',
  eraserOnlyHighlighter: false, eraserPressureEnabled: false, eraserSensitivity: 100, highlightOpacity: 40, shapeOpacity: 100, textOpacity: 100,
  toolSizes: { highlight: 12, eraser: 12, shape: 2.2, text: 16 },
  toolColors: { highlight: '#facc15', shape: '#17212b', text: '#17212b' },
};
const DEFAULT_PRESETS: PenPreset[] = [
  { brush: 'pen', color: INK_COLORS[0], level: 1, width: BRUSH_WIDTHS.pen[1] },
  { brush: 'pencil', color: INK_COLORS[1], level: 0, width: BRUSH_WIDTHS.pencil[0] },
  { brush: 'fountain', color: INK_COLORS[0], level: 2, width: BRUSH_WIDTHS.fountain[2] },
];
const PDF_TIMING_METRICS = [
  { key: 'open', label: 'فتح المستند' },
  { key: 'firstPage', label: 'ظهور الصفحة الأولى' },
  { key: 'pageJump', label: 'الانتقال لصفحة' },
  { key: 'documentSwitch', label: 'تبديل المستند' },
] as const;
const DEFAULT_WORKSPACE: WorkspaceState = {
  openIds: [], primaryId: '', secondaryId: null, activePane: 'primary', mode: 'single',
  orientation: 'vertical', ratio: 0.5, syncScroll: false, maximizedPane: null,
  floating: { x: 90, y: 54, width: 470, height: 510, opacity: 96, pinned: false, hidden: false },
};

const navGroups: SettingsNavigationSection[] = [
  {
    id: 'app', title: 'التطبيق', icon: Settings2,
    items: [
      { id: 'general', label: 'عام', description: 'اللغة وبدء التشغيل والتأكيدات', icon: Settings2 },
      { id: 'appearance', label: 'المظهر والتخصيص', description: 'السمة والألوان وكثافة الواجهة', icon: Palette },
      { id: 'library', label: 'المكتبة والملفات', description: 'الترتيب والمجلدات والاستيراد', icon: BookOpen },
      { id: 'advice', label: 'إدارة النصائح', description: 'مكتبة النصائح والصور والعرض أثناء الشرح', icon: WandSparkles },
    ],
  },
  {
    id: 'reading', title: 'القراءة والشرح', icon: PenLine,
    items: [
      { id: 'pdf', label: 'عارض PDF', description: 'التكبير والتمرير وعرض الصفحات', icon: FileText },
      { id: 'ocr-translation', label: 'OCR والترجمة', description: 'مصادر الترجمة وقواميس البحث المحلي وتراخيصها', icon: Languages },
      { id: 'ai-assistants', label: 'مساعدو الذكاء الاصطناعي', description: 'اختيار المواقع وحفظ تسجيل الدخول على Android وWindows', icon: Sparkles },
      { id: 'annotation', label: 'أدوات التعليق', description: 'أقلام وألوان وسماكة وأشكال', icon: PenLine },
      { id: 'scientific-library', label: 'المكتبة العلمية', description: 'الرسوم والصور العلمية وإدراجها في السبورة', icon: Sigma },
      { id: 'radial', label: 'الشريط والأدوات', description: 'التخطيط والراديال وFloating Bar وSmart Dock', icon: SlidersHorizontal },
      { id: 'tact', label: 'قلم TACT', description: 'السرعة والتنعيم واختبار القلم', icon: WandSparkles },
      { id: 'clock', label: 'الساعة', description: 'الساعة الهادئة أثناء ملء الشاشة', icon: Clock },
    ],
  },
    {
      id: 'whiteboard', title: 'السبورة', icon: Presentation,
      items: [
        { id: 'whiteboard', label: 'السبورة البيضاء', description: 'ملء الشاشة والعرض الافتراضي لكل الملفات', icon: Presentation },
      ],
    },
  {
    id: 'controls', title: 'التحكم ومساحة العمل', icon: LayoutGrid,
    items: [
      { id: 'shortcuts', label: 'الاختصارات والتحكم', description: 'لوحة المفاتيح وAir Mouse ومؤشر العرض', icon: Keyboard },
      { id: 'system-control-bar', label: 'شريط النظام', description: 'إظهار أوامر سطح المكتب وإدارة الأزرار والموضع العائم', icon: Monitor },
      { id: 'calculator', label: 'الآلة الحاسبة', description: 'الدرجات والكسور والسجل والذاكرة', icon: CalculatorIcon },
      { id: 'workspace', label: 'مساحة العمل', description: 'التبويبات والتقسيم والملفات العائمة والسحب من الحواف', icon: LayoutGrid },
    ],
  },
  {
    id: 'system', title: 'النظام والبيانات', icon: Database,
    items: [
      { id: 'performance', label: 'الأداء', description: 'أولوية الصفحات وجودة العرض والذاكرة', icon: Gauge },
      { id: 'data', label: 'البيانات والنسخ الاحتياطي', description: 'حفظ محلي وتصدير واستعادة', icon: Database },
      { id: 'about', label: 'حول التطبيق', description: 'الإصدار والتخزين والعمل دون اتصال', icon: Monitor },
    ],
  },
];

const navEnglish: Record<string, [string, string]> = {
  app: ['التطبيق', 'App'],
  reading: ['القراءة والشرح', 'Reading & teaching'],
  controls: ['التحكم ومساحة العمل', 'Controls & workspace'],
  system: ['النظام والبيانات', 'System & data'],
  general: ['عام', 'General'],
  appearance: ['المظهر والتخصيص', 'Appearance & customization'],
  library: ['المكتبة والملفات', 'Library & files'],
  advice: ['إدارة النصائح', 'Advice library'],
  pdf: ['عارض PDF', 'PDF viewer'],
  'ocr-translation': ['OCR والترجمة', 'OCR & translation'],
  'ai-assistants': ['مساعدو الذكاء الاصطناعي', 'AI assistants'],
  annotation: ['أدوات التعليق', 'Annotation tools'],
  'scientific-library': ['المكتبة العلمية', 'Scientific library'],
  radial: ['الشريط والأدوات', 'Toolbar & tools'],
  'toolbar-customize': ['تخصيص Smart Dock', 'Customize Smart Dock'],
  tact: ['قلم TACT', 'Pen settings'],
  whiteboard: ['السبورة البيضاء', 'Whiteboard'],
  shortcuts: ['الاختصارات والتحكم', 'Shortcuts & controls'],
  'system-control-bar': ['شريط النظام', 'System Control Bar'],
  calculator: ['الآلة الحاسبة', 'Calculator'],
  workspace: ['مساحة العمل', 'Workspace'],
  performance: ['الأداء', 'Performance'],
  data: ['البيانات والنسخ الاحتياطي', 'Data & backups'],
  about: ['حول التطبيق', 'About'],
};
const navDescriptionEnglish: Record<string, [string, string]> = {
  general: ['اللغة وبدء التشغيل والتأكيدات', 'Language, startup, and confirmations'],
  appearance: ['السمة والألوان وكثافة الواجهة', 'Theme, colors, and interface density'],
  library: ['الترتيب والمجلدات والاستيراد', 'Sorting, folders, and import'],
  advice: ['النصائح والصور والعرض أثناء الشرح', 'Advice, images, and classroom display'],
  clock: ['الساعة الهادئة أثناء ملء الشاشة', 'Stealth clock in fullscreen'],
  pdf: ['التكبير والتمرير وعرض الصفحات', 'Zoom, scrolling, and page display'],
  'ocr-translation': ['رابط موقع الترجمة الخارجي', 'External translation website'],
  'ai-assistants': ['اختيار المواقع وحفظ جلساتها محليًا', 'Choose sites and keep their sessions locally'],
  annotation: ['أقلام وألوان وسماكة وأشكال', 'Pens, colors, thickness, and shapes'],
  'scientific-library': ['الرسوم والصور العلمية وإدراجها في السبورة', 'Browse scientific diagrams and add them to the whiteboard'],
  radial: ['التخطيط والحجم والشفافية وترتيب الراديال', 'Layout, size, opacity, and radial order'],
  'toolbar-customize': ['تثبيت الحواف وإدارة الأدوات والترتيب', 'Docking, tools, and ordering'],
  tact: ['السرعة والتنعيم واختبار القلم', 'Speed, smoothing, and pen test'],
  whiteboard: ['ملء الشاشة والعرض الافتراضي لكل الملفات', 'Fullscreen and default view for all files'],
  shortcuts: ['لوحة المفاتيح وAir Mouse ومؤشر العرض', 'Keyboard, Air Mouse, and presenter pointer'],
  'system-control-bar': ['أزرار النظام والموضع والطي والسحب', 'System buttons, position, collapse, and dragging'],
  calculator: ['الدرجات والكسور والسجل والذاكرة', 'Angles, fractions, history, and memory'],
  workspace: ['التبويبات والتقسيم والملفات العائمة والسحب من الحواف', 'Tabs, split view, floating files, and edge gestures'],
  performance: ['أولوية الصفحات وجودة العرض والذاكرة', 'Page priority, rendering quality, and memory'],
  data: ['حفظ محلي وتصدير واستعادة', 'Local storage, export, and restore'],
  about: ['الإصدار والتخزين والعمل دون اتصال', 'Version, storage, and offline use'],
};
const searchEnglish: Record<string, [string, string, string, string]> = {
  'system-control-bar-settings': ['إعدادات System Control Bar', 'System Control Bar settings', 'إظهار أو إخفاء أزرار النظام، وموضع الشريط العائم واتجاهه وحجمه.', 'Show or hide system buttons and adjust the floating bar position, direction, and size.'],
  'advice-library': ['إدارة النصائح', 'Manage advice', 'إضافة النصائح والصور وتصنيفها وتصديرها.', 'Add, categorize, manage, and export advice and images.'],
  language: ['لغة التطبيق', 'App language', 'التبديل بين العربية والإنجليزية لكل الواجهة.', 'Switch the interface between Arabic and English.'],
  english: ['تسميات إنجليزية مساعدة / English labels', 'Secondary English labels', 'إظهار الإنجليزية أسفل النصوص العربية.', 'Show English beside Arabic labels.'],
  startup: ['استعادة آخر مستند عند بدء التشغيل', 'Restore last document on startup', 'ابدأ من المكتبة أو افتح آخر مستند استُخدم.', 'Open the library or resume the last document.'],
  'stealth-clock': ['الساعة الهادئة', 'Stealth clock', 'ساعة صغيرة هادئة تظهر عند الحاجة في أحد الأركان أثناء ملء الشاشة، مع اختيار المدينة والمنطقة الزمنية ونظام 12/24 ساعة.', 'A small quiet clock that appears on demand in a screen corner during fullscreen, with city, timezone, and 12/24-hour options.'],
  'exam-clock': ['ساعة الامتحان', 'Exam clock', 'عدّاد تنازلي كبير في منتصف الشاشة بمدة أو وقت انتهاء، مع تنبيه بصري هادئ عند اقتراب النهاية.', 'A large center-screen countdown by duration or end time, with a calm visual alert near the end.'],
  'confirm-delete': ['تأكيد قبل الحذف', 'Confirm before deleting', 'إظهار خطوة تأكيد قبل حذف ملف أو مجلد.', 'Ask before deleting a file or folder.'],
  'board-background': ['خلفية السبورة', 'Whiteboard background', 'اختيار السبورة البيضاء أو السوداء.', 'Choose a light or dark whiteboard.'],
  'whiteboard-display-default': ['طريقة عرض السبورة الافتراضية', 'Default whiteboard display', 'تُطبق على كل الملفات ما لم تضبط عرضًا خاصًا لملف.', 'Applies to all files unless a file has its own view settings.'],
  'whiteboard-orientation-default': ['اتجاه صفحة السبورة الافتراضي', 'Default whiteboard orientation', 'تُطبق على كل الملفات ما لم تضبط اتجاهًا خاصًا لملف.', 'Applies to all files unless a file has its own orientation.'],
  'whiteboard-axis-default': ['اتجاه تمرير السبورة الافتراضي', 'Default whiteboard scroll direction', 'تُطبق على كل الملفات ما لم تضبط اتجاهًا خاصًا لملف.', 'Applies to all files unless a file has its own scroll direction.'],
  theme: ['السمة الفاتحة أو الداكنة', 'Theme appearance', 'اختيار السمة الفاتحة أو الداكنة أو متابعة إعداد الجهاز.', 'Choose light, dark, or follow your device.'],
  'theme-colors': ['ألوان الثيم', 'Theme colors', 'تخصيص لون الخلفية واللوحات لكل وضع.', 'Customize the background and surface colors for each mode.'],
  'theme-wallpapers': ['صورة خلفية لكل سمة', 'Theme wallpapers', 'اختيار صورة محلية وضبطها للوضع الفاتح أو الداكن خلف المكتبة والإعدادات.', 'Choose and adjust a local wallpaper for the library and settings.'],
  'startup-branding': ['محرر شاشة البداية', 'Startup screen editor', 'تخصيص الخلفية والصورة والنصوص والتخطيطات محليًا.', 'Customize the background, portrait, text, and layout locally.'],
  accent: ['لون الواجهة', 'Interface accent', 'اختيار لون جاهز أو لون مخصص.', 'Choose a preset or custom color.'],
  density: ['كثافة الواجهة', 'Interface density', 'اختيار المسافات المريحة أو المدمجة.', 'Choose comfortable or compact spacing.'],
  'font-scale': ['حجم النص', 'Text size', 'تكبير أو تصغير عناصر الواجهة النصية.', 'Increase or decrease interface text size.'],
  'library-sort': ['ترتيب الملفات', 'Sort files', 'آخر فتح أو تعديل أو إضافة أو الاسم أو الحجم.', 'Sort by opened, modified, added, name, or size.'],
  'library-density': ['كثافة بطاقات المكتبة', 'Library card density', 'اختيار حجم بطاقات الكتب مع حفظه مستقلًا عن كثافة التطبيق.', 'Choose library card size independently from the app-wide density.'],
  'library-import': ['استيراد PDF والمجلدات', 'Import PDFs and folders', 'افتح المكتبة لإضافة ملف أو إنشاء مجلد.', 'Open the library to add a file or folder.'],
  'sticker-library': ['مكتبة الملصقات', 'Sticker library', 'إدارة الملصقات والصور المحفوظة محليًا.', 'Manage locally stored stickers and images.'],
  zoom: ['تكبير المستند', 'Document zoom', 'تعديل مستوى التكبير للمستند الحالي.', 'Adjust zoom for the current document.'],
  continuous: ['اتجاه وطريقة تمرير PDF الافتراضيان', 'Default PDF scroll direction and mode', 'تؤثر هذه القيم في المستندات الجديدة؛ يمكن تخصيص كل مستند منفردًا.', 'These defaults apply to new documents; each document can be customized separately.'],
  'scroll-speed': ['سرعة التمرير', 'Scroll speed', 'اختيار بطيء أو عادي أو سريع أو توربو.', 'Choose slow, normal, fast, or turbo.'],
  'pen-presets': ['إعدادات الأقلام المسبقة', 'Pen presets', 'اختيار لون وسماكة ونوع لكل قلم.', 'Choose a color, thickness, and type for each pen.'],
  'tool-defaults': ['إعدادات الأدوات للمستند', 'Document tool settings', 'لون التظليل والممحاة والأشكال للمستند الحالي.', 'Set highlight, eraser, and shape options for this document.'],
  'smart-shape-recognition': ['التعرّف الذكي على الأشكال', 'Smart shape recognition', 'حوّل الخط أو السهم أو الشكل عند ثبات القلم ملامسًا للشاشة.', 'Convert a drawn line, arrow, or shape when the pen pauses while still touching the screen.'],
  'toolbar-layout': ['تخطيط الشريط', 'Toolbar layout', 'Smart Dock أو Huawei MatePad أو دائري مقسّم أو شريط أفقي.', 'Choose Smart Dock, Huawei radial, segmented radial, or horizontal toolbar.'],
  'toolbar-opacity': ['شفافية الشريط وحجمه', 'Toolbar opacity and size', 'ضبط الوضوح والحجم والموضع والقفل.', 'Adjust opacity, size, position, and lock.'],
  'matepad-icon-spacing': ['المسافة بين أيقونات Huawei Radial', 'Huawei radial icon spacing', 'وسّع أو قرّب الألوان ووضع الكتابة/التمرير وأيقونات الأدوات.', 'Adjust spacing between colors, modes, and tool icons.'],
  'matepad-arc-layout': ['ترتيب أقواس Huawei Radial', 'Huawei radial arc layout', 'اختر قوسين متتابعين على الجهة نفسها أو قوسًا على كل جهة.', 'Choose two stacked arcs on one side or one arc on each side.'],
  'matepad-arc-position': ['موضع كل قوس في Huawei Radial', 'Huawei radial arc positions', 'اضبط موضع كل قوس أدوات بشكل مستقل مع بقاء المركز ثابتًا.', 'Set each tool arc position independently while keeping the center fixed.'],
  'matepad-arc-pinning': ['طي أقواس Huawei Radial أو تثبيتها', 'Collapse or pin Huawei radial arcs', 'تلقائي أو تثبيت قوس واحد أو القوسين مع استمرار السحب الداخلي.', 'Automatic, pin one arc, or pin both while keeping internal swiping.'],
  'closed-radial-items': ['اختصارات Huawei Radial عند الحافة', 'Huawei radial edge shortcuts', 'اختر الأيقونات السريعة التي تظهر قرب الحافة ورتّبها.', 'Choose and order the quick icons shown near the screen edge.'],
  'toolbar-order': ['ترتيب أدوات الشريط', 'Toolbar tool order', 'إعادة ترتيب الأدوات وإظهارها في التخطيطات.', 'Reorder tools and choose which layouts show them.'],
  'smart-dock-tools': ['إدارة أدوات Smart Dock', 'Manage Smart Dock tools', 'إضافة الأدوات وإخفاؤها وإعادة ترتيبها مع معاينة مباشرة.', 'Add, hide, and reorder tools with a live preview.'],
  'smart-dock-docking': ['تثبيت الشريط الذكي', 'Dock Smart Dock', 'تثبيت أعلى أو أسفل أو يمين أو يسار مع الوضع المدمج والإخفاء.', 'Dock it to an edge and configure compact or hidden behavior.'],
  'tact-speed': ['سرعة القلم والتنعيم', 'Pen speed and smoothing', 'ضبط السرعة والتنعيم ومثبت الخط.', 'Adjust speed, smoothing, and stroke stabilization.'],
  'tact-input-shortcuts': ['اختصارات إيماءات قلم TACT', 'Pen gesture shortcuts', 'اختياري: ضغط مطوّل أو نقر مزدوج لتبديل الوضع والممحاة والتراجع والآلة الحاسبة.', 'Optional hold or double tap to switch modes, erase, undo, or open the calculator.'],
  'button-reset-mode-button-position': ['موضع زر WRITE / SCROLL العائم', 'Floating WRITE / SCROLL button', 'اسحب الزر إلى أي موضع، واحفظ موقعه محليًا أو أعده إلى موضعه الأول.', 'Move and save the button position, or restore its default.'],
  'tact-pressure': ['ضغط القلم', 'Pen pressure', 'تلقائي أو إيقاف؛ لا يُفترض وجود الضغط دون بيانات.', 'Use reported pressure only; no pressure is assumed.'],
  'pen-test': ['اختبار القلم', 'Pen test', 'خط مستقيم وخط سريع ودائرة وكتابة عربية.', 'Test a straight line, fast line, circle, and handwriting.'],
  'remote-shortcuts': ['اختصارات Air Mouse', 'Air Mouse shortcuts', 'التقاط مفاتيح الريموت والتحذير من التعارض.', 'Capture remote keys and check for conflicts.'],
  laser: ['مؤشر العرض الليزري', 'Presenter pointer', 'شكل المؤشر ولونه وحجمه وإظهاره.', 'Set pointer shape, color, size, and visibility.'],
  'calc-mode': ['درجات أو راديان', 'Degrees or radians', 'تغيير وحدة الدوال المثلثية.', 'Choose the trigonometric angle unit.'],
  'calc-history': ['سجل الآلة الحاسبة', 'Calculator history', 'إظهار السجل والمتابعة من نتيجة سابقة.', 'Show history and continue from a previous result.'],
  'workspace-mode': ['وضع مساحة العمل', 'Workspace mode', 'مستند واحد أو تقسيم أو عائم أو مقارنة.', 'Single document, split, floating, or compare.'],
  'workspace-ratio': ['نسبة تقسيم المستندات', 'Document split ratio', 'تحديد اتجاه التقسيم وحجم كل لوحة.', 'Choose split direction and pane sizes.'],
  'workspace-file-drawer': ['درج الملفات والسحب من الحافة', 'File drawer and edge gestures', 'اختيار المقبض أو الحواف وتحديد وظيفة كل جهة.', 'Choose a handle or edge gesture and assign each side.'],
  'render-quality': ['جودة العرض والذاكرة', 'Rendering quality and memory', 'تقليل كثافة العرض أو استخدام توازن أعلى.', 'Reduce rendering load or choose higher quality.'],
  'pdf-diagnostics': ['قياسات سرعة PDF', 'PDF performance metrics', 'زمن الفتح والصفحة الأولى والتنقل والتبديل، محفوظ محليًا.', 'Local timings for open, first page, navigation, and switching.'],
  'frame-timing': ['قياس معدل الإطارات', 'Frame timing', 'rAF واللمس والقلم وطابور PDF أثناء الحركة؛ تُحفظ القياسات محليًا بلا إحداثيات لمس.', 'rAF, touch, pen, and PDF queue timings; stored locally without touch coordinates.'],
  'pdf-runtime-check': ['تشخيص استيراد PDF', 'PDF import diagnostics', 'اختبار محلي معزول ومعلومات PDF.js وWebView2 دون أسماء ملفات أو إرسال بيانات.', 'Local PDF.js and WebView2 test; no filenames or data are sent.'],
  'backup-export': ['تصدير نسخة محلية', 'Export local backup', 'نسخة JSON تشمل المستندات والملفات الأصلية والإعدادات.', 'Export documents, source files, and settings as JSON.'],
  'backup-import': ['استعادة نسخة محلية', 'Restore local backup', 'استبدال البيانات المحلية بنسخة احتياطية مؤكدة.', 'Restore local data from a selected backup.'],
  'lesson-transfer': ['نقل درس', 'Lesson transfer', 'تصدير درس واحد بكتابه وكتابتك وصفحات السبورة واستيراده دون استبدال المكتبة.', 'Export one lesson with its book, annotations and board pages and import it without replacing the library.'],
  'auto-backup': ['نسخ احتياطي تلقائي', 'Automatic backup', 'نسخة داخلية دورية للتعليقات والسبورات وبيانات الملفات والإعدادات.', 'Periodic internal copy of annotations, boards, document records and settings.'],
  'erase-data': ['حذف بيانات المكتبة', 'Delete library data', 'حذف المستندات والتعليقات المحلية بعد التأكيد.', 'Delete local documents and annotations after confirmation.'],
  'radial-layout-note': ['ملاحظات تخطيط الراديال', 'Radial layout notes', 'التخطيطات المتاحة وإعدادات تخصيص الراديال.', 'Available layouts and radial customization options.'],
  'input-device-profile': ['ملف جهاز الإدخال', 'Input device profile', 'اختر ملف الإدخال المناسب دون افتراض خصائص غير مرصودة.', 'Choose an input profile without assuming unreported capabilities.'],
  'workspace-floating': ['الملفات العائمة', 'Floating documents', 'ضبط حجم النوافذ العائمة وموضعها وسلوكها.', 'Configure floating window size, position, and behavior.'],
  'reset-all': ['إعادة ضبط الإعدادات', 'Reset settings', 'إرجاع إعدادات التطبيق دون حذف الملفات أو التعليقات.', 'Reset app preferences without deleting files or annotations.'],
  'about-app': ['معلومات التطبيق', 'App information', 'الإصدار الحالي وبيئة التشغيل.', 'Current version and runtime environment.'],
  'about-storage': ['التخزين المحلي', 'Local storage', 'حالة التخزين واستخدام المساحة على هذا الجهاز.', 'Storage status and space used on this device.'],
  'translator-site-url': ['رابط موقع الترجمة', 'Translation website URL', 'اختر موقعًا خارجيًا لفتحه عند طلب الترجمة.', 'Choose the external website to open when you request translation.'],
  'arabterm-dictionary': ['قاموس ArabTerm العلمي', 'ArabTerm scientific dictionary', 'تثبيت الفهرس المحلي، تشغيل المصدر أو إيقافه، ومراجعة مصدره وترخيصه.', 'Install the local index, enable or disable the source, and review its source and license.'],
  'ai-assistant-sites': ['اختصارات المساعدين', 'Assistant shortcuts', 'تفعيل ChatGPT وGemini وClaude ومواقعك، واختيار الموقع الأساسي.', 'Enable ChatGPT, Gemini, Claude, and custom sites, then choose the default.'],
  'assistant-site-data': ['جلسات مواقع المساعدين', 'Assistant website sessions', 'الاحتفاظ بتسجيل الدخول محليًا على Android وWindows أو مسح بيانات المواقع.', 'Keep sign-in locally on Android and Windows or clear website data.'],
};

const searchIndex: SettingsSearchResult[] = [
  { id: 'advice-library', categoryId: 'advice', title: 'إدارة النصائح', description: 'إضافة النصائح والصور وتصنيفها وتصديرها.' },
  { id: 'language', categoryId: 'general', title: 'لغة التطبيق', description: 'التبديل بين العربية والإنجليزية لكل الواجهة.' },
  { id: 'english', categoryId: 'general', title: 'تسميات إنجليزية مساعدة / English labels', description: 'إظهار الإنجليزية أسفل النصوص العربية.' },
  { id: 'startup', categoryId: 'general', title: 'استعادة آخر مستند عند بدء التشغيل', description: 'ابدأ من المكتبة أو افتح آخر مستند استُخدم.' },
  { id: 'confirm-delete', categoryId: 'general', title: 'تأكيد قبل الحذف', description: 'إظهار خطوة تأكيد قبل حذف ملف أو مجلد.' },
  { id: 'board-background', categoryId: 'whiteboard', title: 'خلفية السبورة', description: 'اختيار السبورة البيضاء أو السوداء.' },
  { id: 'whiteboard-display-default', categoryId: 'whiteboard', title: 'طريقة عرض السبورة الافتراضية', description: 'ملء الشاشة أو ملاءمة الصفحة أو التمديد.' },
  { id: 'whiteboard-orientation-default', categoryId: 'whiteboard', title: 'اتجاه صفحة السبورة الافتراضي', description: 'حسب الملف أو طولي أو عرضي.' },
  { id: 'whiteboard-axis-default', categoryId: 'whiteboard', title: 'اتجاه تمرير السبورة الافتراضي', description: 'تمرير رأسي أو أفقي.' },
  { id: 'theme', categoryId: 'appearance', title: 'السمة الفاتحة أو الداكنة', description: 'اختيار الفاتح أو الداكن أو حسب إعداد الجهاز.' },
  { id: 'theme-colors', categoryId: 'appearance', title: 'ألوان الثيم', description: 'تخصيص لون الخلفية واللوحات لكل وضع.' },
  { id: 'theme-wallpapers', categoryId: 'appearance', title: 'صورة خلفية لكل سمة', description: 'اختيار صورة محلية للوضع الفاتح أو الداكن خلف المكتبة والإعدادات.' },
  { id: 'startup-branding', categoryId: 'appearance', title: 'محرر شاشة البداية', description: 'تخصيص الخلفية والصورة والنصوص والتخطيطات محليًا.' },
  { id: 'accent', categoryId: 'appearance', title: 'لون الواجهة', description: 'اختيار البترولي أو الأزرق أو الذهبي.' },
  { id: 'density', categoryId: 'appearance', title: 'كثافة الواجهة', description: 'اختيار المسافات المريحة أو المدمجة.' },
  { id: 'font-scale', categoryId: 'appearance', title: 'حجم النص', description: 'تكبير أو تصغير عناصر الواجهة النصية.' },
  { id: 'library-sort', categoryId: 'library', title: 'ترتيب الملفات', description: 'آخر فتح أو تعديل أو إضافة أو الاسم أو الحجم.' },
  { id: 'library-density', categoryId: 'library', title: 'كثافة بطاقات المكتبة', description: 'حجم بطاقات الكتب والمسافات بينها.' },
  { id: 'library-import', categoryId: 'library', title: 'استيراد PDF والمجلدات', description: 'افتح المكتبة لإضافة ملف أو إنشاء مجلد.' },
  { id: 'sticker-library', categoryId: 'library', title: 'مكتبة الملصقات', description: 'إضافة الملصقات وتنظيمها واستيرادها وتصديرها.' },
  { id: 'zoom', categoryId: 'pdf', title: 'تكبير المستند', description: 'تعديل مستوى التكبير للمستند الحالي.' },
  { id: 'continuous', categoryId: 'pdf', title: 'اتجاه وطريقة تمرير PDF الافتراضيان', description: 'تؤثر هذه القيم في المستندات الجديدة؛ يمكن تخصيص كل مستند منفردًا.' },
  { id: 'scroll-speed', categoryId: 'pdf', title: 'سرعة التمرير', description: 'اختيار بطيء أو عادي أو سريع أو توربو.' },
  { id: 'translator-site-url', categoryId: 'ocr-translation', title: 'رابط موقع الترجمة', description: 'احفظ رابطًا آمنًا أو استعد Google Translate.' },
  { id: 'arabterm-dictionary', categoryId: 'ocr-translation', title: 'قاموس ArabTerm العلمي', description: 'تثبيت البيانات العلمية محليًا وتفعيلها أو إيقافها مع مراجعة CC BY 4.0.' },
  { id: 'ai-assistant-sites', categoryId: 'ai-assistants', title: 'اختصارات المساعدين', description: 'تفعيل المواقع واختيار المساعد الأساسي.' },
  { id: 'assistant-site-data', categoryId: 'ai-assistants', title: 'جلسات مواقع المساعدين', description: 'الاحتفاظ بتسجيل الدخول أو مسح بيانات المواقع.' },
  { id: 'pen-presets', categoryId: 'annotation', title: 'إعدادات الأقلام المسبقة', description: 'اختيار لون وسماكة ونوع لكل قلم.' },
  { id: 'tool-defaults', categoryId: 'annotation', title: 'إعدادات الأدوات للمستند', description: 'لون التظليل والممحاة والأشكال للمستند الحالي.' },
  { id: 'smart-shape-recognition', categoryId: 'annotation', title: 'التعرّف الذكي على الأشكال', description: 'حوّل الرسم عندما يتوقف القلم مع بقائه ملامسًا للشاشة.' },
  { id: 'toolbar-layout', categoryId: 'radial', title: 'تخطيط الشريط', description: 'Smart Dock أو Huawei MatePad أو دائري مقسّم أو شريط أفقي.' },
  { id: 'system-control-bar-settings', categoryId: 'system-control-bar', title: 'إعدادات System Control Bar', description: 'إظهار أو إخفاء أزرار النظام، وموضع الشريط العائم واتجاهه وحجمه.' },
  { id: 'toolbar-opacity', categoryId: 'radial', title: 'شفافية الشريط وحجمه', description: 'ضبط الوضوح والحجم والموضع والقفل.' },
  { id: 'matepad-icon-spacing', categoryId: 'radial', title: 'المسافة بين أيقونات Huawei Radial', description: 'وسّع أو قرّب الألوان ووضع الكتابة/التمرير وأيقونات الأدوات.' },
  { id: 'matepad-arc-layout', categoryId: 'radial', title: 'ترتيب أقواس Huawei Radial', description: 'قوسان متتابعان أو قوس على كل جهة.' },
  { id: 'matepad-arc-position', categoryId: 'radial', title: 'موضع كل قوس في Huawei Radial', description: 'غيّر موضع قوس الأدوات الأول والثاني كلًّا على حدة.' },
  { id: 'matepad-arc-pinning', categoryId: 'radial', title: 'طي أقواس Huawei Radial أو تثبيتها', description: 'اختر التبديل التلقائي أو تثبيت قوس أو قوسين.' },
  { id: 'closed-radial-items', categoryId: 'radial', title: 'اختصارات Huawei Radial عند الحافة', description: 'اختر الاختصارات السريعة التي تظهر قرب الحافة ورتّبها.' },
  { id: 'toolbar-order', categoryId: 'radial', title: 'ترتيب أدوات الشريط', description: 'إعادة ترتيب الأدوات وإظهارها في التخطيطات.' },
  { id: 'smart-dock-tools', categoryId: 'radial', title: 'إدارة أدوات Smart Dock', description: 'إضافة الأدوات وإخفاؤها وإعادة ترتيبها مع معاينة مباشرة.' },
  { id: 'smart-dock-docking', categoryId: 'radial', title: 'تثبيت الشريط الذكي', description: 'تثبيت أعلى أو أسفل أو يمين أو يسار مع الوضع المدمج والإخفاء.' },
  { id: 'stealth-clock', categoryId: 'clock', title: 'الساعة الهادئة', description: 'ساعة شفافة تظهر عند المرور على ركن الشاشة في وضع ملء الشاشة وتختفي تلقائيًا.' },
  { id: 'exam-clock', categoryId: 'clock', title: 'ساعة الامتحان', description: 'عدّاد تنازلي كبير في منتصف الشاشة يستمر حتى عند إخفائه.' },
  { id: 'tact-speed', categoryId: 'tact', title: 'سرعة القلم والتنعيم', description: 'ضبط السرعة والتنعيم ومثبت الخط.' },
  { id: 'tact-input-shortcuts', categoryId: 'tact', title: 'اختصارات إيماءات قلم TACT', description: 'اختياري: ضغط مطوّل أو نقر مزدوج لتبديل الوضع والممحاة والتراجع والآلة الحاسبة.' },
  { id: 'button-reset-mode-button-position', categoryId: 'tact', title: 'موضع زر WRITE / SCROLL العائم', description: 'اسحب الزر إلى أي موضع، واحفظ موقعه محليًا أو أعده إلى موضعه الأول.' },
  { id: 'tact-pressure', categoryId: 'tact', title: 'ضغط القلم', description: 'تلقائي أو إيقاف؛ لا يُفترض وجود الضغط دون بيانات.' },
  { id: 'pen-test', categoryId: 'tact', title: 'اختبار القلم', description: 'خط مستقيم وخط سريع ودائرة وكتابة عربية.' },
  { id: 'remote-shortcuts', categoryId: 'shortcuts', title: 'اختصارات Air Mouse', description: 'التقاط مفاتيح الريموت والتحذير من التعارض.' },
  { id: 'laser', categoryId: 'shortcuts', title: 'مؤشر العرض الليزري', description: 'شكل المؤشر ولونه وحجمه وإظهاره.' },
  { id: 'calc-mode', categoryId: 'calculator', title: 'درجات أو راديان', description: 'تغيير وحدة الدوال المثلثية.' },
  { id: 'calc-history', categoryId: 'calculator', title: 'سجل الآلة الحاسبة', description: 'إظهار السجل والمتابعة من نتيجة سابقة.' },
  { id: 'workspace-mode', categoryId: 'workspace', title: 'وضع مساحة العمل', description: 'مستند واحد أو تقسيم أو عائم أو مقارنة.' },
  { id: 'workspace-ratio', categoryId: 'workspace', title: 'نسبة تقسيم المستندات', description: 'تحديد اتجاه التقسيم وحجم كل لوحة.' },
  { id: 'workspace-file-drawer', categoryId: 'workspace', title: 'درج الملفات والسحب من الحافة', description: 'اختيار المقبض أو الحواف وتحديد وظيفة كل جهة.' },
  { id: 'render-quality', categoryId: 'performance', title: 'جودة العرض والذاكرة', description: 'تقليل كثافة العرض أو استخدام توازن أعلى.' },
  { id: 'pdf-diagnostics', categoryId: 'performance', title: 'قياسات سرعة PDF', description: 'زمن الفتح والصفحة الأولى والتنقل والتبديل، محفوظ محليًا.' },
  { id: 'frame-timing', categoryId: 'performance', title: 'قياس معدل الإطارات', description: 'rAF واللمس والقلم وطابور PDF أثناء الحركة؛ تُحفظ القياسات محليًا بلا إحداثيات لمس.' },
  { id: 'pdf-runtime-check', categoryId: 'performance', title: 'تشخيص استيراد PDF', description: 'اختبار محلي معزول ومعلومات PDF.js وWebView2 دون أسماء ملفات أو إرسال بيانات.' },
  { id: 'backup-export', categoryId: 'data', title: 'تصدير نسخة محلية', description: 'نسخة JSON تشمل المستندات والملفات الأصلية والإعدادات.' },
  { id: 'backup-import', categoryId: 'data', title: 'استعادة نسخة محلية', description: 'استبدال البيانات المحلية بنسخة احتياطية مؤكدة.' },
  { id: 'lesson-transfer', categoryId: 'data', title: 'نقل درس', description: 'تصدير درس واحد بكتابه وكتابتك وصفحات السبورة واستيراده على جهاز آخر دون استبدال المكتبة.' },
  { id: 'auto-backup', categoryId: 'data', title: 'نسخ احتياطي تلقائي', description: 'نسخة داخلية دورية للتعليقات والسبورات وبيانات الملفات والإعدادات.' },
  { id: 'erase-data', categoryId: 'data', title: 'حذف بيانات المكتبة', description: 'حذف المستندات والتعليقات المحلية بعد التأكيد.' },
];

function normalizeText(value: string) {
  return value.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
}

const AUDIT_EVENT_LABELS: Record<AuditEventType, string> = {
  'backup.export': 'تصدير نسخة احتياطية',
  'backup.export.encrypted': 'تصدير نسخة مشفرة',
  'backup.import': 'استعادة نسخة احتياطية',
  'backup.import.failed': 'فشل استعادة نسخة',
  'library.erase': 'مسح المكتبة المحلية',
  'document.delete': 'حذف مستند',
  'document.restore': 'استعادة مستند من سلة المحذوفات',
  'trash.purge': 'حذف نهائي من سلة المحذوفات',
  'trash.empty': 'تفريغ سلة المحذوفات',
  'sync.pairing.approved': 'قبول ربط جهاز',
  'sync.peer.removed': 'إزالة جهاز مربوط',
};

type ToolbarTab = 'layout' | 'radial' | 'dock';
function TabOnly({ tab, current, children }: { tab: ToolbarTab; current: ToolbarTab; children: ReactNode }) {
  return tab === current ? <>{children}</> : null;
}

function autoBackupStatusText(settings: AutoBackupSettings): string {
  const when = settings.lastRunAt
    ? new Date(settings.lastRunAt).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' })
    : null;
  if (settings.lastStatus === 'saved' && when) return `آخر نسخة تلقائية: ${when} · ${formatBytes(settings.lastBytes)}`;
  if (settings.lastStatus === 'skipped' && when) return `لا تغييرات جديدة منذ ${when}`;
  if (settings.lastStatus === 'failed') return `فشلت آخر محاولة${settings.lastError ? `: ${settings.lastError}` : ''}`;
  return 'لم تُنشأ نسخة تلقائية بعد.';
}

const AUTO_BACKUP_INTERVAL_LABELS: Record<number, string> = {
  6: 'كل 6 ساعات',
  12: 'كل 12 ساعة',
  24: 'كل يوم',
  72: 'كل 3 أيام',
  168: 'كل أسبوع',
};

function SettingCard({
  id, title, description, children, collapsible = false, defaultExpanded = false,
  persistExpanded = false, collapsedSummary,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  persistExpanded?: boolean;
  collapsedSummary?: ReactNode;
}) {
  const { t } = useSettings();
  const expandedStorageKey = `aew:settings-card-expanded:${id}`;
  const [expanded, setExpanded] = useState(() => {
    if (!persistExpanded) return defaultExpanded;
    const saved = readJSON<boolean | null>(expandedStorageKey, null);
    return typeof saved === 'boolean' ? saved : defaultExpanded;
  });
  const translation = searchEnglish[id];
  const contentId = `setting-card-content-${id}`;
  const heading = translation ? t(translation[0], translation[1]) : title;
  const detail = translation ? t(translation[2], translation[3]) : description;
  const toggleExpanded = () => {
    const next = !expanded;
    setExpanded(next);
    if (persistExpanded) writeJSON(expandedStorageKey, next);
  };
  return (
    <section data-setting-id={id} className="scroll-mt-8 rounded-xl border border-border bg-card/70 p-4 text-card-foreground sm:p-5">
      {collapsible ? (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={toggleExpanded}
          className="mb-3 flex min-h-10 w-full items-center justify-between gap-3 rounded-md text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0">
            <span className="block font-semibold">{heading}</span>
            {detail && (!collapsedSummary || expanded) && (
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {detail}
              </span>
            )}
            {!expanded && collapsedSummary && (
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {collapsedSummary}
              </span>
            )}
          </span>
          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      ) : (
        <div className="mb-3">
          <h3 className="font-semibold">{heading}</h3>
          {detail && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {detail}
            </p>
          )}
        </div>
      )}
      <div id={contentId} hidden={collapsible && !expanded}>
        {children}
      </div>
    </section>
  );
}

function SelectField({ label, value, onChange, options, testId }: {
  label: string; value: string; onChange: (value: string) => void;
  options: Array<{ value: string; label: string; disabled?: boolean }>; testId: string;
}) {
  return (
    <label className="flex min-h-10 items-center justify-between gap-4 text-sm">
      <span>{label}</span>
      <select data-testid={testId} value={value} onChange={(event) => onChange(event.target.value)}
        className="min-h-9 min-w-36 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-ring">
        {options.map((option) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
      </select>
    </label>
  );
}

function MiniPage({ x, y, width, height, active = false }: {
  x: number; y: number; width: number; height: number; active?: boolean;
}) {
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx="3"
        fill={active ? 'hsl(var(--primary) / 0.14)' : 'hsl(var(--background))'}
        stroke={active ? 'hsl(var(--primary))' : 'hsl(var(--border))'} strokeWidth={active ? 2 : 1.5} />
      <path d={`M${x + width * 0.2} ${y + height * 0.32}h${width * 0.6}M${x + width * 0.2} ${y + height * 0.48}h${width * 0.48}M${x + width * 0.2} ${y + height * 0.64}h${width * 0.58}`}
        fill="none" stroke="hsl(var(--muted-foreground) / 0.62)" strokeLinecap="round" strokeWidth="1.4" />
    </g>
  );
}

function PageFlowPreview({ variant, title, description, testId }: {
  variant: 'vertical' | 'horizontal' | 'auto' | 'single' | 'page' | 'spread' | 'book';
  title: string;
  description: string;
  testId: string;
}) {
  return (
    <div data-testid={testId} className="flex min-h-[64px] items-center gap-3 rounded-lg border border-border/80 bg-background/45 px-3 py-2">
      <svg aria-hidden="true" viewBox="0 0 100 56" className="h-12 w-[86px] shrink-0">
        {variant === 'vertical' && <>
          <MiniPage x={28} y={-22} width={44} height={34} />
          <MiniPage x={28} y={12} width={44} height={34} active />
          <MiniPage x={28} y={46} width={44} height={34} />
        </>}
        {variant === 'horizontal' && <>
          <MiniPage x={-38} y={9} width={54} height={38} />
          <MiniPage x={16} y={9} width={54} height={38} active />
          <MiniPage x={70} y={9} width={54} height={38} />
        </>}
        {variant === 'auto' && <>
          <MiniPage x={11} y={10} width={27} height={38} active />
          <path d="M42 28h15m-5-5 5 5-5 5" fill="none" stroke="hsl(var(--primary))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <MiniPage x={62} y={15} width={31} height={26} active />
        </>}
        {variant === 'single' && <MiniPage x={31} y={4} width={38} height={48} active />}
        {variant === 'page' && <>
          <MiniPage x={31} y={4} width={38} height={48} active />
          <path d="M23 28h-9m0 0 4-4m-4 4 4 4m62-4h9m0 0-4-4m4 4-4 4"
            fill="none" stroke="hsl(var(--primary))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>}
        {variant === 'spread' && <>
          <MiniPage x={13} y={9} width={36} height={39} active />
          <MiniPage x={51} y={9} width={36} height={39} active />
        </>}
        {variant === 'book' && <>
          <MiniPage x={31} y={4} width={38} height={48} active />
          <path d="M56 4h13v14c-6-2-10-7-13-14Z" fill="hsl(var(--gold) / 0.28)" stroke="hsl(var(--gold))" strokeWidth="1.5" />
          <path d="M57 5c4 6 8 10 12 12" fill="none" stroke="hsl(var(--petrol))" strokeWidth="1.4" />
        </>}
      </svg>
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-foreground">{title}</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">{description}</span>
      </span>
    </div>
  );
}

function ToggleField({ label, description, checked, onChange, testId, disabled }: {
  label: string; description?: string; checked: boolean; onChange: (value: boolean) => void; testId: string; disabled?: boolean;
}) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 rounded-lg border border-border/80 bg-background/40 p-3', disabled && 'cursor-not-allowed opacity-50')}>
      <input data-testid={testId} type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-[hsl(var(--petrol))]" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{description}</span>}
      </span>
    </label>
  );
}

function RangeField({ label, value, min, max, step = 1, onChange, testId, suffix = '%' }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void; testId: string; suffix?: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={testId} className="text-sm">{label}</label>
        <output dir={suffix.includes('ms') ? 'ltr' : undefined} htmlFor={testId} className="font-mono-num text-xs text-[hsl(var(--gold))]">{value}{suffix}</output>
      </div>
      <input id={testId} data-testid={testId} aria-label={label} type="range" min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(Number(event.target.value))} className="w-full accent-[hsl(var(--petrol))]" />
      <div dir="ltr" className="flex justify-between text-[10px] text-muted-foreground"><span>{min}{suffix}</span><span>{max}{suffix}</span></div>
    </div>
  );
}

function ChoiceButtons<T extends string>({ value, options, onChange, testPrefix }: {
  value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void; testPrefix: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group">
      {options.map((option) => (
        <button type="button" key={option.value} data-testid={`${testPrefix}-${option.value}`} aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn('min-h-9 rounded-lg border px-3 text-sm transition-colors', value === option.value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.10)] text-foreground' : 'border-border text-muted-foreground hover:bg-secondary')}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ThemeColorField({ label, value, testId, onChange }: {
  label: string;
  value: string;
  testId: string;
  onChange(value: string): void;
}) {
  const safeColor = normalizeHexColor(value, '#000000');
  const foreground = readableForeground(safeColor);
  return (
    <label className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-border bg-background/70 px-3 py-2 text-sm">
      <span className="min-w-0">{label}</span>
      <span className="flex shrink-0 items-center gap-2">
        <span className="font-mono-num text-[11px] text-muted-foreground">{safeColor.toUpperCase()}</span>
        <input data-testid={testId} aria-label={label} type="color" value={safeColor}
          onChange={(event) => onChange(event.currentTarget.value)}
          className="size-9 cursor-pointer rounded-md border border-border bg-background p-1" />
        <span aria-hidden="true" className="grid size-6 place-items-center rounded-full border border-border text-[10px] font-semibold"
          style={{ backgroundColor: safeColor, color: foreground }}>Aa</span>
      </span>
    </label>
  );
}

export default function SettingsCenterPage() {
  const desktopRuntime = isTauri();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const settingsApi = useSettings();
  const { t, setValue, ...settings } = settingsApi;
  const workspaceDrawerActions = [
    { value: 'library', label: t('ملفات المكتبة', 'Library files') },
    { value: 'open-documents', label: t('الملفات المفتوحة', 'Open documents') },
    ...WORKSPACE_EDGE_SHORTCUT_ACTIONS.map((action) => ({ value: action.id, label: t(action.ar, action.en) })),
    { value: 'none', label: t('بدون إجراء', 'Do nothing') },
  ];
  const remote = useRemote();
  const [tactInputShortcutSettings, setTactInputShortcutSettings, resetTactInputShortcuts] = useTactInputShortcutSettings();
  const calc = useCalculator();
  const [scrollSettings, setScrollSettings] = useScrollSettings();
  const [whiteboardScrollSettings, setWhiteboardScrollSettings] = useWhiteboardScrollSettings();
  const [defaultPageSettings, setDefaultPageSettings] = useState<PageSettings>(() => readDefaultPageSettings());
  const [adviceSettings, setAdviceSettings] = useState<AdviceDisplaySettings>(() => readAdviceDisplaySettings());
  const updateAdviceSettings = (patch: Partial<AdviceDisplaySettings>) => {
    setAdviceSettings((current) => saveAdviceDisplaySettings({ ...current, ...patch }));
  };
  const updateDefaultPageSettings = (patch: Partial<PageSettings>) => {
    const requested = { ...defaultPageSettings, ...patch };
    const next = normalizePageSettings(requested);
    setDefaultPageSettings(next);
    saveDefaultPageSettings(next);
    if (requested.turnMode === 'spread' && requested.scrollDirection === 'horizontal') {
      toast({
        title: t('تم ضبط اتجاه التمرير', 'Scroll direction adjusted'),
        description: t('وضع الصفحتين يستخدم صفوفًا رأسية؛ لذلك تم اختيار التمرير الرأسي.', 'Two-page spread uses vertical rows, so vertical scrolling was selected.'),
      });
    }
  };
  const params = new URLSearchParams(window.location.search);
  const initialSection = params.get('section') ?? 'general';
  const docId = params.get('doc');
  const requestedReturn = params.get('from') ?? '/';
  const returnTo = requestedReturn.startsWith('/') && !requestedReturn.startsWith('/settings') ? requestedReturn : '/';
  const detectedInputRuntime = useMemo(
    () => detectRuntimeInputEnvironment(undefined, isTauri()),
    [],
  );
  const isAndroidTauri = detectedInputRuntime.platform === 'android' && detectedInputRuntime.runtime === 'tauri';
  const isWindowsTauri = detectedInputRuntime.platform === 'windows' && detectedInputRuntime.runtime === 'tauri';
  const settingsPlatformKind = settingsPlatform(detectedInputRuntime);
  const platformNavGroups = useMemo(() => {
    // One visibility table decides which sections exist on this platform.
    const visible = navGroups
      .map((group) => ({ ...group, items: group.items.filter((item) => settingsSectionVisible(item.id, settingsPlatformKind)) }))
      .filter((group) => group.items.length > 0);
    if (settingsPlatformKind !== 'android') return visible;
    const penTitle = settingsPenSectionTitle(settingsPlatformKind);
    return visible.map((group) => group.id === 'reading'
      ? {
        ...group,
        items: group.items.map((item) => item.id === 'tact'
          ? { ...item, label: penTitle.ar, description: 'استجابة القلم واللمس وبيانات الضغط الفعلية' }
          : item),
      }
      : group);
  }, [settingsPlatformKind]);
  const localizedNavGroups = useMemo(() => {
    const penTitle = settingsPenSectionTitle(settingsPlatformKind);
    return platformNavGroups.map((group) => ({
      ...group,
      title: navEnglish[group.id] ? t(...navEnglish[group.id]) : group.title,
      items: group.items.map((item) => ({
        ...item,
        // The translation table would otherwise rename the pen page back to TACT.
        label: item.id === 'tact' && settingsPlatformKind === 'android'
          ? t(penTitle.ar, penTitle.en)
          : navEnglish[item.id] ? t(...navEnglish[item.id]) : item.label,
        description: item.id === 'tact' && settingsPlatformKind === 'android'
          ? t('استجابة القلم واللمس وبيانات الضغط الفعلية', 'Pen and touch response with the pressure values the device actually reports')
          : navDescriptionEnglish[item.id] ? t(...navDescriptionEnglish[item.id]) : item.description,
      })),
    }));
  }, [platformNavGroups, settingsPlatformKind, t]);
  const platformSearchIndex = useMemo(() => {
    const visibleItems = searchIndex.filter((item) => settingsSectionVisible(item.categoryId, settingsPlatformKind)
      && !(settingsPlatformKind === 'android' && item.id === 'tact-input-shortcuts'));
    return visibleItems.map((item) => {
      if (isAndroidTauri && item.id === 'tact-speed') {
        return { ...item, title: t('سرعة القلم والتنعيم', 'Android pen speed and smoothing'), description: t('ضبط استجابة قلم Android وتنعيم المسار.', 'Adjust Android pen response and stroke smoothing.') };
      }
      if (isAndroidTauri && item.id === 'tact-pressure') {
        return { ...item, title: t('ضغط القلم', 'Pen pressure'), description: t('استخدام بيانات الضغط الفعلية التي يرسلها القلم فقط.', 'Use only pressure values actually reported by the pen.') };
      }
      const translation = searchEnglish[item.id];
      return translation
        ? { ...item, title: t(translation[0], translation[1]), description: t(translation[2], translation[3]) }
        : item;
    });
  }, [settingsPlatformKind, t]);
  const validSections = useMemo(
    () => new Set(localizedNavGroups.flatMap((group) => group.items.map((item) => item.id)).filter((id) => id !== 'scientific-library')),
    [localizedNavGroups],
  );
  const [activeSection, setActiveSection] = useState(validSections.has(initialSection) ? initialSection : initialSection === 'toolbar-customize' ? 'radial' : 'general');
  const [dragSmartIndex, setDragSmartIndex] = useState<number | null>(null);
  const [toolbarTab, setToolbarTab] = useState<ToolbarTab | null>(null);
  useEffect(() => { setToolbarTab(null); }, [activeSection]);
  const [smartPointerDrag, setSmartPointerDrag] = useState(false);
  const smartPointerDragRef = useRef<{ index: number; pointerId: number } | null>(null);
  const [query, setQuery] = useState('');
  const [focusTarget, setFocusTarget] = useState<string | null>(() => params.get('focus'));
  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget === 'smart-dock-docking' || focusTarget === 'smart-dock-tools') setToolbarTab('dock');
    else if (focusTarget === 'floating-bar-settings' || focusTarget === 'closed-radial-items' || focusTarget === 'toolbar-order') setToolbarTab('radial');
    else if (focusTarget === 'toolbar-layout' || focusTarget === 'toolbar-opacity' || focusTarget === 'toolbar-icon-style') setToolbarTab('layout');
  }, [focusTarget, activeSection]);
  const [saveAt, setSaveAt] = useState<number | null>(null);
  const [translationSiteUrl, setTranslationSiteUrl] = useState(() => {
    const saved = readJSON<unknown>(TRANSLATION_SITE_URL_KEY, DEFAULT_TRANSLATION_SITE_URL);
    return typeof saved === 'string' ? saved : DEFAULT_TRANSLATION_SITE_URL;
  });
  const [translationSiteUrlError, setTranslationSiteUrlError] = useState<TranslationSiteUrlError | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [stickerLibraryOpen, setStickerLibraryOpen] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<File | null>(null);
  const [storage, setStorage] = useState<Awaited<ReturnType<typeof storageEstimate>>>(null);
  const [storageBusy, setStorageBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupEncrypt, setBackupEncrypt] = useState(false);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [backupPassphraseConfirm, setBackupPassphraseConfirm] = useState('');
  const [pendingBackupEncrypted, setPendingBackupEncrypted] = useState(false);
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [autoBackupSettings, setAutoBackupSettings] = useState<AutoBackupSettings>(() => loadAutoBackupSettings());
  const [autoBackupList, setAutoBackupList] = useState<AutoBackupMeta[]>([]);
  const [autoBackupBusy, setAutoBackupBusy] = useState(false);
  const [confirmAutoRestore, setConfirmAutoRestore] = useState<string | null>(null);
  const [lessonChoices, setLessonChoices] = useState<DocMeta[]>([]);
  const [lessonDocId, setLessonDocId] = useState('');
  const [lessonBusy, setLessonBusy] = useState(false);
  const [lessonEncrypt, setLessonEncrypt] = useState(false);
  const [lessonPassphrase, setLessonPassphrase] = useState('');
  const [lessonImportFile, setLessonImportFile] = useState<File | null>(null);
  const [lessonImportEncrypted, setLessonImportEncrypted] = useState(false);
  const [lessonImportPassphrase, setLessonImportPassphrase] = useState('');
  const [lessonImportMode, setLessonImportMode] = useState<LessonImportMode>('copy');
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditRefresh, setAuditRefresh] = useState(0);
  const [trashEntries, setTrashEntries] = useState<TrashEntry[]>([]);
  const [auditChain, setAuditChain] = useState<AuditChainResult | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  useEffect(() => {
    if (activeSection !== 'data') return;
    let alive = true;
    listAuditEvents(20)
      .then((events) => { if (alive) setAuditEvents(events); })
      .catch(() => { if (alive) setAuditEvents([]); });
    listTrashEntries()
      .then((entries) => { if (alive) setTrashEntries(entries); })
      .catch(() => { if (alive) setTrashEntries([]); });
    verifyAuditChain()
      .then((result) => { if (alive) setAuditChain(result); })
      .catch(() => { if (alive) setAuditChain(null); });
    listLessonChoices()
      .then((docs) => { if (alive) { setLessonChoices(docs); setLessonDocId((current) => current || docs[0]?.id || ''); } })
      .catch(() => { if (alive) setLessonChoices([]); });
    listAutoBackupMetas()
      .then((metas) => { if (alive) setAutoBackupList(metas); })
      .catch(() => { if (alive) setAutoBackupList([]); });
    return () => { alive = false; };
  }, [activeSection, auditRefresh]);
  const [wallpaperSaving, setWallpaperSaving] = useState<AppTheme | null>(null);
  const [startupSplashSaving, setStartupSplashSaving] = useState(false);
  const [pendingStartupBackground, setPendingStartupBackground] = useState<File | null>(null);
  const [pendingStartupPortrait, setPendingStartupPortrait] = useState<File | null>(null);
  const [startupBackgroundPreviewUrl, setStartupBackgroundPreviewUrl] = useState<string | null>(null);
  const [startupPortraitPreviewUrl, setStartupPortraitPreviewUrl] = useState<string | null>(null);
  const [startupBackgroundCleared, setStartupBackgroundCleared] = useState(false);
  const [startupPortraitCleared, setStartupPortraitCleared] = useState(false);

  const [penSettings, setPenSettings] = useState<PenSettings>(() => normalizePenSettings(readJSON(PEN_SETTINGS_KEY, DEFAULT_PEN_SETTINGS)));
  const [pressureCapability, setPressureCapability] = useState<PressureCapability>(() => {
    const value = readJSON<PressureCapability>('aew:pen-capability', 'undetected');
    return value === 'available' || value === 'unavailable' ? value : 'undetected';
  });
  const [pressureInputReports, setPressureInputReports] = useState(() =>
    normalizePressureInputReports(readJSON(PEN_PRESSURE_REPORTS_KEY, {})));
  const [devicePressureInputReports, setDevicePressureInputReports] = useState(() =>
    normalizeDevicePressureInputReports(
      readJSON(PEN_DEVICE_PRESSURE_REPORTS_KEY, {}),
      readJSON(PEN_PRESSURE_REPORTS_KEY, {}),
    ));
  const [inputDeviceProfile, setInputDeviceProfile] = useState<InputDeviceProfile>(() =>
    normalizeInputDeviceProfile(readJSON(INPUT_DEVICE_PROFILE_KEY, 'auto')));
  const [androidInputPreferences, setAndroidInputPreferences] = useState(() =>
    readAndroidInputPreferences(typeof window === 'undefined' ? null : window.localStorage));
  const [windowsTouchGestures, setWindowsTouchGestures] = useState<ScreenTouchGestureSettings>(() =>
    readWindowsScreenTouchGestures(typeof window === 'undefined' ? null : window.localStorage));
  const screenTouchGestureSettings = isWindowsTauri
    ? windowsTouchGestures
    : androidInputPreferences.multiTouchGestures;
  const availableInputProfiles = inputDeviceProfilesForRuntime(detectedInputRuntime);
  const effectiveInputDeviceProfile = availableInputProfiles.some((profile) => profile.value === inputDeviceProfile)
    ? inputDeviceProfile
    : 'auto';
  const reportPressureInput = (report: PressureInputReport) => {
    setPressureInputReports((current) => mergePressureInputReport(current, report));
    setDevicePressureInputReports((current) => mergeDevicePressureInputReport(current, effectiveInputDeviceProfile, report));
    if (report.pointerType === 'pen' && report.samples > 0) {
      setPressureCapability(report.status === 'variable' ? 'available' : 'undetected');
    }
  };
  const [toolbar, setToolbar] = useState<ToolbarState>(() => ({ ...DEFAULT_TOOLBAR, ...readJSON<Partial<ToolbarState>>(TOOLBAR_KEY, {}) }));
  const [toolbarPresentation, setToolbarPresentation] = useState<ToolbarPresentation>(() =>
    normalizeToolbarPresentation(readJSON<Partial<ToolbarPresentation>>(TOOLBAR_PRESENTATION_KEY, DEFAULT_TOOLBAR_PRESENTATION)));
  const [smartDock, setSmartDock] = useState<SmartDockConfig>(() =>
    normalizeSmartDock(readJSON<Partial<SmartDockConfig>>(SMART_DOCK_KEY, DEFAULT_SMART_DOCK)));
  const [penPresets, setPenPresets] = useState<PenPreset[]>(() => {
    const stored = readJSON<unknown>(PEN_PRESETS_KEY, []);
    if (!Array.isArray(stored) || !stored.length) return DEFAULT_PRESETS;
    return DEFAULT_PRESETS.map((fallback, index) => {
      const candidate = stored[index] && typeof stored[index] === 'object' ? stored[index] as Partial<PenPreset> : {};
      const brush = BRUSHES.includes(candidate.brush as Brush) ? candidate.brush! : fallback.brush;
      const level = Number.isInteger(candidate.level) && candidate.level! >= 0 && candidate.level! <= 3 ? candidate.level! : fallback.level;
      return {
        brush,
        color: normalizeStoredColor(candidate.color, fallback.color),
        level,
        width: typeof candidate.width === 'number' && Number.isFinite(candidate.width)
          ? Math.max(0.3, Math.min(48, candidate.width))
          : BRUSH_WIDTHS[brush][level],
      };
    });
  });
  const [activePenPreset, setActivePenPreset] = useState(() => Math.max(0, Math.min(2, readJSON<number>(ACTIVE_PEN_PRESET_KEY, 0) | 0)));
  const [librarySort, setLibrarySort] = useState(() => readJSON<{ sort?: string }>(LIBRARY_KEY, { sort: 'opened' }).sort ?? 'opened');
  const [libraryDensity, setLibraryDensity] = useState<LibraryDensity>(() =>
    normalizeLibraryDensity(readJSON<{ density?: unknown }>(LIBRARY_KEY, {}).density));
  const [performance, setPerformance] = useState<PerformanceSettings>(readPerformanceSettings);
  const [keepScreenOn, setKeepScreenOn] = useState(readAndroidKeepScreenOnPreference);
  const [frameTimingQuality, setFrameTimingQuality] = useState<RenderQuality>(() => readPerformanceSettings().renderQuality);
  const [frameTimingSelection, setFrameTimingSelection] = useState(() => readFrameTimingForQuality(frameTimingQuality));
  const [canvasBoundsCaptureEnabled, setCanvasBoundsCaptureEnabled] = useState(isPdfCanvasBoundsCaptureEnabled);
  const [androidMotionTraceArmed, setAndroidMotionTraceArmed] = useState(isAndroidPdfMotionFrameTraceCaptureArmed);
  const [androidMotionFrameTraces, setAndroidMotionFrameTraces] = useState(readAndroidPdfMotionFrameTraces);
  const [previewOnlyExperimentEnabled, setPreviewOnlyExperimentEnabled] = useState(readAndroidFastScrollPreviewOnlyExperiment);
  const frameTimingSummary = frameTimingSelection.summary;
  const frameTimingSourceLabel = frameTimingSummary
    ? [
      frameTimingSummary.appRuntime === 'tauri-android' ? 'تطبيق Android'
        : frameTimingSummary.appRuntime === 'tauri-desktop' ? 'تطبيق Windows'
          : frameTimingSummary.appRuntime === 'web-preview' ? 'المتصفح'
            : frameTimingSummary.appRuntime,
      frameTimingSummary.os,
      [frameTimingSummary.engine, frameTimingSummary.engineVersion].filter(Boolean).join(' '),
    ].filter(Boolean).join(' · ')
    : '';
  const [pdfDiagnostics, setPdfDiagnostics] = useState(() => readPdfDiagnostics());
  const [runtimeDiagnostics, setRuntimeDiagnostics] = useState<PdfRuntimeEvent[]>(() => readPdfRuntimeEvents());
  const pdfPageRenderEvents = readAndroidPdfPageRenderEvents();
  const androidCanvasBoundsSamples = isAndroidTauri ? readAndroidPdfCanvasBoundsSamples() : [];
  const [isolatedPdfTest, setIsolatedPdfTest] = useState<IsolatedPdfTest | null>(null);
  const [pdfRuntimeReportText, setPdfRuntimeReportText] = useState<string | null>(null);
  const [inputMode, setInputMode] = useState<InputMode>(() => {
    const saved = readJSON<InputMode | { mode?: InputMode }>(INPUT_MODE_KEY, 'scroll');
    return (typeof saved === 'string' ? saved : saved.mode) === 'write' ? 'write' : 'scroll';
  });
  const [viewState, setViewState] = useState<ViewState | null>(() => {
    if (!docId) return null;
    const saved = readJSON<ViewState>(`aew:view:${docId}`, {
      page: 1, zoom: 1, fit: 'width', layer: 'page', overlay: false, scrollTop: 0, prefs: DEFAULT_TOOL_PREFS,
    });
    return { ...saved, prefs: normalizeToolPreferences(saved.prefs, DEFAULT_TOOL_PREFS) };
  });
  const [toolPrefs, setToolPrefs] = useState<ToolPrefs | null>(() => docId
    ? normalizeToolPreferences(readJSON<Partial<ToolPrefs>>(`aew:tools:${docId}`, {}), DEFAULT_TOOL_PREFS)
    : null);
  const [smartShapeSettings, setSmartShapeSettings] = useState<SmartShapeSettings>(() =>
    loadSmartShapeSettings(readJSON(SMART_SHAPE_SETTINGS_KEY, null), readJSON(LEGACY_SMART_SHAPE_SETTINGS_KEY, null)));
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => ({
    ...DEFAULT_WORKSPACE,
    ...readJSON<Partial<WorkspaceState>>(WORKSPACE_KEY, {}),
    floating: { ...DEFAULT_WORKSPACE.floating, ...readJSON<Partial<WorkspaceState>>(WORKSPACE_KEY, {}).floating },
  }));
  const [workspaceFileDrawer, setWorkspaceFileDrawer] = useState<WorkspaceFileDrawerSettings>(() =>
    normalizeWorkspaceFileDrawerSettings(readJSON(WORKSPACE_FILE_DRAWER_SETTINGS_KEY, DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS)));
  const [edgeZone, setEdgeZone] = useState<EdgeZoneSettings>(() =>
    normalizeEdgeZoneSettings(readJSON(EDGE_ZONE_SETTINGS_KEY, DEFAULT_EDGE_ZONE_SETTINGS)));
  const [calculatorPrefs, setCalculatorPrefs] = useState<CalculatorPreferences>(() => {
    const saved = readJSON<Partial<CalculatorPreferences>>(CALCULATOR_KEY, {});
    return {
      mode: saved.mode === 'rad' ? 'rad' : 'deg',
      fraction: saved.fraction === true,
      showHist: saved.showHist === true,
      history: Array.isArray(saved.history) ? saved.history : [],
    };
  });

  useEffect(() => {
    const results = platformSearchIndex;
    if (!query.trim()) return;
    // Keep search results and category selection responsive while the user types.
    const best = results.filter((item) => normalizeText(`${item.title} ${item.description}`).includes(normalizeText(query)));
    if (best.length === 1) setActiveSection(best[0]!.categoryId);
  }, [query, platformSearchIndex]);
  useEffect(() => {
    const issues = [
      ...inspectAndPreserveInvalidColors({ storageKey: 'aew:tools', source: 'global-tool-prefs', fields: ['ink', 'hl'] }),
      ...(docId ? inspectAndPreserveInvalidColors({ storageKey: `aew:tools:${docId}`, source: 'document-tool-prefs', fields: ['ink', 'hl'] }) : []),
      ...(docId ? inspectAndPreserveInvalidColors({ storageKey: `aew:view:${docId}`, source: 'document-view-state', fields: ['prefs.ink', 'prefs.hl'] }) : []),
      ...inspectAndPreserveInvalidColors({ storageKey: PEN_PRESETS_KEY, source: 'pen-presets', fields: ['0.color', '1.color', '2.color'] }),
    ];
    for (const issue of issues) {
      recordPdfRuntimeEvent({
        source: issue.source === 'pen-presets' ? 'pen-presets' : 'tool-preferences',
        outcome: 'warning',
        code: 'stored-color-normalized',
        valueType: `${issue.field}:${issue.valueType}`,
        runtime: getPdfRuntimeInfo(),
      });
    }
  }, [docId]);
  useEffect(() => {
    if (!focusTarget) return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(`[data-setting-id="${CSS.escape(focusTarget)}"]`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target?.querySelector<HTMLElement>('input,select,button,[tabindex]')?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeSection, focusTarget]);
  useEffect(() => { writeJSON(PEN_SETTINGS_KEY, penSettings); }, [penSettings]);
  useEffect(() => {
    writeJSON(SMART_SHAPE_SETTINGS_KEY, smartShapeSettings);
    window.dispatchEvent(new Event('aew:smart-shapes-change'));
  }, [smartShapeSettings]);
  useEffect(() => { writeJSON('aew:pen-capability', pressureCapability); }, [pressureCapability]);
  useEffect(() => { writeJSON(PEN_PRESSURE_REPORTS_KEY, pressureInputReports); }, [pressureInputReports]);
  useEffect(() => { writeJSON(PEN_DEVICE_PRESSURE_REPORTS_KEY, devicePressureInputReports); }, [devicePressureInputReports]);
  useEffect(() => { writeJSON(INPUT_DEVICE_PROFILE_KEY, inputDeviceProfile); }, [inputDeviceProfile]);
  useEffect(() => { writeJSON(TOOLBAR_KEY, toolbar); }, [toolbar]);
  useEffect(() => { writeJSON(TOOLBAR_PRESENTATION_KEY, toolbarPresentation); }, [toolbarPresentation]);
  useEffect(() => { writeJSON(SMART_DOCK_KEY, smartDock); }, [smartDock]);
  useEffect(() => { writeJSON(PEN_PRESETS_KEY, penPresets); }, [penPresets]);
  useEffect(() => { writeJSON(ACTIVE_PEN_PRESET_KEY, activePenPreset); }, [activePenPreset]);
  useEffect(() => { writeJSON(LIBRARY_KEY, { ...readJSON(LIBRARY_KEY, {}), sort: librarySort, density: libraryDensity }); }, [librarySort, libraryDensity]);
  useEffect(() => { writePerformanceSettings(performance); }, [performance]);
  useEffect(() => {
    const refreshFrameTiming = () => setFrameTimingSelection(readFrameTimingForQuality(frameTimingQuality));
    window.addEventListener(FRAME_TIMING_UPDATED_EVENT, refreshFrameTiming);
    return () => window.removeEventListener(FRAME_TIMING_UPDATED_EVENT, refreshFrameTiming);
  }, [frameTimingQuality]);
  useEffect(() => {
    const refreshCaptureToggle = () => setCanvasBoundsCaptureEnabled(isPdfCanvasBoundsCaptureEnabled());
    window.addEventListener(PDF_CANVAS_BOUNDS_CAPTURE_CHANGED, refreshCaptureToggle);
    return () => window.removeEventListener(PDF_CANVAS_BOUNDS_CAPTURE_CHANGED, refreshCaptureToggle);
  }, []);
  useEffect(() => { writeJSON(INPUT_MODE_KEY, { mode: inputMode }); }, [inputMode]);
  useEffect(() => { if (docId && viewState) writeJSON(`aew:view:${docId}`, viewState); }, [docId, viewState]);
  useEffect(() => { if (docId && toolPrefs) writeJSON(`aew:tools:${docId}`, toolPrefs); }, [docId, toolPrefs]);
  useEffect(() => subscribePdfRuntimeDiagnostics(() => {
    setRuntimeDiagnostics(readPdfRuntimeEvents());
    setAndroidMotionFrameTraces(readAndroidPdfMotionFrameTraces());
    setAndroidMotionTraceArmed(isAndroidPdfMotionFrameTraceCaptureArmed());
  }), []);
  useEffect(() => subscribeAndroidPdfMotionFrameTraceCapture(() => {
    setAndroidMotionTraceArmed(isAndroidPdfMotionFrameTraceCaptureArmed());
  }), []);
  useEffect(() => onPdfDiagnosticsChange(() => setPdfDiagnostics(readPdfDiagnostics())), []);
  useEffect(() => { writeJSON(WORKSPACE_KEY, workspace); }, [workspace]);
  useEffect(() => { writeJSON(WORKSPACE_FILE_DRAWER_SETTINGS_KEY, workspaceFileDrawer); }, [workspaceFileDrawer]);
  useEffect(() => { writeJSON(EDGE_ZONE_SETTINGS_KEY, edgeZone); }, [edgeZone]);

  const markSaved = () => setSaveAt(Date.now());
  const restoreTranslationSiteUrl = () => {
    writeJSON(TRANSLATION_SITE_URL_KEY, DEFAULT_TRANSLATION_SITE_URL);
    setTranslationSiteUrl(DEFAULT_TRANSLATION_SITE_URL);
    setTranslationSiteUrlError(null);
    markSaved();
    toast({ title: t('تم استعادة Google Translate', 'Google Translate restored') });
  };
  const saveTranslationSiteUrl = () => {
    const result = validateTranslationSiteUrl(translationSiteUrl);
    if (!result.ok) {
      setTranslationSiteUrlError(result.error);
      return;
    }
    writeJSON(TRANSLATION_SITE_URL_KEY, result.url);
    setTranslationSiteUrl(result.url);
    setTranslationSiteUrlError(null);
    markSaved();
    toast({ title: t('تم حفظ رابط موقع الترجمة محليًا', 'Translation website URL saved locally') });
  };
  const [circuitShortcutShown, setCircuitShortcutShown] = useState(() => {
    try { return localStorage.getItem('aew:workspace-circuit-lab-shortcut-enabled') === '1'; } catch { return false; }
  });
  const updateCircuitShortcutShown = (on: boolean) => {
    setCircuitShortcutShown(on);
    try {
      localStorage.setItem('aew:workspace-circuit-lab-shortcut-enabled', on ? '1' : '0');
      if (on) localStorage.removeItem('aew:workspace-circuit-lab-shortcut-dismissed');
    } catch { /* optional preference */ }
    markSaved();
  };
  const updateAndroidInputPreferences = (patch: {
    fingerWritingEnabled?: boolean;
    penDoubleTap?: Partial<AndroidInputPreferences['penDoubleTap']>;
    penBodyDoubleTap?: Partial<AndroidInputPreferences['penBodyDoubleTap']>;
    fingerLongPress?: Partial<AndroidInputPreferences['fingerLongPress']>;
    multiTouchGestures?: ScreenTouchGesturePatch;
  }) => {
    const next = normalizeAndroidInputPreferences({
      ...androidInputPreferences,
      ...patch,
      penDoubleTap: { ...androidInputPreferences.penDoubleTap, ...patch.penDoubleTap },
      penBodyDoubleTap: { ...androidInputPreferences.penBodyDoubleTap, ...patch.penBodyDoubleTap },
      fingerLongPress: { ...androidInputPreferences.fingerLongPress, ...patch.fingerLongPress },
      multiTouchGestures: mergeScreenTouchGestureSettings(
        androidInputPreferences.multiTouchGestures,
        patch.multiTouchGestures ?? {},
        DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures,
      ),
    });
    setAndroidInputPreferences(next);
    writeAndroidInputPreferences(window.localStorage, next);
    window.dispatchEvent(new Event(ANDROID_INPUT_PREFERENCES_EVENT));
    markSaved();
  };
  const updateWindowsScreenTouchGestures = (patch: ScreenTouchGesturePatch) => {
    const next = mergeScreenTouchGestureSettings(
      windowsTouchGestures,
      patch,
      DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES,
    );
    setWindowsTouchGestures(next);
    writeWindowsScreenTouchGestures(window.localStorage, next);
    window.dispatchEvent(new Event(WINDOWS_SCREEN_TOUCH_GESTURES_EVENT));
    markSaved();
  };
  const updateScreenTouchGestures = (patch: ScreenTouchGesturePatch) => {
    if (isAndroidTauri) updateAndroidInputPreferences({ multiTouchGestures: patch });
    else if (isWindowsTauri) updateWindowsScreenTouchGestures(patch);
  };
  const updateSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setValue(key, value);
    markSaved();
  };
  const resetThemeColors = () => {
    settingsApi.previewThemePalette(null);
    updateSetting('themeSurfaceColors', DEFAULT_SETTINGS.themeSurfaceColors);
    updateSetting('themePaletteId', null);
    updateSetting('accent', DEFAULT_SETTINGS.accent);
    updateSetting('customAccentColor', DEFAULT_SETTINGS.customAccentColor);
    toast({
      title: 'تمت استعادة ألوان الواجهة الافتراضية',
      description: 'بقيت صور الخلفية والمجموعات المحفوظة كما هي.',
    });
  };
  const saveWallpaperFile = async (theme: AppTheme, file: File) => {
    const acceptedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!acceptedTypes.includes(file.type)) {
      toast({ title: 'صيغة صورة غير مدعومة', description: 'اختر صورة PNG أو JPG أو WebP.', variant: 'destructive' });
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      toast({ title: 'الصورة أكبر من الحد المسموح', description: 'الحد الأقصى لصورة الخلفية 6 ميجابايت.', variant: 'destructive' });
      return;
    }
    setWallpaperSaving(theme);
    try {
      if (typeof createImageBitmap === 'function') {
        const bitmap = await createImageBitmap(file);
        const pixelCount = bitmap.width * bitmap.height;
        bitmap.close();
        if (pixelCount > 24_000_000) {
          throw new Error('أبعاد الصورة كبيرة جدًا. اختر صورة أصغر من 24 ميجابكسل.');
        }
      }
      await settingsApi.saveThemeWallpaper(theme, file);
      markSaved();
      toast({ title: `تم حفظ خلفية الثيم ${theme === 'dark' ? 'الداكن' : 'الفاتح'} محليًا` });
    } catch (error) {
      toast({
        title: 'تعذر حفظ صورة الخلفية',
        description: error instanceof Error ? error.message : 'حدث خطأ أثناء الحفظ المحلي.',
        variant: 'destructive',
      });
    } finally {
      setWallpaperSaving(null);
    }
  };
  const removeWallpaper = async (theme: AppTheme) => {
    setWallpaperSaving(theme);
    try {
      await settingsApi.clearThemeWallpaper(theme);
      markSaved();
      toast({ title: 'تمت استعادة الخلفية الافتراضية' });
    } catch {
      toast({ title: 'تعذر إزالة صورة الخلفية', variant: 'destructive' });
    } finally {
      setWallpaperSaving(null);
    }
  };
  useEffect(() => () => {
    if (startupBackgroundPreviewUrl) URL.revokeObjectURL(startupBackgroundPreviewUrl);
  }, [startupBackgroundPreviewUrl]);
  useEffect(() => () => {
    if (startupPortraitPreviewUrl) URL.revokeObjectURL(startupPortraitPreviewUrl);
  }, [startupPortraitPreviewUrl]);

  const stageStartupImageFile = async (file: File, kind: 'background' | 'portrait') => {
    if (!isSupportedStartupImage(file)) {
      toast({ title: 'صيغة صورة غير مدعومة', description: 'اختر صورة PNG أو JPG أو WebP.', variant: 'destructive' });
      return;
    }
    try {
      const previewUrl = await createStartupImagePreviewUrl(file);
      if (kind === 'background') {
        setPendingStartupBackground(file);
        setStartupBackgroundPreviewUrl(previewUrl);
        setStartupBackgroundCleared(false);
      } else {
        setPendingStartupPortrait(file);
        setStartupPortraitPreviewUrl(previewUrl);
        setStartupPortraitCleared(false);
      }
    } catch (error) {
      toast({
        title: 'تعذر معاينة الصورة',
        description: error instanceof Error ? error.message : 'تعذر فتح الصورة المختارة.',
        variant: 'destructive',
      });
    }
  };
  const clearStartupBackgroundDraft = () => {
    setPendingStartupBackground(null);
    setStartupBackgroundPreviewUrl(null);
    setStartupBackgroundCleared(true);
  };
  const restoreStartupPortraitDraft = () => {
    setPendingStartupPortrait(null);
    setStartupPortraitPreviewUrl(null);
    setStartupPortraitCleared(true);
  };
  const resetStartupSplashDraft = () => {
    setPendingStartupBackground(null);
    setPendingStartupPortrait(null);
    setStartupBackgroundPreviewUrl(null);
    setStartupPortraitPreviewUrl(null);
    setStartupBackgroundCleared(true);
    setStartupPortraitCleared(true);
  };
  const saveStartupSplashDraft = async (design: StartupSplashDesign) => {
    setStartupSplashSaving(true);
    try {
      if (pendingStartupBackground) await settingsApi.saveStartupBackground(pendingStartupBackground);
      else if (startupBackgroundCleared) await settingsApi.clearStartupBackground();
      if (pendingStartupPortrait) await settingsApi.saveStartupPortrait(pendingStartupPortrait);
      else if (startupPortraitCleared) await settingsApi.clearStartupPortrait();

      const normalizedDesign = normalizeStartupSplashDesign(design, {
        theme: settings.theme,
        captionAr: settings.startupCaptionAr,
        captionEn: settings.startupCaptionEn,
        portraitAdjustments: settings.startupPortraitAdjustments,
        portraitOverlay: settings.startupPortraitOverlay,
      });
      updateSetting('startupSplashDesign', normalizedDesign);
      updateSetting('startupCaptionAr', normalizedDesign.texts.description.textAr.slice(0, 180));
      updateSetting('startupCaptionEn', normalizedDesign.texts.description.textEn.slice(0, 180));
      updateSetting('startupPortraitOverlay', normalizedDesign.portrait.overlayOpacity);
      updateSetting('startupPortraitAdjustments', {
        ...settings.startupPortraitAdjustments,
        fit: normalizedDesign.portrait.fit,
        x: normalizedDesign.portrait.cropX,
        y: normalizedDesign.portrait.cropY,
        zoom: normalizedDesign.portrait.zoom,
        opacity: normalizedDesign.portrait.opacity,
        blur: normalizedDesign.portrait.blur,
        brightness: normalizedDesign.portrait.brightness,
        overlayColor: normalizedDesign.portrait.overlayColor,
      });
      markSaved();
      setPendingStartupBackground(null);
      setPendingStartupPortrait(null);
      setStartupBackgroundPreviewUrl(null);
      setStartupPortraitPreviewUrl(null);
      setStartupBackgroundCleared(false);
      setStartupPortraitCleared(false);
      toast({ title: t('تم حفظ تصميم شاشة البداية على هذا الجهاز', 'Startup screen design saved on this device') });
    } catch (error) {
      toast({
        title: t('تعذر حفظ تصميم شاشة البداية', 'Could not save the startup screen design'),
        description: error instanceof Error ? error.message : undefined,
        variant: 'destructive',
      });
    } finally {
      setStartupSplashSaving(false);
    }
  };
  const updateScroll = (patch: Partial<typeof scrollSettings>) => {
    setScrollSettings({ ...scrollSettings, ...patch });
    markSaved();
  };
  const updateWhiteboardScroll = (patch: Partial<typeof whiteboardScrollSettings>) => {
    setWhiteboardScrollSettings({ ...whiteboardScrollSettings, ...patch });
    markSaved();
  };
  const updatePen = (patch: Partial<PenSettings>) => {
    setPenSettings((current) => normalizePenSettings({ ...current, ...patch }));
    markSaved();
  };
  const updateSmartShapeSettings = (patch: Partial<SmartShapeSettings>) => {
    setSmartShapeSettings((current) => normalizeSmartShapeSettings({ ...current, ...patch }));
    markSaved();
  };
  const updateToolbar = (patch: Partial<ToolbarState>) => { setToolbar((current) => ({ ...current, ...patch })); markSaved(); };
  const updateToolbarPresentation = (patch: Partial<ToolbarPresentation>) => {
    setToolbarPresentation((current) => normalizeToolbarPresentation({ ...current, ...patch }));
    markSaved();
  };
  const updateSmartDock = (patch: Partial<SmartDockConfig>) => {
    setSmartDock((current) => normalizeSmartDock({
      ...current, ...patch, position: { ...current.position, ...patch.position },
    }));
    markSaved();
  };
  const addSmartDockEntry = (entry: SmartDockEntry) => {
    setSmartDock((current) => {
      if (entry !== 'separator' && entry !== 'group' && current.items.includes(entry)) return current;
      return normalizeSmartDock({ ...current, items: [...current.items, entry] });
    });
    markSaved();
  };
  const moveSmartDockEntry = (from: number, to: number) => {
    setSmartDock((current) => {
      if (from < 0 || from >= current.items.length || to < 0 || to >= current.items.length || from === to) return current;
      const items = [...current.items];
      const [entry] = items.splice(from, 1);
      if (entry) items.splice(to, 0, entry);
      return normalizeSmartDock({ ...current, items });
    });
    markSaved();
  };
  const removeSmartDockEntry = (index: number) => {
    setSmartDock((current) => normalizeSmartDock({ ...current, items: current.items.filter((_, itemIndex) => itemIndex !== index) }));
    markSaved();
  };
  const updateToolPrefs = (patch: Partial<ToolPrefs>) => {
    setToolPrefs((current) => current ? normalizeToolPreferences({ ...current, ...patch }, DEFAULT_TOOL_PREFS) : current);
    markSaved();
  };
  const updateGlobalToolPrefs = (patch: Partial<ToolPrefs>) => {
    const current = normalizeToolPreferences(readJSON<Partial<ToolPrefs>>(TOOL_PREFS_KEY, {}), DEFAULT_TOOL_PREFS);
    writeJSON(TOOL_PREFS_KEY, normalizeToolPreferences({ ...current, ...patch }, DEFAULT_TOOL_PREFS));
  };
  const updatePenPresetColor = (index: number, value: string) => {
    const color = normalizeStoredColor(value, penPresets[index]?.color ?? DEFAULT_PRESETS[index]?.color);
    setPenPresets((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, color } : item));
    if (index === activePenPreset) {
      updateGlobalToolPrefs({ ink: color });
      if (toolPrefs) updateToolPrefs({ ink: color });
    }
    markSaved();
  };
  const activatePenPreset = (preset: PenPreset, index: number) => {
    setActivePenPreset(index);
    const patch: Partial<ToolPrefs> = { tool: 'pen', brush: preset.brush, ink: preset.color, level: preset.level, brushPresetId: null };
    updateGlobalToolPrefs(patch);
    if (toolPrefs) updateToolPrefs(patch);
    markSaved();
  };
  const updateView = (patch: Partial<ViewState>) => {
    setViewState((current) => current ? { ...current, ...patch } : current);
    markSaved();
  };
  const updateCalc = (patch: Partial<CalculatorPreferences>) => {
    const next = { ...calculatorPrefs, ...patch };
    setCalculatorPrefs(next);
    updateCalculatorPreferences(patch);
    markSaved();
  };
  const filteredResults = useMemo(() => {
    const term = normalizeText(query.trim());
    if (!term) return [];
    return platformSearchIndex.filter((item) => normalizeText(`${item.title} ${item.description}`).includes(term));
  }, [query, platformSearchIndex]);
  const estimate = () => {
    setStorageBusy(true);
    storageEstimate().then(setStorage).catch(() => setStorage(null)).finally(() => setStorageBusy(false));
  };
  const runIsolatedPdfTest = async (file: File) => {
    setIsolatedPdfTest({ status: 'loading' });
    try {
      if (!(await isPdfFile(file))) throw new Error('Selected file is not a PDF');
      const result = await inspectPdf(file);
      recordPdfRuntimeEvent({
        source: 'isolated-test', outcome: 'success', code: 'isolated-pdf-open-ok',
        valueType: 'Uint8Array PDF fingerprint bytes', runtime: getPdfRuntimeInfo(),
      });
      setIsolatedPdfTest({ status: 'success', pageCount: result.pageCount });
    } catch (error) {
      recordPdfImportFailure(error, 'isolated-test', getPdfRuntimeInfo());
      const latest = readPdfRuntimeEvents().at(-1);
      setIsolatedPdfTest({ status: 'failed', code: latest?.code ?? 'pdf-import-failed' });
    }
  };
  const buildPdfRuntimeReport = () => pdfRuntimeReport(getPdfRuntimeInfo(), {
    settings: readPerformanceSettings(),
    frameTimingByQuality: readFrameTimingByQuality(),
    pdfTimings: readPdfDiagnostics(),
  });
  const downloadPdfRuntimeReport = () => {
    const report = buildPdfRuntimeReport();
    const text = JSON.stringify(report, null, 2);
    if (isAndroidTauri) {
      setPdfRuntimeReportText(text);
      toast({ title: 'التقرير جاهز للنسخ', description: 'تعذر تنزيل ملف مباشرة من WebView؛ حدد نص التقرير وانسخه يدويًا.' });
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'abu-el-wafa-pdf-runtime-diagnostics.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast({ title: 'تم تنزيل تقرير التشخيص محليًا', description: 'لا يتضمن اسم الملف أو محتوى PDF.' });
  };
  const copyPdfRuntimeReport = async () => {
    const text = JSON.stringify(buildPdfRuntimeReport(), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: 'تم نسخ تقرير التشخيص', description: 'يمكنك لصقه هنا؛ لا يتضمن اسم الملف أو محتوى PDF.' });
    } catch {
      setPdfRuntimeReportText(text);
      toast({ title: 'تعذر النسخ التلقائي', description: 'أظهرنا التقرير؛ اضغط مطولًا على النص ثم اختر نسخ.' });
    }
  };
  const sharePdfRuntimeReport = async () => {
    try {
      const report = buildPdfRuntimeReport();
      const text = JSON.stringify(report, null, 2);
      const file = new File([text], 'abu-el-wafa-pdf-runtime-diagnostics.json', { type: 'application/json' });
      const share = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
        share?: (data: ShareData) => Promise<void>;
      };
      if (!share.share || !share.canShare?.({ files: [file] })) {
        setPdfRuntimeReportText(text);
        toast({ title: 'المشاركة كملف غير متاحة', description: 'أظهرنا التقرير للنسخ اليدوي بدل تنزيل ملف غير مؤكد.' });
        return;
      }
      await share.share({ title: 'تقرير تشخيص PDF', files: [file] });
      toast({ title: 'اختر مكان حفظ التقرير', description: 'من قائمة المشاركة اختر تطبيق الملفات أو الحفظ على الجهاز.' });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setPdfRuntimeReportText(JSON.stringify(buildPdfRuntimeReport(), null, 2));
      toast({ title: 'تعذر فتح مشاركة التقرير', description: 'جرّب النسخ أو تنزيل التقرير.' });
    }
  };
  useEffect(() => { if (activeSection === 'data' || activeSection === 'about') estimate(); }, [activeSection]);

  const sectionReset = (section: string) => {
    switch (section) {
      case 'general':
        updateSetting('language', DEFAULT_SETTINGS.language);
        updateSetting('english', DEFAULT_SETTINGS.english);
        updateSetting('startupBehavior', DEFAULT_SETTINGS.startupBehavior);
        updateSetting('confirmBeforeDelete', DEFAULT_SETTINGS.confirmBeforeDelete);
        break;
      case 'whiteboard':
        updateSetting('whiteboardDisplay', { ...DEFAULT_SETTINGS.whiteboardDisplay });
        updateSetting('boardBackground', DEFAULT_SETTINGS.boardBackground);
        updateSetting('boardCustomColor', DEFAULT_SETTINGS.boardCustomColor);
        updateSetting('boardRuled', DEFAULT_SETTINGS.boardRuled);
        updateSetting('boardLineSpacing', DEFAULT_SETTINGS.boardLineSpacing);
        updateSetting('boardLineColor', DEFAULT_SETTINGS.boardLineColor);
        updateSetting('boardLineOpacity', DEFAULT_SETTINGS.boardLineOpacity);
        setWhiteboardScrollSettings({ ...DEFAULT_WHITEBOARD_SCROLL_SETTINGS });
        break;
      case 'appearance':
        updateSetting('theme', DEFAULT_SETTINGS.theme);
        updateSetting('themePreference', DEFAULT_SETTINGS.themePreference);
        updateSetting('themeSurfaceColors', DEFAULT_SETTINGS.themeSurfaceColors);
        updateSetting('themePaletteId', DEFAULT_SETTINGS.themePaletteId);
        updateSetting('calculatorFollowsThemePalette', DEFAULT_SETTINGS.calculatorFollowsThemePalette);
        updateSetting('customAccentColor', DEFAULT_SETTINGS.customAccentColor);
        updateSetting('themeWallpaperOverlay', DEFAULT_SETTINGS.themeWallpaperOverlay);
        updateSetting('themeWallpaperAdjustments', DEFAULT_SETTINGS.themeWallpaperAdjustments);
        updateSetting('startupPortraitAdjustments', DEFAULT_SETTINGS.startupPortraitAdjustments);
        updateSetting('startupPortraitOverlay', DEFAULT_SETTINGS.startupPortraitOverlay);
        updateSetting('startupCaptionAr', DEFAULT_SETTINGS.startupCaptionAr);
        updateSetting('startupCaptionEn', DEFAULT_SETTINGS.startupCaptionEn);
        updateSetting('startupSplashDesign', DEFAULT_SETTINGS.startupSplashDesign);
        setPendingStartupBackground(null);
        setPendingStartupPortrait(null);
        setStartupBackgroundPreviewUrl(null);
        setStartupPortraitPreviewUrl(null);
        setStartupBackgroundCleared(false);
        setStartupPortraitCleared(false);
        void settingsApi.clearStartupPortrait().catch(() => {
          toast({ title: 'تعذر استعادة صورة شاشة البداية', variant: 'destructive' });
        });
        void settingsApi.clearStartupBackground().catch(() => {
          toast({ title: 'تعذر استعادة خلفية شاشة البداية', variant: 'destructive' });
        });
        updateSetting('accent', DEFAULT_SETTINGS.accent);
        updateSetting('density', DEFAULT_SETTINGS.density);
        updateSetting('fontScale', DEFAULT_SETTINGS.fontScale);
        break;
      case 'library':
        setLibrarySort('opened');
        setLibraryDensity(DEFAULT_LIBRARY_DENSITY);
        break;
      case 'advice':
        updateAdviceSettings({ ...DEFAULT_ADVICE_DISPLAY_SETTINGS });
        break;
      case 'pdf':
        updateScroll(DEFAULT_SCROLL_SETTINGS);
        if (viewState) updateView({ zoom: 1, fit: 'width' });
        break;
      case 'ocr-translation':
        writeJSON(TRANSLATION_SITE_URL_KEY, DEFAULT_TRANSLATION_SITE_URL);
        setTranslationSiteUrl(DEFAULT_TRANSLATION_SITE_URL);
        setTranslationSiteUrlError(null);
        break;
      case 'ai-assistants':
        writeAiAssistantSettings({ sites: DEFAULT_AI_ASSISTANT_SITES, defaultSiteId: 'chatgpt' });
        break;
      case 'annotation':
        setPenPresets(DEFAULT_PRESETS);
        setActivePenPreset(0);
        if (toolPrefs) setToolPrefs({ ...DEFAULT_TOOL_PREFS });
        setSmartShapeSettings({ ...DEFAULT_SMART_SHAPE_SETTINGS });
        break;
      case 'radial':
        setToolbar({ ...DEFAULT_TOOLBAR });
        setToolbarPresentation({ ...DEFAULT_TOOLBAR_PRESENTATION });
        break;
      case 'toolbar-customize':
        setSmartDock({
          ...DEFAULT_SMART_DOCK,
          position: { ...DEFAULT_SMART_DOCK.position },
          items: [...DEFAULT_SMART_DOCK.items],
        });
        break;
      case 'tact':
        setPenSettings({ ...DEFAULT_PEN_SETTINGS });
        if (isAndroidTauri) updateAndroidInputPreferences(DEFAULT_ANDROID_INPUT_PREFERENCES);
        else {
          resetTactInputShortcuts();
          if (isWindowsTauri) updateWindowsScreenTouchGestures(DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES);
        }
        resetInputModeButtonPosition(window.localStorage);
        window.dispatchEvent(new Event('aew:input-mode-button-position-change'));
        break;
      case 'shortcuts': remote.resetDefaults(); break;
      case 'calculator':
        updateCalculatorPreferences({ mode: 'deg', fraction: false, showHist: false });
        setCalculatorPrefs((current) => ({ ...current, mode: 'deg', fraction: false, showHist: false }));
        break;
      case 'workspace':
        setWorkspace((current) => ({
          ...DEFAULT_WORKSPACE, openIds: current.openIds, primaryId: current.primaryId,
        }));
        setWorkspaceFileDrawer({ ...DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS });
        setEdgeZone({ ...DEFAULT_EDGE_ZONE_SETTINGS });
        break;
      case 'performance': setPerformance(defaultPerformanceSettingsForRuntime(isAndroidTauri)); break;
      default: break;
    }
    markSaved();
    toast({ title: t('تمت استعادة إعدادات القسم', 'Category settings reset') });
  };

  const resetAllSettings = () => {
    const documentKeys: Array<[string, string]> = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key && (key.startsWith('aew:view:') || key.startsWith('aew:tools:') || key.startsWith('aew:psz:')
        || key === 'aew:advice-library:v1')) {
        const value = localStorage.getItem(key);
        if (value !== null) documentKeys.push([key, value]);
      }
    }
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index);
      if (key?.startsWith('aew:')) localStorage.removeItem(key);
    }
    for (const [key, value] of documentKeys) localStorage.setItem(key, value);
    localStorage.setItem('aew:settings', JSON.stringify(DEFAULT_SETTINGS));
    updateCalculatorPreferences({ mode: 'deg', fraction: false, showHist: false });
    setConfirmReset(false);
    toast({ title: t('تمت إعادة إعدادات التطبيق فقط', 'App settings reset') });
    window.setTimeout(() => window.location.reload(), 120);
  };

  const eraseLibrary = async () => {
    try {
      await clearAllData();
      setConfirmErase(false);
      estimate();
      toast({ title: t('تم حذف المستندات المحلية', 'Local documents erased') });
    } catch (error) {
      toast({ title: t('تعذر حذف البيانات', 'Could not erase data'), description: (error as Error).message, variant: 'destructive' });
    }
  };

  const backupPassphraseReady = backupPassphrase.length >= MIN_BACKUP_PASSPHRASE_LENGTH
    && backupPassphrase === backupPassphraseConfirm;

  const downloadBackup = async () => {
    if (backupEncrypt && !backupPassphraseReady) {
      toast({ title: t('كلمة المرور غير مكتملة', 'Passphrase incomplete'), description: t(`استخدم ${MIN_BACKUP_PASSPHRASE_LENGTH} أحرف على الأقل وطابق الحقلين.`, `Use at least ${MIN_BACKUP_PASSPHRASE_LENGTH} characters and match both fields.`), variant: 'destructive' });
      return;
    }
    setBackupBusy(true);
    try {
      const blob = await exportLocalBackup(backupEncrypt ? { passphrase: backupPassphrase } : undefined);
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = `abu-el-wafa-backup-${new Date().toISOString().slice(0, 10)}${backupEncrypt ? '-encrypted' : ''}.json`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
      toast({ title: backupEncrypt ? t('تم إنشاء النسخة المشفرة', 'Encrypted backup created') : t('تم إنشاء النسخة الاحتياطية', 'Backup created'), description: formatBytes(blob.size) });
    } catch (error) {
      toast({ title: t('تعذر إنشاء النسخة', 'Could not create backup'), description: (error as Error).message, variant: 'destructive' });
    } finally {
      setBackupBusy(false);
    }
  };

  const selectBackupFile = async (file: File | null) => {
    setPendingBackup(file);
    setRestorePassphrase('');
    setPendingBackupEncrypted(file ? await isEncryptedBackupFile(file) : false);
  };

  const refreshTrash = async () => {
    try { setTrashEntries(await listTrashEntries()); } catch { setTrashEntries([]); }
  };

  const restoreTrashEntry = async (entry: TrashEntry) => {
    try {
      await restoreDeletedDocument(entry.id);
      await refreshTrash();
      setAuditRefresh((value) => value + 1);
      toast({ title: t('تمت استعادة المستند', 'Document restored'), description: entry.title });
    } catch (error) {
      toast({ title: t('تعذر استعادة المستند', 'Could not restore the document'), description: (error as Error).message, variant: 'destructive' });
    }
  };

  const purgeTrashEntry = async (entry: TrashEntry) => {
    await removeTrashEntry(entry.id);
    await logAuditEvent('trash.purge', { docId: entry.docId, title: entry.title });
    await refreshTrash();
    setAuditRefresh((value) => value + 1);
    toast({ title: t('تم الحذف نهائيًا', 'Permanently deleted'), description: entry.title });
  };

  const emptyTrash = async () => {
    const count = trashEntries.length;
    await clearTrash();
    await logAuditEvent('trash.empty', { count });
    setConfirmEmptyTrash(false);
    await refreshTrash();
    setAuditRefresh((value) => value + 1);
    toast({ title: t('تم تفريغ سلة المحذوفات', 'Trash emptied') });
  };

  const downloadAuditLog = async () => {
    try {
      const events = await listAuditEvents(AUDIT_LOG_LIMIT);
      const blob = new Blob([JSON.stringify({ format: 'abu-el-wafa-audit-log', version: 1, exportedAt: new Date().toISOString(), events }, null, 2)], { type: 'application/json' });
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = `abu-el-wafa-audit-log-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
      toast({ title: t('تم تنزيل سجل الأحداث', 'Audit log downloaded'), description: `${events.length}` });
    } catch (error) {
      toast({ title: t('تعذر تنزيل السجل', 'Could not download the audit log'), description: (error as Error).message, variant: 'destructive' });
    }
  };

  const restoreBackup = async () => {
    if (!pendingBackup) return;
    setBackupBusy(true);
    try {
      await importLocalBackup(pendingBackup, pendingBackupEncrypted ? { passphrase: restorePassphrase } : undefined);
      toast({ title: t('تمت استعادة النسخة المحلية', 'Local backup restored') });
      setConfirmRestore(false);
      window.setTimeout(() => window.location.reload(), 120);
    } catch (error) {
      toast({ title: t('تعذر استعادة النسخة', 'Could not restore backup'), description: (error as Error).message, variant: 'destructive' });
    } finally {
      setBackupBusy(false);
    }
  };

  const exportLesson = async () => {
    if (!lessonDocId) return;
    if (lessonEncrypt && lessonPassphrase.length < MIN_BACKUP_PASSPHRASE_LENGTH) {
      toast({ title: 'كلمة المرور قصيرة', description: `استخدم ${MIN_BACKUP_PASSPHRASE_LENGTH} أحرف على الأقل.`, variant: 'destructive' });
      return;
    }
    setLessonBusy(true);
    try {
      const { blob, fileName, pages } = await exportLessonPackage(lessonDocId, lessonEncrypt ? { passphrase: lessonPassphrase } : undefined);
      const outcome = await saveLessonPackageFile(blob, fileName);
      if (outcome !== 'cancelled') toast({ title: 'تم تصدير الدرس', description: `${pages} صفحة بكتابتها · ${formatBytes(blob.size)}` });
    } catch (error) {
      toast({ title: 'تعذر تصدير الدرس', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setLessonBusy(false);
    }
  };

  const selectLessonFile = async (file: File | null) => {
    setLessonImportFile(file);
    setLessonImportPassphrase('');
    setLessonImportEncrypted(file ? await isEncryptedLessonFile(file) : false);
  };

  const importLesson = async () => {
    if (!lessonImportFile) return;
    setLessonBusy(true);
    try {
      const { lesson } = await readLessonPackageFile(lessonImportFile, lessonImportPassphrase);
      const result = await importLessonPackage(lesson, lessonImportMode);
      toast({
        title: result.mode === 'replace' ? 'تم تحديث الدرس' : result.existed ? 'تم استيراد الدرس كنسخة جديدة' : 'تم استيراد الدرس',
        description: `${result.title} · ${result.pages} صفحة بكتابتها`,
      });
      setLessonImportFile(null);
      setLessonChoices(await listLessonChoices());
    } catch (error) {
      toast({ title: 'تعذر استيراد الدرس', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setLessonBusy(false);
    }
  };

  const refreshAutoBackups = () => {
    listAutoBackupMetas().then(setAutoBackupList).catch(() => setAutoBackupList([]));
  };

  const createAutoBackupNow = async () => {
    setAutoBackupBusy(true);
    try {
      const result = await runAutoBackup({ force: true });
      setAutoBackupSettings(loadAutoBackupSettings());
      refreshAutoBackups();
      if (result.status === 'saved') {
        toast({ title: 'تم إنشاء نسخة تلقائية', description: formatBytes(result.bytes) });
      } else if (result.status === 'skipped') {
        toast({ title: 'لا تغييرات جديدة', description: 'النسخة الأخيرة مطابقة للبيانات الحالية.' });
      } else if (result.status === 'failed') {
        toast({ title: 'تعذر إنشاء النسخة التلقائية', description: result.error, variant: 'destructive' });
      }
    } finally {
      setAutoBackupBusy(false);
    }
  };

  const restoreAutoBackup = async () => {
    const snapshotId = confirmAutoRestore;
    if (!snapshotId) return;
    setAutoBackupBusy(true);
    try {
      const result = await restoreAutoBackupSnapshot(snapshotId);
      const missing = result.missingDocs > 0 ? ` · ${result.missingDocs} ملف غير موجود في المكتبة` : '';
      toast({ title: 'تمت استعادة التعليقات', description: `${result.restoredPages} صفحة في ${result.restoredDocs} ملف${missing}` });
      setConfirmAutoRestore(null);
      refreshAutoBackups();
    } catch (error) {
      toast({ title: 'تعذرت استعادة النسخة التلقائية', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setAutoBackupBusy(false);
    }
  };

  const pickAutoBackupFolder = async () => {
    try {
      const folder = await chooseAutoBackupFolder();
      if (folder) {
        setAutoBackupSettings(loadAutoBackupSettings());
        toast({ title: 'تم اختيار مجلد النسخ', description: folder });
        if (loadAutoBackupSettings().enabled) await createAutoBackupNow();
      }
    } catch (error) {
      toast({ title: 'تعذر اختيار المجلد', description: (error as Error).message, variant: 'destructive' });
    }
  };

  const clearAutoBackupFolder = () => {
    setAutoBackupSettings(saveAutoBackupSettings({ folderPath: null, folderLastSignature: null, folderLastError: null }));
  };

  const removeAutoBackupSnapshot = async (snapshotId: string) => {
    await deleteAutoBackup(snapshotId).catch(() => undefined);
    refreshAutoBackups();
  };

  const searchProps = {
    navigationSections: localizedNavGroups,
    activeSectionId: activeSection,
    onActiveSectionChange: (sectionId: string) => {
      if (sectionId === 'scientific-library') {
        const routeDocumentId = scientificDocumentIdFromLocation(returnTo);
        const targetDocumentId = routeDocumentId && (docId || routeDocumentId);
        const targetPane = docId && routeDocumentId && docId !== routeDocumentId ? 'secondary' : 'primary';
        navigate(scientificLibraryHref(returnTo, targetDocumentId ? { pane: targetPane, documentId: targetDocumentId } : undefined));
        return;
      }
      setActiveSection(sectionId);
      setFocusTarget(null);
    },
    searchQuery: query,
    onSearchQueryChange: setQuery,
    searchResults: filteredResults,
    onSearchResultSelect: (resultId: string, categoryId: string) => {
      setActiveSection(categoryId);
      setFocusTarget(resultId);
    },
    onBack: () => navigate(returnTo),
    backLabel: t('العودة إلى مساحة العمل', 'Back to workspace'),
    localSaveStatus: saveAt ? t('محفوظ محليًا الآن', 'Saved locally just now') : t('حفظ تلقائي محلي · لا اتصال مطلوب', 'Local autosave · no connection needed'),
  };

  const activeLabel = localizedNavGroups.flatMap((group) => group.items).find((item) => item.id === activeSection)?.label;
  const descriptions: Record<string, string> = {
    general: 'إعدادات عامة محفوظة على هذا الجهاز، منفصلة عن موضع كل مستند وتعليقاته.',
    whiteboard: 'تُستخدم هذه القيم افتراضيًا في كل الملفات. إعدادات العرض التي تغيّرها من الملف نفسه تبقى خاصة به.',
    appearance: 'خصص ألوان ومسافات الواجهة. تتطبق التغييرات فورًا وتحفظ محليًا.',
    library: 'إعدادات المكتبة لا تغيّر ملفاتك؛ أنشئ المجلدات واستورد PDF من شاشة المكتبة.',
    advice: 'إدارة النصائح والصور محليًا، واختيار ظهورها وحركتها أثناء الشرح.',
    pdf: docId ? 'إعدادات العرض التالية تخص المستند المفتوح حاليًا فقط؛ رقم الصفحة وموضع التمرير يبقيان محفوظين.' : 'إعدادات موضع الصفحة والتكبير محفوظة لكل PDF على حدة. افتح مستندًا لتعديل عرضه هنا.',
    'ocr-translation': 'اختر محليًا الموقع الذي يفتحه زر الترجمة؛ لا يُرسل النص إليه تلقائيًا.',
    annotation: docId ? 'إعدادات الأداة لهذه الوثيقة منفصلة عن التعليقات المحفوظة عليها.' : 'الإعدادات العامة للأقلام تحفظ على الجهاز، بينما ألوان وأدوات كل مستند تبقى مرتبطة به.',
    radial: 'اختر تخطيطًا دائريًا أو أفقيًا. إعدادات Smart Dock وترتيبه مستقلة ولا تتغير عند التبديل.',
    'system-control-bar': 'إعدادات مستقلة لشريط Windows العائم؛ الأزرار والموضع محفوظان محليًا ولا يغيران Floating Bar أو Smart Dock.',
    'toolbar-customize': 'اضبط Smart Dock وحده. موضعه وترتيبه وحجمه محفوظة محليًا، وإعدادات الراديال تبقى منفصلة.',
    tact: isAndroidTauri
      ? 'إعدادات قلم Android واللمس منفصلة عن إعدادات أجهزة Windows. لا يُفترض وجود الضغط أو قدرات القلم؛ تُستخدم فقط إذا أبلغ عنها الجهاز فعليًا.'
      : 'هذه الإعدادات منفصلة عن وضع SCROLL / WRITE. لا يُستخدم ضغط متغير إلا إذا أرسله الجهاز فعلًا.',
    shortcuts: 'التقط المفاتيح التي يبلغ عنها Windows أو المتصفح فقط. التعيينات والتعارضات تحفظ محليًا.',
    calculator: 'تغيير طريقة العرض لا يمسح التعبير أو Ans أو الذاكرة أو سجل العمليات.',
    workspace: 'ترتيب اللوحات والتبويبات إعداد عام؛ حالة الصفحة والتكبير لكل مستند تبقى مستقلة.',
    performance: 'الأولوية للصفحات الظاهرة. خيارات تقليل الرسم المسبق وجودة العرض تُطبق على PDF عند فتحه.',
    data: 'النسخ الاحتياطية محلية. تضم ملفات PDF الأصلية والإعدادات والتعليقات؛ لا ترفع إلى الإنترنت.',
    about: desktopRuntime
      ? 'تطبيق سطح مكتب Tauri بملفات محلية فقط؛ لا توجد مزامنة سحابية أو API بعيد.'
      : 'معاينة ويب للتطوير مع حفظ محلي فقط؛ ليست ملف EXE. يمكن نقل المكتبة عبر نسخة احتياطية.',
  };

  const renderPanel = () => {
    switch (activeSection) {
      case 'general': return (
        <div className="space-y-3">
          <SettingCard id="language" title={t('لغة التطبيق', 'App language')} description={t('اختر لغة واجهة التطبيق واتجاهها. يُحفظ الاختيار على هذا الجهاز.', 'Choose the app interface language and layout direction. This setting is saved on this device.')}>
            <ChoiceButtons value={settings.language} testPrefix="app-language" onChange={(value) => updateSetting('language', value as Settings['language'])}
              options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
          </SettingCard>
          <SettingCard id="english" title={t('تسميات إنجليزية مساعدة', 'Secondary English labels')} description={t('في الواجهة العربية، أظهر الإنجليزية بجانب النصوص التي تدعمها. لا يؤثر هذا الخيار على لغة التطبيق.', 'In Arabic mode, show English beside labels that support it. This does not change the app language.')}>
            <ToggleField testId="switch-english" label={t('إظهار التسميات الإنجليزية المساعدة', 'Show secondary English labels')} checked={settings.english} onChange={(v) => updateSetting('english', v)} />
          </SettingCard>
          <SettingCard id="startup" title={t('بدء التشغيل واستعادة الجلسة', 'Startup and session restore')} description={t('اختيار سلوك فتح التطبيق بعد إعادة تشغيل الصفحة أو التطبيق المثبت.', 'Choose what opens after restarting the app.')}>
            <ChoiceButtons value={settings.startupBehavior} testPrefix="startup-behavior" onChange={(value) => updateSetting('startupBehavior', value as Settings['startupBehavior'])}
              options={[{ value: 'library', label: t('المكتبة', 'Library') }, { value: 'last-document', label: t('آخر مستند', 'Last document') }]} />
            <p className="mt-2 text-xs text-muted-foreground">{t('عند اختيار «آخر مستند»، تحفظ المكتبة آخر مستند فُتح وتعيد فتحه في بداية الجلسة التالية.', 'When selected, the app reopens the last document in the next session.')}</p>
          </SettingCard>
          {isAndroidTauri && (
            <SettingCard id="keep-screen-on" title={t('سكون الشاشة', 'Screen sleep')}>
              <ToggleField
                testId="toggle-keep-screen-on"
                label={t('إبقاء الشاشة نشطة', 'Keep screen on')}
                description={t('منع الشاشة من السكون أثناء استخدام التطبيق', 'Prevent the screen from sleeping while using the app')}
                checked={keepScreenOn}
                onChange={(enabled) => {
                  setKeepScreenOn(enabled);
                  saveAndroidKeepScreenOnPreference(enabled);
                  markSaved();
                }}
              />
            </SettingCard>
          )}
          <SettingCard id="circuit-lab-shortcut" title={t('اختصار مختبر الدوائر', 'Circuit lab shortcut')}>
            <ToggleField testId="toggle-circuit-lab-shortcut" label={t('إظهار اختصار مختبر الدوائر بجانب تبويبات المستندات', 'Show the circuit lab shortcut next to the document tabs')} checked={circuitShortcutShown} onChange={updateCircuitShortcutShown} />
          </SettingCard>
          <SettingCard id="confirm-delete" title={t('تأكيد قبل الحذف', 'Confirm before deleting')}>
            <ToggleField testId="toggle-confirm-delete" label={t('اطلب تأكيدًا قبل حذف مستند أو مجلد', 'Ask before deleting a document or folder')} checked={settings.confirmBeforeDelete} onChange={(v) => updateSetting('confirmBeforeDelete', v)} />
          </SettingCard>
        </div>
      );
      case 'whiteboard': {
        const editorValues = {
          whiteboardDisplay: settings.whiteboardDisplay,
          boardBackground: settings.boardBackground,
          boardCustomColor: settings.boardCustomColor,
          boardLineSpacing: settings.boardLineSpacing,
          boardLineColor: settings.boardLineColor,
          boardLineOpacity: settings.boardLineOpacity,
        };
        return (
          <div className="space-y-2" data-testid="whiteboard-app-settings">
            <WhiteboardSettingsEditor
              values={editorValues}
              customPresets={settings.whiteboardCustomPresets as WhiteboardCustomPreset[]}
              onApply={(values) => {
                updateSetting('whiteboardDisplay', values.whiteboardDisplay);
                updateSetting('boardBackground', values.boardBackground);
                updateSetting('boardCustomColor', values.boardCustomColor);
                updateSetting('boardLineSpacing', values.boardLineSpacing);
                updateSetting('boardLineColor', values.boardLineColor);
                updateSetting('boardLineOpacity', values.boardLineOpacity);
              }}
              onCustomPresetsChange={(presets) => updateSetting('whiteboardCustomPresets', presets)}
            />
            <SettingCard id="whiteboard-scroll-default" title={t('سرعة تمرير السبورة', 'Whiteboard scroll speed')}
              description={t('سرعة مستقلة عن تمرير صفحات PDF، وتُطبق على السبورات الجديدة.', 'Separate from PDF scrolling; used by newly created boards.')}>
              <div className="space-y-3">
                <ChoiceButtons value={whiteboardScrollSettings.preset} testPrefix="whiteboard-scroll-default"
                  onChange={(value) => updateWhiteboardScroll({ preset: value as ScrollPreset })}
                  options={[
                    { value: 'slow', label: t('بطيء', 'Slow') },
                    { value: 'normal', label: t('عادي', 'Normal') },
                    { value: 'fast', label: t('سريع', 'Fast') },
                    { value: 'turbo', label: t('توربو', 'Turbo') },
                  ]} />
                <RangeField testId="setting-whiteboard-scroll-sensitivity" label={t('حساسية إضافية', 'Fine sensitivity')}
                  value={whiteboardScrollSettings.sensitivity} min={50} max={200} step={5}
                  onChange={(value) => updateWhiteboardScroll({ sensitivity: value })} />
              </div>
            </SettingCard>
          </div>
        );
      }
      case 'appearance': {
        const themeModes = [
          { theme: 'light', label: t('الثيم الفاتح', 'Light theme') },
          { theme: 'dark', label: t('الثيم الداكن', 'Dark theme') },
        ] as const;
        const customizedThemeModes = themeModes
          .filter(({ theme }) => (
            settings.themeSurfaceColors[theme].background !== DEFAULT_SETTINGS.themeSurfaceColors[theme].background
            || settings.themeSurfaceColors[theme].surface !== DEFAULT_SETTINGS.themeSurfaceColors[theme].surface
          ))
          .map(({ theme }) => theme === 'light' ? t('الفاتح', 'Light') : t('الداكن', 'Dark'));
        const savedSelectedPalette = settings.themePaletteId
          ? [...THEME_PALETTE_CATALOG, ...settings.customThemePalettes].find((palette) => palette.id === settings.themePaletteId)
          : undefined;
        const activeThemePalette = settings.appliedThemePaletteSnapshot?.id === settings.themePaletteId
          ? settings.appliedThemePaletteSnapshot
          : savedSelectedPalette;
        const activeCustomPaletteWasEdited = Boolean(
          settings.appliedThemePaletteSnapshot
          && savedSelectedPalette
          && (settings.appliedThemePaletteSnapshot.mode !== savedSelectedPalette.mode
            || settings.appliedThemePaletteSnapshot.colors.some((color, index) => color !== savedSelectedPalette.colors[index])),
        );
        const themeColorSummary = [
          activeThemePalette ? `${t('الثيم المختار', 'Selected theme')}: ${t(activeThemePalette.nameAr, activeThemePalette.nameEn)}` : null,
          activeCustomPaletteWasEdited ? t('المجموعة المحفوظة عُدلت؛ النسخة الحالية لن تتغير حتى تضغط تطبيق.', 'The saved group was edited; the current version stays active until you choose Apply.') : null,
          customizedThemeModes.length ? `${t('ألوان معدلة', 'Customized colors')}: ${customizedThemeModes.join('، ')}` : null,
          !activeThemePalette && customizedThemeModes.length === 0 ? t('الألوان الافتراضية للوضعين', 'Default colors for both modes') : null,
        ].filter(Boolean).join(' · ');
        const wallpaperSummary = themeModes.map(({ theme }) => {
          const modeName = theme === 'light' ? t('الفاتح', 'Light') : t('الداكن', 'Dark');
          const wallpaperState = settingsApi.themeWallpaperUrls[theme]
            ? t('صورة مخصصة', 'Custom image')
            : t('الصورة الافتراضية', 'Default image');
          return `${modeName}: ${wallpaperState}`;
        }).join(' · ');
        const startupDefaultDesign = createDefaultStartupSplashDesign(settings.theme);
        const startupDesignCustomized = JSON.stringify(settings.startupSplashDesign) !== JSON.stringify(startupDefaultDesign);
        const startupSummary = [
          settingsApi.startupBackgroundUrl ? t('خلفية محلية', 'Local background image') : t('خلفية لونية', 'Color background'),
          settingsApi.startupPortraitUrl ? t('صورة شخصية مخصصة', 'Custom portrait') : t('الصورة الأصلية', 'Original portrait'),
          startupDesignCustomized ? t('تصميم مخصص', 'Custom design') : t('التصميم الافتراضي', 'Default design'),
        ].filter(Boolean).join(' · ');
        const startupEditorBackgroundUrl = startupBackgroundCleared
          ? null
          : startupBackgroundPreviewUrl ?? settingsApi.startupBackgroundUrl;
        const defaultPortraitUrl = `${import.meta.env.BASE_URL}branding/startup-main.jpg`;
        const startupEditorPortraitUrl = startupPortraitCleared
          ? defaultPortraitUrl
          : startupPortraitPreviewUrl ?? settingsApi.startupPortraitUrl ?? defaultPortraitUrl;
        return (
        <div className="space-y-3">
          <SettingCard id="theme" title="سمة الواجهة" description="تغيير ألوان الواجهة دون تغيير خلفية ملفات PDF.">
            <ChoiceButtons value={settings.themePreference} testPrefix="theme" onChange={(value) => updateSetting('themePreference', value as Settings['themePreference'])}
              options={[
                { value: 'dark', label: t('داكنة', 'Dark') },
                { value: 'light', label: t('فاتحة', 'Light') },
                { value: 'system', label: t('حسب الجهاز', 'System') },
              ]} />
          </SettingCard>
          <SettingCard id="theme-palette-gallery" title={t('معرض ثيمات الواجهة', 'Interface theme gallery')} collapsible persistExpanded
            description={t('عاين الألوان قبل تطبيقها. المجموعات المخصصة تُحفظ على هذا الجهاز، والخلفيات تبقى مستقلة. ألوان PDF والسبورة والحبر والتعليقات لا تتغير.', 'Preview before applying. Custom groups are saved on this device, wallpapers stay separate, and PDF pages, whiteboard paper, ink, and annotations are untouched.')}>
            {activeCustomPaletteWasEdited && (
              <p role="status" className="mb-3 rounded-lg border border-[hsl(var(--gold)/.35)] bg-[hsl(var(--gold)/.08)] px-3 py-2 text-xs text-foreground">
                {t('تم حفظ التعديلات على المجموعة. تظل ألوان الواجهة الحالية كما هي حتى تعاين المجموعة وتضغط «تطبيق».', 'Your edits are saved. The current interface colors remain unchanged until you preview and choose Apply.')}
              </p>
            )}
            <ThemePaletteGallery
              palettes={[...THEME_PALETTE_CATALOG, ...settings.customThemePalettes]}
              selectedId={settings.themePaletteId ?? ''}
              pendingEditedId={activeCustomPaletteWasEdited ? settings.themePaletteId : null}
              previewId={settingsApi.previewThemePaletteId}
              favoriteIds={settings.themePaletteFavoriteIds}
              onPreview={settingsApi.previewThemePalette}
              onApply={(id) => {
                settingsApi.applyThemePalette(id);
                markSaved();
              }}
              onToggleFavorite={(id) => updateSetting(
                'themePaletteFavoriteIds',
                toggleThemePaletteFavoriteIds(settings.themePaletteFavoriteIds, id),
              )}
              onSaveCustom={(nameAr, nameEn, colors) => {
                const id = `custom-${crypto.randomUUID()}`;
                const palette: ThemePaletteRecord = {
                  id,
                  nameAr,
                  nameEn,
                  category: 'modern',
                  colors: colors as unknown as ThemePaletteColors,
                  mode: themePaletteMode(colors[0]),
                  isCustom: true,
                };
                updateSetting('customThemePalettes', [...settings.customThemePalettes, palette]);
                markSaved();
              }}
              onEditCustom={(id, nameAr, nameEn, colors) => {
                const previousPalette = settings.customThemePalettes.find((palette) => palette.id === id);
                if (settings.themePaletteId === id && !settings.appliedThemePaletteSnapshot && previousPalette) {
                  updateSetting('appliedThemePaletteSnapshot', previousPalette);
                }
                updateSetting('customThemePalettes', settings.customThemePalettes.map((palette) => palette.id === id
                  ? {
                    ...palette,
                    nameAr,
                    nameEn,
                    colors: colors as unknown as ThemePaletteColors,
                    mode: themePaletteMode(colors[0]),
                  }
                  : palette));
                markSaved();
              }}
              onDeleteCustom={(id) => {
                if (settingsApi.previewThemePaletteId === id) settingsApi.previewThemePalette(null);
                updateSetting('customThemePalettes', settings.customThemePalettes.filter((palette) => palette.id !== id));
                updateSetting('themePaletteFavoriteIds', settings.themePaletteFavoriteIds.filter((favoriteId) => favoriteId !== id));
                if (settings.themePaletteId === id) updateSetting('themePaletteId', null);
                markSaved();
              }}
              t={t}
            />
            <div className="mt-4 space-y-3 border-t border-border/70 pt-4">
              <ToggleField
                testId="toggle-calculator-app-palette"
                label={t('استخدم ثيم الواجهة في الآلة الحاسبة', 'Use the app palette in the calculator')}
                description={t('تظل ثيمات الآلة الحاسبة الأربعة متاحة عند إيقاف هذا الخيار.', 'The calculator’s four existing themes remain available when this is off.')}
                checked={settings.calculatorFollowsThemePalette}
                onChange={(value) => updateSetting('calculatorFollowsThemePalette', value)}
              />
              {settings.themePaletteId && (
                <button type="button" data-testid="button-clear-theme-palette"
                  onClick={() => {
                    settingsApi.previewThemePalette(null);
                    updateSetting('themePaletteId', null);
                  }}
                  className="min-h-9 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-secondary">
                  {t('العودة إلى ألوان الواجهة السابقة', 'Return to the previous interface colors')}
                </button>
              )}
            </div>
          </SettingCard>
          <SettingCard id="theme-colors" title="ألوان الثيم" collapsible persistExpanded
            collapsedSummary={themeColorSummary}
            description="تتغير المعاينة فورًا، وتُحفظ الألوان محليًا لكل وضع.">
            <div className="grid gap-4 sm:grid-cols-2">
              {([
                { theme: 'light', label: 'الثيم الفاتح' },
                { theme: 'dark', label: 'الثيم الداكن' },
              ] as Array<{ theme: AppTheme; label: string }>).map(({ theme, label }) => (
                <section key={theme} data-testid={`theme-colors-${theme}`} className="space-y-2 rounded-xl border border-border/80 bg-background/40 p-3">
                  <h4 className="text-sm font-medium">{label}</h4>
                  <ThemeColorField label="لون الخلفية" value={settings.themeSurfaceColors[theme].background}
                    testId={`input-theme-background-${theme}`}
                    onChange={(background) => updateSetting('themeSurfaceColors', {
                      ...settings.themeSurfaceColors,
                      [theme]: { ...settings.themeSurfaceColors[theme], background },
                    })} />
                  <ThemeColorField label="لون اللوحات والبطاقات" value={settings.themeSurfaceColors[theme].surface}
                    testId={`input-theme-surface-${theme}`}
                    onChange={(surface) => updateSetting('themeSurfaceColors', {
                      ...settings.themeSurfaceColors,
                      [theme]: { ...settings.themeSurfaceColors[theme], surface },
                    })} />
                  <div className="rounded-lg border border-border/70 p-3" style={{
                    backgroundColor: settings.themeSurfaceColors[theme].background,
                    color: readableForeground(settings.themeSurfaceColors[theme].background),
                  }}>
                    <div className="rounded-lg border border-border/70 p-2" style={{
                      backgroundColor: settings.themeSurfaceColors[theme].surface,
                      color: readableForeground(settings.themeSurfaceColors[theme].surface),
                    }}>
                      <span className="text-xs font-semibold">Aa</span>
                      <span className="ms-2 text-xs">{t('معاينة تباين النص', 'Text contrast preview')}</span>
                    </div>
                  </div>
                </section>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
              <p className="max-w-2xl text-xs text-muted-foreground">
                يعيد ألوان الوضعين الفاتح والداكن ولون الواجهة إلى الافتراضي، دون حذف صور الخلفية أو مجموعات الألوان المحفوظة.
              </p>
              <button type="button" data-testid="button-reset-theme-colors" onClick={resetThemeColors}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-foreground hover:bg-secondary">
                <RotateCcw className="size-3.5" />استعادة الألوان الافتراضية
              </button>
            </div>
          </SettingCard>
          <SettingCard id="theme-wallpapers" title="صورة خلفية التطبيق" collapsible persistExpanded
            collapsedSummary={wallpaperSummary}
            description="تظهر خلف المكتبة والإعدادات فقط. لا تتغير صفحات PDF أو السبورة أو التعليقات. تُحفظ الصور على هذا الجهاز، بحد أقصى 6 ميجابايت للصورة.">
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                { theme: 'light', label: 'الثيم الفاتح' },
                { theme: 'dark', label: 'الثيم الداكن' },
              ] as Array<{ theme: AppTheme; label: string }>).map(({ theme, label }) => {
                const wallpaperUrl = settingsApi.themeWallpaperUrls[theme];
                const isSaving = wallpaperSaving === theme;
                return (
                  <ThemeWallpaperEditor key={theme} theme={theme} label={label} imageUrl={wallpaperUrl}
                    overlayOpacity={settings.themeWallpaperOverlay[theme]}
                    adjustments={settings.themeWallpaperAdjustments[theme]} saving={isSaving}
                    onUpload={(file) => void saveWallpaperFile(theme, file)}
                    onRemove={() => void removeWallpaper(theme)}
                    onApply={(opacity, adjustments) => {
                      updateSetting('themeWallpaperOverlay', { ...settings.themeWallpaperOverlay, [theme]: opacity });
                      updateSetting('themeWallpaperAdjustments', { ...settings.themeWallpaperAdjustments, [theme]: adjustments });
                      markSaved();
                    }} />
                );
              })}
            </div>
          </SettingCard>
          <SettingCard id="startup-branding" title={t('محرر شاشة البداية', 'Startup screen editor')}
            collapsible defaultExpanded={focusTarget === 'startup-branding'}
            persistExpanded={focusTarget !== 'startup-branding'} collapsedSummary={startupSummary}
            description={t('حرّر الخلفية والصورة والنصوص مستقلًا، وعاين النتيجة قبل حفظها محليًا. الصور لا تُرفع إلى الشبكة.', 'Edit the background, portrait, and text independently. Preview before saving locally; images are never uploaded.')}>
            <StartupScreenEditor
              design={settings.startupSplashDesign}
              defaultDesign={startupDefaultDesign}
              backgroundUrl={startupEditorBackgroundUrl}
              portraitUrl={startupEditorPortraitUrl}
              hasPendingImageChanges={Boolean(
                pendingStartupBackground || pendingStartupPortrait
                || startupBackgroundCleared || startupPortraitCleared,
              )}
              saving={startupSplashSaving}
              language={settings.language}
              onSave={(design) => void saveStartupSplashDraft(design)}
              onReset={resetStartupSplashDraft}
              onUploadBackground={(file) => void stageStartupImageFile(file, 'background')}
              onClearBackground={clearStartupBackgroundDraft}
              onUploadPortrait={(file) => void stageStartupImageFile(file, 'portrait')}
              onRestorePortrait={restoreStartupPortraitDraft}
            />
            <p className="mt-3 text-[11px] text-muted-foreground">
              {t('خلفية وصورة PNG أو JPG أو WebP حتى 6 ميجابايت لكل صورة. تبقى الملفات على هذا الجهاز فقط.', 'Background and portrait images may be PNG, JPG, or WebP up to 6 MB each. Files stay on this device.')}
            </p>
          </SettingCard>
          <SettingCard id="accent" title="لون الواجهة">
            <ChoiceButtons value={settings.accent} testPrefix="accent" onChange={(value) => updateSetting('accent', value as Settings['accent'])}
              options={[
                { value: 'petrol', label: t('بترولي', 'Petrol') },
                { value: 'blue', label: t('أزرق', 'Blue') },
                { value: 'gold', label: t('ذهبي', 'Gold') },
                { value: 'custom', label: t('مخصص', 'Custom') },
              ]} />
            {settings.accent === 'custom' && (
              <div className="mt-3 max-w-sm">
                <ThemeColorField label="لون التمييز المخصص" value={settings.customAccentColor}
                  testId="input-custom-theme-accent" onChange={(customAccentColor) => updateSetting('customAccentColor', customAccentColor)} />
              </div>
            )}
          </SettingCard>
          <SettingCard id="density" title="كثافة الواجهة">
            <ChoiceButtons value={settings.density} testPrefix="density" onChange={(value) => updateSetting('density', value as Settings['density'])}
              options={[{ value: 'comfortable', label: 'مريحة' }, { value: 'compact', label: 'مدمجة' }]} />
          </SettingCard>
          <SettingCard id="font-scale" title="حجم النص">
            <RangeField testId="slider-font-scale" label="حجم عناصر الواجهة" value={settings.fontScale} min={90} max={110} step={2} onChange={(v) => updateSetting('fontScale', v)} />
          </SettingCard>
        </div>
        );
      }
      case 'advice': return (
        <div className="space-y-3">
          <SettingCard id="advice-library" title={t('مكتبة النصائح', 'Advice library')} description={t('أضف النصوص والصور وصنّفها، وأنشئ مجموعات خاصة بطلابك. تبدأ المكتبة بـ50 نصيحة محفوظة محليًا ويمكنك تعديلها أو حذفها.', 'Manage text and image advice, categories, and teacher groups. The library starts with 50 locally stored tips you can edit or remove.')}>
            <button type="button" data-testid="button-manage-advice" onClick={() => navigate('/advice-library?from=%2Fsettings%3Fsection%3Dadvice')}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm text-primary-foreground hover:bg-primary/90">
              <WandSparkles className="size-4" />{t('فتح إدارة النصائح', 'Open advice manager')}
            </button>
          </SettingCard>
          <SettingCard id="inspiration-access" title={t('أماكن تشغيل لحظة إلهام', 'Inspiration Mode shortcuts')}
            description={t('اختصار نجمة مستقل يمكن نقله باللمس أو قلم TACT بعيدًا عن مساحة الكتابة.', 'A separate star shortcut that you can move by touch or pen away from writing areas.')}>
            <div className="space-y-3">
              <ToggleField testId="toggle-inspiration-floating-button" label={t('إظهار الزر العائم المستقل', 'Show the independent floating button')}
                checked={adviceSettings.floatingButtonEnabled} onChange={(value) => updateAdviceSettings({ floatingButtonEnabled: value })} />
              <RangeField testId="slider-inspiration-button-size" label={t('حجم أيقونة النجمة', 'Star icon size')} value={adviceSettings.floatingButtonSize} min={36} max={64} step={4}
                onChange={(value) => updateAdviceSettings({ floatingButtonSize: value })} suffix="px" />
              <RangeField testId="slider-inspiration-button-opacity" label={t('شفافية أيقونة النجمة', 'Star icon opacity')} value={adviceSettings.floatingButtonOpacity} min={25} max={100} step={5}
                onChange={(value) => updateAdviceSettings({ floatingButtonOpacity: value })} />
              <ToggleField testId="toggle-inspiration-long-press-label" label={t('إظهار اسم الأداة بالضغط المطول', 'Show the tool name on long press')}
                checked={adviceSettings.floatingButtonLongPressLabel} onChange={(value) => updateAdviceSettings({ floatingButtonLongPressLabel: value })} />
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" data-testid="button-inspiration-floating-bar-settings" onClick={() => setActiveSection('radial')}
                  className="min-h-10 rounded-lg border border-border px-3 text-sm hover:bg-secondary">
                  {t('تخصيص Floating Bar', 'Customize Floating Bar')}
                </button>
                <button type="button" data-testid="button-reset-inspiration-position" disabled={!adviceSettings.floatingButtonPosition}
                  onClick={() => updateAdviceSettings({ floatingButtonPosition: null })}
                  className="min-h-10 rounded-lg border border-border px-3 text-sm disabled:opacity-40 hover:bg-secondary">
                  {t('إعادة موضع الزر', 'Reset button position')}
                </button>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t('اسحب النجمة نفسها باللمس أو القلم؛ تُحفظ الإحداثيات بالنسبة إلى الشاشة وتعود بعد تشغيل التطبيق.', 'Drag the star itself by touch or pen. Its normalized screen position is saved and restored after restart.')}
              </p>
            </div>
          </SettingCard>
          <SettingCard id="advice-startup" title={t('نصيحة عند بدء التشغيل', 'Startup advice')} description={t('تظهر نصيحة متغيرة عند بدء الجلسة ويمكنك تحديد مدة ظهورها قبل أن تختفي تلقائيًا.', 'Show a changing tip on startup and choose how long it stays before hiding automatically.')}>
            <ToggleField testId="toggle-advice-startup" label={t('إظهار نصيحة عند بدء التشغيل', 'Show advice on startup')} checked={adviceSettings.showOnStartup} onChange={(value) => updateAdviceSettings({ showOnStartup: value })} />
            <SelectField testId="select-advice-startup-duration" label={t('إخفاء النصيحة بعد', 'Hide the tip after')} value={String(adviceSettings.startupNoticeDurationSeconds)}
              onChange={(value) => updateAdviceSettings({ startupNoticeDurationSeconds: Number(value) as AdviceDisplaySettings['startupNoticeDurationSeconds'] })}
              options={[
                { value: '30', label: t('30 ثانية', '30 seconds') },
                { value: '60', label: t('دقيقة واحدة', '1 minute') },
                { value: '90', label: t('دقيقة و30 ثانية', '1 minute 30 seconds') },
                { value: '120', label: t('دقيقتان', '2 minutes') },
                { value: '0', label: t('لا تختفِ تلقائيًا', 'Do not hide automatically') },
              ]} />
          </SettingCard>
          <SettingCard id="advice-animation" title={t('حركة بطاقة النصيحة', 'Advice card animation')} description={t('الحركة هادئة، ويُحترم إعداد تقليل الحركة في الجهاز حتى لو كانت الحركة مفعّلة هنا.', 'Motion stays subtle and the device Reduce Motion setting takes priority.')}>
            <div className="space-y-4">
              <ToggleField testId="toggle-advice-animation" label={t('تفعيل الحركة', 'Enable animation')} checked={adviceSettings.animationsEnabled} onChange={(value) => updateAdviceSettings({ animationsEnabled: value })} />
              <SelectField testId="select-advice-animation-style" label={t('نمط الانتقال', 'Transition style')} value={adviceSettings.animationStyle}
                onChange={(value) => updateAdviceSettings({ animationStyle: value as AdviceDisplaySettings['animationStyle'] })}
                options={[
                  { value: 'zoom-fade', label: t('تكبير وتلاشي خفيف', 'Soft zoom and fade') },
                  { value: 'fade', label: t('تلاشي', 'Fade') },
                  { value: 'slide', label: t('انزلاق ناعم', 'Soft slide') },
                ]} />
              <SelectField testId="select-advice-animation-speed" label={t('سرعة الحركة', 'Animation speed')} value={adviceSettings.animationSpeed}
                onChange={(value) => updateAdviceSettings({ animationSpeed: value as AdviceDisplaySettings['animationSpeed'] })}
                options={[
                  { value: 'slow', label: t('بطيئة', 'Slow') },
                  { value: 'normal', label: t('متوسطة', 'Normal') },
                  { value: 'fast', label: t('سريعة', 'Fast') },
                ]} />
            </div>
          </SettingCard>
          <SettingCard id="advice-student-display" title={t('عرض النصيحة للطلاب', 'Student presentation')}
            description={t('في العرض الكامل تختفي أدوات المكتبة والمفضلة، ويمكن إظهار أزرار التنقل باللمس.', 'Fullscreen presentation hides library and favorite controls; touch to show navigation.')}>
            <div className="space-y-4">
              <ToggleField testId="toggle-advice-controls-auto-hide" label={t('إخفاء أدوات التنقل تلقائيًا', 'Auto-hide navigation controls')}
                checked={adviceSettings.studentControlsAutoHide} onChange={(value) => updateAdviceSettings({ studentControlsAutoHide: value })} />
              <SelectField testId="select-advice-controls-hide-delay" label={t('مدة إخفاء الأدوات', 'Hide controls after')} value={String(adviceSettings.studentControlsHideDelay)}
                onChange={(value) => updateAdviceSettings({ studentControlsHideDelay: Number(value) as AdviceDisplaySettings['studentControlsHideDelay'] })}
                options={[
                  { value: '3', label: t('3 ثوانٍ', '3 seconds') },
                  { value: '4', label: t('4 ثوانٍ', '4 seconds') },
                  { value: '5', label: t('5 ثوانٍ', '5 seconds') },
                ]} />
              <RangeField testId="slider-advice-presentation-font-scale" label={t('حجم خط العرض', 'Presentation font size')}
                value={adviceSettings.presentationFontScale} min={70} max={160} step={5}
                onChange={(value) => updateAdviceSettings({ presentationFontScale: value })} />
            </div>
          </SettingCard>
        </div>
      );
      case 'library': return (
        <div className="space-y-3">
          <SettingCard id="library-density" title={t('كثافة بطاقات المكتبة', 'Library card density')} description={t('يتغير حجم أغلفة الكتب والمسافات بينها فقط، مع بقاء بقية واجهة التطبيق كما هي. الوضع المتوسط هو الافتراضي.', 'Changes book cover size and spacing only. The rest of the app keeps its own density. Medium is the default.')}>
            <ChoiceButtons<LibraryDensity>
              value={libraryDensity}
              testPrefix="library-density"
              onChange={setLibraryDensity}
              options={[
                { value: 'large', label: t('كبيرة', 'Large') },
                { value: 'medium', label: t('متوسطة', 'Medium') },
                { value: 'compact', label: t('مضغوطة', 'Compact') },
              ]}
            />
          </SettingCard>
          <SettingCard id="library-sort" title="ترتيب الملفات" description="يُستخدم هذا الاختيار في شاشة المكتبة، ويظل زر الترتيب السريع متاحًا هناك.">
            <SelectField testId="select-library-sort" label="الترتيب الافتراضي" value={librarySort} onChange={setLibrarySort} options={[
              { value: 'opened', label: 'آخر فتح' }, { value: 'updated', label: 'آخر تعديل' }, { value: 'created', label: 'تاريخ الإضافة' },
              { value: 'name', label: 'الاسم' }, { value: 'size', label: 'الحجم' },
            ]} />
          </SettingCard>
          <SettingCard id="library-import" title="الاستيراد والمجلدات" description="تتم إدارة ملفات PDF وإنشاء المجلدات من المكتبة، ولا تُرفع الملفات إلى أي خادم.">
            <button type="button" data-testid="button-settings-open-library" onClick={() => navigate('/')}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm text-primary-foreground hover:bg-primary/90"><BookOpen className="size-4" />فتح المكتبة والاستيراد</button>
          </SettingCard>
          <SettingCard id="sticker-library" title={t('مكتبة الملصقات', 'Sticker library')}
            description={t('أضف الصور كملصقات، ونظّمها في مجموعات، وأدر النسخ المحفوظة على هذا الجهاز.', 'Add images as stickers, organize them into groups, and manage copies stored on this device.')}>
            <button type="button" data-testid="button-settings-open-sticker-library" onClick={() => setStickerLibraryOpen(true)}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm text-primary-foreground hover:bg-primary/90">
              <Sticker className="size-4" />{t('إدارة مكتبة الملصقات', 'Manage sticker library')}
            </button>
          </SettingCard>
        </div>
      );
      case 'pdf': return (
        <div className="space-y-3">
          <SettingCard id="zoom" title="التكبير والملاءمة" description={docId ? 'يُحفظ التكبير في هذا المستند فقط.' : 'افتح PDF أولًا لتغيير تكبيره المحفوظ.'}>
            {viewState ? <>
              <RangeField testId="slider-document-zoom" label="التكبير" value={Math.round(viewState.zoom * 100)} min={25} max={400} step={5} onChange={(v) => updateView({ zoom: v / 100, fit: null })} />
              <div className="mt-3 flex gap-2">
                <button data-testid="button-fit-width" type="button" onClick={() => updateView({ fit: 'width' })} className={cn('rounded-lg border px-3 py-2 text-xs', viewState.fit === 'width' ? 'border-[hsl(var(--gold))] text-foreground' : 'border-border text-muted-foreground')}>ملاءمة العرض</button>
                <button data-testid="button-fit-page" type="button" onClick={() => updateView({ fit: 'page' })} className={cn('rounded-lg border px-3 py-2 text-xs', viewState.fit === 'page' ? 'border-[hsl(var(--gold))] text-foreground' : 'border-border text-muted-foreground')}>ملاءمة الصفحة</button>
              </div>
            </> : <p className="text-sm text-muted-foreground">لا يوجد مستند نشط. ارجع للمكتبة وافتح PDF ثم عُد لهذه الإعدادات.</p>}
          </SettingCard>
          <SettingCard id="continuous" title="اتجاه وطريقة تمرير PDF الافتراضيان"
            description="تؤثر هذه الاختيارات في المستندات الجديدة. المستند المفتوح يحتفظ بتخصيصه، ويمكن إعادته إلى افتراضيات التطبيق من زر «إعادة ضبط» في إعدادات الصفحة.">
            <div className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(220px,300px)] sm:items-center">
                <SelectField testId="select-default-page-scroll-direction"
                  label={t('اتجاه التمرير', 'Scroll direction')}
                  value={defaultPageSettings.scrollDirection}
                  onChange={(value) => updateDefaultPageSettings({ scrollDirection: value as PageSettings['scrollDirection'] })}
                  options={[
                    { value: 'vertical', label: t('رأسي', 'Vertical') },
                    { value: 'horizontal', label: t('أفقي', 'Horizontal'), disabled: isHorizontalPageScrollDisabled(defaultPageSettings.turnMode) },
                    { value: 'auto', label: t('تلقائي حسب شكل الصفحة', 'Automatic by page shape') },
                  ]} />
                <PageFlowPreview testId="preview-default-page-scroll-direction"
                  variant={defaultPageSettings.scrollDirection}
                  title={defaultPageSettings.scrollDirection === 'vertical'
                    ? t('صفحات فوق بعضها', 'Pages stacked vertically')
                    : defaultPageSettings.scrollDirection === 'horizontal'
                      ? t('صفحات بجوار بعضها', 'Pages side by side')
                      : t('يتكيف مع شكل الصفحة', 'Adapts to page shape')}
                  description={defaultPageSettings.scrollDirection === 'vertical'
                    ? t('تظهر الصفحة الحالية وبينها أجزاء من الصفحات التالية والسابقة.', 'The current page appears between parts of the previous and next pages.')
                    : defaultPageSettings.scrollDirection === 'horizontal'
                      ? t('تظهر الصفحات متتابعة أفقيًا.', 'Pages appear in a horizontal sequence.')
                      : t('يختار الاتجاه حسب أبعاد كل صفحة.', 'The direction follows each page’s dimensions.')} />
              </div>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(220px,300px)] sm:items-center">
                <SelectField testId="select-default-page-turn-mode"
                  label={t('طريقة تقليب الصفحات', 'Page turning mode')}
                  value={isAndroidTauri && defaultPageSettings.androidPdfBookMode ? 'book' : defaultPageSettings.turnMode}
                  onChange={(value) => value === 'book'
                    ? updateDefaultPageSettings({ androidPdfBookMode: true })
                    : updateDefaultPageSettings({
                      androidPdfBookMode: false,
                      turnMode: value as PageSettings['turnMode'],
                    })}
                  options={[
                    { value: 'continuous', label: t('تمرير متصل', 'Continuous') },
                    { value: 'single', label: t('صفحة واحدة', 'Single page') },
                    { value: 'page', label: t('صفحة بصفحة', 'Page by page') },
                    { value: 'spread', label: t('صفحتان متقابلتان', 'Two-page spread') },
                    ...(isAndroidTauri ? [{ value: 'book', label: t('تقليب كتاب واقعي', 'Realistic book curl') }] : []),
                  ]} />
                <PageFlowPreview testId="preview-default-page-turn-mode"
                  variant={isAndroidTauri && defaultPageSettings.androidPdfBookMode
                    ? 'book'
                    : defaultPageSettings.turnMode === 'continuous'
                      ? defaultPageSettings.scrollDirection
                      : defaultPageSettings.turnMode}
                  title={isAndroidTauri && defaultPageSettings.androidPdfBookMode
                    ? t('تقليب كتاب واقعي', 'Realistic book curl')
                    : defaultPageSettings.turnMode === 'continuous'
                    ? t('عرض متتابع', 'Continuous sequence')
                    : defaultPageSettings.turnMode === 'single'
                      ? t('صفحة واحدة', 'One page')
                      : defaultPageSettings.turnMode === 'page'
                        ? t('تنقل صفحة بصفحة', 'Step through pages')
                        : t('صفحتان متقابلتان', 'Two-page spread')}
                  description={isAndroidTauri && defaultPageSettings.androidPdfBookMode
                    ? t('تُسحب الورقة وتلتف مع إظهار الصفحة التالية من أسفلها.', 'The leaf curls under the finger and reveals the next page underneath.')
                    : defaultPageSettings.turnMode === 'continuous'
                    ? t('تبقى الصفحات المتجاورة ظاهرة في اتجاه التمرير المحدد.', 'Neighboring pages remain visible along the selected scroll direction.')
                    : defaultPageSettings.turnMode === 'single'
                      ? t('تظهر صفحة واحدة في مساحة العرض.', 'One page is shown in the viewing area.')
                      : defaultPageSettings.turnMode === 'page'
                        ? t('صفحة واحدة مع الانتقال للسابق أو التالي.', 'One page at a time, with previous and next navigation.')
                        : t('تظهر صفحتان متجاورتان ككتاب مفتوح.', 'Two neighboring pages appear as an open book.')} />
              </div>
              {defaultPageSettings.turnMode === 'spread' && <p role="note" className="rounded-lg border border-[hsl(var(--gold)/.4)] bg-[hsl(var(--gold)/.08)] p-3 text-xs leading-relaxed text-muted-foreground">
                {t('وضع الصفحتين يرتب الصفحات في صفوف رأسية، لذلك يتعطل التمرير الأفقي في هذا الوضع.', 'Two-page spread arranges pages in vertical rows, so horizontal scrolling is unavailable in this mode.')}
              </p>}
              <div className="flex items-center gap-2 rounded-lg border border-[hsl(var(--petrol)/.35)] bg-[hsl(var(--petrol)/.06)] p-3 text-xs text-muted-foreground">
                <Check className="size-4 shrink-0 text-[hsl(var(--petrol))]" />
                {t('تُحفظ الاختيارات تلقائيًا كافتراضيات للمستندات الجديدة.', 'Changes are saved automatically as defaults for new documents.')}
              </div>
            </div>
          </SettingCard>
          <SettingCard id="scroll-speed" title="سرعة التمرير" description={isAndroidTauri
            ? 'إعداد موحد لتمرير القلم واللمس وعجلة الماوس والريموت والتراكباد.'
            : 'إعداد موحد لقلم TACT في SCROLL وعجلة الماوس والريموت والتراكباد.'}>
            <ChoiceButtons value={scrollSettings.preset} testPrefix="scroll-preset" onChange={(value) => updateScroll({ preset: value as ScrollPreset })}
              options={[{ value: 'slow', label: 'بطيء' }, { value: 'normal', label: 'عادي' }, { value: 'fast', label: 'سريع' }, { value: 'turbo', label: 'توربو' }]} />
            <div className="mt-3 space-y-3">
              <RangeField testId="slider-scroll-sensitivity" label="الحساسية الإضافية" value={scrollSettings.sensitivity} min={50} max={200} step={5} onChange={(v) => updateScroll({ sensitivity: v })} />
              <ToggleField testId="toggle-scroll-smooth" label="تمرير ناعم" description="تدرج قصير دون انجراف طويل." checked={scrollSettings.smooth} onChange={(v) => updateScroll({ smooth: v })} />
              <ToggleField testId="toggle-scroll-acceleration" label="تسارع الإيماءة" description="السحبة السريعة تقطع صفحات أكثر، وتزداد السرعة مع تتابع السحبات؛ السحب البطيء يظل دقيقًا." checked={scrollSettings.acceleration} onChange={(v) => updateScroll({ acceleration: v })} />
            </div>
          </SettingCard>
        </div>
      );
      case 'ocr-translation': return (
        <div className="space-y-3">
          <SettingCard
            id="translator-site-url"
            title={t('رابط موقع الترجمة الخارجي', 'External translation website')}
            description={t('يبدأ الإعداد بـ Google Translate. يمكنك استبداله بموقع HTTPS عام؛ يُحفظ الرابط على هذا الجهاز فقط.', 'Google Translate is the default. You can replace it with a public HTTPS website; the URL is stored only on this device.')}
          >
            <div className="space-y-3">
              <label className="grid gap-1.5 text-sm">
                <span>{t('رابط الموقع', 'Website URL')}</span>
                <input
                  data-testid="input-translator-site-url"
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  dir="ltr"
                  aria-invalid={Boolean(translationSiteUrlError)}
                  value={translationSiteUrl}
                  onChange={(event) => {
                    setTranslationSiteUrl(event.target.value);
                    setTranslationSiteUrlError(null);
                  }}
                  placeholder={DEFAULT_TRANSLATION_SITE_URL}
                  className="min-h-10 w-full rounded-lg border border-input bg-background px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
              {translationSiteUrlError && (
                <p data-testid="text-translator-site-url-error" role="alert" className="text-xs text-destructive">
                  {t(...TRANSLATION_SITE_URL_ERROR_TEXT[translationSiteUrlError])}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" data-testid="button-save-translator-site-url" onClick={saveTranslationSiteUrl}
                  className="min-h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90">
                  {t('حفظ الرابط', 'Save URL')}
                </button>
                <button type="button" data-testid="button-reset-translator-site-url" onClick={restoreTranslationSiteUrl}
                  className="min-h-10 rounded-lg border border-border px-4 text-sm text-foreground hover:bg-secondary">
                  {t('استعادة Google Translate', 'Restore Google Translate')}
                </button>
              </div>
              <p className="rounded-lg border border-border bg-background/50 p-3 text-xs leading-relaxed text-muted-foreground">
                {t('يُرفض HTTP وعناوين الجهاز أو الشبكة المحلية. عند اختيار الترجمة يُنسخ النص فقط، ثم تفتحه بنفسك وتلصقه. يفتح الموقع داخل المتصفح الداخلي على Android وWindows، وفي علامة تبويب جديدة على الويب.', 'HTTP and device or local-network addresses are rejected. Choosing translation copies the text only; open the site and paste it yourself. It uses the in-app browser on Android and Windows, and a new tab on the web.')}
              </p>
            </div>
          </SettingCard>
          <ArabTermSettingsCard />
        </div>
      );
      case 'ai-assistants': return <AiAssistantSettingsPanel />;
      case 'annotation': return (
        <div className="space-y-3">
          <SettingCard id="smart-shape-recognition" title="إيماءات تحويل الرسم" description="يرسم المستخدم بحرية بالقلم أو الماوس، ثم يحوّل التطبيق الخط والأسهم والأشكال الواضحة عند التوقف لحظة قصيرة. يعمل في PDF والسبورة.">
            <div className="space-y-3">
              <ToggleField
                testId="toggle-smart-shape-recognition"
                label="التعرّف الذكي على الأشكال"
                description="مفعّل افتراضيًا. ارسم شكلًا بالقلم أو الماوس ثم اثبت لحظة؛ ارفع القلم أو حرّكه قبل انتهاء المهلة ليبقى الرسم حرًا."
                checked={smartShapeSettings.enabled}
                onChange={(enabled) => updateSmartShapeSettings({ enabled })}
              />
              {smartShapeSettings.enabled && (
                  <>
                    <SelectField
                      testId="select-smart-shape-sensitivity"
                      label="حساسية التعرف"
                      value={smartShapeSettings.sensitivity}
                      onChange={(sensitivity) => updateSmartShapeSettings({ sensitivity: sensitivity as SmartShapeSettings['sensitivity'] })}
                      options={[
                        { value: 'conservative', label: 'محافظ' },
                        { value: 'balanced', label: 'متوازن' },
                        { value: 'sensitive', label: 'حساس' },
                      ]}
                    />
                    <p className="text-xs text-muted-foreground">المتوازن هو الافتراضي. اختر «محافظ» لتقليل التحويلات الخاطئة أو «حساس» لقبول الأشكال ذات الفجوات الصغيرة.</p>
                    <RangeField
                      testId="slider-smart-shape-hold-delay"
                      label="الانتظار قبل تحويل الرسم"
                      value={smartShapeSettings.holdDelayMs}
                      min={0}
                      max={2000}
                      step={100}
                      suffix=" ms"
                      onChange={(holdDelayMs) => updateSmartShapeSettings({ holdDelayMs })}
                    />
                  </>
              )}
              {smartShapeSettings.enabled && (
                <p className="text-xs text-muted-foreground">تبدأ المهلة عند توقف القلم مع استمرار ملامسته للشاشة. رفع القلم أو الحركة قبل انتهائها يلغي التحويل ويُبقي الرسم حرًا. اختَر 0 للتحويل بمجرد توقف القلم.</p>
              )}
              <p className="text-xs text-muted-foreground">يتعرف على الخطوط والأسهم والدوائر والمستطيلات والمثلثات والنجوم والمضلعات والخطوط المتصلة للمجسمات مثل متوازي المستطيلات، وكذلك الحدود السحابية الواضحة. بعد التحويل يحدد الشكل تلقائيًا؛ ويمكن استعادة آخر تحويل إلى خط حر من زر الرجوع.</p>
            </div>
          </SettingCard>
          <SettingCard id="pen-presets" title="الأقلام المسبقة" description="تُحفظ على الجهاز، ويمكن لكل مستند الاحتفاظ بأداة ولون مستقلين.">
            <div className="space-y-2">
              {penPresets.map((preset, index) => (
                <div key={index} className="grid grid-cols-[auto_minmax(0,1fr)_minmax(7rem,0.8fr)] items-center gap-2 rounded-lg border border-border p-2">
                  <button type="button" data-testid={`button-active-pen-preset-${index}`} aria-pressed={activePenPreset === index} onClick={() => activatePenPreset(preset, index)}
                    className={cn('size-8 rounded-full border-2', activePenPreset === index ? 'border-[hsl(var(--gold))]' : 'border-border')} style={{ backgroundColor: preset.color }} aria-label={`القلم ${index + 1}`} />
                  <SelectField testId={`select-pen-brush-${index}`} label={`القلم ${index + 1}`} value={preset.brush} onChange={(brush) => setPenPresets((items) => items.map((item, i) => i === index ? { ...item, brush: brush as Brush } : item))}
                    options={[{ value: 'pen', label: 'قلم عادي' }, { value: 'pencil', label: 'رصاص' }, { value: 'marker', label: 'ماركر' }, { value: 'fountain', label: 'حبر' }]} />
                  <div className="flex items-center gap-2">
                    <input data-testid={`input-pen-color-${index}`} type="color" value={preset.color} onChange={(event) => updatePenPresetColor(index, event.target.value)}
                      className="size-9 cursor-pointer rounded-md border border-border bg-background p-1" aria-label={`لون القلم ${index + 1}`} />
                    <select data-testid={`select-pen-thickness-${index}`} value={preset.level} onChange={(event) => {
                      const level = Number(event.target.value);
                      setPenPresets((items) => items.map((item, i) => i === index
                        ? { ...item, level, width: BRUSH_WIDTHS[item.brush][level] }
                        : item));
                    }}
                      className="h-9 min-w-16 rounded-md border border-input bg-background px-2 text-xs" aria-label={`سماكة القلم ${index + 1}`}>
                      {[0, 1, 2, 3].map((level) => <option key={level} value={level}>{['رفيع', 'متوسط', 'عريض', 'سميك'][level]}</option>)}
                    </select>
                  </div>
                  <div className="col-span-full">
                    <ToolSizeControl value={preset.width ?? BRUSH_WIDTHS[preset.brush][preset.level]}
                      min={preset.brush === 'marker' ? 1 : 0.3} max={preset.brush === 'marker' ? 48 : 24}
                      onChange={(width) => {
                        const levels = BRUSH_WIDTHS[preset.brush];
                        const level = levels.reduce((best, candidate, candidateIndex, all) =>
                          Math.abs(candidate - width) < Math.abs(all[best]! - width) ? candidateIndex : best, 0);
                        setPenPresets((items) => items.map((item, i) => i === index ? { ...item, width, level } : item));
                      }}
                      testId={`range-pen-precise-width-${index}`} label={`سماكة القلم ${index + 1}`}
                      color={preset.color} compact />
                  </div>
                </div>
              ))}
            </div>
          </SettingCard>
          <SettingCard id="tool-defaults" title="إعدادات الأدوات للمستند" description={docId ? 'تؤثر على هذا المستند فقط ولا تمسح أي تعليق.' : 'افتح مستندًا لتعديل ألوانه وأدواته الافتراضية.'}>
            {toolPrefs ? <div className="space-y-3">
              <label className="flex items-center justify-between gap-4 text-sm">لون الحبر
                <input data-testid="input-document-ink" type="color" value={toolPrefs.ink} onChange={(event) => updateToolPrefs({ ink: event.target.value })} className="size-9 rounded border border-border bg-background p-1" />
              </label>
              <label className="flex items-center justify-between gap-4 text-sm">لون التظليل
                <input data-testid="input-document-highlight" type="color" value={toolPrefs.toolColors.highlight}
                  onChange={(event) => updateToolPrefs({ hl: event.target.value, toolColors: { ...toolPrefs.toolColors, highlight: event.target.value } })}
                  className="size-9 rounded border border-border bg-background p-1" />
              </label>
              <label className="flex items-center justify-between gap-4 text-sm">لون الأشكال
                <input data-testid="input-document-shape-color" type="color" value={toolPrefs.toolColors.shape}
                  onChange={(event) => updateToolPrefs({ toolColors: { ...toolPrefs.toolColors, shape: event.target.value } })}
                  className="size-9 rounded border border-border bg-background p-1" />
              </label>
              <label className="flex items-center justify-between gap-4 text-sm">لون النص
                <input data-testid="input-document-text-color" type="color" value={toolPrefs.toolColors.text}
                  onChange={(event) => updateToolPrefs({ toolColors: { ...toolPrefs.toolColors, text: event.target.value } })}
                  className="size-9 rounded border border-border bg-background p-1" />
              </label>
              <RangeField testId="slider-highlight-opacity" label="شفافية التظليل" value={toolPrefs.highlightOpacity} min={10} max={100} onChange={(v) => updateToolPrefs({ highlightOpacity: v })} />
              <ToolSizeControl value={toolPrefs.toolSizes.highlight} min={1} max={80}
                onChange={(highlight) => updateToolPrefs({ toolSizes: { ...toolPrefs.toolSizes, highlight } })}
                testId="document-highlight-size" label="سماكة الماركر الدقيقة" color={toolPrefs.toolColors.highlight} />
              <ToolSizeControl value={toolPrefs.toolSizes.eraser} min={2} max={128}
                onChange={(eraser) => updateToolPrefs({ toolSizes: { ...toolPrefs.toolSizes, eraser } })}
                testId="document-eraser-size" label="حجم الممحاة الدقيق" color={toolPrefs.ink} kind="eraser" />
              <ToolSizeControl value={toolPrefs.toolSizes.shape} min={0.25} max={24}
                onChange={(shape) => updateToolPrefs({ toolSizes: { ...toolPrefs.toolSizes, shape } })}
                testId="document-shape-size" label="سماكة الأشكال الدقيقة" color={toolPrefs.toolColors.shape} />
              <ToolSizeControl value={toolPrefs.toolSizes.text} min={6} max={96}
                onChange={(text) => updateToolPrefs({ toolSizes: { ...toolPrefs.toolSizes, text } })}
                testId="document-text-size" label="حجم النص الدقيق" color={toolPrefs.toolColors.text} />
              <SelectField testId="select-eraser-mode" label="نوع الممحاة الافتراضي" value={toolPrefs.eraserMode} onChange={(eraserMode) => updateToolPrefs({ eraserMode: eraserMode as EraserMode })}
                options={[{ value: 'stroke', label: 'مسح المسار' }, { value: 'area', label: 'مسح مساحة' }, { value: 'object', label: 'مسح عنصر' }]} />
              <SelectField testId="select-default-shape" label="الشكل الافتراضي" value={toolPrefs.shape} onChange={(shape) => updateToolPrefs({ shape: shape as ShapeTool })}
                options={[{ value: 'line', label: 'خط' }, { value: 'arrow', label: 'سهم' }, { value: 'rect', label: 'مستطيل' }, { value: 'circle', label: 'دائرة' }, { value: 'ellipse', label: 'شكل بيضاوي' }, { value: 'angle', label: 'زاوية' }, { value: 'triangle', label: 'مثلث' }, { value: 'polygon', label: 'مضلع' }]} />
            </div> : <p className="text-sm text-muted-foreground">هذه التفضيلات خاصة بكل مستند. افتح PDF لتعديلها.</p>}
          </SettingCard>
        </div>
      );
      case 'system-control-bar': return settingsSectionVisible('system-control-bar', settingsPlatformKind) ? (
        <div className="space-y-3">
          <SystemControlBarSettings />
        </div>
      ) : null;
      case 'clock': return (
        <div className="space-y-3">
          <StealthClockSettingsCard />
          <ExamClockSettingsCard />
        </div>
      );
      case 'radial':
      case 'toolbar-customize': {
        const toolbarTabNow: ToolbarTab = toolbarTab ?? (activeSection === 'toolbar-customize' || toolbar.style === 'smart-dock' ? 'dock' : 'layout');
        const radialPart = (() => {
        const isRadialToolbar = toolbar.style === 'matepad' || toolbar.style === 'classic';
        const availableRadialOrderTools = isRadialToolbar
          ? RADIAL_TOOL_CATALOG.filter((item) => !toolbarPresentation.radialOrder.includes(item.id))
          : [];
        const coreRadialTools = new Set<RadialToolItem>(['select', 'pen', 'highlight', 'eraser', 'shapes', 'text']);
        const selectedCoreRadialCount = toolbarPresentation.radialTools.filter((item) => coreRadialTools.has(item)).length;
        const activeToolbarOrder: Array<ToolbarItem | FloatingBarItem | RadialOrderItem> = toolbar.style === 'compact'
          ? toolbarPresentation.floatingBarOrder
          : isRadialToolbar ? toolbarPresentation.radialOrder : toolbarPresentation.order;
        const isFloatingBarSeparator = (item: ToolbarItem | FloatingBarItem | RadialOrderItem): item is FloatingBarSeparator =>
          FLOATING_BAR_SEPARATORS.includes(item as FloatingBarSeparator);
        const isRadialOrderSeparator = (item: ToolbarItem | FloatingBarItem | RadialOrderItem): item is RadialSeparator =>
          RADIAL_SEPARATORS.includes(item as RadialSeparator);
        const toolbarOrderLabels: Record<string, string> = {
          ...Object.fromEntries(MAIN_TOOLBAR_CATALOG.map((item) => [item.id, item.labelAr])),
          ...Object.fromEntries(RADIAL_TOOL_CATALOG.map((item) => [item.id, item.labelAr])),
          palette: 'الألوان السريعة',
          strokeWidth: 'سماكة القلم',
          select: 'تحديد',
          pen: 'القلم',
          highlight: 'قلم التظليل',
          eraser: 'الممحاة',
          shapes: 'الأشكال',
          text: 'النص',
          teacherTools: 'أدوات المعلم',
          undo: 'تراجع',
          redo: 'إعادة',
          ruler: 'المسطرة والمنقلة والفرجار',
          delete: 'حذف المحدد',
          viewControls: 'أدوات العرض والتنقل',
          'my-brushes': 'أقلامي وخطوطي',
          'pen-settings': 'إعدادات القلم',
          'scroll-settings': 'إعدادات سرعة التمرير',
          'sticker-library': 'مكتبة الملصقات',
          separator1: 'فاصل ١',
          separator2: 'فاصل ٢',
          separator3: 'فاصل ٣',
          radialSeparator1: 'فاصل راديال ١',
          radialSeparator2: 'فاصل راديال ٢',
          radialSeparator3: 'فاصل راديال ٣',
          laser: 'قلم الليزر',
        };
        const saveToolbarOrder = (order: Array<ToolbarItem | FloatingBarItem | RadialOrderItem>) => {
          if (toolbar.style === 'compact') updateToolbarPresentation({ floatingBarOrder: order as FloatingBarItem[] });
          else if (isRadialToolbar) updateToolbarPresentation({ radialOrder: order as RadialOrderItem[] });
          else updateToolbarPresentation({ order: order as ToolbarItem[] });
        };
        return (
        <div className="space-y-3">
          <TabOnly tab="layout" current={toolbarTabNow}>
          <SettingCard id="toolbar-layout" title="تخطيط الشريط" description="Smart Dock والراديال والشريط الأفقي تخطيطات منفصلة، ولكل منها موضعها وإعداداتها.">
            <ChoiceButtons value={toolbar.style} testPrefix="toolbar-style" onChange={(style) => updateToolbar({ style: style as ToolbarState['style'] })}
              options={[{ value: 'matepad', label: 'Radial Huawei' }, { value: 'classic', label: 'Radial مقسّم' }, { value: 'compact', label: 'Floating Bar' }, { value: 'smart-dock', label: 'Smart Dock' }]} />
          </SettingCard>
          </TabOnly>
          <TabOnly tab="layout" current={toolbarTabNow}>
          <SettingCard id="toolbar-icon-style" title="شكل أيقونات الأدوات" description="إعداد واحد مشترك: يغيّر أيقونات Floating Bar وHuawei Radial وSmart Dock معًا.">
            <SelectField testId="select-toolbar-icon-style" label="رسومات الأدوات"
              value={toolbarPresentation.floatingBarIconStyle}
              onChange={(style) => updateToolbarPresentation({ floatingBarIconStyle: style as ToolbarPresentation['floatingBarIconStyle'], radialIconStyle: style as ToolbarPresentation['radialIconStyle'] })}
              options={[{ value: 'modern3d', label: 'Modern 3D · أدوات واقعية' }, { value: 'classic', label: 'Classic · أيقونات خطية' }]} />
          </SettingCard>
          </TabOnly>
          <TabOnly tab="radial" current={toolbarTabNow}>
          {toolbar.style === 'compact' && <SettingCard id="floating-bar-settings" title="إعدادات Floating Bar" description="هذه الإعدادات تخص Floating Bar فقط، ولا تغيّر Huawei Radial أو Smart Dock.">
            <div className="space-y-4">
              <SelectField testId="select-floating-bar-icon-style" label="رسومات الأدوات"
                value={toolbarPresentation.floatingBarIconStyle}
                onChange={(floatingBarIconStyle) => updateToolbarPresentation({ floatingBarIconStyle: floatingBarIconStyle as ToolbarPresentation['floatingBarIconStyle'], radialIconStyle: floatingBarIconStyle as ToolbarPresentation['radialIconStyle'] })}
                options={[{ value: 'modern3d', label: 'Modern 3D · أدوات واقعية' }, { value: 'classic', label: 'Classic · أيقونات خطية' }]} />
              <SelectField testId="select-floating-bar-theme" label="مظهر الخلفية"
                value={toolbarPresentation.floatingBarTheme}
                onChange={(floatingBarTheme) => updateToolbarPresentation({ floatingBarTheme: floatingBarTheme as ToolbarPresentation['floatingBarTheme'] })}
                options={[{ value: 'light', label: 'فاتح' }, { value: 'dark', label: 'داكن' }]} />
              <RangeField testId="range-floating-bar-opacity" label="شفافية خلفية Floating Bar"
                value={toolbarPresentation.floatingBarOpacity} min={10} max={100}
                onChange={(floatingBarOpacity) => updateToolbarPresentation({ floatingBarOpacity })} />
              <RangeField testId="range-floating-bar-icon-size" label="حجم أيقونات Floating Bar"
                value={toolbarPresentation.iconSizes.dock} min={12} max={32} suffix=" px"
                onChange={(dock) => updateToolbarPresentation({ iconSizes: { ...toolbarPresentation.iconSizes, dock } })} />
              <RangeField testId="range-floating-bar-visible-count" label="الأدوات الظاهرة قبل السحب"
                value={toolbarPresentation.barVisibleCount} min={3} max={12} suffix=" أدوات"
                onChange={(barVisibleCount) => updateToolbarPresentation({ barVisibleCount })} />
            </div>
          </SettingCard>}
          </TabOnly>
          <TabOnly tab="layout" current={toolbarTabNow}>
          <SettingCard id="toolbar-opacity" title="حجم الأشرطة وشفافيتها وموضعها">
            <div className="space-y-4">
              {toolbar.style !== 'compact' && <SelectField testId="select-radial-icon-style" label={t('مظهر أيقونات Huawei Radial', 'Huawei radial icon style')}
                value={toolbarPresentation.radialIconStyle}
                onChange={(radialIconStyle) => updateToolbarPresentation({ radialIconStyle: radialIconStyle as ToolbarPresentation['radialIconStyle'], floatingBarIconStyle: radialIconStyle as ToolbarPresentation['floatingBarIconStyle'] })}
                options={[{ value: 'classic', label: 'Classic' }, { value: 'modern3d', label: 'Modern 3D' }]} />}
              {toolbar.style === 'matepad' && <SelectField testId="select-matepad-arc-layout" label={t('شكل أقواس Huawei Radial', 'Huawei radial arc layout')}
                value={toolbarPresentation.matepadArcLayout}
                onChange={(matepadArcLayout) => updateToolbarPresentation({ matepadArcLayout: matepadArcLayout as ToolbarPresentation['matepadArcLayout'] })}
                options={[
                  { value: 'stacked', label: t('قوسان متتابعان', 'Stacked arcs') },
                  { value: 'opposed', label: t('قوس يمين وقوس يسار', 'Opposing arcs') },
                ]} />}
              {toolbar.style === 'matepad' && <SelectField testId="select-matepad-arc-pin-mode"
                label={t('طي الأقواس أو تثبيتها', 'Collapse or pin arcs')}
                value={toolbarPresentation.matepadArcPinMode}
                onChange={(matepadArcPinMode) => updateToolbarPresentation({
                  matepadArcPinMode: matepadArcPinMode as ToolbarPresentation['matepadArcPinMode'],
                })}
                options={[
                  { value: 'automatic', label: t('تلقائي', 'Automatic') },
                  { value: 'one', label: t('تثبيت قوس واحد', 'Pin one arc') },
                  { value: 'both', label: t('تثبيت القوسين', 'Pin both arcs') },
                ]} />}
              {toolbar.style !== 'compact' && <RangeField testId="input-toolbar-opacity" label="شفافية الخلفية" value={toolbarPresentation.opacity} min={0} max={100} onChange={(v) => updateToolbarPresentation({ opacity: v })} />}
              {toolbar.style !== 'compact' && <div className="grid gap-3 rounded-xl border border-border p-3 md:grid-cols-2">
                <RangeField testId="range-matepad-icon-size" label="حجم أيقونات الاختصارات والقوسين" value={toolbarPresentation.iconSizes.matepad} min={12} max={32} suffix=" px"
                  onChange={(matepad) => updateToolbarPresentation({ iconSizes: { ...toolbarPresentation.iconSizes, matepad } })} />
                <RangeField testId="range-matepad-icon-spacing" label="المسافة بين أيقونات Huawei Radial" value={toolbarPresentation.matepadIconSpacing} min={80} max={150} step={5} suffix="%"
                  onChange={(matepadIconSpacing) => updateToolbarPresentation({ matepadIconSpacing })} />
                {toolbar.style === 'matepad' && <>
                  <RangeField testId="range-matepad-tool-arc-offset-x" label="موضع قوس الأدوات أفقيًا"
                    value={toolbarPresentation.matepadToolArcOffsetX} min={-70} max={70} suffix=" px"
                    onChange={(matepadToolArcOffsetX) => updateToolbarPresentation({ matepadToolArcOffsetX })} />
                  <RangeField testId="range-matepad-tool-arc-offset-y" label="موضع قوس الأدوات رأسيًا"
                    value={toolbarPresentation.matepadToolArcOffsetY} min={-70} max={70} suffix=" px"
                    onChange={(matepadToolArcOffsetY) => updateToolbarPresentation({ matepadToolArcOffsetY })} />
                  <RangeField testId="range-matepad-fixed-arc-offset-x" label="موضع القوس الثاني أفقيًا"
                    value={toolbarPresentation.matepadFixedArcOffsetX} min={-70} max={70} suffix=" px"
                    onChange={(matepadFixedArcOffsetX) => updateToolbarPresentation({ matepadFixedArcOffsetX })} />
                  <RangeField testId="range-matepad-fixed-arc-offset-y" label="موضع القوس الثاني رأسيًا"
                    value={toolbarPresentation.matepadFixedArcOffsetY} min={-70} max={70} suffix=" px"
                    onChange={(matepadFixedArcOffsetY) => updateToolbarPresentation({ matepadFixedArcOffsetY })} />
                </>}
                <RangeField testId="range-matepad-radial-size" label="حجم Huawei Radial وهو مفتوح" value={toolbarPresentation.matepadRadialSize} min={144} max={420} suffix=" px"
                  onChange={(matepadRadialSize) => updateToolbarPresentation({ matepadRadialSize })} />
                <RangeField testId="range-matepad-radial-closed-size" label="حجم Huawei Radial وهو مطوي" value={toolbarPresentation.matepadRadialClosedSize} min={64} max={120} suffix=" px"
                  onChange={(matepadRadialClosedSize) => updateToolbarPresentation({ matepadRadialClosedSize })} />
                <RangeField testId="range-classic-radial-icon-size" label="أيقونات الراديال المقسّم" value={toolbarPresentation.iconSizes.radial} min={12} max={32} suffix=" px"
                  onChange={(radial) => updateToolbarPresentation({ iconSizes: { ...toolbarPresentation.iconSizes, radial } })} />
                <RangeField testId="range-floating-bar-icon-size" label="أيقونات Floating Bar" value={toolbarPresentation.iconSizes.dock} min={12} max={32} suffix=" px"
                  onChange={(dock) => updateToolbarPresentation({ iconSizes: { ...toolbarPresentation.iconSizes, dock } })} />
                <p className="self-center text-xs leading-relaxed text-muted-foreground">حجم كل تخطيط مستقل ومحفوظ، بينما يحتفظ Smart Dock بحجمه الخاص في إعداداته.</p>
              </div>}
              {toolbar.style !== 'compact' && <p data-testid="help-matepad-icon-spacing" className="text-xs leading-relaxed text-muted-foreground">
                ارفع النسبة لتباعد الألوان وأيقونة WRITE/SCROLL والأدوات؛ وخفّضها لتقريبها. التغيير خاص بـ Huawei Radial ولا يغيّر Smart Dock أو الراديال المقسّم.
              </p>}
              {toolbar.style === 'matepad' && <p className="text-xs leading-relaxed text-muted-foreground">
                حجم الأيقونة يطبق على الاختصارات السريعة والقوسين معًا؛ تظل دوائر الألوان السريعة أصغر.
              </p>}
              {toolbar.style === 'matepad' && <p data-testid="help-matepad-arc-position" className="text-xs leading-relaxed text-muted-foreground">
                اضبط موضع قوس الأدوات وقوس الأزرار كلًّا على حدة؛ يظل مركز الراديال ثابتًا، وتبقى إزاحة كل قوس محفوظة. السحب داخل قوس الأدوات يظل للتنقل بين الأدوات المخفية.
              </p>}
              <p className="text-xs text-muted-foreground">المقاسات الجاهزة بداية سريعة؛ حرّك المنزلق لتحديد الحجم بالبكسل بدقة.</p>
              <ChoiceButtons value={toolbar.style === 'classic'
                ? toolbarPresentation.classicRadialSize <= 280 ? 'small' : toolbarPresentation.classicRadialSize <= 380 ? 'medium' : 'large'
                : toolbarPresentation.size} testPrefix="toolbar-size" onChange={(value) => {
                const size = value as ToolbarPresentation['size'];
                updateToolbarPresentation({ size, classicRadialSize: size === 'small' ? 260 : size === 'medium' ? 320 : 440 });
              }}
                options={[{ value: 'small', label: 'صغير' }, { value: 'medium', label: 'متوسط' }, { value: 'large', label: 'كبير' }]} />
              {toolbar.style !== 'compact' && <div className="rounded-xl border border-[hsl(var(--petrol)/0.35)] bg-[hsl(var(--petrol)/0.05)] p-3">
                <RangeField testId="input-classic-radial-size" label="الحجم الدقيق للراديال المقسّم"
                  value={toolbarPresentation.classicRadialSize} min={220} max={480} step={1} suffix=" px"
                  onChange={(classicRadialSize) => updateToolbarPresentation({ classicRadialSize })} />
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">حرك المؤشر لاختيار أي حجم من 220 إلى 480 بكسل. يتقلص تلقائيًا إذا كانت الشاشة أصغر.</p>
              </div>}
              <SelectField testId="select-toolbar-dock" label="موضع التثبيت" value={toolbar.dock} onChange={(dock) => updateToolbar({ dock: dock as ToolbarState['dock'] })}
                options={[{ value: 'top', label: 'أعلى' }, { value: 'bottom', label: 'أسفل' }, { value: 'left', label: 'يسار' }, { value: 'right', label: 'يمين' }, { value: 'float', label: 'عائم حر' }]} />
              <ToggleField testId="toggle-toolbar-lock" label="قفل الموضع" checked={toolbarPresentation.locked} onChange={(v) => updateToolbarPresentation({ locked: v })} />
              {toolbar.style !== 'compact' && <ToggleField testId="toggle-toolbar-autoclose" label="إغلاق القائمة بعد اختيار أداة" checked={toolbarPresentation.autoClose} onChange={(v) => updateToolbarPresentation({ autoClose: v })} />}
              <ToggleField testId="toggle-toolbar-collapsed" label="ابدأ مطويًا"
                checked={toolbar.collapsed && (toolbar.style !== 'compact' || toolbar.dock === 'float')}
                onChange={(v) => updateToolbar(v
                  ? { collapsed: true, ...(toolbar.style === 'compact' ? { dock: 'float' as const } : {}) }
                  : { collapsed: false })} />
              <ToggleField testId="toggle-toolbar-visible" label="إظهار الشريط" checked={!toolbar.hidden} onChange={(v) => updateToolbar({ hidden: !v })} />
              {toolbar.style === 'compact' && <>
                <ToggleField testId="toggle-floating-bar-auto-collapse" label="طي Floating Bar بعد اختيار أداة" checked={toolbarPresentation.floatingBarAutoCollapse}
                  onChange={(v) => updateToolbarPresentation({ floatingBarAutoCollapse: v })} />
                {toolbarPresentation.floatingBarAutoCollapse && <RangeField testId="input-floating-bar-auto-collapse-delay" label="مهلة الطي التلقائي"
                  value={toolbarPresentation.floatingBarAutoCollapseDelay} min={300} max={3000} step={100} suffix=" ms"
                  onChange={(floatingBarAutoCollapseDelay) => updateToolbarPresentation({ floatingBarAutoCollapseDelay })} />}
              </>}
              {toolbar.style !== 'compact' && <SelectField testId="select-toolbar-theme" label="مظهر الشريط" value={toolbarPresentation.theme} onChange={(theme) => updateToolbarPresentation({ theme: theme as ToolbarPresentation['theme'] })}
                options={[{ value: 'auto', label: 'تلقائي (مثل مظهر التطبيق)' }, { value: 'light', label: 'فاتح' }, { value: 'dark', label: 'داكن' }]} />
              }
              {toolbar.style !== 'compact' && <SelectField testId="select-toolbar-animation" label="سرعة الحركة" value={toolbarPresentation.animationSpeed} onChange={(animationSpeed) => updateToolbarPresentation({ animationSpeed: animationSpeed as ToolbarPresentation['animationSpeed'] })}
                options={[{ value: 'fast', label: 'سريعة' }, { value: 'normal', label: 'عادية' }, { value: 'slow', label: 'هادئة' }]} />
              }
            </div>
          </SettingCard>
          </TabOnly>
          <TabOnly tab="layout" current={toolbarTabNow}>
          <SettingCard id="system-control-bar-shortcut" title={t('تبحث عن System Control Bar؟', 'Looking for System Control Bar?')}
            description={t('إعداداته لها قسم مستقل في القائمة الجانبية لتسهيل الوصول إليها.', 'Its settings have a separate section in the sidebar for quick access.')}>
            <button type="button" data-testid="button-open-system-control-bar-settings"
              onClick={() => setActiveSection('system-control-bar')}
              className="min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              {t('فتح إعدادات شريط النظام', 'Open System Control Bar settings')}
            </button>
          </SettingCard>
          </TabOnly>
          <TabOnly tab="radial" current={toolbarTabNow}>
          {toolbar.style === 'matepad' && <SettingCard id="matepad-arc-items" title="أدوات كل قوس في Huawei Radial"
            description="اختر أيقونات القوس الأول والثاني بصورة مستقلة.">
            <MatepadArcItemsSettings
              toolArcItems={toolbarPresentation.matepadToolArcItems}
              fixedArcItems={toolbarPresentation.matepadFixedArcItems}
              onToolArcItems={(matepadToolArcItems) => updateToolbarPresentation({ matepadToolArcItems })}
              onFixedArcItems={(matepadFixedArcItems) => updateToolbarPresentation({ matepadFixedArcItems })}
            />
          </SettingCard>}
          {toolbar.style === 'matepad' && <SettingCard id="matepad-arc-animation" title="حركة فتح أقواس Huawei Radial"
            description="اختر حركة واحدة للقوسين، مع معاينة سريعة لكل اختيار.">
            <MatepadArcAnimationPicker value={toolbarPresentation.matepadArcOpenAnimation}
              onChange={(matepadArcOpenAnimation) => updateToolbarPresentation({ matepadArcOpenAnimation })} />
          </SettingCard>}
          {toolbar.style === 'matepad' && <SettingCard id="closed-radial-items" title="اختصارات Huawei Radial عند الحافة" description="اختر ورتّب الاختصارات التي تظهر عند اللمسة الأولى قرب الحافة؛ وتختفي عند فتح القوسين.">
            <ClosedRadialItemsControl
              items={toolbarPresentation.closedRadialItems}
              onChange={(closedRadialItems) => updateToolbarPresentation({ closedRadialItems })}
            />
          </SettingCard>}
          </TabOnly>
          <TabOnly tab="radial" current={toolbarTabNow}>
          {toolbar.style !== 'smart-dock' && <SettingCard id="toolbar-order" title="ترتيب الأدوات وإظهارها"
            description={toolbar.style === 'compact'
              ? 'رتّب أدوات Floating Bar وأضف فواصل مستقلة؛ لن يتغير ترتيب الراديال.'
              : isRadialToolbar ? 'رتّب أدوات الراديال وأضف فواصل مستقلة؛ لن يتغير ترتيب Floating Bar.' : undefined}>
            <div className="space-y-2">
              {(toolbar.style === 'compact' || isRadialToolbar) && <>
                <div className="flex flex-wrap gap-2">
                  {toolbar.style === 'compact' ? <>
                    <button type="button" data-testid="button-floating-bar-restore-tools"
                      onClick={() => updateToolbarPresentation({ barTools: [...DEFAULT_TOOLBAR_PRESENTATION.barTools] })}
                      className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-secondary/70">
                      استعادة أدوات Floating Bar المخفية
                    </button>
                    <button type="button" data-testid="button-add-floating-bar-separator"
                      disabled={!FLOATING_BAR_SEPARATORS.some((item) => !toolbarPresentation.floatingBarOrder.includes(item))}
                      onClick={() => {
                        const nextSeparator = FLOATING_BAR_SEPARATORS.find((item) => !toolbarPresentation.floatingBarOrder.includes(item));
                        if (nextSeparator) updateToolbarPresentation({ floatingBarOrder: [...toolbarPresentation.floatingBarOrder, nextSeparator] });
                      }}
                      className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-secondary/70 disabled:opacity-40">
                      + إضافة فاصل
                    </button>
                  </> : <button type="button" data-testid="button-add-radial-separator"
                    disabled={!RADIAL_SEPARATORS.some((item) => !toolbarPresentation.radialOrder.includes(item))}
                    onClick={() => {
                      const nextSeparator = RADIAL_SEPARATORS.find((item) => !toolbarPresentation.radialOrder.includes(item));
                      if (nextSeparator) updateToolbarPresentation({ radialOrder: [...toolbarPresentation.radialOrder, nextSeparator] });
                    }}
                    className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-secondary/70 disabled:opacity-40">
                    + إضافة فاصل للراديال
                  </button>}
                </div>
              </>}
              {isRadialToolbar && availableRadialOrderTools.length > 0 && <div className="rounded-lg border border-dashed border-border p-3">
                <h4 className="mb-2 text-xs font-semibold text-muted-foreground">اختصارات متاحة للراديال</h4>
                <div className="flex flex-wrap gap-2">
                  {availableRadialOrderTools.map((item) => (
                    <button key={item.id} type="button" data-testid={`button-add-radial-action-${item.id}`}
                      onClick={() => updateToolbarPresentation({ radialOrder: [...toolbarPresentation.radialOrder, item.id] })}
                      className="rounded-lg border border-border px-3 py-2 text-xs hover:border-[hsl(var(--petrol))] hover:bg-secondary">
                      + {item.labelAr}
                    </button>
                  ))}
                </div>
              </div>}
              {activeToolbarOrder.map((tool, index) => (
                <div key={tool} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2">
                  <span className="min-w-0 flex-1 text-sm">{toolbarOrderLabels[tool]}</span>
                  <button type="button" data-testid={`toolbar-order-up-${tool}`} disabled={index === 0} onClick={() => {
                    const order = [...activeToolbarOrder]; [order[index - 1], order[index]] = [order[index]!, order[index - 1]!];
                    saveToolbarOrder(order);
                  }} className="size-8 rounded border border-border text-xs disabled:opacity-30" aria-label="تحريك لأعلى">↑</button>
                  <button type="button" data-testid={`toolbar-order-down-${tool}`} disabled={index === activeToolbarOrder.length - 1} onClick={() => {
                    const order = [...activeToolbarOrder]; [order[index + 1], order[index]] = [order[index + 1]!, order[index]!];
                    saveToolbarOrder(order);
                  }} className="size-8 rounded border border-border text-xs disabled:opacity-30" aria-label="تحريك لأسفل">↓</button>
                  {tool === 'palette' || tool === 'strokeWidth' ? (
                    <span className="text-xs text-muted-foreground">ثابت</span>
                  ) : isFloatingBarSeparator(tool) ? (
                    <button type="button" data-testid={`button-remove-floating-bar-${tool}`}
                      onClick={() => updateToolbarPresentation({ floatingBarOrder: toolbarPresentation.floatingBarOrder.filter((item) => item !== tool) })}
                      className="rounded border border-border px-2 py-1 text-xs hover:bg-secondary/70">
                      حذف الفاصل
                    </button>
                  ) : isRadialOrderSeparator(tool) ? (
                    <button type="button" data-testid={`button-remove-${tool}`}
                      onClick={() => updateToolbarPresentation({ radialOrder: toolbarPresentation.radialOrder.filter((item) => item !== tool) })}
                      className="rounded border border-border px-2 py-1 text-xs hover:bg-secondary/70">
                      حذف الفاصل
                    </button>
                  ) : <>
                    {isRadialToolbar && toolbar.style !== 'matepad' && <ToggleField testId={`toggle-radial-tool-${tool}`} label="إظهار في الراديال"
                      checked={toolbarPresentation.radialTools.includes(tool as RadialToolItem)}
                      disabled={coreRadialTools.has(tool as RadialToolItem)
                        && toolbarPresentation.radialTools.includes(tool as RadialToolItem)
                        && selectedCoreRadialCount <= 3}
                      onChange={(v) => updateToolbarPresentation({ radialTools: v
                        ? [...toolbarPresentation.radialTools, tool as RadialToolItem]
                        : toolbarPresentation.radialTools.filter((item) => item !== tool) })} />}
                    {toolbar.style === 'compact' && <ToggleField testId={`toggle-bar-tool-${tool}`} label="إظهار في Floating Bar"
                      checked={toolbarPresentation.barTools.includes(tool as FloatingBarTool)}
                      onChange={(v) => updateToolbarPresentation({ barTools: v
                        ? [...toolbarPresentation.barTools, tool as FloatingBarTool]
                        : toolbarPresentation.barTools.filter((item) => item !== tool) })} />}
                  </>}
                </div>
              ))}
            </div>
          </SettingCard>}
          </TabOnly>
        </div>
      );
        })();
        const dockPart = (() => {
        const smartVertical = smartDock.edge === 'left' || smartDock.edge === 'right';
        const availableSmartItems = SMART_DOCK_CATALOG.filter((item) => !smartDock.items.includes(item.id));
        const smartEntryName = (entry: SmartDockEntry) => entry === 'separator'
          ? 'فاصل' : entry === 'group' ? 'بداية مجموعة' : SMART_DOCK_CATALOG.find((item) => item.id === entry)?.ar ?? entry;
        const dropSmartEntry = (event: React.DragEvent<HTMLDivElement>, index: number) => {
          event.preventDefault();
          const data = event.dataTransfer.getData('text/plain');
          if (data.startsWith('current:')) {
            moveSmartDockEntry(Number(data.slice('current:'.length)), index);
          } else if (data.startsWith('available:')) {
            const id = data.slice('available:'.length) as SmartDockEntry;
            if (id === 'separator' || id === 'group' || SMART_DOCK_CATALOG.some((item) => item.id === id)) {
              setSmartDock((current) => {
                if (id !== 'separator' && id !== 'group' && current.items.includes(id)) return current;
                const items = [...current.items];
                items.splice(index, 0, id);
                return normalizeSmartDock({ ...current, items });
              });
              markSaved();
            }
          }
          setDragSmartIndex(null);
        };
        return (
          <div className="space-y-3">
            <SettingCard id="smart-dock-docking" title="موضع Smart Dock وشكله" description="الشريط طبقة عائمة لا تحجز مساحة من صفحة PDF. يتحول تلقائيًا إلى صف أو عمود حسب الحافة.">
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <SelectField testId="select-smart-dock-edge" label="حافة التثبيت" value={smartDock.edge}
                    onChange={(edge) => updateSmartDock({ edge: edge as SmartDockConfig['edge'] })}
                    options={[{ value: 'top', label: 'أعلى الشاشة' }, { value: 'bottom', label: 'أسفل الشاشة' }, { value: 'left', label: 'اليسار' }, { value: 'right', label: 'اليمين' }]} />
                  <SelectField testId="select-smart-dock-state" label="حالة الشريط" value={smartDock.state}
                    onChange={(state) => updateSmartDock({ state: state as SmartDockConfig['state'] })}
                    options={[{ value: 'expanded', label: 'موسع' }, { value: 'compact', label: 'مدمج' }, { value: 'collapsed', label: 'مقبض مطوي' }]} />
                  <SelectField testId="select-smart-dock-size" label="حجم الشريط" value={smartDock.size}
                    onChange={(size) => updateSmartDock({ size: size as SmartDockConfig['size'] })}
                    options={[{ value: 'small', label: 'صغير' }, { value: 'medium', label: 'متوسط' }, { value: 'large', label: 'كبير' }]} />
                  <ToggleField testId="toggle-smart-dock-auto-hide" label="العودة للوضع المدمج بعد اختيار أداة" checked={smartDock.autoHide}
                    onChange={(autoHide) => updateSmartDock({ autoHide })} />
                  <ToggleField testId="toggle-smart-dock-lock" label="قفل موضع الشريط" checked={smartDock.locked}
                    onChange={(locked) => updateSmartDock({ locked })} />
                </div>
                <RangeField testId="range-smart-dock-opacity" label="شفافية الخلفية" value={smartDock.opacity} min={0} max={100} onChange={(opacity) => updateSmartDock({ opacity })} />
                <RangeField testId="range-smart-dock-spacing" label="المسافة بين الأدوات" value={smartDock.spacing} min={0} max={12} suffix=" px" onChange={(spacing) => updateSmartDock({ spacing })} />
                <RangeField testId="range-smart-dock-icon-size" label="حجم أيقونات Smart Dock" value={smartDock.iconSize} min={12} max={32} suffix=" px" onChange={(iconSize) => updateSmartDock({ iconSize })} />
                <div className="flex flex-wrap gap-2">
                  {(['top', 'bottom', 'left', 'right'] as const).map((edge) => (
                    <button key={edge} type="button" data-testid={`button-smart-dock-edge-${edge}`} aria-pressed={smartDock.edge === edge}
                      onClick={() => updateSmartDock({ edge })} className={cn('rounded-lg border border-border px-3 py-2 text-xs hover:bg-secondary', smartDock.edge === edge && 'border-[hsl(var(--gold))] bg-[hsl(var(--petrol)/.16)] text-foreground')}>
                      {({ top: 'تثبيت أعلى', bottom: 'تثبيت أسفل', left: 'تثبيت يسار', right: 'تثبيت يمين' })[edge]}
                    </button>
                  ))}
                </div>
              </div>
            </SettingCard>
            <SettingCard id="smart-dock-tools" title="إدارة الأدوات والمعاينة" description="اسحب العناصر لإعادة ترتيبها، أو استخدم الأسهم لتحريكها بدقة. تبقى أدوات الراديال محفوظة كما هي.">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">التغييرات تُحفظ تلقائيًا على هذا الجهاز، ولا تغيّر تخطيط Huawei أو إعدادات الاختصارات.</p>
                  {!isAndroidTauri && (
                    <button type="button" data-testid="button-smart-dock-shortcuts" onClick={() => setActiveSection('shortcuts')}
                      className="rounded-lg border border-border px-3 py-2 text-xs hover:bg-secondary">تخصيص الاختصارات</button>
                  )}
                </div>
                <div className="rounded-xl border border-border bg-secondary p-4">
                  <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground"><span>معاينة مباشرة</span><span>{smartDock.edge === 'top' || smartDock.edge === 'bottom' ? 'أفقي' : 'رأسي'} · {smartDock.opacity}%</span></div>
                  <div data-testid="smart-dock-live-preview" data-toolbar-theme={toolbarPresentation.theme === 'auto' ? (typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light') : toolbarPresentation.theme} data-edge={smartDock.edge} className={cn('dock-preview mx-auto flex max-h-56 max-w-full items-center justify-center overflow-auto rounded-xl border p-2', smartVertical ? 'w-fit flex-col' : 'w-fit flex-row flex-wrap')}
                    style={{ opacity: smartDock.opacity / 100, gap: `${Math.max(1, smartDock.spacing)}px` }}>
                    {smartDock.state === 'collapsed' ? <span className="rounded-full bg-[hsl(var(--gold)/.7)] px-5 py-1 text-[10px] text-background">مقبض إظهار</span> : smartDock.items.map((entry, index) => {
                      if (entry === 'separator' || entry === 'group') return <span key={`${entry}-preview-${index}`} aria-hidden className={cn('shrink-0 bg-[hsl(var(--gold)/.7)]', smartVertical ? 'h-px w-5' : 'h-5 w-px')} />;
                      const metadata = SMART_DOCK_CATALOG.find((item) => item.id === entry);
                      if (!metadata) return null;
                      return <span key={`${entry}-preview-${index}`} className="dock-preview-item grid shrink-0 place-items-center rounded-md border px-1 text-[9px]"
                        style={{ width: smartDock.iconSize + 12, height: smartDock.iconSize + 9 }}>{metadata.ar.split(/[ /]/)[0]}</span>;
                    })}
                  </div>
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <div data-testid="smart-dock-current-list"
                    onPointerMove={(event) => {
                      const drag = smartPointerDragRef.current;
                      if (!drag || event.pointerId !== drag.pointerId) return;
                      const rows = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-smart-row]'));
                      let target = drag.index;
                      rows.forEach((row, i) => { const r = row.getBoundingClientRect(); if (event.clientY >= r.top && event.clientY <= r.bottom) target = i; });
                      if (target !== drag.index) { moveSmartDockEntry(drag.index, target); drag.index = target; setDragSmartIndex(target); }
                    }}
                    onPointerUp={() => { smartPointerDragRef.current = null; setSmartPointerDrag(false); setDragSmartIndex(null); }}
                    onPointerCancel={() => { smartPointerDragRef.current = null; setSmartPointerDrag(false); setDragSmartIndex(null); }}
                    onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropSmartEntry(event, smartDock.items.length)}
                    className="space-y-2 rounded-xl border border-border bg-background/40 p-3">
                    <h3 className="text-sm font-semibold">على الشريط · {smartDock.items.length}</h3>
                    {smartDock.items.length === 0 && <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">الشريط فارغ. أضف أدوات من القائمة المجاورة.</p>}
                    {smartDock.items.map((entry, index) => (
                      <div key={`${entry}-${index}`} draggable={!smartPointerDrag} data-smart-row data-testid={`smart-dock-current-${index}`}
                        onDragStart={(event) => { setDragSmartIndex(index); event.dataTransfer.setData('text/plain', `current:${index}`); event.dataTransfer.effectAllowed = 'move'; }}
                        onDragEnd={() => setDragSmartIndex(null)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropSmartEntry(event, index)}
                        className={cn('flex min-h-10 items-center gap-2 rounded-lg border border-border bg-card px-2', dragSmartIndex === index && 'opacity-50')}>
                        <span aria-hidden data-testid={`smart-dock-handle-${index}`} style={{ touchAction: 'none' }} className="grid size-9 shrink-0 cursor-grab place-items-center text-muted-foreground"
                          onPointerDown={(event) => {
                            if (event.pointerType === 'mouse') return;
                            event.preventDefault();
                            smartPointerDragRef.current = { index, pointerId: event.pointerId };
                            setSmartPointerDrag(true); setDragSmartIndex(index);
                            event.currentTarget.closest<HTMLElement>('[data-testid="smart-dock-current-list"]')?.setPointerCapture(event.pointerId);
                          }}>⠿</span>
                        <span className="min-w-0 flex-1 truncate text-xs">{smartEntryName(entry)}</span>
                        <button type="button" data-testid={`button-smart-dock-up-${index}`} aria-label="تحريك للأعلى" disabled={index === 0}
                          onClick={() => moveSmartDockEntry(index, index - 1)} className="size-7 rounded border border-border text-xs disabled:opacity-30">↑</button>
                        <button type="button" data-testid={`button-smart-dock-down-${index}`} aria-label="تحريك للأسفل" disabled={index === smartDock.items.length - 1}
                          onClick={() => moveSmartDockEntry(index, index + 1)} className="size-7 rounded border border-border text-xs disabled:opacity-30">↓</button>
                        <button type="button" data-testid={`button-smart-dock-remove-${index}`} aria-label={`إزالة ${smartEntryName(entry)}`} onClick={() => removeSmartDockEntry(index)}
                          className="size-7 rounded border border-border text-sm text-muted-foreground hover:text-destructive">×</button>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 rounded-xl border border-border bg-background/40 p-3">
                    <h3 className="text-sm font-semibold">متاح للإضافة · {availableSmartItems.length + 2}</h3>
                    <div className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2">
                      {availableSmartItems.map((item) => (
                        <button key={item.id} type="button" draggable data-testid={`button-smart-dock-add-${item.id}`}
                          onDragStart={(event) => { event.dataTransfer.setData('text/plain', `available:${item.id}`); event.dataTransfer.effectAllowed = 'copy'; }}
                          onClick={() => addSmartDockEntry(item.id)} className="flex min-h-10 items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 text-start text-xs hover:border-[hsl(var(--petrol))] hover:bg-secondary">
                          <span>{item.ar}</span><span aria-hidden className="text-[hsl(var(--gold))]">+</span>
                        </button>
                      ))}
                      {(['separator', 'group'] as const).map((entry) => (
                        <button key={entry} type="button" data-testid={`button-smart-dock-add-${entry}`} draggable
                          onDragStart={(event) => event.dataTransfer.setData('text/plain', `available:${entry}`)}
                          onClick={() => addSmartDockEntry(entry)} className="flex min-h-10 items-center justify-between gap-2 rounded-lg border border-dashed border-border px-2.5 text-start text-xs hover:bg-secondary">
                          <span>{smartEntryName(entry)}</span><span aria-hidden className="text-[hsl(var(--gold))]">+</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <button type="button" data-testid="button-smart-dock-reset-arrangement" onClick={() => updateSmartDock({ items: [...DEFAULT_SMART_DOCK.items] })}
                    className="rounded-lg border border-border px-3 py-2 text-xs hover:bg-secondary">استعادة الترتيب الافتراضي</button>
                  <button type="button" data-testid="button-open-radial-tools-settings" onClick={() => setToolbarTab('radial')}
                    className="rounded-lg bg-secondary px-3 py-2 text-xs hover:bg-secondary/80">تخصيص Huawei والراديال</button>
                </div>
              </div>
            </SettingCard>
          </div>
        );
        })();
        return (
          <div className="space-y-3">
            <div role="tablist" data-testid="toolbar-section-tabs" className="flex flex-wrap gap-2">
              {([['layout', 'التخطيط والمظهر'], ['radial', 'Radial وFloating Bar'], ['dock', 'Smart Dock']] as Array<[ToolbarTab, string]>).map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={toolbarTabNow === id} data-testid={`toolbar-tab-${id}`} onClick={() => setToolbarTab(id)}
                  className={cn('min-h-10 rounded-lg border px-4 text-sm', toolbarTabNow === id ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.15)] font-medium' : 'border-border hover:bg-secondary')}>{label}</button>
              ))}
            </div>
            {toolbarTabNow === 'dock' ? dockPart : radialPart}
          </div>
        );
      }
      case 'tact': return (
        <div className="space-y-3" data-testid="pen-settings-dialog">
          <SettingCard id="input-device-profile" title="النظام وملف تعريف جهاز الإدخال" description={isAndroidTauri
            ? 'يعرض Android ملفات تعريف التابلت واللمس فقط. اختيار الملف لا يغيّر نظام التشغيل ولا يفعّل قدرات غير مرسلة.'
            : 'يحدد ملف الجهاز تفضيلك فقط؛ لا يغيّر نظام التشغيل ولا يفعّل قدرات لم يرسلها الجهاز.'}>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/50 px-3 py-2 text-sm">
                <span>النظام المكتشف</span>
                <span className="font-medium" data-testid="text-detected-input-platform">
                  {detectedInputRuntime.platform === 'android' ? 'Android'
                    : detectedInputRuntime.platform === 'windows' ? 'Windows'
                      : detectedInputRuntime.platform === 'macos' ? 'macOS'
                        : detectedInputRuntime.platform === 'linux' ? 'Linux' : 'غير معروف'}
                  {' · '}{detectedInputRuntime.runtime === 'tauri' ? 'تطبيق Tauri' : 'متصفح'}
                </span>
              </div>
              <label className="grid gap-1.5 text-sm">
                <span>ملف الجهاز المستخدم</span>
                <select
                  data-testid="select-input-device-profile"
                  value={effectiveInputDeviceProfile}
                  onChange={(event) => {
                    const next = normalizeInputDeviceProfile(event.target.value);
                    setInputDeviceProfile(next);
                    writeJSON(INPUT_DEVICE_PROFILE_KEY, next);
                    window.dispatchEvent(new Event('aew:input-device-profile-change'));
                    markSaved();
                  }}
                  className="min-h-10 rounded-lg border border-border bg-background px-3 text-foreground"
                >
                  {availableInputProfiles.map((profile) => <option key={profile.value} value={profile.value}>{profile.label}</option>)}
                </select>
              </label>
              <div className="rounded-lg border border-border bg-background/50 p-3 text-xs leading-relaxed">
                <p>{isAndroidTauri
                  ? 'يظهر هنا قلم Huawei وملفات اللمس فقط. إعدادات أجهزة Windows لا تُعرض أو تُستخدم في نسخة Android.'
                  : 'نوع الإدخال الحقيقي يأتي من Pointer Events. قد يظهر TACT كفأرة إذا لم يعرّف Windows القلم كـ pen؛ اختيار TACT هنا لا يغيّر هذا النوع ولا يحاكي الضغط.'}</p>
                <p className="mt-2 text-muted-foreground">
                  {devicePressureInputReports[effectiveInputDeviceProfile]?.pen?.status === 'variable' ? 'رُصد ضغط متغير فعلي لهذا الملف.' : 'لم يُرصد ضغط متغير لهذا الملف؛ سيبقى السمك يدويًا وثابتًا.'}
                  {' · '}{devicePressureInputReports[effectiveInputDeviceProfile]?.pen?.tiltObserved ? 'رُصد ميل قلم في حدث فعلي.' : 'لم يُرصد ميل قلم فعلي لهذا الملف.'}
                  {' · '}{devicePressureInputReports[effectiveInputDeviceProfile]?.pen?.hoverObserved ? 'رُصد تحويم قلم.' : 'لم يُرصد تحويم قلم لهذا الملف.'}
                </p>
                <p className="mt-2 text-muted-foreground">رفض راحة اليد مسؤولية النظام/الجهاز؛ لا يضيف التطبيق محاكاة له. اختبار الجهاز الحقيقي مطلوب لتأكيد كل قدرة.</p>
              </div>
            </div>
          </SettingCard>
          {(isAndroidTauri || isWindowsTauri) && (
            <>
              {isAndroidTauri && (
                <SettingCard id="android-finger-writing" title={t('القلم فقط أو القلم واللمس', 'Pen only or pen and touch')} description={t('يتحكم زر Android العائم في السماح بكتابة الإصبع؛ وضع التمرير/الكتابة العام لا يغيّر توجيه القلم أو الإصبع.', 'The Android floating control enables finger writing; the general scroll/write mode does not change pen or finger routing.')}>
                  <ToggleField
                    testId="toggle-android-finger-writing"
                    label={androidInputPreferences.fingerWritingEnabled ? t('القلم واللمس يكتبان', 'Pen and touch write') : t('القلم فقط، والإصبع للتصفح', 'Pen writes, finger navigates')}
                    description={androidInputPreferences.fingerWritingEnabled
                      ? t('يسمح بكتابة الإصبع بلمسة واحدة مع استمرار كتابة القلم. تظل إيماءات إصبعين للتمرير والتكبير، وتُحجب لمسة الإصبع أثناء تماس القلم لتقليل اللمسات غير المقصودة.', 'Allows one-finger writing while keeping pen input. Two-finger gestures still scroll and zoom; finger contact is suppressed while the pen is touching the screen.')
                      : t('القلم يكتب دائمًا، والإصبع يمرّر بلمسة واحدة ويستخدم إصبعين للتكبير والتحريك. تفعيل الخيار يسمح بكتابة الإصبع.', 'The pen always writes. One finger scrolls, and two fingers zoom or pan. Enable this option to write with a finger.')}
                    checked={androidInputPreferences.fingerWritingEnabled}
                    onChange={(checked) => updateAndroidInputPreferences({ fingerWritingEnabled: checked })}
                  />
                </SettingCard>
              )}
              <SettingCard
                id="screen-touch-gestures"
                title={t('اختصارات نقرات الشاشة', 'Screen tap shortcuts')}
                description={isAndroidTauri
                  ? t('على Android، اختر إجراءات نقر ثابت بإصبع أو إصبعين أو ثلاثة؛ السحب والتكبير بإصبعين يظلان كما هما.', 'On Android, assign stationary taps with one, two, or three fingers; scrolling and two-finger pinch zoom remain unchanged.')
                  : t('على شاشة لمس Windows فقط؛ كل الإيماءات متوقفة افتراضيًا، والماوس والقلم لا يتأثران.', 'For Windows touchscreens only; all gestures start disabled, and mouse and pen are unaffected.')}
              >
                <div className="space-y-3">
                  {([
                    {
                      id: 'oneFingerDoubleTap',
                      label: t('نقرتان بإصبع واحد', 'One-finger double tap'),
                      hint: isAndroidTauri
                        ? t('مطفأ افتراضيًا؛ لا يعمل أثناء تفعيل كتابة الإصبع.', 'Off by default; suppressed whenever finger writing is enabled.')
                        : t('في Windows يعمل في وضع SCROLL فقط حتى لا يترك نقاط كتابة.', 'On Windows, works only in SCROLL mode to avoid leaving ink dots.'),
                    },
                    {
                      id: 'oneFingerTripleTap',
                      label: t('ثلاث نقرات بإصبع واحد', 'One-finger triple tap'),
                      hint: isAndroidTauri
                        ? t('مطفأ افتراضيًا؛ لا يعمل أثناء تفعيل كتابة الإصبع.', 'Off by default; suppressed whenever finger writing is enabled.')
                        : t('في Windows يعمل في وضع SCROLL فقط حتى لا يترك نقاط كتابة.', 'On Windows, works only in SCROLL mode to avoid leaving ink dots.'),
                    },
                    {
                      id: 'twoFingerTap',
                      label: t('نقرة بإصبعين', 'Two-finger tap'),
                      hint: t('مطفأ افتراضيًا؛ تُحتسب النقرة الثابتة فقط، ولا تشمل السحب أو التكبير.', 'Off by default; only stationary taps count, not scrolling or zooming.'),
                    },
                    {
                      id: 'twoFingerDoubleTap',
                      label: t('نقرتان بإصبعين', 'Two-finger double tap'),
                      hint: t('الافتراضي: تراجع', 'Default: Undo'),
                    },
                    {
                      id: 'twoFingerTripleTap',
                      label: t('ثلاث نقرات بإصبعين', 'Two-finger triple tap'),
                      hint: t('الافتراضي: إعادة', 'Default: Redo'),
                    },
                    {
                      id: 'threeFingerTap',
                      label: t('نقرة بثلاثة أصابع', 'Three-finger tap'),
                      hint: t('الافتراضي: ملاءمة الصفحة', 'Default: Fit page'),
                    },
                    {
                      id: 'threeFingerDoubleTap',
                      label: t('نقرتان بثلاثة أصابع', 'Three-finger double tap'),
                      hint: t('مطفأ افتراضيًا؛ قد يلتقط Android إيماءات الأصابع الثلاثة.', 'Off by default; Android may intercept three-finger gestures.'),
                    },
                    {
                      id: 'threeFingerTripleTap',
                      label: t('ثلاث نقرات بثلاثة أصابع', 'Three-finger triple tap'),
                      hint: t('مطفأ افتراضيًا؛ قد يلتقط Android إيماءات الأصابع الثلاثة.', 'Off by default; Android may intercept three-finger gestures.'),
                    },
                  ] as const).map((gesture) => {
                    const binding = screenTouchGestureSettings[gesture.id];
                    return (
                      <div key={gesture.id} className="space-y-2 rounded-lg border border-border bg-background/50 p-3">
                        <ToggleField
                          testId={`toggle-screen-touch-${gesture.id}`}
                          label={gesture.label}
                          description={gesture.hint}
                          checked={binding.enabled}
                          onChange={(enabled) => updateScreenTouchGestures({
                            [gesture.id]: { enabled },
                          })}
                        />
                        <label className="grid gap-1.5 text-sm">
                          <span>{t('الإجراء', 'Action')}</span>
                          <select
                            data-testid={`select-screen-touch-${gesture.id}-action`}
                            value={binding.action}
                            disabled={!binding.enabled}
                            onChange={(event) => updateScreenTouchGestures({
                              [gesture.id]: { action: event.target.value as AndroidInputPreferences['multiTouchGestures'][typeof gesture.id]['action'] },
                            })}
                            className="min-h-10 rounded-lg border border-border bg-background px-3 text-foreground disabled:opacity-50"
                          >
                            {SCREEN_TOUCH_GESTURE_ACTIONS.map((action) => (
                              <option key={action.id} value={action.id}>{t(action.ar, action.en)}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                    );
                  })}
                  <label className="grid gap-2 text-xs">
                    <span className="flex justify-between">
                      <span>{t('الفاصل الأقصى بين مجموعات النقر', 'Maximum interval between tap groups')}</span>
                      <span className="font-mono-num">{screenTouchGestureSettings.tapIntervalMs} ms</span>
                    </span>
                    <input
                      data-testid="slider-android-multitouch-tap-interval"
                      type="range" min={220} max={500} step={20}
                      value={screenTouchGestureSettings.tapIntervalMs}
                      onChange={(event) => updateScreenTouchGestures({
                        tapIntervalMs: Number(event.target.value),
                      })}
                      className="w-full accent-[hsl(var(--petrol))]"
                    />
                  </label>
                  <p className="rounded-lg border border-border bg-background/50 p-3 text-xs leading-relaxed text-muted-foreground">
                    {isAndroidTauri
                      ? t('تُحفظ اختصارات اللمس على Android فقط. عند تفعيل النقر المزدوج والثلاثي معًا، ينتظر التطبيق قليلًا للتمييز بينهما.', 'Touch shortcuts are saved on this Android device. When double and triple taps are enabled together, the app waits briefly to distinguish them.')
                      : t('تُحفظ إعدادات Windows منفصلة. قد يعترض Windows إيماءات ثلاثة أصابع؛ يعتمد تشغيلها على وصول اللمسات إلى التطبيق.', 'Windows settings are stored separately. Windows may intercept three-finger gestures before they reach the app.')}
                  </p>
                </div>
              </SettingCard>
              {isAndroidTauri && (
                <SettingCard
                  id="android-pen-long-press"
                  title={t('الضغط المطوّل بطرف القلم', 'Pen-tip long press')}
                  description={t('اختصار مستقل للقلم، بإجراء مختلف عن الضغط المطوّل بالإصبع.', 'An independent pen shortcut with its own action, separate from finger long press.')}
                >
                  <div className="space-y-3">
                    <ToggleField
                      testId="toggle-android-pen-long-press"
                      label={t('تفعيل اختصار القلم', 'Enable pen shortcut')}
                      description={t('في وضع التمرير ينفّذ الإجراء المحدد؛ وفي وضع الكتابة تعمل أدوات التبديل المؤقتة فقط.', 'In scroll mode, runs the selected action; in write mode, only temporary tool actions apply.')}
                      checked={tactInputShortcutSettings.longPress.enabled}
                      onChange={(enabled) => {
                        setTactInputShortcutSettings({
                          ...tactInputShortcutSettings,
                          longPress: { ...tactInputShortcutSettings.longPress, enabled },
                        });
                        markSaved();
                      }}
                    />
                    <label className="grid gap-1.5 text-sm">
                      <span>{t('إجراء الضغط المطوّل بالقلم', 'Pen long-press action')}</span>
                      <select
                        data-testid="select-android-pen-long-press-action"
                        value={tactInputShortcutSettings.longPress.action}
                        onChange={(event) => {
                          setTactInputShortcutSettings({
                            ...tactInputShortcutSettings,
                            longPress: {
                              ...tactInputShortcutSettings.longPress,
                              action: event.target.value as typeof tactInputShortcutSettings.longPress.action,
                            },
                          });
                          markSaved();
                        }}
                        disabled={!tactInputShortcutSettings.longPress.enabled}
                        className="min-h-10 rounded-lg border border-border bg-background px-3 text-foreground disabled:opacity-50"
                      >
                        {TACT_GESTURE_ACTIONS.map((action) => <option key={action.id} value={action.id}>{t(action.ar, action.en)}</option>)}
                      </select>
                    </label>
                    <label className="grid gap-2 text-xs">
                      <span className="flex justify-between">
                        <span>{t('مدة الضغط المطوّل للقلم والإصبع', 'Pen and finger hold duration')}</span>
                        <span className="font-mono-num">{tactInputShortcutSettings.longPressMs} ms</span>
                      </span>
                      <input
                        data-testid="slider-android-long-press-duration"
                        type="range"
                        min={300}
                        max={2000}
                        step={50}
                        value={tactInputShortcutSettings.longPressMs}
                        onChange={(event) => {
                          setTactInputShortcutSettings({
                            ...tactInputShortcutSettings,
                            longPressMs: Number(event.target.value),
                          });
                          markSaved();
                        }}
                        className="w-full accent-[hsl(var(--petrol))]"
                      />
                    </label>
                    <p className="rounded-lg border border-border bg-background/50 p-3 text-xs leading-relaxed text-muted-foreground">
                      {t('إجراء القلم محفوظ مستقلًا عن إجراء الإصبع. المدة واحدة للمصدرين؛ وفي وضع الكتابة لا يعمل بالضغط المطوّل إلا الممحاة أو تبديل الأداة المؤقت.', 'The pen action is stored separately from the finger action. Both share one duration; in write mode, only the eraser or temporary tool-switch actions run on hold.')}
                    </p>
                  </div>
                </SettingCard>
              )}
              {isAndroidTauri && (
                <SettingCard id="android-pen-shortcut" title={t('اختصار النقر المزدوج بطرف القلم', 'Pen-tip double-tap shortcut')} description={t('يُستخدم فقط إذا وصلت أحداث القلم إلى التطبيق كـ stylus؛ لا يعتمد على زر جانبي أو واجهة Huawei خاصة.', 'Works only when the device reports stylus input; it does not rely on a side button or private Huawei API.')}>
                <div className="space-y-3">
                  <ToggleField
                    testId="toggle-android-pen-double-tap"
                    label={t('تفعيل الاختصار', 'Enable shortcut')}
                    description={t('عند تفعيله، تُؤجّل النقرة القصيرة حتى يتضح هل هي نقرة مفردة أم مزدوجة؛ حركة الكتابة تبدأ فور تجاوز حد الحركة.', 'A short tap waits briefly to distinguish a single tap from a double tap. Writing starts when movement exceeds the stroke threshold.')}
                    checked={androidInputPreferences.penDoubleTap.enabled}
                    onChange={(enabled) => updateAndroidInputPreferences({ penDoubleTap: { enabled } })}
                  />
                  <label className="grid gap-1.5 text-sm">
                    <span>{t('الإجراء عند النقر المزدوج', 'Action on double tap')}</span>
                    <select
                      data-testid="select-android-pen-double-tap-action"
                      value={androidInputPreferences.penDoubleTap.action}
                      onChange={(event) => updateAndroidInputPreferences({
                        penDoubleTap: { action: event.target.value as AndroidInputPreferences['penDoubleTap']['action'] },
                      })}
                      disabled={!androidInputPreferences.penDoubleTap.enabled}
                      className="min-h-10 rounded-lg border border-border bg-background px-3 text-foreground disabled:opacity-50"
                    >
                      {TACT_GESTURE_ACTIONS.map((action) => <option key={action.id} value={action.id}>{t(action.ar, action.en)}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-2 text-xs">
                    <span className="flex justify-between">
                      <span>{t('الفاصل الأقصى بين النقرتين', 'Maximum interval between taps')}</span>
                      <span className="font-mono-num">{androidInputPreferences.penDoubleTap.windowMs} ms</span>
                    </span>
                    <input
                      data-testid="slider-android-pen-double-tap-window"
                      type="range" min={180} max={500} step={20}
                      value={androidInputPreferences.penDoubleTap.windowMs}
                      disabled={!androidInputPreferences.penDoubleTap.enabled}
                      onChange={(event) => updateAndroidInputPreferences({ penDoubleTap: { windowMs: Number(event.target.value) } })}
                      className="w-full accent-[hsl(var(--petrol))] disabled:opacity-50"
                    />
                  </label>
                  <p data-testid="warning-pen-double-tap-arabic-dots" className="rounded-lg border border-[hsl(var(--gold)/0.5)] bg-[hsl(var(--gold)/0.08)] p-3 text-xs leading-relaxed text-foreground">
                    {t('تحذير: نقطتان سريعتان متتاليتان (مثل نقطتي ت ي ث ن ق ة) قد تُحسبان نقرة مزدوجة. الاختصار صارم: نقرتان قصيرتان جدًا في نفس الموضع تقريبًا. اتركه متوقفًا إذا كنت تكتب بالعربية.', 'Warning: two quick dots in a row (like the dots of ت ي ث ن ق ة) can count as a double-tap. The shortcut is strict: two very short taps on almost the same spot. Keep it off if you write Arabic.')}
                  </p>
                  <p className="rounded-lg border border-border bg-background/50 p-3 text-xs leading-relaxed text-muted-foreground">
                    {t('لا يُفترض اكتشاف اتصال القلم أو رفض راحة اليد من هذا الاختصار. فعّل الخيار بعد اختيار إجراء؛ عند إيقافه لا يتغير سلوك الكتابة.', 'This shortcut does not detect pen proximity or provide palm rejection. Choose an action before enabling it; writing is unchanged when disabled.')}
                  </p>
                </div>
                </SettingCard>
              )}
              {isAndroidTauri && (
                <SettingCard id="android-pen-body-double-tap" title={t('النقر المزدوج على جسم القلم', 'Pen body double-tap')} description={t('نقرتان على جسم قلم MatePad. يعتمد على وصول الحدث من النظام (Huawei) للتطبيق.', 'Double-tap on the MatePad pen body. It depends on the system (Huawei) delivering the event to the app.')}>
                  <div className="space-y-3">
                    <ToggleField
                      testId="toggle-android-pen-body-double-tap"
                      label={t('تفعيل الاختصار', 'Enable shortcut')}
                      description={t('يعمل فقط إذا أرسل النظام الحدث للتطبيق.', 'Works only if the system delivers the event to the app.')}
                      checked={androidInputPreferences.penBodyDoubleTap.enabled}
                      onChange={(enabled) => updateAndroidInputPreferences({ penBodyDoubleTap: { ...androidInputPreferences.penBodyDoubleTap, enabled } })}
                    />
                    <label className="grid gap-1.5 text-sm">
                      <span>{t('الإجراء', 'Action')}</span>
                      <select
                        data-testid="select-android-pen-body-double-tap-action"
                        value={androidInputPreferences.penBodyDoubleTap.action}
                        onChange={(event) => updateAndroidInputPreferences({
                          penBodyDoubleTap: { ...androidInputPreferences.penBodyDoubleTap, action: event.target.value as AndroidInputPreferences['penBodyDoubleTap']['action'] },
                        })}
                        disabled={!androidInputPreferences.penBodyDoubleTap.enabled}
                        className="min-h-10 rounded-lg border border-border bg-background px-3 text-foreground disabled:opacity-50"
                      >
                        {TACT_GESTURE_ACTIONS.map((action) => <option key={action.id} value={action.id}>{t(action.ar, action.en)}</option>)}
                      </select>
                    </label>
                    <button type="button" data-testid="button-open-pen-debug" onClick={() => navigate('/pen-debug')} className="text-xs text-muted-foreground underline underline-offset-2">
                      {t('تشخيص القلم (للمطور)', 'Pen debug (advanced)')}
                    </button>
                  </div>
                </SettingCard>
              )}
              {isAndroidTauri && (
                <SettingCard
                  id="android-finger-long-press"
                  title={t('الضغط المطوّل بالإصبع', 'Finger long press')}
                  description={t('اختصار مستقل للإصبع في وضع الكتابة. يستخدم مدة الضغط الحالية ولا يغيّر إعداد اختصار القلم.', 'An independent finger shortcut in write mode. It uses the current hold duration and does not change the pen shortcut setting.')}
                >
                  <div className="space-y-3">
                    <ToggleField
                      testId="toggle-android-finger-long-press"
                      label={t('تفعيل الاختصار', 'Enable shortcut')}
                      description={t('يُلغى عند تحرك الإصبع أو بدء لمس متعدد أو إلغاء الإدخال.', 'Cancels if the finger moves, a multi-touch gesture starts, or input is cancelled.')}
                      checked={androidInputPreferences.fingerLongPress.enabled}
                      onChange={(enabled) => updateAndroidInputPreferences({ fingerLongPress: { enabled } })}
                    />
                    <label className="grid gap-1.5 text-sm">
                      <span>{t('الأداة المؤقتة أثناء الضغط', 'Temporary tool while held')}</span>
                      <select
                        data-testid="select-android-finger-long-press-action"
                        value={androidInputPreferences.fingerLongPress.action}
                        onChange={(event) => updateAndroidInputPreferences({
                          fingerLongPress: { action: event.target.value as AndroidInputPreferences['fingerLongPress']['action'] },
                        })}
                        disabled={!androidInputPreferences.fingerLongPress.enabled}
                        className="min-h-10 rounded-lg border border-border bg-background px-3 text-foreground disabled:opacity-50"
                      >
                        {TACT_GESTURE_ACTIONS
                          .filter((action) => TACT_TEMPORARY_TOOL_ACTIONS.includes(action.id))
                          .map((action) => <option key={action.id} value={action.id}>{t(action.ar, action.en)}</option>)}
                      </select>
                    </label>
                    <p className="rounded-lg border border-border bg-background/50 p-3 text-xs leading-relaxed text-muted-foreground">
                      {t('يعود الإصبع إلى أداته الأساسية عند رفعه. هذا الإعداد لا يضيف تصنيفًا لراحة اليد؛ يظل الرفض معتمدًا على مسار Android الحالي.', 'The finger returns to its base tool on release. This setting adds no palm classifier; rejection remains on the existing Android path.')}
                    </p>
                  </div>
                </SettingCard>
              )}
            </>
          )}
          <SettingCard id="tact-speed" title="سرعة القلم وتنعيم المسار">
            <div className="space-y-4">
              <ChoiceButtons value={penSettings.speedPreset} testPrefix="pen-speed" onChange={(value) => updatePen({ speedPreset: value as PenSettings['speedPreset'] })}
                options={[{ value: 'fast', label: 'سريع' }, { value: 'balanced', label: 'متوازن' }, { value: 'precise', label: 'دقيق' }]} />
              <RangeField testId="slider-pen-smoothing" label="التنعيم" value={penSettings.smoothing} min={0} max={100} onChange={(v) => updatePen({ smoothing: v })} />
              <ChoiceButtons value={penSettings.stabilizer} testPrefix="pen-stabilizer" onChange={(value) => updatePen({ stabilizer: value as PenSettings['stabilizer'] })}
                options={[{ value: 'low', label: 'تثبيت منخفض' }, { value: 'medium', label: 'متوسط' }, { value: 'high', label: 'مرتفع' }]} />
              <ToggleField testId="toggle-pen-low-latency" label="أقل تأخير" description="يُفضّل استجابة فورية على التنعيم الإضافي." checked={penSettings.lowLatency} onChange={(v) => updatePen({ lowLatency: v })} />
              <ToggleField testId="toggle-pen-predict-stroke" label="توقّع حركة القلم" description="يرسم الخط قليلًا أمام رأس القلم لتقليل التأخر. مرئي فقط ولا يُحفظ." checked={penSettings.predictStroke} onChange={(v) => updatePen({ predictStroke: v })} />
              <ToggleField testId="toggle-pen-handwriting-enhancement" label="تحسين الكتابة" checked={penSettings.handwritingEnhancement} onChange={(v) => updatePen({ handwritingEnhancement: v })} />
              <div className="space-y-2 rounded-xl border border-border bg-background/40 p-3">
                <div className="text-sm font-medium">تحويل الخط إلى نص</div>
                <ChoiceButtons value={penSettings.handwritingConversionMode} testPrefix="handwriting-mode" onChange={(value) => updatePen({ handwritingConversionMode: value })}
                  options={[{ value: 'off', label: 'إيقاف' }, { value: 'manual', label: 'يدوي مع المراجعة' }]} />
                <button type="button" data-testid="handwriting-mode-automatic" disabled aria-disabled="true" title="غير متاح حتى تثبت دقة التعرف على الخط اليدوي."
                  className="min-h-9 cursor-not-allowed rounded-lg border border-border bg-muted/40 px-3 text-sm text-muted-foreground/60">
                  تلقائي — غير متاح حاليًا
                </button>
                <p className="text-xs leading-relaxed text-muted-foreground">دقة التعرّف على الخط العربي والإنجليزي والمختلط غير مثبتة؛ راجع النتيجة قبل التأكيد. الحبر الأصلي يبقى قابلًا للاستعادة.</p>
              </div>
            </div>
          </SettingCard>
          {!isAndroidTauri && <TactInputShortcutsSettings onSettingsChange={markSaved} />}
          {isAndroidTauri && <ModeButtonPositionSettings onSettingsChange={markSaved} />}
          <SettingCard id="tact-pressure" title={isAndroidTauri ? 'حساسية ضغط القلم وإصلاح الفجوات' : 'الضغط وإصلاح الفجوات'}>
            <div className="space-y-3">
              <ChoiceButtons value={penSettings.pressureMode} testPrefix="pen-pressure" onChange={(value) => updatePen({ pressureMode: value as PenSettings['pressureMode'] })}
                options={[{ value: 'auto', label: 'تلقائي' }, { value: 'off', label: 'إيقاف' }]} />
              <div className="rounded-lg border border-border bg-background/50 p-3 text-xs leading-relaxed text-muted-foreground" data-testid="text-pressure-capability">
                {pressureCapability === 'available' ? 'تم رصد بيانات ضغط فعلية من القلم.' : pressureCapability === 'unavailable' ? 'هذا الإدخال لا يرسل ضغطًا؛ سيظل سمك الخط موحّدًا.' : 'لم يُرصد ضغط متغير بعد؛ لن يُفترض وجود حساسية ضغط.'}
              </div>
              <div data-testid="pressure-input-device-status" className="rounded-lg border border-border bg-background/40 p-3 text-xs leading-relaxed">
                <p className="font-medium">حالة الإدخال حسب ما يبلّغه النظام</p>
                <p className="mt-1 text-muted-foreground">{isAndroidTauri
                  ? 'لا يستطيع التطبيق معرفة الشركة المصنّعة؛ لا يُستخدم الضغط إلا مع إدخال قلم يبلّغ عن ضغط متغير فعلي.'
                  : 'التطبيق لا يستطيع معرفة الشركة المصنّعة؛ قد يظهر TACT كفأرة. سجّل اختبار Wacom وTACT كلًا على حدة ولا يُستخدم الضغط إلا مع pointerType=pen وضغط متغير فعلي.'}</p>
                <div className="mt-2 grid gap-1 font-mono-num text-[11px]">
                  {(['pen', 'mouse', 'touch'] as const).map((kind) => {
                    const report = devicePressureInputReports[inputDeviceProfile]?.[kind];
                    const state = !report ? 'لم يُختبر' : report.status === 'variable' ? 'ضغط متغير مرصود' : report.status === 'not-applicable' ? 'لا يُستخدم الضغط' : 'لم يظهر ضغط متغير';
                    return <div key={kind} data-testid={`pressure-status-${kind}`} className="flex justify-between gap-2"><span>{kind}</span><span>{state}{report?.min != null && report.max != null ? ` · ${report.min.toFixed(2)}–${report.max.toFixed(2)}` : ''}</span></div>;
                  })}
                </div>
              </div>
              <ToggleField testId="toggle-pen-gap-repair" label="إصلاح الفجوات الصغيرة" description="داخل ضغطة متصلة فقط؛ رفع القلم يبدأ خطًا جديدًا دائمًا." checked={penSettings.gapRepair} onChange={(v) => updatePen({ gapRepair: v })} />
              <RangeField testId="slider-pen-gap-limit" label="أقصى فجوة قبل فصل المسار" value={penSettings.maxGapPx} min={4} max={64} suffix=" px" onChange={(v) => updatePen({ maxGapPx: v })} />
              {!isAndroidTauri && (
                <button type="button" data-testid="button-tact-optimized" onClick={() => { setPenSettings({ ...TACT_OPTIMIZED_SETTINGS, handwritingConversionMode: penSettings.handwritingConversionMode }); markSaved(); }} className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">تطبيق TACT Optimized</button>
              )}
            </div>
          </SettingCard>
          <div data-setting-id="pen-test" className="scroll-mt-8">
            <TestPenWorkspace open settings={penSettings} onPressureCapability={setPressureCapability} onPressureReport={reportPressureInput} />
          </div>
        </div>
      );
      case 'shortcuts': return (
        <div className="space-y-3">
          <SettingCard id="remote-shortcuts" title="Air Keyboard والريموت" description="اختبر المفاتيح الفعلية، وخصص أسهم التمرير والصفحات ووضع العرض. تُسجل فقط المفاتيح التي يبلغ عنها النظام.">
            <ShortcutSettingsPanel />
          </SettingCard>
          <SettingCard id="laser" title="مؤشر العرض">
            <p className="mb-3 text-xs text-muted-foreground">المؤشر منفصل عن وضع التعليق ولا يحفظ علامات في PDF. غيّر اللون والشكل والحجم والتعيينات من اللوحة أعلاه.</p>
            <button type="button" data-testid="button-settings-laser-toggle" aria-pressed={remote.presenter.visible} onClick={() => remote.setPresenter({ ...remote.presenter, visible: !remote.presenter.visible })}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm hover:bg-secondary">
              <MousePointer2 className="size-4" />{remote.presenter.visible ? 'إخفاء مؤشر العرض' : 'إظهار مؤشر العرض'}
            </button>
          </SettingCard>
        </div>
      );
      case 'calculator': return (
        <div className="space-y-3">
          <SettingCard id="calc-mode" title="وحدة الزوايا">
            <ChoiceButtons value={calculatorPrefs.mode} testPrefix="calculator-mode" onChange={(value) => updateCalc({ mode: value as 'deg' | 'rad' })}
              options={[{ value: 'deg', label: 'DEG' }, { value: 'rad', label: 'RAD' }]} />
          </SettingCard>
          <SettingCard id="calc-history" title="عرض الكسور والسجل">
            <div className="space-y-3">
              <ToggleField testId="toggle-calculator-fraction" label="إظهار النتيجة ككسر عند الإمكان" checked={calculatorPrefs.fraction} onChange={(v) => updateCalc({ fraction: v })} />
              <ToggleField testId="toggle-calculator-history" label="فتح سجل العمليات" checked={calculatorPrefs.showHist} onChange={(v) => updateCalc({ showHist: v })} />
              <div className="flex items-center justify-between rounded-lg border border-border bg-background/40 p-3 text-sm">
                <span>العمليات المحفوظة</span><span className="font-mono-num text-[hsl(var(--gold))]">{calculatorPrefs.history.length}</span>
              </div>
              <button type="button" data-testid="button-settings-calculator-open" onClick={() => calc.setOpen(true)} className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">فتح الآلة الحاسبة</button>
              {calculatorPrefs.history.slice(0, 5).map((entry, index) => (
                <button key={`${entry.expr}-${index}`} type="button" data-testid={`button-calculator-history-${index}`} onClick={() => {
                  const full = readJSON<Record<string, unknown>>(CALCULATOR_KEY, {});
                  const next = { ...full, expr: entry.expr, result: null, error: null, justEvaluated: false, selection: { start: entry.expr.length, end: entry.expr.length }, vars: { ...((full.vars as Record<string, number> | undefined) ?? {}), Ans: entry.value } };
                  writeJSON(CALCULATOR_KEY, next);
                  window.dispatchEvent(new Event('aew:calculator-settings'));
                  calc.setOpen(true);
                }} className="flex w-full items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-start text-xs hover:bg-secondary">
                  <span dir="ltr" className="truncate font-mono-num">{entry.expr}</span><span dir="ltr" className="font-mono-num text-[hsl(var(--gold))]">{entry.value}</span>
                </button>
              ))}
            </div>
          </SettingCard>
        </div>
      );
      case 'workspace': return (
        <div className="space-y-3">
          <SettingCard id="workspace-mode" title="نمط المستندات المفتوحة">
            <ChoiceButtons value={workspace.mode} testPrefix="workspace-mode" onChange={(mode) => setWorkspace((current) => ({ ...current, mode: mode as WorkspaceState['mode'] }))}
              options={[{ value: 'single', label: 'ملف واحد' }, { value: 'split', label: 'تقسيم' }, { value: 'floating', label: 'عائم' }, { value: 'compare', label: 'مقارنة' }]} />
          </SettingCard>
          <SettingCard id="workspace-ratio" title="اتجاه ونسبة التقسيم">
            <div className="space-y-3">
              <ChoiceButtons value={workspace.orientation} testPrefix="workspace-orientation" onChange={(orientation) => setWorkspace((current) => ({ ...current, orientation: orientation as WorkspaceState['orientation'] }))}
                options={[{ value: 'vertical', label: 'جانبي' }, { value: 'horizontal', label: 'أعلى وأسفل' }]} />
              <RangeField testId="slider-workspace-ratio" label="مساحة اللوحة الأساسية" value={Math.round(workspace.ratio * 100)} min={25} max={75} step={1} onChange={(v) => setWorkspace((current) => ({ ...current, ratio: v / 100 }))} />
              <div className="flex flex-wrap gap-2">
                {[25, 33, 50, 67, 75].map((value) => <button key={value} type="button" data-testid={`workspace-ratio-${value}`} onClick={() => setWorkspace((current) => ({ ...current, ratio: value / 100 }))} className="rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-secondary">{value === 25 ? '1/4–3/4' : value === 33 ? '1/3–2/3' : value === 50 ? '50/50' : value === 67 ? '2/3–1/3' : '3/4–1/4'}</button>)}
              </div>
              <ToggleField testId="toggle-workspace-sync-scroll" label="مزامنة التمرير بين اللوحتين" checked={workspace.syncScroll} onChange={(v) => setWorkspace((current) => ({ ...current, syncScroll: v }))} />
            </div>
          </SettingCard>
          <SettingCard id="workspace-floating" title="نافذة PDF العائمة">
            <div className="space-y-3">
              <RangeField testId="slider-workspace-floating-opacity" label="الشفافية" value={workspace.floating.opacity} min={10} max={100} onChange={(opacity) => setWorkspace((current) => ({ ...current, floating: { ...current.floating, opacity } }))} />
              <ToggleField testId="toggle-workspace-floating-pinned" label="تثبيت النافذة العائمة فوق المستند" checked={workspace.floating.pinned} onChange={(pinned) => setWorkspace((current) => ({ ...current, floating: { ...current.floating, pinned } }))} />
              <p className="text-xs text-muted-foreground">السحب وتغيير الحجم والتنقل المستقل تتم من شريط النافذة في مساحة العمل.</p>
            </div>
          </SettingCard>
          <SettingCard id="workspace-file-drawer" title="طريقة فتح درج الملفات"
            description="أيقونة ملفات المكتبة الحالية تظل ظاهرة. اختر أي اختصار لكل حافة، ولا يفتح السحب بالقلم الدرج حتى لا يتعارض مع الكتابة.">
            <div className="space-y-4">
              <ChoiceButtons value={workspaceFileDrawer.mode} testPrefix="workspace-file-drawer-mode"
                onChange={(mode) => setWorkspaceFileDrawer((current) => ({ ...current, mode }))}
                options={[{ value: 'handle', label: 'مقبض جانبي' }, { value: 'edge', label: 'سحب من الحافة' }]} />
              {workspaceFileDrawer.mode === 'handle' && <div className="space-y-2 rounded-lg border border-border/70 bg-background/40 p-3">
                <RangeField testId="slider-workspace-edge-handle-length" label="طول المقبض المرئي (% من ارتفاع الشاشة)"
                  value={workspaceFileDrawer.handleLengthPercent} min={2} max={100} step={1}
                  onChange={(handleLengthPercent) => {
                    setWorkspaceFileDrawer((current) => ({ ...current, handleLengthPercent }));
                    markSaved();
                  }} />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  يتغير الجزء الظاهر فقط؛ مساحة اللمس والسحب تظل كبيرة لتسهيل الإمساك بالمقبض.
                </p>
              </div>}
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField label="السحب من الحافة اليمنى يفتح" value={workspaceFileDrawer.rightAction} testId="select-file-drawer-right-action"
                  onChange={(rightAction) => setWorkspaceFileDrawer((current) => ({ ...current, rightAction: rightAction as WorkspaceFileDrawerSettings['rightAction'] }))}
                  options={workspaceDrawerActions} />
                <SelectField label="السحب من الحافة اليسرى يفتح" value={workspaceFileDrawer.leftAction} testId="select-file-drawer-left-action"
                  onChange={(leftAction) => setWorkspaceFileDrawer((current) => ({ ...current, leftAction: leftAction as WorkspaceFileDrawerSettings['leftAction'] }))}
                  options={workspaceDrawerActions} />
              </div>
              {isAndroidTauri && workspaceFileDrawer.mode === 'edge' && (
                <div data-testid="android-edge-swipe-sensitivity" className="space-y-3 rounded-lg border border-[hsl(var(--petrol)/.3)] bg-[hsl(var(--petrol)/.04)] p-3">
                  <div className="space-y-2">
                    <div>
                      <p className="text-sm font-medium">مسافة السحب للفتح</p>
                      <p className="text-[11px] text-muted-foreground">مسافة أقصر تفتح الدرج بحركة أصغر</p>
                    </div>
                    <ChoiceButtons value={workspaceFileDrawer.androidTouchDistance} testPrefix="android-edge-distance"
                      onChange={(androidTouchDistance) => {
                        setWorkspaceFileDrawer((current) => ({ ...current, androidTouchDistance: androidTouchDistance as WorkspaceFileDrawerSettings['androidTouchDistance'] }));
                        markSaved();
                      }}
                      options={[
                        { value: 'short', label: 'أقصر · 20 بكسل' },
                        { value: 'balanced', label: 'متوسطة · 28 بكسل' },
                        { value: 'long', label: 'أطول · 36 بكسل' },
                      ]} />
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    يبدأ السحب من كامل الشريط الذهبي؛ هذا الخيار يغيّر المسافة المطلوبة فقط على Android، ولا يغيّر القلم أو التمرير الرأسي أو Windows.
                  </p>
                </div>
              )}
              <p className="text-xs leading-relaxed text-muted-foreground">
                في وضع المقبض يظهر سهم على كل جهة مفعّلة. وفي وضع الحافة ابدأ السحب من أي ارتفاع؛ السحب للداخل ينفذ الإجراء المختار لتلك الجهة.
              </p>
            </div>
          </SettingCard>
            <SettingCard id="workspace-edge-zone" title="حجم وموضع السحب والمقبض الجانبي"
            description="الشريط الذهبي بالكامل هو منطقة بدء السحب في Chrome وWindows وAndroid. اضبط العرض والطول والموضع؛ ويظل طول المقبض المرئي قابلًا للضبط منفصلًا في وضع المقبض.">
              <div className="space-y-3">
                <EdgeZonePreview settings={edgeZone} sideInsetPx={isAndroidTauri ? EDGE_ZONE_SIDE_INSET_PX : EDGE_ZONE_DESKTOP_SIDE_INSET_PX}
                  leftActive={workspaceFileDrawer.mode === 'edge' && workspaceFileDrawer.leftAction !== 'none'}
                  rightActive={workspaceFileDrawer.mode === 'edge' && workspaceFileDrawer.rightAction !== 'none'} />
                <EdgeZoneMiniPreview settings={edgeZone} sideInsetPx={isAndroidTauri ? EDGE_ZONE_SIDE_INSET_PX : EDGE_ZONE_DESKTOP_SIDE_INSET_PX}
                  leftActive={workspaceFileDrawer.mode === 'edge' && workspaceFileDrawer.leftAction !== 'none'}
                  rightActive={workspaceFileDrawer.mode === 'edge' && workspaceFileDrawer.rightAction !== 'none'} />
                <RangeField testId="slider-edge-zone-width" label="العرض (بكسل)" value={edgeZone.widthPx}
                  min={EDGE_ZONE_LIMITS.widthMin} max={EDGE_ZONE_LIMITS.widthMax} step={1}
                  onChange={(widthPx) => { setEdgeZone((current) => ({ ...current, widthPx })); markSaved(); }} />
                <RangeField testId="slider-edge-zone-length" label="الطول (% من ارتفاع الشاشة)" value={edgeZone.lengthPct}
                  min={EDGE_ZONE_LIMITS.lengthMin} max={EDGE_ZONE_LIMITS.lengthMax} step={5}
                  onChange={(lengthPct) => { setEdgeZone((current) => ({ ...current, lengthPct })); markSaved(); }} />
                <div className="space-y-2">
                  <div>
                    <p className="text-sm font-medium">الموضع الرأسي</p>
                    <p className="text-[11px] text-muted-foreground">ثبّت المنطقة أعلى الشاشة أو في وسطها أو أسفلها</p>
                  </div>
                  <ChoiceButtons value={edgeZone.position} testPrefix="edge-zone-position"
                    onChange={(position) => { setEdgeZone((current) => ({ ...current, position: position as EdgeZoneSettings['position'] })); markSaved(); }}
                    options={[{ value: 'top', label: 'أعلى' }, { value: 'center', label: 'وسط' }, { value: 'bottom', label: 'أسفل' }]} />
                </div>
                <RangeField testId="slider-edge-zone-offset" label="ضبط دقيق للموضع (% للأعلى أو الأسفل)" value={edgeZone.offsetPct}
                  min={EDGE_ZONE_LIMITS.offsetMin} max={EDGE_ZONE_LIMITS.offsetMax} step={1}
                  onChange={(offsetPct) => { setEdgeZone((current) => ({ ...current, offsetPct })); markSaved(); }} />
                <button type="button" data-testid="button-edge-zone-reset"
                  onClick={() => { setEdgeZone({ ...DEFAULT_EDGE_ZONE_SETTINGS }); markSaved(); }}
                  className="rounded-md border border-border px-3 py-2 text-xs hover:bg-secondary">
                  استعادة الحجم الافتراضي الأصغر
                </button>
                <EdgeSwipeDiagnosticReport />
              </div>
            </SettingCard>
        </div>
      );
      case 'performance': return (
        <div className="space-y-3">
          <SettingCard id="render-quality" title="جودة العرض واستخدام الذاكرة" description="على Android يطلب التطبيق أعلى معدل شاشة متاح حتى 144Hz، وتوازن أعلى يدعم كثافة رسم حتى 2.5× على الأجهزة المناسبة؛ قد يقيّد النظام المعدل حسب الطاقة والحرارة. Windows والمتصفح لا يتغيران.">
            <ChoiceButtons value={performance.renderQuality} testPrefix="render-quality" onChange={(renderQuality) => {
              const quality = renderQuality as PerformanceSettings['renderQuality'];
              setPerformance((current) => ({ ...current, renderQuality: quality }));
              setFrameTimingQuality(quality);
              setFrameTimingSelection(readFrameTimingForQuality(quality));
              markSaved();
            }}
              options={[{ value: 'economy', label: 'ذاكرة أقل' }, { value: 'balanced', label: 'توازن أعلى' }]} />
            <div className="mt-3 space-y-3">
              <ToggleField testId="toggle-render-neighbors" label="رسم الصفحات القريبة مسبقًا" description="على Android يبدأ تجهيز صفحة واحدة بعد الاستقرار، ثم يتوسع تدريجيًا حسب الأداء والذاكرة." checked={performance.renderNeighbors} onChange={(renderNeighbors) => { setPerformance((current) => ({ ...current, renderNeighbors })); markSaved(); }} />
              <div className="flex items-center gap-2 rounded-lg border border-[hsl(var(--petrol)/.35)] bg-[hsl(var(--petrol)/.06)] p-3 text-xs text-muted-foreground">
                <Activity className="size-4 shrink-0 text-[hsl(var(--petrol))]" />الصفحات الظاهرة تُعرض أولًا، واللوحات غير النشطة لا تُرسم في الخلفية.
              </div>
            </div>
          </SettingCard>
            <SettingCard id="frame-timing" title="قياس معدل الإطارات" description="قياس محلي لحركة rAF واللمس والقلم ونطاق الصفحات وطابور PDF؛ لا يُرسل إلى أي مكان.">
            <ToggleField testId="toggle-frame-timing" label="تسجيل زمن الإطارات أثناء التمرير"
              description="يُطبَّق عند فتح المستند. Android يجمع 30 ثانية، ويربط Touch/Pointer والقلم بالإطارات والمهام الطويلة؛ أقل من 600 إطار لا يصلح للمقارنة."
              checked={performance.frameTiming}
              onChange={(frameTiming) => { setPerformance((current) => ({ ...current, frameTiming })); markSaved(); }} />
            {isAndroidTauri && (
              <div className="mt-3 rounded-lg border border-[hsl(var(--petrol)/.35)] bg-[hsl(var(--petrol)/.05)] p-3">
                <ToggleField testId="toggle-pdf-canvas-bounds-capture"
                  label="تشخيص حدود Canvas للصفحات"
                  description="قياس مؤقت قبل السحب وأثناءه وبعده كل 160ms تقريبًا. يسجل حدود الصفحة وCanvas الأساسية والـCanvases الإضافية وسلسلة القص وخصائص CSS فقط، ولا يغير الرسم."
                  checked={canvasBoundsCaptureEnabled}
                  onChange={(enabled) => {
                    setCanvasBoundsCaptureEnabled(enabled);
                    setPdfCanvasBoundsCaptureEnabled(enabled);
                  }} />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>عينات الحدود المحفوظة محليًا: {androidCanvasBoundsSamples.length}{canvasBoundsCaptureEnabled ? ' · التسجيل مفعّل لهذه الجلسة' : ''}</span>
                  <button type="button" data-testid="button-clear-pdf-canvas-bounds"
                    disabled={androidCanvasBoundsSamples.length === 0}
                    onClick={() => clearAndroidPdfCanvasBoundsSamples()}
                    className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-secondary disabled:opacity-50">
                    مسح قياسات الحدود
                  </button>
                </div>
              </div>
            )}
            {isAndroidTauri && (
              <div className="mt-3 space-y-3 rounded-lg border border-[hsl(var(--petrol)/.35)] bg-[hsl(var(--petrol)/.05)] p-3">
                <div>
                  <div className="text-sm font-medium">سجل حركة إطار بإطار</div>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    يسجل سحب الإصبع وانزلاق JavaScript معًا: زمن الإطار، تغير موضع التمرير، مصدر الحركة، طابور الرسم ومدد المهام. تبقى العينات في الذاكرة أثناء الحركة وتُحفظ مرة واحدة بعد السكون.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!androidMotionTraceArmed ? (
                    <button type="button" data-testid="button-start-android-motion-trace"
                      onClick={() => startAndroidPdfMotionFrameTraceCapture()}
                      className="min-h-9 rounded-lg border border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.12)] px-3 text-xs hover:bg-[hsl(var(--petrol)/.2)]">
                      تسجيل حركة واحدة
                    </button>
                  ) : (
                    <button type="button" data-testid="button-cancel-android-motion-trace"
                      onClick={() => cancelAndroidPdfMotionFrameTraceCapture()}
                      className="min-h-9 rounded-lg border border-border px-3 text-xs hover:bg-secondary">
                      إيقاف التسجيل
                    </button>
                  )}
                  <button type="button" data-testid="button-clear-android-motion-traces"
                    disabled={androidMotionFrameTraces.length === 0 && !androidMotionTraceArmed}
                    onClick={() => clearAndroidPdfMotionFrameTraces()}
                    className="min-h-9 rounded-lg border border-border px-3 text-xs hover:bg-secondary disabled:opacity-50">
                    مسح السجل
                  </button>
                  <span role="status" className="text-xs text-muted-foreground">
                    {androidMotionTraceArmed
                      ? 'جاهز: ارجع إلى PDF واسحب بإصبعك ثم اتركه لينزلق، وانتظر لحظة.'
                      : `السجلات المحفوظة على هذا الجهاز: ${androidMotionFrameTraces.length}`}
                  </span>
                </div>
                {androidMotionFrameTraces.map((trace, traceIndex) => {
                  const maxDtMs = Math.max(0, ...trace.samples.map((sample) => sample.dtMs));
                  const fingerFrames = trace.samples.filter((sample) => sample.motionSource === 'finger-drag').length;
                  const flingFrames = trace.samples.filter((sample) => sample.motionSource === 'js-fling').length;
                  const slowFrames = trace.samples
                    .map((sample, index) => ({ sample, index }))
                    .filter(({ sample }) => sample.dtMs >= 24)
                    .sort((left, right) => right.sample.dtMs - left.sample.dtMs)
                    .slice(0, 12);
                  return (
                    <details key={`${trace.startedAt}-${traceIndex}`} className="rounded-lg border border-border bg-background/60 p-3">
                      <summary className="cursor-pointer text-xs font-medium">
                        {new Date(trace.startedAt).toLocaleString()} · {trace.sampleCount} إطار · {(trace.durationMs / 1000).toFixed(1)} ث · أطول {maxDtMs.toFixed(1)} ms · إصبع {fingerFrames} / انزلاق {flingFrames}{trace.truncated ? ' · وصل حد العينات' : ''}
                      </summary>
                      <p className="mt-2 text-xs text-muted-foreground">
                        التقرير الكامل يتضمن كل إطار. أدناه أطول الفواصل المسجلة ومهامها المتزامنة:
                      </p>
                      <div className="mt-2 max-h-64 space-y-1 overflow-auto font-mono-num text-[11px]">
                        {slowFrames.length ? slowFrames.map(({ sample, index }) => (
                          <div key={index} className="rounded border border-border/70 p-2">
                            #{index + 1} · Δt {sample.dtMs.toFixed(1)} ms · Δscroll {sample.deltaScrollTop.toFixed(1)} px · top {sample.scrollTop.toFixed(1)} · {sample.motionSource}
                            <div className="mt-1 text-muted-foreground">
                              {Object.entries(sample.work).length
                                ? Object.entries(sample.work).map(([kind, metric]) => `${kind}: ${metric?.count ?? 0}× / max ${metric?.maxMs.toFixed(1) ?? '0'} ms`).join(' · ')
                                : 'لا توجد مهمة مقاسة بين هذين الإطارين'}
                            </div>
                          </div>
                        )) : <div className="text-muted-foreground">لا توجد فواصل أطول من 24 ms في هذه العينة.</div>}
                      </div>
                    </details>
                  );
                })}
              </div>
            )}
            {isAndroidTauri && (
              <div className="mt-3 rounded-lg border border-border bg-background/50 p-3">
                <div className="text-sm font-medium">تجربة المعاينة فقط أثناء السحب السريع</div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  عند التفعيل تبقى المعاينة ظاهرة أثناء الحركة السريعة، ويؤجل الرسم الكامل حتى السكون ثم يبدأ صفحةً لكل إطار. يتطلب إعادة فتح التطبيق لتطبيق الإعداد، ويمكن إيقافه من هنا.
                </p>
                <button type="button" data-testid="button-toggle-preview-only-experiment"
                  aria-pressed={previewOnlyExperimentEnabled}
                  onClick={() => {
                    const nextEnabled = !previewOnlyExperimentEnabled;
                    if (!setAndroidFastScrollPreviewOnlyExperimentEnabled(nextEnabled)) {
                      toast({ title: 'تعذر حفظ إعداد التجربة محليًا' });
                      return;
                    }
                    setPreviewOnlyExperimentEnabled(nextEnabled);
                    toast({ title: nextEnabled ? 'تم تفعيل التجربة' : 'تم إيقاف التجربة', description: 'سيُعاد فتح التطبيق لتطبيق الإعداد.' });
                    window.setTimeout(() => window.location.reload(), 250);
                  }}
                  className="mt-3 min-h-9 rounded-lg border border-border px-3 text-xs hover:bg-secondary">
                  {previewOnlyExperimentEnabled ? 'إيقاف تجربة المعاينة فقط' : 'تشغيل تجربة المعاينة فقط'}
                </button>
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                الوضع النشط الآن: {performance.renderQuality === 'balanced' ? 'توازن أعلى' : 'ذاكرة أقل'}.
                اختر أدناه عينة وضع محفوظة؛ هذا الاختيار لا يغيّر جودة العرض.
              </span>
              <div className="flex gap-2">
                {([
                  { value: 'balanced', label: 'توازن أعلى' },
                  { value: 'economy', label: 'ذاكرة أقل' },
                ] as const).map(({ value, label }) => (
                  <button key={value} type="button" data-testid={`frame-timing-quality-${value}`}
                    aria-pressed={frameTimingQuality === value}
                    onClick={() => {
                      setFrameTimingQuality(value);
                      setFrameTimingSelection(readFrameTimingForQuality(value));
                    }}
                    className={`min-h-9 rounded-lg border px-3 text-xs ${frameTimingQuality === value ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.12)] text-foreground' : 'border-border text-muted-foreground hover:bg-secondary'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {([
                { key: 'fps', label: 'FPS من rAF' },
                { key: 'averageFrameMs', label: 'متوسط زمن الإطار' },
                { key: 'p50', label: 'P50 زمن الإطار' },
                { key: 'p95', label: 'P95 زمن الإطار' },
                { key: 'p99', label: 'P99 زمن الإطار' },
                { key: 'observedRafHz', label: 'وتيرة rAF المرصودة' },
                { key: 'max', label: 'أطول إطار' },
                { key: 'missed', label: 'إطارات فائتة تقديريًا' },
                { key: 'jank', label: 'فترات التقطّع' },
                { key: 'touchSamples', label: 'عينات لمس' },
                { key: 'touchPointerEvents', label: 'أحداث لمس Pointer' },
                { key: 'touchDomEvents', label: 'أحداث Touch DOM' },
                { key: 'touchToRafP95Ms', label: 'لمس إلى rAF · P95' },
                { key: 'touchToRafP99Ms', label: 'لمس إلى rAF · P99' },
                { key: 'penEvents', label: 'أحداث القلم' },
                { key: 'penToRafP95Ms', label: 'قلم إلى rAF · P95' },
                { key: 'penActiveFrames', label: 'إطارات أثناء ضغط القلم' },
                { key: 'penActiveStalls', label: 'تقطعات أثناء ضغط القلم' },
                { key: 'slowScrollFrames', label: 'إطارات السحب البطيء' },
                { key: 'slowScrollStalls', label: 'تقطعات السحب البطيء' },
                { key: 'fastScrollFrames', label: 'إطارات السحب السريع' },
                { key: 'fastScrollStalls', label: 'تقطعات السحب السريع' },
                { key: 'longTaskCount', label: 'مهام رئيسية طويلة' },
                { key: 'pdfCacheBytes', label: 'كاش صور PDF' },
                { key: 'pdfCacheBudgetBytes', label: 'حد كاش PDF' },
                { key: 'liveCanvasBytes', label: 'Canvas الصفحات الحية' },
                { key: 'jsHeapUsedBytes', label: 'ذاكرة JavaScript' },
                { key: 'androidAvailableBytes', label: 'RAM المتاحة للنظام' },
              ] as Array<{
                key: 'fps' | 'averageFrameMs' | 'p50' | 'p95' | 'p99' | 'observedRafHz' | 'max'
                  | 'missed' | 'jank' | 'touchSamples' | 'touchPointerEvents' | 'touchDomEvents'
                  | 'touchToRafP95Ms' | 'touchToRafP99Ms' | 'penEvents' | 'penToRafP95Ms'
                  | 'penActiveFrames' | 'penActiveStalls' | 'slowScrollFrames' | 'slowScrollStalls'
                  | 'fastScrollFrames' | 'fastScrollStalls' | 'longTaskCount' | 'pdfCacheBytes' | 'pdfCacheBudgetBytes'
                  | 'liveCanvasBytes' | 'jsHeapUsedBytes' | 'androidAvailableBytes';
                label: string;
              }>).map(({ key, label }) => (
                <div key={key} data-testid={`frame-timing-${key}`} className="rounded-lg border border-border bg-background/50 p-3">
                  <div className="text-xs text-muted-foreground">{label}</div>
                  <strong className="mt-1 block font-mono-num text-lg">
                    {frameTimingSummary
                      ? (key === 'fps' ? `${frameTimingSummary.fps} FPS`
                        : key === 'observedRafHz' ? (frameTimingSummary.observedRafHz == null ? '—' : `${frameTimingSummary.observedRafHz} Hz`)
                          : ['missed', 'jank', 'touchSamples', 'touchPointerEvents', 'touchDomEvents', 'penEvents',
                            'penActiveFrames', 'penActiveStalls', 'slowScrollFrames', 'slowScrollStalls',
                            'fastScrollFrames', 'fastScrollStalls', 'longTaskCount'].includes(key)
                            ? String(frameTimingSummary[key])
                            : key === 'androidAvailableBytes'
                              ? (frameTimingSummary.androidAvailableBytes == null ? '—' : `${(frameTimingSummary.androidAvailableBytes / (1024 * 1024)).toFixed(0)} / ${frameTimingSummary.androidTotalBytes == null ? '—' : (frameTimingSummary.androidTotalBytes / (1024 * 1024)).toFixed(0)} MiB`)
                            : key === 'pdfCacheBytes' || key === 'pdfCacheBudgetBytes' || key === 'liveCanvasBytes'
                              || key === 'jsHeapUsedBytes'
                              ? (frameTimingSummary[key] == null ? '—' : `${(frameTimingSummary[key]! / (1024 * 1024)).toFixed(1)} MiB`)
                              : frameTimingSummary[key] == null ? '—' : `${frameTimingSummary[key]} ms`)
                      : '—'}
                  </strong>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {frameTimingSummary
                  ? [
                    `${frameTimingSourceLabel || 'بيئة غير معروفة'} · ${frameTimingSummary.frames} إطار و${frameTimingSummary.touchSamples} عينة لمس · ${frameTimingSummary.penEvents} حدث قلم · ${frameTimingSummary.slow} أبطأ من cadence rAF المرصود`,
                    frameTimingSummary.pdfRenderSampleCount > 0
                      ? ` · رسم كامل (${frameTimingSummary.pdfRenderSampleCount})${frameTimingSummary.pdfRenderP50Ms == null
                        ? '' : `: P50 ${frameTimingSummary.pdfRenderP50Ms}ms / P95 ${frameTimingSummary.pdfRenderP95Ms ?? '—'}ms`}`
                      : '',
                    frameTimingSummary.pdfPreviewSampleCount > 0
                      ? ` · معاينات (${frameTimingSummary.pdfPreviewSampleCount}) P95 ${frameTimingSummary.pdfPreviewP95Ms ?? '—'}ms`
                      : '',
                    frameTimingSummary.sampleDurationMs != null
                      ? ` · عينة ${(frameTimingSummary.sampleDurationMs / 1000).toFixed(0)} ث · ${frameTimingSummary.comparisonEligible
                        ? 'صالحة للمقارنة'
                        : `قصيرة للمقارنة؛ المطلوب ${MIN_COMPARABLE_FRAME_COUNT} إطارًا على الأقل`}`
                      : ' · قياس قديم أو قصير',
                    frameTimingSummary.longTaskObserverAvailable === true
                      ? ` · Long Task API: ${frameTimingSummary.longTaskCount} حدث`
                      : frameTimingSummary.longTaskObserverAvailable === false ? ' · Long Task API غير متاح' : '',
                    frameTimingSelection.quality === null
                      ? ' · قياس سابق غير مرتبط بوضع جودة محدد'
                      : ` · وضع ${frameTimingSelection.quality === 'balanced' ? 'توازن أعلى' : 'ذاكرة أقل'}`,
                    ' · محفوظ على هذا الجهاز فقط',
                  ].join('')
                  : 'لا يوجد قياس بعد. افتح مستندًا ومرّر فيه، ثم ارجع هنا أو حدّث القياس.'}
              </span>
              <div className="flex flex-wrap gap-2">
                <button type="button" data-testid="button-refresh-frame-timing" onClick={() => setFrameTimingSelection(readFrameTimingForQuality(frameTimingQuality))}
                  className="min-h-9 rounded-lg border border-border px-3 text-xs hover:bg-secondary">تحديث القياس</button>
                <button type="button" data-testid="button-clear-frame-timing" onClick={() => { clearFrameTiming(); setFrameTimingSelection({ summary: null, quality: null }); }}
                  className="min-h-9 rounded-lg border border-border px-3 text-xs text-muted-foreground hover:bg-secondary">مسح القياس</button>
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              لمس/قلم→rAF يقيس وصول الحدث إلى callback، وليس زمن ظهور الصورة الفعلي. تُلتقط مهام الصفحة الطويلة إن دعمها Chromium؛ الذاكرة تقديرية ولا تشمل كل تخصيصات PDF.js أو GPU.
            </p>
          </SettingCard>
          <SettingCard id="pdf-diagnostics" title="قياسات استجابة PDF" description="تُسجّل الأوقات على هذا الجهاز فقط، ولا تُرسل إلى أي خدمة.">
            <div className="grid gap-2 sm:grid-cols-2">
              {PDF_TIMING_METRICS.map(({ key, label }) => {
                const metric = pdfDiagnostics[key];
                return (
                  <div key={key} data-testid={`pdf-timing-${key}`} className="rounded-lg border border-border bg-background/50 p-3">
                    <div className="text-xs text-muted-foreground">{label}</div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <strong className="font-mono-num text-lg">{metric.count ? `${metric.lastMs} ms` : '—'}</strong>
                      <span className="text-[11px] text-muted-foreground">{metric.count ? `متوسط ${metric.averageMs} ms · ${metric.count} قياس` : 'لا توجد قياسات بعد'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">محلي على هذا الجهاز فقط؛ آخر ٢٠ عينة لكل قياس.</span>
              <button type="button" data-testid="button-clear-pdf-diagnostics" onClick={clearPdfDiagnostics} className="min-h-9 rounded-lg border border-border px-3 text-xs hover:bg-secondary">مسح القياسات</button>
            </div>
          </SettingCard>
          <SettingCard id="pdf-runtime-check" title="تشخيص واستيراد PDF محلي" description="يُحفظ التقرير على هذا الجهاز فقط. يسجل مراحل رسم الصفحة وحدود مساحة Canvas، دون أسماء ملفات أو محتواها أو إحداثيات اللمس.">
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                ['التطبيق', getPdfRuntimeInfo().appRuntime === 'tauri-android' ? 'Android / Tauri'
                  : getPdfRuntimeInfo().appRuntime === 'tauri-desktop' ? 'Windows Desktop / Tauri' : 'معاينة الويب'],
                ['إصدار التطبيق', getPdfRuntimeInfo().appVersion],
                ['النظام', getPdfRuntimeInfo().os],
                ['محرك العرض', `${getPdfRuntimeInfo().engine}${getPdfRuntimeInfo().engineVersion ? ` ${getPdfRuntimeInfo().engineVersion}` : ''}`],
                ['PDF.js', getPdfRuntimeInfo().pdfjsVersion],
                ['toHex الأصلي', getPdfRuntimeInfo().nativeUint8ArrayToHex ? 'متاح' : 'غير متاح'],
                ['toHex بعد التوافق', getPdfRuntimeInfo().effectiveUint8ArrayToHex ? 'متاح' : 'غير متاح'],
                ['اختبار بايتات toHex', getPdfRuntimeInfo().uint8ArrayToHexWorks ? 'ناجح' : 'فاشل'],
                ['Map.getOrInsertComputed الأصلي', getPdfRuntimeInfo().nativeMapGetOrInsertComputed ? 'متاح' : 'غير متاح'],
                ['Map.getOrInsertComputed بعد التوافق', getPdfRuntimeInfo().effectiveMapGetOrInsertComputed ? 'متاح' : 'غير متاح'],
                ['اختبار توافق Map', getPdfRuntimeInfo().mapGetOrInsertComputedWorks ? 'ناجح' : 'فاشل'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-border bg-background/50 p-2.5 text-xs">
                  <span className="text-muted-foreground">{label}</span>
                  <strong className="ms-2 font-mono-num">{value}</strong>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-lg border border-border bg-background/50 p-3">
              <div className="mb-2 text-sm font-medium">اختبار PDF دون إضافته للمكتبة</div>
              <p className="mb-3 text-xs leading-5 text-muted-foreground">
                يُقرأ الملف في الذاكرة لاختبار مسار PDF.js نفسه؛ لا يُحفظ في المكتبة ولا تتغير المستندات أو التعليقات أو تفضيلاتك. يُسجل الاختبار حدثًا تشخيصيًا محليًا فقط.
              </p>
              <input
                data-testid="input-isolated-pdf-test"
                type="file"
                accept=".pdf,application/pdf"
                disabled={isolatedPdfTest?.status === 'loading'}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = '';
                  if (file) void runIsolatedPdfTest(file);
                }}
                className="max-w-full text-xs file:me-3 file:min-h-9 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-foreground"
              />
              {isolatedPdfTest?.status === 'loading' && <p role="status" className="mt-2 text-xs text-muted-foreground">جارٍ اختبار القراءة محليًا…</p>}
              {isolatedPdfTest?.status === 'success' && <p role="status" className="mt-2 text-xs text-[hsl(var(--petrol))]">نجح الاختبار: تم التعرف على {isolatedPdfTest.pageCount} صفحة. لم تتم إضافة الملف للمكتبة.</p>}
              {isolatedPdfTest?.status === 'failed' && (
                <div role="alert" className="mt-2 space-y-1 text-xs text-destructive">
                  <p>فشل الاختبار. رمز التشخيص: <span className="font-mono-num">{isolatedPdfTest.code}</span>.</p>
                  {isolatedPdfTest.code === 'pdfjs-fingerprint-tohex-unavailable' && (
                    <p>تعذر توافق بصمة PDF.js في بيئة WebView على هذا الجهاز. لا تحذف بيانات التطبيق؛ نزّل تقرير التشخيص للمساعدة في تحديد نسخة WebView2.</p>
                  )}
                  {isolatedPdfTest.code === 'pdfjs-map-get-or-insert-computed-unavailable' && (
                    <p>تعذر توافق عرض PDF.js مع محرك WebView2. حدّث Microsoft Edge WebView2 Runtime وأعد فتح التطبيق؛ لا تحذف بياناتك.</p>
                  )}
                </div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                آخر أحداث محلية: {runtimeDiagnostics.length}
                {` · أحداث سجل الصفحات: ${pdfPageRenderEvents.length}`}
                {isAndroidTauri ? ` · عينات حدود Canvas: ${androidCanvasBoundsSamples.length}` : ''}
                {' · لا تُسجل أسماء الملفات أو محتواها.'}
              </span>
              <div className="flex flex-wrap gap-2">
                {isAndroidTauri && (
                  <>
                    <button type="button" data-testid="button-share-android-pdf-report" onClick={() => void sharePdfRuntimeReport()} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs hover:bg-secondary">
                      <Share2 className="size-4" />حفظ التقرير على الجهاز
                    </button>
                    <button type="button" data-testid="button-copy-android-pdf-report" onClick={() => void copyPdfRuntimeReport()} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs hover:bg-secondary">
                      <ClipboardCopy className="size-4" />نسخ التقرير
                    </button>
                  </>
                )}
                <button type="button" data-testid="button-export-pdf-runtime-report" onClick={downloadPdfRuntimeReport} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs hover:bg-secondary">
                  <HardDrive className="size-4" />{isAndroidTauri ? 'عرض التقرير للنسخ' : 'تنزيل تقرير التشخيص'}
                </button>
              </div>
            </div>
            {isAndroidTauri && (
              <p className="mt-2 text-xs text-muted-foreground">
                يتضمن التقرير إعدادات الأداء الحالية وقراءات الوضعين المحفوظة. للحفظ على Android جرّب «حفظ التقرير على الجهاز»؛ وإذا لم تتوفر المشاركة أو تعذر النسخ، افتح التقرير واضغط مطولًا على النص.
              </p>
            )}
            {pdfRuntimeReportText && (
              <div data-testid="pdf-runtime-report-preview" className="mt-3 space-y-2 rounded-lg border border-border bg-background/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium">تقرير تشخيص آمن للنسخ</p>
                  <button type="button" onClick={() => setPdfRuntimeReportText(null)} className="min-h-8 rounded-md px-2 text-xs text-muted-foreground hover:bg-secondary">إخفاء</button>
                </div>
                <p className="text-xs text-muted-foreground">اضغط مطولًا داخل النص، اختر «تحديد الكل» ثم «نسخ». التقرير لا يحتوي على اسم الملف أو صفحات PDF نفسها.</p>
                <textarea
                  data-testid="textarea-pdf-runtime-report"
                  aria-label="تقرير تشخيص PDF"
                  readOnly
                  value={pdfRuntimeReportText}
                  onFocus={(event) => event.currentTarget.select()}
                  rows={8}
                  dir="ltr"
                  className="w-full max-h-64 resize-y overflow-auto rounded-md border border-input bg-background p-2 font-mono text-[10px] leading-4"
                />
              </div>
            )}
            {pdfPageRenderEvents.length > 0 && (
              <div data-testid="android-pdf-page-render-events" className="mt-3 border-t border-border pt-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">سجل محلي يربط مصدر المعاينة وقياس تحديث PageSlot بتنظيف الصفحة وتركيبها ورسمها. الوقت الرتيب مشترك بين الأحداث.</p>
                  <button type="button" data-testid="button-clear-android-page-trace"
                    onClick={clearAndroidPdfPageRenderEvents}
                    className="min-h-8 rounded-lg border border-border px-2 text-xs hover:bg-secondary">مسح سجل الصفحات</button>
                </div>
                <ul className="space-y-1.5 text-xs">
                  {pdfPageRenderEvents.slice(-12).reverse().map((event, index) => (
                    <li key={`${event.monotonicMs ?? event.occurredAt}-${index}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-muted-foreground">
                      <span>
                        {event.occurredAt.slice(11, 23)} · الصفحة {event.pageNumber} · {
                          event.phase === 'active-page' ? 'تغيرت الصفحة النشطة'
                            : event.phase === 'page-slot-commit' ? 'تحديث PageSlot'
                            : event.phase === 'page-canvas-mounted' ? 'تفعيل لوحة الصفحة'
                              : event.phase === 'canvas-cleared' ? 'مسح لوحة الصفحة السابقة'
                                : event.phase === 'blank-placeholder' ? 'وصلت الصفحة بلا معاينة'
                              : event.phase === 'scroll-summary' ? 'ملخص حركة التمرير X/Y'
                                    : event.phase === 'virtualization-check' ? 'صفحات ظاهرة لم تُركّب بعد إطارين'
                                      : event.phase === 'main-thread-longtask' ? 'مهمة طويلة على الخيط الرئيسي'
                                : event.phase === 'geometry-change' ? 'تغير قياس الصفحة'
                              : event.phase === 'placeholder-painted'
                                ? event.source === 'memory-preview' ? 'وصلت بمعاينة الذاكرة'
                                  : event.source === 'raster-cache' ? 'وصلت برسم كامل من الذاكرة' : 'عرض عنصر مخزن'
                                : event.phase === 'preview-read'
                                  ? event.source === 'disk-preview' ? 'وُجدت معاينة في التخزين' : 'لا توجد معاينة في التخزين'
                                  : event.phase === 'preview-decoded' ? 'فك صورة المعاينة'
                                      : event.phase === 'preview-decode-failed' ? 'تعذر فك صورة المعاينة'
                                    : event.phase === 'preview-painted'
                                      ? event.source === 'disk-preview' ? 'وصلت بمعاينة التخزين' : 'رسم المعاينة'
                                        : event.phase === 'quality-recovery' ? 'زمن استعادة الوضوح بعد السحب'
                                      : event.phase === 'frame-stall' ? 'إطار متأخر أثناء الحركة'
                                        : event.phase === 'started' ? 'بدأ الرسم الكامل'
                                          : event.phase === 'render-complete' || event.phase === 'rendered' ? 'اكتمل الرسم'
                                            : event.phase === 'cancelled'
                                              ? `أُلغي الرسم${event.cancellationReason
                                                ? ` · ${event.cancellationReason === 'scroll-hold' ? 'أثناء الحركة'
                                                  : event.cancellationReason === 'visible-page-priority' ? 'تقدمت صفحة ظاهرة'
                                                    : event.cancellationReason === 'component-replaced' ? 'تغيّرت الصفحة أو الإعدادات' : 'إلغاء PDF.js'}`
                                                : ''}`
                                              : `فشل الرسم${event.errorName ? ` (${event.errorName})` : ''}`
                        }
                        {event.source ? ` · ${event.source === 'raster-cache' ? 'كاش الرسم'
                          : event.source === 'memory-preview' ? 'معاينة الذاكرة'
                            : event.source === 'disk-preview' ? 'معاينة الجهاز'
                              : event.source === 'white-background' ? 'خلفية بيضاء'
                                : event.source === 'disk-miss' ? 'لا توجد معاينة' : 'معاينة مولّدة'}` : ''}
                        {event.scrollHeld ? ' · الحركة مستمرة' : ''}
                        {event.monotonicMs != null ? ` · t+${event.monotonicMs}ms` : ''}
                        {event.regionLeft != null && event.regionTop != null
                          ? ` · Canvas (${event.regionLeft}, ${event.regionTop}) ${event.regionWidth ?? '—'}×${event.regionHeight ?? '—'}px`
                          : ''}
                        {event.motionProfile
                          ? ` · ${event.motionProfile === 'slow' ? 'سحب بطيء' : event.motionProfile === 'fast' ? 'سحب سريع' : 'حركة مختلطة'}${event.scrollDirection ? ` ${event.scrollDirection}` : ''}`
                          : ''}
                        {event.priority != null ? ` · أولوية ${event.priority}` : ''}
                        {event.phase === 'page-slot-commit'
                          ? ` · ${event.pageSlotRenderPhase === 'mount' ? 'تركيب' : 'تحديث'} ${event.pageSlotIsCurrent ? 'الصفحة الحالية' : 'صفحة مجاورة'} · الحالية ${event.currentPageNumber ?? '—'} · ${event.pageSlotSurface ?? '—'} · مرئي ${event.pageSlotVisible ? 'نعم' : 'لا'} · حي ${event.pageSlotLive ? 'نعم' : 'لا'}`
                          : ''}
                      </span>
                      <span className="font-mono-num">
                        {event.phase === 'page-slot-commit'
                          ? `مدة تصيير PageSlot ${event.pageSlotRenderDurationMs ?? '—'}ms`
                          : event.phase === 'quality-recovery'
                          ? `${event.motionProfile === 'fast' ? 'سحب سريع' : event.motionProfile === 'slow' ? 'سحب بطيء' : 'حركة مختلطة'} · ${event.cacheHit ? 'الرسم الكامل من الكاش' : 'اكتمال رسم PDF.js'} · من نهاية السحب إلى الوضوح الكامل ${event.durationMs ?? '—'}ms`
                          : event.phase === 'scroll-summary'
                          ? `X ${event.scrollStartLeft ?? '—'}→${event.scrollEndLeft ?? '—'}px (${event.scrollMinLeft ?? '—'}…${event.scrollMaxLeft ?? '—'}) · Y ${event.scrollStartTop ?? '—'}→${event.scrollEndTop ?? '—'}px · ${event.scrollEventCount ?? 0} حدث · ${event.motionProfile === 'slow' ? 'بطيء' : event.motionProfile === 'fast' ? 'سريع' : event.motionProfile === 'mixed' ? 'مختلط' : '—'} ${event.scrollDirection === 'up' ? 'لأعلى' : event.scrollDirection === 'down' ? 'لأسفل' : event.scrollDirection === 'left' ? 'يسارًا' : event.scrollDirection === 'right' ? 'يمينًا' : event.scrollDirection === 'mixed' ? 'اتجاهات متعددة' : ''} · سرعة قصوى ${event.maxScrollSpeedPxPerMs ?? '—'}px/ms · نطاق فوري ${event.rangeSyncCount ?? 0}×/${event.rangeSyncTotalMs ?? 0}ms، أقصى ${event.rangeSyncMaxMs ?? '—'}ms · قياس rAF ${event.frameMeasureCount ?? 0}×/${event.frameMeasureTotalMs ?? 0}ms، أقصى ${event.frameMeasureMaxMs ?? '—'}ms · drawImage أثناء السحب السريع ${event.fastScrollDrawImageCount ?? 0}×، مجموع ${event.fastScrollDrawImageTotalMs ?? 0}ms، أقصى ${event.fastScrollDrawImageMaxMs ?? 0}ms · وضع ${event.fastScrollPreviewOnlyExperiment ? 'التجربة' : 'الأساس'} · فحوص Virtualization ${event.virtualizationCheckCount ?? 0}، فحوص بها نقص ${event.virtualizationMissingCheckCount ?? 0}، صفحات غابت مؤقتًا ${event.virtualizationTransientMissingPages ?? 0} · لمس ${event.touchPointerEvents ?? 0} pointer/${event.touchDomEvents ?? 0} DOM · قلم ${event.penEvents ?? 0} حدث/${event.penFrames ?? 0} إطار/${event.penStalls ?? 0} تقطع${event.horizontalPanLocked ? ' · القفل مفعّل' : ' · القفل غير مفعّل'}${event.flingHeld ? ' · شمل انزلاقًا بعد الرفع' : ''}`
                          : event.phase === 'geometry-change'
                            ? `المقاس ${event.previousPageWidth ?? '—'}×${event.previousPageHeight ?? '—'}→${event.pageWidth ?? '—'}×${event.pageHeight ?? '—'} · موضع X ${event.previousPageLeft ?? '—'}→${event.pageLeft ?? '—'}px · Y التمرير ${event.scrollTopBefore ?? '—'}→${event.scrollTopAfter ?? '—'}px`
                            : event.phase === 'virtualization-check'
                              ? `مرئي ${event.visiblePageFirst ?? '—'}–${event.visiblePageLast ?? '—'}: متوقع ${event.visiblePageCount ?? '—'}، عناصر Canvas ${event.mountedVisiblePageCount ?? '—'}، ناقص ${event.missingVisiblePageCount ?? '—'} بعد ${event.virtualizationCheckDelayFrames ?? '—'} إطار`
                            : ''}
                        {event.canvasWidth && event.canvasHeight ? `${event.canvasWidth}×${event.canvasHeight}px · ` : ''}
                        {event.renderScale != null || event.scale != null
                          ? `المقياس ${event.renderScale?.toFixed(2) ?? event.scale?.toFixed(2)}`
                          : ''}
                        {event.phase !== 'quality-recovery' && event.durationMs != null ? ` · ${event.phase === 'frame-stall' ? 'فاصل الإطار' : 'المدة'} ${event.durationMs}ms` : ''}
                        {event.queueWaitMs != null ? ` · انتظار ${Math.round(event.queueWaitMs)}ms` : ''}
                        {event.pageLookupMs != null ? ` · جلب الصفحة ${Math.round(event.pageLookupMs)}ms` : ''}
                        {event.rasterDurationMs != null ? ` · رسم PDF.js ${Math.round(event.rasterDurationMs)}ms` : ''}
                        {event.phase === 'frame-stall' || event.phase === 'main-thread-longtask'
                          ? ` · مهام PDF.js ${event.activePdfjsTasks ?? 0} · خانات ${event.activeRenderSlots ?? 0} · طابور ${event.queuedRenderJobs ?? 0} (كامل ${event.activeFullRenders ?? 0}/${event.queuedFullRenders ?? 0}، معاينة ${event.activePreviewRenders ?? 0}/${event.queuedPreviewRenders ?? 0}، بلاطات ${event.activeTileRenders ?? 0}/${event.queuedTileRenders ?? 0}) · نطاق ${event.rangeSyncCount ?? 0}× أقصى ${event.rangeSyncMaxMs ?? '—'}ms · قياس ${event.frameMeasureCount ?? 0}× أقصى ${event.frameMeasureMaxMs ?? '—'}ms${event.workStartMonotonicMs != null ? ` · بدأ عند ${event.workStartMonotonicMs}ms` : ''}${event.touchActive ? ' · لمس نشط' : ''}${event.penActive ? ' · قلم نشط' : ''}`
                          : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {runtimeDiagnostics.length > 0 && (
              <ul className="mt-3 space-y-1.5 border-t border-border pt-3 text-xs">
                {runtimeDiagnostics.slice(-4).reverse().map((event, index) => (
                  <li key={`${event.occurredAt}-${index}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-muted-foreground">
                    <span>{event.outcome === 'error' ? 'خطأ' : event.outcome === 'warning' ? 'تنبيه إعداد محلي' : 'نجاح'} · <span className="font-mono-num">{event.code}</span>{event.valueType ? ` · النوع: ${event.valueType}` : ''}</span>
                    <span className="font-mono-num">{event.runtime.engine} {event.runtime.engineVersion ?? ''} · PDF.js {event.runtime.pdfjsVersion} · تكرار {event.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </SettingCard>
        </div>
      );
      case 'data': return (
        <div className="space-y-3">
          <SettingCard id="backup-export" title="تصدير نسخة احتياطية محلية" description="تشمل النسخة ملفات PDF الأصلية والسبورات والتعليقات والإعدادات. قد يكون حجمها كبيرًا؛ احفظها على قرص موثوق.">
            <button type="button" data-testid="button-export-backup" disabled={backupBusy || (backupEncrypt && !backupPassphraseReady)} onClick={downloadBackup} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm text-primary-foreground disabled:opacity-50">
              <HardDrive className="size-4" />{backupBusy ? 'جارٍ إنشاء النسخة…' : backupEncrypt ? 'تنزيل النسخة المشفرة' : 'تنزيل النسخة الاحتياطية'}
            </button>
            <div className="mt-3 space-y-2 rounded-lg border border-border bg-background/40 p-3">
              <label className="flex items-center gap-2 text-xs">
                <input data-testid="checkbox-encrypt-backup" type="checkbox" checked={backupEncrypt} onChange={(event) => setBackupEncrypt(event.target.checked)} />
                تشفير النسخة بكلمة مرور (اختياري)
              </label>
              <p className="text-xs text-muted-foreground">النسخ غير المشفرة تبقى كما هي وتُستعاد كما اعتدت. النسخة المشفرة لا تُفتح ولا تُستعاد بدون كلمة المرور، لذا احفظها في مكان آمن.</p>
              {backupEncrypt && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <input data-testid="input-backup-passphrase" type="password" autoComplete="new-password" value={backupPassphrase} onChange={(event) => setBackupPassphrase(event.target.value)} placeholder={`كلمة المرور (${MIN_BACKUP_PASSPHRASE_LENGTH} أحرف على الأقل)`} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
                  <input data-testid="input-backup-passphrase-confirm" type="password" autoComplete="new-password" value={backupPassphraseConfirm} onChange={(event) => setBackupPassphraseConfirm(event.target.value)} placeholder="تأكيد كلمة المرور" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
                </div>
              )}
              {backupEncrypt && backupPassphraseConfirm.length > 0 && !backupPassphraseReady && (
                <p className="text-xs text-destructive">كلمتا المرور غير متطابقتين أو أقصر من {MIN_BACKUP_PASSPHRASE_LENGTH} أحرف.</p>
              )}
            </div>
          </SettingCard>
          <SettingCard id="backup-import" title="استعادة نسخة احتياطية" description="الاستعادة تستبدل المكتبة والإعدادات الحالية بمحتوى الملف؛ تأكد من وجود نسخة إضافية قبل المتابعة.">
            <div className="flex flex-wrap items-center gap-3">
              <input data-testid="input-import-backup" type="file" accept=".json,application/json" onChange={(event) => { void selectBackupFile(event.target.files?.[0] ?? null); }} className="max-w-full text-xs file:me-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-foreground" />
              <button type="button" data-testid="button-restore-backup" disabled={!pendingBackup || backupBusy || (pendingBackupEncrypted && !restorePassphrase)} onClick={() => setConfirmRestore(true)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm disabled:opacity-40 hover:bg-secondary">
                <Upload className="size-4" />استعادة الملف المحدد
              </button>
              {pendingBackup && <span className="text-xs text-muted-foreground">{pendingBackup.name} · {formatBytes(pendingBackup.size)}</span>}
            </div>
            {pendingBackupEncrypted && (
              <div className="mt-3 space-y-2 rounded-lg border border-[hsl(var(--gold)/.35)] bg-[hsl(var(--gold)/.05)] p-3">
                <p className="text-xs text-muted-foreground">هذه النسخة مشفرة. أدخل كلمة المرور التي استخدمتها عند تصديرها.</p>
                <input data-testid="input-restore-passphrase" type="password" autoComplete="current-password" value={restorePassphrase} onChange={(event) => setRestorePassphrase(event.target.value)} placeholder="كلمة مرور النسخة" className="w-full max-w-sm rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
            )}
          </SettingCard>
          <SettingCard id="lesson-transfer" title="نقل درس إلى جهاز آخر" description="يصدّر درسًا واحدًا في ملف واحد: الكتاب والكتابة وصفحات السبورة وآخر موضع. الاستيراد يضيف الدرس فقط ولا يستبدل باقي المكتبة.">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select data-testid="select-lesson-export" value={lessonDocId} onChange={(event) => setLessonDocId(event.target.value)} className="max-w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs">
                  {lessonChoices.length === 0 && <option value="">لا توجد دروس</option>}
                  {lessonChoices.map((doc) => <option key={doc.id} value={doc.id}>{doc.title}</option>)}
                </select>
                <button type="button" data-testid="button-lesson-export" disabled={lessonBusy || !lessonDocId} onClick={() => { void exportLesson(); }} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-primary px-3 text-xs text-primary-foreground disabled:opacity-50"><HardDrive className="size-4" />تصدير الدرس</button>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input data-testid="checkbox-lesson-encrypt" type="checkbox" checked={lessonEncrypt} onChange={(event) => setLessonEncrypt(event.target.checked)} />
                تشفير الملف بكلمة مرور (اختياري)
              </label>
              {lessonEncrypt && <input type="password" autoComplete="new-password" value={lessonPassphrase} onChange={(event) => setLessonPassphrase(event.target.value)} placeholder={`كلمة المرور (${MIN_BACKUP_PASSPHRASE_LENGTH} أحرف على الأقل)`} className="w-full max-w-sm rounded-lg border border-border bg-background px-3 py-2 text-sm" />}
              <div className="space-y-2 rounded-lg border border-border bg-background/40 p-3 text-xs">
                <p className="font-medium">استيراد درس</p>
                <input data-testid="input-lesson-import" type="file" accept=".json,application/json" onChange={(event) => { void selectLessonFile(event.target.files?.[0] ?? null); }} className="max-w-full text-xs file:me-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-foreground" />
                {lessonImportEncrypted && <input type="password" autoComplete="current-password" value={lessonImportPassphrase} onChange={(event) => setLessonImportPassphrase(event.target.value)} placeholder="كلمة مرور الملف" className="w-full max-w-sm rounded-lg border border-border bg-background px-3 py-2 text-sm" />}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground">لو الدرس موجود عندي:</span>
                  <select data-testid="select-lesson-import-mode" value={lessonImportMode} onChange={(event) => setLessonImportMode(event.target.value as LessonImportMode)} className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs">
                    <option value="copy">أضفه كنسخة جديدة (آمن)</option>
                    <option value="replace">حدّث الدرس الموجود (يستبدل كتابته الحالية)</option>
                  </select>
                  <button type="button" data-testid="button-lesson-import" disabled={lessonBusy || !lessonImportFile || (lessonImportEncrypted && !lessonImportPassphrase)} onClick={() => { void importLesson(); }} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs disabled:opacity-40 hover:bg-secondary"><Upload className="size-4" />استيراد</button>
                </div>
              </div>
            </div>
          </SettingCard>
          <SettingCard id="auto-backup" title="نسخ احتياطي تلقائي" description="نسخة داخلية دورية لتعليقاتك وسبوراتك وبيانات ملفاتك وإعداداتك، محفوظة في قاعدة بيانات منفصلة عن المكتبة. لا تنسخ ملفات PDF نفسها، فحجمها صغير.">
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-sm">
                <input data-testid="checkbox-auto-backup" type="checkbox" checked={autoBackupSettings.enabled} onChange={(event) => setAutoBackupSettings(saveAutoBackupSettings({ enabled: event.target.checked }))} />
                تشغيل النسخ التلقائي
              </label>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-muted-foreground">كل</span>
                <select
                  data-testid="select-auto-backup-interval"
                  value={autoBackupSettings.intervalHours}
                  onChange={(event) => setAutoBackupSettings(saveAutoBackupSettings({ intervalHours: Number(event.target.value) }))}
                  className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
                >
                  {AUTO_BACKUP_INTERVAL_OPTIONS.map((hours) => (
                    <option key={hours} value={hours}>{AUTO_BACKUP_INTERVAL_LABELS[hours] ?? `${hours}`}</option>
                  ))}
                </select>
                <button type="button" data-testid="button-auto-backup-now" disabled={autoBackupBusy} onClick={createAutoBackupNow} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs disabled:opacity-40 hover:bg-secondary">
                  <HardDrive className="size-4" />نسخ الآن
                </button>
              </div>
              {folderBackupSupported() && (
                <div data-testid="auto-backup-folder" className="space-y-2 rounded-lg border border-border bg-background/40 p-3 text-xs">
                  <p className="font-medium">مجلد خارجي (نسخة كاملة مع ملفات PDF)</p>
                  <p dir="ltr" className="break-all text-muted-foreground">{describeAutoBackupFolder(autoBackupSettings.folderPath) || 'لم يتم اختيار مجلد'}</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" data-testid="button-auto-backup-folder" onClick={() => { void pickAutoBackupFolder(); }} className="rounded-lg border border-border px-3 py-1.5 hover:bg-secondary">{autoBackupSettings.folderPath ? 'تغيير المجلد' : 'اختيار مجلد'}</button>
                    {autoBackupSettings.folderPath && <button type="button" onClick={clearAutoBackupFolder} className="rounded-lg border border-border px-3 py-1.5 hover:bg-secondary">إيقاف النسخ للمجلد</button>}
                  </div>
                  {autoBackupSettings.folderPath && !autoBackupSettings.folderLastAt && !autoBackupSettings.folderLastError && <p data-testid="text-auto-backup-folder-never" className="text-muted-foreground">لم تتم أي كتابة في المجلد بعد.</p>}
                  {autoBackupSettings.folderLastAt && !autoBackupSettings.folderLastError && <p className="text-muted-foreground">آخر كتابة في المجلد: {new Date(autoBackupSettings.folderLastAt).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' })}. يحتفظ بآخر 3 ملفات بالتناوب. الملف غير مشفر، فاختر مجلدًا آمنًا.</p>}
                  {autoBackupSettings.folderLastError && <p data-testid="text-auto-backup-folder-error" className="text-destructive">تعذرت الكتابة في المجلد: {autoBackupSettings.folderLastError}. اختر المجلد مرة أخرى (على ويندوز يبقى الوصول بعد إعادة الفتح داخل المستندات أو سطح المكتب أو التنزيلات).</p>}
                </div>
              )}
              <p data-testid="text-auto-backup-status" className="text-xs text-muted-foreground">نسخة داخلية (بدون ملفات PDF): {autoBackupStatusText(autoBackupSettings)}</p>
              {autoBackupList.length > 0 && (
                <ul className="space-y-2">
                  {autoBackupList.map((snapshot) => (
                    <li key={snapshot.id} data-testid="row-auto-backup" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/40 p-2 text-xs">
                      <span className="font-mono-num">
                        {new Date(snapshot.createdAt).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' })}
                        {' · '}{snapshot.annotationPages} صفحة{' · '}{formatBytes(snapshot.bytes)}
                      </span>
                      <span className="flex items-center gap-2">
                        <button type="button" data-testid="button-restore-auto-backup" disabled={autoBackupBusy} onClick={() => setConfirmAutoRestore(snapshot.id)} className="rounded-lg border border-border px-2 py-1 disabled:opacity-40 hover:bg-secondary">استعادة</button>
                        <button type="button" data-testid="button-delete-auto-backup" disabled={autoBackupBusy} onClick={() => { void removeAutoBackupSnapshot(snapshot.id); }} className="rounded-lg border border-destructive/50 px-2 py-1 text-destructive disabled:opacity-40 hover:bg-destructive/10">حذف</button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-muted-foreground">النسخة التلقائية بتحمي تعليقاتك وسبوراتك لو المكتبة اتلفت أو اتحذفت بالغلط، وبترجع التعليقات للملفات اللي لسه موجودة. مش بديل عن التصدير اليدوي اللي بيحفظ ملفات PDF نفسها كمان.</p>
            </div>
          </SettingCard>
          <SettingCard id="erase-data" title="البيانات المحلية والتخزين">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/40 p-3 text-sm">
                <span className="flex items-center gap-2"><Database className="size-4" />المساحة المستخدمة</span>
                <span data-testid="text-storage-usage" dir="ltr" className="font-mono-num text-xs">{storage ? `${formatBytes(storage.usage)} / ${formatBytes(storage.quota)}` : 'غير متاح'}</span>
              </div>
              <p className="text-xs text-muted-foreground">{storage?.persisted ? 'التخزين الدائم مفعّل.' : 'قد يحذف المتصفح البيانات عند امتلاء المساحة. يمكنك طلب التخزين الدائم من هذا الجهاز.'}</p>
              {!storage?.persisted && <button type="button" data-testid="button-persist" disabled={storageBusy} onClick={() => requestPersistence().then((value) => { toast({ title: value ? 'تم تفعيل التخزين الدائم' : 'لم يمنح المتصفح التخزين الدائم' }); estimate(); })}
                className="rounded-lg border border-border px-3 py-2 text-xs hover:bg-secondary">طلب تخزين دائم</button>}
              <button type="button" data-testid="button-erase-local-data" onClick={() => setConfirmErase(true)} className="rounded-lg border border-destructive/60 px-4 py-2 text-sm text-destructive hover:bg-destructive/10">حذف المستندات والتعليقات المحلية</button>
              <p className="text-xs text-muted-foreground">هذا الإجراء لا يمسح ملفاتك الأصلية خارج التطبيق ولا يعيد ضبط تفضيلات الواجهة.</p>
            </div>
          </SettingCard>
          <SettingCard id="trash" title="سلة المحذوفات" description={`المستندات المحذوفة تُحفظ هنا كنسخة كاملة (آخر ${TRASH_ENTRY_LIMIT} مستندات) ويمكن استعادتها. لا يغيّر ذلك ملفاتك الأصلية خارج التطبيق.`}>
            <div className="space-y-3">
              {trashEntries.length === 0 ? (
                <p className="text-xs text-muted-foreground">لا توجد مستندات محذوفة.</p>
              ) : (
                <ul data-testid="list-trash-entries" className="space-y-2 text-xs">
                  {trashEntries.map((entry) => (
                    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/40 p-2">
                      <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                      <span dir="ltr" className="font-mono-num text-muted-foreground">{new Date(entry.deletedAt).toLocaleString('ar-EG')}</span>
                      <span className="flex gap-2">
                        <button type="button" data-testid={`button-restore-trash-${entry.id}`} onClick={() => restoreTrashEntry(entry)} className="rounded-lg border border-border px-2.5 py-1.5 hover:bg-secondary">استعادة</button>
                        <button type="button" data-testid={`button-purge-trash-${entry.id}`} onClick={() => purgeTrashEntry(entry)} className="rounded-lg border border-destructive/60 px-2.5 py-1.5 text-destructive hover:bg-destructive/10">حذف نهائي</button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {trashEntries.length > 0 && (
                <button type="button" data-testid="button-empty-trash" onClick={() => setConfirmEmptyTrash(true)} className="rounded-lg border border-destructive/60 px-3 py-2 text-xs text-destructive hover:bg-destructive/10">تفريغ السلة</button>
              )}
            </div>
          </SettingCard>
          <SettingCard id="audit-log" title="سجل الأحداث المحلي" description="يسجّل النسخ الاحتياطي والحذف والربط بين الأجهزة محليًا في تخزين منفصل، ولا يُحذف مع مسح المكتبة ولا يدخل داخل ملف النسخة الاحتياطية. لا يمكن مسحه من داخل التطبيق؛ الأحدث فقط يظهر، والأقدم يُستبدل تلقائيًا عند بلوغ 500 حدث.">
            <div className="space-y-3">
              {auditEvents.length === 0 ? (
                <p className="text-xs text-muted-foreground">لا توجد أحداث مسجّلة بعد.</p>
              ) : (
                <ul data-testid="list-audit-events" className="space-y-1.5 text-xs text-muted-foreground">
                  {auditEvents.map((event) => (
                    <li key={event.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span>{AUDIT_EVENT_LABELS[event.type] ?? event.type}</span>
                      <span dir="ltr" className="font-mono-num">{new Date(event.at).toLocaleString('ar-EG')}</span>
                    </li>
                  ))}
                </ul>
              )}
              {auditChain && auditEvents.length > 0 && (
                <p data-testid="text-audit-chain-status" className={auditChain.ok ? 'text-xs text-muted-foreground' : 'text-xs text-destructive'}>
                  {!auditChain.ok
                    ? 'سلسلة السجل غير متصلة؛ قد تكون بعض الأحداث عُدّلت من خارج التطبيق.'
                    : auditChain.checked > 0
                      ? `تم التحقق من سلسلة السجل (${auditChain.checked} رابطًا). لا يمكن مسح السجل من داخل التطبيق.`
                      : 'السجل مختوم بالتتابع من أول حدث. لا يمكن مسحه من داخل التطبيق.'}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" data-testid="button-download-audit-log" onClick={downloadAuditLog} className="rounded-lg border border-border px-3 py-2 text-xs hover:bg-secondary">تنزيل السجل</button>
              </div>
            </div>
          </SettingCard>
          <SettingCard id="reset-all" title="إعادة إعدادات التطبيق">
            <p className="mb-3 text-xs text-muted-foreground">يعيد تفضيلات التطبيق فقط. تبقى ملفات المكتبة والتعليقات وسجل الحاسبة وحالة كل مستند محفوظة.</p>
            <button type="button" data-testid="button-reset-all-settings" onClick={() => setConfirmReset(true)} className="rounded-lg border border-destructive/60 px-4 py-2 text-sm text-destructive hover:bg-destructive/10">إعادة كل الإعدادات</button>
          </SettingCard>
        </div>
      );
      case 'about': return (
        <div className="space-y-3">
          <SettingCard id="about-app" title="استوديو ابوالوفا">
            <div className="mb-3 rounded-lg border border-[hsl(var(--gold)/.3)] bg-[hsl(var(--gold)/.05)] p-3">
              <span className="text-xs text-muted-foreground">إعداد وتطوير</span>
              <p dir="rtl" className="mt-1 font-display text-base font-semibold text-foreground">دكتور عبدالرحمن ابوالوفا</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-background/40 p-3"><span className="text-xs text-muted-foreground">الإصدار</span><p className="mt-1 font-mono-num">{desktopRuntime ? '1.0.0 · Tauri Desktop' : '0.0.0 · Web prototype'}</p></div>
              <div className="rounded-lg border border-border bg-background/40 p-3"><span className="text-xs text-muted-foreground">حالة البيانات</span><p className="mt-1 flex items-center gap-2"><ShieldCheck className="size-4 text-[hsl(var(--petrol))]" />محلية على هذا الجهاز</p></div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{desktopRuntime
              ? 'تطبيق سطح مكتب Tauri بملفات الواجهة ومحرك PDF المضمّنة محليًا. لا توجد حسابات أو مزامنة سحابية أو تحليلات أو API بعيد.'
              : 'هذه معاينة ويب وليست ملف Windows EXE. نسخة سطح المكتب تُبنى كتطبيق Tauri منفصل، ولا تتصل بخدمات سحابية.'}</p>
          </SettingCard>
          <SettingCard id="about-storage" title="التخزين">
            <p className="text-sm text-muted-foreground">{storage
              ? `${formatBytes(storage.usage)} مستخدمة من ${formatBytes(storage.quota)} متاحة ${desktopRuntime ? 'في التطبيق' : 'في المتصفح'}.`
              : desktopRuntime ? 'تقدير مساحة التخزين غير متاح في هذا الإصدار.' : 'المتصفح لا يوفّر تقديرًا لمساحة التخزين.'}</p>
            <p className="mt-2 text-sm text-muted-foreground">{desktopRuntime
              ? 'تخزين نسخة الويب منفصل. لنقل مكتبتك، صدّر نسخة احتياطية من المعاينة ثم استوردها من قسم البيانات والنسخ الاحتياطي.'
              : 'لنقل مكتبتك إلى نسخة سطح المكتب لاحقًا، صدّر نسخة احتياطية من قسم البيانات والنسخ الاحتياطي.'}</p>
          </SettingCard>
        </div>
      );
      default: return null;
    }
  };

  const quickControls = (
    <QuickControlCenter
      inputMode={inputMode}
      onInputMode={(mode) => { setInputMode(mode); markSaved(); }}
      scrollPreset={scrollSettings.preset}
      onScrollPreset={(preset) => updateScroll({ preset })}
      penSize={toolPrefs?.level ?? 1}
      onPenSize={(level) => updateToolPrefs({ level })}
      toolbarOpacity={toolbarPresentation.opacity}
      onToolbarOpacity={(opacity) => updateToolbarPresentation({ opacity })}
      calculatorVisible={calc.open}
      onToggleCalculator={calc.toggle}
      laserVisible={remote.presenter.visible}
      onToggleLaser={() => remote.setPresenter({ ...remote.presenter, visible: !remote.presenter.visible })}
      onOpenSettings={(section) => setActiveSection(section)}
    />
  );

  return (
    <>
      <SettingsCenterShell
        {...searchProps}
        quickControls={quickControls}
        title={t('مركز الإعدادات', 'Settings center')}
        description={settings.language === 'en'
          ? navDescriptionEnglish[activeSection]?.[1] ?? activeLabel ?? ''
          : descriptions[activeSection] ?? activeLabel ?? ''}
        searchLabel={t('ابحث عن إعداد', 'Search settings')}
        searchPlaceholder={t('مثال: مسافة أيقونات الراديال أو حجم القلم أو سرعة التمرير…', 'For example: radial icon spacing, pen size, or scroll speed…')}
        noResultsLabel={t('لا توجد إعدادات مطابقة. جرّب كلمات مختلفة.', 'No matching settings. Try different words.')}
        resultsLabel={t('نتائج البحث', 'Search results')}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">{t('التغييرات تُحفظ تلقائيًا في التخزين المحلي.', 'Changes are saved automatically on this device.')}</p>
          {activeSection !== 'data' && activeSection !== 'about' && activeSection !== 'system-control-bar' && (
            <button type="button" data-testid="button-reset-category" onClick={() => sectionReset(activeSection)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">
              <RotateCcw className="size-3.5" />{t('إعادة ضبط هذا القسم', 'Reset this section')}
            </button>
          )}
        </div>
        {renderPanel()}
      </SettingsCenterShell>
      <Suspense fallback={null}>
        <StickerLibraryDialog open={stickerLibraryOpen} onOpenChange={setStickerLibraryOpen} />
      </Suspense>
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="إعادة كل إعدادات التطبيق؟"
        description="سيتم إرجاع تفضيلات الواجهة والأدوات إلى الافتراضي. لن تُحذف ملفات PDF أو التعليقات أو سجل الحاسبة أو حالة كل مستند."
        confirmLabel="إعادة الإعدادات"
        onConfirm={resetAllSettings}
      />
      <ConfirmDialog
        open={confirmErase}
        onOpenChange={setConfirmErase}
        title="حذف ملفات المكتبة والتعليقات؟"
        description="هذا يحذف مستندات التطبيق المحلية والملفات الأصلية المخزنة والتعليقات والمجلدات، ويُفرّغ سلة المحذوفات. لا يمكن التراجع؛ صدّر نسخة احتياطية أولًا إذا احتجت إليها."
        confirmLabel="حذف البيانات المحلية"
        onConfirm={eraseLibrary}
      />
      <ConfirmDialog
        open={confirmEmptyTrash}
        onOpenChange={setConfirmEmptyTrash}
        title="تفريغ سلة المحذوفات؟"
        description="ستُحذف النسخ المحفوظة من المستندات المحذوفة نهائيًا. لا يمكن التراجع بعد ذلك."
        confirmLabel="تفريغ السلة"
        onConfirm={emptyTrash}
      />
      <ConfirmDialog
        open={confirmAutoRestore !== null}
        onOpenChange={(open) => { if (!open) setConfirmAutoRestore(null); }}
        title="استعادة التعليقات من نسخة تلقائية؟"
        description="سيتم استبدال التعليقات الحالية للصفحات الموجودة في النسخة. ملفات PDF والإعدادات لن تتغير."
        confirmLabel={autoBackupBusy ? 'جارٍ الاستعادة…' : 'استعادة التعليقات'}
        onConfirm={restoreAutoBackup}
      />
      <ConfirmDialog
        open={confirmRestore}
        onOpenChange={setConfirmRestore}
        title="استبدال البيانات الحالية؟"
        description={pendingBackup ? `سيتم استبدال المكتبة والإعدادات بالنسخة «${pendingBackup.name}».${pendingBackupEncrypted ? ' النسخة مشفرة وستُفتح بكلمة المرور المدخلة.' : ''} هذه الخطوة لا يمكن التراجع عنها.` : 'اختر ملف نسخة احتياطية أولًا.'}
        confirmLabel={backupBusy ? 'جارٍ الاستعادة…' : 'استعادة واستبدال'}
        onConfirm={restoreBackup}
      />
    </>
  );
}
