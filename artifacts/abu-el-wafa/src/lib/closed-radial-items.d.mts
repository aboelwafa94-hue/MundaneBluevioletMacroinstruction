export type ClosedRadialItem =
  | 'quickColor1' | 'quickColor2' | 'quickColor3'
  | 'quickWidth1' | 'quickWidth2' | 'quickWidth3' | 'widthSettings' | 'inputMode'
  | 'select' | 'pen' | 'highlight' | 'eraser' | 'shapes' | 'text';

export const CLOSED_RADIAL_ITEM_IDS: readonly ClosedRadialItem[];
export const DEFAULT_CLOSED_RADIAL_ITEMS: readonly ClosedRadialItem[];
export function normalizeClosedRadialItems(value: unknown): ClosedRadialItem[];
export function toggleClosedRadialItem(value: unknown, item: ClosedRadialItem, checked: boolean): ClosedRadialItem[];
export function moveClosedRadialItem(value: unknown, item: ClosedRadialItem, delta: number): ClosedRadialItem[];
export function closedRadialOrbitRadius(count: number, spacingFactor?: number, minimumSpacing?: number): number;
