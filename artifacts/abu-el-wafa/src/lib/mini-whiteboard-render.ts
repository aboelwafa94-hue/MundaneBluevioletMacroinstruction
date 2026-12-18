import type { MiniWhiteboardImageFit } from './mini-whiteboard';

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

export function miniWhiteboardImageBounds(input: {
  fit?: MiniWhiteboardImageFit;
  sourceWidth: number;
  sourceHeight: number;
  width: number;
  height: number;
  scaleX?: number;
  scaleY?: number;
}) {
  const sourceWidth = Math.max(1, input.sourceWidth * Math.max(0.01, input.scaleX ?? 1));
  const sourceHeight = Math.max(1, input.sourceHeight * Math.max(0.01, input.scaleY ?? 1));
  const width = Math.max(1, input.width);
  const height = Math.max(1, input.height);
  const fit = input.fit ?? 'cover';
  if (fit === 'fill') return { x: 0, y: 0, width, height };
  if (fit === 'original') return { x: (width - sourceWidth) / 2, y: 0, width: sourceWidth, height: sourceHeight };
  const ratio = fit === 'contain'
    ? Math.min(width / sourceWidth, height / sourceHeight)
    : Math.max(width / sourceWidth, height / sourceHeight);
  const imageWidth = sourceWidth * ratio;
  const imageHeight = sourceHeight * ratio;
  return {
    x: (width - imageWidth) / 2,
    y: fit === 'contain' ? (height - imageHeight) / 2 : 0,
    width: imageWidth,
    height: imageHeight,
  };
}

export function miniWhiteboardBackgroundStyle(input: {
  template: string;
  backgroundColor: string;
  lineColor: string;
  lineSpacing: number;
  lineOpacity: number;
  imageDataUrl?: string;
  imageFit?: MiniWhiteboardImageFit;
}): React.CSSProperties {
  const spacing = Math.max(12, Math.min(96, input.lineSpacing));
  const ink = input.lineColor;
  const alpha = Math.max(0, Math.min(100, input.lineOpacity)) / 100;
  const style: React.CSSProperties = { backgroundColor: input.backgroundColor };
  const imageSize = input.imageFit === 'contain' ? 'contain'
    : input.imageFit === 'fill' ? '100% 100%'
      : input.imageFit === 'original' ? 'auto' : 'cover';
  const imagePosition = input.imageFit === 'contain' ? 'center center' : 'center top';
  if (input.imageDataUrl) {
    style.backgroundImage = `url("${input.imageDataUrl}")`;
    style.backgroundSize = imageSize;
    style.backgroundPosition = imagePosition;
    style.backgroundRepeat = 'no-repeat';
  }
  if (input.template === 'ruled') {
    style.backgroundImage = `${input.imageDataUrl ? `url("${input.imageDataUrl}"), ` : ''}linear-gradient(to bottom, transparent calc(100% - 1px), color-mix(in srgb, ${ink} ${alpha * 100}%, transparent) calc(100% - 1px))`;
    style.backgroundSize = `${input.imageDataUrl ? `${imageSize}, ` : ''}100% ${spacing}px`;
    style.backgroundPosition = `${input.imageDataUrl ? `${imagePosition}, ` : ''}0 0`;
    if (input.imageDataUrl) style.backgroundRepeat = 'no-repeat, repeat';
  } else if (input.template === 'grid') {
    style.backgroundImage = `${input.imageDataUrl ? `url("${input.imageDataUrl}"), ` : ''}linear-gradient(to right, color-mix(in srgb, ${ink} ${alpha * 100}%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, ${ink} ${alpha * 100}%, transparent) 1px, transparent 1px)`;
    style.backgroundSize = `${input.imageDataUrl ? `${imageSize}, ` : ''}${spacing}px ${spacing}px, ${spacing}px ${spacing}px`;
    style.backgroundPosition = `${input.imageDataUrl ? `${imagePosition}, ` : ''}0 0, 0 0`;
    if (input.imageDataUrl) style.backgroundRepeat = 'no-repeat, repeat, repeat';
  } else if (input.template === 'dot-grid') {
    style.backgroundImage = `${input.imageDataUrl ? `url("${input.imageDataUrl}"), ` : ''}radial-gradient(color-mix(in srgb, ${ink} ${alpha * 100}%, transparent) 1px, transparent 1.25px)`;
    style.backgroundSize = `${input.imageDataUrl ? `${imageSize}, ` : ''}${spacing}px ${spacing}px`;
    style.backgroundPosition = `${input.imageDataUrl ? `${imagePosition}, ` : ''}center`;
    if (input.imageDataUrl) style.backgroundRepeat = 'no-repeat, repeat';
  }
  return style;
}
