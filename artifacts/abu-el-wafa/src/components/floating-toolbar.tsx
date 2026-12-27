import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode, type SVGProps } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen, Brush as BrushIcon, Circle, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Eye, GripVertical, Hand, Highlighter, Minus, MousePointer2, Move, MoveUpRight,
  PanelBottom, PanelLeft, Crosshair, Keyboard, Maximize, Maximize2, Minimize2, CircleDot, CircleOff, PanelRight, PanelTop, PenTool, Pencil, Redo2, Square, Trash2, Type, Undo2, EyeOff, Eraser as ClearIcon, X, Calculator as CalcIcon, Presentation, MoveVertical, MoreHorizontal,
  Shapes, SlidersHorizontal, ClipboardCheck, Triangle, Hexagon, StretchHorizontal, ZoomIn, ZoomOut, Spline,
  Pentagon, Octagon, Diamond, Box, Cuboid, Cylinder, Cone, Pyramid, Star,
  Ruler, Lock, Unlock, Sticker, History,
} from 'lucide-react';
import { AnnShape } from '@/components/annotation-layer';
import { HIGHLIGHT_COLORS, INK_COLORS, INK_PALETTE, PEN_BRUSHES, PENCIL_BRUSHES, SHAPES, type Brush, type EraserMode, type ShapeTool, type Tool } from '@/lib/annotations';
import { BRUSH_STUDIO_PRESETS, type BrushStudioFamily, type BrushStudioPreset, type BrushStudioState } from '@/lib/brush-studio';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { InputMode } from '@/hooks/use-input-mode';
import { POINTER_COLORS, type ActionId, type PointerStyle } from '@/lib/remote';
import { SmartDockFrame } from '@/components/smart-dock-frame';
import { EraserCircle, StrokeSample, ToolSizeControl, WedgeSizeSlider } from '@/components/tool-size-control';
import { CaptureRange } from '@/components/capture-range';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import {
  SMART_DOCK_CATALOG, type SmartDockConfig, type SmartDockEntry, type SmartDockToolId,
} from '@/lib/smart-dock-settings';
import { DEFAULT_TOOLBAR_ICON_SIZES, normalizeToolbarIconSizes, type ToolbarIconSizes } from '@/lib/toolbar-icon-sizes';
import type { DrawingProfileId, DrawingToolProfile } from '@/lib/drawing-tool-settings';
import type { PressureCapability } from '@/lib/pen-settings';
import { radialSwipeStartThreshold, radialToolDragDelta, radialToolScrollDelta, radialToolSettingsPosition, shouldStartPointerDrag, shouldStartRadialSwipe, shouldStartToolbarPan, toolbarPanMomentumStep, toolbarPanPosition, toolbarPopoverPosition, toolbarWheelDelta } from '@/lib/toolbar-scroll';
import {
  isRepeatedQuickColorTap, movePaletteColorSlot, replacePaletteColorSlot, replaceQuickColorSlot,
} from '@/lib/radial-color-actions.mjs';
import { observeToolbarPositionTransitions } from '@/lib/toolbar-reader-occlusion';
import { closedRadialDragDelta, closedRadialOrbitRadius, normalizeClosedRadialItems, type ClosedRadialItem } from '@/lib/closed-radial-items.mjs';
import { isEdgeRadialExpanded, radialEdgeHandleNudge, radialEdgeTuck } from '@/lib/edge-tuck';
import { clampToolbarToBounds, mapToolbarDragOffset, resolveToolbarDragDrop, shouldExpandFloatingBarAfterDrop, toolbarDockAxis, toolbarPositionStyle, type ToolbarDock } from '@/lib/toolbar-position';
import { AnnotationEraserIcon, AnnotationPenIcon } from '@/components/annotation-tool-icons';
import { QuickControlCenter, type QuickControlCenterProps } from '@/components/quick-control-center';
import { MAIN_TOOLBAR_CATALOG, type MainToolbarItem } from '@/components/main-toolbar-customizer';
import type { QuickColorOpacities } from '@/lib/quick-colors';
import { RADIAL_MODERN_3D_ASSET_NAMES, radialModern3DIconIsMirrored } from '@/lib/radial-modern-3d-assets';
import { drawingTipIconId, floatingBar3DIconUrl } from '@/lib/floating-bar-3d-assets';
import { nextRadialOpenLevel, radialNearScreenEdge, type RadialOpenLevel } from '@/lib/radial-open-level';
import {
  matepadArcPathForRange, matepadArcRadiusForVisibleCount, matepadArcVisibleLayout, matepadRadialCanvasSize,
  matepadRadialCenterAnchorOffset, matepadRadialViewportDeltaToLocalOffset,
  matepadToolArcAngleRange, matepadToolArcOffsetForLayout, matepadToolArcSide,
  matepadPinnedArcLevel, normalizeMatepadArcLayout, normalizeMatepadArcOffset, normalizeMatepadArcPinMode,
  resolveMatepadStackedArcGeometry,
  type MatepadArcLayout, type MatepadArcPinMode,
} from '@/lib/matepad-radial-geometry';
import {
  shapeSupportsFill, shapeToolStyle, type ShapeLineStyle, type ShapeToolSettings, type ShapeToolStyle,
} from '@/lib/shape-tool-settings';

const BrushStudioDialog = lazy(() => import('@/components/brush-studio-dialog').then((module) => ({ default: module.BrushStudioDialog })));

export type Dock = ToolbarDock;
export type ToolbarStyle = 'matepad' | 'classic' | 'compact' | 'smart-dock';
export type ToolbarTheme = 'dark' | 'light';
export type ToolbarThemeSetting = ToolbarTheme | 'auto';
export type RadialIconStyle = 'classic' | 'modern3d';
export type ToolbarAnimation = 'fast' | 'normal' | 'slow';
export type MatepadArcOpenAnimation = 'ripple' | 'expand' | 'accordion' | 'slide' | 'spring' | 'fade' | 'none';
export type ToolbarItem = 'select' | 'pen' | 'pencil' | 'highlight' | 'eraser' | 'shapes' | 'text' | 'teacherTools';
export type FloatingBarTool = ToolbarItem | 'undo' | 'redo' | 'ruler' | 'delete' | 'viewControls' | 'my-brushes' | 'sticker-library' | MainToolbarItem;
export type FloatingBarSeparator = 'separator1' | 'separator2' | 'separator3';
export type FloatingBarItem = FloatingBarTool | FloatingBarSeparator | 'palette' | 'strokeWidth';
export type RadialSeparator = 'radialSeparator1' | 'radialSeparator2' | 'radialSeparator3';
type RadialDragMetrics = {
  openCenterX: number;
  openCenterY: number;
  closedCenterXIfArcOnRight: number;
  closedCenterXIfArcOnLeft: number;
  closedCenterY: number;
};
type GripPointerStart = Pick<React.PointerEvent<HTMLElement>, 'button' | 'clientX' | 'clientY' | 'pointerId' | 'currentTarget'> & {
  radialDragMetrics?: RadialDragMetrics;
};
export type RadialMainAction = Exclude<MainToolbarItem, 'page-nav' | 'zoom-controls' | 'quick-controls' | 'presenter'>;
export type RadialUtilityAction =
  | 'previous-page' | 'next-page' | 'undo' | 'redo' | 'zoom-in' | 'zoom-out'
  | 'fit-width' | 'fit-page' | 'zoom-lock' | 'geometry-tools' | 'clear-page'
  | 'delete-selection' | 'clear-laser-dot' | 'toggle-toolbar' | 'previous-tool';
export type RadialToolItem = ToolbarItem | 'laser' | RadialMainAction | RadialUtilityAction;
export type RadialOrderItem = RadialToolItem | RadialSeparator;
export type MatepadArcControlItem =
  | 'quick-color-1' | 'quick-color-2' | 'quick-color-3'
  | 'quick-colors-edit' | 'input-mode' | 'tool-arc-toggle' | 'utility-menu';
export type MatepadArcShapeItem = `shape-${ShapeTool}`;
export type MatepadArcItem = RadialToolItem | MatepadArcControlItem | MatepadArcShapeItem;
export const RADIAL_SEPARATORS: RadialSeparator[] = ['radialSeparator1', 'radialSeparator2', 'radialSeparator3'];
export const MATEPAD_ARC_CONTROL_CATALOG = [
  { id: 'quick-color-1', labelAr: 'اللون السريع ١', labelEn: 'Quick color 1', icon: Circle },
  { id: 'quick-color-2', labelAr: 'اللون السريع ٢', labelEn: 'Quick color 2', icon: Circle },
  { id: 'quick-color-3', labelAr: 'اللون السريع ٣', labelEn: 'Quick color 3', icon: Circle },
  { id: 'quick-colors-edit', labelAr: 'تعديل الألوان السريعة', labelEn: 'Edit quick colors', icon: Pencil },
  { id: 'input-mode', labelAr: 'وضع الكتابة أو السحب', labelEn: 'Write or scroll mode', icon: Hand },
  { id: 'tool-arc-toggle', labelAr: 'إظهار أو إخفاء القوس الأول', labelEn: 'Show or hide first arc', icon: Eye },
  { id: 'utility-menu', labelAr: 'أدوات إضافية', labelEn: 'More toolbar actions', icon: MoreHorizontal },
] as const;
const MATEPAD_ARC_CONTROL_IDS = MATEPAD_ARC_CONTROL_CATALOG.map(({ id }) => id) as MatepadArcControlItem[];
const TOOLBAR_ITEMS: ToolbarItem[] = ['select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes', 'text', 'teacherTools'];
export const RADIAL_MAIN_ACTION_IDS: RadialMainAction[] = [
  'library', 'scientific-library', 'whiteboard', 'calculator', 'chatgpt', 'translator', 'ocr-selection', 'files', 'fullscreen',
  'scroll-settings', 'pen-settings', 'shortcuts', 'toolbar-settings', 'insert-image',
];
export const RADIAL_UTILITY_ACTION_IDS: RadialUtilityAction[] = [
  'previous-page', 'next-page', 'undo', 'redo', 'zoom-in', 'zoom-out',
  'fit-width', 'fit-page', 'zoom-lock', 'geometry-tools', 'clear-page',
  'delete-selection', 'clear-laser-dot', 'toggle-toolbar', 'previous-tool',
];
export const RADIAL_TOOL_IDS: RadialToolItem[] = [
  'select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes', 'text', 'laser', 'teacherTools',
  ...RADIAL_MAIN_ACTION_IDS, ...RADIAL_UTILITY_ACTION_IDS,
];
export interface PenPreset { brush: Brush; color: string; level: number; width?: number }
export interface ToolbarState { dock: Dock; x: number; y: number; positioned: boolean; hidden: boolean; collapsed: boolean; style: ToolbarStyle; matepadArcSide?: 'left' | 'right' }
export const DEFAULT_TOOLBAR: ToolbarState = { dock: 'top', x: 80, y: 80, positioned: false, hidden: false, collapsed: false, style: 'matepad' };
export interface ToolbarPresentation {
  opacity: number; size: 'small' | 'medium' | 'large'; classicRadialSize: number; matepadRadialSize: number; matepadRadialClosedSize: number; matepadIconSpacing: number; matepadArcLayout: MatepadArcLayout;
  matepadArcOpenAnimation: MatepadArcOpenAnimation;
  matepadToolArcOffsetX: number; matepadToolArcOffsetY: number; matepadFixedArcOffsetX: number; matepadFixedArcOffsetY: number;
  matepadToolArcItems: MatepadArcItem[]; matepadFixedArcItems: MatepadArcItem[];
  matepadToolArcScrollOffset: number; matepadFixedArcScrollOffset: number;
  matepadArcPinMode: MatepadArcPinMode; locked: boolean; autoClose: boolean;
  theme: ToolbarThemeSetting; radialIconStyle: RadialIconStyle; floatingBarTheme: ToolbarTheme; floatingBarIconStyle: RadialIconStyle; floatingBarOpacity: number;
  floatingBarAutoCollapse: boolean; floatingBarAutoCollapseDelay: number;
  animationSpeed: ToolbarAnimation; order: ToolbarItem[]; radialOrder: RadialOrderItem[]; floatingBarOrder: FloatingBarItem[]; radialTools: RadialToolItem[]; barTools: FloatingBarTool[]; barVisibleCount: number; barToolsRevision?: number;
  iconSizes: ToolbarIconSizes; closedRadialItems: ClosedRadialItem[]; closedRadialItemsRevision?: number; barVisibleCountRevision?: number; radialToolsRevision?: number;
}
export const CLOSED_RADIAL_SLOTS = 6;
const MATEPAD_TOOL_BUTTON_SIZE = 28;
const MATEPAD_TOOL_HIT_SIZE = 36;
export const DEFAULT_TOOLBAR_PRESENTATION: ToolbarPresentation = {
  opacity: 90, size: 'small', classicRadialSize: 260, matepadRadialSize: 176, matepadRadialClosedSize: 82, matepadIconSpacing: 110, matepadArcLayout: 'stacked',
  matepadArcOpenAnimation: 'ripple',
  matepadToolArcOffsetX: 0, matepadToolArcOffsetY: 0, matepadFixedArcOffsetX: 0, matepadFixedArcOffsetY: 0,
  matepadToolArcItems: ['select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes', 'text', 'laser', 'insert-image'],
  matepadFixedArcItems: [
    ...MATEPAD_ARC_CONTROL_IDS,
    ...RADIAL_TOOL_IDS.filter((item) => !['select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes', 'text', 'laser', 'insert-image'].includes(item)),
    ...SHAPES.map((shape) => `shape-${shape}` as MatepadArcShapeItem),
  ],
  matepadToolArcScrollOffset: 0, matepadFixedArcScrollOffset: 0,
  matepadArcPinMode: 'automatic', locked: false, autoClose: true, theme: 'auto', radialIconStyle: 'classic', animationSpeed: 'normal',
  floatingBarTheme: 'light', floatingBarIconStyle: 'modern3d', floatingBarOpacity: 92,
  floatingBarAutoCollapse: true, floatingBarAutoCollapseDelay: 800,
  order: ['select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes', 'text', 'teacherTools'],
  radialOrder: RADIAL_TOOL_IDS.filter((item) => item !== 'scientific-library'),
  floatingBarOrder: ['palette', 'strokeWidth', 'pen', 'pencil', 'my-brushes', 'highlight', 'eraser', 'select', 'shapes', 'text', 'teacherTools', 'undo', 'redo', 'ruler', 'delete', 'insert-image', 'sticker-library', 'inspiration', 'viewControls', 'pen-settings', 'scroll-settings'],
  radialTools: ['select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes', 'text', 'laser', 'insert-image'],
  barTools: ['select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes', 'text', 'insert-image', 'sticker-library', 'inspiration', 'my-brushes', 'pen-settings', 'scroll-settings'],
  barVisibleCount: 8,
  barVisibleCountRevision: 0,
  barToolsRevision: 5,
  radialToolsRevision: 2,
  closedRadialItems: ['quickColor1', 'quickColor2', 'quickColor3', 'inputMode', 'laser'],
  closedRadialItemsRevision: 1,
  iconSizes: DEFAULT_TOOLBAR_ICON_SIZES,
};
function insertAfterItem<T extends string>(items: T[], item: T, anchor: T): T[] {
  if (items.includes(item)) return items;
  const next = [...items];
  const index = next.indexOf(anchor);
  next.splice(index < 0 ? next.length : index + 1, 0, item);
  return next;
}
function normalizeMatepadArcItems(value: unknown, fallback: MatepadArcItem[]): MatepadArcItem[] {
  if (!Array.isArray(value)) return [...fallback];
  const allowed = new Set<string>([
    ...RADIAL_TOOL_IDS, ...MATEPAD_ARC_CONTROL_IDS, ...SHAPES.map((shape) => `shape-${shape}`),
  ]);
  const normalized = value.filter((item): item is MatepadArcItem => typeof item === 'string' && allowed.has(item));
  return [...new Set(normalized)];
}
export const FLOATING_BAR_TOOLS: FloatingBarTool[] = [
  ...TOOLBAR_ITEMS, 'undo', 'redo', 'ruler', 'delete', 'viewControls',
  'my-brushes', 'sticker-library', ...MAIN_TOOLBAR_CATALOG.map(({ id }) => id),
];
export const FLOATING_BAR_SEPARATORS: FloatingBarSeparator[] = ['separator1', 'separator2', 'separator3'];
export function normalizeToolbarPresentation(value: Partial<ToolbarPresentation> | null | undefined): ToolbarPresentation {
  const rawOrder = Array.isArray(value?.order) ? value.order as unknown as string[] : [];
  const hasRadialTools = Array.isArray(value?.radialTools);
  const hasRadialOrder = Array.isArray(value?.radialOrder);
  const hasBarTools = Array.isArray(value?.barTools);
  const hasFloatingBarOrder = Array.isArray(value?.floatingBarOrder);
  const rawRadialTools = Array.isArray(value?.radialTools) ? value.radialTools as unknown as string[] : [];
  const rawRadialOrder = Array.isArray(value?.radialOrder) ? value.radialOrder as unknown as string[] : [];
  const rawBarTools = Array.isArray(value?.barTools) ? value.barTools as unknown as string[] : [];
  const rawFloatingBarOrder = Array.isArray(value?.floatingBarOrder) ? value.floatingBarOrder as unknown as string[] : [];
  const order: ToolbarItem[] = [];
  const floatingBarOrder: FloatingBarItem[] = [];
  const radialTools: RadialToolItem[] = [];
  const radialOrder: RadialOrderItem[] = [];
  const barTools: FloatingBarTool[] = [];
  for (const item of rawOrder) {
    const normalized: ToolbarItem | null =
      item === 'line' || item === 'arrow' || item === 'curved-arrow' || item === 'rect' || item === 'ellipse' || item === 'circle' || item === 'angle' ? 'shapes'
        : TOOLBAR_ITEMS.includes(item as ToolbarItem) ? item as ToolbarItem : null;
    if (normalized && !order.includes(normalized)) order.push(normalized);
  }
  for (const item of rawFloatingBarOrder) {
    const normalized: FloatingBarItem | null =
      item === 'palette' || item === 'strokeWidth' || FLOATING_BAR_SEPARATORS.includes(item as FloatingBarSeparator) ? item as FloatingBarItem
        : item === 'line' || item === 'arrow' || item === 'curved-arrow' || item === 'rect' || item === 'ellipse' || item === 'circle' || item === 'angle' ? 'shapes'
          : FLOATING_BAR_TOOLS.includes(item as FloatingBarTool) ? item as FloatingBarTool : null;
    if (normalized && !floatingBarOrder.includes(normalized)) floatingBarOrder.push(normalized);
  }
  for (const item of rawRadialTools) {
    const normalized: RadialToolItem | null =
      item === 'line' || item === 'arrow' || item === 'curved-arrow' || item === 'rect' || item === 'ellipse' || item === 'circle' || item === 'angle' ? 'shapes'
        : RADIAL_TOOL_IDS.includes(item as RadialToolItem) ? item as RadialToolItem : null;
    if (normalized && !radialTools.includes(normalized)) radialTools.push(normalized);
  }
  for (const item of rawRadialOrder) {
    const normalized: RadialOrderItem | null =
      RADIAL_SEPARATORS.includes(item as RadialSeparator) ? item as RadialSeparator
        : item === 'line' || item === 'arrow' || item === 'curved-arrow' || item === 'rect' || item === 'ellipse' || item === 'circle' || item === 'angle' ? 'shapes'
          : RADIAL_TOOL_IDS.includes(item as RadialToolItem) ? item as RadialToolItem : null;
    if (normalized && !radialOrder.includes(normalized)) radialOrder.push(normalized);
  }
  for (const item of rawBarTools) {
    const normalized: FloatingBarTool | null =
      item === 'line' || item === 'arrow' || item === 'curved-arrow' || item === 'rect' || item === 'ellipse' || item === 'circle' || item === 'angle' ? 'shapes'
        : FLOATING_BAR_TOOLS.includes(item as FloatingBarTool) ? item as FloatingBarTool : null;
    if (normalized && !barTools.includes(normalized)) barTools.push(normalized);
  }
  const floatingBarOrderBase: FloatingBarItem[] = insertAfterItem(hasFloatingBarOrder
    ? floatingBarOrder
    : [...DEFAULT_TOOLBAR_PRESENTATION.floatingBarOrder], 'pencil', 'pen');
  const floatingBarOrderWithBrushes = insertAfterItem(floatingBarOrderBase, 'my-brushes', 'pencil');
  const firstFloatingToolIndex = floatingBarOrderWithBrushes.findIndex((item) => FLOATING_BAR_TOOLS.includes(item as FloatingBarTool));
  const missingFloatingControls: FloatingBarItem[] = (['palette', 'strokeWidth'] as const)
    .filter((item) => !floatingBarOrderWithBrushes.includes(item));
  const normalizedFloatingBarOrder: FloatingBarItem[] = [
    ...floatingBarOrderWithBrushes.slice(0, firstFloatingToolIndex < 0 ? floatingBarOrderWithBrushes.length : firstFloatingToolIndex),
    ...missingFloatingControls,
    ...floatingBarOrderWithBrushes.slice(firstFloatingToolIndex < 0 ? floatingBarOrderWithBrushes.length : firstFloatingToolIndex),
    ...FLOATING_BAR_TOOLS.filter((item) => !floatingBarOrderWithBrushes.includes(item)),
  ];
  const normalizedOrder = insertAfterItem(
    [...order, ...TOOLBAR_ITEMS.filter((item) => !order.includes(item))],
    'pencil',
    'pen',
  );
  const radialOrderBase: RadialOrderItem[] = hasRadialOrder ? radialOrder : [...normalizedOrder, 'laser'];
  const normalizedRadialOrder = insertAfterItem([
    ...radialOrderBase,
    ...DEFAULT_TOOLBAR_PRESENTATION.radialOrder.filter((item) => !radialOrderBase.includes(item)),
    ...radialTools.filter((item) => !radialOrderBase.includes(item)
      && !DEFAULT_TOOLBAR_PRESENTATION.radialOrder.includes(item)),
  ], 'pencil', 'pen');
  const closedRadialItems = normalizeClosedRadialItems(value?.closedRadialItems);
  if (Array.isArray(value?.closedRadialItems) && value?.closedRadialItemsRevision !== 1 && !closedRadialItems.includes('laser')) {
    closedRadialItems.push('laser');
  }
  const storedBarVisibleCount = Number.isFinite(value?.barVisibleCount)
    ? Math.round(Number(value!.barVisibleCount))
    : DEFAULT_TOOLBAR_PRESENTATION.barVisibleCount;
  const updatedBarVisibleCount = value?.barVisibleCountRevision === 2
    ? storedBarVisibleCount
    : storedBarVisibleCount === 6 ? 8
      : storedBarVisibleCount === 10 ? 12
        : storedBarVisibleCount;
  const migratedBarTools: FloatingBarTool[] = value?.barToolsRevision === 5
    ? (hasBarTools ? barTools : [...DEFAULT_TOOLBAR_PRESENTATION.barTools])
    : [...(hasBarTools ? barTools : DEFAULT_TOOLBAR_PRESENTATION.barTools),
        ...(Number(value?.barToolsRevision ?? 0) < 1 ? ['inspiration' as FloatingBarTool] : []),
        ...(Number(value?.barToolsRevision ?? 0) < 2 ? ['insert-image' as FloatingBarTool] : []),
        ...(Number(value?.barToolsRevision ?? 0) < 4 ? ['pencil' as FloatingBarTool] : []),
        ...(Number(value?.barToolsRevision ?? 0) < 5 ? ['my-brushes', 'pen-settings', 'scroll-settings'] as FloatingBarTool[] : []),
        'sticker-library' as FloatingBarTool]
      .filter((item, index, items) => items.indexOf(item) === index);
  const migratedRadialTools: RadialToolItem[] = value?.radialToolsRevision === 2
    ? (hasRadialTools ? radialTools : [...DEFAULT_TOOLBAR_PRESENTATION.radialTools])
    : [...(hasRadialTools ? radialTools : DEFAULT_TOOLBAR_PRESENTATION.radialTools),
        ...(Number(value?.radialToolsRevision ?? 0) < 1 ? ['insert-image' as RadialToolItem] : []),
        ...(Number(value?.radialToolsRevision ?? 0) < 2 ? ['pencil' as RadialToolItem] : [])]
      .filter((item, index, items) => items.indexOf(item) === index);
  const matepadToolArcItems = normalizeMatepadArcItems(
    value?.matepadToolArcItems,
    migratedRadialTools,
  );
  const normalizedMatepadFixedArcItems = normalizeMatepadArcItems(
    value?.matepadFixedArcItems,
    [
      ...MATEPAD_ARC_CONTROL_IDS,
      ...RADIAL_TOOL_IDS.filter((item) => !migratedRadialTools.includes(item)),
      ...SHAPES.map((shape) => `shape-${shape}` as MatepadArcShapeItem),
    ],
  );
  const matepadFixedArcItems = Array.isArray(value?.matepadFixedArcItems)
    ? insertAfterItem(normalizedMatepadFixedArcItems, 'translator', 'calculator')
    : normalizedMatepadFixedArcItems;
  const normalizeArcScrollOffset = (offset: unknown) => Number.isFinite(offset)
    ? Math.max(0, Math.min(10000, Math.round(Number(offset) * 100) / 100))
    : 0;
  return {
    opacity: Number.isFinite(value?.opacity) ? Math.max(0, Math.min(100, Number(value!.opacity))) : DEFAULT_TOOLBAR_PRESENTATION.opacity,
    size: value?.size === 'small' || value?.size === 'large' ? value.size : DEFAULT_TOOLBAR_PRESENTATION.size,
    classicRadialSize: Number.isFinite(value?.classicRadialSize)
      ? Math.max(220, Math.min(480, Math.round(Number(value!.classicRadialSize))))
      : DEFAULT_TOOLBAR_PRESENTATION.classicRadialSize,
    matepadRadialSize: Number.isFinite(value?.matepadRadialSize)
      ? Math.max(144, Math.min(420, Math.round(Number(value!.matepadRadialSize))))
      : DEFAULT_TOOLBAR_PRESENTATION.matepadRadialSize,
    matepadRadialClosedSize: Number.isFinite(value?.matepadRadialClosedSize)
      ? Math.max(64, Math.min(120, Math.round(Number(value!.matepadRadialClosedSize))))
      : DEFAULT_TOOLBAR_PRESENTATION.matepadRadialClosedSize,
    matepadIconSpacing: Number.isFinite(value?.matepadIconSpacing)
      ? Math.max(80, Math.min(150, Math.round(Number(value!.matepadIconSpacing) / 5) * 5))
      : DEFAULT_TOOLBAR_PRESENTATION.matepadIconSpacing,
    matepadArcLayout: normalizeMatepadArcLayout(value?.matepadArcLayout, value != null),
    matepadArcOpenAnimation: value?.matepadArcOpenAnimation === 'expand'
      || value?.matepadArcOpenAnimation === 'accordion' || value?.matepadArcOpenAnimation === 'slide'
      || value?.matepadArcOpenAnimation === 'spring' || value?.matepadArcOpenAnimation === 'fade'
      || value?.matepadArcOpenAnimation === 'none'
      ? value.matepadArcOpenAnimation : 'ripple',
    matepadToolArcOffsetX: normalizeMatepadArcOffset(value?.matepadToolArcOffsetX),
    matepadToolArcOffsetY: normalizeMatepadArcOffset(value?.matepadToolArcOffsetY),
    matepadFixedArcOffsetX: normalizeMatepadArcOffset(value?.matepadFixedArcOffsetX),
    matepadFixedArcOffsetY: normalizeMatepadArcOffset(value?.matepadFixedArcOffsetY),
    matepadToolArcItems,
    matepadFixedArcItems,
    matepadToolArcScrollOffset: normalizeArcScrollOffset(value?.matepadToolArcScrollOffset),
    matepadFixedArcScrollOffset: normalizeArcScrollOffset(value?.matepadFixedArcScrollOffset),
    matepadArcPinMode: normalizeMatepadArcPinMode(value?.matepadArcPinMode),
    locked: typeof value?.locked === 'boolean' ? value.locked : DEFAULT_TOOLBAR_PRESENTATION.locked,
    autoClose: typeof value?.autoClose === 'boolean' ? value.autoClose : DEFAULT_TOOLBAR_PRESENTATION.autoClose,
    theme: value?.theme === 'light' ? 'light' : value?.theme === 'dark' ? 'dark' : 'auto',
    radialIconStyle: value?.radialIconStyle === 'modern3d' ? 'modern3d' : 'classic',
    floatingBarTheme: value?.floatingBarTheme === 'dark' ? 'dark' : 'light',
    floatingBarIconStyle: value?.floatingBarIconStyle === 'classic' ? 'classic' : 'modern3d',
    floatingBarOpacity: Number.isFinite(value?.floatingBarOpacity)
      ? Math.max(10, Math.min(100, Number(value!.floatingBarOpacity)))
      : DEFAULT_TOOLBAR_PRESENTATION.floatingBarOpacity,
    floatingBarAutoCollapse: typeof value?.floatingBarAutoCollapse === 'boolean'
      ? value.floatingBarAutoCollapse : DEFAULT_TOOLBAR_PRESENTATION.floatingBarAutoCollapse,
    floatingBarAutoCollapseDelay: Number.isFinite(value?.floatingBarAutoCollapseDelay)
      ? Math.max(300, Math.min(3000, Math.round(Number(value!.floatingBarAutoCollapseDelay) / 100) * 100))
      : DEFAULT_TOOLBAR_PRESENTATION.floatingBarAutoCollapseDelay,
    animationSpeed: value?.animationSpeed === 'fast' || value?.animationSpeed === 'slow' ? value.animationSpeed : 'normal',
    order: normalizedOrder,
    radialOrder: normalizedRadialOrder,
    floatingBarOrder: normalizedFloatingBarOrder,
    radialTools: hasRadialTools
      ? hasRadialOrder ? migratedRadialTools : [...new Set([...migratedRadialTools, 'laser' as RadialToolItem])]
      : [...migratedRadialTools],
    barTools: migratedBarTools,
    barToolsRevision: 5,
    radialToolsRevision: 2,
    barVisibleCount: Math.max(3, Math.min(12, updatedBarVisibleCount)),
    barVisibleCountRevision: 2,
    closedRadialItems,
    closedRadialItemsRevision: 1,
    iconSizes: normalizeToolbarIconSizes(value?.iconSizes),
  };
}

export const TOOL_KEYS: Array<{ id: Tool; key: string }> = [
  { id: 'select', key: 'S' }, { id: 'pen', key: 'P' }, { id: 'highlight', key: 'H' }, { id: 'eraser', key: 'E' },
  { id: 'text', key: 'T' }, { id: 'line', key: 'L' }, { id: 'arrow', key: 'A' }, { id: 'curved-arrow', key: '' }, { id: 'rect', key: 'R' }, { id: 'ellipse', key: 'O' }, { id: 'circle', key: 'C' }, { id: 'angle', key: 'G' }, { id: 'triangle', key: 'Y' }, { id: 'polygon', key: 'M' },
  { id: 'square', key: '' }, { id: 'pentagon', key: '' }, { id: 'hexagon', key: '' }, { id: 'octagon', key: '' },
  { id: 'diamond', key: '' }, { id: 'star', key: '' }, { id: 'trapezoid', key: '' }, { id: 'parallelogram', key: '' }, { id: 'cube', key: '' },
  { id: 'cuboid', key: '' }, { id: 'triangular-prism', key: '' }, { id: 'pyramid', key: '' }, { id: 'tetrahedron', key: '' }, { id: 'sphere', key: '' }, { id: 'cylinder', key: '' }, { id: 'cone', key: '' },
  { id: 'tetragonal-cell', key: '' }, { id: 'monoclinic-cell', key: '' }, { id: 'triclinic-cell', key: '' },
];

type ToolbarIconComponent = ComponentType<SVGProps<SVGSVGElement>>;
export const BRUSH_META: Record<Brush, { icon: ToolbarIconComponent; ar: string; en: string }> = {
  pen: { icon: AnnotationPenIcon, ar: 'قلم حبر', en: 'Ballpoint pen' },
  pencil: { icon: Pencil, ar: 'قلم رصاص', en: 'Pencil' },
  marker: { icon: BrushIcon, ar: 'قلم عريض (ماركر)', en: 'Marker' },
  fountain: { icon: PenTool, ar: 'قلم ريشة', en: 'Fountain pen' },
  'pencil-2b': { icon: Pencil, ar: 'قلم رصاص 2B', en: '2B pencil' },
  'felt-tip': { icon: PenTool, ar: 'قلم سن لباد', en: 'Felt-tip pen' },
  brush: { icon: BrushIcon, ar: 'فرشاة حبر', en: 'Brush' },
};
const SHAPE_META: Record<ShapeTool, { icon: typeof Minus; ar: string; en: string; key: string; constraint?: string }> = {
  line: { icon: Minus, ar: 'خط', en: 'Line', key: 'L' },
  arrow: { icon: MoveUpRight, ar: 'سهم', en: 'Arrow', key: 'A' },
  'curved-arrow': { icon: MoveUpRight, ar: 'سهم منحني', en: 'Curved arrow', key: '' },
  curve: { icon: Spline, ar: 'منحنى', en: 'Curve', key: '' },
  rect: { icon: Square, ar: 'مستطيل', en: 'Rectangle', key: 'R' },
  ellipse: { icon: CircleDot, ar: 'شكل بيضاوي', en: 'Ellipse', key: 'O' },
  circle: { icon: Circle, ar: 'دائرة', en: 'Circle', key: 'C' },
  angle: { icon: Triangle, ar: 'زاوية', en: 'Angle', key: 'G' },
  triangle: { icon: Triangle, ar: 'مثلث', en: 'Triangle', key: 'Y' },
  polygon: { icon: Hexagon, ar: 'مضلع حر', en: 'Free polygon', key: 'M' },
  square: { icon: Square, ar: 'مربع', en: 'Square', key: '' },
  pentagon: { icon: Pentagon, ar: 'خماسي', en: 'Pentagon', key: '' },
  hexagon: { icon: Hexagon, ar: 'سداسي', en: 'Hexagon', key: '' },
  octagon: { icon: Octagon, ar: 'ثماني', en: 'Octagon', key: '' },
  diamond: { icon: Diamond, ar: 'مُعيّن', en: 'Diamond', key: '' },
  star: { icon: Star, ar: 'نجمة', en: 'Star', key: '' },
  trapezoid: { icon: StretchHorizontal, ar: 'شبه منحرف', en: 'Trapezoid', key: '' },
  parallelogram: { icon: MoveUpRight, ar: 'متوازي الأضلاع', en: 'Parallelogram', key: '' },
  cube: { icon: Box, ar: 'مكعب', en: 'Cube', key: '' },
  cuboid: { icon: Cuboid, ar: 'متوازي مستطيلات', en: 'Cuboid', key: '' },
  'triangular-prism': { icon: Box, ar: 'منشور ثلاثي', en: 'Triangular prism', key: '' },
  pyramid: { icon: Pyramid, ar: 'هرم رباعي', en: 'Square pyramid', key: '' },
  tetrahedron: { icon: Triangle, ar: 'هرم ثلاثي', en: 'Tetrahedron', key: '' },
  sphere: { icon: Circle, ar: 'كرة', en: 'Sphere', key: '' },
  cylinder: { icon: Cylinder, ar: 'أسطوانة', en: 'Cylinder', key: '' },
  cone: { icon: Cone, ar: 'مخروط', en: 'Cone', key: '' },
  'cubic-cell': { icon: Cuboid, ar: 'المكعبي', en: 'Cubic', key: '', constraint: 'a=b=c · الزوايا 90°' },
  'tetragonal-cell': { icon: Cuboid, ar: 'الرباعي', en: 'Tetragonal', key: '', constraint: 'a=b · الزوايا 90°' },
  'orthorhombic-cell': { icon: Cuboid, ar: 'المعيني القائم', en: 'Orthorhombic', key: '', constraint: 'الزوايا 90°' },
  'monoclinic-cell': { icon: Cuboid, ar: 'أحادي الميل', en: 'Monoclinic', key: '', constraint: 'α=γ=90°' },
  'triclinic-cell': { icon: Cuboid, ar: 'ثلاثي الميل', en: 'Triclinic', key: '', constraint: 'الأطوال والزوايا مستقلة' },
  'hexagonal-cell': { icon: Cuboid, ar: 'السداسي', en: 'Hexagonal', key: '', constraint: 'a=b · γ=120°' },
  'trigonal-cell': { icon: Cuboid, ar: 'الثلاثي', en: 'Trigonal', key: '', constraint: 'a=b=c · α=β=γ' },
};
export const MATEPAD_ARC_SHAPE_CATALOG = SHAPES.map((shape) => ({
  id: `shape-${shape}` as MatepadArcShapeItem,
  labelAr: SHAPE_META[shape].ar,
  labelEn: SHAPE_META[shape].en,
  icon: SHAPE_META[shape].icon,
}));
const SHAPE_GROUPS: { id: string; ar: string; en: string; tools: ShapeTool[] }[] = [
  { id: 'basic', ar: 'أدوات أساسية', en: 'Basic tools', tools: ['line', 'arrow', 'curved-arrow', 'curve', 'angle', 'triangle', 'polygon', 'rect', 'ellipse', 'circle'] },
  { id: 'flat', ar: 'أشكال ثنائية الأبعاد', en: '2D shapes', tools: ['square', 'pentagon', 'hexagon', 'octagon', 'diamond', 'star', 'trapezoid', 'parallelogram'] },
  { id: 'solid', ar: 'أشكال ثلاثية الأبعاد', en: '3D shapes', tools: ['cube', 'cuboid', 'triangular-prism', 'pyramid', 'tetrahedron', 'sphere', 'cylinder', 'cone'] },
  { id: 'crystal', ar: 'خلايا الأنظمة البلورية', en: 'Crystal system cells', tools: ['cubic-cell', 'tetragonal-cell', 'orthorhombic-cell', 'monoclinic-cell', 'triclinic-cell', 'hexagonal-cell', 'trigonal-cell'] },
];

function ShapeToolPicker({ selected, onSelect, testPrefix, t, settings, onStyleChange, onSetAsDefault, onApplyToAll }: {
  selected: ShapeTool;
  onSelect(shape: ShapeTool): void;
  testPrefix: string;
  t(ar: string, en: string): string;
  settings: ShapeToolSettings;
  onStyleChange(shape: ShapeTool, patch: Partial<ShapeToolStyle>): void;
  onSetAsDefault(style: ShapeToolStyle): void;
  onApplyToAll(style: ShapeToolStyle): void;
}) {
  const style = shapeToolStyle(settings, selected);
  return <div data-testid={`shape-picker-${testPrefix}`} className="shape-picker-scroll max-h-[min(56dvh,24rem)] w-[min(19rem,calc(100vw-2rem))] space-y-2 overflow-y-auto overscroll-contain pe-1">
    <p data-testid={`${testPrefix}-shape-draw-help`} className="rounded-md bg-secondary/60 px-2 py-1.5 text-[10px] leading-relaxed text-muted-foreground">
      {t('اختر الشكل ثم اسحب بالماوس أو القلم لرسمه؛ اختيار الشكل يفعّل وضع الكتابة تلقائيًا.', 'Choose a shape and drag with a mouse or pen; selecting a shape automatically enables Write mode.')}
    </p>
    {selected === 'curve' && <label className="flex min-h-10 items-center justify-between gap-2 rounded-lg border border-[hsl(var(--petrol)/.3)] bg-secondary/45 px-2 text-[11px]">
      <span className="font-medium">{t('طريقة رسم المنحنى', 'Curve mode')}</span>
      <select aria-label={t('طريقة رسم المنحنى', 'Curve mode')} data-testid={`${testPrefix}-curve-mode`}
        value={style.curveMode ?? 'freehand'} onChange={(event) => onStyleChange('curve', { curveMode: event.currentTarget.value as ShapeToolStyle['curveMode'] })}
        className="min-h-8 rounded-md border border-border bg-background px-2">
        <option value="freehand">{t('رسم حر ناعم', 'Smooth freehand')}</option>
        <option value="bezier">{t('بيزيه قابل للتعديل', 'Single Bézier')}</option>
        <option value="custom">{t('منحنى مخصص', 'Custom multi-point')}</option>
      </select>
    </label>}
    {SHAPE_GROUPS.map((group) => <section key={group.id} className="space-y-1">
      <h4 className="px-1 text-[10px] font-semibold text-muted-foreground">{t(group.ar, group.en)}</h4>
      <div className="grid grid-cols-3 gap-1">
        {group.tools.map((shape) => {
          const meta = SHAPE_META[shape], Icon = meta.icon;
          return <button key={shape} type="button" data-testid={`${testPrefix}-${shape}`} aria-pressed={selected === shape}
            title={`${t(meta.ar, meta.en)}${meta.key ? ` · ${meta.key}` : ''}${meta.constraint ? ` · ${meta.constraint}` : ''}`}
            onClick={() => onSelect(shape)}
            className={cn('flex min-h-9 min-w-0 items-center gap-1.5 rounded-lg border border-transparent px-2 text-start text-[11px] transition-colors hover:border-border hover:bg-secondary',
              selected === shape && 'border-[hsl(var(--gold)/.55)] bg-secondary text-[hsl(var(--gold))]')}>
            <Icon className="size-4 shrink-0" /><span className="truncate">{t(meta.ar, meta.en)}</span>
          </button>;
        })}
      </div>
    </section>)}
    <section data-testid={`${testPrefix}-shape-default-settings`} dir="rtl" className="space-y-2 rounded-lg border border-border/80 bg-background/45 p-2">
      <div>
        <h4 className="text-[11px] font-semibold text-foreground">{t('خصائص الشكل الجديد', 'New shape style')}</h4>
        <p className="text-[10px] leading-4 text-muted-foreground">{t('تُحفظ لهذا النوع، وتُستخدم عند رسمه من أي شريط.', 'Saved for this shape and used when drawing it from any toolbar.')}</p>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <label className="flex min-h-9 items-center justify-between gap-1 rounded-md border px-2 text-[10px]">
          <span>{t('لون الحد', 'Stroke color')}</span>
          <input aria-label={t('لون الحد الافتراضي', 'Default stroke color')} data-testid={`${testPrefix}-shape-stroke-color`}
            type="color" value={style.color} onChange={(event) => onStyleChange(selected, { color: event.currentTarget.value })}
            className="size-7 cursor-pointer rounded border-0 bg-transparent p-0" />
        </label>
        <label className="flex min-h-9 items-center justify-between gap-1 rounded-md border px-2 text-[10px]">
          <span>{t('السُمك', 'Width')}</span>
          <input aria-label={t('سمك الشكل الافتراضي', 'Default shape width')} data-testid={`${testPrefix}-shape-width`}
            type="number" min="0.5" max="30" step="0.5" value={style.width}
            onChange={(event) => onStyleChange(selected, { width: Number(event.currentTarget.value) })}
            className="w-14 rounded bg-transparent text-center" />
        </label>
        <label className="col-span-2 flex min-h-9 items-center justify-between gap-2 rounded-md border px-2 text-[10px]">
          <span>{t('نمط الحدود', 'Border style')}</span>
          <select aria-label={t('نمط الحدود الافتراضي', 'Default border style')} data-testid={`${testPrefix}-shape-line-style`}
            value={style.lineStyle} onChange={(event) => onStyleChange(selected, { lineStyle: event.currentTarget.value as ShapeLineStyle })}
            className="min-h-8 rounded bg-transparent px-1">
            <option value="solid">{t('متصلة', 'Solid')}</option>
            <option value="dashed">{t('متقطعة', 'Dashed')}</option>
            <option value="dotted">{t('منقطة', 'Dotted')}</option>
          </select>
        </label>
        <label className="col-span-2 grid min-h-10 grid-cols-[auto_1fr_auto] items-center gap-2 rounded-md border px-2 text-[10px]">
          <span>{t('شفافية الحد', 'Stroke opacity')}</span>
          <input aria-label={t('شفافية الحد الافتراضية', 'Default stroke opacity')} data-testid={`${testPrefix}-shape-stroke-opacity`}
            type="range" min="0" max="100" value={Math.round(style.strokeOpacity * 100)}
            onChange={(event) => onStyleChange(selected, { strokeOpacity: Number(event.currentTarget.value) / 100 })}
            className="w-full accent-[hsl(var(--petrol))]" />
          <output>{Math.round(style.strokeOpacity * 100)}%</output>
        </label>
        {shapeSupportsFill(selected) && <>
          <label className="col-span-2 flex min-h-9 items-center gap-2 rounded-md border px-2 text-[10px]">
            <input aria-label={t('تعبئة الشكل افتراضيًا', 'Fill shapes by default')} data-testid={`${testPrefix}-shape-filled`}
              type="checkbox" checked={style.filled} onChange={(event) => onStyleChange(selected, { filled: event.currentTarget.checked })}
              className="size-4 accent-[hsl(var(--petrol))]" />
            <span>{t('تعبئة الشكل', 'Fill shape')}</span>
          </label>
          {style.filled && <>
            <label className="flex min-h-9 items-center justify-between gap-1 rounded-md border px-2 text-[10px]">
              <span>{t('لون التعبئة', 'Fill color')}</span>
              <input aria-label={t('لون التعبئة الافتراضي', 'Default fill color')} data-testid={`${testPrefix}-shape-fill-color`}
                type="color" value={style.fillColor} onChange={(event) => onStyleChange(selected, { fillColor: event.currentTarget.value })}
                className="size-7 cursor-pointer rounded border-0 bg-transparent p-0" />
            </label>
            <label className="col-span-2 grid min-h-10 grid-cols-[auto_1fr_auto] items-center gap-2 rounded-md border px-2 text-[10px]">
              <span>{t('شفافية التعبئة', 'Fill opacity')}</span>
              <input aria-label={t('شفافية التعبئة الافتراضية', 'Default fill opacity')} data-testid={`${testPrefix}-shape-fill-opacity`}
                type="range" min="0" max="100" value={Math.round(style.fillOpacity * 100)}
                onChange={(event) => onStyleChange(selected, { fillOpacity: Number(event.currentTarget.value) / 100 })}
                className="w-full accent-[hsl(var(--petrol))]" />
              <output>{Math.round(style.fillOpacity * 100)}%</output>
            </label>
          </>}
        </>}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" data-testid={`${testPrefix}-set-shape-default`} onClick={() => onSetAsDefault(style)}
          className="min-h-9 rounded-md border border-[hsl(var(--gold)/.45)] px-2 text-[10px] font-medium hover:bg-secondary">
          {t('تعيين كافتراضي', 'Set as default')}
        </button>
        <button type="button" data-testid={`${testPrefix}-apply-shape-to-all`} onClick={() => onApplyToAll(style)}
          className="min-h-9 rounded-md bg-[hsl(var(--petrol))] px-2 text-[10px] font-medium text-white hover:brightness-110">
          {t('تطبيق على الكل', 'Apply to all')}
        </button>
      </div>
    </section>
  </div>;
}
const RADIAL_ICON_TINTS: Record<string, { dark: string; light: string }> = {
  select: { dark: '#62c9ff', light: '#087eb9' },
  pen: { dark: '#41dfbd', light: '#087f69' },
  pencil: { dark: '#e8c574', light: '#926500' },
  highlight: { dark: '#ffd166', light: '#9b6800' },
  eraser: { dark: '#ff91ad', light: '#c93f68' },
  text: { dark: '#c6a2ff', light: '#7042ad' },
  shapes: { dark: '#82baff', light: '#315fba' },
  'teacher-tools': { dark: '#ffd166', light: '#966000' },
  line: { dark: '#5bd5ef', light: '#007e98' },
  arrow: { dark: '#ffc857', light: '#986300' },
  rect: { dark: '#70d6ff', light: '#116eaa' },
  ellipse: { dark: '#a2e9d0', light: '#087e70' },
  circle: { dark: '#ffa36c', light: '#b84b20' },
  angle: { dark: '#d5a6ff', light: '#7842b2' },
  pointer: { dark: '#ff987e', light: '#bd5030' },
  'previous-page': { dark: '#9edfff', light: '#1669a0' },
  'next-page': { dark: '#9edfff', light: '#1669a0' },
  calculator: { dark: '#75dbc9', light: '#087d72' },
  'scientific-library': { dark: '#9bd7ff', light: '#236b91' },
  whiteboard: { dark: '#8db7ff', light: '#315fba' },
  files: { dark: '#a9ceff', light: '#315fba' },
  undo: { dark: '#c6a2ff', light: '#7042ad' },
  redo: { dark: '#9dd780', light: '#397b37' },
  delete: { dark: '#ff8585', light: '#bd3434' },
  'width-settings': { dark: '#ffc857', light: '#986300' },
};
function radialIconTint(id: string, theme: ToolbarTheme, lightSurface = false) {
  const normalizedId = id.startsWith('shape-') ? id.slice('shape-'.length) : id;
  const palette = lightSurface ? 'light' : theme;
  return RADIAL_ICON_TINTS[normalizedId]?.[palette] ?? (palette === 'light' ? '#176f7a' : '#70d8ce');
}
function radialHoverOffset(x: number, y: number): CSSProperties {
  const distance = Math.hypot(x, y) || 1;
  const outward = 2.5;
  return {
    '--radial-hover-x': `${(x / distance * outward).toFixed(2)}px`,
    '--radial-hover-y': `${(y / distance * outward).toFixed(2)}px`,
  } as CSSProperties;
}
function radialEntryShowsColor(id: string) {
  return id === 'pen' || id === 'pencil' || id === 'highlight' || id === 'text' || id === 'shapes'
    || id.startsWith('shape-');
}
const SAMPLE = [4, 22, 14, 12, 26, 8, 38, 14, 50, 22, 62, 16, 74, 8];
const SAMPLE_W = [0.6, 0.8, 1.1, 1.25, 1, 0.75, 0.6];
const BRUSH_STUDIO_SAMPLE = [18, 66, 34, 50, 52, 39, 72, 31, 94, 28, 114, 33, 132, 43, 151, 51, 173, 54, 193, 48, 213, 37, 235, 31, 256, 36, 278, 49, 302, 60];

export interface FloatingToolbarProps {
  inputMode: InputMode; onInputMode: (mode: InputMode) => void;
  tool: Tool; brush: Brush; shape: ShapeTool; color: string; penColor: string; palette: string[]; onPaletteChange: (colors: string[]) => void; level: number; widths: number[];
  highlightOpacity: number; onHighlightOpacity: (opacity: number) => void;
  preciseWidth: number; widthMin: number; widthMax: number; onPreciseWidth: (width: number) => void;
   quickColors: [string, string, string]; onQuickColors: (colors: [string, string, string]) => void;
   quickColorOpacities: QuickColorOpacities; onQuickColorOpacities: (opacities: QuickColorOpacities) => void;
   onQuickColor: (color: string, opacity?: number) => void;
  drawingProfile: DrawingToolProfile; drawingProfiles: Record<DrawingProfileId, DrawingToolProfile>; shapeOpacity: number; textOpacity: number;
  shapeToolSettings: ShapeToolSettings;
  onShapeToolStyleChange: (shape: ShapeTool, patch: Partial<ShapeToolStyle>) => void;
  onSetShapeDefault: (style: ShapeToolStyle) => void;
  onApplyShapeStyleToAll: (style: ShapeToolStyle) => void;
  onDrawingProfileChange: (id: DrawingProfileId, patch: Partial<DrawingToolProfile>) => void;
  onProfileQuickSize: (id: DrawingProfileId, index: number) => void;
  onProfilePreciseWidth: (id: DrawingProfileId, width: number) => void;
  pressureCapability: PressureCapability; pressureModeEnabled: boolean;
  selCount: number; canUndo: boolean; canRedo: boolean; canClear: boolean; clearLabel: string;
  eraserOnlyHighlighter: boolean; onEraserOnlyHighlighter: (enabled: boolean) => void;
  eraserSensitivity: number; onEraserSensitivity: (value: number) => void;
  eraserPressureEnabled: boolean; eraserPressureAvailable: boolean; onEraserPressureEnabled: (enabled: boolean) => void;
  canManageDocumentAnnotations: boolean; hasDocumentAnnotationRecovery: boolean; canExportAnnotatedPdf: boolean;
  onClearCurrentPageAnnotations: () => void; onClearAllDocumentAnnotations: () => void; onRestoreDocumentAnnotations: () => void; onExportAnnotatedPdf: () => void;
  state: ToolbarState; onState: (s: ToolbarState) => void;
  presentation: ToolbarPresentation & { theme: ToolbarTheme }; onPresentation: (s: ToolbarPresentation) => void;
  smartDock: SmartDockConfig; onSmartDock: (config: SmartDockConfig) => void;
  onOpenCustomizeToolbar: () => void;
  penPresets: PenPreset[]; activePenPreset: number; onPenPreset: (index: number) => void;
  brushStudioState: BrushStudioState; brushStudioOpen: boolean; brushStudioFamilyFilter: BrushStudioFamily | 'all';
  brushStudioSelectionId: string | null; activeBrushPresetId: string | null;
  onOpenBrushStudio: (family: BrushStudioFamily | 'all') => void; onBrushStudioOpenChange: (open: boolean) => void;
  onBrushStudioFamilyFilterChange: (family: BrushStudioFamily | 'all') => void; onBrushStudioActivePresetChange: (id: string) => void;
  onAddBrushStudioPreset: (preset: BrushStudioPreset) => void; onRemoveBrushStudioPreset: (preset: BrushStudioPreset) => void;
  onHideBrushStudioPreset: (preset: BrushStudioPreset) => void; onUnhideBrushStudioPreset: (preset: BrushStudioPreset) => void;
  onMoveBrushStudioPreset: (preset: BrushStudioPreset, direction: -1 | 1) => void; onUseBrushStudioPreset: (preset: BrushStudioPreset) => void;
  eraserMode: EraserMode; onEraserMode: (mode: EraserMode) => void;
  onTool: (t: Tool) => void; onBrush: (b: Brush) => void; onShape: (s: ShapeTool) => void;
  onColor: (c: string) => void; onPenColor: (c: string) => void; onLevel: (l: number) => void;
  onUndo: () => void; onRedo: () => void; onDelete: () => void; onClear: () => void;
  keys: Record<ActionId, string>;
  presenterOn: boolean; dotVisible: boolean; presenterStyle: PointerStyle; presenterSize: number; presenterColor: string; presenterTrailDurationSeconds: number;
  onPresenterStyle: (style: PointerStyle) => void; onPresenterSize: (size: number) => void; onPresenterColor: (color: string) => void; onPresenterTrailDuration: (seconds: number) => void;
  onTogglePresenter: () => void; onToggleDot: () => void;
  canUseGeometryTools: boolean; geometryToolsActive: boolean; onToggleGeometryTools: () => void;
  fullscreen: boolean; sharedPaneLayout: boolean; onFullscreen: () => void; onOpenSettings: () => void; onOpenPenSettings: () => void;
  zoomLabel: string; fitMode: 'width' | 'page' | null; zoomLocked: boolean; onToggleZoomLock: () => void;
  onZoomIn: () => void; onZoomOut: () => void; onFitWidth: () => void; onFitPage: () => void;
  onOpenToolbarSettings: () => void;
  canUseTeacherTools: boolean; teacherToolsActive: boolean; onTeacherTools: () => void;
  filesOpen: boolean; onToggleFiles: () => void;
  calculatorOpen: boolean; onToggleCalculator: () => void;
  onToggleBoard: () => void;
  onTogglePreviousTool: () => void;
  whiteboardOpen: boolean;
  onMainToolbarAction: (item: MainToolbarItem) => void;
  onOpenStickerLibrary: () => void;
  imageInsertBusy: boolean;
  quickControlCenterProps?: QuickControlCenterProps;
  androidRuntime: boolean;
  edgeHandleAvoidance?: { left: boolean; right: boolean };
  onOpenScrollSettings: () => void;
  currentPage: number; totalPages: number; onNextPage: () => void; onPrevPage: () => void;
  onHideToolbar: () => void;
}
type Fly = 'pen' | 'pencil' | 'shape' | 'color' | 'width' | 'dock' | 'highlight' | 'eraser' | 'pointer' | 'utility' | 'quickColors' | 'brushes' | null;
const PRESENTER_STYLE_OPTIONS: Array<{ value: PointerStyle; ar: string; en: string }> = [
  { value: 'laser', ar: 'نقطة ليزر', en: 'Laser dot' },
  { value: 'laser-line', ar: 'خط ليزر', en: 'Laser line' },
  { value: 'dot', ar: 'نقطة ملونة', en: 'Colored dot' },
  { value: 'ring', ar: 'حلقة', en: 'Ring' },
  { value: 'spotlight', ar: 'بقعة ضوء', en: 'Spotlight' },
];

function PresenterPointerOptionsPanel({
  p,
  testPrefix,
  onOpenSettings,
}: {
  p: FloatingToolbarProps;
  testPrefix: 'toolbar' | 'radial';
  onOpenSettings: () => void;
}) {
  const { t } = useSettings();
  return (
    <div className="w-64 max-w-[calc(100vw-2rem)] space-y-3" data-testid={`${testPrefix}-pointer-options`}>
      <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label={t('شكل المؤشر', 'Pointer style')}>
        {PRESENTER_STYLE_OPTIONS.map((option) => (
          <button key={option.value} type="button" role="radio" aria-checked={p.presenterStyle === option.value}
            data-testid={`button-${testPrefix}-pointer-style-${option.value}`} onClick={() => p.onPresenterStyle(option.value)}
            className={cn('min-h-8 rounded-lg border px-2 text-[11px] transition-colors', p.presenterStyle === option.value ? 'border-[hsl(var(--gold))] bg-secondary font-semibold' : 'border-border hover:bg-secondary')}>
            {t(option.ar, option.en)}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-[11px]">
        <span className="shrink-0">{t('الحجم', 'Size')}</span>
        <input data-testid={`input-${testPrefix}-pointer-size`} type="range" min={8} max={48} value={p.presenterSize}
          onChange={(event) => p.onPresenterSize(Number(event.currentTarget.value))} className="min-w-0 flex-1 accent-[hsl(var(--gold))]" />
        <span className="w-5 text-end font-mono-num">{p.presenterSize}</span>
      </label>
      <div className={cn('flex items-center justify-between gap-1', p.presenterStyle === 'laser' && 'opacity-40')}
        role="radiogroup" aria-label={t('لون المؤشر', 'Pointer color')}>
        {POINTER_COLORS.map((color) => (
          <button key={color} type="button" role="radio" aria-checked={p.presenterColor === color}
            aria-label={color} data-testid={`button-${testPrefix}-pointer-color-${color.slice(1)}`}
            disabled={p.presenterStyle === 'laser'} onClick={() => p.onPresenterColor(color)}
            className={cn('size-6 shrink-0 rounded-full border border-black/20', p.presenterColor === color && 'ring-2 ring-[hsl(var(--gold))] ring-offset-2 ring-offset-background')}
            style={{ backgroundColor: color }} />
        ))}
      </div>
      {p.presenterStyle === 'laser-line' && (
        <label className="block space-y-1 text-[11px]">
          <span className="flex items-center justify-between gap-2">
            <span>{t('مدة بقاء خط الليزر بعد رفع القلم', 'Laser line fade time after release')}</span>
            <span className="shrink-0 font-mono-num">{p.presenterTrailDurationSeconds} {t('ث', 's')}</span>
          </span>
          <input data-testid={`input-${testPrefix}-pointer-trail-duration`} type="range" min={1} max={30}
            value={p.presenterTrailDurationSeconds}
            onChange={(event) => p.onPresenterTrailDuration(Number(event.currentTarget.value))}
            className="w-full accent-[hsl(var(--gold))]" />
        </label>
      )}
      <button type="button" data-testid={`button-${testPrefix}-pointer-dot-toggle`} onClick={p.onToggleDot}
        className="h-8 w-full rounded-lg bg-secondary px-2 text-[11px]">
        {p.dotVisible ? t('إخفاء المؤشر', 'Hide pointer') : t('إظهار المؤشر', 'Show pointer')}
      </button>
      <button type="button" data-testid={`button-${testPrefix}-pointer-settings`} onClick={onOpenSettings}
        className="h-8 w-full rounded-lg bg-secondary px-2 text-[11px]">
        {t('المزيد من إعدادات المؤشر…', 'More pointer settings…')}
      </button>
    </div>
  );
}

function EraserOptionsPanel({ p, onClose }: { p: FloatingToolbarProps; onClose: () => void }) {
  const { t } = useSettings();
  const modes: Array<{ value: EraserMode; ar: string; en: string }> = [
    { value: 'area', ar: 'جزئي', en: 'Partial' },
    { value: 'stroke', ar: 'ضربة كاملة', en: 'Stroke' },
    { value: 'object', ar: 'عنصر كامل', en: 'Object' },
  ];
  const previewSize = Math.max(18, Math.min(44, p.preciseWidth * 1.2));
  return (
    <div data-testid="eraser-options-panel" dir="rtl" className="w-full min-w-0 max-w-full space-y-2 overflow-x-hidden">
      <section data-testid="eraser-mode-section" className="space-y-1.5">
      <h4 className="text-[11px] font-semibold text-muted-foreground">{t('أوضاع المسح', 'Erase modes')}</h4>
      <div className="eraser-mode-grid grid gap-1" role="radiogroup" aria-label={t('وضع الممحاة', 'Eraser mode')}>
        {modes.map((mode) => (
          <button key={mode.value} type="button" role="radio" aria-checked={p.eraserMode === mode.value}
            data-testid={`eraser-type-${mode.value}`} onClick={() => p.onEraserMode(mode.value)}
            className={cn('min-h-10 min-w-0 whitespace-normal rounded-lg border px-1.5 py-1 text-[11px] leading-tight', p.eraserMode === mode.value ? 'border-[hsl(var(--gold))] bg-secondary text-foreground' : 'border-border text-muted-foreground')}>
            {t(mode.ar, mode.en)}
          </button>
        ))}
      </div>
      </section>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {p.eraserMode === 'area'
          ? t('يمسح الجزء الواقع داخل الدائرة فقط من ضربة القلم أو الماركر.', 'Removes only the stroke portion inside the eraser circle.')
          : p.eraserMode === 'stroke'
            ? t('يلمس ضربة قلم أو ماركر فيحذفها كاملة دون حذف العناصر المجاورة.', 'Touch a pen or highlighter stroke to remove that whole stroke.')
            : t('يحذف العنصر المضاف كاملًا عند لمسه، مثل شكل أو نص أو قصاصة.', 'Removes an entire added object when touched, such as a shape, text, or cutout.')}
      </p>
      {p.canManageDocumentAnnotations && (
        <section data-testid="eraser-page-clear-section" className="space-y-1 rounded-lg border border-destructive/35 bg-destructive/5 p-2">
        <h4 className="text-[11px] font-semibold text-muted-foreground">{t('الصفحة الحالية', 'Current page')}</h4>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {t('يمسح الكتابة والتعليقات المضافة لهذه الصفحة فقط، دون تغيير محتوى الملف الأصلي.', 'Clears added writing and annotations on this page only; the original file stays unchanged.')}
          </p>
          <button type="button" data-testid="eraser-clear-current-page" onClick={() => { p.onClearCurrentPageAnnotations(); onClose(); }}
            className="min-h-9 w-full whitespace-normal rounded-md border border-destructive/55 bg-destructive/10 px-2 py-1 text-start text-[11px] font-semibold leading-relaxed text-destructive hover:bg-destructive/15">
            {t('مسح الكتابة على الصفحة الحالية…', 'Clear writing on this page…')}
          </button>
        </section>
      )}
      <section data-testid="eraser-size-section" className="space-y-1.5 rounded-lg border border-border/70 bg-background/35 p-2">
        <h4 className="text-[11px] font-semibold text-muted-foreground">{t('الحجم والاستجابة', 'Size & response')}</h4>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap gap-1">
          {p.widths.map((value, index) => (
            <button key={value} type="button" data-testid={`eraser-size-${index}`} aria-label={`${t('حجم الممحاة', 'Eraser size')} ${value}`}
              aria-pressed={p.level === index} onClick={() => p.onLevel(index)}
              className={cn('grid size-10 shrink-0 place-items-center rounded-md hover:bg-secondary', p.level === index && 'ring-1 ring-[hsl(var(--petrol))]')}>
              <EraserCircle value={value} min={p.widthMin} max={p.widthMax} />
            </button>
          ))}
        </div>
        <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-background/70" aria-label={t('معاينة حجم الممحاة', 'Eraser size preview')}>
          <span data-testid="eraser-size-preview" className="rounded-full border border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.12)]"
            style={{ width: previewSize, height: previewSize }} />
        </div>
      </div>
      <ToolSizeControl value={p.preciseWidth} min={p.widthMin} max={p.widthMax} onChange={p.onPreciseWidth}
        testId="eraser-precise-size" label={t('قطر الممحاة بدقة', 'Precise eraser diameter')} color={p.color} compact kind="eraser" />
      </section>
      <section data-testid="eraser-scope-section" className="space-y-1.5">
        <h4 className="text-[11px] font-semibold text-muted-foreground">{t('نطاق الممحاة', 'Eraser scope')}</h4>
      <label className="flex min-h-8 items-center gap-2 rounded-md px-1 text-xs">
        <input type="checkbox" data-testid="eraser-only-highlighter" checked={p.eraserOnlyHighlighter}
          onChange={(event) => p.onEraserOnlyHighlighter(event.currentTarget.checked)} className="accent-[hsl(var(--petrol))]" />
        <span>{t('مسح الماركر فقط', 'Only erase highlighter')}</span>
      </label>
      <label className="block space-y-1 rounded-md border border-border/70 p-2 text-[10px]">
        <span className="flex items-center justify-between gap-2">
          <span>{t('استجابة تتبّع الحركة', 'Motion tracking sensitivity')}</span>
          <output className="font-mono-num">{p.eraserSensitivity}%</output>
        </span>
        <input type="range" min="50" max="200" step="10" value={p.eraserSensitivity}
          data-testid="eraser-sensitivity" aria-label={t('استجابة تتبّع حركة الممحاة', 'Eraser motion tracking sensitivity')}
          onChange={(event) => p.onEraserSensitivity(Number(event.currentTarget.value))}
          className="w-full accent-[hsl(var(--petrol))]" />
        <span className="block leading-relaxed text-muted-foreground">
          {t('تؤثر على كثافة تتبّع الحركة فقط، ولا تغيّر قطر الدائرة.', 'Changes movement sampling only; it does not change the eraser diameter.')}
        </span>
      </label>
      {p.eraserPressureAvailable ? (
        <label className="flex min-h-8 items-center gap-2 rounded-md px-1 text-xs">
          <input type="checkbox" data-testid="eraser-pressure-sensitive" checked={p.eraserPressureEnabled}
            onChange={(event) => p.onEraserPressureEnabled(event.currentTarget.checked)} className="accent-[hsl(var(--petrol))]" />
          <span>{t('تغيير القطر حسب ضغط القلم', 'Pressure-sensitive diameter')}</span>
        </label>
      ) : (
        <p data-testid="eraser-pressure-unavailable" className="rounded-md bg-secondary/60 px-2 py-1.5 text-[10px] leading-relaxed text-muted-foreground">
          {t('حساسية الضغط غير مفعّلة: لم تُرصد بيانات ضغط متغيرة وموثوقة من القلم.', 'Pressure sensitivity is unavailable until the stylus reports reliable variable pressure.')}
        </p>
      )}
      </section>
      {p.canManageDocumentAnnotations && (
        <section data-testid="eraser-document-section" className="grid gap-1 border-t border-border/70 pt-2">
          <h4 className="mb-0.5 text-[11px] font-semibold text-muted-foreground">{t('كل صفحات الملف', 'Entire document')}</h4>
          <button type="button" data-testid="eraser-clear-all-document-pages" onClick={() => { p.onClearAllDocumentAnnotations(); onClose(); }}
            className="min-h-8 rounded-md border border-destructive/40 px-2 text-start text-xs text-destructive hover:bg-destructive/10">
            {t('مسح الكتابة على كل صفحات الملف…', 'Clear writing on all document pages…')}
          </button>
          {p.hasDocumentAnnotationRecovery && (
            <button type="button" data-testid="eraser-restore-document-annotations" onClick={() => { p.onRestoreDocumentAnnotations(); onClose(); }}
              className="min-h-8 rounded-md border border-[hsl(var(--gold)/.65)] px-2 text-start text-xs hover:bg-[hsl(var(--gold)/.10)]">
              {t('استعادة آخر مسح شامل', 'Restore last full clear')}
            </button>
          )}
          {p.canExportAnnotatedPdf && (
            <button type="button" data-testid="eraser-export-annotated-pdf" onClick={() => { p.onExportAnnotatedPdf(); onClose(); }}
              className="min-h-8 rounded-md bg-[hsl(var(--petrol))] px-2 text-start text-xs text-white hover:brightness-110">
              {t('تصدير PDF مع التعليقات…', 'Export annotated PDF…')}
            </button>
          )}
        </section>
      )}
    </div>
  );
}

function DrawingToolOptionsPanel({ p, profileKind, onClose }: { p: FloatingToolbarProps; profileKind: 'pen' | 'pencil' | 'highlight'; onClose?: () => void }) {
  const { t } = useSettings();
  const isHighlight = profileKind === 'highlight';
  const isPencil = profileKind === 'pencil';
  const highlightVariant = p.drawingProfiles.highlight.highlightVariant;
  const profileId: DrawingProfileId = isHighlight
    ? highlightVariant === 'marker' ? 'marker' : 'highlight'
    : p.brush;
  const profile = p.drawingProfiles[profileId];
  const change = (patch: Partial<DrawingToolProfile>) => p.onDrawingProfileChange(profileId, patch);
  const isTransparentHighlighter = isHighlight && highlightVariant !== 'marker';
  const showRoundness = isHighlight ? !isTransparentHighlighter : ['marker', 'felt-tip', 'brush'].includes(p.brush);
  const studioFamily: BrushStudioFamily = isPencil ? 'pencil'
    : isHighlight ? 'marker'
      : p.brush === 'brush' ? 'brush' : 'pen';
  const visibleInstalled = p.brushStudioState.installedIds
    .filter((id) => !p.brushStudioState.hiddenIds.includes(id))
    .map((id) => BRUSH_STUDIO_PRESETS.find((preset) => preset.id === id))
    .filter((preset): preset is BrushStudioPreset => !!preset)
    .filter((preset) => isPencil ? preset.family === 'pencil'
      : isHighlight ? preset.family === 'marker'
        : studioFamily === 'brush' ? preset.family === 'brush'
          : preset.family === 'pen' || preset.family === 'arabic');
  const MarkerIcon = BRUSH_META.marker.icon;
  const pressureLabel = !p.pressureModeEnabled
    ? t('الضغط متوقف من إعدادات القلم العامة؛ لا يُطبّق الآن.', 'Pressure is disabled in general pen settings and is not applied.')
    : p.pressureCapability === 'available'
    ? t('تم رصد ضغط متغير حقيقي من إدخال القلم.', 'Real variable pen pressure has been detected.')
    : p.pressureCapability === 'unavailable'
      ? t('الإدخال الأخير لا يرسل ضغطًا متغيرًا؛ السمك اليدوي يعمل كالمعتاد.', 'The last input reports no variable pressure; manual thickness remains available.')
      : p.androidRuntime
        ? t('لم يُرصد ضغط متغير بعد؛ نوع الإدخال هو ما يبلّغه النظام.', 'No variable pressure has been detected; this reflects the input type reported by the system.')
        : t('لم يُرصد ضغط متغير بعد. TACT قد يظهر كفأرة؛ نوع الإدخال هو ما يبلّغه النظام.', 'No variable pressure has been detected. TACT may report as a mouse; this reflects the input type reported by the system.');
  return (
    <div data-testid={`drawing-options-${profileKind}`} className="drawing-options-panel w-full min-w-0 space-y-1 overflow-x-hidden pe-1">
      {isHighlight && <>
        <section data-testid="highlight-mode-switcher" className="grid grid-cols-2 gap-1" aria-label={t('نوع قلم التظليل', 'Highlighter type')}>
          <button type="button" data-testid="highlight-mode-marker" aria-pressed={highlightVariant === 'marker'}
            onClick={() => p.onDrawingProfileChange('highlight', { highlightVariant: 'marker' })}
            className={cn('flex min-h-9 items-center justify-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors',
              highlightVariant === 'marker' ? 'border-[hsl(var(--petrol)/.55)] bg-secondary text-foreground' : 'border-border text-muted-foreground hover:bg-secondary')}>
            <MarkerIcon className="size-4" />{t('ماركر', 'Marker')}
          </button>
          <button type="button" data-testid="highlight-mode-highlighter" aria-pressed={highlightVariant !== 'marker'}
            onClick={() => p.onDrawingProfileChange('highlight', { highlightVariant: 'highlighter' })}
            className={cn('flex min-h-9 items-center justify-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors',
              highlightVariant !== 'marker' ? 'border-[hsl(var(--petrol)/.55)] bg-secondary text-foreground' : 'border-border text-muted-foreground hover:bg-secondary')}>
            <Highlighter className="size-4" />{t('هايلايتر', 'Highlighter')}
          </button>
        </section>
        <p className="text-[10px] leading-relaxed text-muted-foreground">
          {highlightVariant === 'marker'
            ? t('الماركر يرسم خطًا واضحًا، وسمكه ولونه مستقلان عن القلم العادي.', 'Marker draws a solid line with thickness and color separate from the regular pen.')
            : t('الهايلايتر يلوّن خلف المحتوى، وإعداداته مستقلة عن الماركر والقلم العادي.', 'Highlighter colors behind content with settings separate from marker and regular pen.')}
        </p>
      </>}
      {!isHighlight && <>
        <section data-testid="drawing-tip-section" className="space-y-1">
        <h4 className="text-[10px] font-semibold text-muted-foreground">{isPencil ? t('نوع قلم الرصاص', 'Pencil type') : t('نوع رأس قلم الحبر', 'Ink tip')}</h4>
        <div className="grid grid-cols-2 gap-1">
          {(isPencil ? PENCIL_BRUSHES : PEN_BRUSHES).map((brush) => {
            const MetaIcon = BRUSH_META[brush].icon;
            const iconId = brush === 'pencil' || brush === 'pencil-2b' ? 'pencil' : brush === 'fountain' ? 'fountain' : 'pen';
            const use3dIcon = brush === 'pen' || brush === 'pencil' || brush === 'pencil-2b' || brush === 'fountain';
            return <button key={brush} type="button" data-testid={`brush-${brush}`} aria-pressed={p.brush === brush}
              onClick={() => p.onBrush(brush)}
              className={cn('flex min-h-8 min-w-0 items-center gap-1.5 rounded-md border border-transparent px-1.5 text-start text-[10px] transition-colors', p.brush === brush ? 'border-[hsl(var(--petrol)/.55)] bg-secondary text-foreground ring-1 ring-[hsl(var(--petrol)/.25)]' : 'text-muted-foreground hover:bg-secondary')}>
              {p.presentation.floatingBarIconStyle === 'modern3d' && use3dIcon
                ? <img src={floatingBar3DIconUrl(iconId)} alt="" aria-hidden="true" className="floating-bar-brush-option-icon" />
                : <MetaIcon className="size-4 shrink-0" />}
              <span className="min-w-0 flex-1 truncate">{t(BRUSH_META[brush].ar, BRUSH_META[brush].en)}</span>
              <svg viewBox="0 0 80 30" className="h-5 w-10 shrink-0 rounded bg-[hsl(var(--paper))]" aria-hidden>
                <AnnShape o={{ id: brush, type: 'pen', brush, color: profile.color,
                  width: brush === 'pencil' ? 1.8 : brush === 'pencil-2b' ? 2.8 : 2.4,
                  points: SAMPLE, widths: brush === 'fountain' || brush === 'brush' ? SAMPLE_W : undefined }} />
              </svg>
            </button>;
          })}
        </div>
        {!isPencil && <div className="flex gap-1" role="group" aria-label={t('إعدادات القلم المسبقة', 'Pen presets')}>
          {[0, 1, 2].map((index) => <button key={index} type="button" data-testid={`pen-preset-${index + 1}`}
            aria-pressed={p.activePenPreset === index} onClick={() => p.onPenPreset(index)}
            className={cn('h-6 flex-1 rounded-md border text-[10px]', p.activePenPreset === index ? 'border-[hsl(var(--gold))] bg-secondary' : 'border-border')}>
            {t(`قلم ${index + 1}`, `Pen ${index + 1}`)}
          </button>)}
        </div>}
        </section>
      </>}
      <section data-testid="drawing-my-brushes" className="space-y-1 rounded-lg border border-border/70 bg-background/30 p-1.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[10px] font-semibold text-muted-foreground">{t('أدواتي', 'My brushes')}</h4>
          <button type="button" data-testid={`button-open-brush-studio-${profileKind}`}
            onClick={() => { onClose?.(); p.onOpenBrushStudio(studioFamily); }}
            className="min-h-7 rounded-md border border-[hsl(var(--petrol)/.35)] px-2 text-[10px] font-medium text-[hsl(var(--petrol))] hover:bg-[hsl(var(--petrol)/.07)]">
            {t('استوديو الأقلام', 'Brush Studio')}
          </button>
        </div>
        {visibleInstalled.length ? (
          <div className="flex gap-1.5 overflow-x-auto pb-1" data-testid={`installed-brushes-${profileKind}`}>
            {visibleInstalled.map((preset) => (
              <button key={preset.id} type="button" data-testid={`use-installed-brush-${preset.id}`}
                aria-pressed={p.activeBrushPresetId === preset.id}
                onClick={() => { p.onUseBrushStudioPreset(preset); onClose?.(); }}
                title={t(preset.nameAr, preset.nameEn)}
                className={cn('flex min-w-[78px] max-w-[96px] shrink-0 flex-col items-center gap-1 rounded-md border px-1.5 py-1 text-[9px] transition-colors',
                  p.activeBrushPresetId === preset.id ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.08)]' : 'border-border hover:bg-secondary')}>
                <svg viewBox="0 0 320 90" className="h-6 w-full overflow-visible" aria-hidden="true">
                  <AnnShape o={{ id: `studio-installed-${preset.id}`, type: 'pen', brush: preset.baseBrush,
                    brushPresetId: preset.id, color: profile.color, width: Math.max(1.4, profile.width),
                    opacity: profile.opacity / 100, roundness: 100, points: BRUSH_STUDIO_SAMPLE }} />
                </svg>
                <span className="w-full truncate">{t(preset.nameAr, preset.nameEn)}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-1">
            <p data-testid={`status-no-installed-brushes-${profileKind}`} className="py-1 text-[10px] text-muted-foreground">
              {t('لم تضف أدوات لهذه الفئة بعد. اضغط «استوديو الأقلام» بالأعلى لإضافة قلم أو خط.',
                'No brushes added in this family yet. Use "Brush Studio" above to add a pen or line.')}
            </p>
            <button type="button" data-testid={`button-open-brush-studio-empty-${profileKind}`}
              onClick={() => { onClose?.(); p.onOpenBrushStudio(studioFamily); }}
              className="min-h-8 w-full rounded-md border border-[hsl(var(--gold)/.55)] bg-[hsl(var(--gold)/.12)] px-2 text-[10px] font-semibold text-foreground hover:bg-[hsl(var(--gold)/.2)]">
              {t('إضافة أدوات من استوديو الأقلام', 'Add tools from Brush Studio')}
            </button>
          </div>
        )}
      </section>
      <div className="drawing-options-stack">
        <section data-testid="drawing-size-section" className="min-w-0 space-y-1.5 rounded-lg border border-border/70 bg-background/30 p-1.5">
          <h4 className="text-[10px] font-semibold text-muted-foreground">{t('السُمك والحجم', 'Thickness & size')}</h4>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1 text-[11px]"><span>{t('ثلاثة أحجام سريعة', 'Three quick sizes')}</span><output className="font-mono-num">{profile.width.toFixed(1)}</output></div>
            <div className="flex gap-1" role="group" aria-label={t('أحجام الخط السريعة', 'Quick stroke sizes')}>
              {profile.quickWidths.map((value, index) => <button key={index} type="button" data-testid={`${profileKind}-quick-width-${index}`}
                aria-label={`${t('السماكة', 'Thickness')} ${value}`} aria-pressed={profile.activeQuickWidth === index}
                onClick={() => p.onProfileQuickSize(profileId, index)}
                className={cn('grid h-7 min-w-0 flex-1 place-items-center rounded-md border border-border transition-colors hover:bg-secondary', profile.activeQuickWidth === index && 'border-[hsl(var(--gold))] bg-secondary')}>
                <StrokeSample width={value} color={profile.color} className="h-5 w-10" />
              </button>)}
            </div>
            <ToolSizeControl value={profile.width} min={profileId === 'highlight' ? 1 : profileId === 'marker' ? 1 : 0.3}
              max={profileId === 'highlight' ? 80 : profileId === 'marker' ? 48 : 24} onChange={(width) => p.onProfilePreciseWidth(profileId, width)}
              testId={`${profileKind}-precise-width`} label={t('سُمك دقيق للحجم النشط', 'Fine thickness for active size')} color={profile.color} compact />
          </div>
        </section>
        <section data-testid="drawing-color-section" className="min-w-0 space-y-1.5 rounded-lg border border-border/70 bg-background/30 p-1.5">
          <h4 className="text-[10px] font-semibold text-muted-foreground">{t('الألوان', 'Colors')}</h4>
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={t('الألوان السريعة المفضلة', 'Favorite quick colors')}>
            {p.quickColors.map((color, index) => <button key={`${color}-${index}`} type="button" role="radio"
              aria-label={`${t('لون سريع', 'Quick color')} ${index + 1}`} aria-checked={profile.color.toLowerCase() === color.toLowerCase()}
              data-testid={`${profileKind}-favorite-color-${index}`} onClick={() => p.onDrawingProfileChange(profileId, { color })}
              className={cn('size-5 shrink-0 rounded-full border border-black/10 shadow-sm transition-transform hover:scale-110 dark:border-white/45',
                profile.color.toLowerCase() === color.toLowerCase() && 'ring-2 ring-[hsl(var(--gold))] ring-offset-2 ring-offset-[hsl(var(--card))]')}
              style={{ background: color }} />)}
            <span className="text-[10px] text-muted-foreground">{t('سريعة', 'Quick')}</span>
          </div>
          <div className="drawing-options-color-grid grid grid-cols-6 gap-1" role="radiogroup" aria-label={t('لوحة الألوان', 'Color palette')}>
            {(profileId === 'highlight' ? HIGHLIGHT_COLORS : INK_PALETTE).map((color) => <button key={color} type="button" role="radio" aria-label={color}
              aria-checked={profile.color === color} data-testid={`${profileKind}-color-${color.slice(1)}`}
              onClick={() => change({ color })}
              className={cn('size-[18px] rounded-full border border-black/10 transition-transform hover:scale-110 dark:border-white/45', profile.color === color && 'ring-2 ring-[hsl(var(--gold))] ring-offset-2 ring-offset-[hsl(var(--card))]')} style={{ background: color }} />)}
          </div>
          <CustomColorPicker value={profile.color}
            onChange={(color) => change({ color })}
            testId={`custom-${profileKind}-color`} label={t('لون مخصص', 'Custom color')} />
        </section>
      </div>
      <section data-testid="drawing-opacity-section" className="space-y-1 rounded-lg border border-border/70 bg-background/30 p-1">
        <h4 className="text-[10px] font-semibold text-muted-foreground">{t('الشفافية وشكل الرأس', 'Opacity & tip shape')}</h4>
      <div className="space-y-1">
        <label className="flex items-center justify-between gap-2 text-[11px]">
          <span>{t('الشفافية', 'Opacity')}</span><output>{Math.round(profile.opacity)}%</output>
        </label>
        <CaptureRange value={profile.opacity} min={0} max={100} step={1}
          onChange={(opacity) => change({ opacity })}
          testId={`${profileKind}-opacity`} label={t('شفافية أداة الكتابة', 'Drawing tool opacity')}
          className="h-4 w-full cursor-pointer"
          fillClassName="top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[hsl(var(--petrol))]"
          thumbClassName="size-4">
          <span aria-hidden className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-primary/20" />
        </CaptureRange>
      </div>
      {showRoundness && <div className="space-y-1">
        <div className="text-[11px]">{t('استدارة الرأس', 'Tip roundness')}</div>
        <div className="grid grid-cols-2 gap-1">
          {[{ value: 0, ar: 'إزميلي', en: 'Chisel' }, { value: 100, ar: 'مستدير', en: 'Round' }].map((option) => (
            <button key={option.value} type="button" data-testid={`${profileKind}-roundness-${option.value}`}
              aria-pressed={profile.roundness === option.value} onClick={() => change({ roundness: option.value })}
              className={cn('h-6 rounded-md border text-[10px] transition-colors', profile.roundness === option.value ? 'border-[hsl(var(--gold))] bg-secondary' : 'border-border')}>
              {t(option.ar, option.en)}
            </button>
          ))}
        </div>
      </div>}
      </section>
      <section data-testid="drawing-pressure-section" className="space-y-1 rounded-lg border border-border/70 bg-background/30 p-1">
      <h4 className="text-[10px] font-semibold text-muted-foreground">{t('استجابة القلم', 'Pen response')}</h4>
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span>{t('حساسية الضغط الحقيقي', 'Real pressure sensitivity')}</span>
          <output>{Math.round(profile.pressureSensitivity)}%</output>
        </div>
        <input data-testid={`${profileKind}-pressure-sensitivity`} aria-label={t('حساسية الضغط', 'Pressure sensitivity')}
          type="range" min={0} max={200} step={5} value={profile.pressureSensitivity}
          disabled={!p.pressureModeEnabled || p.pressureCapability !== 'available'}
          onChange={(event) => change({ pressureSensitivity: Number(event.currentTarget.value) })}
          className="w-full accent-[hsl(var(--petrol))] disabled:opacity-40" />
        <p data-testid={`${profileKind}-pressure-status`} className="text-[10px] leading-relaxed text-muted-foreground">{pressureLabel}</p>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-1 text-[10px]">
          <span className="flex justify-between"><span>{t('إضافة تنعيم للأداة', 'Additional tool smoothing')}</span><output>{profile.smoothing}%</output></span>
          <input data-testid={`${profileKind}-smoothing`} type="range" min={0} max={100} step={1} value={profile.smoothing}
            onChange={(event) => change({ smoothing: Number(event.currentTarget.value) })}
            className="w-full accent-[hsl(var(--petrol))]" />
        </label>
        <label className="space-y-1 text-[10px]">
          <span className="flex justify-between"><span>{t('زيادة تثبيت الأداة', 'Additional tool stabilization')}</span><output>{profile.stabilization}%</output></span>
          <input data-testid={`${profileKind}-stabilization`} type="range" min={0} max={100} step={1} value={profile.stabilization}
            onChange={(event) => change({ stabilization: Number(event.currentTarget.value) })}
            className="w-full accent-[hsl(var(--petrol))]" />
        </label>
      </div>
      {isTransparentHighlighter && <div className="space-y-2 border-t border-border pt-2">
        <label className="flex items-center gap-2 text-[11px]">
          <input data-testid="highlight-behind-ink" type="checkbox" checked={profile.highlightBehindInk}
            onChange={(event) => change({ highlightBehindInk: event.currentTarget.checked })}
            className="accent-[hsl(var(--petrol))]" />
          <span>{t('إظهار التظليل خلف حبر التعليقات', 'Place highlighter behind annotation ink')}</span>
        </label>
        <label className="flex items-center gap-2 text-[11px]">
          <input data-testid="highlight-straight-lines" type="checkbox" checked={profile.straightHighlight}
            onChange={(event) => change({ straightHighlight: event.currentTarget.checked })}
            className="accent-[hsl(var(--petrol))]" />
          <span>{t('رسم التظليل بخطوط مستقيمة', 'Draw highlighter as straight lines')}</span>
        </label>
      </div>}
      </section>
    </div>
  );
}

function BrushStudioHost({ p, onCloseFlyout }: { p: FloatingToolbarProps; onCloseFlyout: () => void }) {
  const { t } = useSettings();
  const profile = p.drawingProfile;
  return (
    <Suspense fallback={p.brushStudioOpen ? (
      <div role="status" data-testid="status-loading-brush-studio" className="fixed inset-0 z-[250] grid place-items-center bg-black/30 p-4">
        <span className="rounded-xl border border-border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-xl">
          {t('جارٍ فتح استوديو الأقلام…', 'Opening Brush Studio…')}
        </span>
      </div>
    ) : null}>
      <BrushStudioDialog
        open={p.brushStudioOpen}
        onOpenChange={(open) => {
          if (open) onCloseFlyout();
          p.onBrushStudioOpenChange(open);
        }}
        state={p.brushStudioState}
        familyFilter={p.brushStudioFamilyFilter}
        onFamilyFilterChange={p.onBrushStudioFamilyFilterChange}
        activePresetId={p.brushStudioSelectionId}
        onActivePresetChange={p.onBrushStudioActivePresetChange}
        previewColor={profile.color}
        previewWidth={profile.width}
        previewOpacity={profile.opacity / 100}
        renderPreview={(preset, input) => (
          <svg viewBox="0 0 320 90" className="h-24 w-full" role="presentation">
            <AnnShape o={{ id: `studio-preview-${preset.id}`, type: 'pen', brush: preset.baseBrush,
              brushPresetId: preset.existingEquivalent ? undefined : preset.id, color: input.color, width: input.width,
              opacity: input.opacity, roundness: 100, points: BRUSH_STUDIO_SAMPLE }} />
          </svg>
        )}
        onAddPreset={p.onAddBrushStudioPreset}
        onRemovePreset={p.onRemoveBrushStudioPreset}
        onHidePreset={p.onHideBrushStudioPreset}
        onUnhidePreset={p.onUnhideBrushStudioPreset}
        onMovePreset={p.onMoveBrushStudioPreset}
        onTryPreset={(preset) => {
          p.onUseBrushStudioPreset(preset);
          p.onBrushStudioOpenChange(false);
          onCloseFlyout();
        }}
      />
    </Suspense>
  );
}

function AnimatedPageCount({ currentPage, totalPages, testId }: {
  currentPage: number;
  totalPages: number;
  testId: string;
}) {
  const previousPage = useRef(currentPage);
  const direction = currentPage < previousPage.current ? 'previous' : 'next';
  useEffect(() => { previousPage.current = currentPage; }, [currentPage]);
  return (
    <span key={currentPage} data-testid={testId} data-motion-direction={direction} aria-live="polite"
      className="aew-motion-page-counter shrink-0 px-0.5 text-[10px] font-mono-num text-muted-foreground">
      {currentPage}/{totalPages}
    </span>
  );
}

export const FloatingToolbar = memo(function FloatingToolbar(p: FloatingToolbarProps) {
  const { t } = useSettings();
  const allowWindowsPenFallback = !p.androidRuntime && /windows/i.test(navigator.userAgent);
  const rootRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const toolbarStateRef = useRef(p.state);
  toolbarStateRef.current = p.state;
  const [fly, setFly] = useState<Fly>(null);
  const lastPaletteTapRef = useRef<{ index: number; at: number } | null>(null);
  const palettePointerTypeRef = useRef<string | null>(null);
  const paletteColorInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const suppressPaletteClickRef = useRef(false);
  const [draggedPaletteIndex, setDraggedPaletteIndex] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const dragFrameRef = useRef<number | null>(null);
  const toolbarMomentumFrameRef = useRef<number | null>(null);
  const [toolbarPanning, setToolbarPanning] = useState(false);
  const toolbarPanRef = useRef<{
    pointerId: number; pointerType: string; axis: 'x' | 'y'; startX: number; startY: number;
    startScrollLeft: number; startScrollTop: number; direction: 'ltr' | 'rtl'; dragging: boolean;
    lastCoordinate: number; lastAt: number; velocityPxPerMs: number;
  } | null>(null);
  const suppressToolbarClickRef = useRef(false);
  const autoCollapseTimerRef = useRef<number | null>(null);
  const toolSelectionSignature = `${p.tool}:${p.brush}:${p.shape}:${p.teacherToolsActive}`;
  const previousToolSelectionRef = useRef(toolSelectionSignature);
  const dragInfo = useRef<{
    ox: number; oy: number; pw: number; ph: number; w: number; h: number; boundsHeight: number; px: number; py: number;
    startX: number; startY: number; x: number; y: number; moved: boolean; collapsedFloatingBar: boolean;
    edgeFilled: boolean; edgePointerOffsetX: number; edgeSourceWidth: number; lastPointerX: number; lastPointerY: number;
    radialDragMetrics?: RadialDragMetrics;
  } | null>(null);
  const { dock } = p.state;
  const vertical = toolbarDockAxis(dock) === 'vertical';
  const compactScroll = p.state.style === 'compact';
  const horizontalScroll = compactScroll && !vertical;
  const verticalScroll = compactScroll && vertical;
  // Tell the workspace which side the Floating Bar is docked to, so its edge-swipe zone stays below the bar and
  // never steals the scroll swipe on a side-docked bar.
  const dockedSideForEdgeZone = compactScroll && !p.state.hidden && !p.state.collapsed && (dock === 'left' || dock === 'right') ? dock : null;
  useEffect(() => {
    const root = document.documentElement;
    if (dockedSideForEdgeZone) {
      root.dataset.floatingBarSide = dockedSideForEdgeZone;
      root.style.setProperty('--floating-bar-side-width', p.presentation.floatingBarIconStyle === 'modern3d' ? '52px' : '64px');
    } else {
      delete root.dataset.floatingBarSide;
      root.style.removeProperty('--floating-bar-side-width');
    }
    return () => {
      delete root.dataset.floatingBarSide;
      root.style.removeProperty('--floating-bar-side-width');
    };
  }, [dockedSideForEdgeZone, p.presentation.floatingBarIconStyle]);
  const floatingBarScrollStartKey = `${p.presentation.floatingBarOrder.join(',')}|${p.presentation.barTools.join(',')}`;
  const topDockedExpanded = compactScroll && dock === 'top' && !p.state.collapsed && !drag;
  const bottomDockedExpanded = compactScroll && dock === 'bottom' && !p.state.collapsed && !drag;
  const verticalSideDocked = verticalScroll && !drag && (dock === 'left' || dock === 'right');
  const paperDocked = verticalSideDocked || bottomDockedExpanded;
  const topDockedMerged = topDockedExpanded;
  const fullscreenTopDocked = topDockedMerged && p.fullscreen;
  const sharedPaneNormalTopDocked = p.sharedPaneLayout && !p.fullscreen;
  const verticalRailWidth = p.presentation.floatingBarIconStyle === 'modern3d' ? 56 : 68;
  const sideDockRailWidth = p.presentation.floatingBarIconStyle === 'modern3d' ? 52 : 64;
  const toolbarTheme = p.state.style === 'compact' ? p.presentation.floatingBarTheme : p.presentation.theme;
  const toolbarOpacity = p.state.style === 'compact' ? p.presentation.floatingBarOpacity : p.presentation.opacity;
  const tipSide = dock === 'top' ? 'bottom' : dock === 'bottom' ? 'top' : dock === 'left' ? 'right' : dock === 'right' ? 'left' : 'bottom';
  const installedStudioPresets = p.brushStudioState.installedIds
    .filter((id) => !p.brushStudioState.hiddenIds.includes(id))
    .map((id) => BRUSH_STUDIO_PRESETS.find((preset) => preset.id === id))
    .filter((preset): preset is BrushStudioPreset => !!preset);

  useEffect(() => {
    if (autoCollapseTimerRef.current !== null) {
      window.clearTimeout(autoCollapseTimerRef.current);
      autoCollapseTimerRef.current = null;
    }
    const selectionChanged = previousToolSelectionRef.current !== toolSelectionSignature;
    previousToolSelectionRef.current = toolSelectionSignature;
    if (!selectionChanged) return;
    if (p.state.style !== 'compact' || p.state.collapsed || !p.fullscreen
      || p.state.dock !== 'float' || !p.presentation.floatingBarAutoCollapse) return;
    autoCollapseTimerRef.current = window.setTimeout(() => {
      const latest = toolbarStateRef.current;
      if (p.fullscreen && latest.style === 'compact' && latest.dock === 'float' && !latest.hidden && !latest.collapsed) {
        setFly(null);
        p.onState({ ...latest, collapsed: true });
      }
      autoCollapseTimerRef.current = null;
    }, p.presentation.floatingBarAutoCollapseDelay);
  }, [
     p.fullscreen, p.onState, p.presentation.floatingBarAutoCollapse, p.presentation.floatingBarAutoCollapseDelay,
      p.state.collapsed, p.state.dock, p.state.style, toolSelectionSignature,
  ]);

  useEffect(() => () => {
    if (autoCollapseTimerRef.current !== null) window.clearTimeout(autoCollapseTimerRef.current);
  }, []);

  useEffect(() => {
    if (!fly) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target;
      const insideMenu = target instanceof Element && target.closest('[data-testid="radial-tool-options"]');
      const insidePortaledMenu = target instanceof Element && target.closest('[data-testid="smart-dock-frame"], [data-toolbar-flyout="smart-dock"], [data-toolbar-flyout="compact"]');
      // Pickers/selects opened from inside the popup render in their own portals; they count as inside.
      const insideNestedPortal = target instanceof Element && target.closest('[data-radix-popper-content-wrapper], [role="listbox"], [role="menu"], [data-radix-select-content], [data-radix-portal]');
      if (!rootRef.current?.contains(target as Node) && !insideMenu && !insidePortaledMenu && !insideNestedPortal) setFly(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFly(null); };
    // Capture phase: the page/drawing surface can stop pointerdown from bubbling, which left the popup open.
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey); };
  }, [fly]);
  useEffect(() => {
    if (!compactScroll) return;
    const viewport = scrollViewportRef.current;
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      if (verticalScroll) {
        if (viewport.scrollHeight <= viewport.clientHeight + 1 || event.ctrlKey) return;
        const delta = event.shiftKey && event.deltaX !== 0 ? event.deltaX : event.deltaY || event.deltaX;
        if (!delta) return;
        const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
        viewport.scrollTop = Math.max(0, Math.min(maxScroll, viewport.scrollTop + delta));
        event.preventDefault();
        return;
      }
      if (viewport.scrollWidth <= viewport.clientWidth + 1) return;
      const delta = toolbarWheelDelta({
        deltaX: event.deltaX, deltaY: event.deltaY, shiftKey: event.shiftKey, ctrlKey: event.ctrlKey,
      });
      if (delta === null) return;
      const isRtl = getComputedStyle(viewport).direction === 'rtl';
      const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      const minScroll = isRtl ? -maxScroll : 0;
      const maxScrollLeft = isRtl ? 0 : maxScroll;
      const nextScrollLeft = viewport.scrollLeft + (isRtl ? -delta : delta);
      viewport.scrollLeft = Math.max(minScroll, Math.min(maxScrollLeft, nextScrollLeft));
      event.preventDefault();
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheel);
  }, [compactScroll, verticalScroll]);

  useLayoutEffect(() => {
    if (!horizontalScroll || p.state.collapsed) return;
    const viewport = scrollViewportRef.current;
    if (!viewport) return;
    // In RTL, scrollLeft = 0 is the beginning of the flex order (the right edge).
    // Reset after customization so the first enabled tools are visible first.
    viewport.scrollLeft = 0;
  }, [floatingBarScrollStartKey, horizontalScroll, p.state.collapsed]);

  const cancelToolbarMomentum = () => {
    if (toolbarMomentumFrameRef.current !== null) {
      window.cancelAnimationFrame(toolbarMomentumFrameRef.current);
      toolbarMomentumFrameRef.current = null;
    }
    setToolbarPanning(false);
  };
  const startToolbarMomentum = (viewport: HTMLDivElement, axis: 'x' | 'y', initialVelocity: number) => {
    if (Math.abs(initialVelocity) < 0.08) return false;
    let velocity = Math.max(-1.8, Math.min(1.8, initialVelocity));
    let lastAt = performance.now();
    setToolbarPanning(true);
    const tick = (at: number) => {
      const step = toolbarPanMomentumStep({ velocityPxPerMs: velocity, elapsedMs: at - lastAt });
      lastAt = at;
      velocity = step.velocityPxPerMs;
      const previous = axis === 'y' ? viewport.scrollTop : viewport.scrollLeft;
      const maxScroll = axis === 'y'
        ? Math.max(0, viewport.scrollHeight - viewport.clientHeight)
        : Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      const rtl = axis === 'x' && getComputedStyle(viewport).direction === 'rtl';
      const minimum = rtl ? -maxScroll : 0;
      const maximum = rtl ? 0 : maxScroll;
      const next = Math.max(minimum, Math.min(maximum, previous + step.deltaPx));
      if (axis === 'y') viewport.scrollTop = next;
      else viewport.scrollLeft = next;
      const current = axis === 'y' ? viewport.scrollTop : viewport.scrollLeft;
      if (Math.abs(velocity) < 0.035 || Math.abs(current - previous) < 0.01) {
        toolbarMomentumFrameRef.current = null;
        setToolbarPanning(false);
        return;
      }
      toolbarMomentumFrameRef.current = window.requestAnimationFrame(tick);
    };
    toolbarMomentumFrameRef.current = window.requestAnimationFrame(tick);
    return true;
  };
  const onToolbarScrollPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    suppressToolbarClickRef.current = false;
    cancelToolbarMomentum();
    const viewport = scrollViewportRef.current;
    if (!viewport) return;
    const target = event.target;
    const element = target instanceof Element ? target : null;
    const isScrollHandle = Boolean(element?.closest('[data-toolbar-scroll-handle]'));
    // Let the browser compositor handle finger drags inside the horizontal tool lane.
    // Mouse and pen, plus swipes from fixed controls, stay on the custom pointer path.
    if (event.pointerType === 'touch' && horizontalScroll
      && element?.closest('[data-testid="toolbar-scroll-viewport"]')) return;
    // Swatches are draggable to reorder the palette with a mouse; touch and pen swipes that start on one must still scroll the bar.
    if (event.pointerType === 'mouse' && element?.closest('[data-floating-bar-color-index]')) return;
    if (element?.closest('.toolbar-horizontal-fixed-grip')) return;
    const isInteractiveTarget = !isScrollHandle && Boolean(element
      ?.closest('button, input, select, textarea, a, [role="button"], [contenteditable="true"]'));
    if (!shouldStartToolbarPan({
      pointerType: event.pointerType,
      button: event.button,
      buttons: event.buttons,
      isPrimary: event.isPrimary,
      isInteractiveTarget,
      allowInteractiveTargets: true,
      allowTouch: true,
      allowNonPrimaryPen: allowWindowsPenFallback,
    })) return;
    const canScroll = verticalScroll
      ? viewport.scrollHeight > viewport.clientHeight + 1
      : viewport.scrollWidth > viewport.clientWidth + 1;
    if (!canScroll) return;
    toolbarPanRef.current = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      axis: verticalScroll ? 'y' : 'x',
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: viewport.scrollLeft,
      startScrollTop: viewport.scrollTop,
      direction: getComputedStyle(viewport).direction === 'rtl' ? 'rtl' : 'ltr',
      dragging: false,
      lastCoordinate: verticalScroll ? event.clientY : event.clientX,
      lastAt: event.timeStamp,
      velocityPxPerMs: 0,
    };
  };
  const onToolbarScrollPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const pan = toolbarPanRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    const viewport = scrollViewportRef.current;
    if (!viewport) return;
    const delta = pan.axis === 'y' ? event.clientY - pan.startY : event.clientX - pan.startX;
    const coordinate = pan.axis === 'y' ? event.clientY : event.clientX;
    const now = Number.isFinite(event.timeStamp) ? event.timeStamp : performance.now();
    const elapsed = Math.max(1, now - pan.lastAt);
    const pointerDelta = coordinate - pan.lastCoordinate;
    const scrollVelocity = pan.axis === 'x' && pan.direction === 'rtl' ? pointerDelta : -pointerDelta;
    const sampleVelocity = Math.max(-2.5, Math.min(2.5, scrollVelocity / elapsed));
    const wasDragging = pan.dragging;
    pan.lastCoordinate = coordinate;
    pan.lastAt = now;
    // A pen tap carries a few px of jitter, so the pen needs a wider dead zone than a mouse
    // or a tap stops selecting tools and pans instead.
    const dragThreshold = pan.pointerType === 'pen' ? 12 : 6;
    const isDragging = pan.dragging || Math.abs(delta) >= dragThreshold;
    if (isDragging) {
      pan.velocityPxPerMs = wasDragging
        ? pan.velocityPxPerMs * 0.65 + sampleVelocity * 0.35
        : sampleVelocity;
    }
    // Use the same surface-level capture path for both axes. This keeps
    // horizontal touch drags independent of native scroller gesture handling.
    if (!pan.dragging && isDragging) {
      pan.dragging = true;
      setToolbarPanning(true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* Synthetic pointers may not support capture. */
      }
    }
    if (!isDragging) return;
    if (pan.axis === 'y') {
      viewport.scrollTop = Math.max(0, pan.startScrollTop - delta);
    } else {
      const next = toolbarPanPosition({
        startX: pan.startX,
        currentX: event.clientX,
        startScrollLeft: pan.startScrollLeft,
        direction: pan.direction,
        threshold: dragThreshold,
        alreadyDragging: pan.dragging,
      });
      viewport.scrollLeft = next.scrollLeft;
    }
    event.preventDefault();
  };
  const stopToolbarScrollPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const pan = toolbarPanRef.current;
    if (pan?.pointerId !== event.pointerId) return;
    if (pan.dragging) {
      suppressToolbarClickRef.current = true;
      window.setTimeout(() => { suppressToolbarClickRef.current = false; }, 500);
    }
    toolbarPanRef.current = null;
    const viewport = scrollViewportRef.current;
    const canContinueWithMomentum = event.type === 'pointerup'
      && pan.pointerType === 'touch'
      && pan.dragging
      && viewport
      && startToolbarMomentum(viewport, pan.axis, pan.velocityPxPerMs);
    if (!canContinueWithMomentum) setToolbarPanning(false);
  };
  const suppressToolbarClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!suppressToolbarClickRef.current) return;
    suppressToolbarClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };
  const onToolbarScrollKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const viewport = scrollViewportRef.current;
    if (!viewport) return;
    const step = event.shiftKey
      ? (verticalScroll ? viewport.clientHeight : viewport.clientWidth) * 0.8 : 80;
    const verticalKey = event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'PageUp' || event.key === 'PageDown';
    if (verticalScroll && (verticalKey || event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      const direction = event.key === 'ArrowUp' || event.key === 'PageUp' ? -1 : 1;
      const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
      viewport.scrollTop = event.key === 'Home' ? 0
        : event.key === 'End' ? maxScroll
          : Math.max(0, Math.min(maxScroll, viewport.scrollTop + direction * step));
      return;
    }
    if (!verticalScroll && (event.key === 'ArrowRight' || event.key === 'ArrowLeft' || event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      const isRtl = getComputedStyle(viewport).direction === 'rtl';
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      const delta = direction * step * (isRtl ? -1 : 1);
      const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      const endPosition = isRtl ? -maxScroll : maxScroll;
      viewport.scrollTo({ left: event.key === 'Home' ? 0 : event.key === 'End' ? endPosition : viewport.scrollLeft + delta, behavior: 'smooth' });
    }
  };
  useEffect(() => {
    if (!p.smartDock.autoHide || p.state.style !== 'smart-dock' || p.state.hidden
      || p.smartDock.state !== 'compact' || fly) return;
    const timeout = window.setTimeout(() => {
      p.onSmartDock({ ...p.smartDock, state: 'collapsed' });
    }, 2800);
    return () => window.clearTimeout(timeout);
  }, [fly, p.onSmartDock, p.smartDock, p.state.hidden, p.state.style]);

  const parentBox = () => {
    const par = rootRef.current?.offsetParent as HTMLElement | null;
    return par ? par.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  };

  useLayoutEffect(() => {
    if (p.state.style !== 'compact' || p.state.hidden || drag
      || (p.state.dock !== 'float' && p.state.dock !== 'left' && p.state.dock !== 'right')) return;
    const element = rootRef.current;
    if (!element) return;
    let frame = 0;
    const clampToViewport = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const parent = parentBox();
        const rect = element.getBoundingClientRect();
        const state = toolbarStateRef.current;
        const clamped = clampToolbarToBounds({
          x: rect.left - parent.left,
          y: rect.top - parent.top,
          parentWidth: parent.width,
          parentHeight: parent.height,
          toolbarWidth: rect.width,
          toolbarHeight: rect.height + (horizontalScroll && !state.collapsed && state.dock === 'float' ? 30 : 0),
          margin: 8,
        });
        const x = state.dock === 'float' ? clamped.x : state.x;
        const y = clamped.y;
        if (Math.abs(x - state.x) > 1 || Math.abs(y - state.y) > 1) {
          p.onState({ ...state, x, y, positioned: true });
        }
      });
    };
    const observer = new ResizeObserver(clampToViewport);
    if (element.offsetParent instanceof HTMLElement) observer.observe(element.offsetParent);
    window.addEventListener('resize', clampToViewport);
    clampToViewport();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', clampToViewport);
    };
  }, [drag, horizontalScroll, p.onState, p.state.dock, p.state.hidden, p.state.style, p.state.x, p.state.y]);

  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    const root = rootRef.current;
    if (!topDockedExpanded || !surface || !root) return;
    const portalHost = rootRef.current?.parentElement ?? surface.parentElement ?? document.body;
    const observedElements = new Set<HTMLElement>();
    let resizeObserver: ResizeObserver | null = null;
    let settledFrame = 0;
    const observeSize = (element: HTMLElement | null | undefined) => {
      if (!element || observedElements.has(element)) return;
      observedElements.add(element);
      resizeObserver?.observe(element);
    };
    const mainToolbarToggle = !p.fullscreen
      ? document.querySelector<HTMLElement>('[data-testid="button-toggle-main-toolbar"]')
      : null;
    const updateInsets = () => {
      const fullscreenLeftControls = p.fullscreen
        ? document.querySelector<HTMLElement>('[data-testid="fullscreen-top-utility-controls"]')
        : null;
      const mainToolbars = !p.fullscreen
        ? Array.from(document.querySelectorAll<HTMLElement>('[data-testid="main-document-toolbar"]'))
        : [];
      const normalFullscreenToggle = !p.fullscreen
        ? document.querySelector<HTMLElement>('[data-testid="button-workspace-fullscreen-toggle"]')
        : null;
      const mainToolbarControls = () => mainToolbars.flatMap((toolbar) =>
        Array.from(toolbar.querySelectorAll<HTMLElement>('button, input, [role="button"]')),
      );
      const mainToolbarFixedGroups = () => mainToolbars.flatMap((toolbar) => [
        toolbar.querySelector<HTMLElement>('.main-toolbar-end'),
        toolbar.querySelector<HTMLElement>('[data-testid="button-open-teacher-tools"]'),
        toolbar.querySelector<HTMLElement>('[data-testid="button-main-toolbar-overflow"]'),
      ].filter((element): element is HTMLElement => Boolean(element)));
      const rightControls = [
        p.fullscreen ? document.querySelector<HTMLElement>('[data-testid="fullscreen-right-utility-controls"]') : null,
        document.querySelector<HTMLElement>('[data-testid="fullscreen-floating-actions"]'),
        document.querySelector<HTMLElement>('[data-testid="button-pptx-actions"]'),
        document.querySelector<HTMLElement>('[data-testid="button-primary-pdf-fullscreen"]'),
        document.querySelector<HTMLElement>('[data-testid="button-fullscreen-floating-toggle"]'),
        document.querySelector<HTMLElement>('[data-testid="button-header-fullscreen"]'),
      ].filter((element): element is HTMLElement => Boolean(element));
      observeSize(surface);
      observeSize(rootRef.current);
      observeSize(fullscreenLeftControls);
      observeSize(mainToolbarToggle);
      observeSize(normalFullscreenToggle);
      mainToolbars.forEach(observeSize);
      mainToolbarFixedGroups().forEach(observeSize);
      mainToolbarControls().forEach(observeSize);
      rightControls.forEach(observeSize);
      const bounds = (p.fullscreen ? surface : rootRef.current)?.getBoundingClientRect()
        ?? surface.getBoundingClientRect();
      const toolbarBand = surface.getBoundingClientRect();
      const overlapsToolbarBand = (rect: DOMRect) => rect.width > 0 && rect.height > 0
        && rect.bottom > toolbarBand.top && rect.top < toolbarBand.bottom;
      const centerX = bounds.left + bounds.width / 2;
      const fixedLeftRect = fullscreenLeftControls?.getBoundingClientRect();
      const mainToolbarToggleRect = mainToolbarToggle?.getAttribute('aria-expanded') === 'false'
        ? mainToolbarToggle.getBoundingClientRect()
        : null;
      const normalFullscreenToggleRect = normalFullscreenToggle?.getBoundingClientRect();
      const mainToolbarButtonRects = mainToolbarControls().map((element) => element.getBoundingClientRect())
        .filter(overlapsToolbarBand);
      const mainToolbarGroupRects = mainToolbarFixedGroups().map((element) => element.getBoundingClientRect())
        .filter(overlapsToolbarBand);
      const leftRects = [
        ...(fixedLeftRect && overlapsToolbarBand(fixedLeftRect) ? [{ rect: fixedLeftRect, minimum: 208 }] : []),
        ...(mainToolbarToggleRect ? [{ rect: mainToolbarToggleRect, minimum: 0 }] : []),
        ...mainToolbarGroupRects
          .filter((rect) => rect.left + rect.width / 2 < centerX)
          .map((rect) => ({ rect, minimum: 0 })),
        ...mainToolbarButtonRects
          .filter((rect) => rect.width > 0 && rect.height > 0 && rect.left + rect.width / 2 < centerX)
          .map((rect) => ({ rect, minimum: 0 })),
      ];
      const requestedLeftReserve = leftRects.reduce((reserve, { rect, minimum }) => {
        if (rect.width <= 0 || rect.height <= 0) return reserve;
        return Math.max(reserve, minimum, rect.right - bounds.left + 16);
      }, p.fullscreen || sharedPaneNormalTopDocked ? 208 : 0);
      const rightRects = [
        ...rightControls.map((element) => element.getBoundingClientRect()).filter(overlapsToolbarBand),
        ...(normalFullscreenToggleRect && overlapsToolbarBand(normalFullscreenToggleRect)
          ? [normalFullscreenToggleRect] : []),
        ...mainToolbarGroupRects.filter((rect) => rect.left + rect.width / 2 >= centerX),
        ...mainToolbarButtonRects.filter((rect) => rect.width > 0 && rect.height > 0 && rect.right > centerX),
      ];
      const requestedRightReserve = rightRects.reduce((reserve, rect) =>
        rect.width > 0 && rect.height > 0 && rect.right > centerX
          ? Math.max(reserve, bounds.right - rect.left + 16)
          : reserve, p.fullscreen || sharedPaneNormalTopDocked ? 144 : 0);
      const leftReserve = Math.ceil(Math.min(bounds.width, requestedLeftReserve));
      const rightReserve = Math.ceil(Math.min(bounds.width, requestedRightReserve));
      const leftValue = `${leftReserve}px`;
      const rightValue = `${rightReserve}px`;
      if (surface.style.getPropertyValue('--fullscreen-toolbar-left-reserve') !== leftValue) {
        surface.style.setProperty('--fullscreen-toolbar-left-reserve', leftValue);
      }
      if (surface.style.getPropertyValue('--fullscreen-toolbar-right-reserve') !== rightValue) {
        surface.style.setProperty('--fullscreen-toolbar-right-reserve', rightValue);
      }
    };
    const scheduleUpdateInsets = () => {
      cancelAnimationFrame(settledFrame);
      settledFrame = requestAnimationFrame(updateInsets);
    };
    resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateInsets);
    updateInsets();
    scheduleUpdateInsets();
    const stopObservingToolbarPosition = observeToolbarPositionTransitions(root, scheduleUpdateInsets);
    const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(updateInsets);
    mutations?.observe(portalHost, { childList: true, subtree: true });
    const toggleStateMutations = typeof MutationObserver === 'undefined' || !mainToolbarToggle
      ? null
      : new MutationObserver(updateInsets);
    if (toggleStateMutations && mainToolbarToggle) {
      toggleStateMutations.observe(mainToolbarToggle, { attributes: true, attributeFilter: ['aria-expanded'] });
    }
    window.addEventListener('resize', updateInsets);
    return () => {
      cancelAnimationFrame(settledFrame);
      resizeObserver?.disconnect();
      mutations?.disconnect();
      toggleStateMutations?.disconnect();
      stopObservingToolbarPosition();
      window.removeEventListener('resize', updateInsets);
      surface.style.removeProperty('--fullscreen-toolbar-left-reserve');
      surface.style.removeProperty('--fullscreen-toolbar-right-reserve');
    };
  }, [p.fullscreen, sharedPaneNormalTopDocked, topDockedExpanded]);

  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    if (!bottomDockedExpanded || !surface) return;
    const portalHost = rootRef.current?.parentElement ?? surface.parentElement ?? document.body;
    let resizeObserver: ResizeObserver | null = null;
    const observedControls = new Set<HTMLElement>();
    const updateInsets = () => {
      const bounds = rootRef.current?.getBoundingClientRect() ?? surface.getBoundingClientRect();
      const centerX = bounds.left + bounds.width / 2;
      const hasVisibleRect = (rect: DOMRect) => rect.width > 0 && rect.height > 0
        && rect.bottom > bounds.top && rect.top < bounds.bottom;
      const leftControls = document.querySelector<HTMLElement>('[data-testid="fullscreen-reader-controls"]');
      const rightControls = document.querySelector<HTMLElement>('[data-testid="fullscreen-page-counter"]');
      [leftControls, rightControls].forEach((element) => {
        if (!element || observedControls.has(element)) return;
        observedControls.add(element);
        resizeObserver?.observe(element);
      });
      const leftRect = leftControls?.getBoundingClientRect();
      const rightRect = rightControls?.getBoundingClientRect();
      const leftReserve = leftRect && hasVisibleRect(leftRect) && leftRect.left < centerX
        ? Math.ceil(Math.max(72, leftRect.right - bounds.left + 16))
        : 72;
      const rightReserve = rightRect && hasVisibleRect(rightRect) && rightRect.right > centerX
        ? Math.ceil(Math.max(72, bounds.right - rightRect.left + 16))
        : 72;
      surface.style.setProperty('--fullscreen-toolbar-left-reserve', `${Math.min(bounds.width / 2, leftReserve)}px`);
      surface.style.setProperty('--fullscreen-toolbar-right-reserve', `${Math.min(bounds.width / 2, rightReserve)}px`);
    };
    resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateInsets);
    resizeObserver?.observe(surface);
    if (rootRef.current) resizeObserver?.observe(rootRef.current);
    updateInsets();
    const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(updateInsets);
    mutations?.observe(portalHost, { childList: true, subtree: true });
    window.addEventListener('resize', updateInsets);
    return () => {
      resizeObserver?.disconnect();
      mutations?.disconnect();
      window.removeEventListener('resize', updateInsets);
      surface.style.removeProperty('--fullscreen-toolbar-left-reserve');
      surface.style.removeProperty('--fullscreen-toolbar-right-reserve');
    };
  }, [bottomDockedExpanded]);

  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    const root = rootRef.current;
    if (!verticalSideDocked || !surface || !root) return;
    const portalHost = root.parentElement ?? surface.parentElement ?? document.body;
    let resizeObserver: ResizeObserver | null = null;
    const observedControls = new Set<HTMLElement>();
    const topControlSelectors = [
      '[data-testid="fullscreen-top-utility-controls"]',
      '[data-testid="fullscreen-right-utility-controls"]',
      '[data-testid="button-pptx-actions"]',
      '[data-testid="button-primary-pdf-fullscreen"]',
      '[data-testid="button-fullscreen-floating-toggle"]',
      '[data-testid="button-header-fullscreen"]',
      '[data-testid="button-toggle-main-toolbar"]',
      '[data-testid="main-document-toolbar"]',
    ];
    const bottomControlSelectors = [
      '[data-testid="fullscreen-reader-controls"]',
      '[data-testid="fullscreen-page-counter"]',
    ];
    const updateInsets = () => {
      const bounds = root.getBoundingClientRect();
      const controlsFor = (selectors: string[]) => selectors
        .flatMap((selector) => Array.from(document.querySelectorAll<HTMLElement>(selector)));
      const topControls = controlsFor(topControlSelectors);
      const bottomControls = controlsFor(bottomControlSelectors);
      [...topControls, ...bottomControls].forEach((element) => {
        if (observedControls.has(element)) return;
        observedControls.add(element);
        resizeObserver?.observe(element);
      });
      const intersectsRail = (rect: DOMRect) => rect.width > 0 && rect.height > 0
        && rect.right > bounds.left && rect.left < bounds.right;
      const topRects = topControls.map((element) => element.getBoundingClientRect()).filter(intersectsRail);
      const bottomRects = bottomControls.map((element) => element.getBoundingClientRect()).filter(intersectsRail);
      const topReserve = Math.max(72, ...topRects.map((rect) => rect.bottom - bounds.top + 16));
      const bottomReserve = Math.max(72, ...bottomRects.map((rect) => bounds.bottom - rect.top + 16));
      surface.style.setProperty('--toolbar-side-top-reserve', `${Math.min(bounds.height / 2, Math.ceil(topReserve))}px`);
      surface.style.setProperty('--toolbar-side-bottom-reserve', `${Math.min(bounds.height / 2, Math.ceil(bottomReserve))}px`);
    };
    resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateInsets);
    resizeObserver?.observe(root);
    resizeObserver?.observe(surface);
    updateInsets();
    const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(updateInsets);
    mutations?.observe(portalHost, { childList: true, subtree: true });
    window.addEventListener('resize', updateInsets);
    return () => {
      resizeObserver?.disconnect();
      mutations?.disconnect();
      window.removeEventListener('resize', updateInsets);
      surface.style.removeProperty('--toolbar-side-top-reserve');
      surface.style.removeProperty('--toolbar-side-bottom-reserve');
    };
  }, [verticalSideDocked]);

  /* ---------- drag & snap ---------- */
  const onGripDown = (e: GripPointerStart) => {
    if (p.presentation.locked) return;
    if (e.button > 0) return;
    const el = rootRef.current; if (!el) return;
    const r = el.getBoundingClientRect(); const pb = parentBox();
    const edgeFilled = p.state.style === 'compact' && p.state.positioned && !p.state.collapsed
      && (p.state.dock === 'top' || p.state.dock === 'bottom');
    const surface = surfaceRef.current;
    const viewport = scrollViewportRef.current;
    const surfaceStyle = surface ? getComputedStyle(surface) : null;
    const viewportStyle = viewport ? getComputedStyle(viewport) : null;
    const toolChildren = viewport ? Array.from(viewport.children) as HTMLElement[] : [];
    const toolsWidth = toolChildren.reduce((total, child) => total + child.getBoundingClientRect().width, 0);
    const toolsGap = Number.parseFloat(viewportStyle?.columnGap ?? '0') || 0;
    const surfaceGap = Number.parseFloat(surfaceStyle?.columnGap ?? '0') || 0;
    const fixedControlsWidth = surface?.querySelector<HTMLElement>('.toolbar-fixed-controls')?.getBoundingClientRect().width ?? 0;
    const fullscreenReserve = topDockedExpanded
      ? (Number.parseFloat(surfaceStyle?.getPropertyValue('--fullscreen-toolbar-left-reserve') ?? '0') || 0)
        + (Number.parseFloat(surfaceStyle?.getPropertyValue('--fullscreen-toolbar-right-reserve') ?? '0') || 0)
      : 0;
    const surfacePadding = Math.max(0,
      (Number.parseFloat(surfaceStyle?.paddingLeft ?? '0') || 0)
      + (Number.parseFloat(surfaceStyle?.paddingRight ?? '0') || 0)
      + (Number.parseFloat(surfaceStyle?.borderLeftWidth ?? '0') || 0)
      + (Number.parseFloat(surfaceStyle?.borderRightWidth ?? '0') || 0)
      - fullscreenReserve);
    const floatingWidth = edgeFilled
      ? Math.min(
        Math.max(180, fixedControlsWidth + toolsWidth + Math.max(0, toolChildren.length - 1) * toolsGap + surfaceGap + surfacePadding),
        Math.max(0, pb.width - 16),
      )
      : r.width;
    const edgeBounds = edgeFilled ? surface?.getBoundingClientRect() ?? r : r;
    const pointerOffsetX = e.clientX - edgeBounds.left;
    const offsetX = edgeFilled
      ? mapToolbarDragOffset(pointerOffsetX, edgeBounds.width, floatingWidth)
      : pointerOffsetX;
    const startX = edgeFilled
      ? Math.max(0, Math.min(pb.width - floatingWidth, e.clientX - pb.left - offsetX))
      : r.left - pb.left;
    dragInfo.current = {
      ox: offsetX, oy: e.clientY - r.top, pw: pb.width, ph: pb.height,
      w: floatingWidth, h: r.height,
      boundsHeight: r.height + (horizontalScroll && !p.state.collapsed ? 30 : 0),
      px: pb.left, py: pb.top,
      startX: e.clientX, startY: e.clientY, x: startX, y: r.top - pb.top, moved: false,
      collapsedFloatingBar: p.state.style === 'compact' && p.state.collapsed,
      edgeFilled, edgePointerOffsetX: pointerOffsetX, edgeSourceWidth: edgeBounds.width,
      lastPointerX: e.clientX, lastPointerY: e.clientY,
      radialDragMetrics: e.radialDragMetrics,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setFly(null);
    setDrag({ x: startX, y: r.top - pb.top });
  };
  useLayoutEffect(() => {
    const d = dragInfo.current;
    const root = rootRef.current;
    if (!drag || !d?.edgeFilled || !root) return;
    const measured = root.getBoundingClientRect();
    if (measured.width <= 0 || measured.height <= 0) return;

    d.w = measured.width;
    d.h = measured.height;
    d.boundsHeight = measured.height + (horizontalScroll && !p.state.collapsed ? 30 : 0);
    d.ox = mapToolbarDragOffset(d.edgePointerOffsetX, d.edgeSourceWidth, measured.width);
    const minX = d.radialDragMetrics ? 8 - d.px : 0;
    const maxX = d.radialDragMetrics ? window.innerWidth - d.px - d.w - 8 : d.pw - d.w;
    d.x = Math.max(minX, Math.min(maxX, d.lastPointerX - d.px - d.ox));
    d.y = Math.max(0, Math.min(d.ph - d.boundsHeight, d.lastPointerY - d.py - d.oy));
    root.style.left = `${d.x}px`;
    root.style.top = `${d.y}px`;
    if (drag.x !== d.x || drag.y !== d.y) setDrag({ x: d.x, y: d.y });
  }, [drag, horizontalScroll, p.state.collapsed]);
  const onGripMove = (e: React.PointerEvent) => {
    const d = dragInfo.current; if (!d) return;
    d.lastPointerX = e.clientX;
    d.lastPointerY = e.clientY;
    if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 5) d.moved = true;
    const minX = d.radialDragMetrics ? 8 - d.px : 0;
    const maxX = d.radialDragMetrics ? window.innerWidth - d.px - d.w - 8 : d.pw - d.w;
    const minY = d.radialDragMetrics ? 8 - d.py : 0;
    const maxY = d.radialDragMetrics ? window.innerHeight - d.py - d.boundsHeight - 8 : d.ph - d.boundsHeight;
    d.x = Math.max(minX, Math.min(maxX, e.clientX - d.px - d.ox));
    d.y = Math.max(minY, Math.min(maxY, e.clientY - d.py - d.oy));
    if (dragFrameRef.current !== null) return;
    dragFrameRef.current = window.requestAnimationFrame(() => {
      dragFrameRef.current = null;
      const latest = dragInfo.current;
      const root = rootRef.current;
      if (!latest || !root) return;
      root.style.left = `${latest.x}px`;
      root.style.top = `${latest.y}px`;
    });
  };
  const onGripUp = (e: React.PointerEvent) => {
    if (dragFrameRef.current !== null) {
      window.cancelAnimationFrame(dragFrameRef.current);
      dragFrameRef.current = null;
    }
    const d = dragInfo.current; dragInfo.current = null;
    if (!d) { setDrag(null); return; }
    if (d.collapsedFloatingBar && !d.moved) { setDrag(null); return; }
    if (!d.moved) { setDrag(null); return; }
    if (d.collapsedFloatingBar && d.moved) {
      suppressToolbarClickRef.current = true;
      window.setTimeout(() => { suppressToolbarClickRef.current = false; }, 150);
    }
    const next = resolveToolbarDragDrop({
      pointerX: d.radialDragMetrics ? e.clientX : e.clientX - d.px,
      pointerY: d.radialDragMetrics ? e.clientY : e.clientY - d.py,
      offsetX: d.ox,
      offsetY: d.oy,
      parentWidth: d.radialDragMetrics ? window.innerWidth : d.pw,
      parentHeight: d.radialDragMetrics ? window.innerHeight : d.ph,
      toolbarWidth: d.w,
      toolbarHeight: d.h,
    });
    let matepadArcSide: ToolbarState['matepadArcSide'];
    if (d.radialDragMetrics) {
      const targetScreenLeft = next.x;
      const targetScreenTop = next.y;
      if (next.dock === 'float') {
        const centerOnScreenX = targetScreenLeft + d.radialDragMetrics.openCenterX;
        matepadArcSide = centerOnScreenX <= window.innerWidth / 2 ? 'right' : 'left';
        const closedCenterX = matepadArcSide === 'right'
          ? d.radialDragMetrics.closedCenterXIfArcOnRight
          : d.radialDragMetrics.closedCenterXIfArcOnLeft;
        next.x = targetScreenLeft - d.px + d.radialDragMetrics.openCenterX - closedCenterX;
        next.y = targetScreenTop - d.py + d.radialDragMetrics.openCenterY - d.radialDragMetrics.closedCenterY;
      } else {
        next.x = targetScreenLeft - d.px;
        next.y = targetScreenTop - d.py;
      }
    }
    p.onState({
      ...p.state,
      ...next,
      ...(p.state.style === 'matepad' ? { matepadArcSide: next.dock === 'float' ? matepadArcSide : undefined } : {}),
      ...(shouldExpandFloatingBarAfterDrop(p.state.style, next.dock) ? { collapsed: false } : {}),
    });
    setDrag(null);
  };
  useEffect(() => {
    if (!dragInfo.current) return;
    const move = (event: PointerEvent) => onGripMove(event as unknown as React.PointerEvent);
    const up = (event: PointerEvent) => onGripUp(event as unknown as React.PointerEvent);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
    };
  }, [drag]);
  useEffect(() => () => {
    if (dragFrameRef.current !== null) window.cancelAnimationFrame(dragFrameRef.current);
    if (toolbarMomentumFrameRef.current !== null) window.cancelAnimationFrame(toolbarMomentumFrameRef.current);
  }, []);
  const onGripKey = (e: React.KeyboardEvent) => {
    if (p.presentation.locked) return;
    const step = e.shiftKey ? 40 : 12;
    const m: Record<string, [number, number]> = { ArrowUp: [0, -step], ArrowDown: [0, step], ArrowLeft: [-step, 0], ArrowRight: [step, 0] };
    const v = m[e.key]; if (!v) return;
    e.preventDefault(); e.stopPropagation();
    const el = rootRef.current; const pb = parentBox();
    const r = el?.getBoundingClientRect();
    const bx = dock === 'float' ? p.state.x : (r ? r.left - pb.left : 0);
    const by = dock === 'float' ? p.state.y : (r ? r.top - pb.top : 0);
    const maxY = Math.max(0, pb.height - (r?.height ?? 0) - (horizontalScroll && !p.state.collapsed ? 30 : 0));
    p.onState({ ...p.state, dock: 'float', x: Math.max(0, Math.min(pb.width - 60, bx + v[0])), y: Math.max(0, Math.min(maxY, by + v[1])), positioned: true });
  };

  /* ---------- placement ---------- */
  const compactDockedHorizontal = compactScroll && (dock === 'top' || dock === 'bottom');
  const compactDockedExpanded = compactDockedHorizontal && !p.state.collapsed && !drag;
  const compactCollapsedEdge = compactDockedHorizontal && p.state.collapsed && !drag;
  const effectiveVerticalRailWidth = verticalSideDocked ? sideDockRailWidth : verticalRailWidth;
  const compactFlushStyle: CSSProperties = p.state.style !== 'compact' || drag ? {} : dock === 'top'
    ? { top: 0, bottom: 'auto' }
    : dock === 'bottom' ? { bottom: 0, top: 'auto' }
      : dock === 'left' ? { left: 0, right: 'auto' }
        : dock === 'right' ? { right: 0, left: 'auto' } : {};
  const compactVerticalSideStyle: CSSProperties = verticalSideDocked
    ? { top: 0, bottom: 0, transform: 'none' }
    : {};
  const pos = {
    ...toolbarPositionStyle(p.state, p.fullscreen, drag),
    ...compactFlushStyle,
    ...compactVerticalSideStyle,
    ...(compactDockedExpanded ? { left: 0, right: 0, transform: 'none' } : {}),
    ...(compactCollapsedEdge ? { left: '50%', right: 'auto', transform: 'translateX(-50%)' } : {}),
  } as CSSProperties;
  const below = dock !== 'bottom' && !(dock === 'float' && p.state.y > 320);
  const flyPos: CSSProperties = dock === 'left' ? { left: 'calc(100% + 10px)', top: '50%', transform: 'translateY(-50%)' }
    : dock === 'right' ? { right: 'calc(100% + 10px)', top: '50%', transform: 'translateY(-50%)' }
      : below ? { top: 'calc(100% + 10px)', left: '50%', transform: 'translateX(-50%)' }
        : { bottom: 'calc(100% + 10px)', left: '50%', transform: 'translateX(-50%)' };

  if (p.state.hidden && p.state.style !== 'smart-dock') {
    return (
      <div ref={rootRef}
        data-testid="floating-toolbar"
        data-toolbar-style={p.state.style}
        data-toolbar-hidden="true"
        data-toolbar-dragging="false"
        data-toolbar-dock={dock}
        className="pointer-events-auto absolute z-30"
        style={pos}>
        <TBtn side={tipSide} testId="button-show-toolbar" label={t('إظهار شريط الأدوات', 'Show toolbar')} shortcut={p.keys.toolbar} onClick={() => p.onState({ ...p.state, hidden: false })}
          className="size-10 rounded-full bg-[hsl(221_46%_9%/0.94)] border border-[hsl(var(--gold)/0.45)] text-[hsl(var(--gold))] shadow-[var(--shadow-lg)]">
          <Eye className="size-[18px]" />
        </TBtn>
      </div>
    );
  }

  if (p.state.style === 'smart-dock') {
    return <SmartDockToolbar p={p} fly={fly} setFly={setFly} />;
  }

  if (p.state.style !== 'compact') {
    return <RadialToolbar p={p} rootRef={rootRef} pos={pos} drag={drag} fly={fly} setFly={setFly}
      onGripDown={onGripDown} onGripMove={onGripMove} onGripUp={onGripUp} onGripKey={onGripKey} />;
  }

  const isShape = SHAPES.includes(p.tool as ShapeTool);
  const quickSizeIndexes = p.tool === 'pen' || p.tool === 'pencil' || p.tool === 'highlight' ? [0, 1, 2] : [0, 1, 3];
  const ShapeIcon = SHAPE_META[p.shape].icon;
  const BrushI = BRUSH_META[p.brush].icon;
  const MarkerIcon = BRUSH_META.marker.icon;
  const barPenIconId = drawingTipIconId(p.brush);
  const floatingBarIcon = (id: string, fallback: ReactNode) => {
    if (p.presentation.floatingBarIconStyle !== 'modern3d') return fallback;
    return <img src={floatingBar3DIconUrl(id)} alt="" aria-hidden="true" draggable={false} className="floating-bar-3d-icon" />;
  };
  const widthLabel = (width: number) => Number.isInteger(width) ? String(width) : String(Number(width.toFixed(1)));
  const gripControl = (positionClass: string) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" data-testid="button-toolbar-grip" aria-label={t('اسحب لتحريك الشريط، أو استخدم الأسهم', 'Drag to move, or use arrow keys')}
          onPointerDown={onGripDown} onPointerUp={onGripUp} onPointerCancel={onGripUp} onKeyDown={onGripKey}
          className={cn('toolbar-floating-grip grid place-items-center text-[hsl(216_16%_50%)] hover:text-[hsl(var(--gold))] cursor-grab active:cursor-grabbing touch-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))]', positionClass)}>
          <span aria-hidden="true" className={cn('toolbar-grip-line', vertical ? 'toolbar-grip-line-vertical' : 'toolbar-grip-line-horizontal')} />
        </button>
      </TooltipTrigger>
      <TooltipContent side={tipSide}>{t('اسحب للتحريك؛ أفلته قرب حافة للالتصاق', 'Drag; drop near an edge to dock')}</TooltipContent>
    </Tooltip>
  );
  const barToolVisible = (item: FloatingBarTool) => p.presentation.barTools.includes(item);
  const floatingBarToolVisible = (item: FloatingBarTool) => p.state.style !== 'compact' || barToolVisible(item);
  const barOrder = p.presentation.floatingBarOrder;
  const Sep = () => <div aria-hidden className={cn('toolbar-separator bg-[hsl(218_30%_24%)] shrink-0', vertical ? 'h-px w-6 my-1' : 'w-px h-6 mx-1')} />;
  const toggle = (f: Fly) => {
    if (f === 'pen') p.onTool('pen');
    else if (f === 'pencil') p.onTool('pencil');
    else if (f === 'highlight') p.onTool('highlight');
    else if (f === 'eraser') p.onTool('eraser');
    else if (f === 'shape') p.onTool(p.shape);
    setFly((cur) => (cur === f ? null : f));
  };
  const selectDrawingTool = (tool: 'pen' | 'pencil' | 'highlight' | 'eraser') => {
    if (p.tool === tool) {
      toggle(tool);
      return;
    }
    setFly(null);
    p.onTool(tool);
  };
  const onPresenterIconClick = () => {
    if (p.presenterOn) {
      setFly((current) => current === 'pointer' ? null : 'pointer');
      return;
    }
    setFly(null);
    p.onTogglePresenter();
  };
  const selectQuickWidth = (level: number) => {
    if (p.level === level) {
      toggle('width');
      return;
    }
    setFly(null);
    p.onLevel(level);
  };
  const openPaletteColorPicker = (color: string, index: number) => {
    lastPaletteTapRef.current = null;
    p.onColor(color);
    paletteColorInputRefs.current[index]?.click();
  };
  const selectPaletteColor = (color: string, index: number) => {
    const now = Date.now();
    const previousTap = lastPaletteTapRef.current;
    if (palettePointerTypeRef.current !== 'mouse'
      && previousTap?.index === index && now - previousTap.at <= 800) {
      openPaletteColorPicker(color, index);
      return;
    }
    lastPaletteTapRef.current = { index, at: now };
    setFly(null);
    p.onColor(color);
  };
  const updatePaletteColor = (index: number, color: string) => {
    const next = replacePaletteColorSlot(p.palette, index, color);
    if (!next) return;
    p.onPaletteChange(next);
    p.onColor(color);
    lastPaletteTapRef.current = null;
  };
  const reorderPaletteColors = (from: number, to: number) => {
    const next = movePaletteColorSlot(p.palette, from, to);
    if (next) p.onPaletteChange(next);
  };

  if (p.state.collapsed) {
    const selectedShape = Object.prototype.hasOwnProperty.call(SHAPE_META, p.tool)
      ? SHAPE_META[p.tool as ShapeTool].icon
      : null;
    const selectedToolId = p.teacherToolsActive ? 'teacher-tools'
      : p.tool === 'pen' ? barPenIconId
        : p.tool === 'pencil' ? 'pencil'
        : p.tool === 'highlight' || p.tool === 'eraser' || p.tool === 'select' || p.tool === 'text'
          ? p.tool
          : selectedShape && SHAPES.includes(p.tool as ShapeTool)
            ? p.tool
            : 'shapes';
    const SelectedShapeIcon = selectedShape ?? SHAPE_META.rect.icon;
    const selectedToolFallback = p.teacherToolsActive
      ? <ClipboardCheck className="floating-bar-collapsed-ink-icon" />
      : p.tool === 'pen' ? <BrushI className="floating-bar-collapsed-ink-icon" />
        : p.tool === 'pencil' ? <Pencil className="floating-bar-collapsed-ink-icon" />
        : p.tool === 'highlight' ? <Highlighter className="floating-bar-collapsed-ink-icon" />
          : p.tool === 'eraser' ? <AnnotationEraserIcon className="floating-bar-collapsed-ink-icon" />
            : p.tool === 'select' ? <MousePointer2 className="floating-bar-collapsed-ink-icon" />
              : p.tool === 'text' ? <Type className="floating-bar-collapsed-ink-icon" />
                : <SelectedShapeIcon className="floating-bar-collapsed-ink-icon" />;
    const selectedToolLabel = p.teacherToolsActive
      ? t('أدوات المعلم', 'Teacher tools')
      : p.tool === 'pen' || p.tool === 'pencil' ? t(BRUSH_META[p.brush].ar, BRUSH_META[p.brush].en)
        : p.tool === 'highlight' ? t('قلم تظليل', 'Highlighter')
          : p.tool === 'eraser' ? t('ممحاة', 'Eraser')
            : p.tool === 'select' ? t('تحديد', 'Select')
              : p.tool === 'text' ? t('نص', 'Text')
                : selectedShape ? t(SHAPE_META[p.tool as ShapeTool].ar, SHAPE_META[p.tool as ShapeTool].en)
                  : t('أداة الرسم', 'Drawing tool');
    const selectedToolSample = p.tool === 'pen' || p.tool === 'pencil'
      ? <span
        data-testid="floating-bar-current-tool-sample"
        aria-hidden="true"
        className="floating-bar-current-tool-sample"
        style={{
          backgroundColor: p.penColor,
          height: `${Number.isFinite(p.preciseWidth) ? Math.max(1.5, Math.min(5, p.preciseWidth)) : 2}px`,
        }}
      />
      : null;
    return (
        <div
        ref={rootRef}
        data-testid="floating-toolbar"
        data-toolbar-collapsed="true"
        data-toolbar-icon-priority="true"
        data-toolbar-style="compact"
        data-toolbar-dragging={drag ? 'true' : 'false'}
        data-toolbar-theme={toolbarTheme}
        data-toolbar-paper-dock={paperDocked ? 'true' : undefined}
        data-floating-bar-icon-style={p.presentation.floatingBarIconStyle}
        data-animation-speed={p.presentation.animationSpeed}
        data-toolbar-dock={dock}
        data-toolbar-selected-tool={selectedToolId}
        className={cn('aew-motion-toolbar-mode floating-toolbar-root floating-bar-collapsed-root pointer-events-auto absolute z-30 select-none', toolbarTheme === 'dark' && 'dark-fixed-surface', !drag && 'transition-[top,left,right,bottom] duration-200')}
        style={{ ...pos, '--toolbar-icon-size': `${p.presentation.iconSizes.dock}px`, '--toolbar-surface-opacity': toolbarOpacity / 100 } as CSSProperties}
      >
        <button
          type="button"
          data-testid="button-toolbar-expand"
          data-selected-tool={selectedToolId}
          data-selected-brush={p.tool === 'pen' || p.tool === 'pencil' ? p.brush : undefined}
          aria-label={t(`فتح الشريط، الأداة الحالية: ${selectedToolLabel}`, `Expand floating bar; current tool: ${selectedToolLabel}`)}
          title={t(`اسحب لتحريك الشريط · ${selectedToolLabel}`, `Drag to move · ${selectedToolLabel}`)}
          onPointerDown={onGripDown}
          onPointerUp={onGripUp}
          onPointerCancel={onGripUp}
          onKeyDown={onGripKey}
          onClick={(event) => {
            if (suppressToolbarClickRef.current) {
              suppressToolbarClickRef.current = false;
              event.preventDefault();
              return;
            }
            p.onState({ ...p.state, collapsed: false });
          }}
          className="floating-bar-collapsed-trigger touch-none cursor-grab active:cursor-grabbing"
        >
          {floatingBarIcon(selectedToolId, selectedToolFallback)}
          {selectedToolSample}
        </button>
        <span data-testid="floating-bar-current-tool" className="floating-bar-current-tool-label" aria-hidden="true">
          {selectedToolLabel}
        </span>
        <BrushStudioHost p={p} onCloseFlyout={() => setFly(null)} />
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      data-testid="floating-toolbar"
      data-toolbar-collapsed={p.state.collapsed}
      data-toolbar-style={p.state.style}
      data-toolbar-dragging={drag ? 'true' : 'false'}
      data-toolbar-theme={toolbarTheme}
      data-toolbar-paper-dock={paperDocked ? 'true' : undefined}
      data-top-docked-merged={topDockedMerged ? 'true' : undefined}
      data-side-docked-merged={verticalSideDocked ? dock : undefined}
      data-bottom-docked-merged={bottomDockedExpanded ? 'true' : undefined}
      data-floating-bar-icon-style={p.state.style === 'compact' ? p.presentation.floatingBarIconStyle : undefined}
      data-animation-speed={p.presentation.animationSpeed}
      data-toolbar-dock={dock}
      data-toolbar-scrollable={compactScroll}
      role="toolbar"
      aria-label={t('شريط أدوات التعليق', 'Annotation toolbar')}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      className={cn(toolbarTheme === 'dark' && 'dark-fixed-surface', 'aew-motion-toolbar-mode floating-toolbar-root pointer-events-auto absolute z-30 select-none', !drag && 'transition-[top,left,right,bottom] duration-200')}
      style={{ ...pos, '--toolbar-icon-size': `${p.presentation.iconSizes.dock}px`, '--toolbar-surface-opacity': toolbarOpacity / 100 } as CSSProperties}
    >
      <div
        ref={surfaceRef}
        data-testid="floating-bar-surface"
        className={cn(
        'toolbar-surface toolbar-surface-frame relative flex items-center gap-1 p-1 rounded-xl border border-[hsl(218_30%_22%/0.8)]',
        compactScroll && 'toolbar-pan-gesture-surface',
        'shadow-[0_8px_24px_-10px_hsl(222_60%_2%/0.72),inset_0_1px_0_hsl(40_30%_92%/0.05)]',
        verticalScroll ? 'toolbar-vertical-shell flex-col flex-nowrap justify-start'
          : 'toolbar-horizontal-shell flex-row flex-nowrap',
        'toolbar-compact floating-bar-capsule rounded-full',
        p.state.collapsed && 'hidden',
        drag && 'ring-1 ring-[hsl(var(--gold)/0.6)]',
      )}
        data-toolbar-style={p.state.style}
        data-toolbar-size={p.presentation.size}
        data-toolbar-theme={toolbarTheme}
        data-toolbar-paper-dock={paperDocked ? 'true' : undefined}
        data-toolbar-flow-mode={dock === 'float' || (drag && compactDockedHorizontal) ? 'floating' : 'docked'}
        data-toolbar-edge-fill={compactDockedExpanded ? dock : undefined}
        data-toolbar-dock={dock}
        data-toolbar-top-safe-insets={topDockedExpanded ? 'true' : undefined}
        data-toolbar-bottom-safe-insets={bottomDockedExpanded ? 'true' : undefined}
        data-top-docked-merged={topDockedMerged ? 'true' : undefined}
        data-toolbar-scroll-axis={verticalScroll ? 'y' : 'x'}
        data-fullscreen-top-merged={fullscreenTopDocked ? 'true' : undefined}
        data-shared-pane-top-merged={sharedPaneNormalTopDocked ? 'true' : undefined}
        data-floating-bar-icon-style={p.state.style === 'compact' ? p.presentation.floatingBarIconStyle : undefined}
        data-toolbar-scrollable={compactScroll}
        data-toolbar-panning={toolbarPanning}
        onPointerDown={onToolbarScrollPointerDown}
        onPointerMove={onToolbarScrollPointerMove}
        onPointerUp={stopToolbarScrollPointer}
        onPointerCancel={stopToolbarScrollPointer}
        onLostPointerCapture={stopToolbarScrollPointer}
        onClickCapture={suppressToolbarClick}
        data-toolbar-visible-count={compactScroll ? p.presentation.barVisibleCount : undefined}
        style={{
          '--toolbar-surface-opacity': toolbarOpacity / 100,
          minWidth: verticalScroll ? `min(${effectiveVerticalRailWidth}px, calc(100vw - 16px))` : undefined,
          maxWidth: compactDockedExpanded ? '100%' : horizontalScroll
            ? `min(calc(${p.presentation.barVisibleCount} * ${dock === 'float' || (drag && compactDockedHorizontal) ? 46 : 50}px + ${dock === 'float' || (drag && compactDockedHorizontal) ? 150 : 180}px), calc(100vw - 24px))`
            : verticalScroll ? `min(${effectiveVerticalRailWidth}px, calc(100vw - 16px))` : undefined,
          height: verticalSideDocked
            ? 'calc(100% - var(--toolbar-side-top-reserve, 72px) - var(--toolbar-side-bottom-reserve, 72px))'
            : undefined,
          marginTop: verticalSideDocked ? 'var(--toolbar-side-top-reserve, 72px)' : undefined,
          marginBottom: verticalSideDocked ? 'var(--toolbar-side-bottom-reserve, 72px)' : undefined,
          width: topDockedMerged
            ? 'calc(100% - var(--fullscreen-toolbar-left-reserve, 0px) - var(--fullscreen-toolbar-right-reserve, 0px))'
            : bottomDockedExpanded
              ? 'calc(100% - var(--fullscreen-toolbar-left-reserve, 72px) - var(--fullscreen-toolbar-right-reserve, 72px))'
            : compactDockedExpanded ? '100%' : verticalScroll
            ? `min(${effectiveVerticalRailWidth}px, calc(100vw - 16px))`
            : horizontalScroll ? 'max-content' : undefined,
          marginLeft: bottomDockedExpanded ? 'var(--fullscreen-toolbar-left-reserve, 72px)' : undefined,
          marginRight: bottomDockedExpanded ? 'var(--fullscreen-toolbar-right-reserve, 72px)' : undefined,
          paddingInline: verticalSideDocked ? 6 : undefined,
          minHeight: verticalSideDocked ? 0 : undefined,
          maxHeight: verticalScroll
            ? verticalSideDocked ? '100%' : `min(calc(${p.presentation.barVisibleCount} * 42px + 180px), calc(100dvh - 24px))`
            : undefined,
        } as CSSProperties}
      >
        <div className={cn('toolbar-fixed-controls flex shrink-0 items-center gap-0.5', verticalScroll && 'flex-col')} data-testid="toolbar-fixed-controls">
        <TBtn
          side={tipSide}
          testId={p.state.collapsed ? 'input-mode-toggle-full' : 'input-mode-toggle'}
          label={`${p.inputMode === 'write'
            ? t('وضع الكتابة نشط — اضغط للتحويل إلى السحب', 'Write mode — click for scroll')
            : t('وضع السحب نشط — اسحب في الاتجاهين لتحريك الصفحة', 'Scroll mode — drag in either direction to move the page')}${p.inputMode === 'write' ? ` · ${t('عجلة الماوس تمرر الصفحة', 'mouse wheel scrolls')}` : ` · ${t('لا يُرسم أثناء السحب', 'no ink while dragging')}`}${p.presenterOn ? ` · ${t('معلّق أثناء مؤشر العرض', 'paused while pointer is on')}` : ''}`}
          shortcut={p.keys.toggleMode}
          active={p.inputMode === 'write'}
          onClick={() => p.onInputMode(p.inputMode === 'write' ? 'scroll' : 'write')}
            className={cn(p.inputMode === 'scroll' && 'bg-[hsl(184_50%_15%)] text-[hsl(184_55%_75%)] shadow-[inset_0_-2px_0_hsl(var(--petrol))]', horizontalScroll && 'toolbar-horizontal-fixed-mode', verticalScroll && 'toolbar-vertical-fixed-mode', p.presenterOn && p.presentation.floatingBarIconStyle !== 'modern3d' && 'opacity-60')}
        >
          {p.inputMode === 'write'
            ? floatingBarIcon('input-mode-write', <AnnotationPenIcon className="size-[18px] toolbar-scalable-icon" />)
            : floatingBarIcon('input-mode-scroll', <Hand className="size-[18px] toolbar-scalable-icon" />)}
        </TBtn>

        <div className="relative flex items-center">
          <TBtn side={tipSide} testId="button-presenter-pointer"
            label={p.presenterOn
              ? t('مؤشر العرض نشط — اضغط مرة أخرى للإعدادات', 'Pointer active — tap again for settings')
              : t('مؤشر العرض — اضغط للتشغيل، واختر القلم للعودة للحبر', 'Presenter pointer — tap to activate; choose a pen to return to ink')}
            shortcut={p.keys.toggleLaser}
            active={p.presenterOn} onClick={onPresenterIconClick} className={cn(p.presenterOn && 'bg-[hsl(5_70%_45%)] text-[hsl(40_40%_97%)] shadow-[inset_0_-2px_0_hsl(var(--gold))] hover:bg-[hsl(5_70%_50%)]')}>
            {floatingBarIcon('pointer', <Crosshair className="size-[18px] toolbar-scalable-icon" />)}
          </TBtn>
          {fly === 'pointer' && (
            <Flyout theme={toolbarTheme} style={flyPos} label={t('خيارات مؤشر العرض', 'Pointer options')} anchorToTrigger={compactScroll}>
              <PresenterPointerOptionsPanel p={p} testPrefix="toolbar"
                onOpenSettings={() => { setFly(null); p.onOpenSettings(); }} />
            </Flyout>
          )}
        </div>
        {p.presenterOn && (
          <TBtn side={tipSide} testId="button-pointer-dot" label={p.dotVisible ? t('إخفاء النقطة', 'Dismiss dot') : t('إظهار النقطة', 'Show dot')} shortcut={p.dotVisible ? p.keys.clearLaser : p.keys.toggleLaser} active={p.dotVisible} onClick={p.onToggleDot} className="toolbar-classic-only">
            {p.dotVisible ? <CircleDot className="size-[18px] toolbar-scalable-icon" /> : <CircleOff className="size-[18px] toolbar-scalable-icon" />}
          </TBtn>
        )}
        <Sep />
        </div>
        <div
          ref={scrollViewportRef}
          data-testid="toolbar-scroll-viewport"
          data-toolbar-scrollable={compactScroll}
          data-toolbar-panning={toolbarPanning}
          data-toolbar-visible-count={p.presentation.barVisibleCount}
          data-toolbar-scroll-start="ordered-first-tool"
          tabIndex={0}
          aria-label={verticalScroll
            ? t('أدوات التعليق القابلة للتمرير رأسيًا', 'Vertically scrollable annotation tools')
            : t('أدوات التعليق القابلة للتمرير أفقيًا', 'Horizontally scrollable annotation tools')}
          onKeyDown={onToolbarScrollKeyDown}
          className={cn(
            'toolbar-tools-viewport toolbar-compact flex min-w-0 min-h-0',
            verticalScroll
              ? 'toolbar-vertical-scroll flex-col flex-nowrap justify-start'
              : 'toolbar-horizontal-scroll flex-row flex-nowrap justify-start',
            toolbarPanning && 'toolbar-horizontal-scroll--dragging',
          )}
        >
        <div className="toolbar-tools-content flex items-center gap-0.5">

        <div className={cn('relative', !barToolVisible('select') && 'hidden')} style={{ order: barOrder.indexOf('select') + 1 }}>
          <TBtn side={tipSide} testId="tool-select" label={t('تحديد (لاسو)', 'Select / lasso')} shortcut={p.keys.toolSelect} active={p.tool === 'select'} onClick={() => { setFly(null); p.onTool('select'); }}>
            {floatingBarIcon('select', <MousePointer2 className="size-[18px] toolbar-scalable-icon" />)}
          </TBtn>
        </div>

        <div className={cn('relative flex items-center gap-0.5', !barToolVisible('pen') && 'hidden')} style={{ order: barOrder.indexOf('pen') + 1 }}>
          <TBtn side={tipSide} testId="tool-pen" label={p.tool === 'pen'
            ? t(`${BRUSH_META[p.brush].ar} · المس مرة أخرى للإعدادات`, `${BRUSH_META[p.brush].en} · tap again for settings`)
            : t(BRUSH_META[p.brush].ar, BRUSH_META[p.brush].en)}
            shortcut={p.keys.toolPen} active={p.tool === 'pen'}
            onClick={() => selectDrawingTool('pen')}>
            {floatingBarIcon(barPenIconId, <BrushI className="size-[18px] toolbar-scalable-icon" />)}
          </TBtn>
          {p.presentation.floatingBarIconStyle !== 'modern3d' && <button type="button" data-testid="options-pen" aria-label={t('خيارات قلم الحبر', 'Ink pen options')} aria-expanded={fly === 'pen'} onClick={() => toggle('pen')} className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronDown className="size-3" /></button>}
          {fly === 'pen' && (
            <Flyout theme={toolbarTheme} style={flyPos} label={t('إعدادات قلم الحبر', 'Ink pen settings')} anchorToTrigger={compactScroll} toolSettings onClose={() => setFly(null)}><DrawingToolOptionsPanel p={p} profileKind="pen" onClose={() => setFly(null)} /></Flyout>
          )}
        </div>

        <div className={cn('relative flex items-center gap-0.5', !barToolVisible('pencil') && 'hidden')} style={{ order: barOrder.indexOf('pencil') + 1 }}>
          <TBtn side={tipSide} testId="tool-pencil" label={p.tool === 'pencil'
            ? t(`${BRUSH_META[p.brush].ar} · المس مرة أخرى للإعدادات`, `${BRUSH_META[p.brush].en} · tap again for settings`)
            : t(BRUSH_META[p.brush].ar, BRUSH_META[p.brush].en)}
            active={p.tool === 'pencil'}
            onClick={() => selectDrawingTool('pencil')}>
            {floatingBarIcon('pencil', <Pencil className="size-[18px] toolbar-scalable-icon" />)}
          </TBtn>
          {p.presentation.floatingBarIconStyle !== 'modern3d' && <button type="button" data-testid="options-pencil" aria-label={t('خيارات قلم الرصاص', 'Pencil options')} aria-expanded={fly === 'pencil'} onClick={() => toggle('pencil')} className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronDown className="size-3" /></button>}
          {fly === 'pencil' && (
            <Flyout theme={toolbarTheme} style={flyPos} label={t('إعدادات قلم الرصاص', 'Pencil settings')} anchorToTrigger={compactScroll} toolSettings onClose={() => setFly(null)}><DrawingToolOptionsPanel p={p} profileKind="pencil" onClose={() => setFly(null)} /></Flyout>
          )}
        </div>

        <div className={cn('relative flex items-center', !barToolVisible('highlight') && 'hidden')} style={{ order: barOrder.indexOf('highlight') + 1 }}>
          <TBtn side={tipSide} testId="tool-highlight" label={p.tool === 'highlight'
            ? t('قلم تظليل · المس مرة أخرى للإعدادات', 'Highlighter · tap again for settings')
            : t('قلم تظليل', 'Highlighter')} shortcut={p.keys.toolHighlight} active={p.tool === 'highlight'}
            onClick={() => selectDrawingTool('highlight')}>
            {floatingBarIcon('highlight', <Highlighter className="size-[18px] toolbar-scalable-icon" />)}
          </TBtn>
          {p.presentation.floatingBarIconStyle !== 'modern3d' && <button type="button" data-testid="options-highlight" aria-label={t('خيارات التظليل', 'Highlighter options')} aria-expanded={fly === 'highlight'} onClick={() => toggle('highlight')} className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronDown className="size-3" /></button>}
          {fly === 'highlight' && <Flyout theme={toolbarTheme} style={flyPos} label={t('إعدادات التظليل', 'Highlighter settings')} anchorToTrigger={compactScroll} toolSettings onClose={() => setFly(null)}><DrawingToolOptionsPanel p={p} profileKind="highlight" onClose={() => setFly(null)} /></Flyout>}
        </div>
        <div className={cn('relative shrink-0', !floatingBarToolVisible('my-brushes') && 'hidden')}
          style={p.state.style === 'compact' ? { order: barOrder.indexOf('my-brushes') + 1 } : undefined}>
          <TBtn side={tipSide} testId="tool-my-brushes" label={t('أقلامي وخطوطي', 'My pens and strokes')}
            active={!!p.activeBrushPresetId} expanded={fly === 'brushes'} onClick={() => toggle('brushes')}>
            <BrushIcon className="size-[18px] toolbar-scalable-icon" />
          </TBtn>
          {fly === 'brushes' && (
            <Flyout theme={toolbarTheme} style={flyPos} label={t('أقلامي وخطوطي', 'My pens and strokes')}
              anchorToTrigger={compactScroll} toolSettings onClose={() => setFly(null)}>
              <section data-testid="toolbar-core-drawing-tools" className="mb-2 space-y-1.5">
                <h4 className="text-[11px] font-semibold text-muted-foreground">{t('الأدوات الأساسية', 'Core tools')}</h4>
                <div className="grid grid-cols-2 gap-1">
                  <button type="button" data-testid="brush-quick-tool-pen" aria-pressed={p.tool === 'pen'}
                    onClick={() => { p.onTool('pen'); setFly(null); }}
                    className={cn('flex min-h-10 items-center gap-2 rounded-md border px-2 text-start text-[11px]',
                      p.tool === 'pen' ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.1)] text-foreground' : 'border-border text-muted-foreground hover:bg-secondary')}>
                    <BrushIcon className="size-4 shrink-0" />{t('قلم حبر', 'Ink pen')}
                  </button>
                  <button type="button" data-testid="brush-quick-tool-pencil" aria-pressed={p.tool === 'pencil'}
                    onClick={() => { p.onTool('pencil'); setFly(null); }}
                    className={cn('flex min-h-10 items-center gap-2 rounded-md border px-2 text-start text-[11px]',
                      p.tool === 'pencil' ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.1)] text-foreground' : 'border-border text-muted-foreground hover:bg-secondary')}>
                    <Pencil className="size-4 shrink-0" />{t('قلم رصاص', 'Pencil')}
                  </button>
                  <button type="button" data-testid="brush-quick-tool-marker"
                    aria-pressed={p.tool === 'highlight' && p.drawingProfiles.highlight.highlightVariant === 'marker'}
                    onClick={() => { p.onDrawingProfileChange('highlight', { highlightVariant: 'marker' }); p.onTool('highlight'); setFly(null); }}
                    className={cn('flex min-h-10 items-center gap-2 rounded-md border px-2 text-start text-[11px]',
                      p.tool === 'highlight' && p.drawingProfiles.highlight.highlightVariant === 'marker'
                        ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.1)] text-foreground' : 'border-border text-muted-foreground hover:bg-secondary')}>
                    <MarkerIcon className="size-4 shrink-0" />{t('ماركر', 'Marker')}
                  </button>
                  <button type="button" data-testid="brush-quick-tool-highlighter"
                    aria-pressed={p.tool === 'highlight' && p.drawingProfiles.highlight.highlightVariant !== 'marker'}
                    onClick={() => { p.onDrawingProfileChange('highlight', { highlightVariant: 'highlighter' }); p.onTool('highlight'); setFly(null); }}
                    className={cn('flex min-h-10 items-center gap-2 rounded-md border px-2 text-start text-[11px]',
                      p.tool === 'highlight' && p.drawingProfiles.highlight.highlightVariant !== 'marker'
                        ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.1)] text-foreground' : 'border-border text-muted-foreground hover:bg-secondary')}>
                    <Highlighter className="size-4 shrink-0" />{t('هايلايتر', 'Highlighter')}
                  </button>
                </div>
              </section>
              {installedStudioPresets.length > 0 ? (
                <section data-testid="toolbar-installed-brushes" role="group" aria-label={t('أقلامي وخطوطي المحفوظة', 'Saved pens and strokes')}
                  className="space-y-1.5 border-t border-border/70 pt-2">
                  <h4 className="text-[11px] font-semibold text-muted-foreground">{t('الخطوط المحفوظة وأسماؤها', 'Saved strokes and names')}</h4>
                  <div className="grid max-h-[min(48dvh,380px)] grid-cols-2 gap-1.5 overflow-y-auto p-1">
                  {installedStudioPresets.map((preset) => {
                    const profileId: DrawingProfileId = preset.family === 'pencil' ? 'pencil'
                      : preset.family === 'marker' ? 'marker'
                        : preset.family === 'brush' ? 'brush' : 'pen';
                    const profile = p.drawingProfiles[profileId];
                    return (
                      <button key={preset.id} type="button" data-testid={`tool-brush-studio-${preset.id}`}
                        aria-pressed={p.activeBrushPresetId === preset.id}
                        title={t(preset.nameAr, preset.nameEn)}
                        onClick={() => { p.onUseBrushStudioPreset(preset); setFly(null); }}
                        className={cn('flex min-h-12 min-w-0 flex-col items-stretch justify-center gap-0.5 rounded-md border px-2 py-1 text-start transition-colors',
                          p.activeBrushPresetId === preset.id
                            ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.1)] text-foreground'
                            : 'border-border text-muted-foreground hover:bg-secondary hover:text-foreground')}>
                        <svg viewBox="0 0 80 30" className="h-5 w-full overflow-visible" aria-hidden="true">
                          <AnnShape o={{ id: `toolbar-brush-${preset.id}`, type: 'pen', brush: preset.baseBrush,
                            brushPresetId: preset.id, color: profile.color, width: Math.max(1.2, profile.width * 0.82),
                            opacity: profile.opacity / 100, roundness: 100, points: SAMPLE }} />
                        </svg>
                        <span className="w-full break-words whitespace-normal text-[10px] leading-tight">{t(preset.nameAr, preset.nameEn)}</span>
                      </button>
                    );
                  })}
                  </div>
                </section>
              ) : (
                <div className="space-y-2 p-1">
                  <p className="text-xs text-muted-foreground">{t('لا توجد أقلام مضافة بعد.', 'No brushes have been added yet.')}</p>
                  <button type="button" data-testid="button-open-brush-studio-empty-toolbar"
                    onClick={() => { setFly(null); p.onOpenBrushStudio('all'); }}
                    className="min-h-9 w-full rounded-md border border-[hsl(var(--gold)/.55)] bg-[hsl(var(--gold)/.12)] px-2 text-xs font-semibold text-foreground hover:bg-[hsl(var(--gold)/.2)]">
                    {t('إضافة أقلام وخطوط', 'Add pens and strokes')}
                  </button>
                </div>
              )}
            </Flyout>
          )}
        </div>
        <div className={cn('relative flex items-center', !barToolVisible('eraser') && 'hidden')} style={{ order: barOrder.indexOf('eraser') + 1 }}>
          <TBtn side={tipSide} testId="tool-eraser" label={p.tool === 'eraser'
            ? t('ممحاة · المس مرة أخرى للإعدادات', 'Eraser · tap again for settings')
            : t('ممحاة', 'Eraser')} shortcut={p.keys.toolEraser} active={p.tool === 'eraser'}
            onClick={() => selectDrawingTool('eraser')}>
            {floatingBarIcon('eraser', <AnnotationEraserIcon className="size-[18px] toolbar-scalable-icon" />)}
          </TBtn>
          {p.presentation.floatingBarIconStyle !== 'modern3d' && <button type="button" data-testid="options-eraser" aria-label={t('خيارات الممحاة', 'Eraser options')} aria-expanded={fly === 'eraser'} onClick={() => toggle('eraser')} className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronDown className="size-3" /></button>}
          {fly === 'eraser' && <Flyout theme={toolbarTheme} style={flyPos} label={t('خيارات الممحاة', 'Eraser options')} anchorToTrigger={compactScroll} toolSettings onClose={() => setFly(null)}><EraserOptionsPanel p={p} onClose={() => setFly(null)} /></Flyout>}
        </div>

        <div className={cn('relative flex items-center', !barToolVisible('shapes') && 'hidden')} style={{ order: barOrder.indexOf('shapes') + 1 }}>
          <TBtn side={tipSide} testId="tool-shape" label={`${t('مكتبة الأشكال', 'Shape library')}: ${t(SHAPE_META[p.shape].ar, SHAPE_META[p.shape].en)}`} shortcut={SHAPE_META[p.shape].key}
            active={isShape} onClick={() => {
              if (p.presenterOn) { setFly(null); p.onTool(p.shape); return; }
              if (p.presentation.floatingBarIconStyle === 'modern3d' && isShape) toggle('shape');
              else { setFly(null); p.onTool(p.shape); }
            }}>
            {floatingBarIcon('shapes', <ShapeIcon className="size-[18px] toolbar-scalable-icon" />)}
          </TBtn>
          {p.presentation.floatingBarIconStyle !== 'modern3d' && <button type="button" data-testid="options-shape" aria-label={t('خيارات الأشكال', 'Shape options')} aria-expanded={fly === 'shape'} onClick={() => toggle('shape')} className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronDown className="size-3" /></button>}
          {fly === 'shape' && (
            <Flyout theme={toolbarTheme} style={flyPos} label={t('مكتبة الأشكال', 'Shape library')} anchorToTrigger={compactScroll} toolSettings onClose={() => setFly(null)}>
              <ShapeToolPicker selected={p.shape} testPrefix="tool" t={t}
                settings={p.shapeToolSettings} onStyleChange={p.onShapeToolStyleChange}
                onSetAsDefault={p.onSetShapeDefault} onApplyToAll={p.onApplyShapeStyleToAll}
                onSelect={(shape) => { p.onShape(shape); setFly(null); }} />
              <p className="text-[10.5px] text-muted-foreground mt-1.5 text-center">{t('Shift لتقييد الزاوية والنسبة', 'Shift constrains angle / ratio')}</p>
            </Flyout>
          )}
        </div>

        <div className={cn('relative', !barToolVisible('text') && 'hidden')} style={{ order: barOrder.indexOf('text') + 1 }}>
          <TBtn side={tipSide} testId="tool-text" label={t('نص', 'Text')} shortcut="T" active={p.tool === 'text'} onClick={() => { setFly(null); p.onTool('text'); }}>
            {floatingBarIcon('text', <Type className="size-[18px] toolbar-scalable-icon" />)}
          </TBtn>
        </div>
        {p.canUseTeacherTools && <div className={cn('relative', !barToolVisible('teacherTools') && 'hidden')} style={{ order: barOrder.indexOf('teacherTools') + 1 }}>
          <TBtn side={tipSide} testId="tool-teacher-tools" label={t('أدوات المعلم', 'Teacher tools')} active={p.teacherToolsActive}
            className={p.teacherToolsActive ? undefined : 'text-foreground'} onClick={() => { setFly(null); p.onTeacherTools(); }}>
            {floatingBarIcon('teacher-tools', <ClipboardCheck className="size-[18px] toolbar-scalable-icon" />)}
          </TBtn>
        </div>}
        <div className={cn('relative', !barToolVisible('undo') && 'hidden')} style={{ order: barOrder.indexOf('undo') + 1 }}>
          <TBtn side={tipSide} testId="tool-undo" label={t('تراجع', 'Undo')} shortcut={p.keys.undo} onClick={p.onUndo} disabled={!p.canUndo}>
            <Undo2 className="size-[18px] toolbar-scalable-icon" />
          </TBtn>
        </div>
        <div className={cn('relative', !barToolVisible('redo') && 'hidden')} style={{ order: barOrder.indexOf('redo') + 1 }}>
          <TBtn side={tipSide} testId="tool-redo" label={t('إعادة', 'Redo')} shortcut={p.keys.redo} onClick={p.onRedo} disabled={!p.canRedo}>
            <Redo2 className="size-[18px] toolbar-scalable-icon" />
          </TBtn>
        </div>
        <div className={cn('relative', !barToolVisible('ruler') && 'hidden')} style={{ order: barOrder.indexOf('ruler') + 1 }}>
          <TBtn side={tipSide} testId="tool-ruler" label={t('المسطرة والمنقلة والفرجار', 'Ruler, protractor and compass')}
            active={p.geometryToolsActive} onClick={p.onToggleGeometryTools} disabled={!p.canUseGeometryTools}>
            <Ruler className="size-[18px] toolbar-scalable-icon" />
          </TBtn>
        </div>
        <div className={cn('relative', !barToolVisible('delete') && 'hidden')} style={{ order: barOrder.indexOf('delete') + 1 }}>
          <TBtn side={tipSide} testId="tool-delete-selection" label={t('حذف المحدد', 'Delete selection')} shortcut="Delete"
            onClick={p.onDelete} disabled={p.selCount === 0}>
            <Trash2 className="size-[18px] toolbar-scalable-icon text-[hsl(5_70%_68%)]" />
          </TBtn>
        </div>
        {MAIN_TOOLBAR_CATALOG.map((action) => {
          if (!barToolVisible(action.id)) return null;
          const Icon = action.icon;
          const order = { order: barOrder.indexOf(action.id) + 1 };
          const label = action.id === 'whiteboard'
            ? p.whiteboardOpen ? t('العودة إلى المستند', 'Back to document') : t(action.labelAr, action.labelEn)
            : action.id === 'fullscreen' && p.fullscreen
              ? t('الخروج من ملء الشاشة', 'Exit fullscreen')
              : t(action.labelAr, action.labelEn);
          if (action.id === 'page-nav') return (
            <div key={action.id} data-testid="floating-bar-app-page-nav" role="group" aria-label={label}
              className="flex shrink-0 items-center gap-0.5" style={order}>
              <TBtn side={tipSide} testId="floating-app-page-prev" label={t('الصفحة السابقة', 'Previous page')}
                shortcut={p.keys.prevPage} onClick={p.onPrevPage} disabled={p.currentPage <= 1}>
                <ChevronRight className="size-[18px] toolbar-scalable-icon" />
              </TBtn>
              <AnimatedPageCount testId="floating-app-page-count" currentPage={p.currentPage} totalPages={p.totalPages} />
              <TBtn side={tipSide} testId="floating-app-page-next" label={t('الصفحة التالية', 'Next page')}
                shortcut={p.keys.nextPage} onClick={p.onNextPage} disabled={p.currentPage >= p.totalPages}>
                <ChevronLeft className="size-[18px] toolbar-scalable-icon" />
              </TBtn>
            </div>
          );
          if (action.id === 'zoom-controls') return (
            <div key={action.id} data-testid="floating-bar-app-zoom-controls" role="group" aria-label={label}
              className="flex shrink-0 items-center gap-0.5" style={order}>
              <TBtn side={tipSide} testId="floating-app-zoom-out" label={t('تصغير', 'Zoom out')} onClick={p.onZoomOut} disabled={p.zoomLocked}>
                <ZoomOut className="size-[18px] toolbar-scalable-icon" />
              </TBtn>
              <span data-testid="floating-app-zoom-level" className="shrink-0 px-0.5 text-[10px] font-mono-num text-muted-foreground">{p.zoomLabel}</span>
              <TBtn side={tipSide} testId="floating-app-zoom-in" label={t('تكبير', 'Zoom in')} onClick={p.onZoomIn} disabled={p.zoomLocked}>
                <ZoomIn className="size-[18px] toolbar-scalable-icon" />
              </TBtn>
              {!barToolVisible('viewControls') && <TBtn side={tipSide} testId="floating-app-zoom-lock"
                label={p.zoomLocked ? t('فتح قفل التكبير', 'Unlock zoom') : t('تثبيت التكبير الحالي', 'Lock current zoom')}
                active={p.zoomLocked} onClick={p.onToggleZoomLock}>
                {p.zoomLocked ? <Lock className="size-[18px] toolbar-scalable-icon" /> : <Unlock className="size-[18px] toolbar-scalable-icon" />}
              </TBtn>}
              <Sep />
              <TBtn side={tipSide} testId="floating-app-fit-width" label={t('ملاءمة العرض', 'Fit width')}
                active={p.fitMode === 'width'} onClick={p.onFitWidth} disabled={p.zoomLocked}>
                <StretchHorizontal className="size-[18px] toolbar-scalable-icon" />
              </TBtn>
              <TBtn side={tipSide} testId="floating-app-fit-page" label={t('ملاءمة الصفحة', 'Fit page')}
                active={p.fitMode === 'page'} onClick={p.onFitPage} disabled={p.zoomLocked}>
                <Maximize className="size-[18px] toolbar-scalable-icon" />
              </TBtn>
            </div>
          );
          if (action.id === 'quick-controls') return p.quickControlCenterProps ? (
            <div key={action.id} data-testid="floating-bar-app-quick-controls" className="relative shrink-0" style={order}>
              <QuickControlCenter {...p.quickControlCenterProps} triggerTestId="floating-bar-quick-control-center" />
            </div>
          ) : null;
          const active = action.id === 'whiteboard' ? p.whiteboardOpen
            : action.id === 'calculator' ? p.calculatorOpen
              : action.id === 'presenter' ? p.presenterOn
                : action.id === 'files' ? p.filesOpen
                  : action.id === 'fullscreen' ? p.fullscreen : false;
          return (
            <div key={action.id} className="relative shrink-0" style={order}>
              <TBtn side={tipSide} testId={`floating-bar-app-${action.id}`} label={label} active={active}
                onClick={() => { setFly(null); p.onMainToolbarAction(action.id); }}
                disabled={action.id === 'insert-image' && p.imageInsertBusy}>
                {action.id === 'whiteboard'
                  ? floatingBarIcon('whiteboard', <Icon className="size-[18px] toolbar-scalable-icon" />)
                  : <Icon className="size-[18px] toolbar-scalable-icon" />}
              </TBtn>
            </div>
          );
        })}
        <div className={cn('relative shrink-0', !barToolVisible('sticker-library') && 'hidden')} style={{ order: barOrder.indexOf('sticker-library') + 1 }}>
          <TBtn side={tipSide} testId="floating-bar-open-sticker-library" label={t('مكتبة الملصقات', 'Sticker library')}
            onClick={() => { setFly(null); p.onOpenStickerLibrary(); }}>
            <Sticker className="size-[18px] toolbar-scalable-icon" />
          </TBtn>
        </div>
        {FLOATING_BAR_SEPARATORS.map((separator) => barOrder.includes(separator) && (
          <div key={separator} data-testid={`floating-bar-${separator}`} className="flex shrink-0 items-center justify-center"
            style={{ order: barOrder.indexOf(separator) + 1 }}>
            <Sep />
          </div>
        ))}

        <div data-testid="floating-bar-view-controls" role="group" aria-label={t('أدوات العرض والتنقل', 'View and navigation controls')}
          className={cn('flex shrink-0 items-center gap-0.5', !barToolVisible('viewControls') && 'hidden')}
          style={{ order: barOrder.indexOf('viewControls') + 1 }}>
          <TBtn side={tipSide} testId="floating-view-prev-page" label={t('الصفحة السابقة', 'Previous page')}
            shortcut={p.keys.prevPage} onClick={p.onPrevPage} disabled={p.currentPage <= 1}>
            <ChevronRight className="size-[18px] toolbar-scalable-icon" />
          </TBtn>
          <AnimatedPageCount testId="floating-view-page-count" currentPage={p.currentPage} totalPages={p.totalPages} />
          <TBtn side={tipSide} testId="floating-view-next-page" label={t('الصفحة التالية', 'Next page')}
            shortcut={p.keys.nextPage} onClick={p.onNextPage} disabled={p.currentPage >= p.totalPages}>
            <ChevronLeft className="size-[18px] toolbar-scalable-icon" />
          </TBtn>
          <Sep />
          <TBtn side={tipSide} testId="floating-view-zoom-out" label={t('تصغير', 'Zoom out')} onClick={p.onZoomOut} disabled={p.zoomLocked}>
            <ZoomOut className="size-[18px] toolbar-scalable-icon" />
          </TBtn>
          <span data-testid="floating-view-zoom-level" className="shrink-0 px-0.5 text-[10px] font-mono-num text-muted-foreground">
            {p.zoomLabel}
          </span>
          <TBtn side={tipSide} testId="floating-view-zoom-in" label={t('تكبير', 'Zoom in')} onClick={p.onZoomIn} disabled={p.zoomLocked}>
            <ZoomIn className="size-[18px] toolbar-scalable-icon" />
          </TBtn>
          <TBtn side={tipSide} testId="floating-view-zoom-lock"
            label={p.zoomLocked ? t('فتح قفل التكبير', 'Unlock zoom') : t('تثبيت التكبير الحالي', 'Lock current zoom')}
            active={p.zoomLocked} onClick={p.onToggleZoomLock}>
            {p.zoomLocked ? <Lock className="size-[18px] toolbar-scalable-icon" /> : <Unlock className="size-[18px] toolbar-scalable-icon" />}
          </TBtn>
          <Sep />
          <TBtn side={tipSide} testId="floating-view-fit-width" label={t('ملاءمة العرض', 'Fit width')}
            active={p.fitMode === 'width'} onClick={p.onFitWidth} disabled={p.zoomLocked}>
            <StretchHorizontal className="size-[18px] toolbar-scalable-icon" />
          </TBtn>
          <TBtn side={tipSide} testId="floating-view-fit-page" label={t('ملاءمة الصفحة', 'Fit page')}
            active={p.fitMode === 'page'} onClick={p.onFitPage} disabled={p.zoomLocked}>
            <Maximize className="size-[18px] toolbar-scalable-icon" />
          </TBtn>
          <Sep />
          <span data-testid="floating-view-fullscreen-slot" aria-hidden="true" className="size-8 shrink-0" />
        </div>
        {!compactScroll && <Sep />}

        <div className="floating-bar-palette" role="group" aria-label={t('لوحة الألوان', 'Color palette')}
          style={compactScroll ? { order: barOrder.indexOf('palette') + 1 } : undefined}>
          {p.palette.map((color, index) => (
            <span key={`floating-bar-color-slot-${index}`} className="floating-bar-color-slot">
              <button type="button" draggable data-floating-bar-color-index={index} data-testid={`floating-bar-color-${index}`}
                aria-label={t(`لون ${index + 1}`, `Color ${index + 1}`)}
                aria-description={t('انقر لاختيار اللون، وانقر عليه ثانية لفتحه مباشرة في منتقي الألوان، أو اسحبه لتغيير ترتيبه', 'Tap to apply; tap again to open the color picker, or drag to reorder')}
                aria-pressed={p.color.toLowerCase() === color.toLowerCase()}
                title={t(`${color} — انقر مرتين لتغيير الدرجة، واسحب لإعادة الترتيب`, `${color} — double-click to edit; drag to reorder`)}
                onPointerDown={(event) => { palettePointerTypeRef.current = event.pointerType; }}
                onClick={() => {
                  if (suppressPaletteClickRef.current) {
                    suppressPaletteClickRef.current = false;
                    return;
                  }
                  selectPaletteColor(color, index);
                }}
                onDoubleClick={(event) => {
                  if (palettePointerTypeRef.current === 'mouse') {
                    event.preventDefault();
                    openPaletteColorPicker(color, index);
                  }
                }}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', String(index));
                  suppressPaletteClickRef.current = true;
                  setDraggedPaletteIndex(index);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = 'move';
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const from = Number(event.dataTransfer.getData('text/plain'));
                  if (Number.isInteger(from)) reorderPaletteColors(from, index);
                  setDraggedPaletteIndex(null);
                  window.setTimeout(() => { suppressPaletteClickRef.current = false; }, 0);
                }}
                onDragEnd={() => {
                  setDraggedPaletteIndex(null);
                  window.setTimeout(() => { suppressPaletteClickRef.current = false; }, 0);
                }}
                className={cn('floating-bar-color-swatch', draggedPaletteIndex === index && 'is-dragging')}
                style={{ backgroundColor: color }} />
              <input ref={(node) => { paletteColorInputRefs.current[index] = node; }} type="color" value={color}
                aria-label={t(`تغيير لون الخانة ${index + 1}`, `Change color in slot ${index + 1}`)}
                data-testid={`custom-floating-bar-color-${index}`}
                onChange={(event) => updatePaletteColor(index, event.currentTarget.value)}
                className="floating-bar-color-picker-input" tabIndex={-1} />
            </span>
          ))}
        </div>
        <div className="toolbar-compact-width hidden items-center gap-0.5 px-1" role="group" aria-label={t('سماكة سريعة', 'Quick stroke widths')}
          style={compactScroll ? { order: barOrder.indexOf('strokeWidth') + 1 } : undefined}>
          {quickSizeIndexes.map((lv) => (
            <button key={lv} type="button" data-testid={`quick-width-${lv}`} aria-label={`${t('السماكة', 'Width')} ${p.widths[lv]}`} aria-description={p.level === lv ? t('المس مرة أخرى لفتح إعدادات هذه الدرجة', 'Tap again to open settings for this size') : t('اختر الدرجة، ثم المسها مرة أخرى لتعديلها', 'Select this size, then tap again to adjust it')} aria-pressed={p.level === lv} onClick={() => selectQuickWidth(lv)}
              className="floating-bar-width-choice grid min-w-9 place-items-center gap-0.5 rounded-full px-1.5 py-1">
              <span className="floating-bar-width-sample rounded-full" aria-hidden="true">
                <svg viewBox="0 0 28 18" width="28" height="18">
                  <path
                    d="M3 12 C6 12 8 5.5 11.5 5.5 C14.5 5.5 15.5 12.5 18 12.5 C20.5 12.5 22 8.2 25 8.2"
                    fill="none"
                    stroke={p.color}
                    strokeWidth={Math.max(1.5, Math.min(8, p.widths[lv]))}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="floating-bar-width-label">{widthLabel(p.widths[lv])}</span>
            </button>
          ))}
          {fly === 'width' && compactScroll && <Flyout theme={toolbarTheme} style={flyPos} label={t('السماكة', 'Stroke width')} anchorToTrigger={compactScroll} toolSettings bare onClose={() => setFly(null)}>
            <div className="flex items-center justify-around gap-1 pb-1" role="radiogroup" aria-label={t('السماكة', 'Stroke width')}>
              {quickSizeIndexes.map((lv) => <button key={lv} type="button" role="radio" aria-checked={p.level === lv} aria-label={`${t('السماكة', 'Width')} ${p.widths[lv]}`}
                data-testid={`compact-size-${lv}`} onClick={() => p.onLevel(lv)}
                className={cn('grid h-10 min-w-[3.5rem] flex-1 place-items-center rounded-lg', p.level === lv ? 'bg-[hsl(var(--petrol)/0.3)] ring-1 ring-[hsl(var(--petrol))]' : 'hover:bg-secondary')}>
                <svg viewBox="0 0 48 24" className="h-6 w-12" aria-hidden><path d="M4 16 C12 2, 18 22, 26 10 S40 6, 44 12" fill="none" stroke={p.color} strokeWidth={Math.max(1, Math.min(12, p.widths[lv]))} strokeLinecap="round" /></svg>
              </button>)}
            </div>
            <WedgeSizeSlider value={p.preciseWidth} min={p.widthMin} max={p.widthMax} onChange={p.onPreciseWidth}
              testId="compact-precise-tool-width" label={t('السماكة', 'Stroke width')} color={p.color} />
          </Flyout>}
        </div>

        <div className="relative toolbar-classic-only">
          <TBtn side={tipSide} testId="button-color" label={t('اللون', 'Color')} expanded={fly === 'color'} onClick={() => toggle('color')}>
            <span className="size-5 rounded-full ring-2 ring-[hsl(218_30%_30%)]" style={{ background: p.color }} />
          </TBtn>
          {fly === 'color' && (
            <Flyout theme={toolbarTheme} style={flyPos} label={t('الألوان', 'Colors')} anchorToTrigger={compactScroll} toolSettings onClose={() => setFly(null)}>
              <div className="grid grid-cols-4 gap-2 p-0.5" role="radiogroup" aria-label={t('الألوان', 'Colors')}>
                {p.palette.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={p.color === c} aria-label={c} data-testid={`color-${c.slice(1)}`} onClick={() => { p.onColor(c); setFly(null); }}
                    className={cn('size-8 rounded-full transition-transform duration-150 hover:scale-110 ring-offset-2 ring-offset-[hsl(219_40%_13%)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--petrol))]', p.color === c && 'ring-2 ring-[hsl(var(--gold))]')}
                    style={{ background: c, boxShadow: 'inset 0 0 0 1px hsl(0 0% 100% / .15)' }} />
                ))}
              </div>
              {(p.tool === 'pen' || p.tool === 'pencil') && <CustomColorPicker value={p.penColor} onChange={(color) => { p.onPenColor(color); setFly(null); }} testId="custom-pen-color-toolbar-palette" label={t('لون مخصص', 'Custom color')} />}
              {p.selCount > 0 && <p className="text-[10.5px] text-[hsl(var(--gold))] mt-2 text-center">{t('يُطبَّق على المحدد', 'Applies to selection')}</p>}
            </Flyout>
          )}
        </div>

        <div className="relative toolbar-classic-only">
          <TBtn side={tipSide} testId="button-width" label={t('السماكة', 'Stroke width')} expanded={fly === 'width'} onClick={() => toggle('width')}>
            {p.tool === 'text'
              ? <span className="font-semibold text-[15px] leading-none">ع</span>
              : <span className="rounded-full bg-current" style={{ width: 5 + p.level * 3, height: 5 + p.level * 3 }} />}
          </TBtn>
          {fly === 'width' && !compactScroll && (
            <Flyout theme={toolbarTheme} style={flyPos} label={t('السماكة', 'Stroke width')} anchorToTrigger={compactScroll} toolSettings onClose={() => setFly(null)}>
              <div className={cn('flex gap-1', vertical && 'flex-col')} role="radiogroup" aria-label={t('السماكة', 'Stroke width')}>
                {[0, 1, 2, 3].map((lv) => (
                  <button key={lv} type="button" role="radio" aria-checked={p.level === lv} data-testid={`size-${lv}`} aria-label={`${t('السماكة', 'Width')} ${p.widths[lv]}`} onClick={() => { p.onLevel(lv); setFly(null); }}
                    className={cn('h-10 w-12 grid place-items-center rounded-lg transition-colors', p.level === lv ? 'bg-[hsl(var(--petrol)/0.3)] text-foreground ring-1 ring-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary')}>
                    {p.tool === 'text'
                      ? <span className="font-semibold" style={{ fontSize: 10 + lv * 3 }}>ع</span>
                      : <StrokeSample width={p.widths[lv]} color={p.color} className="h-6 w-10" />}
                  </button>
                ))}
              </div>
              <ToolSizeControl value={p.preciseWidth} min={p.widthMin} max={p.widthMax} onChange={p.onPreciseWidth}
                testId="precise-tool-width" label={t('سماكة دقيقة', 'Fine thickness')} color={p.color} />
            </Flyout>
          )}
        </div>

        {!compactScroll && <Sep />}
        <TBtn side={tipSide} testId="button-undo" label={t('تراجع', 'Undo')} shortcut={p.keys.undo} onClick={p.onUndo} disabled={!p.canUndo} className="toolbar-classic-only toolbar-classic-essential"><Undo2 className="size-[18px] toolbar-scalable-icon" /></TBtn>
        <TBtn side={tipSide} testId="button-redo" label={t('إعادة', 'Redo')} shortcut={p.keys.redo} onClick={p.onRedo} disabled={!p.canRedo} className="toolbar-classic-only toolbar-classic-essential"><Redo2 className="size-[18px] toolbar-scalable-icon" /></TBtn>
        {p.selCount > 0 && (
          <TBtn side={tipSide} testId="button-delete-selection" label={`${t('حذف المحدد', 'Delete selection')} (${p.selCount})`} shortcut="Delete" onClick={p.onDelete} className="toolbar-classic-only">
            <span className="relative"><Trash2 className="size-[18px] toolbar-scalable-icon text-[hsl(5_70%_68%)]" /><span data-testid="text-selection-count" className="absolute -top-2 -end-2.5 min-w-4 h-4 px-1 rounded-full bg-[hsl(var(--gold))] text-[hsl(220_45%_10%)] text-[9.5px] font-bold grid place-items-center font-mono-num">{p.selCount}</span></span>
          </TBtn>
        )}
        <TBtn side={tipSide} testId="button-clear-page" label={p.clearLabel} onClick={p.onClear} disabled={!p.canClear} className="toolbar-classic-only"><ClearIcon className="size-[18px] toolbar-scalable-icon opacity-70" /></TBtn>

        <Sep />
        <div className="relative toolbar-classic-only">
          <TBtn side={tipSide} testId="button-toolbar-dock" label={t('موضع الشريط', 'Toolbar position')} expanded={fly === 'dock'} onClick={() => toggle('dock')}><Move className="size-[17px] toolbar-scalable-icon" /></TBtn>
          {fly === 'dock' && (
            <Flyout theme={toolbarTheme} style={flyPos} label={t('موضع الشريط', 'Toolbar position')} anchorToTrigger={compactScroll}>
              <div className="grid grid-cols-3 gap-1 w-[132px]">
                <span />
                <DockBtn label={t('أعلى', 'Top')} id="top" cur={dock} onPick={(d) => { p.onState({ ...p.state, dock: d, ...(compactScroll ? { collapsed: false, positioned: true } : {}) }); setFly(null); }}><PanelTop className="size-4" /></DockBtn>
                <span />
                <DockBtn label={t('يسار', 'Left')} id="left" cur={dock} onPick={(d) => { p.onState({ ...p.state, dock: d, ...(compactScroll ? { collapsed: false, positioned: true } : {}) }); setFly(null); }}><PanelLeft className="size-4" /></DockBtn>
                <DockBtn label={t('عائم حر', 'Floating')} id="float" cur={dock} onPick={(d) => { p.onState({ ...p.state, dock: d, ...(compactScroll ? { positioned: true } : {}) }); setFly(null); }}><Move className="size-4" /></DockBtn>
                <DockBtn label={t('يمين', 'Right')} id="right" cur={dock} onPick={(d) => { p.onState({ ...p.state, dock: d, ...(compactScroll ? { collapsed: false, positioned: true } : {}) }); setFly(null); }}><PanelRight className="size-4" /></DockBtn>
                <span />
                <DockBtn label={t('أسفل', 'Bottom')} id="bottom" cur={dock} onPick={(d) => { p.onState({ ...p.state, dock: d, ...(compactScroll ? { collapsed: false, positioned: true } : {}) }); setFly(null); }}><PanelBottom className="size-4" /></DockBtn>
                <span />
              </div>
            </Flyout>
          )}
        </div>
        <span data-testid="toolbar-fullscreen-slot" aria-hidden="true"
          className="toolbar-classic-only toolbar-classic-essential size-8 shrink-0" />
        {!p.fullscreen && <TBtn side={tipSide} testId="button-toggle-files-sidebar" label={t('عرض الملفات الجانبي', 'Show file sidebar')} shortcut={p.keys.toggleFiles} active={p.filesOpen} onClick={p.onToggleFiles} className="toolbar-classic-only toolbar-classic-essential">
          <PanelRight className="size-[17px] toolbar-scalable-icon" />
        </TBtn>}
        <TBtn side={tipSide} testId="button-toolbar-style" label={t('تغيير تخطيط الشريط', 'Change toolbar layout')} active={p.state.style === 'compact'} onClick={() => { const next = p.state.style === 'matepad' ? 'classic' : p.state.style === 'classic' ? 'compact' : 'matepad'; p.onState({ ...p.state, style: next }); }}>
          <PanelTop className="size-[17px] toolbar-scalable-icon" />
        </TBtn>
        <TBtn side={tipSide} testId="button-toolbar-shortcuts" label={t('الاختصارات والريموت والمؤشر', 'Shortcuts, remote & pointer')} onClick={() => { setFly(null); p.onOpenSettings(); }} className="toolbar-classic-only floating-bar-shortcuts-access"><Keyboard className="size-[17px] toolbar-scalable-icon" /></TBtn>
        {p.state.style !== 'compact' && <TBtn side={tipSide} testId="button-toolbar-pen-settings" label={p.androidRuntime
          ? t('إعدادات القلم واختباره', 'Pen settings and test')
          : t('إعدادات قلم TACT واختباره', 'TACT pen settings and test')} onClick={() => { setFly(null); p.onOpenPenSettings(); }} className="toolbar-classic-only"><PenTool className="size-[17px] toolbar-scalable-icon" /></TBtn>}
        {p.state.style !== 'compact' && <TBtn side={tipSide} testId="button-toolbar-scroll-settings" label={t('إعدادات سرعة التمرير', 'Scroll speed settings')} onClick={() => p.onOpenScrollSettings()} className="toolbar-classic-only toolbar-classic-essential"><MoveVertical className="size-[17px] toolbar-scalable-icon" /></TBtn>}
        {dock === 'float' && <TBtn side={tipSide} testId="button-toolbar-collapse" label={t('طي شريط الأدوات', 'Collapse toolbar')}
          onClick={() => p.onState({ ...p.state, collapsed: true })}
          className={horizontalScroll ? 'toolbar-horizontal-fixed-collapse' : verticalScroll ? 'toolbar-vertical-fixed-collapse' : undefined}>
          <ChevronUp className="size-[17px] toolbar-scalable-icon" />
        </TBtn>}
        <TBtn side={tipSide} testId="button-hide-toolbar" label={t('إخفاء الشريط', 'Hide toolbar')} shortcut={p.keys.toolbar} onClick={() => { setFly(null); p.onState({ ...p.state, hidden: true }); }}><EyeOff className="size-[17px] toolbar-scalable-icon" /></TBtn>
        </div>
        </div>
        {verticalScroll && gripControl('toolbar-vertical-fixed-grip')}
        {horizontalScroll && gripControl('toolbar-horizontal-fixed-grip')}
      </div>
      <BrushStudioHost p={p} onCloseFlyout={() => setFly(null)} />
    </div>
  );
});

function Flyout({
  children, style, label, theme, portal = false, anchorToTrigger = false, toolSettings = false, bare = false, onClose,
}: {
  children: ReactNode;
  style: CSSProperties;
  label: string;
  theme: ToolbarTheme;
  portal?: boolean;
  anchorToTrigger?: boolean;
  toolSettings?: boolean;
  bare?: boolean;
  onClose?: () => void;
}) {
  const { t } = useSettings();
  const anchorMarkerRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [anchorPosition, setAnchorPosition] = useState<CSSProperties>({ top: 8, left: 8, visibility: 'hidden' });
  const anchorToSource = anchorToTrigger || toolSettings;

  useLayoutEffect(() => {
    if (!anchorToSource) return;
    const updatePosition = () => {
      const anchor = anchorMarkerRef.current?.parentElement?.getBoundingClientRect();
      if (!anchor) return;
      const dock = anchorMarkerRef.current?.closest<HTMLElement>('[data-toolbar-dock]')?.dataset.toolbarDock;
      const preferredSide = dock === 'bottom' ? 'top'
        : dock === 'left' ? 'right'
          : dock === 'right' ? 'left'
            : dock === 'float' && anchor.bottom + (panelRef.current?.offsetHeight ?? 320) > window.innerHeight - 8 ? 'top' : 'bottom';
      const panel = panelRef.current?.getBoundingClientRect();
      const position = toolbarPopoverPosition({
        anchor, panelWidth: panel?.width ?? 280, panelHeight: panel?.height ?? 320,
        viewportWidth: window.innerWidth, viewportHeight: window.innerHeight,
        preferredSide,
      });
      setAnchorPosition({ position: 'fixed', left: position.left, top: position.top, visibility: 'visible' });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    const observer = panelRef.current && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(updatePosition)
      : null;
    if (observer && panelRef.current) observer.observe(panelRef.current);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      observer?.disconnect();
    };
  }, [anchorToSource, children, label, style, theme, toolSettings]);

  const content = (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={label}
      data-toolbar-flyout={anchorToSource ? (portal ? 'smart-dock' : 'compact') : undefined}
      data-toolbar-tool-settings={toolSettings ? 'true' : undefined}
      className={cn(
        toolSettings
          ? (bare ? 'tool-settings-anchored-popover is-bare' : 'tool-settings-anchored-popover w-[min(340px,calc(100vw-16px))]')
          : anchorToTrigger ? 'fixed z-[1300]' : `absolute ${portal ? 'z-[1300]' : 'z-40'}`,
      )}
      dir={toolSettings ? 'rtl' : undefined}
      style={anchorToSource ? anchorPosition : style}
    >
      <div data-toolbar-theme={theme} className={cn('toolbar-popover-surface rounded-xl border shadow-xl', toolSettings ? 'tool-settings-panel-surface' : 'rise max-w-[calc(100vw-16px)] overflow-hidden')}>
        <div data-testid="toolbar-popover-heading" className={cn('flex items-center gap-2 border-b border-border/70 pb-1.5', toolSettings ? 'tool-settings-heading' : 'mb-2')}>
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-[hsl(var(--petrol))]" />
          <h3 className="min-w-0 flex-1 text-xs font-semibold">{label}</h3>
          {toolSettings && <button type="button" data-testid="button-close-tool-settings" aria-label={t('إغلاق الخيارات', 'Close options')} onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-secondary"><X className="size-4" /></button>}
        </div>
        <ToolSettingsPanel asChild variant="body" className={toolSettings ? 'tool-settings-scroll' : 'max-h-[calc(100dvh-68px)] p-2'}>
          <div>{children}</div>
        </ToolSettingsPanel>
      </div>
    </div>
  );
  if (anchorToSource) {
    return <>
      <span ref={anchorMarkerRef} aria-hidden="true" className="pointer-events-none absolute size-px opacity-0" />
      {createPortal(content, document.body)}
    </>;
  }
  return portal ? createPortal(content, document.body) : content;
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const valid = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#13213a';
  const r = parseInt(valid.slice(1, 3), 16) / 255, g = parseInt(valid.slice(3, 5), 16) / 255, b = parseInt(valid.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: max ? d / max : 0, v: max };
}
function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0');
  };
  return `#${f(5)}${f(3)}${f(1)}`;
}

/** Compact in-dialog colour picker: saturation/brightness square, hue strip, optional opacity. */
function InlineColorPicker({ value, opacity, supportsOpacity, onChange, testId, t }: {
  value: string; opacity: number; supportsOpacity: boolean;
  onChange: (color: string, opacity: number) => void; testId: string; t: (ar: string, en: string) => string;
}) {
  const initial = hexToHsv(value);
  const [hsv, setHsv] = useState(initial);
  const [alpha, setAlpha] = useState(opacity);
  const squareRef = useRef<HTMLDivElement | null>(null);
  const emit = (next: { h: number; s: number; v: number }, nextAlpha: number) => {
    setHsv(next);
    setAlpha(nextAlpha);
    onChange(hsvToHex(next.h, next.s, next.v), nextAlpha);
  };
  const pickAt = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = squareRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const s = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (event.clientY - rect.top) / rect.height));
    emit({ h: hsv.h, s, v }, alpha);
  };
  const hex = hsvToHex(hsv.h, hsv.s, hsv.v);
  return <div className="space-y-2" data-testid={testId} dir="ltr">
    <div ref={squareRef} data-testid={`${testId}-square`} role="slider" aria-label={t('التشبع والسطوع', 'Saturation and brightness')}
      aria-valuetext={hex} tabIndex={0}
      onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); pickAt(event); }}
      onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) pickAt(event); }}
      className="relative h-28 w-full touch-none rounded-lg border border-border/70"
      style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${Math.round(hsv.h)} 100% 50%))` }}>
      <span aria-hidden className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
        style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex, boxShadow: '0 0 0 1px #000a' }} />
    </div>
    <CaptureRange value={Math.round(hsv.h)} min={0} max={360} step={1}
      onChange={(h) => emit({ ...hsv, h }, alpha)}
      testId={`${testId}-hue`} label={t('الصبغة', 'Hue')}
      className="h-3 w-full cursor-pointer rounded-full"
      hideThumb>
      <span aria-hidden className="absolute inset-0 rounded-full"
        style={{ background: 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)' }} />
    </CaptureRange>
    {supportsOpacity && <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-[11px]">{t('الشفافية', 'Opacity')}</span>
      <CaptureRange value={alpha} min={5} max={100} step={1}
        onChange={(nextAlpha) => emit(hsv, nextAlpha)}
        testId={`${testId}-opacity`} label={t('الشفافية', 'Opacity')}
        className="h-4 w-full cursor-pointer"
        fillClassName="top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[hsl(var(--gold))]"
        thumbClassName="size-4">
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-primary/20" />
      </CaptureRange>
      <span className="w-9 shrink-0 text-end font-mono-num text-[11px]">{alpha}%</span>
    </div>}
    <div className="flex items-center gap-2 text-[11px]">
      <span aria-hidden className="size-5 rounded-full border border-white/30" style={{ background: hex, opacity: alpha / 100 }} />
      <span className="font-mono-num" data-testid={`${testId}-hex`}>{hex.toUpperCase()}</span>
    </div>
  </div>;
}

function CustomColorPicker({ value, onChange, testId, label }: {
  value: string;
  onChange: (color: string) => void;
  testId: string;
  label: string;
}) {
  const color = /^#[0-9a-f]{6}$/i.test(value) ? value : '#13213a';
  return (
    <label className="relative inline-flex h-10 min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-lg border border-dashed border-border px-2 pb-1 hover:border-[hsl(var(--gold))] hover:bg-secondary" title={label}>
      <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full border border-white/30 text-sm font-semibold text-white shadow-sm" style={{ background: color }}>+</span>
      <span className="truncate text-xs">{label}</span>
      <span aria-hidden className="pointer-events-none absolute inset-x-2 bottom-1 h-1.5 rounded-full"
        style={{ background: 'linear-gradient(90deg, #f04444, #ffb72b, #f3e84b, #39c968, #23b8d3, #4267ed, #9d55d5, #ef4f89)' }} />
      <input
        type="color"
        value={color}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        data-testid={testId}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

function QuickColorRack({
  colors, onColorsChange, opacities, onOpacitiesChange, onApply, activeColor, activeOpacity, supportsOpacity,
  orientation = 'horizontal', side = 'top', testPrefix = 'toolbar',
  theme = 'dark', portalMenus = false, touchTargets = false,
}: {
  colors: [string, string, string];
  onColorsChange: (colors: [string, string, string]) => void;
  opacities: QuickColorOpacities;
  onOpacitiesChange: (opacities: QuickColorOpacities) => void;
  onApply: (color: string, opacity?: number) => void;
  activeColor: string;
  activeOpacity: number;
  supportsOpacity: boolean;
  orientation?: 'horizontal' | 'vertical';
  side?: 'left' | 'right' | 'top' | 'bottom';
  testPrefix?: string;
  theme?: ToolbarTheme;
  portalMenus?: boolean;
  touchTargets?: boolean;
}) {
  const { t } = useSettings();
  const rootRef = useRef<HTMLDivElement>(null);
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [penHoveredColorIndex, setPenHoveredColorIndex] = useState<number | null>(null);
  const quickColorPenHoverProps = (index: number) => ({
    'data-pen-hovered': penHoveredColorIndex === index ? 'true' : undefined,
    onPointerEnter: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'pen' && event.buttons === 0) setPenHoveredColorIndex(index);
    },
    onPointerMove: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'pen' && event.buttons === 0) setPenHoveredColorIndex(index);
      else if (event.pointerType === 'pen') setPenHoveredColorIndex(null);
    },
    onPointerLeave: () => setPenHoveredColorIndex((current) => current === index ? null : current),
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'pen') setPenHoveredColorIndex(null);
    },
  });
  useEffect(() => {
    if (editingSlot === null) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      const insidePortaledMenu = portalMenus && target instanceof Element && target.closest('[data-toolbar-flyout="compact"]');
      if (!rootRef.current?.contains(target as Node) && !insidePortaledMenu) setEditingSlot(null);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setEditingSlot(null); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [editingSlot, portalMenus]);
  const palette = [...new Set([...INK_COLORS, ...HIGHLIGHT_COLORS])];
  const flyStyle: CSSProperties = side === 'left'
    ? { right: 'calc(100% + 8px)', top: 0 }
    : side === 'right'
      ? { left: 'calc(100% + 8px)', top: 0 }
      : side === 'bottom'
        ? { top: 'calc(100% + 8px)', left: 0 }
        : { bottom: 'calc(100% + 8px)', left: 0 };
  const setSlotColor = (index: number, color: string) => {
    const next = [...colors] as [string, string, string];
    next[index] = color;
    onColorsChange(next);
    onApply(color, opacities[index] ?? undefined);
    setEditingSlot(null);
  };
  const setSlotOpacity = (index: number, opacity: number) => {
    const next = [...opacities] as QuickColorOpacities;
    next[index] = Math.max(0, Math.min(100, opacity));
    onOpacitiesChange(next);
    onApply(colors[index]!, next[index]!);
  };

  return (
    <div ref={rootRef} data-toolbar-theme={theme} data-testid={`${testPrefix}-quick-colors`} role="group" aria-label={t('ألوان سريعة', 'Quick colors')}
      className={cn(
        'relative flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-1 shadow-sm',
        theme === 'light'
          ? cn('border-[hsl(220_16%_78%/0.9)]', touchTargets ? 'toolbar-collapsed-quick-colors' : 'bg-[hsl(42_36%_99%/0.96)]')
          : cn('border-[hsl(218_30%_30%/0.75)]', touchTargets ? 'toolbar-collapsed-quick-colors' : 'bg-[hsl(221_46%_7%/0.76)]'),
        orientation === 'vertical' ? 'flex-col' : 'flex-row',
      )}>
      {colors.map((color, index) => (
        <div className="relative flex items-center gap-px" key={`quick-${index}`}>
          <button type="button" data-testid={`${testPrefix}-quick-color-slot-${index + 1}`}
            {...quickColorPenHoverProps(index)}
            aria-label={t(`تطبيق اللون السريع ${index + 1}`, `Apply quick color ${index + 1}`)}
            aria-pressed={activeColor.toLowerCase() === color.toLowerCase()}
            onClick={() => onApply(color, opacities[index] ?? undefined)}
            className={cn(
              touchTargets ? 'size-8' : 'size-6',
              'toolbar-quick-color-slot rounded-full border shadow-sm transition-transform focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))]',
              theme === 'light' ? 'border-black/20' : 'border-white/40',
              activeColor.toLowerCase() === color.toLowerCase()
                && (theme === 'light' ? 'ring-2 ring-[hsl(var(--gold))] ring-offset-1 ring-offset-white' : 'ring-2 ring-[hsl(var(--gold))] ring-offset-1 ring-offset-[hsl(221_46%_8%)]'),
            )}
            style={{ background: color, opacity: opacities[index] === null ? 1 : opacities[index]! / 100 }} />
          <button type="button" data-testid={`${testPrefix}-quick-color-edit-${index + 1}`}
            aria-label={t(`تغيير اللون السريع ${index + 1}`, `Edit quick color ${index + 1}`)}
            title={t(`تغيير لون الخانة ${index + 1}`, `Change color in slot ${index + 1}`)}
            aria-expanded={editingSlot === index}
            onClick={() => setEditingSlot((current) => current === index ? null : index)}
            className={cn(
              'grid shrink-0 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))]',
              touchTargets ? 'size-5' : 'size-4',
              theme === 'light'
                ? 'border border-black/10 bg-[hsl(220_16%_92%)] text-[hsl(220_30%_25%)] hover:bg-[hsl(220_16%_86%)]'
                : 'bg-[hsl(221_46%_4%/0.85)] text-[hsl(var(--gold))] hover:bg-secondary',
            )}>
            <Pencil className={touchTargets ? 'size-3.5' : 'size-3'} strokeWidth={2.6} />
          </button>
          {editingSlot === index && (
            <Flyout theme={theme} style={flyStyle} label={t(`ألوان الخانة ${index + 1}`, `Color slot ${index + 1}`)} anchorToTrigger={portalMenus}>
              <div data-testid={`${testPrefix}-quick-color-palette-${index + 1}`} className="w-[min(240px,76vw)]">
                <p className="mb-2 text-xs font-semibold">{t(`اختيار لون للخانة ${index + 1}`, `Choose color for slot ${index + 1}`)}</p>
                <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label={t('لوحة الألوان الكاملة', 'Full color palette')}>
                  {palette.map((option) => (
                    <button key={option} type="button" role="radio" aria-label={option} aria-checked={color.toLowerCase() === option.toLowerCase()}
                      data-testid={`${testPrefix}-quick-color-choice-${option.slice(1)}`}
                      onClick={() => setSlotColor(index, option)}
                      className={cn('size-6 rounded-full border border-black/10', color.toLowerCase() === option.toLowerCase() && 'ring-2 ring-[hsl(var(--gold))] ring-offset-1 ring-offset-[hsl(var(--card))]')}
                      style={{ background: option }} />
                  ))}
                </div>
                <div className="mt-2">
                  <CustomColorPicker value={color} onChange={(custom) => setSlotColor(index, custom)}
                    testId={`${testPrefix}-quick-color-custom-${index + 1}`} label={t('لون مخصص', 'Custom color')} />
                </div>
                {supportsOpacity && (
                  <label className="mt-3 block space-y-1.5 text-xs">
                    <span className="flex items-center justify-between gap-2">
                      <span>{t('شفافية هذا اللون السريع', 'This quick color opacity')}</span>
                      <output>{opacities[index] ?? activeOpacity}%</output>
                    </span>
                    <input data-testid={`${testPrefix}-quick-color-opacity-${index + 1}`}
                      aria-label={t(`شفافية اللون السريع ${index + 1}`, `Quick color ${index + 1} opacity`)}
                      type="range" min={0} max={100} step={1} value={opacities[index] ?? activeOpacity}
                      onChange={(event) => setSlotOpacity(index, Number(event.currentTarget.value))}
                      className="w-full accent-[hsl(var(--petrol))]" />
                    {opacities[index] === null && <span className="block text-[10px] text-muted-foreground">
                      {t('يتبع إعداد الأداة حتى تحدد قيمة هنا', 'Uses the tool setting until you choose a value')}
                    </span>}
                  </label>
                )}
              </div>
            </Flyout>
          )}
        </div>
      ))}
    </div>
  );
}

const TOOL_META: Record<ToolbarItem, { icon: ToolbarIconComponent; ar: string; en: string; key: string }> = {
  select: { icon: MousePointer2, ar: 'تحديد', en: 'Select', key: 'S' },
  pen: { icon: AnnotationPenIcon, ar: 'قلم', en: 'Pen', key: 'P' },
  pencil: { icon: Pencil, ar: 'قلم رصاص', en: 'Pencil', key: '' },
  highlight: { icon: Highlighter, ar: 'تظليل', en: 'Highlighter', key: 'H' },
  eraser: { icon: AnnotationEraserIcon, ar: 'ممحاة', en: 'Eraser', key: 'E' },
  text: { icon: Type, ar: 'نص', en: 'Text', key: 'T' },
  shapes: { icon: Shapes, ar: 'مكتبة الأشكال', en: 'Shape library', key: '' },
  teacherTools: { icon: ClipboardCheck, ar: 'أدوات المعلم', en: 'Teacher tools', key: '' },
};
const RADIAL_UTILITY_META: Record<RadialUtilityAction, { labelAr: string; labelEn: string; icon: ToolbarIconComponent }> = {
  'previous-page': { labelAr: 'الصفحة السابقة', labelEn: 'Previous page', icon: ChevronLeft },
  'next-page': { labelAr: 'الصفحة التالية', labelEn: 'Next page', icon: ChevronRight },
  undo: { labelAr: 'تراجع', labelEn: 'Undo', icon: Undo2 },
  redo: { labelAr: 'إعادة', labelEn: 'Redo', icon: Redo2 },
  'zoom-in': { labelAr: 'تكبير', labelEn: 'Zoom in', icon: ZoomIn },
  'zoom-out': { labelAr: 'تصغير', labelEn: 'Zoom out', icon: ZoomOut },
  'fit-width': { labelAr: 'ملاءمة العرض', labelEn: 'Fit width', icon: StretchHorizontal },
  'fit-page': { labelAr: 'ملاءمة الصفحة', labelEn: 'Fit page', icon: Maximize },
  'zoom-lock': { labelAr: 'قفل التكبير', labelEn: 'Zoom lock', icon: Lock },
  'geometry-tools': { labelAr: 'المسطرة وأدوات الهندسة', labelEn: 'Ruler and geometry tools', icon: Ruler },
  'clear-page': { labelAr: 'مسح تعليقات الصفحة', labelEn: 'Clear page annotations', icon: ClearIcon },
  'delete-selection': { labelAr: 'حذف المحدد', labelEn: 'Delete selection', icon: Trash2 },
  'clear-laser-dot': { labelAr: 'إخفاء نقطة مؤشر العرض', labelEn: 'Hide presenter dot', icon: CircleOff },
  'toggle-toolbar': { labelAr: 'إخفاء الشريط', labelEn: 'Hide toolbar', icon: EyeOff },
  'previous-tool': { labelAr: 'التبديل بين آخر أداتين', labelEn: 'Toggle last two tools', icon: History },
};
export const RADIAL_TOOL_CATALOG = RADIAL_TOOL_IDS.map((id) => {
  if (id === 'laser') return { id, labelAr: 'مؤشر الليزر', labelEn: 'Laser pointer', icon: Crosshair };
  if (id === 'fullscreen') return { id, labelAr: 'ملء الشاشة', labelEn: 'Fullscreen', icon: Maximize2 };
  if (TOOLBAR_ITEMS.includes(id as ToolbarItem)) {
    const item = TOOL_META[id as ToolbarItem];
    return { id, labelAr: item.ar, labelEn: item.en, icon: item.icon };
  }
  const mainAction = MAIN_TOOLBAR_CATALOG.find((item) => item.id === id);
  if (mainAction) return { id, labelAr: mainAction.labelAr, labelEn: mainAction.labelEn, icon: mainAction.icon };
  const utility = RADIAL_UTILITY_META[id as RadialUtilityAction];
  // A radial id without catalog metadata must still render (the closed-radial settings grid lists every selectable id).
  return utility ? { id, ...utility } : { id, labelAr: id, labelEn: id, icon: CircleDot };
});

function SmartDockToolbar({ p, fly, setFly }: {
  p: FloatingToolbarProps; fly: Fly; setFly: (f: Fly) => void;
}) {
  const { t } = useSettings();
  const SmartBrushIcon = BRUSH_META[p.brush].icon;
  // Smart Dock follows the shared icon style; tools without a 3D asset keep their line icon.
  const dockIcon = (id: string, fallback: ReactNode): ReactNode => p.presentation.floatingBarIconStyle !== 'modern3d' ? fallback
    : <img src={floatingBar3DIconUrl(id)} alt="" aria-hidden="true" draggable={false} data-smart-dock-3d-icon={id} className="smart-dock-3d-icon" />;
  const activeShape = SHAPES.includes(p.tool as ShapeTool);
  const tipSide = p.smartDock.edge === 'top' ? 'bottom' : p.smartDock.edge === 'bottom' ? 'top' : p.smartDock.edge === 'left' ? 'right' : 'left';
  const hidden = p.state.hidden;
  const dockState = hidden ? 'collapsed' : p.smartDock.state;
  const flyStyle: CSSProperties = p.smartDock.edge === 'top'
    ? { position: 'fixed', top: 48, left: '50%', transform: 'translateX(-50%)' }
    : p.smartDock.edge === 'bottom'
      ? { position: 'fixed', bottom: 48, left: '50%', transform: 'translateX(-50%)' }
      : p.smartDock.edge === 'left'
        ? { position: 'fixed', left: 48, top: '50%', transform: 'translateY(-50%)' }
        : { position: 'fixed', right: 48, top: '50%', transform: 'translateY(-50%)' };
  const afterAction = (closeFly = false) => {
    if (closeFly) setFly(null);
    if (p.smartDock.autoHide && p.smartDock.state === 'expanded') {
      p.onSmartDock({ ...p.smartDock, state: 'compact' });
    }
  };
  const toggleFly = (value: Fly) => setFly(fly === value ? null : value);

  const renderFlyout = (kind: Fly) => {
    if (kind === 'pen') return <DrawingToolOptionsPanel p={p} profileKind="pen" onClose={() => setFly(null)} />;
    if (kind === 'pencil') return <DrawingToolOptionsPanel p={p} profileKind="pencil" onClose={() => setFly(null)} />;
    if (kind === 'highlight') return <DrawingToolOptionsPanel p={p} profileKind="highlight" onClose={() => setFly(null)} />;
    if (kind === 'eraser') return <EraserOptionsPanel p={p} onClose={() => setFly(null)} />;
    if (kind === 'shape') return <ShapeToolPicker selected={p.shape} testPrefix="smart-dock-shape" t={t}
      settings={p.shapeToolSettings} onStyleChange={p.onShapeToolStyleChange}
      onSetAsDefault={p.onSetShapeDefault} onApplyToAll={p.onApplyShapeStyleToAll}
      onSelect={(shape) => { p.onShape(shape); afterAction(); }} />;
    if (kind === 'color') return <div className="space-y-2"><div className="grid w-36 grid-cols-5 gap-1">{(p.tool === 'pen' || p.tool === 'pencil' ? INK_PALETTE : p.palette).map((color) => <button key={color} type="button" aria-label={color} aria-pressed={(p.tool === 'pen' || p.tool === 'pencil' ? p.penColor : p.color) === color}
      data-testid={`smart-dock-color-${color.slice(1)}`} onClick={() => (p.tool === 'pen' || p.tool === 'pencil' ? p.onPenColor(color) : p.onColor(color))}
      className={cn('size-6 rounded-full', (p.tool === 'pen' || p.tool === 'pencil' ? p.penColor : p.color) === color && 'ring-2 ring-[hsl(var(--gold))]')} style={{ background: color }} />)}</div>
      {(p.tool === 'pen' || p.tool === 'pencil') && <CustomColorPicker value={p.penColor} onChange={p.onPenColor} testId="custom-pen-color-smart-dock-palette" label={t('لون مخصص', 'Custom color')} />}
    </div>;
    if (kind === 'width') return <div className="w-52 space-y-2"><div className="flex gap-1">{p.widths.map((width, index) => <button key={width} type="button"
      aria-label={`${t('السماكة', 'Width')} ${width}`} aria-pressed={p.level === index} data-testid={`smart-dock-width-${index}`}
      onClick={() => p.onLevel(index)} className="grid h-8 w-12 place-items-center rounded-md hover:bg-secondary">
      <StrokeSample width={width} color={p.color} className="h-5 w-10" /></button>)}</div>
      <ToolSizeControl value={p.preciseWidth} min={p.widthMin} max={p.widthMax} onChange={p.onPreciseWidth}
        testId="smart-dock-precise-width" label={t('سماكة دقيقة', 'Fine size')} color={p.color} compact /></div>;
    if (kind === 'pointer') return (
      <div className="grid w-40 gap-1">
        <button type="button" data-testid="smart-dock-pointer-toggle" onClick={() => { p.onTogglePresenter(); afterAction(); }} className="h-8 rounded-md bg-secondary text-xs">{p.presenterOn ? t('إيقاف مؤشر العرض', 'Turn pointer off') : t('تشغيل مؤشر العرض', 'Turn pointer on')}</button>
        <button type="button" data-testid="smart-dock-pointer-dot" onClick={() => p.onToggleDot()} className="h-8 rounded-md bg-secondary text-xs">{p.dotVisible ? t('إخفاء النقطة', 'Hide dot') : t('إظهار النقطة', 'Show dot')}</button>
        <button type="button" data-testid="smart-dock-pointer-settings" onClick={p.onOpenSettings} className="h-8 rounded-md bg-secondary text-xs">{t('إعدادات الليزر…', 'Laser settings…')}</button>
      </div>
    );
    return null;
  };

  const mainButton = (
    id: string,
    label: string,
    icon: ReactNode,
    onClick: () => void,
    options?: Fly,
    active = false,
    shortcut?: string,
    disabled = false,
  ) => (
    <div className="smart-dock-item relative inline-flex items-center gap-px" key={id} data-dock-item={id}>
      <TBtn side={tipSide} testId={`smart-dock-tool-${id}`} label={label} shortcut={shortcut}
        active={active} disabled={disabled} onClick={onClick}
        className="!size-[var(--dock-icon-size)] !rounded-md">
        {icon}
      </TBtn>
      {options && <button type="button" data-testid={`smart-dock-options-${id}`} aria-label={`${label} · ${t('الخيارات', 'options')}`}
        aria-expanded={fly === options} onClick={() => toggleFly(options)}
         className="grid size-5 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground">
        <ChevronDown className="size-2.5" />
      </button>}
      {fly === options && options && <div data-testid={`smart-dock-submenu-${id}`}><Flyout theme={p.presentation.theme} portal style={flyStyle} label={`${label} · ${t('الخيارات', 'options')}`} toolSettings={options === 'pen' || options === 'pencil' || options === 'highlight' || options === 'eraser'} onClose={() => setFly(null)}>{renderFlyout(options)}</Flyout></div>}
    </div>
  );

  const items = p.smartDock.items.map((entry: SmartDockEntry, index) => {
    if (entry === 'separator' || entry === 'group') return <span key={`${entry}-${index}`} className={`smart-dock-config-divider ${entry === 'group' ? 'is-group' : ''}`} aria-label={entry === 'group' ? t('مجموعة أدوات', 'Tool group') : undefined} />;
    const metadata = SMART_DOCK_CATALOG.find((item) => item.id === entry);
    if (!metadata) return null;
    const shortcutId = metadata.shortcut as ActionId | undefined;
    const shortcut = shortcutId ? p.keys[shortcutId] : undefined;
    switch (entry as SmartDockToolId) {
      case 'mode':
        return <span key={`${entry}-${index}`} data-dock-item={entry}><TBtn side={tipSide} testId="smart-dock-tool-mode" label={p.inputMode === 'write' ? t('وضع الكتابة', 'Write mode') : t('وضع التمرير', 'Scroll mode')}
          shortcut={p.keys.toggleMode} active={p.inputMode === 'write'} onClick={() => { p.onInputMode(p.inputMode === 'write' ? 'scroll' : 'write'); afterAction(true); }} className="!size-[var(--dock-icon-size)] !rounded-md">
          {p.inputMode === 'write' ? dockIcon('input-mode-write', <AnnotationPenIcon className="size-4" />) : dockIcon('input-mode-scroll', <Hand className="size-4" />)}</TBtn></span>;
      case 'select': return mainButton(entry, metadata.ar, dockIcon('select', <MousePointer2 className="size-4" />), () => { p.onTool('select'); afterAction(true); }, undefined, p.tool === 'select', shortcut);
      case 'pen': return mainButton(entry, metadata.ar, dockIcon(p.brush === 'fountain' ? 'fountain' : 'pen', <SmartBrushIcon className="size-4" />), () => {
        if (p.presenterOn) { p.onTool('pen'); afterAction(true); }
        else if (p.tool === 'pen') toggleFly('pen');
        else { p.onTool('pen'); afterAction(true); }
      }, 'pen', p.tool === 'pen', shortcut);
      case 'pencil': return mainButton(entry, metadata.ar, dockIcon('pencil', <Pencil className="size-4" />), () => {
        if (p.presenterOn) { p.onTool('pencil'); afterAction(true); }
        else if (p.tool === 'pencil') toggleFly('pencil');
        else { p.onTool('pencil'); afterAction(true); }
      }, 'pencil', p.tool === 'pencil');
      case 'highlight': return mainButton(entry, metadata.ar, dockIcon('highlight', <Highlighter className="size-4" />), () => {
        if (p.presenterOn) { p.onTool('highlight'); afterAction(true); }
        else if (p.tool === 'highlight') toggleFly('highlight');
        else { p.onTool('highlight'); afterAction(true); }
      }, 'highlight', p.tool === 'highlight', shortcut);
      case 'eraser': return mainButton(entry, metadata.ar, dockIcon('eraser', <AnnotationEraserIcon className="size-4" />), () => { p.onTool('eraser'); afterAction(true); }, 'eraser', p.tool === 'eraser', shortcut);
      case 'shapes': return mainButton(entry, metadata.ar, dockIcon('shapes', <Shapes className="size-4" />), () => {
        p.onTool(p.shape);
        afterAction(true);
      }, 'shape', activeShape, shortcut);
      case 'text': return mainButton(entry, metadata.ar, dockIcon('text', <Type className="size-4" />), () => { p.onTool('text'); afterAction(true); }, undefined, p.tool === 'text', shortcut);
      case 'color': return mainButton(entry, metadata.ar, <span className="size-4 rounded-full border border-white/30" style={{ background: p.color }} />, () => toggleFly('color'), 'color');
      case 'width': return mainButton(entry, metadata.ar, <span className="rounded-full bg-current" style={{ width: 4 + p.level * 2, height: 4 + p.level * 2 }} />, () => toggleFly('width'), 'width');
      case 'undo': return mainButton(entry, metadata.ar, dockIcon('undo', <Undo2 className="size-4" />), () => { p.onUndo(); afterAction(true); }, undefined, false, shortcut, !p.canUndo);
      case 'redo': return mainButton(entry, metadata.ar, <Redo2 className="size-4" />, () => { p.onRedo(); afterAction(true); }, undefined, false, shortcut, !p.canRedo);
      case 'laser': return mainButton(entry, metadata.ar, dockIcon('pointer', <Crosshair className="size-4" />), () => { p.onTogglePresenter(); afterAction(true); }, 'pointer', p.presenterOn, shortcut);
      case 'clearLaser': return mainButton(entry, metadata.ar, <CircleOff className="size-4" />, () => { p.onToggleDot(); afterAction(true); }, undefined, p.dotVisible, shortcut, !p.dotVisible);
      case 'prevPage': return mainButton(entry, metadata.ar, <ChevronLeft className="size-4" />, () => { p.onPrevPage(); afterAction(true); }, undefined, false, shortcut, p.currentPage <= 1);
      case 'nextPage': return mainButton(entry, metadata.ar, <ChevronRight className="size-4" />, () => { p.onNextPage(); afterAction(true); }, undefined, false, shortcut, p.currentPage >= p.totalPages);
      case 'calculator': return mainButton(entry, metadata.ar, dockIcon('calculator', <CalcIcon className="size-4" />), () => { p.onToggleCalculator(); afterAction(true); }, undefined, p.calculatorOpen, shortcut);
      case 'scientificLibrary': return mainButton(entry, metadata.ar, <BookOpen className="size-4" />, () => {
        p.onMainToolbarAction('scientific-library');
        afterAction(true);
      }, undefined, false, shortcut);
      case 'files': return mainButton(entry, metadata.ar, <PanelRight className="size-4" />, () => { p.onToggleFiles(); afterAction(true); }, undefined, p.filesOpen, shortcut);
      case 'board': return mainButton(entry, metadata.ar, <Presentation className="size-4" />, () => { p.onToggleBoard(); afterAction(true); }, undefined, false, shortcut);
      case 'previousTool': return mainButton(entry, metadata.ar, <History className="size-4" />, () => { p.onTogglePreviousTool(); afterAction(true); }, undefined, false, shortcut);
      case 'fullscreen': return mainButton(entry, metadata.ar, p.fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />, () => { p.onFullscreen(); afterAction(true); }, undefined, p.fullscreen, shortcut);
      case 'clear': return mainButton(entry, metadata.ar, <ClearIcon className="size-4" />, () => { p.onClear(); afterAction(true); }, undefined, false, shortcut, !p.canClear);
      case 'delete': return mainButton(entry, metadata.ar, <Trash2 className="size-4" />, () => { p.onDelete(); afterAction(true); }, undefined, false, shortcut, !p.selCount);
      case 'toggleToolbar': return mainButton(entry, metadata.ar, <EyeOff className="size-4" />, p.onHideToolbar, undefined, false, shortcut);
      case 'toolbarSettings': return mainButton(entry, metadata.ar, <Move className="size-4" />, p.onOpenCustomizeToolbar);
      case 'penSettings': return mainButton(entry, metadata.ar, <PenTool className="size-4" />, p.onOpenPenSettings);
      case 'scrollSettings': return mainButton(entry, metadata.ar, <MoveVertical className="size-4" />, p.onOpenScrollSettings);
      case 'teacherTools':
        return p.canUseTeacherTools
          ? mainButton(entry, metadata.ar, <ClipboardCheck className="size-4" />, () => { p.onTeacherTools(); afterAction(true); }, undefined, p.teacherToolsActive)
          : null;
    }
  });

  return createPortal(
    <SmartDockFrame
      theme={p.presentation.theme}
      edge={p.smartDock.edge}
      position={p.smartDock.position}
      state={dockState}
      autoHide={p.smartDock.autoHide}
      locked={p.smartDock.locked}
      opacity={p.smartDock.opacity}
      size={p.smartDock.size}
      spacing={p.smartDock.spacing}
      iconSize={p.smartDock.iconSize}
      topInset={p.androidRuntime && p.fullscreen ? 32 : 0}
      avoidBottomControls={p.fullscreen}
      onDock={(edge, x, y) => p.onSmartDock({ ...p.smartDock, edge, position: { x, y } })}
      onMove={(x, y) => p.onSmartDock({ ...p.smartDock, position: { x, y } })}
      onState={(state) => {
        p.onSmartDock({ ...p.smartDock, state });
        if (hidden && state !== 'collapsed') p.onState({ ...p.state, hidden: false });
      }}
      onReveal={() => { p.onState({ ...p.state, hidden: false }); setFly(null); }}
    >
      <QuickColorRack colors={p.quickColors} onColorsChange={p.onQuickColors}
        opacities={p.quickColorOpacities} onOpacitiesChange={p.onQuickColorOpacities}
        activeOpacity={SHAPES.includes(p.tool as ShapeTool) ? p.shapeOpacity : p.tool === 'text' ? p.textOpacity : p.drawingProfile.opacity}
        supportsOpacity={p.tool === 'pen' || p.tool === 'pencil' || p.tool === 'highlight' || p.tool === 'text' || SHAPES.includes(p.tool as ShapeTool)}
        onApply={p.onQuickColor}
        theme={p.presentation.theme}
        activeColor={p.color} orientation={p.smartDock.edge === 'left' || p.smartDock.edge === 'right' ? 'vertical' : 'horizontal'}
        side={p.smartDock.edge === 'right' ? 'left' : p.smartDock.edge === 'left' ? 'right' : p.smartDock.edge === 'bottom' ? 'top' : 'bottom'}
        testPrefix="smart-dock" />
      {items}
    </SmartDockFrame>,
    document.body,
  );
}

function RadialToolbar({ p, rootRef, pos, drag, fly, setFly, onGripDown, onGripMove, onGripUp, onGripKey }: {
  p: FloatingToolbarProps; rootRef: React.RefObject<HTMLDivElement | null>; pos: CSSProperties;
  drag: { x: number; y: number } | null; fly: Fly; setFly: (f: Fly) => void;
  onGripDown: (e: GripPointerStart) => void; onGripMove: (e: React.PointerEvent) => void;
  onGripUp: (e: React.PointerEvent) => void; onGripKey: (e: React.KeyboardEvent) => void;
}) {
  const allowWindowsPenFallback = !p.androidRuntime && /windows/i.test(navigator.userAgent);
  const { t } = useSettings();
  const isMate = p.state.style === 'matepad';
  const [open, setOpen] = useState(false);
  const [radialTooltipPointerType, setRadialTooltipPointerType] = useState<'mouse' | 'other'>('other');
  const [mateCenterScreenAnchor, setMateCenterScreenAnchor] = useState<{ x: number; y: number } | null>(null);
  const [mateCenterCorrection, setMateCenterCorrection] = useState({ x: 0, y: 0 });
  const mateCenterCorrectionAppliedRef = useRef(false);
  const [mateArcsClosing, setMateArcsClosing] = useState(false);
  const [radialRippleKey, setRadialRippleKey] = useState(0);
  const [radialRippleLevel, setRadialRippleLevel] = useState<1 | 2 | null>(null);
  const mateArcCloseTimerRef = useRef<number | null>(null);
  const wasMateFullOpenRef = useRef(false);
  const mateLastOpenLevelRef = useRef<RadialOpenLevel>(0);
  const mateClosingLevelRef = useRef<RadialOpenLevel>(0);
  const animationMs = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    || (isMate && p.presentation.matepadArcOpenAnimation === 'none')
    ? 0 : p.presentation.animationSpeed === 'fast' ? 180 : p.presentation.animationSpeed === 'slow' ? 460 : 300;
  const animationMsRef = useRef(animationMs);
  animationMsRef.current = animationMs;
  const [mateRadialLevel, setMateRadialLevel] = useState<RadialOpenLevel>(0);
  const [page, setPage] = useState(0);
  const [mateToolScrollOffset, setMateToolScrollOffset] = useState(() => p.presentation.matepadToolArcScrollOffset);
  const [mateFixedScrollOffset, setMateFixedScrollOffset] = useState(() => p.presentation.matepadFixedArcScrollOffset);
  const [closedScrollOffset, setClosedScrollOffset] = useState(0);
  const closedSwipeRef = useRef<{
    pointerId: number; startX: number; startY: number; lastY: number; dragging: boolean; startsOnButton: boolean;
  } | null>(null);
  /*
   * The closed (first) half keeps its own scroll scheduler. It is deliberately
   * separate from the tool half's mate scheduler so either half's drag can be
   * tuned without touching the other.
   */
  const closedPendingScroll = useRef(0);
  const closedScrollFrame = useRef<number | null>(null);
  const closedMaxScrollRef = useRef(0);
  const closedSuppressClickRef = useRef(false);
  const mateArcScrollOffsetsRef = useRef({
    tool: p.presentation.matepadToolArcScrollOffset,
    fixed: p.presentation.matepadFixedArcScrollOffset,
  });
  const mateArcPendingScrollRef = useRef({ tool: 0, fixed: 0 });
  const mateArcScrollFramesRef = useRef<{ tool: number | null; fixed: number | null }>({ tool: null, fixed: null });
  const mateArcMaxScrollRef = useRef({ tool: 0, fixed: 0 });
  const [mateToolArcVisible, setMateToolArcVisible] = useState(true);
  const captureMateCenterAnchor = useCallback((element?: HTMLElement | null) => {
    if (!isMate) return;
    const center = element ?? rootRef.current?.querySelector<HTMLElement>(
      '[data-testid="button-radial-open"], [data-testid="button-radial-close"]',
    );
    const rect = center?.getBoundingClientRect();
    if (rect) {
      mateCenterCorrectionAppliedRef.current = false;
      setMateCenterScreenAnchor({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }
  }, [isMate, rootRef]);
  const clearMateCenterAnchor = useCallback(() => {
    mateCenterCorrectionAppliedRef.current = false;
    setMateCenterScreenAnchor(null);
    setMateCenterCorrection({ x: 0, y: 0 });
  }, []);
  // Edge tuck: first tap on a tucked radial brings back the first arc half; a second tap opens the full radial.
  const [edgeTuckExpanded, setEdgeTuckExpanded] = useState(false);
  const [edgeHandleNudgeX, setEdgeHandleNudgeX] = useState(0);
  // At the screen edge, use inward-facing geometry so both arcs stay reachable
  // without moving the centre away from the user's tap point.
  const mateArcLayout = isMate && edgeTuckExpanded && !drag
    ? 'stacked' as const : p.presentation.matepadArcLayout;
  useEffect(() => { setEdgeTuckExpanded(false); }, [p.state.x, p.state.y, p.state.dock]);
  const [penHoveredRadialItem, setPenHoveredRadialItem] = useState<string | null>(null);
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useLayoutEffect(() => {
    if (open) {
      wasMateFullOpenRef.current = isMate;
      if (mateArcCloseTimerRef.current !== null) {
        window.clearTimeout(mateArcCloseTimerRef.current);
        mateArcCloseTimerRef.current = null;
      }
      setMateArcsClosing(false);
      // Keep the edge-tuck latch when the second tap promotes the first arc
      // into the full radial; the open-size geometry may no longer be tucked.
      return;
    }
    if (!isMate || !wasMateFullOpenRef.current) return;
    mateClosingLevelRef.current = mateLastOpenLevelRef.current;
    wasMateFullOpenRef.current = false;
    setMateArcsClosing(true);
    mateArcCloseTimerRef.current = window.setTimeout(() => {
      setMateArcsClosing(false);
      setEdgeTuckExpanded(false);
      mateArcCloseTimerRef.current = null;
    }, animationMsRef.current);
    return () => {
      if (mateArcCloseTimerRef.current !== null) {
        window.clearTimeout(mateArcCloseTimerRef.current);
        mateArcCloseTimerRef.current = null;
      }
    };
  }, [isMate, open]);
  useEffect(() => () => {
    if (mateArcCloseTimerRef.current !== null) window.clearTimeout(mateArcCloseTimerRef.current);
  }, []);
  useEffect(() => () => {
    for (const arc of ['tool', 'fixed'] as const) {
      const timer = radialScrollPersistTimerRef.current[arc];
      if (timer !== null) window.clearTimeout(timer);
      radialScrollPersistTimerRef.current[arc] = null;
    }
  }, []);
  const [flyAnchor, setFlyAnchor] = useState<{ x: number; y: number } | null>(null);
  const [flyPosition, setFlyPosition] = useState<{ left: number; top: number; side: 'left' | 'right' | 'top' | 'bottom' } | null>(null);
  const radialToolSettings = ['pen', 'pencil', 'highlight', 'eraser', 'shape', 'color', 'width', 'quickColors'].includes(fly ?? '');
  const flyRef = useRef<HTMLDivElement>(null);
  const radialRingRef = useRef<HTMLDivElement>(null);
  const radialToolHalfRef = useRef<HTMLDivElement>(null);
  const radialSwipeRef = useRef<{
    pointerId: number; arc: 'tool' | 'fixed'; startX: number; lastX: number; startY: number; lastY: number;
    axis: 'horizontal' | 'vertical' | null; dragging: boolean;
  } | null>(null);
  const radialSwipeCleanupRef = useRef<(() => void) | null>(null);
  const [radialSwipeActive, setRadialSwipeActive] = useState(false);
  const radialSwipeResetTimerRef = useRef<number | null>(null);
  const radialScrollPersistTimerRef = useRef<{ tool: number | null; fixed: number | null }>({ tool: null, fixed: null });
  const beginRadialSwipe = () => {
    if (radialSwipeResetTimerRef.current !== null) window.clearTimeout(radialSwipeResetTimerRef.current);
    radialSwipeResetTimerRef.current = null;
    setRadialSwipeActive(true);
  };
  const endRadialSwipe = () => {
    if (radialSwipeResetTimerRef.current !== null) window.clearTimeout(radialSwipeResetTimerRef.current);
    radialSwipeResetTimerRef.current = window.setTimeout(() => {
      setRadialSwipeActive(false);
      radialSwipeResetTimerRef.current = null;
    }, 350);
  };
  const radialSuppressClickRef = useRef(false);
  const radialSuppressTimerRef = useRef<number | null>(null);
  const radialModeDragRef = useRef<{ pointerId: number; pointerType: string; startX: number; startY: number; dragging: boolean } | null>(null);
  const radialModeSuppressClickRef = useRef(false);
  const radialModeSuppressTimerRef = useRef<number | null>(null);
  const closedCenterGestureRef = useRef<{ pointerId: number; startX: number; startY: number; dragging: boolean } | null>(null);
  const radialCenterSuppressClickRef = useRef(false);
  const lastMateQuickColorTapRef = useRef<string | null>(null);
  const mateQuickColorEditSlotRef = useRef<number | null>(null);
  const radialPenHoverProps = (id: string) => ({
    'data-pen-hovered': penHoveredRadialItem === id ? 'true' : undefined,
    onPointerEnter: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'pen' && event.buttons === 0) setPenHoveredRadialItem(id);
    },
    onPointerMove: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'pen' && event.buttons === 0) setPenHoveredRadialItem(id);
      else if (event.pointerType === 'pen') setPenHoveredRadialItem(null);
    },
    onPointerLeave: () => setPenHoveredRadialItem((current) => current === id ? null : current),
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'pen') setPenHoveredRadialItem(null);
    },
  });
  const radialModeDragProps = (id: string) => {
    const hoverProps = radialPenHoverProps(id);
    const finish = (event: React.PointerEvent<HTMLButtonElement>) => {
      const gesture = radialModeDragRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      radialModeDragRef.current = null;
      if (!gesture.dragging) return;
      radialModeSuppressClickRef.current = true;
      if (radialModeSuppressTimerRef.current !== null) window.clearTimeout(radialModeSuppressTimerRef.current);
      radialModeSuppressTimerRef.current = window.setTimeout(() => {
        radialModeSuppressClickRef.current = false;
        radialModeSuppressTimerRef.current = null;
      }, 500);
      event.preventDefault();
      event.stopPropagation();
      onGripUp(event);
    };
    return {
      ...hoverProps,
      onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
        hoverProps.onPointerDown(event);
        if (p.presentation.locked || !shouldStartPointerDrag({
          pointerType: event.pointerType,
          button: event.button,
          buttons: event.buttons,
          isPrimary: event.isPrimary,
          allowNonPrimaryPen: allowWindowsPenFallback,
        })) return;
        radialModeDragRef.current = {
          pointerId: event.pointerId, pointerType: event.pointerType, startX: event.clientX, startY: event.clientY, dragging: false,
        };
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Device may not support capture. */ }
      },
      onPointerMove: (event: React.PointerEvent<HTMLButtonElement>) => {
        hoverProps.onPointerMove(event);
        const gesture = radialModeDragRef.current;
        if (!gesture || gesture.pointerId !== event.pointerId) return;
        // Same pen dead zone as the toolbar pan: tap jitter must not become a reorder drag.
        const dragThreshold = gesture.pointerType === 'pen' ? 12 : 5;
        let started = false;
        if (!gesture.dragging && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < dragThreshold) return;
        if (!gesture.dragging) {
          gesture.dragging = true;
          started = true;
          onGripDown({
            button: event.button,
            clientX: gesture.startX,
            clientY: gesture.startY,
            pointerId: event.pointerId,
            currentTarget: event.currentTarget,
          } as GripPointerStart);
        }
        event.preventDefault();
        event.stopPropagation();
        if (started) onGripMove(event);
      },
      onPointerUp: finish,
      onPointerCancel: finish,
      onClickCapture: (event: React.MouseEvent<HTMLButtonElement>) => {
        if (!radialModeSuppressClickRef.current) return;
        radialModeSuppressClickRef.current = false;
        if (radialModeSuppressTimerRef.current !== null) window.clearTimeout(radialModeSuppressTimerRef.current);
        radialModeSuppressTimerRef.current = null;
        event.preventDefault();
        event.stopPropagation();
      },
    };
  };
  useEffect(() => () => {
    if (radialModeSuppressTimerRef.current !== null) window.clearTimeout(radialModeSuppressTimerRef.current);
  }, []);
  const itemSize = p.presentation.size === 'small' ? 26 : p.presentation.size === 'large' ? 32 : 29;
  const mateIconSize = p.presentation.iconSizes.matepad;
  const radialVisualOpen = open || (isMate && mateArcsClosing);
  const radialGeometryOpen = open || (isMate && mateArcsClosing);
  if (isMate && open) mateLastOpenLevelRef.current = mateRadialLevel;
  const radialFlyoutVisible = open || (isMate && mateRadialLevel === 1);
  const radialMotionSuppressed = radialSwipeActive || Boolean(drag);
  const showRadialTooltip = !radialMotionSuppressed && (!isMate || radialTooltipPointerType === 'mouse');
  const isModern3D = isMate && p.presentation.radialIconStyle === 'modern3d';
  const isClassic = p.state.style === 'classic';
  const updateRadialTooltipPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (isMate) setRadialTooltipPointerType(event.pointerType === 'mouse' ? 'mouse' : 'other');
  };
  const radialIconVisual = (id: string, fallback: ReactNode, size: number, enabled = isMate): ReactNode => {
    if (!enabled || p.presentation.radialIconStyle !== 'modern3d') return fallback;
    if (id === 'shape-triangle' || id === 'shape-polygon') return fallback;
    if (!(id in RADIAL_MODERN_3D_ASSET_NAMES)
      && !['ballpoint', 'laser', 'laser-pen', 'marker', 'input-mode-write'].includes(id)) return fallback;
    const iconSize = Math.round(size * 1.75);
    return <span className="radial-modern-icon-frame" data-radial-icon-frame={id} style={{ width: iconSize, height: iconSize }}>
      <img
        src={floatingBar3DIconUrl(id)}
        alt=""
        aria-hidden="true"
        draggable={false}
        data-radial-modern-icon={id}
        className="radial-modern-3d-icon"
        onError={(event) => event.currentTarget.parentElement?.setAttribute('data-image-failed', 'true')}
        style={{ width: iconSize, height: iconSize, transform: radialModern3DIconIsMirrored(id) ? 'scaleX(-1)' : undefined }}
      />
      <span aria-hidden="true" className="radial-modern-icon-fallback">{fallback}</span>
    </span>;
  };
  const preferredOpenSize = isClassic
    ? p.presentation.classicRadialSize
    : isMate ? p.presentation.matepadRadialSize
    : p.presentation.size === 'small' ? 176 : p.presentation.size === 'large' ? 208 : 192;
  const openLimit = Math.max(144, Math.min(viewport.width - 24, viewport.height - 60));
  const openSize = Math.min(preferredOpenSize, openLimit);
  const mateCanvasViewportLimit = Math.max(0, Math.min(viewport.width - 16, viewport.height - 58));
  const mateSpacingFactor = p.presentation.matepadIconSpacing / 100;
  const closedSlotCount = Math.min(p.presentation.closedRadialItems.length, CLOSED_RADIAL_SLOTS);
  const closedMateOrbitRadius = closedRadialOrbitRadius(closedSlotCount, mateSpacingFactor);
  const closedMateBaseWidth = Math.max(70, 22 + closedMateOrbitRadius + 15);
  const closedMateBaseHeight = closedMateOrbitRadius * 2 + 24;
  const userClosedMateScale = p.presentation.matepadRadialClosedSize / 82;
  const closedMateFitScale = Math.min((viewport.width - 24) / closedMateBaseWidth, (viewport.height - 24) / closedMateBaseHeight);
  const closedMateScale = Math.max(0.5, Math.min(userClosedMateScale, closedMateFitScale));
  const baseOrbitRadius = Math.round(openSize * (isMate ? 0.31 : isClassic ? 0.24 : 0.42));
  /*
   * Keep the button diameters fixed while bringing the arcs closer together.
   * The remaining swipe window shows fewer entries on compact screens, and
   * continuous arc scrolling still reaches every saved tool.
   */
   const minNeighbourChord = isMate ? MATEPAD_TOOL_BUTTON_SIZE + 8 : itemSize + 8;
  const neighbourStepDegrees = 36 * Math.min(1, mateSpacingFactor);
  const orbitRadius = isMate
    ? Math.max(baseOrbitRadius, minNeighbourChord / (2 * Math.sin((Math.PI / 180) * neighbourStepDegrees / 2)))
    : baseOrbitRadius;
  const mateItemDiameter = MATEPAD_TOOL_HIT_SIZE;
  const mateToolArcAvailableRange = matepadToolArcAngleRange(mateArcLayout);
  const mateFixedArcAvailableRange = mateArcLayout === 'stacked'
    ? matepadToolArcAngleRange(mateArcLayout) : { start: -90, end: 90 };
  const mateArcEdgeClearance = mateArcLayout === 'opposed' ? mateItemDiameter / 2 + 2 : 0;
  const opposedArcTargetCount = Math.min(6, Math.max(
    p.presentation.matepadToolArcItems.filter((item) => item !== 'teacherTools' || p.canUseTeacherTools).length,
    p.presentation.matepadFixedArcItems.filter((item) => item !== 'teacherTools' || p.canUseTeacherTools).length,
  ));
  const opposedArcMaxRadius = Math.max(0, mateCanvasViewportLimit / 2 - (mateItemDiameter / 2 + 16));
  const opposedArcRadius = isMate && mateArcLayout === 'opposed'
    ? Math.min(opposedArcMaxRadius, Math.max(orbitRadius, matepadArcRadiusForVisibleCount(
      opposedArcTargetCount, mateToolArcAvailableRange, mateItemDiameter, 6, mateArcEdgeClearance,
      orbitRadius, opposedArcMaxRadius,
    )))
    : orbitRadius;
  const isStackedMateArc = isMate && mateArcLayout === 'stacked';
  const stackedGeometry = isStackedMateArc
    ? resolveMatepadStackedArcGeometry({
      baseOrbitRadius: orbitRadius,
      itemDiameter: mateItemDiameter,
      visibleClearance: 7,
      maximumCanvasSize: mateCanvasViewportLimit,
      toolOffset: { x: p.presentation.matepadToolArcOffsetX, y: p.presentation.matepadToolArcOffsetY },
      fixedOffset: { x: p.presentation.matepadFixedArcOffsetX, y: p.presentation.matepadFixedArcOffsetY },
    })
    : null;
  const mateToolArcOrbitRadius = stackedGeometry?.toolArcRadius ?? opposedArcRadius;
  const mateFixedArcOrbitRadius = stackedGeometry?.fixedArcRadius ?? opposedArcRadius;
  const mateToolArcOffsetX = stackedGeometry?.toolOffset.x ?? p.presentation.matepadToolArcOffsetX;
  const mateToolArcOffsetY = stackedGeometry?.toolOffset.y ?? p.presentation.matepadToolArcOffsetY;
  const mateFixedArcOffsetX = stackedGeometry?.fixedOffset.x ?? p.presentation.matepadFixedArcOffsetX;
  const mateFixedArcOffsetY = stackedGeometry?.fixedOffset.y ?? p.presentation.matepadFixedArcOffsetY;
  const radialCanvasSize = isStackedMateArc
    ? Math.min(mateCanvasViewportLimit, Math.max(openSize, stackedGeometry?.canvasSize ?? openSize))
    : isMate && mateArcLayout === 'opposed'
      ? Math.min(mateCanvasViewportLimit, Math.max(openSize, matepadRadialCanvasSize(opposedArcRadius, mateItemDiameter)))
      : openSize;
  const radialWidth = radialGeometryOpen ? radialCanvasSize : isMate ? Math.max(70, closedMateBaseWidth * closedMateScale) : 56;
  const radialHeight = radialGeometryOpen ? radialCanvasSize + 42 : isMate ? closedMateBaseHeight * closedMateScale : 56;
  const mateSecondArcVisible = isMate && (mateRadialLevel === 2
    || (mateArcsClosing && mateClosingLevelRef.current === 2));
  const closedMateRootWidth = Math.max(70, closedMateBaseWidth * closedMateScale);
  const closedMateRootHeight = closedMateBaseHeight * closedMateScale;
  const radialParent = rootRef.current?.offsetParent as HTMLElement | null;
  const radialParentRect = radialParent?.getBoundingClientRect();
  const radialRect = rootRef.current?.getBoundingClientRect();
  const radialCenterX = drag
    ? (radialParentRect?.left ?? 0) + drag.x + radialWidth / 2
    : radialRect
      ? radialRect.left + radialRect.width / 2
      : p.state.dock === 'left'
        ? (radialParentRect?.left ?? 0) + radialWidth / 2
        : p.state.dock === 'right'
          ? (radialParentRect?.left ?? 0) + (radialParent?.clientWidth ?? viewport.width) - radialWidth / 2
          : p.state.positioned || p.state.dock === 'float'
            ? (radialParentRect?.left ?? 0) + p.state.x + radialWidth / 2
            : viewport.width / 2;
  const mateFixedArcOnRight = !drag && isMate && p.state.dock === 'float' && p.state.positioned && p.state.matepadArcSide
    ? p.state.matepadArcSide === 'right'
    : radialCenterX <= viewport.width / 2;
  const mateToolArcSvgTransform = `translate(${mateToolArcOffsetX * 100 / radialCanvasSize} ${mateToolArcOffsetY * 100 / radialCanvasSize})`;
  const mateFixedArcSvgTransform = `translate(${mateFixedArcOffsetX * 100 / radialCanvasSize} ${mateFixedArcOffsetY * 100 / radialCanvasSize})`;
  const radialParentWidth = radialParent?.clientWidth ?? viewport.width;
  // Docked left/right radials sit at the screen edge by definition, so they tuck too (before, only a free-floating
  // radial did, and dropping it at the edge docked it, which made the tuck unreachable).
  const edgeTuckGeom = isMate && !drag && (p.state.dock === 'float' || p.state.dock === 'left' || p.state.dock === 'right' || (p.state.positioned && (p.state.dock === 'top' || p.state.dock === 'bottom')))
    ? radialEdgeTuck({
      left: p.state.dock === 'left' ? 8
        : p.state.dock === 'right' ? radialParentWidth - radialWidth - 8
        : Math.max(8, Math.min(p.state.x, radialParentWidth - radialWidth - 8)),
      width: radialWidth, parentWidth: radialParentWidth, arcOnRight: mateFixedArcOnRight,
    })
    : null;
  const edgeTuck = radialGeometryOpen ? null : edgeTuckGeom;
  const edgeTucked = edgeTuck !== null && !edgeTuckExpanded;
  const edgeRadialExpanded = isEdgeRadialExpanded(mateRadialLevel, edgeTuckExpanded);
  const edgeHandleAvoidanceActive = edgeTuck?.side === 'left'
    ? Boolean(p.edgeHandleAvoidance?.left)
    : edgeTuck?.side === 'right'
      ? Boolean(p.edgeHandleAvoidance?.right)
      : false;
  const edgeHandleNudgeActive = Boolean(edgeTuckGeom && !radialGeometryOpen && edgeHandleAvoidanceActive);
  useLayoutEffect(() => {
    if (!isMate || !edgeHandleNudgeActive || !edgeTuckGeom) {
      if (edgeHandleNudgeX !== 0) setEdgeHandleNudgeX(0);
      return;
    }
    const center = rootRef.current?.querySelector<HTMLElement>('[data-testid="button-radial-open"]');
    const handle = document.querySelector<HTMLElement>(`[data-testid="workspace-edge-handle-${edgeTuckGeom.side}"]`);
    const radialRect = center?.getBoundingClientRect();
    const handleRect = handle?.getBoundingClientRect();
    if (!radialRect || !handleRect) {
      if (edgeHandleNudgeX !== 0) setEdgeHandleNudgeX(0);
      return;
    }
    const containingBlock = rootRef.current?.offsetParent;
    const parent = containingBlock instanceof HTMLElement ? containingBlock : null;
    const parentRect = parent?.getBoundingClientRect();
    const viewportScaleX = parent && parent.offsetWidth > 0 && parentRect
      ? parentRect.width / parent.offsetWidth : 1;
    const viewportNudgeX = radialEdgeHandleNudge({
      side: edgeTuckGeom.side,
      radial: radialRect,
      handle: handleRect,
      currentNudgeX: edgeHandleNudgeX * viewportScaleX,
    });
    const localNudge = matepadRadialViewportDeltaToLocalOffset({
      deltaX: viewportNudgeX,
      deltaY: 0,
      parentLayoutWidth: parent?.offsetWidth ?? 0,
      parentLayoutHeight: parent?.offsetHeight ?? 0,
      parentRectWidth: parentRect?.width ?? 0,
      parentRectHeight: parentRect?.height ?? 0,
    }).x;
    if (Math.abs(localNudge - edgeHandleNudgeX) > 0.1) setEdgeHandleNudgeX(localNudge);
  }, [
    edgeHandleNudgeActive, edgeHandleNudgeX, edgeTuckGeom,
    isMate, radialHeight, radialWidth, rootRef, viewport,
  ]);
  const pinnedMateArcLevel = matepadPinnedArcLevel(p.presentation.matepadArcPinMode);
  useEffect(() => {
    if (!isMate || pinnedMateArcLevel === 0 || edgeTucked) return;
    setMateRadialLevel(pinnedMateArcLevel);
    setOpen(pinnedMateArcLevel > 0);
  }, [edgeTucked, isMate, p.presentation.matepadArcPinMode, pinnedMateArcLevel]);
  // Keep an edge-expanded radial open; its arcs face into the available viewport.
  useEffect(() => {
    if (open && edgeTuckGeom && !edgeRadialExpanded) close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag, edgeRadialExpanded, p.state.x, p.state.y, p.state.dock]);
  const mateFixedArcXDirection = mateFixedArcOnRight ? 1 : -1;
  const closedMateCenterX = mateFixedArcOnRight ? 22 : closedMateBaseWidth - 22;
  const closedMateCenterY = closedMateOrbitRadius + 10;
  const closedMateSurfaceOriginX = closedMateBaseWidth * (1 - closedMateScale) / 2;
  const closedMateSurfaceOriginY = closedMateBaseHeight * (1 - closedMateScale) / 2;
  const closedMateRenderedCenterX = closedMateSurfaceOriginX + closedMateCenterX * closedMateScale;
  const closedMateRenderedCenterY = closedMateSurfaceOriginY + closedMateCenterY * closedMateScale;
  const mateRadialDragMetrics: RadialDragMetrics = {
    openCenterX: radialCanvasSize / 2,
    openCenterY: radialCanvasSize / 2,
    closedCenterXIfArcOnRight: closedMateSurfaceOriginX + 22 * closedMateScale,
    closedCenterXIfArcOnLeft: closedMateSurfaceOriginX + (closedMateBaseWidth - 22) * closedMateScale,
    closedCenterY: closedMateRenderedCenterY,
  };
  const mateClosedDragMetrics: RadialDragMetrics = {
    openCenterX: closedMateRenderedCenterX,
    openCenterY: closedMateRenderedCenterY,
    closedCenterXIfArcOnRight: closedMateSurfaceOriginX + 22 * closedMateScale,
    closedCenterXIfArcOnLeft: closedMateSurfaceOriginX + (closedMateBaseWidth - 22) * closedMateScale,
    closedCenterY: closedMateRenderedCenterY,
  };
  const mateCenterAnchorTranslate = isMate && radialGeometryOpen ? (() => {
    const hasFixedPosition = Boolean(drag) || p.state.dock === 'float';
    const horizontalAnchor = hasFixedPosition || p.state.dock === 'left'
      || ((p.state.dock === 'top' || p.state.dock === 'bottom') && p.state.positioned)
      ? 'left' : p.state.dock === 'right' ? 'right' : 'center';
    const verticalAnchor = hasFixedPosition || p.state.dock === 'top'
      || ((p.state.dock === 'left' || p.state.dock === 'right') && p.state.positioned)
      ? 'top' : p.state.dock === 'bottom' ? 'bottom' : 'center';
    const offset = matepadRadialCenterAnchorOffset({
      canvasSize: radialCanvasSize,
      openRootHeight: radialHeight,
      closedRootWidth: closedMateRootWidth,
      closedRootHeight: closedMateRootHeight,
      closedSurfaceWidth: closedMateBaseWidth,
      closedSurfaceHeight: closedMateBaseHeight,
      closedScale: closedMateScale,
      closedCenterX: closedMateCenterX,
      closedCenterY: closedMateCenterY,
      horizontalSide: horizontalAnchor,
      verticalSide: verticalAnchor,
    });
    return `${offset.x}px ${offset.y}px`;
  })() : undefined;
  useLayoutEffect(() => {
    if (!isMate || !mateCenterScreenAnchor || drag || mateCenterCorrectionAppliedRef.current) return;
    const center = rootRef.current?.querySelector<HTMLElement>(
      '[data-testid="button-radial-open"], [data-testid="button-radial-close"]',
    );
    const rect = center?.getBoundingClientRect();
    if (!rect) return;
    const dx = mateCenterScreenAnchor.x - (rect.left + rect.width / 2);
    const dy = mateCenterScreenAnchor.y - (rect.top + rect.height / 2);
    if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1) return;
    const containingBlock = rootRef.current?.offsetParent;
    const parent = containingBlock instanceof HTMLElement ? containingBlock : null;
    const parentRect = parent?.getBoundingClientRect();
    const localDelta = matepadRadialViewportDeltaToLocalOffset({
      deltaX: dx,
      deltaY: dy,
      parentLayoutWidth: parent?.offsetWidth ?? 0,
      parentLayoutHeight: parent?.offsetHeight ?? 0,
      parentRectWidth: parentRect?.width ?? 0,
      parentRectHeight: parentRect?.height ?? 0,
    });
    // At a viewport edge, clamping can make some of this correction impossible.
    // Apply one measured correction per captured anchor instead of feeding the
    // remaining delta back into another layout update indefinitely. The measured
    // delta is in viewport pixels, so convert it before applying CSS translate
    // inside a scaled or zoomed positioned ancestor.
    mateCenterCorrectionAppliedRef.current = true;
    setMateCenterCorrection((current) => ({ x: current.x + localDelta.x, y: current.y + localDelta.y }));
  }, [
    drag, isMate, mateCenterAnchorTranslate, mateCenterCorrection.x, mateCenterCorrection.y,
    mateCenterScreenAnchor, radialCanvasSize, radialGeometryOpen, radialHeight, radialWidth, rootRef,
  ]);
  const closedRadialPosition = (index: number, count: number) => {
    const angle = (count === 1 ? 0 : -68 + (136 * index) / (count - 1)) * Math.PI / 180;
    return {
      left: closedMateCenterX + Math.cos(angle) * closedMateOrbitRadius * mateFixedArcXDirection,
      top: closedMateCenterY + Math.sin(angle) * closedMateOrbitRadius,
    };
  };
  const closedMaxScroll = Math.max(0, p.presentation.closedRadialItems.length - CLOSED_RADIAL_SLOTS);
  closedMaxScrollRef.current = closedMaxScroll;
  /*
   * Coalesce the first half's drag into one state update per frame, the same
   * way the tool half does it. Updating state on every pointermove made this
   * half step and lag behind the finger.
   */
  const scheduleClosedScroll = (delta: number) => {
    closedPendingScroll.current += delta;
    if (closedScrollFrame.current !== null) return;
    closedScrollFrame.current = window.requestAnimationFrame(() => {
      closedScrollFrame.current = null;
      const pendingDelta = closedPendingScroll.current;
      closedPendingScroll.current = 0;
      if (!pendingDelta) return;
      setClosedScrollOffset((current) => Math.max(0, Math.min(closedMaxScrollRef.current, current + pendingDelta)));
    });
  };
  const normalizedClosedScrollOffset = Math.max(0, Math.min(closedScrollOffset, closedMaxScroll));
  const closedFirstIndex = Math.floor(normalizedClosedScrollOffset);
  const closedScrollFraction = normalizedClosedScrollOffset - closedFirstIndex;
  const closedVisibleItems = p.presentation.closedRadialItems.slice(
    closedFirstIndex, closedFirstIndex + CLOSED_RADIAL_SLOTS + (closedMaxScroll > 0 ? 1 : 0),
  );
  // Swipe along the collapsed half circle (also starting on an icon) to bring the remaining icons in.
  const onClosedArcPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (closedMaxScroll <= 0 || event.button > 0 || !event.isPrimary) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('[data-testid="button-radial-open"], [data-testid="button-radial-grip-closed"]')) return;
    closedSwipeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastY: event.clientY,
      dragging: false,
      startsOnButton: Boolean(target?.closest('button')),
    };
    const onMove = (e: globalThis.PointerEvent) => {
      const st = closedSwipeRef.current;
      if (!st || st.pointerId !== e.pointerId) return;
      if (!st.dragging && Math.hypot(e.clientX - st.startX, e.clientY - st.startY) >= radialSwipeStartThreshold({
        pointerType: e.pointerType,
        startsOnButton: st.startsOnButton,
        fallbackThreshold: 12,
        androidTouch: p.androidRuntime,
      })) {
        st.dragging = true;
        beginRadialSwipe();
      }
      if (!st.dragging) return;
      e.preventDefault();
      const dy = e.clientY - st.lastY;
      st.lastY = e.clientY;
       scheduleClosedScroll(closedRadialDragDelta(dy));
    };
    const finish = (e: globalThis.PointerEvent) => {
      const st = closedSwipeRef.current;
      if (!st || st.pointerId !== e.pointerId) return;
      closedSwipeRef.current = null;
      if (st.dragging) {
        closedSuppressClickRef.current = true;
        window.setTimeout(() => { closedSuppressClickRef.current = false; }, 400);
        endRadialSwipe();
      }
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', finish, true);
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', finish, true);
  };
  const onClosedArcClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!closedSuppressClickRef.current) return;
    closedSuppressClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };
  const activeRadialColor = p.tool === 'pen' || p.tool === 'pencil' ? p.penColor : p.color;
  const isShape = SHAPES.includes(p.tool as ShapeTool);
  const CenterToolIcon = isShape
    ? SHAPE_META[p.tool as ShapeTool].icon
    : p.tool === 'pen' || p.tool === 'pencil' ? BRUSH_META[p.brush].icon : TOOL_META[p.tool as ToolbarItem].icon;
  const centerToolTint = radialIconTint(p.tool, p.presentation.theme);
  const centerToolIconId = isShape ? `shape-${p.shape}`
    : p.tool === 'pen' || p.tool === 'pencil' ? drawingTipIconId(p.brush) : p.tool;
  const centerToolLabel = isShape
    ? t(SHAPE_META[p.tool as ShapeTool].ar, SHAPE_META[p.tool as ShapeTool].en)
    : p.tool === 'pen' || p.tool === 'pencil' ? t(BRUSH_META[p.brush].ar, BRUSH_META[p.brush].en)
      : t(TOOL_META[p.tool as ToolbarItem].ar, TOOL_META[p.tool as ToolbarItem].en);
  const centerToolArtwork = radialIconVisual(centerToolIconId,
    <CenterToolIcon aria-hidden="true" className={cn('size-4', isModern3D && 'size-5')} style={{ color: centerToolTint }} />,
    isModern3D ? 13 : 16);
  const radialToolSample = isModern3D && (p.tool === 'pen' || p.tool === 'pencil')
    ? <span
      data-testid="radial-current-tool-sample"
      aria-hidden="true"
      className="radial-current-tool-sample absolute"
      style={{
        backgroundColor: activeRadialColor,
        height: `${Number.isFinite(p.preciseWidth) ? Math.max(1.5, Math.min(3.5, p.preciseWidth)) : 2}px`,
      }}
    />
    : null;
  const triggerRadialRipple = (level: 1 | 2) => {
    if (animationMs <= 0 || p.presentation.matepadArcOpenAnimation !== 'ripple') return;
    setRadialRippleLevel(level);
    setRadialRippleKey((current) => current + 1);
  };
  const close = useCallback(() => {
    if (isMate && open) captureMateCenterAnchor();
    mateQuickColorEditSlotRef.current = null;
    setRadialRippleLevel(null);
    setMateRadialLevel(0);
    if (!isMate || !open) setEdgeTuckExpanded(false);
    setOpen(false);
    setFly(null);
    setFlyAnchor(null);
    setFlyPosition(null);
  }, [captureMateCenterAnchor, isMate, open, setFly]);
  const openMateFull = () => {
    if (!open) captureMateCenterAnchor();
    if (!open) triggerRadialRipple(2);
    setMateRadialLevel(2);
    setOpen(true);
  };
  const onRadialCenterPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (p.presentation.locked || event.button > 0) return;
    closedCenterGestureRef.current = {
      pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, dragging: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onRadialCenterPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const gesture = closedCenterGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    // Tucked at the edge: pulling the centre icon out of the edge reveals the first half of the circle.
    if (edgeTucked && edgeTuck && !gesture.dragging) {
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      const outward = edgeTuck.side === 'left' ? dx : -dx;
      // Must stay below the 7px drag threshold below, or the grip drag wins and the reveal never fires.
      if (outward >= 5 && outward > Math.abs(dy)) {
        captureMateCenterAnchor(event.currentTarget);
        closedCenterGestureRef.current = null;
        beginRadialSwipe();
        endRadialSwipe();
        setEdgeTuckExpanded(true);
        radialCenterSuppressClickRef.current = true;
        if (radialSuppressTimerRef.current !== null) window.clearTimeout(radialSuppressTimerRef.current);
        radialSuppressTimerRef.current = window.setTimeout(() => {
          radialCenterSuppressClickRef.current = false;
          radialSuppressTimerRef.current = null;
        }, 500);
        return;
      }
    }
    let started = false;
    if (!gesture.dragging && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) >= 7) {
      gesture.dragging = true;
      started = true;
      clearMateCenterAnchor();
      onGripDown({
        button: 0, pointerId: gesture.pointerId, clientX: gesture.startX, clientY: gesture.startY,
        currentTarget: event.currentTarget,
        radialDragMetrics: isMate ? (open ? mateRadialDragMetrics : mateClosedDragMetrics) : undefined,
      });
    }
    if (gesture.dragging) {
      event.preventDefault();
      event.stopPropagation();
      if (started) onGripMove(event);
    }
  };
  const onRadialCenterPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const gesture = closedCenterGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    closedCenterGestureRef.current = null;
    if (!gesture.dragging) return;
    radialCenterSuppressClickRef.current = true;
    if (radialSuppressTimerRef.current !== null) window.clearTimeout(radialSuppressTimerRef.current);
    radialSuppressTimerRef.current = window.setTimeout(() => {
      radialCenterSuppressClickRef.current = false;
      radialSuppressTimerRef.current = null;
    }, 500);
  };
  const onRadialCenterClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (radialCenterSuppressClickRef.current) {
      radialCenterSuppressClickRef.current = false;
      if (radialSuppressTimerRef.current !== null) {
        window.clearTimeout(radialSuppressTimerRef.current);
        radialSuppressTimerRef.current = null;
      }
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    captureMateCenterAnchor(event.currentTarget);
    // A radial docked at the screen edge first unfolds; the centered MatePad radial
    // keeps its three-step open cycle.
    if (edgeTucked) {
      event.preventDefault();
      triggerRadialRipple(1);
      setEdgeTuckExpanded(true);
      setMateRadialLevel(1);
      return;
    }
    if (isMate) {
      const nextLevel = mateRadialLevel === 0 && pinnedMateArcLevel > 0
        ? pinnedMateArcLevel : nextRadialOpenLevel(mateRadialLevel);
      if (nextLevel === 0) {
        setRadialRippleLevel(null);
        close();
      }
      else {
        if (nextLevel === 1 || nextLevel === 2) {
          if (nextLevel > mateRadialLevel) triggerRadialRipple(nextLevel);
        }
        setMateRadialLevel(nextLevel);
        // Keep the first arc on its full-size geometry while the second one is
        // added. Only level zero is compact; level one and two share the same
        // center, orbit, and item positions.
        setOpen(nextLevel > 0 && (nextLevel === 2 || !edgeTuckExpanded));
      }
      return;
    }
    if (open) close();
    else setOpen(true);
  };
  useLayoutEffect(() => {
    if (!isMate || mateRadialLevel === 0 || drag || edgeRadialExpanded) return;
    const center = rootRef.current?.querySelector<HTMLElement>(
      '[data-testid="button-radial-open"], [data-testid="button-radial-close"]',
    );
    const rect = center?.getBoundingClientRect();
    if (rect && radialNearScreenEdge(rect, viewport)) close();
  }, [close, drag, edgeRadialExpanded, isMate, mateRadialLevel, open, p.state.dock, p.state.positioned, p.state.x, p.state.y, rootRef, viewport]);
  const closeAfterSelection = () => {
    if (!p.presentation.autoClose) return;
    if (!isMate || pinnedMateArcLevel === 0) {
      close();
      return;
    }
    mateQuickColorEditSlotRef.current = null;
    setMateRadialLevel(pinnedMateArcLevel);
    setEdgeTuckExpanded(false);
    setOpen(pinnedMateArcLevel > 0);
    setFly(null);
    setFlyAnchor(null);
    setFlyPosition(null);
  };
  const choose = (tool: ToolbarItem) => {
    if (tool === 'teacherTools') p.onTeacherTools();
    else p.onTool(tool === 'shapes' ? p.shape : tool);
    closeAfterSelection();
  };
  const toggleFly = (value: Fly, event: React.MouseEvent<HTMLButtonElement>) => {
    if (fly === value) {
      setFly(null);
      setFlyAnchor(null);
      setFlyPosition(null);
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    setFlyAnchor({ x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 });
    setFlyPosition(null);
    setFly(value);
  };
  const setLevelClose = (level: number) => { p.onLevel(level); if (p.presentation.autoClose) close(); };
  useEffect(() => {
    const onResize = () => {
      clearMateCenterAnchor();
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clearMateCenterAnchor]);
  useEffect(() => {
    if (fly !== 'color') mateQuickColorEditSlotRef.current = null;
  }, [fly]);
  useEffect(() => () => {
    radialSwipeCleanupRef.current?.();
    if (radialSuppressTimerRef.current !== null) window.clearTimeout(radialSuppressTimerRef.current);
    if (radialSwipeResetTimerRef.current !== null) window.clearTimeout(radialSwipeResetTimerRef.current);
  }, []);
  useLayoutEffect(() => {
    if (!radialFlyoutVisible || !fly || !flyRef.current) return;
    const menu = flyRef.current.getBoundingClientRect();
    const toolbar = rootRef.current?.getBoundingClientRect();
    if (!toolbar || (!radialToolSettings && !flyAnchor)) return;
    const gap = 12;
    const margin = 8;
    let nextPosition: { left: number; top: number; side: 'left' | 'right' | 'top' | 'bottom' };
    if (radialToolSettings) {
      nextPosition = radialToolSettingsPosition({
        radial: toolbar,
        panelWidth: menu.width,
        panelHeight: menu.height,
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        gap,
        margin,
      });
    } else {
      const roomRight = viewport.width - toolbar.right - margin;
      const roomLeft = toolbar.left - margin;
      let side: 'left' | 'right' | 'top' | 'bottom';
      let screenLeft: number;
      let screenTop: number;
      const canPlaceRight = roomRight >= menu.width + gap;
      const canPlaceLeft = roomLeft >= menu.width + gap;
      if (canPlaceRight || canPlaceLeft) {
        const placeRight = canPlaceRight && (!canPlaceLeft || roomRight >= roomLeft);
        side = placeRight ? 'right' : 'left';
        screenLeft = placeRight ? toolbar.right + gap : toolbar.left - menu.width - gap;
        screenTop = flyAnchor!.y - menu.height / 2;
      } else {
        const roomAbove = toolbar.top - margin;
        const roomBelow = viewport.height - toolbar.bottom - margin;
        side = roomBelow >= roomAbove ? 'bottom' : 'top';
        screenLeft = flyAnchor!.x - menu.width / 2;
        screenTop = side === 'bottom' ? toolbar.bottom + gap : toolbar.top - menu.height - gap;
      }
      nextPosition = {
        left: Math.max(margin, Math.min(screenLeft, viewport.width - menu.width - margin)),
        top: Math.max(margin, Math.min(screenTop, viewport.height - menu.height - margin)),
        side,
      };
    }
    setFlyPosition((current) => current
      && current.left === nextPosition.left
      && current.top === nextPosition.top
      && current.side === nextPosition.side
      ? current
      : nextPosition);
  }, [
    radialFlyoutVisible, fly, flyAnchor, radialToolSettings, viewport,
    rootRef.current?.getBoundingClientRect().left,
    rootRef.current?.getBoundingClientRect().top,
    rootRef.current?.getBoundingClientRect().right,
    rootRef.current?.getBoundingClientRect().bottom,
    flyRef.current?.getBoundingClientRect().width,
    flyRef.current?.getBoundingClientRect().height,
  ]);
  type RadialEntry = {
    id: string; label: string; icon: ToolbarIconComponent; active?: boolean;
    option?: Fly; testId: string; disabled?: boolean; onClick: () => void; separator?: boolean;
    quickColorIndex?: number; quickColorOpacity?: number; customIcon?: ReactNode;
    controlAction?: (event: React.MouseEvent<HTMLButtonElement>) => void; keepOpen?: boolean;
  };
  const radialAppActionEntry = (tool: RadialToolItem): RadialEntry => {
    const meta = RADIAL_TOOL_CATALOG.find((item) => item.id === tool)!;
    const entry: RadialEntry = {
      id: tool, label: t(meta.labelAr, meta.labelEn), icon: meta.icon,
      testId: tool === 'previous-page' ? 'radial-previous-pdf-page'
        : tool === 'next-page' ? 'radial-next-pdf-page' : `radial-tool-${tool}`,
      onClick: () => {},
    };
    if (RADIAL_MAIN_ACTION_IDS.includes(tool as RadialMainAction)) {
      const action = tool as RadialMainAction;
      entry.onClick = () => p.onMainToolbarAction(action);
      entry.disabled = action === 'insert-image' && p.imageInsertBusy;
      entry.active = tool === 'whiteboard' ? p.whiteboardOpen
        : tool === 'calculator' ? p.calculatorOpen
          : tool === 'files' ? p.filesOpen
            : tool === 'fullscreen' ? p.fullscreen : false;
      return entry;
    }
    switch (tool as RadialUtilityAction) {
      case 'previous-page':
        entry.disabled = p.currentPage <= 1;
        entry.onClick = p.onPrevPage;
        break;
      case 'next-page':
        entry.disabled = p.currentPage >= p.totalPages;
        entry.onClick = p.onNextPage;
        break;
      case 'previous-tool':
        entry.onClick = p.onTogglePreviousTool;
        break;
      case 'undo':
        entry.disabled = !p.canUndo;
        entry.onClick = p.onUndo;
        break;
      case 'redo':
        entry.disabled = !p.canRedo;
        entry.onClick = p.onRedo;
        break;
      case 'zoom-in':
        entry.disabled = p.zoomLocked;
        entry.onClick = p.onZoomIn;
        break;
      case 'zoom-out':
        entry.disabled = p.zoomLocked;
        entry.onClick = p.onZoomOut;
        break;
      case 'fit-width':
        entry.disabled = p.zoomLocked;
        entry.active = p.fitMode === 'width';
        entry.onClick = p.onFitWidth;
        break;
      case 'fit-page':
        entry.disabled = p.zoomLocked;
        entry.active = p.fitMode === 'page';
        entry.onClick = p.onFitPage;
        break;
      case 'zoom-lock':
        entry.icon = p.zoomLocked ? Unlock : Lock;
        entry.active = p.zoomLocked;
        entry.onClick = p.onToggleZoomLock;
        break;
      case 'geometry-tools':
        entry.active = p.geometryToolsActive;
        entry.disabled = !p.canUseGeometryTools;
        entry.onClick = p.onToggleGeometryTools;
        break;
      case 'clear-page':
        entry.disabled = !p.canClear;
        entry.onClick = p.onClear;
        break;
      case 'delete-selection':
        entry.disabled = !p.selCount;
        entry.onClick = p.onDelete;
        break;
      case 'clear-laser-dot':
        entry.label = t(p.dotVisible ? 'إخفاء نقطة مؤشر العرض' : 'إظهار نقطة مؤشر العرض',
          p.dotVisible ? 'Hide presenter dot' : 'Show presenter dot');
        entry.active = p.dotVisible;
        entry.onClick = p.onToggleDot;
        break;
      case 'toggle-toolbar':
        entry.onClick = p.onHideToolbar;
        break;
    }
    return entry;
  };
  const toolEntry = (tool: RadialToolItem): RadialEntry => {
    if (tool === 'laser') {
      return {
        id: 'laser', label: t('مؤشر الليزر', 'Laser pointer'), icon: Crosshair,
        active: p.presenterOn, option: 'pointer', testId: 'radial-tool-laser', onClick: p.onTogglePresenter,
      };
    }
    if (tool === 'teacherTools') {
      return {
        id: 'teacher-tools', label: t(TOOL_META.teacherTools.ar, TOOL_META.teacherTools.en),
        icon: TOOL_META.teacherTools.icon, active: p.teacherToolsActive,
        testId: 'radial-tool-teacher-tools', onClick: () => choose('teacherTools'),
      };
    }
    if (tool === 'shapes') {
      return {
        id: 'shapes', label: t(TOOL_META.shapes.ar, TOOL_META.shapes.en), icon: TOOL_META.shapes.icon,
        active: isShape, option: 'shape', testId: 'radial-tool-shapes',
        onClick: () => choose('shapes'),
      };
    }
    if (!TOOLBAR_ITEMS.includes(tool as ToolbarItem)) return radialAppActionEntry(tool);
    const toolItem = tool as ToolbarItem;
    const item = TOOL_META[toolItem];
    const option: Fly = toolItem === 'pen' ? 'pen' : toolItem === 'pencil' ? 'pencil' : toolItem === 'highlight' ? 'highlight'
      : toolItem === 'eraser' ? 'eraser' : toolItem === 'text' ? 'width' : null;
    return {
      id: toolItem, label: t(item.ar, item.en), icon: item.icon, active: p.tool === toolItem,
      option, testId: `radial-tool-${toolItem}`, onClick: () => choose(toolItem),
    };
  };
  const radialSeparatorEntry = (id: RadialSeparator): RadialEntry => ({
    id, label: t('فاصل', 'Separator'), icon: Minus, testId: `radial-${id}`, separator: true, onClick: () => {},
  });
  const mateFixedControls: Array<{
    id: MatepadArcControlItem; label: string; icon: ReactNode;
    action: (event?: React.MouseEvent<HTMLButtonElement>) => void; active: boolean;
  }> = [
    {
      id: 'quick-colors-edit', label: t('تعديل الألوان السريعة', 'Edit quick colors'),
      icon: radialIconVisual('quick-colors-edit',
        <Pencil className="size-3.5" style={{ color: radialIconTint('pen', p.presentation.theme, true), strokeWidth: 2.6 }} />, 14),
      action: (event) => event && toggleFly('quickColors', event), active: fly === 'quickColors',
    },
    {
      id: 'input-mode',
      label: t(p.inputMode === 'write' ? 'وضع الكتابة، اضغط للتبديل إلى السحب' : 'وضع السحب، اضغط للتبديل إلى الكتابة',
        p.inputMode === 'write' ? 'WRITE mode, click to switch to SCROLL' : 'SCROLL mode, click to switch to WRITE'),
      icon: radialIconVisual(p.inputMode === 'write' ? 'input-mode-write' : 'input-mode-scroll',
        p.inputMode === 'write'
          ? <AnnotationPenIcon className="size-4" style={{ color: '#ffffff', strokeWidth: 2.8, opacity: 1 }} />
          : <Hand className="size-4" style={{ color: '#174e63', strokeWidth: 2.8, opacity: 1 }} />, 16),
      action: () => p.onInputMode(p.inputMode === 'write' ? 'scroll' : 'write'), active: false,
    },
    {
      id: 'tool-arc-toggle', label: t(mateToolArcVisible ? 'إخفاء قوس الأدوات' : 'إظهار قوس الأدوات',
        mateToolArcVisible ? 'Hide tool arc' : 'Show tool arc'),
      icon: radialIconVisual(mateToolArcVisible ? 'tool-arc-hidden' : 'tool-arc-visible',
        mateToolArcVisible
          ? <EyeOff className="size-3.5" style={{ color: radialIconTint('teacher-tools', p.presentation.theme, true), strokeWidth: 2.6 }} />
          : <Eye className="size-3.5" style={{ color: radialIconTint('teacher-tools', p.presentation.theme, true), strokeWidth: 2.6 }} />, 14),
      action: () => setMateToolArcVisible((visible) => !visible), active: false,
    },
    {
      id: 'utility-menu', label: t('أدوات إضافية', 'More toolbar actions'),
      icon: radialIconVisual('more', <MoreHorizontal className="size-5" style={{ strokeWidth: 2.7 }} />, 20),
      action: (event) => event && toggleFly('utility', event), active: fly === 'utility',
    },
  ];
  const matepadArcControlEntry = (id: MatepadArcControlItem): RadialEntry => {
    const colorSlot = id.startsWith('quick-color-') ? Number(id.slice(-1)) - 1 : -1;
    if (colorSlot >= 0 && colorSlot < p.quickColors.length) {
      const color = p.quickColors[colorSlot]!;
      return {
        id, label: t(`اللون السريع ${colorSlot + 1}`, `Quick color ${colorSlot + 1}`), icon: Circle,
        active: activeRadialColor.toLowerCase() === color.toLowerCase(),
        testId: `radial-fixed-color-${colorSlot + 1}`, onClick: () => {},
        controlAction: (event) => applyMateQuickColor(color, p.quickColorOpacities[colorSlot] ?? undefined, event, colorSlot),
        quickColorIndex: colorSlot, quickColorOpacity: p.quickColorOpacities[colorSlot] === null
          ? 1 : (p.quickColorOpacities[colorSlot] ?? 100) / 100, keepOpen: true,
      };
    }
    const control = mateFixedControls.find((item) => item.id === id);
    if (!control) return { id, label: id, icon: CircleDot, testId: `radial-${id}`, onClick: () => {} };
    const controlMeta = MATEPAD_ARC_CONTROL_CATALOG.find((item) => item.id === id)!;
    const Icon = controlMeta.icon;
    return {
      id, label: control.label, icon: Icon,
      active: id === 'input-mode' ? p.inputMode === 'write'
        : id === 'tool-arc-toggle' ? mateToolArcVisible : control.active,
      testId: id === 'tool-arc-toggle' ? 'radial-tool-arc-toggle' : `radial-${id}`,
      customIcon: control.icon,
      onClick: () => {},
      controlAction: (event) => control.action(event),
      keepOpen: true,
    };
  };
  const matepadArcEntry = (id: MatepadArcItem): RadialEntry => {
    if ((MATEPAD_ARC_CONTROL_IDS as string[]).includes(id)) {
      return matepadArcControlEntry(id as MatepadArcControlItem);
    }
    if (id.startsWith('shape-')) {
      const shape = id.slice('shape-'.length) as ShapeTool;
      const meta = SHAPE_META[shape];
      return {
        id, label: t(meta.ar, meta.en), icon: meta.icon, active: p.shape === shape && isShape,
        testId: `radial-${id}`,
        onClick: () => { p.onShape(shape); p.onTool(shape); closeAfterSelection(); },
      };
    }
    return toolEntry(id as RadialToolItem);
  };
  const mainEntriesWithSeparators: RadialEntry[] = p.presentation.radialOrder.flatMap((item) => {
    if (RADIAL_SEPARATORS.includes(item as RadialSeparator)) return [radialSeparatorEntry(item as RadialSeparator)];
    if (!p.presentation.radialTools.includes(item as RadialToolItem)
      || (!p.canUseTeacherTools && item === 'teacherTools')) return [];
    return [toolEntry(item as RadialToolItem)];
  });
  const hiddenRadialTools = p.presentation.radialOrder
    .filter((item): item is RadialToolItem => !RADIAL_SEPARATORS.includes(item as RadialSeparator))
    .filter((tool) => !p.presentation.radialTools.includes(tool) && tool !== 'shapes'
      && (tool !== 'teacherTools' || p.canUseTeacherTools));
  const hiddenToolEntries: RadialEntry[] = hiddenRadialTools
    .filter((tool) => ['select', 'pen', 'highlight', 'eraser', 'text'].includes(tool))
    .map(toolEntry);
  const hiddenAppEntries: RadialEntry[] = hiddenRadialTools
    .filter((tool) => !['select', 'pen', 'highlight', 'eraser', 'text'].includes(tool))
    .map(toolEntry);
  const shapeEntries: RadialEntry[] = [
    ...hiddenToolEntries,
    ...(['line', 'arrow', 'curved-arrow', 'rect', 'ellipse', 'circle', 'angle', 'triangle', 'polygon'] as const).map((shape) => ({
      id: `shape-${shape}`, label: t(SHAPE_META[shape].ar, SHAPE_META[shape].en),
      icon: SHAPE_META[shape].icon, active: p.shape === shape && isShape,
      testId: `radial-shape-${shape}`,
      onClick: () => { p.onShape(shape); p.onTool(shape); closeAfterSelection(); },
    })),
  ];
  const utilityEntries: RadialEntry[] = [
    ...hiddenAppEntries,
  ];
  const mateToolEntries = p.presentation.matepadToolArcItems
    .filter((item) => item !== 'teacherTools' || p.canUseTeacherTools)
    .map(matepadArcEntry);
  const mateFixedEntries = p.presentation.matepadFixedArcItems
    .filter((item) => item !== 'teacherTools' || p.canUseTeacherTools)
    .map(matepadArcEntry);
  const mateToolVisibleLayout = matepadArcVisibleLayout(
    mateToolEntries.length, mateToolArcOrbitRadius, mateToolArcAvailableRange, MATEPAD_TOOL_HIT_SIZE, 6,
    mateArcEdgeClearance,
  );
  const mateFixedVisibleLayout = matepadArcVisibleLayout(
    mateFixedEntries.length, mateFixedArcOrbitRadius, mateFixedArcAvailableRange, MATEPAD_TOOL_HIT_SIZE, 6,
    mateArcEdgeClearance,
  );
  const mateToolArcRange = mateToolVisibleLayout.range;
  const mateToolArcStart = mateToolArcRange.start;
  const mateToolArcEnd = mateToolArcRange.end;
  const mateFixedArcRange = mateFixedVisibleLayout.range;
  const mateArcRange = (arc: 'tool' | 'fixed') => arc === 'tool' ? mateToolArcRange : mateFixedArcRange;
  const mateSwipeItemExtent = (isMate ? MATEPAD_TOOL_HIT_SIZE + 8 : Math.max(36, itemSize + 12)) * mateSpacingFactor;
  const visibleCountForArc = (items: RadialEntry[], radius: number, range: { start: number; end: number }) => {
    if (items.length === 0) return 0;
    const arcLength = radius * (Math.abs(range.end - range.start) * Math.PI / 180);
    return Math.min(items.length, Math.max(1, Math.floor(arcLength / mateSwipeItemExtent) + 1));
  };
  const mateToolVisibleCount = isMate
    ? mateToolVisibleLayout.visibleCount : visibleCountForArc(mateToolEntries, mateToolArcOrbitRadius, mateToolArcAvailableRange);
  const mateFixedVisibleCount = isMate
    ? mateFixedVisibleLayout.visibleCount : visibleCountForArc(mateFixedEntries, mateFixedArcOrbitRadius, mateFixedArcAvailableRange);
  const mateToolArcPath = matepadArcPathForRange(
    mateToolArcOrbitRadius, radialCanvasSize, mateFixedArcXDirection as 1 | -1, mateToolArcRange,
  );
  const mateFixedArcPath = matepadArcPathForRange(
    mateFixedArcOrbitRadius, radialCanvasSize, mateFixedArcXDirection as 1 | -1, mateFixedArcRange,
  );
  const mateToolMaxScroll = Math.max(0, mateToolEntries.length - mateToolVisibleCount);
  const mateFixedMaxScroll = Math.max(0, mateFixedEntries.length - mateFixedVisibleCount);
  mateArcMaxScrollRef.current = { tool: mateToolMaxScroll, fixed: mateFixedMaxScroll };
  useEffect(() => {
    const toolOffset = Math.max(0, Math.min(mateToolMaxScroll, p.presentation.matepadToolArcScrollOffset));
    const fixedOffset = Math.max(0, Math.min(mateFixedMaxScroll, p.presentation.matepadFixedArcScrollOffset));
    mateArcScrollOffsetsRef.current = { tool: toolOffset, fixed: fixedOffset };
    setMateToolScrollOffset(toolOffset);
    setMateFixedScrollOffset(fixedOffset);
  }, [mateToolMaxScroll, mateFixedMaxScroll, p.presentation.matepadToolArcScrollOffset, p.presentation.matepadFixedArcScrollOffset]);
  const scheduleMateArcScroll = (arc: 'tool' | 'fixed', delta: number) => {
    mateArcPendingScrollRef.current[arc] += delta;
    if (mateArcScrollFramesRef.current[arc] !== null) return;
    mateArcScrollFramesRef.current[arc] = window.requestAnimationFrame(() => {
      mateArcScrollFramesRef.current[arc] = null;
      const pendingDelta = mateArcPendingScrollRef.current[arc];
      mateArcPendingScrollRef.current[arc] = 0;
      if (!pendingDelta) return;
      const nextOffset = Math.max(0, Math.min(
        mateArcMaxScrollRef.current[arc],
        mateArcScrollOffsetsRef.current[arc] + pendingDelta,
      ));
      mateArcScrollOffsetsRef.current[arc] = nextOffset;
      if (arc === 'tool') setMateToolScrollOffset(nextOffset);
      else setMateFixedScrollOffset(nextOffset);
    });
  };
  const flushAndSaveMateArcScroll = (arc: 'tool' | 'fixed') => {
    const frame = mateArcScrollFramesRef.current[arc];
    if (frame !== null) window.cancelAnimationFrame(frame);
    mateArcScrollFramesRef.current[arc] = null;
    const nextOffset = Math.max(0, Math.min(
      mateArcMaxScrollRef.current[arc],
      mateArcScrollOffsetsRef.current[arc] + mateArcPendingScrollRef.current[arc],
    ));
    mateArcPendingScrollRef.current[arc] = 0;
    mateArcScrollOffsetsRef.current[arc] = nextOffset;
    if (arc === 'tool') {
      setMateToolScrollOffset(nextOffset);
      p.onPresentation({ ...p.presentation, matepadToolArcScrollOffset: nextOffset });
    } else {
      setMateFixedScrollOffset(nextOffset);
      p.onPresentation({ ...p.presentation, matepadFixedArcScrollOffset: nextOffset });
    }
  };
  useEffect(() => () => {
    for (const arc of ['tool', 'fixed'] as const) {
      const frame = mateArcScrollFramesRef.current[arc];
      if (frame !== null) window.cancelAnimationFrame(frame);
      mateArcScrollFramesRef.current[arc] = null;
      mateArcPendingScrollRef.current[arc] = 0;
    }
  }, []);
  useEffect(() => () => {
    if (closedScrollFrame.current !== null) window.cancelAnimationFrame(closedScrollFrame.current);
    closedScrollFrame.current = null;
    closedPendingScroll.current = 0;
  }, []);
  const normalizedMateToolScrollOffset = Math.max(0, Math.min(mateToolScrollOffset, mateToolMaxScroll));
  const normalizedMateFixedScrollOffset = Math.max(0, Math.min(mateFixedScrollOffset, mateFixedMaxScroll));
  const visibleEntriesForArc = (
    items: RadialEntry[], offset: number, visibleCount: number,
  ) => {
    if (visibleCount === 0) return [];
    const firstIndex = Math.max(0, Math.floor(offset));
    const lastIndex = Math.min(items.length, Math.ceil(offset + visibleCount));
    return items.slice(firstIndex, lastIndex).map((entry, index) => ({ entry, index: firstIndex + index }));
  };
  const visibleMateToolEntries = visibleEntriesForArc(mateToolEntries, normalizedMateToolScrollOffset, mateToolVisibleCount);
  const visibleMateFixedEntries = visibleEntriesForArc(mateFixedEntries, normalizedMateFixedScrollOffset, mateFixedVisibleCount);
  const pageEntries = page === 0
    ? mainEntriesWithSeparators
    : page === 1 ? shapeEntries : utilityEntries;
  const visiblePageEntries = pageEntries;
  const pageLabels = [t('تعليق', 'Annotate'), t('أشكال', 'Shapes'), t('عرض', 'Present')];
  const changePage = useCallback((next: number) => { setPage((next + 3) % 3); setFly(null); }, [setFly]);
  const mateArcAtPoint = (clientX: number, clientY: number, ringBounds: DOMRect | null): 'tool' | 'fixed' => {
    if (!ringBounds) return 'tool';
    const centerX = ringBounds.left + ringBounds.width / 2;
    const centerY = ringBounds.top + ringBounds.height / 2;
    if (mateArcLayout === 'opposed') {
      const toolMiddleAngle = ((mateToolArcStart + mateToolArcEnd) / 2) * Math.PI / 180;
      const toolMiddleX = centerX
        + matepadToolArcOffsetForLayout(toolMiddleAngle, mateToolArcOrbitRadius, mateFixedArcOnRight, 'opposed').x
        + mateToolArcOffsetX;
      const fixedMiddleX = centerX + (mateFixedArcOnRight ? mateFixedArcOrbitRadius : -mateFixedArcOrbitRadius)
        + mateFixedArcOffsetX;
      return Math.abs(clientX - toolMiddleX) <= Math.abs(clientX - fixedMiddleX) ? 'tool' : 'fixed';
    }
    const toolDistance = Math.abs(Math.hypot(
      clientX - centerX - mateToolArcOffsetX, clientY - centerY - mateToolArcOffsetY,
    ) - mateToolArcOrbitRadius);
    const fixedDistance = Math.abs(Math.hypot(
      clientX - centerX - mateFixedArcOffsetX, clientY - centerY - mateFixedArcOffsetY,
    ) - mateFixedArcOrbitRadius);
    return toolDistance <= fixedDistance ? 'tool' : 'fixed';
  };
  const onMateRingPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const isIgnoredTarget = Boolean(target?.closest('[data-radial-ignore-swipe], [data-testid="radial-tool-options"]'));
    // Tool icons on the arc are buttons too, but a swipe that starts on one must still rotate the arc (a plain tap
    // still selects the tool; a real drag suppresses the click afterwards).
    const isArcToolButton = Boolean(target?.closest('[data-radial-entry] button'));
    const isInteractiveTarget = !isArcToolButton && Boolean(target?.closest('button, [role="button"], input, select, textarea'));
    const ringBounds = radialRingRef.current?.getBoundingClientRect();
    const arc = mateArcAtPoint(event.clientX, event.clientY, ringBounds ?? null);
    const visibleCount = arc === 'tool' ? mateToolVisibleCount : mateFixedVisibleCount;
    const maxScroll = arc === 'tool' ? mateToolMaxScroll : mateFixedMaxScroll;
    if ((arc === 'tool' && !mateToolArcVisible) || visibleCount === 0 || maxScroll === 0) return;
    if (!shouldStartRadialSwipe({
      pointerType: event.pointerType,
      button: event.button,
      buttons: event.buttons,
      isPrimary: event.isPrimary,
      isIgnoredTarget,
      isInteractiveTarget,
      allowNonPrimaryPen: allowWindowsPenFallback,
    })) return;
    radialSwipeCleanupRef.current?.();
    radialSuppressClickRef.current = false;
    if (radialSuppressTimerRef.current !== null) {
      window.clearTimeout(radialSuppressTimerRef.current);
      radialSuppressTimerRef.current = null;
    }
    radialSwipeRef.current = {
      pointerId: event.pointerId,
      arc,
      startX: event.clientX,
      lastX: event.clientX,
      startY: event.clientY,
      lastY: event.clientY,
      axis: null,
      dragging: false,
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onFinish, true);
      window.removeEventListener('pointercancel', onCancel, true);
      radialSwipeCleanupRef.current = null;
    };
    const onMove = (nativeEvent: globalThis.PointerEvent) => {
      const start = radialSwipeRef.current;
      if (!start || start.pointerId !== nativeEvent.pointerId) return;
      const deltaX = nativeEvent.clientX - start.startX;
      const deltaY = nativeEvent.clientY - start.startY;
      if (!start.axis && Math.hypot(deltaX, deltaY) >= radialSwipeStartThreshold({
        pointerType: nativeEvent.pointerType,
        startsOnButton: isArcToolButton,
        androidTouch: p.androidRuntime,
      })) {
        start.axis = Math.abs(deltaX) >= Math.abs(deltaY) ? 'horizontal' : 'vertical';
      }
      if (start.axis) {
        if (!start.dragging) beginRadialSwipe();
        start.dragging = true;
        nativeEvent.preventDefault();
        nativeEvent.stopPropagation();
        const coordinate = start.axis === 'horizontal' ? nativeEvent.clientX : nativeEvent.clientY;
        const previousCoordinate = start.axis === 'horizontal' ? start.lastX : start.lastY;
        start.lastX = nativeEvent.clientX;
        start.lastY = nativeEvent.clientY;
        const scrollDelta = radialToolDragDelta({
          delta: coordinate - previousCoordinate,
          axis: start.axis,
          itemExtent: mateSwipeItemExtent,
          verticalDirection: start.arc === 'tool' && mateArcLayout === 'opposed' ? 1 : -1,
        });
        if (scrollDelta !== null) {
          scheduleMateArcScroll(start.arc, scrollDelta);
        }
      }
    };
    const onFinish = (nativeEvent: globalThis.PointerEvent) => {
      const start = radialSwipeRef.current;
      if (!start || start.pointerId !== nativeEvent.pointerId) return;
      const deltaX = nativeEvent.clientX - start.startX;
      const deltaY = nativeEvent.clientY - start.startY;
      radialSwipeRef.current = null;
      const didDrag = start.dragging;
      if (didDrag) {
        flushAndSaveMateArcScroll(start.arc);
        radialSuppressClickRef.current = true;
        endRadialSwipe();
        radialSuppressTimerRef.current = window.setTimeout(() => {
          radialSuppressClickRef.current = false;
          radialSuppressTimerRef.current = null;
        }, 500);
        nativeEvent.preventDefault();
        nativeEvent.stopPropagation();
      }
      cleanup();
    };
    const onCancel = (nativeEvent: globalThis.PointerEvent) => {
      const start = radialSwipeRef.current;
      if (start?.pointerId !== nativeEvent.pointerId) return;
      if (start.dragging) {
        flushAndSaveMateArcScroll(start.arc);
        endRadialSwipe();
      }
      radialSwipeRef.current = null;
      cleanup();
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onFinish, true);
    window.addEventListener('pointercancel', onCancel, true);
    radialSwipeCleanupRef.current = cleanup;
  };
  const onMateRingClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!radialSuppressClickRef.current) return;
    radialSuppressClickRef.current = false;
    if (radialSuppressTimerRef.current !== null) {
      window.clearTimeout(radialSuppressTimerRef.current);
      radialSuppressTimerRef.current = null;
    }
    event.preventDefault();
    event.stopPropagation();
  };
  const onMateRingWheel = useCallback((event: globalThis.WheelEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    const ringBounds = radialRingRef.current?.getBoundingClientRect();
    if (target?.closest('[data-radial-ignore-swipe], [data-testid="radial-tool-options"]')) return;
    const arc = mateArcAtPoint(event.clientX, event.clientY, ringBounds ?? null);
    const visibleCount = arc === 'tool' ? mateToolVisibleCount : mateFixedVisibleCount;
    const maxScroll = arc === 'tool' ? mateToolMaxScroll : mateFixedMaxScroll;
    if ((arc === 'tool' && !mateToolArcVisible) || visibleCount === 0 || maxScroll === 0) return;
    const rawDelta = toolbarWheelDelta({
      deltaX: event.deltaX,
      deltaY: event.deltaY,
      shiftKey: event.shiftKey,
      ctrlKey: event.ctrlKey,
    });
    if (rawDelta === null) return;
    event.preventDefault();
    event.stopPropagation();
    const unitScale = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? viewport.height : 1;
    const scrollDelta = radialToolScrollDelta({ deltaX: -rawDelta * unitScale, itemExtent: mateSwipeItemExtent });
    if (scrollDelta !== null) {
      scheduleMateArcScroll(arc, scrollDelta);
      if (radialScrollPersistTimerRef.current[arc] !== null) window.clearTimeout(radialScrollPersistTimerRef.current[arc]!);
      radialScrollPersistTimerRef.current[arc] = window.setTimeout(() => {
        flushAndSaveMateArcScroll(arc);
        radialScrollPersistTimerRef.current[arc] = null;
      }, 180);
    }
  }, [mateToolArcVisible, mateToolVisibleCount, mateFixedVisibleCount, mateToolMaxScroll, mateFixedMaxScroll, viewport.height,
    mateToolArcOrbitRadius, mateFixedArcOrbitRadius, mateToolArcOffsetX, mateToolArcOffsetY, mateFixedArcOffsetX, mateFixedArcOffsetY,
    mateSwipeItemExtent, scheduleMateArcScroll, flushAndSaveMateArcScroll, mateArcAtPoint, mateArcLayout]);
  useEffect(() => {
    const ring = radialRingRef.current;
    if (!isMate || !open || !ring) return;
    ring.addEventListener('wheel', onMateRingWheel, { passive: false });
    return () => ring.removeEventListener('wheel', onMateRingWheel);
  }, [isMate, onMateRingWheel, open]);
  const colorOptions = (prefix: string) => {
    const penPalette = prefix === 'pen' || (prefix === 'radial' && (p.tool === 'pen' || p.tool === 'pencil'));
    const quickColorEditSlot = prefix === 'radial' ? mateQuickColorEditSlotRef.current : null;
    const selectedColor = quickColorEditSlot !== null
      ? p.quickColors[quickColorEditSlot]
      : penPalette ? p.penColor : p.color;
    const selectColor = penPalette ? p.onPenColor : p.onColor;
    const chooseColor = (color: string) => {
      if (quickColorEditSlot !== null) {
        const next = replaceQuickColorSlot(p.quickColors, quickColorEditSlot, color);
        if (next) {
          p.onQuickColors(next as [string, string, string]);
          p.onQuickColor(color, p.quickColorOpacities[quickColorEditSlot] ?? undefined);
        }
        if (p.presentation.autoClose) mateQuickColorEditSlotRef.current = null;
      } else {
        selectColor(color);
      }
      if (p.presentation.autoClose) close();
    };
    return <div className="space-y-2">
      {quickColorEditSlot !== null && <p className="text-xs font-semibold text-foreground">
        {t(`سيتم استبدال اللون السريع ${quickColorEditSlot + 1}`, `This replaces quick color ${quickColorEditSlot + 1}`)}
      </p>}
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('الألوان', 'Colors')}>
        {(penPalette ? INK_PALETTE : p.palette).map((color) => <button key={color} type="button" role="radio" aria-checked={selectedColor === color} aria-label={color}
          data-testid={`${prefix}-color-${color.slice(1)}`} onClick={() => chooseColor(color)}
          className={cn('size-8 rounded-full border border-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))]', selectedColor === color && 'ring-2 ring-[hsl(var(--gold))] ring-offset-2 ring-offset-[hsl(220_38%_12%)]')}
          style={{ background: color }} />)}
      </div>
      {fly === 'color' && prefix === 'radial'
        ? <InlineColorPicker value={selectedColor} t={t}
            opacity={quickColorEditSlot !== null ? (p.quickColorOpacities[quickColorEditSlot] ?? 100) : 100}
            supportsOpacity={p.tool === 'pen' || p.tool === 'pencil' || p.tool === 'highlight' || p.tool === 'text' || SHAPES.includes(p.tool as ShapeTool)}
            testId="radial-inline-color-picker"
            onChange={(color, alpha) => {
              if (quickColorEditSlot !== null) {
                const next = replaceQuickColorSlot(p.quickColors, quickColorEditSlot, color);
                if (next) {
                  p.onQuickColors(next as [string, string, string]);
                  const opacities = [...p.quickColorOpacities] as QuickColorOpacities;
                  opacities[quickColorEditSlot] = alpha >= 100 ? null : alpha;
                  p.onQuickColorOpacities(opacities);
                  p.onQuickColor(color, alpha >= 100 ? undefined : alpha);
                }
              } else {
                p.onQuickColor(color, alpha >= 100 ? undefined : alpha);
              }
            }} />
        : <CustomColorPicker value={selectedColor} onChange={chooseColor}
        testId={penPalette ? `custom-pen-color-${prefix}` : `custom-color-${prefix}`}
        label={quickColorEditSlot !== null
          ? t('لون جديد للخانة السريعة', 'New quick-slot color')
          : t('لوحة ألوان كاملة', 'Full color spectrum')} />}
    </div>;
  };
  const applyMateQuickColor = (color: string, opacity: number | undefined, event: React.MouseEvent<HTMLButtonElement>, slotIndex: number) => {
    if (fly === 'color') {
      mateQuickColorEditSlotRef.current = null;
      lastMateQuickColorTapRef.current = color.toLowerCase();
      p.onQuickColor(color, opacity);
      close();
      return;
    }
    const repeatedTap = isRepeatedQuickColorTap(lastMateQuickColorTapRef.current, color);
    lastMateQuickColorTapRef.current = color.toLowerCase();
    if (repeatedTap) {
      mateQuickColorEditSlotRef.current = slotIndex;
      if (!open) openMateFull();
      toggleFly('color', event);
      return;
    }
    mateQuickColorEditSlotRef.current = null;
    p.onQuickColor(color, opacity);
  };
  const widths = <div className="space-y-2">
    <div className="flex items-center gap-1.5" role="radiogroup" aria-label={t('السماكة', 'Thickness')}>
    {p.widths.map((width, index) => <button key={index} type="button" role="radio" aria-checked={p.level === index}
      data-testid={`radial-width-${index}`} aria-label={`${t('السماكة', 'Thickness')} ${width}`} onClick={() => setLevelClose(index)}
      className={cn('grid h-9 w-14 place-items-center rounded-lg border border-transparent hover:bg-secondary', p.level === index && 'border-[hsl(var(--gold))] bg-secondary')}>
      <StrokeSample width={width} color={p.color} className="h-5 w-10" />
    </button>)}
    </div>
    <ToolSizeControl value={p.preciseWidth} min={p.widthMin} max={p.widthMax} onChange={p.onPreciseWidth}
      testId="radial-precise-width" label={t('سماكة دقيقة', 'Fine thickness')} color={p.color} compact />
  </div>;

  const parent = rootRef.current?.offsetParent as HTMLElement | null;
  const parentWidth = parent?.clientWidth ?? viewport.width;
  const parentHeight = parent?.clientHeight ?? viewport.height;
  const [radialBaseAnchorX, radialBaseAnchorY] = mateCenterAnchorTranslate
    ? mateCenterAnchorTranslate.split(/\s+/).map((value) => Number.parseFloat(value) || 0)
    : [0, 0];
  const radialAnchorX = radialBaseAnchorX + (isMate && mateCenterScreenAnchor ? mateCenterCorrection.x : 0);
  const radialAnchorY = radialBaseAnchorY + (isMate && mateCenterScreenAnchor ? mateCenterCorrection.y : 0);
  const radialRootTranslate = isMate && !drag
    && (radialGeometryOpen || mateCenterScreenAnchor || (edgeHandleNudgeActive && edgeHandleNudgeX !== 0))
    ? `${radialAnchorX + (edgeHandleNudgeActive ? edgeHandleNudgeX : 0)}px ${radialAnchorY}px` : undefined;
  const floatAnchorX = isMate && radialGeometryOpen && !drag ? radialAnchorX : 0;
  const floatAnchorY = isMate && radialGeometryOpen && !drag ? radialAnchorY : 0;
  const floatMinX = isMate ? 8 - (radialParentRect?.left ?? 0) - floatAnchorX : 8 - floatAnchorX;
  const floatMaxX = isMate
    ? viewport.width - 8 - (radialParentRect?.left ?? 0) - radialWidth - floatAnchorX
    : parentWidth - radialWidth - 8 - floatAnchorX;
  const floatMinY = isMate ? 8 - (radialParentRect?.top ?? 0) - floatAnchorY : 8 - floatAnchorY;
  const floatMaxY = isMate
    ? viewport.height - 8 - (radialParentRect?.top ?? 0) - radialHeight - floatAnchorY
    : parentHeight - radialHeight - 8 - floatAnchorY;
  const baseRadialPos: CSSProperties = drag
    ? { left: drag.x, top: drag.y }
    : p.state.dock === 'float'
      ? edgeRadialExpanded
        ? { left: p.state.x, top: p.state.y }
        : {
          left: Math.max(floatMinX, Math.min(p.state.x, floatMaxX)),
          top: Math.max(floatMinY, Math.min(p.state.y, floatMaxY)),
        }
      : pos;
  const radialPos: CSSProperties = !radialGeometryOpen && isMate && !drag && p.state.positioned
    ? {
        ...baseRadialPos,
        ...(p.state.dock === 'top' || p.state.dock === 'bottom'
          ? { left: Math.max(8, Math.min(p.state.x, parentWidth - radialWidth - 8)) }
          : {}),
        ...(p.state.dock === 'left' || p.state.dock === 'right'
          ? { top: Math.max(8, Math.min(p.state.y, parentHeight - radialHeight - 8)) }
          : {}),
      }
    : baseRadialPos;

  const renderRadialEntry = (
    entry: RadialEntry,
    index: number,
    mateIndex?: number,
    mateArc: 'tool' | 'fixed' = 'tool',
  ) => {
    const mateScrollOffset = mateArc === 'tool' ? normalizedMateToolScrollOffset : normalizedMateFixedScrollOffset;
    const mateVisibleCount = mateArc === 'tool' ? mateToolVisibleCount : mateFixedVisibleCount;
    const mateOrbitRadius = mateArc === 'tool' ? mateToolArcOrbitRadius : mateFixedArcOrbitRadius;
    const mateArcOffsetX = mateArc === 'tool' ? mateToolArcOffsetX : mateFixedArcOffsetX;
    const mateArcOffsetY = mateArc === 'tool' ? mateToolArcOffsetY : mateFixedArcOffsetY;
    const mateRange = mateArcRange(mateArc);
    const angle = isMate
      ? (mateRange.start + ((mateIndex! - mateScrollOffset) / Math.max(1, mateVisibleCount - 1))
        * (mateRange.end - mateRange.start)) * Math.PI / 180
      : isClassic
        ? -Math.PI / 2 + (index / visiblePageEntries.length) * Math.PI * 2
        : (index / visiblePageEntries.length) * Math.PI * 2 + Math.PI / visiblePageEntries.length;
    const baseOffset = isMate
      ? mateArc === 'tool'
        ? matepadToolArcOffsetForLayout(angle, mateOrbitRadius, mateFixedArcOnRight, mateArcLayout)
        : {
            x: Math.cos(angle) * mateOrbitRadius * (mateFixedArcOnRight ? 1 : -1),
            y: Math.sin(angle) * mateOrbitRadius,
          }
      : { x: Math.cos(angle) * orbitRadius, y: Math.sin(angle) * orbitRadius };
    const x = baseOffset.x + (isMate ? mateArcOffsetX : 0);
    const y = baseOffset.y + (isMate ? mateArcOffsetY : 0);
    const Icon = entry.icon;
    const isPalette = entry.id === 'palette';
    const classicLabel = entry.id === 'pen'
      ? t(`قلم ${p.activePenPreset + 1}`, `Pen ${p.activePenPreset + 1}`)
      : entry.label;
    const classicIconSize = p.presentation.iconSizes.radial;
    const classicIconRow = Math.max(classicIconSize + 1, Math.min(34, classicIconSize + 2));
    const classicLabelRow = Math.max(10, Math.min(13, Math.round(openSize * 0.034)));
    const classicDetailRow = Math.max(8, Math.min(10, Math.round(openSize * 0.026)));
    const classicLabelSize = Math.max(8, Math.min(9, Math.round(openSize * 0.023)));
    const iconTint = radialIconTint(entry.id, p.presentation.theme, true);
    const showColorIndicator = Boolean(entry.active && radialEntryShowsColor(entry.id));
    const activeMateIconSize = isMate && entry.active
      ? mateIconSize * (isModern3D ? 0.86 : 0.92)
      : mateIconSize;
    if (entry.separator) {
      return <div key={entry.id} aria-hidden="true" className="pointer-events-none absolute"
        data-testid={entry.testId}
        style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)`, transform: 'translate(-50%, -50%)' }}>
        <span className="block rounded-full bg-[hsl(var(--gold)/.72)] shadow-[0_0_6px_hsl(var(--gold)/.35)]"
          style={{ width: isMate ? 13 : 11, height: 2, transform: `rotate(${angle + Math.PI / 2}rad)` }} />
      </div>;
    }
    return <div key={entry.id} className="absolute"
      data-radial-entry={entry.id} style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)`, transform: 'translate(-50%, -50%)' }}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" data-testid={entry.testId} aria-label={entry.label} aria-pressed={entry.active}
            {...radialPenHoverProps(`open-${entry.id}`)}
            data-radial-modern-3d={isModern3D ? 'true' : undefined}
            data-color-indicator={showColorIndicator ? 'true' : undefined}
            title={entry.quickColorIndex !== undefined
              ? t('اضغط لاستخدام اللون؛ اضغط اللون نفسه مرة أخرى لتحرير خانته', 'Tap to use; tap the same color again to edit its slot')
              : undefined}
            aria-expanded={isPalette ? fly === 'color'
              : entry.quickColorIndex !== undefined ? entry.active && fly === 'color'
                : entry.id === 'quick-colors-edit' ? fly === 'quickColors'
                : entry.id === 'utility-menu' ? fly === 'utility' : undefined}
            data-active={entry.active ? 'true' : 'false'}
            disabled={entry.disabled} onClick={(event) => {
              if (entry.controlAction) {
                entry.controlAction(event);
                if (!entry.keepOpen) closeAfterSelection();
              } else if (isPalette) toggleFly('color', event);
              else if (p.presenterOn && entry.id !== 'laser') {
                entry.onClick();
                closeAfterSelection();
              } else if (entry.option && entry.active) toggleFly(entry.option, event);
              else { entry.onClick(); closeAfterSelection(); }
            }}
            className={cn('radial-tool-button grid shrink-0 place-items-center rounded-full border transition-[background-color,color,box-shadow,transform] duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))] disabled:opacity-100 disabled:pointer-events-none',
              isMate && 'radial-c-tool-button',
              entry.id === 'input-mode' && (p.inputMode === 'write' ? 'radial-mode-write' : 'radial-mode-scroll'),
              isClassic && 'radial-classic-tool',
              entry.active && 'radial-tool-active')}
            style={{ width: isClassic ? Math.max(42, openSize * 0.20) : isMate ? MATEPAD_TOOL_HIT_SIZE : itemSize + 2,
              height: isClassic ? Math.max(40, openSize * 0.16) : isMate ? MATEPAD_TOOL_HIT_SIZE : itemSize + 2,
              ...radialHoverOffset(x, y),
              '--radial-active-color': activeRadialColor,
              ...(isClassic ? {
                '--classic-tool-icon-size': `${classicIconSize}px`,
                '--classic-tool-icon-row': `${classicIconRow}px`,
                '--classic-tool-label-row': `${classicLabelRow}px`,
                '--classic-tool-detail-row': `${classicDetailRow}px`,
                '--classic-tool-label-size': `${classicLabelSize}px`,
              } as CSSProperties : {}) } as CSSProperties}>
            {isClassic
              ? <><Icon className="radial-classic-tool-icon radial-tool-motion-icon" style={{ color: iconTint, strokeWidth: entry.active ? 2.9 : 2.65, opacity: 1 }} strokeWidth={entry.active ? 2.9 : 2.65} />
                  <span className="radial-classic-tool-label">{classicLabel}</span>
                  {entry.id === 'pen' && <span className="radial-classic-tool-detail">
                    <i style={{ background: p.color }} />{p.widths[p.level]}
                  </span>}
                </>
              : entry.quickColorIndex !== undefined
                ? <span className="radial-tool-motion-icon radial-quick-color-slot"><span className="radial-quick-color-fill"
                  style={{ backgroundColor: p.quickColors[entry.quickColorIndex], opacity: entry.quickColorOpacity ?? 1 }} /></span>
                : entry.customIcon
                  ? <span className="radial-tool-motion-icon">{entry.customIcon}</span>
                : isPalette
                ? <span className="radial-tool-motion-icon"><span className="radial-c-color-swatch" style={{ background: p.color }} /></span>
                  : <span className="radial-tool-motion-icon">{radialIconVisual(entry.id,
                    <Icon style={{ width: `${activeMateIconSize}px`, height: `${activeMateIconSize}px`, color: iconTint, strokeWidth: entry.active ? 2.9 : 2.65, opacity: 1 }}
                      strokeWidth={entry.active ? 2.9 : 2.65} />,
                    activeMateIconSize)}</span>}
          </button>
        </TooltipTrigger>
        {showRadialTooltip && <TooltipContent side={y > 0 ? 'top' : 'bottom'}>{entry.label}</TooltipContent>}
      </Tooltip>
      {entry.option && <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" data-radial-ignore-swipe data-testid={`radial-options-${entry.id}`} aria-label={`${entry.label} ${t('خيارات', 'options')}`}
            aria-expanded={fly === entry.option} onClick={(event) => toggleFly(entry.option!, event)}
            className={cn('radial-option-badge absolute z-10 grid size-4 place-items-center rounded-full border shadow-sm',
              isClassic
                ? 'radial-classic-option-badge -top-0.5 -end-0.5'
                : isMate
                  ? 'radial-option-hit-target -bottom-1 -end-1'
                  : '-bottom-0.5 -end-0.5',
              isMate && 'radial-c-option-badge')}>
            <ChevronDown className="size-2.5" />
          </button>
        </TooltipTrigger>
        {showRadialTooltip && <TooltipContent side={y > 0 ? 'top' : 'bottom'}>{`${entry.label} ${t('خيارات', 'options')}`}</TooltipContent>}
      </Tooltip>}
    </div>;
  };
  return <>
    <div ref={rootRef} onPointerMoveCapture={updateRadialTooltipPointer} onPointerDownCapture={updateRadialTooltipPointer}
      className={cn(p.presentation.theme === 'dark' && 'dark-fixed-surface', 'absolute select-none',
      isMate && mateRadialLevel === 0 ? 'pointer-events-none' : 'pointer-events-auto',
      mateArcsClosing && 'pointer-events-none',
      fly ? 'z-[70]' : (edgeTuckGeom || edgeTuckExpanded) ? 'z-[85]' : 'z-30',
      !drag && (isMate ? 'transition-none' : 'transition-[top,left,right,bottom,width,height,transform,translate] ease-out'))}
      style={{ ...radialPos,
        translate: radialRootTranslate,
        width: radialWidth, height: radialHeight,
        transitionDuration: drag ? '0ms' : `${animationMs}ms`,
        transitionTimingFunction: 'cubic-bezier(.22, 1, .36, 1)',
        '--toolbar-surface-opacity': p.presentation.opacity / 100 } as CSSProperties}
     data-testid="floating-toolbar" data-toolbar-style={p.state.style}
       data-radial-fixed-side={isMate ? (mateFixedArcOnRight ? 'right' : 'left') : undefined}
       data-radial-gesture-active={radialMotionSuppressed ? 'true' : undefined}
       role="toolbar" aria-label={t('شريط أدوات التعليق', 'Annotation toolbar')}
         data-toolbar-icon-priority={!open && (!isMate || mateRadialLevel === 0) ? 'true' : undefined}
         data-toolbar-theme={p.presentation.theme} data-toolbar-size={p.presentation.size} data-radial-size={isMate || isClassic ? openSize : undefined} data-radial-spacing={isMate ? p.presentation.matepadIconSpacing : undefined} data-radial-open={open} data-radial-closing={mateArcsClosing ? 'true' : undefined} data-radial-level={isMate ? mateRadialLevel : undefined} data-radial-tool-arc-visible={mateToolArcVisible} data-matepad-arc-layout={isMate ? mateArcLayout : undefined} data-radial-animation={isMate ? p.presentation.matepadArcOpenAnimation : undefined} data-animation-speed={p.presentation.animationSpeed} dir="rtl">
    <div data-radial-surface className="relative grid place-items-center" style={{
      width: radialGeometryOpen ? radialWidth : isMate ? closedMateBaseWidth : radialWidth,
      height: radialGeometryOpen ? radialCanvasSize : isMate ? closedMateBaseHeight : radialHeight,
      transform: !radialGeometryOpen && isMate ? `scale(${closedMateScale})` : undefined,
      transformOrigin: 'center',
       transition: drag || isMate ? 'none' : `width ${animationMs}ms cubic-bezier(.22, 1, .36, 1), height ${animationMs}ms cubic-bezier(.22, 1, .36, 1), transform ${animationMs}ms cubic-bezier(.22, 1, .36, 1)`,
    }}>
      <div ref={isMate ? radialRingRef : undefined} aria-hidden={!open} data-testid={isMate ? 'radial-matepad-c-ring' : undefined} className={cn(
        'absolute inset-0 rounded-full border shadow-[0_14px_34px_-16px_hsl(222_60%_2%/0.9)] transition-[opacity,transform] ease-out',
        isMate ? 'radial-matepad-c-ring' : 'radial-classic',
        radialVisualOpen ? 'scale-100 opacity-100' : 'pointer-events-none scale-[.82] opacity-0',
      )} onPointerDown={isMate ? onMateRingPointerDown : undefined}
        onClickCapture={isMate ? onMateRingClickCapture : undefined}
        style={{ transitionDuration: `${animationMs}ms` }}
      >
         {radialVisualOpen && isMate && <svg aria-hidden="true" data-radial-visible={open ? 'true' : 'false'} className="radial-matepad-c-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
           {mateToolArcVisible && <>
             <path className="radial-matepad-c-track"
                d={mateToolArcPath}
                 transform={mateToolArcOffsetX || mateToolArcOffsetY
                  ? mateToolArcSvgTransform : undefined} />
               <path className="radial-matepad-c-face"
                  d={mateToolArcPath}
                   transform={mateToolArcOffsetX || mateToolArcOffsetY
                    ? mateToolArcSvgTransform : undefined} />
           </>}
            {mateSecondArcVisible && <path className="radial-matepad-fixed-track"
                 d={mateFixedArcPath}
                transform={mateFixedArcOffsetX || mateFixedArcOffsetY ? mateFixedArcSvgTransform : undefined} />}
             {mateSecondArcVisible && <path className="radial-matepad-fixed-face"
                 d={mateFixedArcPath}
                transform={mateFixedArcOffsetX || mateFixedArcOffsetY ? mateFixedArcSvgTransform : undefined} />}
         </svg>}
             {radialVisualOpen && isMate && mateToolArcVisible && <div ref={radialToolHalfRef} data-radial-visible={open ? 'true' : 'false'} data-testid="radial-mate-tool-half"
              data-radial-tool-side={matepadToolArcSide(mateArcLayout, mateFixedArcOnRight)}
              data-radial-layout={mateArcLayout}
              data-radial-offset-x={mateToolArcOffsetX} data-radial-offset-y={mateToolArcOffsetY}
              className="radial-mate-tool-half absolute inset-0 z-[2]"
               >
            {visibleMateToolEntries.map(({ entry, index }) => renderRadialEntry(entry, index, index, 'tool'))}
         </div>}
            {radialVisualOpen && mateSecondArcVisible && <div data-testid="radial-mate-fixed-arc" data-radial-visible={open ? 'true' : 'false'}
             data-radial-offset-x={mateFixedArcOffsetX} data-radial-offset-y={mateFixedArcOffsetY}
             className="radial-mate-fixed-arc absolute inset-0 z-[4]">
            {visibleMateFixedEntries.map(({ entry, index }) => renderRadialEntry(entry, index, index, 'fixed'))}
          </div>}
      </div>
      {open && isClassic && <>
        <div aria-hidden="true" className="radial-classic-inner"
          style={{ width: openSize * 0.76, height: openSize * 0.76 }} />
        <div data-testid="radial-classic-entry-layer" className="absolute inset-0 z-[2]">
          {visiblePageEntries.map((entry, index) => renderRadialEntry(entry, index))}
        </div>
      </>}
      {radialVisualOpen && <>
        {!isMate && <>
           <button type="button" data-testid="radial-page-prev" aria-label={t('مجموعة الأدوات السابقة', 'Previous tool group')} onClick={() => changePage(page - 1)}
             className="radial-page-control absolute left-0 top-1/2 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full border shadow-md"><ChevronLeft className="size-5" style={{ color: radialIconTint('previous-page', p.presentation.theme, true), strokeWidth: 2.8 }} /></button>
          <button type="button" data-testid="radial-page-next" aria-label={t('مجموعة الأدوات التالية', 'Next tool group')} onClick={() => changePage(page + 1)}
             className="radial-page-control absolute right-0 top-1/2 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full border shadow-md"><ChevronRight className="size-5" style={{ color: radialIconTint('next-page', p.presentation.theme, true), strokeWidth: 2.8 }} /></button>
        </>}
        {isMate
          ? <div data-testid="button-radial-grip" role="group" aria-label={t('مقبض تحريك الشريط', 'Toolbar drag handle')} tabIndex={p.presentation.locked ? -1 : 0}
              onPointerDown={(event) => {
                if ((event.target as HTMLElement).closest('[data-testid="button-radial-close"]')) return;
               onGripDown({
                 button: event.button,
                 clientX: event.clientX,
                 clientY: event.clientY,
                 pointerId: event.pointerId,
                 currentTarget: event.currentTarget,
                 radialDragMetrics: mateRadialDragMetrics,
               });
              }} onPointerUp={onGripUp} onPointerCancel={onGripUp} onKeyDown={onGripKey}
              data-radial-modern-3d={isModern3D ? 'true' : undefined}
              className="radial-center-surface radial-c-center-surface absolute z-10 grid place-items-center rounded-full border touch-none"
               title={t('اسحب لتحريك الشريط؛ اضغط الدائرة للإغلاق', 'Drag to move; click the center to close')}
               style={{ left: radialCanvasSize / 2 - 24, top: radialCanvasSize / 2 - 24 }}>
              <button type="button" data-testid="button-radial-close"
                aria-label={t(`إغلاق الأدوات؛ الأداة الحالية ${centerToolLabel}`, `Close tools; current tool ${centerToolLabel}`)}
                aria-expanded={open} title={centerToolLabel} onClick={onRadialCenterClick}
                onPointerDown={onRadialCenterPointerDown} onPointerMove={onRadialCenterPointerMove}
                onPointerUp={onRadialCenterPointerUp} onPointerCancel={onRadialCenterPointerUp}
                onKeyDown={onGripKey}
                className="radial-c-center-button grid size-7 place-items-center rounded-full">
                <span aria-hidden="true" className="radial-c-center-ring" />
                <span aria-hidden="true" className="radial-c-center-tool-icon absolute grid size-7 place-items-center">
                  {centerToolArtwork}
                </span>
                {radialToolSample}
                <X aria-hidden="true" className="radial-c-center-x absolute size-4" />
                {!isModern3D && <span aria-hidden="true" data-testid="radial-current-color"
                  className="radial-current-color-swatch absolute" style={{ backgroundColor: activeRadialColor }} />}
              </button>
            </div>
          : isClassic
            ? <div data-testid="button-radial-grip" role="group" aria-label={t('مقبض تحريك الشريط', 'Toolbar drag handle')} tabIndex={p.presentation.locked ? -1 : 0}
                onPointerDown={(event) => {
                  if ((event.target as HTMLElement).closest('[data-testid="button-radial-close"]')) return;
                  onGripDown(event);
                }} onPointerUp={onGripUp} onPointerCancel={onGripUp} onKeyDown={onGripKey}
                className="radial-center-surface radial-classic-center-surface absolute z-10 grid place-items-center rounded-full border touch-none"
                title={t('اسحب لتحريك الشريط؛ اضغط الوسط للإغلاق', 'Drag to move; click the center to close')}>
                <button type="button" data-testid="button-radial-close" aria-label={t('إغلاق الأدوات', 'Close tools')} onClick={close}
                  className="radial-classic-center-button grid size-9 place-items-center rounded-full">
                  <span aria-hidden="true" className="radial-classic-center-mark"><i /><i /></span>
                  <X aria-hidden="true" className="radial-classic-center-x absolute size-4" />
                  <span aria-hidden="true" data-testid="radial-current-color"
                    className="radial-current-color-swatch absolute" style={{ backgroundColor: activeRadialColor }} />
                </button>
              </div>
          : <div className="radial-center-surface absolute z-10 flex flex-row items-center justify-center gap-0.5 rounded-full border p-1 shadow-[0_5px_12px_-8px_hsl(222_60%_2%/0.8)]">
              <button type="button" data-testid="button-radial-close" aria-label={t('إغلاق الأدوات', 'Close tools')}
                onClick={close}
                className="radial-center-button grid size-6 place-items-center rounded-full">
                <X className="size-3.5" />
              </button>
              <button type="button" data-testid="button-radial-grip" aria-label={t('اسحب لتحريك الشريط', 'Drag to move toolbar')}
                disabled={p.presentation.locked} onPointerDown={onGripDown} onPointerUp={onGripUp} onPointerCancel={onGripUp} onKeyDown={onGripKey}
                className="grid size-3.5 place-items-center rounded-full text-muted-foreground hover:text-[hsl(var(--gold))] touch-none cursor-grab disabled:cursor-not-allowed"><GripVertical className="size-2.5" /></button>
            </div>}
      </>}
      {isMate && p.presentation.matepadArcOpenAnimation === 'ripple' && radialRippleLevel !== null && <span key={radialRippleKey}
        data-testid="radial-opening-ripple" data-radial-ripple-level={radialRippleLevel}
        className="radial-opening-ripple"
        style={{ '--radial-ripple-scale': (radialRippleLevel === 2 ? radialCanvasSize : Math.max(96, closedMateBaseWidth)) / 24 } as CSSProperties}
        onAnimationEnd={(event) => {
          if (event.animationName === 'radial-opening-ripple') setRadialRippleLevel(null);
        }}
        aria-hidden="true" />}
      {!radialVisualOpen && isMate && <>
        {mateRadialLevel === 1 && <>
        <div key={edgeTucked ? 'tucked' : 'open'} data-testid="radial-closed-arc"
          onPointerDown={onClosedArcPointerDown} onClickCapture={onClosedArcClickCapture}
          className={cn('radial-closed-arc pointer-events-none absolute inset-0 touch-none [&>*]:pointer-events-auto [&>*]:touch-none', edgeTucked && 'invisible')}>
        {closedVisibleItems.map((item, index) => {
          const position = closedRadialPosition(
            closedMaxScroll > 0 ? index - closedScrollFraction : index,
            closedMaxScroll > 0 ? CLOSED_RADIAL_SLOTS : closedVisibleItems.length,
          );
          const colorIndex: 0 | 1 | 2 | undefined = item === 'quickColor1' ? 0 : item === 'quickColor2' ? 1 : item === 'quickColor3' ? 2 : undefined;
          const widthIndex: 0 | 1 | 2 | undefined = item === 'quickWidth1' ? 0 : item === 'quickWidth2' ? 1 : item === 'quickWidth3' ? 2 : undefined;
          if (colorIndex !== undefined) {
            const color = p.quickColors[colorIndex]!;
            return <button key={item} type="button" data-radial-fixed-control
              {...radialPenHoverProps(`closed-${item}`)}
              data-testid={`radial-closed-color-${colorIndex + 1}`} aria-label={t(`اللون السريع ${colorIndex + 1}`, `Quick color ${colorIndex + 1}`)}
              aria-pressed={activeRadialColor.toLowerCase() === color.toLowerCase()}
              aria-expanded={activeRadialColor.toLowerCase() === color.toLowerCase() && fly === 'color'}
               title={radialMotionSuppressed ? undefined : t('اضغط لاستخدام اللون؛ اضغط اللون نفسه مرة أخرى لتحرير خانته', 'Tap to use; tap the same color again to edit its slot')}
              onClick={(event) => applyMateQuickColor(color, p.quickColorOpacities[colorIndex] ?? undefined, event, colorIndex)}
              className={cn('radial-closed-color absolute z-[2] size-[22px] rounded-full border shadow-sm',
                activeRadialColor.toLowerCase() === color.toLowerCase() && 'radial-fixed-control-active')}
              style={{ left: position.left - 11, top: position.top - 11, ...radialHoverOffset(position.left - closedMateCenterX, position.top - closedMateCenterY) }}>
              <span aria-hidden="true" className="radial-quick-color-fill"
                style={{ backgroundColor: color, opacity: p.quickColorOpacities[colorIndex] === null ? 1 : p.quickColorOpacities[colorIndex]! / 100 }} />
            </button>;
          }
          if (widthIndex !== undefined) {
            const width = p.widths[widthIndex]!;
            return <button key={item} type="button" data-radial-fixed-control
              {...radialPenHoverProps(`closed-${item}`)}
              data-testid={`radial-closed-width-${widthIndex + 1}`}
              aria-label={`${t('سُمك الخط السريع', 'Quick line thickness')} ${widthIndex + 1}: ${width}`}
               title={radialMotionSuppressed ? undefined : `${t('سُمك الخط', 'Line thickness')}: ${width}`}
              aria-pressed={p.level === widthIndex} onClick={() => setLevelClose(widthIndex)}
              className="radial-closed-width absolute z-[2] grid size-7 place-items-center rounded-full border shadow-sm"
              style={{ left: position.left - 14, top: position.top - 14, ...radialHoverOffset(position.left - closedMateCenterX, position.top - closedMateCenterY) }}>
              <span aria-hidden style={{ width: 16, height: Math.max(2, Math.min(8, width)), backgroundColor: activeRadialColor }} />
            </button>;
          }
          if (item === 'widthSettings') {
            return <button key={item} type="button" data-radial-fixed-control
              data-radial-modern-3d={isModern3D ? 'true' : undefined}
              {...radialPenHoverProps(`closed-${item}`)}
              data-testid="radial-closed-width-settings" aria-label={t('ضبط سُمك الخط', 'Adjust line thickness')}
               title={radialMotionSuppressed ? undefined : t('ضبط سُمك الخط', 'Adjust line thickness')}
               aria-expanded={radialFlyoutVisible && fly === 'width'}
               onClick={(event) => toggleFly('width', event)}
              className="radial-closed-tool absolute z-[2] grid size-7 place-items-center rounded-full border shadow-sm"
              style={{ left: position.left - 14, top: position.top - 14, ...radialHoverOffset(position.left - closedMateCenterX, position.top - closedMateCenterY) }}>
              <span className="radial-tool-motion-icon">{radialIconVisual('width-settings',
                <SlidersHorizontal style={{ width: mateIconSize, height: mateIconSize, color: radialIconTint('width-settings', p.presentation.theme, true) }} />, mateIconSize)}</span>
            </button>;
          }
          if (item === 'inputMode') {
            return <button key={item} type="button" data-radial-fixed-control data-radial-mode-drag="true" data-testid="radial-closed-input-mode"
              {...radialModeDragProps(`closed-${item}`)}
              data-radial-modern-3d={isModern3D ? 'true' : undefined}
              aria-label={t(p.inputMode === 'write' ? 'وضع الكتابة؛ اضغط للتبديل إلى السحب' : 'وضع السحب؛ اضغط للتبديل إلى الكتابة',
                p.inputMode === 'write' ? 'WRITE mode; click to switch to SCROLL' : 'SCROLL mode; click to switch to WRITE')}
              aria-pressed={p.inputMode === 'write'}
              onClick={() => p.onInputMode(p.inputMode === 'write' ? 'scroll' : 'write')}
              className={cn('radial-closed-mode absolute z-[2] grid size-7 place-items-center rounded-full border shadow-sm',
                p.inputMode === 'write' ? 'radial-mode-write' : 'radial-mode-scroll')}
              style={{ left: position.left - 14, top: position.top - 14, ...radialHoverOffset(position.left - closedMateCenterX, position.top - closedMateCenterY) }}>
              <span className="radial-tool-motion-icon">{radialIconVisual(p.inputMode === 'write' ? 'input-mode-write' : 'input-mode-scroll',
                p.inputMode === 'write'
                  ? <AnnotationPenIcon style={{ width: mateIconSize, height: mateIconSize, color: '#ffffff', strokeWidth: 2.8, opacity: 1 }} />
                  : <Hand style={{ width: mateIconSize, height: mateIconSize, color: '#174e63', strokeWidth: 2.8, opacity: 1 }} />, mateIconSize)}
              </span>
            </button>;
          }

          const radialTool = item as RadialToolItem;
          const entry = toolEntry(radialTool);
          const Icon = entry.icon;
          const active = entry.active ?? (radialTool === 'shapes' ? isShape
            : TOOLBAR_ITEMS.includes(radialTool as ToolbarItem) && p.tool === radialTool);
          const showColorIndicator = Boolean(active && radialEntryShowsColor(entry.id));
          return <Tooltip key={item}>
            <TooltipTrigger asChild>
              <button type="button" data-radial-fixed-control
                data-radial-modern-3d={isModern3D ? 'true' : undefined}
                {...radialPenHoverProps(`closed-${item}`)}
                data-testid={`radial-closed-tool-${item}`} aria-label={entry.label}
                aria-pressed={active}
                disabled={entry.disabled}
                data-color-indicator={showColorIndicator ? 'true' : undefined}
                onClick={(event) => {
                  if (entry.option && active) {
                    toggleFly(entry.option, event);
                  } else {
                    entry.onClick();
                    closeAfterSelection();
                  }
                }}
                className={cn('radial-closed-tool absolute z-[2] grid size-7 place-items-center rounded-full border shadow-sm',
                  active && 'radial-fixed-control-active')}
                style={{ left: position.left - 14, top: position.top - 14, '--radial-active-color': activeRadialColor, ...radialHoverOffset(position.left - closedMateCenterX, position.top - closedMateCenterY) } as CSSProperties}>
              <span className="radial-tool-motion-icon">{radialIconVisual(entry.id,
                <Icon style={{ width: mateIconSize, height: mateIconSize, color: radialIconTint(entry.id, p.presentation.theme, true), strokeWidth: 2.9, opacity: 1 }} strokeWidth={2.9} />, mateIconSize)}</span>
              </button>
            </TooltipTrigger>
             {showRadialTooltip && <TooltipContent side={position.top > closedMateCenterY ? 'top' : 'bottom'}>{entry.label}</TooltipContent>}
          </Tooltip>;
        })}
        </div>
        </>}
        <button type="button" data-testid="button-radial-open" aria-label={t(
          mateRadialLevel === 1 ? 'فتح القوس الثاني' : `فتح القوس الأول؛ الأداة الحالية ${centerToolLabel}`,
          mateRadialLevel === 1 ? 'Open second arc' : `Open first arc; current tool ${centerToolLabel}`,
        )}
          data-radial-modern-3d={isModern3D ? 'true' : undefined}
          aria-expanded={mateRadialLevel > 0} onClick={onRadialCenterClick}
          onPointerDown={onRadialCenterPointerDown} onPointerMove={onRadialCenterPointerMove}
          onPointerUp={onRadialCenterPointerUp} onPointerCancel={onRadialCenterPointerUp}
          onKeyDown={onGripKey}
          className={cn('radial-closed-center radial-c-center-surface pointer-events-auto absolute z-[3] grid size-12 place-items-center rounded-full border touch-none',
            p.presentation.locked ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing')}
          style={{
            left: closedMateCenterX - 24,
            top: closedMateCenterY - 24,
            transform: `scale(${1 / closedMateScale})`,
            transformOrigin: 'center',
          }}>
          <span aria-hidden="true" className="grid size-7 place-items-center">{centerToolArtwork}</span>
          {!isModern3D && <span aria-hidden="true" data-testid="radial-current-color"
            className="radial-current-color-swatch absolute" style={{ backgroundColor: activeRadialColor }} />}
        </button>
      </>}
      {!open && !isMate && <>
        <button type="button" data-testid="button-radial-open" aria-label={t('فتح أدوات التعليق', 'Open annotation tools')} onClick={() => setOpen(true)}
          className="radial-closed-center relative grid size-12 place-items-center rounded-full border shadow-lg">
          {p.inputMode === 'write'
            ? <AnnotationPenIcon className="size-5" style={{ color: radialIconTint('pen', p.presentation.theme) }} />
            : <Hand className="size-5" style={{ color: radialIconTint('select', p.presentation.theme) }} />}
          <span aria-hidden="true" data-testid="radial-current-color"
            className="radial-current-color-swatch absolute" style={{ backgroundColor: activeRadialColor }} />
          <span className="radial-mode-label absolute -bottom-1 rounded-full px-1.5 py-0.5 text-[8px] font-semibold tracking-wide">{p.inputMode === 'write' ? 'WRITE' : 'SCROLL'}</span>
        </button>
        <button type="button" data-testid="button-radial-grip-closed" aria-label={t('اسحب لتحريك الشريط', 'Drag to move toolbar')}
          disabled={p.presentation.locked} onPointerDown={onGripDown} onPointerUp={onGripUp} onPointerCancel={onGripUp} onKeyDown={onGripKey}
          className="radial-closed-grip absolute -bottom-7 grid size-6 place-items-center rounded-full text-muted-foreground touch-none cursor-grab disabled:cursor-not-allowed"><GripVertical className="size-3.5" /></button>
        <div className="absolute start-[60px] top-1">
          <QuickColorRack colors={p.quickColors} onColorsChange={p.onQuickColors}
            opacities={p.quickColorOpacities} onOpacitiesChange={p.onQuickColorOpacities}
            activeOpacity={SHAPES.includes(p.tool as ShapeTool) ? p.shapeOpacity : p.tool === 'text' ? p.textOpacity : p.drawingProfile.opacity}
            supportsOpacity={p.tool === 'pen' || p.tool === 'pencil' || p.tool === 'highlight' || p.tool === 'text' || SHAPES.includes(p.tool as ShapeTool)}
            onApply={p.onQuickColor} activeColor={p.color}
            theme={p.presentation.theme}
            testPrefix="radial-closed" side={p.state.dock === 'bottom' ? 'top' : 'bottom'} />
        </div>
      </>}
    </div>
    {open && !isMate && <div className="radial-utility-rail absolute left-1/2 flex max-w-[min(240px,calc(100vw-16px))] -translate-x-1/2 items-center justify-center gap-1.5 rounded-full border shadow-md"
      style={{ top: openSize + 6 }}>
       <span data-testid="radial-page-indicator" dir="ltr"
         className="whitespace-nowrap text-[9px] font-mono-num font-semibold text-foreground">{page + 1} / 3</span>
      <span className="whitespace-nowrap text-[9px] text-muted-foreground">{pageLabels[page]}</span>
      {page === 2 && <>
        <span aria-hidden className="h-4 w-px bg-border/80" />
        <button type="button" data-testid="radial-utility-menu" aria-label={t('أدوات إضافية', 'More toolbar actions')}
          aria-expanded={fly === 'utility'} onClick={(event) => toggleFly('utility', event)}
          className="grid size-8 place-items-center rounded-full hover:bg-secondary">
          {radialIconVisual('more', <MoreHorizontal className="size-5" style={{ strokeWidth: 2.7 }} />, 20)}
        </button>
      </>}
    </div>}
   </div>
   {radialFlyoutVisible && fly && createPortal(
     <div ref={flyRef} role="dialog" aria-label={t('خيارات الأداة', 'Tool options')} data-testid="radial-tool-options"
        className={cn(
           'toolbar-popover-surface fixed z-[120] flex max-w-[calc(100vw-16px)] flex-col overflow-hidden overscroll-contain rounded-2xl shadow-xl',
          radialToolSettings
            ? cn('radial-tool-settings-popover w-[min(340px,calc(100vw-16px))]', (fly === 'color' || fly === 'width') && 'radial-tool-settings-compact')
             : 'max-h-[min(68dvh,440px)] p-2.5',
           ['eraser', 'pen', 'pencil', 'highlight', 'shape', 'color', 'width', 'quickColors', 'pointer'].includes(fly)
            ? radialToolSettings ? '' : 'w-[min(320px,calc(100vw-16px))]'
            : 'w-60',
       )}
       data-toolbar-theme={p.presentation.theme} data-radial-flyout-side={flyPosition?.side ?? 'auto'} data-toolbar-tool-settings={radialToolSettings ? 'true' : undefined} dir="rtl"
        style={{ left: flyPosition?.left ?? 0, top: flyPosition?.top ?? 0, visibility: flyPosition ? 'visible' : 'hidden' }}>
          <div className={cn('flex items-center justify-between gap-2', radialToolSettings ? 'tool-settings-heading' : 'mb-1.5')}><strong className="text-xs">{fly === 'pen' ? t('إعدادات قلم الحبر', 'Ink pen') : fly === 'pencil' ? t('إعدادات قلم الرصاص', 'Pencil') : fly === 'shape' ? t('الأشكال', 'Shapes') : fly === 'highlight' ? t('التظليل', 'Highlighter') : fly === 'eraser' ? t('الممحاة', 'Eraser') : fly === 'color' ? t('اختيار اللون', 'Choose color') : fly === 'utility' ? t('أدوات إضافية', 'More actions') : fly === 'quickColors' ? t('تعديل الألوان السريعة', 'Edit quick colors') : fly === 'pointer' ? t('إعدادات مؤشر الليزر', 'Laser pointer settings') : t('المؤشر', 'Pointer')}</strong>
          <button type="button" data-testid="button-close-tool-options" aria-label={t('إغلاق الخيارات', 'Close options')} onClick={() => setFly(null)} className="grid size-6 place-items-center rounded-md hover:bg-secondary"><X className="size-3.5" /></button></div>
        <ToolSettingsPanel asChild variant="body" className="tool-settings-scroll">
          <div>
        {fly === 'utility' && <div className="grid grid-cols-4 gap-1">
          <button type="button" data-testid="radial-delete" aria-label={t('حذف المحدد', 'Delete selection')} title={t('حذف المحدد', 'Delete selection')} disabled={!p.selCount} onClick={p.onDelete} className="grid size-10 place-items-center rounded-lg hover:bg-secondary disabled:opacity-40"><Trash2 className="size-4" /></button>
          <button type="button" data-testid="radial-clear" aria-label={p.clearLabel} title={p.clearLabel} disabled={!p.canClear} onClick={p.onClear} className="grid size-10 place-items-center rounded-lg hover:bg-secondary disabled:opacity-40"><ClearIcon className="size-4" /></button>
          <button type="button" data-testid="radial-fullscreen" aria-label={p.fullscreen ? t('الخروج من ملء الشاشة', 'Exit fullscreen') : t('ملء الشاشة', 'Fullscreen')} title={p.fullscreen ? t('الخروج من ملء الشاشة', 'Exit fullscreen') : t('ملء الشاشة', 'Fullscreen')} onClick={p.onFullscreen} className="grid size-10 place-items-center rounded-lg hover:bg-secondary">{p.fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}</button>
          <button type="button" data-testid="radial-shortcuts" aria-label={t('الاختصارات والريموت', 'Shortcuts & remote')} title={t('الاختصارات والريموت', 'Shortcuts & remote')} onClick={() => { setFly(null); p.onOpenSettings(); }} className="grid size-10 place-items-center rounded-lg hover:bg-secondary"><Keyboard className="size-4" /></button>
          <button type="button" data-testid="radial-pen-settings" aria-label={t('إعدادات القلم', 'Pen settings')} title={t('إعدادات القلم', 'Pen settings')} onClick={() => { setFly(null); p.onOpenPenSettings(); }} className="grid size-10 place-items-center rounded-lg hover:bg-secondary"><PenTool className="size-4" /></button>
          <button type="button" data-testid="radial-toolbar-settings" aria-label={t('إعدادات الشريط', 'Toolbar settings')} title={t('إعدادات الشريط', 'Toolbar settings')} onClick={() => { setFly(null); p.onOpenToolbarSettings(); }} className="grid size-10 place-items-center rounded-lg hover:bg-secondary"><Move className="size-4" /></button>
          <button type="button" data-testid="radial-scroll-settings" aria-label={t('إعدادات سرعة التمرير', 'Scroll speed settings')} title={t('إعدادات سرعة التمرير', 'Scroll speed settings')} onClick={() => { setFly(null); p.onOpenScrollSettings(); }} className="grid size-10 place-items-center rounded-lg hover:bg-secondary"><MoveVertical className="size-4" /></button>
          <button type="button" data-testid="radial-hide" aria-label={t('إخفاء الشريط', 'Hide toolbar')} title={t('إخفاء الشريط', 'Hide toolbar')} onClick={() => { setFly(null); p.onHideToolbar(); }} className="grid size-10 place-items-center rounded-lg hover:bg-secondary"><EyeOff className="size-4" /></button>
        </div>}
        {fly === 'quickColors' && <QuickColorRack colors={p.quickColors} onColorsChange={p.onQuickColors}
          opacities={p.quickColorOpacities} onOpacitiesChange={p.onQuickColorOpacities}
          activeOpacity={SHAPES.includes(p.tool as ShapeTool) ? p.shapeOpacity : p.tool === 'text' ? p.textOpacity : p.drawingProfile.opacity}
          supportsOpacity={p.tool === 'pen' || p.tool === 'pencil' || p.tool === 'highlight' || p.tool === 'text' || SHAPES.includes(p.tool as ShapeTool)}
          onApply={p.onQuickColor} activeColor={p.color} theme={p.presentation.theme}
          testPrefix="radial-edit" side="bottom" />}
       {fly === 'pen' && <DrawingToolOptionsPanel p={p} profileKind="pen" onClose={() => setFly(null)} />}
       {fly === 'pencil' && <DrawingToolOptionsPanel p={p} profileKind="pencil" onClose={() => setFly(null)} />}
       {fly === 'highlight' && <DrawingToolOptionsPanel p={p} profileKind="highlight" onClose={() => setFly(null)} />}
        {fly === 'eraser' && <EraserOptionsPanel p={p} onClose={close} />}
        {fly === 'shape' && <div className="space-y-3">
          <ShapeToolPicker selected={p.shape} testPrefix="radial-shape" t={t}
            settings={p.shapeToolSettings} onStyleChange={p.onShapeToolStyleChange}
            onSetAsDefault={p.onSetShapeDefault} onApplyToAll={p.onApplyShapeStyleToAll}
            onSelect={(shape) => { p.onShape(shape); if (p.presentation.autoClose) close(); }} />
          {colorOptions('radial')}
        </div>}
        {fly === 'pointer' && <PresenterPointerOptionsPanel p={p} testPrefix="radial"
          onOpenSettings={() => { setFly(null); p.onOpenSettings(); }} />}
        {fly === 'width' && <div className="space-y-2">{widths}</div>}
        {fly === 'color' && <div className="space-y-3">
          {colorOptions('radial')}
          {widths}
        </div>}
          </div>
        </ToolSettingsPanel>
     </div>,
     document.body,
   )}
  </>;
}

function DockBtn({ id, cur, label, onPick, children }: { id: Dock; cur: Dock; label: string; onPick: (d: Dock) => void; children: ReactNode }) {
  return (
    <button type="button" data-testid={`button-dock-${id}`} aria-label={label} title={label} aria-pressed={cur === id} onClick={() => onPick(id)}
      className={cn('size-10 grid place-items-center rounded-lg transition-colors', cur === id ? 'bg-[hsl(var(--gold))] text-[hsl(220_45%_10%)]' : 'text-muted-foreground hover:bg-secondary hover:text-foreground')}>
      {children}
    </button>
  );
}

function TBtn({ children, label, shortcut, onClick, active, disabled, testId, side, more, expanded, className }: {
  children: ReactNode; label: string; shortcut?: string; onClick: () => void; active?: boolean; disabled?: boolean;
  testId: string; side: 'top' | 'bottom' | 'left' | 'right'; more?: boolean; expanded?: boolean; className?: string;
}) {
  const [penHovered, setPenHovered] = useState(false);
  const updatePenHover = (event: React.PointerEvent<HTMLButtonElement>) => {
    setPenHovered(event.pointerType === 'pen' && event.buttons === 0);
  };
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-testid={testId}
          aria-label={shortcut ? `${label} (${shortcut})` : label}
          aria-pressed={active}
          aria-expanded={expanded}
          data-pen-hovered={penHovered ? 'true' : undefined}
          onPointerEnter={updatePenHover}
          onPointerMove={updatePenHover}
          onPointerLeave={() => setPenHovered(false)}
          onPointerDown={() => setPenHovered(false)}
          onClick={onClick}
          disabled={disabled}
          className={cn(
            'toolbar-action relative shrink-0 size-8 grid place-items-center rounded-lg transition-[background-color,color,box-shadow,filter] duration-150 active:brightness-110',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[hsl(var(--gold))] disabled:opacity-30 disabled:pointer-events-none',
            active ? 'bg-primary text-primary-foreground shadow-[inset_0_-2px_0_hsl(var(--gold))]' : 'text-[hsl(216_16%_68%)]',
            className,
          )}
        >
          {children}
          {more && active && <span aria-hidden className="absolute bottom-1 end-1 size-0 border-s-[4px] border-t-[4px] border-s-transparent border-t-transparent border-b-[4px] border-b-[hsl(var(--gold))] border-e-[4px] border-e-[hsl(var(--gold))]" />}
        </button>
      </TooltipTrigger>
      <TooltipContent side={side}>{label}{shortcut && <span className="opacity-60 font-mono-num ms-1.5">{shortcut}</span>}</TooltipContent>
    </Tooltip>
  );
}

/** Resolves the 'auto' toolbar theme to the app theme; light/dark choices pass through. */
export function resolveToolbarPresentationTheme(presentation: ToolbarPresentation, appTheme: ToolbarTheme): ToolbarPresentation & { theme: ToolbarTheme } {
  return { ...presentation, theme: presentation.theme === 'auto' ? appTheme : presentation.theme };
}
