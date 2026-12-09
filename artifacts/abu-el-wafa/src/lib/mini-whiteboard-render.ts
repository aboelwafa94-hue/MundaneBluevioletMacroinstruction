export async function captureOrientedPdfCanvas(
  source: HTMLCanvasElement,
  rotation: number,
): Promise<Blob> {
  const bitmap = typeof createImageBitmap === 'function'
    ? await createImageBitmap(source)
    : await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('تعذر تجهيز صورة صفحة PDF'));
      image.src = source.toDataURL('image/png');
    });
  const normalizedRotation = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360;
  const swapsDimensions = normalizedRotation === 90 || normalizedRotation === 270;
  const canvas = document.createElement('canvas');
  canvas.width = swapsDimensions ? source.height : source.width;
  canvas.height = swapsDimensions ? source.width : source.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('تعذر تجهيز صورة صفحة PDF');
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(normalizedRotation * Math.PI / 180);
  context.drawImage(bitmap, -source.width / 2, -source.height / 2);
  if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close();
  try {
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('تعذر حفظ صورة صفحة PDF')), 'image/jpeg', 0.94);
    });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function miniWhiteboardBackgroundStyle(input: {
  template: string;
  backgroundColor: string;
  lineColor: string;
  lineSpacing: number;
  lineOpacity: number;
  imageDataUrl?: string;
}): React.CSSProperties {
  const spacing = Math.max(12, Math.min(96, input.lineSpacing));
  const ink = input.lineColor;
  const alpha = Math.max(0, Math.min(100, input.lineOpacity)) / 100;
  const style: React.CSSProperties = { backgroundColor: input.backgroundColor };
  if (input.imageDataUrl) {
    style.backgroundImage = `url("${input.imageDataUrl}")`;
    // Cover the live extension box so the image scales with width and grows as the space is extended.
    // Keep its aspect ratio intact; any crop is preferable to distorting user-provided artwork.
    style.backgroundSize = 'cover';
    style.backgroundPosition = 'center top';
  }
  if (input.template === 'ruled') {
    style.backgroundImage = `${input.imageDataUrl ? `url("${input.imageDataUrl}"), ` : ''}linear-gradient(to bottom, transparent calc(100% - 1px), color-mix(in srgb, ${ink} ${alpha * 100}%, transparent) calc(100% - 1px))`;
    style.backgroundSize = `${input.imageDataUrl ? 'cover, ' : ''}100% ${spacing}px`;
    style.backgroundPosition = `${input.imageDataUrl ? 'center top, ' : ''}0 0`;
  } else if (input.template === 'grid') {
    style.backgroundImage = `${input.imageDataUrl ? `url("${input.imageDataUrl}"), ` : ''}linear-gradient(to right, color-mix(in srgb, ${ink} ${alpha * 100}%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, ${ink} ${alpha * 100}%, transparent) 1px, transparent 1px)`;
    style.backgroundSize = `${input.imageDataUrl ? `cover, ` : ''}${spacing}px ${spacing}px, ${spacing}px ${spacing}px`;
    style.backgroundPosition = `${input.imageDataUrl ? 'center top, ' : ''}0 0, 0 0`;
  } else if (input.template === 'dot-grid') {
    style.backgroundImage = `${input.imageDataUrl ? `url("${input.imageDataUrl}"), ` : ''}radial-gradient(color-mix(in srgb, ${ink} ${alpha * 100}%, transparent) 1px, transparent 1.25px)`;
    style.backgroundSize = `${input.imageDataUrl ? 'cover, ' : ''}${spacing}px ${spacing}px`;
    style.backgroundPosition = `${input.imageDataUrl ? 'center top, ' : ''}center`;
  }
  return style;
}
