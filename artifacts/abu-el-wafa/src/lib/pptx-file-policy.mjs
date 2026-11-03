export const MAX_PPTX_FILE_BYTES = 100 * 1024 * 1024;

export function isPptxFilename(name) {
  return typeof name === 'string' && /\.pptx$/i.test(name.trim());
}

export function pptxFileSizeError(size) {
  if (!Number.isFinite(size) || size < 0) return 'Invalid file size';
  if (size > MAX_PPTX_FILE_BYTES) return 'PPTX_TOO_LARGE';
  return null;
}

export function pptxPageDimensions(widthEmu, heightEmu, renderWidth = 1280) {
  if (
    !Number.isFinite(widthEmu) || !Number.isFinite(heightEmu) ||
    widthEmu <= 0 || heightEmu <= 0 || !Number.isFinite(renderWidth) || renderWidth <= 0
  ) {
    return { width: 1280, height: 720 };
  }
  return {
    width: Math.round(renderWidth),
    height: Math.max(1, Math.round(renderWidth * heightEmu / widthEmu)),
  };
}

export function safePptxDownloadName(title, extension) {
  const base = typeof title === 'string' ? title.trim() : '';
  const safe = base
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/[. ]+$/g, '')
    .slice(0, 120);
  return `${safe || 'presentation'}.${extension}`;
}
