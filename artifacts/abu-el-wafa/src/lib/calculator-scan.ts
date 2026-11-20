export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CaptureCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DocumentScanSource {
  canvas: HTMLCanvasElement;
  pageNumber: number;
  kind: 'pdf' | 'pptx' | 'image-note' | 'whiteboard';
  rotation?: number;
  dispose?: () => void;
}

export interface WorkspaceScanSurface {
  kind: 'image-note' | 'whiteboard';
  pageNumber: number;
  rotation?: number;
  image?: HTMLImageElement | null;
  background?: HTMLElement | null;
  annotationSvg?: SVGSVGElement | null;
  overlayCanvas?: HTMLCanvasElement | null;
}

const MAX_WORKSPACE_SCAN_PIXELS = 16_000_000;
const MAX_WORKSPACE_SCAN_SIDE = 6_000;

function scanSurfaceDimensions(surface: WorkspaceScanSurface) {
  const viewBox = surface.annotationSvg?.getAttribute('viewBox')
    ?.trim().split(/[\s,]+/).map(Number);
  const viewBoxWidth = viewBox && viewBox.length === 4 && Number.isFinite(viewBox[2]) ? viewBox[2] : 0;
  const viewBoxHeight = viewBox && viewBox.length === 4 && Number.isFinite(viewBox[3]) ? viewBox[3] : 0;
  const width = Math.max(
    0,
    viewBoxWidth,
    surface.image?.naturalWidth ?? 0,
    surface.overlayCanvas?.width ?? 0,
  );
  const height = Math.max(
    0,
    viewBoxHeight,
    surface.image?.naturalHeight ?? 0,
    surface.overlayCanvas?.height ?? 0,
  );
  if (!width || !height) return null;
  const scale = Math.min(
    1,
    MAX_WORKSPACE_SCAN_SIDE / width,
    MAX_WORKSPACE_SCAN_SIDE / height,
    Math.sqrt(MAX_WORKSPACE_SCAN_PIXELS / (width * height)),
  );
  return {
    width,
    height,
    outputWidth: Math.max(1, Math.round(width * scale)),
    outputHeight: Math.max(1, Math.round(height * scale)),
  };
}

async function drawWorkspaceAnnotations(
  context: CanvasRenderingContext2D,
  source: SVGSVGElement,
  width: number,
  height: number,
) {
  const copy = source.cloneNode(false) as SVGSVGElement;
  copy.removeAttribute('class');
  copy.removeAttribute('style');
  copy.removeAttribute('data-testid');
  copy.removeAttribute('data-annotation-key');
  copy.removeAttribute('data-tool');
  copy.removeAttribute('data-interactive');
  copy.removeAttribute('tabindex');
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', String(width));
  copy.setAttribute('height', String(height));
  copy.setAttribute('viewBox', `0 0 ${width} ${height}`);
  copy.setAttribute('preserveAspectRatio', 'none');

  for (const child of Array.from(source.children)) {
    if (!child.hasAttribute('data-annotation-object-id')) continue;
    const clonedChild = child.cloneNode(true) as SVGElement;
    clonedChild.removeAttribute('data-annotation-object-id');
    copy.append(clonedChild);
  }

  if (!copy.children.length) return;
  for (const element of Array.from(copy.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      if (/^on/i.test(attribute.name) || attribute.name === 'data-testid') {
        element.removeAttribute(attribute.name);
      } else if (attribute.name === 'href' || attribute.name === 'xlink:href') {
        const value = attribute.value.trim();
        const safeEmbeddedImage = /^data:image\/(?:png|jpeg|webp|gif|bmp|avif);/i.test(value);
        if (value && !value.startsWith('#') && !value.startsWith('blob:') && !safeEmbeddedImage) {
          element.removeAttribute(attribute.name);
        }
      }
    }
  }

  const svgBlob = new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml;charset=utf-8' });
  try {
    const bitmap = await createImageBitmap(svgBlob);
    try { context.drawImage(bitmap, 0, 0, width, height); } finally { bitmap.close(); }
  } catch {
    const url = URL.createObjectURL(svgBlob);
    const image = new Image();
    try {
      image.src = url;
      await image.decode();
      context.drawImage(image, 0, 0, width, height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/**
 * Builds a temporary in-memory crop source from an image note or whiteboard.
 * It is never persisted; only the selected crop and recognized text live in
 * the scan workflow, matching the existing local-only OCR privacy boundary.
 */
export async function createWorkspaceScanSource(surface: WorkspaceScanSurface): Promise<DocumentScanSource | null> {
  if (surface.kind === 'image-note' && !surface.image && !surface.annotationSvg?.querySelector('[data-annotation-object-id]')) return null;
  if (surface.image && !surface.image.complete) {
    try { await surface.image.decode(); } catch { return null; }
  }
  const dimensions = scanSurfaceDimensions(surface);
  if (!dimensions) return null;

  const canvas = document.createElement('canvas');
  canvas.width = dimensions.outputWidth;
  canvas.height = dimensions.outputHeight;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.scale(canvas.width / dimensions.width, canvas.height / dimensions.height);

  if (surface.kind === 'whiteboard') {
    const color = surface.background ? getComputedStyle(surface.background).backgroundColor : '#ffffff';
    context.fillStyle = color && color !== 'rgba(0, 0, 0, 0)' ? color : '#ffffff';
    context.fillRect(0, 0, dimensions.width, dimensions.height);
    if (surface.overlayCanvas?.width && surface.overlayCanvas.height) {
      context.globalAlpha = 0.22;
      context.drawImage(surface.overlayCanvas, 0, 0, dimensions.width, dimensions.height);
      context.globalAlpha = 1;
    }
  } else {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, dimensions.width, dimensions.height);
    if (surface.image?.naturalWidth && surface.image.naturalHeight) {
      context.drawImage(surface.image, 0, 0, dimensions.width, dimensions.height);
    }
  }
  if (surface.annotationSvg) {
    try {
      await drawWorkspaceAnnotations(context, surface.annotationSvg, dimensions.width, dimensions.height);
    } catch {
      canvas.width = 0;
      canvas.height = 0;
      return null;
    }
  }

  return {
    canvas,
    pageNumber: surface.pageNumber,
    kind: surface.kind,
    rotation: surface.rotation,
    dispose: () => { canvas.width = 0; canvas.height = 0; },
  };
}

/** Mirrors the page-slot rotation so selection coordinates match the visible page. */
export function rotateDocumentCanvas(
  source: HTMLCanvasElement,
  degrees = 0,
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
): HTMLCanvasElement {
  const rotation = ((Math.round(degrees / 90) * 90) % 360 + 360) % 360;
  if (rotation === 0) return source;
  const canvas = createCanvas();
  canvas.width = rotation === 90 || rotation === 270 ? source.height : source.width;
  canvas.height = rotation === 90 || rotation === 270 ? source.width : source.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('تعذر تجهيز اتجاه الصفحة للقص.');
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(rotation * Math.PI / 180);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

export interface ScanHistoryEntry {
  id: string;
  createdAt: number;
  expression: string;
}

const SCAN_HISTORY_KEY = 'aew:calculator-scan-history:v1';
const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EASTERN_ARABIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const SUPERSCRIPT_DIGITS: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
};

export function fitVideoRect(
  containerWidth: number,
  containerHeight: number,
  videoWidth: number,
  videoHeight: number,
) {
  if ([containerWidth, containerHeight, videoWidth, videoHeight].some((value) => !Number.isFinite(value) || value <= 0)) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const scale = Math.min(containerWidth / videoWidth, containerHeight / videoHeight);
  const width = Math.min(containerWidth, videoWidth * scale);
  const height = Math.min(containerHeight, videoHeight * scale);
  return {
    x: Math.max(0, (containerWidth - width) / 2),
    y: Math.max(0, (containerHeight - height) / 2),
    width,
    height,
  };
}

export function pointInCaptureRect(clientX: number, clientY: number, rect: DOMRect | { left: number; top: number; width: number; height: number }) {
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
  };
}

export function rectFromPoints(start: { x: number; y: number }, end: { x: number; y: number }): NormalizedRect {
  const left = Math.min(start.x, end.x);
  const top = Math.min(start.y, end.y);
  return {
    x: left,
    y: top,
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

export function moveNormalizedRect(rect: NormalizedRect, dx: number, dy: number): NormalizedRect {
  return {
    ...rect,
    x: Math.max(0, Math.min(1 - rect.width, rect.x + dx)),
    y: Math.max(0, Math.min(1 - rect.height, rect.y + dy)),
  };
}

export type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se';

export function resizeNormalizedRect(
  rect: NormalizedRect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  minWidth: number,
  minHeight: number,
): NormalizedRect {
  let left = rect.x;
  let right = rect.x + rect.width;
  let top = rect.y;
  let bottom = rect.y + rect.height;

  if (handle.includes('w')) left = Math.max(0, Math.min(right - minWidth, left + dx));
  if (handle.includes('e')) right = Math.min(1, Math.max(left + minWidth, right + dx));
  if (handle.includes('n')) top = Math.max(0, Math.min(bottom - minHeight, top + dy));
  if (handle.includes('s')) bottom = Math.min(1, Math.max(top + minHeight, bottom + dy));

  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function toCaptureCrop(rect: NormalizedRect, videoWidth: number, videoHeight: number): CaptureCrop | null {
  if (videoWidth <= 0 || videoHeight <= 0 || rect.width <= 0 || rect.height <= 0) return null;
  const epsilon = 1e-7;
  const x = Math.max(0, Math.min(videoWidth - 1, Math.floor(rect.x * videoWidth + epsilon)));
  const y = Math.max(0, Math.min(videoHeight - 1, Math.floor(rect.y * videoHeight + epsilon)));
  const right = Math.max(x + 1, Math.min(videoWidth, Math.ceil((rect.x + rect.width) * videoWidth - epsilon)));
  const bottom = Math.max(y + 1, Math.min(videoHeight, Math.ceil((rect.y + rect.height) * videoHeight - epsilon)));
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * Draws directly from the unadorned screen-share video. The selection overlay is
 * a separate DOM layer and is intentionally never passed to drawImage.
 */
export function cropVideoSelection(
  video: Pick<HTMLVideoElement, 'videoWidth' | 'videoHeight'>,
  rect: NormalizedRect,
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
): HTMLCanvasElement | null {
  const crop = toCaptureCrop(rect, video.videoWidth, video.videoHeight);
  if (!crop) return null;
  const canvas = createCanvas();
  canvas.width = crop.width;
  canvas.height = crop.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('تعذر تجهيز مساحة قصّ الصورة.');
  context.drawImage(video as HTMLVideoElement, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
  return canvas;
}

/** Crops pixels directly from the already-rendered active PDF/PPTX page canvas. */
export function cropCanvasSelection(
  source: Pick<HTMLCanvasElement, 'width' | 'height'>,
  rect: NormalizedRect,
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
): HTMLCanvasElement | null {
  const crop = toCaptureCrop(rect, source.width, source.height);
  if (!crop) return null;
  const canvas = createCanvas();
  canvas.width = crop.width;
  canvas.height = crop.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('تعذر تجهيز مساحة قصّ الصورة.');
  context.drawImage(source as HTMLCanvasElement, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
  return canvas;
}

export function normalizeOcrMathText(source: string): string {
  let text = source
    .replace(/جتا\s*⁻¹/g, 'acos')
    .replace(/جا\s*⁻¹/g, 'asin')
    .replace(/ظا\s*⁻¹/g, 'atan')
    .replace(/(?<![A-Za-z])sin\s*⁻¹/gi, 'asin')
    .replace(/(?<![A-Za-z])cos\s*⁻¹/gi, 'acos')
    .replace(/(?<![A-Za-z])tan\s*⁻¹/gi, 'atan')
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_INDIC_DIGITS.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(EASTERN_ARABIC_DIGITS.indexOf(digit)))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (digit) => `^${SUPERSCRIPT_DIGITS[digit]}`)
    .replace(/[₀-₉]/g, (digit) => `_${String.fromCharCode(48 + digit.charCodeAt(0) - '₀'.charCodeAt(0))}`)
    .replace(/[×·⋅]/g, '*')
    .replace(/[÷⁄／]/g, '/')
    .replace(/[−–—﹣]/g, '-')
    .replace(/[٫]/g, '.')
    .replace(/[،؛]/g, ',')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .replace(/(?<![\p{L}])جتا(?=\s*[0-9(])/gu, 'cos')
    .replace(/(?<![\p{L}])جا(?=\s*[0-9(])/gu, 'sin')
    .replace(/(?<![\p{L}])ظا(?=\s*[0-9(])/gu, 'tan')
    .replace(/(?<![\p{L}])لو(?=\s*[0-9(])/gu, 'log')
    .replace(/(?<![\p{L}])لن(?=\s*[0-9(])/gu, 'ln')
    .replace(/sqrt\s*([A-Za-z0-9]+)/g, 'sqrt($1)')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ');
  return text.replace(/[ \t]{2,}/g, ' ').trim();
}

function percentile(histogram: Uint32Array, total: number, fraction: number) {
  const target = total * fraction;
  let sum = 0;
  for (let i = 0; i < histogram.length; i++) {
    sum += histogram[i] ?? 0;
    if (sum >= target) return i;
  }
  return histogram.length - 1;
}

export function enhanceGrayscalePixels(width: number, height: number, input: Uint8ClampedArray): Uint8ClampedArray {
  const pixelCount = width * height;
  if (!width || !height || input.length < pixelCount * 4) return new Uint8ClampedArray(input);

  const gray = new Uint8Array(pixelCount);
  const histogram = new Uint32Array(256);
  for (let index = 0; index < pixelCount; index++) {
    const offset = index * 4;
    const value = Math.round(input[offset] * 0.299 + input[offset + 1] * 0.587 + input[offset + 2] * 0.114);
    gray[index] = value;
    histogram[value]++;
  }
  let low = percentile(histogram, pixelCount, 0.04);
  let high = percentile(histogram, pixelCount, 0.98);
  if (high - low < 12) {
    let min = 0;
    while (min < 255 && histogram[min] === 0) min++;
    let max = 255;
    while (max > 0 && histogram[max] === 0) max--;
    if (max - min < 12) {
      const grayscale = new Uint8ClampedArray(input.length);
      for (let index = 0; index < pixelCount; index++) {
        const offset = index * 4;
        const value = gray[index];
        grayscale[offset] = value;
        grayscale[offset + 1] = value;
        grayscale[offset + 2] = value;
        grayscale[offset + 3] = input[offset + 3];
      }
      return grayscale;
    }
    low = min;
    high = max;
  }
  const span = high - low;
  const contrasted = new Uint8Array(pixelCount);
  for (let index = 0; index < pixelCount; index++) {
    contrasted[index] = Math.max(0, Math.min(255, Math.round(((gray[index] - low) / span) * 255)));
  }

  // A small cross blur only damps isolated sensor/screenshot specks; blending it
  // lightly with the original retains thin fraction bars and radical strokes.
  const denoised = new Uint8ClampedArray(input.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      let sum = contrasted[index] * 2;
      let weight = 2;
      if (x > 0) { sum += contrasted[index - 1]; weight++; }
      if (x + 1 < width) { sum += contrasted[index + 1]; weight++; }
      if (y > 0) { sum += contrasted[index - width]; weight++; }
      if (y + 1 < height) { sum += contrasted[index + width]; weight++; }
      const value = Math.round(contrasted[index] * 0.65 + (sum / weight) * 0.35);
      const offset = index * 4;
      denoised[offset] = value;
      denoised[offset + 1] = value;
      denoised[offset + 2] = value;
      denoised[offset + 3] = input[offset + 3];
    }
  }
  return denoised;
}

function grayscaleAt(data: Uint8ClampedArray, width: number, x: number, y: number) {
  const offset = (y * width + x) * 4;
  return data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114;
}

/** Estimates only small page skew (±4°); large rotation is left for manual review. */
export function estimateDeskewDegrees(width: number, height: number, data: Uint8ClampedArray): number {
  if (width < 30 || height < 20 || data.length < width * height * 4) return 0;
  const step = Math.max(1, Math.ceil(Math.max(width, height) / 360));
  const samples: Array<[number, number]> = [];
  const centerX = width / 2;
  for (let y = 1; y < height - 1; y += step) {
    for (let x = 1; x < width - 1; x += step) {
      if (grayscaleAt(data, width, x, y) < 170) samples.push([x - centerX, y]);
    }
  }
  if (samples.length < 20) return 0;

  let bestAngle = 0;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let angle = -4; angle <= 4.001; angle += 0.5) {
    const slope = Math.tan(angle * Math.PI / 180);
    const projection = new Uint32Array(Math.ceil(height + width * 0.08));
    for (const [x, y] of samples) {
      const row = Math.max(0, Math.min(projection.length - 1, Math.round(y - slope * x)));
      projection[row]++;
    }
    let score = 0;
    for (const count of projection) score += count * count;
    if (score > bestScore) { bestScore = score; bestAngle = angle; }
  }
  return Math.abs(bestAngle) < 0.4 ? 0 : bestAngle;
}

export function preprocessScanCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const sourceContext = source.getContext('2d', { willReadFrequently: true });
  if (!sourceContext || !source.width || !source.height) throw new Error('الصورة الملتقطة فارغة.');
  const pixels = sourceContext.getImageData(0, 0, source.width, source.height);
  const enhanced = enhanceGrayscalePixels(source.width, source.height, pixels.data);
  pixels.data.set(enhanced);
  sourceContext.putImageData(pixels, 0, 0);

  const angle = estimateDeskewDegrees(source.width, source.height, enhanced);
  let prepared = source;
  if (angle) {
    const radians = -angle * Math.PI / 180;
    const outWidth = Math.ceil(source.width * Math.abs(Math.cos(radians)) + source.height * Math.abs(Math.sin(radians)));
    const outHeight = Math.ceil(source.height * Math.abs(Math.cos(radians)) + source.width * Math.abs(Math.sin(radians)));
    const rotated = document.createElement('canvas');
    rotated.width = outWidth;
    rotated.height = outHeight;
    const context = rotated.getContext('2d');
    if (context) {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, outWidth, outHeight);
      context.translate(outWidth / 2, outHeight / 2);
      context.rotate(radians);
      context.drawImage(source, -source.width / 2, -source.height / 2);
      prepared = rotated;
    }
  }

  // Upscale small screen crops for OCR, but cap work on the target low-memory PC.
  const pixelLimit = 1_500_000;
  const maxSide = 1800;
  const scale = Math.min(2, maxSide / Math.max(prepared.width, prepared.height), Math.sqrt(pixelLimit / (prepared.width * prepared.height)));
  if (scale > 1.05) {
    const scaled = document.createElement('canvas');
    scaled.width = Math.max(1, Math.round(prepared.width * scale));
    scaled.height = Math.max(1, Math.round(prepared.height * scale));
    const context = scaled.getContext('2d');
    if (context) {
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(prepared, 0, 0, scaled.width, scaled.height);
      prepared = scaled;
    }
  }
  return prepared;
}

export function readScanHistory(storage: Pick<Storage, 'getItem'> = localStorage): ScanHistoryEntry[] {
  try {
    const parsed = JSON.parse(storage.getItem(SCAN_HISTORY_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ScanHistoryEntry =>
      !!item && typeof item.id === 'string' && Number.isFinite(item.createdAt)
      && typeof item.expression === 'string' && item.expression.trim().length > 0,
    ).slice(0, 20);
  } catch {
    return [];
  }
}

export function saveScanHistory(
  expression: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
  now = Date.now(),
): ScanHistoryEntry[] {
  const cleaned = normalizeOcrMathText(expression);
  if (!cleaned) return readScanHistory(storage);
  const next = [
    { id: `${now}-${cleaned.length}`, createdAt: now, expression: cleaned },
    ...readScanHistory(storage).filter((item) => item.expression !== cleaned),
  ].slice(0, 20);
  try { storage.setItem(SCAN_HISTORY_KEY, JSON.stringify(next)); } catch { /* Scanning still works if history storage is unavailable. */ }
  return next;
}
