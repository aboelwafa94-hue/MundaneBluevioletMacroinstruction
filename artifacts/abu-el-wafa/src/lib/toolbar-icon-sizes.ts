export type ToolbarIconSizes = { matepad: number; radial: number; dock: number };
export const DEFAULT_TOOLBAR_ICON_SIZES: ToolbarIconSizes = { matepad: 18, radial: 18, dock: 18 };

export function normalizeToolbarIconSizes(value: unknown): ToolbarIconSizes {
  const candidate = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<ToolbarIconSizes>
    : {};
  const normalize = (size: unknown, fallback: number) => Number.isFinite(size)
    ? Math.max(12, Math.min(32, Math.round(Number(size))))
    : fallback;
  return {
    matepad: normalize(candidate.matepad, DEFAULT_TOOLBAR_ICON_SIZES.matepad),
    radial: normalize(candidate.radial, DEFAULT_TOOLBAR_ICON_SIZES.radial),
    dock: normalize(candidate.dock, DEFAULT_TOOLBAR_ICON_SIZES.dock),
  };
}
