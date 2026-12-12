export type ClosedRadialItem =
  | 'quickColor1' | 'quickColor2' | 'quickColor3'
  | 'quickWidth1' | 'quickWidth2' | 'quickWidth3' | 'widthSettings' | 'inputMode'
  | 'select' | 'pen' | 'highlight' | 'eraser' | 'shapes' | 'text' | 'laser' | 'teacherTools'
  | 'library' | 'whiteboard' | 'calculator' | 'files' | 'fullscreen'
  | 'scroll-settings' | 'pen-settings' | 'shortcuts' | 'toolbar-settings'
  | 'previous-page' | 'next-page' | 'undo' | 'redo' | 'zoom-in' | 'zoom-out'
  | 'fit-width' | 'fit-page' | 'zoom-lock' | 'geometry-tools' | 'clear-page'
  | 'delete-selection' | 'clear-laser-dot' | 'toggle-toolbar';

export const CLOSED_RADIAL_ITEM_IDS: readonly ClosedRadialItem[];
export const DEFAULT_CLOSED_RADIAL_ITEMS: readonly ClosedRadialItem[];
export function normalizeClosedRadialItems(value: unknown): ClosedRadialItem[];
export function toggleClosedRadialItem(value: unknown, item: ClosedRadialItem, checked: boolean): ClosedRadialItem[];
export function moveClosedRadialItem(value: unknown, item: ClosedRadialItem, delta: number): ClosedRadialItem[];
export function closedRadialOrbitRadius(count: number, spacingFactor?: number, minimumSpacing?: number): number;
export function closedRadialDragDelta(deltaY: number, itemExtent?: number): number;
