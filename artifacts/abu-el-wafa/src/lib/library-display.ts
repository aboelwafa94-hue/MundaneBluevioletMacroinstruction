export const LIBRARY_PREFERENCES_KEY = 'aew:library';
export const DEFAULT_LIBRARY_DENSITY = 'medium' as const;

export type LibraryDensity = 'large' | 'medium' | 'compact';

export const LIBRARY_DENSITY_LAYOUTS: Record<LibraryDensity, {
  minCardWidth: number;
  columnGap: number;
  rowGap: number;
}> = {
  large: { minCardWidth: 180, columnGap: 20, rowGap: 28 },
  medium: { minCardWidth: 148, columnGap: 14, rowGap: 20 },
  compact: { minCardWidth: 112, columnGap: 10, rowGap: 14 },
};

export function normalizeLibraryDensity(value: unknown): LibraryDensity {
  return value === 'large' || value === 'compact' || value === 'medium'
    ? value
    : DEFAULT_LIBRARY_DENSITY;
}

export function libraryGridStyle(density: LibraryDensity) {
  const { minCardWidth, columnGap, rowGap } = LIBRARY_DENSITY_LAYOUTS[density];
  return {
    gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${minCardWidth}px), 1fr))`,
    columnGap: `${columnGap}px`,
    rowGap: `${rowGap}px`,
  };
}

