export type ClosedRadialItem =
  | 'quickColor1' | 'quickColor2' | 'quickColor3' | 'inputMode'
  | 'select' | 'pen' | 'highlight' | 'eraser' | 'shapes' | 'text';

export const CLOSED_RADIAL_ITEM_IDS: readonly ClosedRadialItem[];
export const DEFAULT_CLOSED_RADIAL_ITEMS: readonly ClosedRadialItem[];
export const MAX_CLOSED_RADIAL_ITEMS: 4;
export function normalizeClosedRadialItems(value: unknown): ClosedRadialItem[];
export function toggleClosedRadialItem(value: unknown, item: ClosedRadialItem, checked: boolean): ClosedRadialItem[];
export function moveClosedRadialItem(value: unknown, item: ClosedRadialItem, delta: number): ClosedRadialItem[];
