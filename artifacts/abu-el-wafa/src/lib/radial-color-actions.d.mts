export function isRepeatedQuickColorTap(previousColor: string | null | undefined, nextColor: string): boolean;
export function replaceQuickColorSlot(
  colors: readonly string[] | null | undefined,
  index: number,
  color: string,
): [string, string, string] | null;
export function replacePaletteColorSlot(
  colors: readonly string[] | null | undefined,
  index: number,
  color: string,
): string[] | null;
export function movePaletteColorSlot(
  colors: readonly string[] | null | undefined,
  fromIndex: number,
  toIndex: number,
): string[] | null;
