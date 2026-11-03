export const MAX_PPTX_FILE_BYTES: number;
export function isPptxFilename(name: unknown): boolean;
export function pptxFileSizeError(size: number): string | null;
export function pptxPageDimensions(
  widthEmu: number,
  heightEmu: number,
  renderWidth?: number,
): { width: number; height: number };
export function safePptxDownloadName(title: unknown, extension: string): string;
