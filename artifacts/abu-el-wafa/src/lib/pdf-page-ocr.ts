import type { PDFDocumentProxy } from 'pdfjs-dist';

export const PDF_OCR_LANGUAGE = 'eng+ara';
export const PDF_OCR_MAX_EDGE = 2048;
export const PDF_OCR_MAX_PIXELS = 3_000_000;
const PDF_OCR_CACHE_LIMIT = 3;
const OCR_ASSET_BASE = `${(import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'}ocr/`;

export interface PdfOcrWord {
  text: string;
  confidence: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  lineIndex: number;
  wordIndex: number;
}

export interface PdfPageOcrResult {
  text: string;
  confidence: number | null;
  width: number;
  height: number;
  words: PdfOcrWord[];
}

export interface PdfOcrProgress {
  status: string;
  progress: number;
}

export interface PdfOcrRegion {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface NativePdfOcrRegion {
  points: readonly number[];
  pageWidth: number;
  pageHeight: number;
}

export interface NativePdfOcrRectification {
  width: number;
  height: number;
  /** Canvas transform [a, b, c, d, e, f] mapping source pixels into the selected rectangle. */
  matrix: readonly [number, number, number, number, number, number];
}

type PdfJsPage = Awaited<ReturnType<PDFDocumentProxy['getPage']>>;
type TesseractWord = {
  text?: string;
  confidence?: number;
  bbox?: { x0?: number; y0?: number; x1?: number; y1?: number };
};
type TesseractWorker = {
  setParameters(parameters: Record<string, string>): Promise<unknown>;
  recognize(image: HTMLCanvasElement): Promise<{
    data: {
      text?: string;
      confidence?: number;
      words?: TesseractWord[];
      lines?: Array<{ words?: TesseractWord[] }>;
    };
  }>;
  terminate(): Promise<unknown>;
};

const pageOcrCache = new Map<string, PdfPageOcrResult>();
const pdfObjectGenerations = new WeakMap<object, number>();
let nextPdfObjectGeneration = 1;

export function pdfOcrDocumentGeneration(pdf: object): number {
  let generation = pdfObjectGenerations.get(pdf);
  if (!generation) {
    generation = nextPdfObjectGeneration++;
    pdfObjectGenerations.set(pdf, generation);
  }
  return generation;
}

export function pdfOcrCacheKey(
  docId: string,
  pageNumber: number,
  rotation: number,
  language = PDF_OCR_LANGUAGE,
  generation = 0,
) {
  return `${docId}\u0000${generation}\u0000${pageNumber}\u0000${rotation}\u0000${language}`;
}

export function getCachedPdfPageOcr(key: string): PdfPageOcrResult | null {
  const result = pageOcrCache.get(key);
  if (!result) return null;
  pageOcrCache.delete(key);
  pageOcrCache.set(key, result);
  return result;
}

export function cachePdfPageOcr(key: string, result: PdfPageOcrResult) {
  pageOcrCache.delete(key);
  pageOcrCache.set(key, result);
  while (pageOcrCache.size > PDF_OCR_CACHE_LIMIT) {
    const oldest = pageOcrCache.keys().next().value as string | undefined;
    if (!oldest) break;
    pageOcrCache.delete(oldest);
  }
}

export function clearPdfPageOcrCache() {
  pageOcrCache.clear();
}

export function isNativePdfSelectionTilted(points: readonly number[]): boolean {
  if (points.length !== 8 || points.some((value) => !Number.isFinite(value))) return false;
  const firstX = points[2] - points[0];
  const firstY = points[3] - points[1];
  const secondX = points[4] - points[2];
  const secondY = points[5] - points[3];
  if (Math.hypot(firstX, firstY) < 1 || Math.hypot(secondX, secondY) < 1) return false;
  const angle = (Math.atan2(firstY, firstX) * 180 / Math.PI + 360) % 360;
  const nearestQuarterTurn = Math.round(angle / 90) * 90;
  const difference = Math.abs(((angle - nearestQuarterTurn + 540) % 360) - 180);
  return difference > 1;
}

export function nativePdfOcrRectification(
  sourceWidth: number,
  sourceHeight: number,
  region: NativePdfOcrRegion,
): NativePdfOcrRectification | null {
  const { points, pageWidth, pageHeight } = region;
  if (sourceWidth < 1 || sourceHeight < 1 || !Number.isFinite(pageWidth) || !Number.isFinite(pageHeight)
    || pageWidth <= 0 || pageHeight <= 0
    || points.length !== 8 || points.some((value) => !Number.isFinite(value))
  ) return null;
  const xs = [points[0], points[2], points[4], points[6]];
  const ys = [points[1], points[3], points[5], points[7]];
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const regionWidth = Math.max(...xs) - left;
  const regionHeight = Math.max(...ys) - top;
  if (regionWidth < 1 || regionHeight < 1) return null;

  const pixelPoints = points.reduce<number[][]>((result, value, index) => {
    if (index % 2 === 0) {
      result.push([
        ((value - left) / regionWidth) * sourceWidth,
        ((points[index + 1] - top) / regionHeight) * sourceHeight,
      ]);
    }
    return result;
  }, []);
  const [p0, p1, p2, p3] = pixelPoints;
  if (!p0 || !p1 || !p2 || !p3) return null;
  const edge1X = p1[0] - p0[0];
  const edge1Y = p1[1] - p0[1];
  const edge2X = p3[0] - p0[0];
  const edge2Y = p3[1] - p0[1];
  const width = Math.hypot(edge1X, edge1Y);
  const height = Math.hypot(edge2X, edge2Y);
  const determinant = edge1X * edge2Y - edge1Y * edge2X;
  const closureError = Math.hypot(
    p2[0] - (p1[0] + p3[0] - p0[0]),
    p2[1] - (p1[1] + p3[1] - p0[1]),
  );
  if (width < 1 || height < 1 || Math.abs(determinant) < 1 || closureError > 2) return null;

  const a = width * edge2Y / determinant;
  const c = -width * edge2X / determinant;
  const b = -height * edge1Y / determinant;
  const d = height * edge1X / determinant;
  const e = -a * p0[0] - c * p0[1];
  const f = -b * p0[0] - d * p0[1];
  return { width, height, matrix: [a, b, c, d, e, f] };
}

export function pdfOcrRenderScale(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 1;
  const edgeScale = PDF_OCR_MAX_EDGE / Math.max(width, height);
  const pixelScale = Math.sqrt(PDF_OCR_MAX_PIXELS / width / height);
  return Math.min(2.4, edgeScale, pixelScale);
}

export function pdfOcrRegionRenderScale(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 1;
  const edgeScale = PDF_OCR_MAX_EDGE / Math.max(width, height);
  const pixelScale = Math.sqrt(PDF_OCR_MAX_PIXELS / width / height);
  return Math.min(4, edgeScale, pixelScale);
}

export function normalizePdfOcrRegion(region: PdfOcrRegion): PdfOcrRegion | null {
  const values = [region.x0, region.y0, region.x1, region.y1];
  if (!values.every(Number.isFinite)) return null;
  const x0 = Math.max(0, Math.min(1, Math.min(region.x0, region.x1)));
  const y0 = Math.max(0, Math.min(1, Math.min(region.y0, region.y1)));
  const x1 = Math.max(0, Math.min(1, Math.max(region.x0, region.x1)));
  const y1 = Math.max(0, Math.min(1, Math.max(region.y0, region.y1)));
  return x1 - x0 >= 0.002 && y1 - y0 >= 0.002 ? { x0, y0, x1, y1 } : null;
}

export function expandPdfOcrRegion(region: PdfOcrRegion): PdfOcrRegion | null {
  const normalized = normalizePdfOcrRegion(region);
  if (!normalized) return null;
  const width = normalized.x1 - normalized.x0;
  const height = normalized.y1 - normalized.y0;
  const paddingX = Math.min(0.02, Math.max(0.002, width * 0.16));
  const paddingY = Math.min(0.02, Math.max(0.003, height * 0.28));
  return normalizePdfOcrRegion({
    x0: normalized.x0 - paddingX,
    y0: normalized.y0 - paddingY,
    x1: normalized.x1 + paddingX,
    y1: normalized.y1 + paddingY,
  });
}

export function pdfOcrRegionRasterBounds(
  viewportWidth: number,
  viewportHeight: number,
  region: PdfOcrRegion,
): { left: number; top: number; width: number; height: number } | null {
  const normalized = normalizePdfOcrRegion(region);
  if (!normalized || !Number.isFinite(viewportWidth) || !Number.isFinite(viewportHeight)
    || viewportWidth <= 0 || viewportHeight <= 0) return null;
  const left = Math.max(0, Math.floor(normalized.x0 * viewportWidth));
  const top = Math.max(0, Math.floor(normalized.y0 * viewportHeight));
  const right = Math.min(Math.ceil(viewportWidth), Math.ceil(normalized.x1 * viewportWidth));
  const bottom = Math.min(Math.ceil(viewportHeight), Math.ceil(normalized.y1 * viewportHeight));
  return { left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}

function abortError() {
  const error = new Error('تم إلغاء مسح المنطقة المحددة');
  error.name = 'AbortError';
  return error;
}

function throwIfAborted(signal: AbortSignal) {
  if (signal.aborted) throw abortError();
}

async function renderPageForOcr(
  page: PdfJsPage,
  signal: AbortSignal,
  rotation = 0,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const base = page.getViewport({ scale: 1, rotation });
  const scale = pdfOcrRenderScale(base.width, base.height);
  const viewport = page.getViewport({ scale, rotation });
  const canvas = document.createElement('canvas');
  const width = Math.max(1, Math.ceil(viewport.width));
  const height = Math.max(1, Math.ceil(viewport.height));
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('تعذر تجهيز مساحة الصورة لمسح الصفحة');
  throwIfAborted(signal);

  const renderTask = page.render({ canvas, canvasContext: context, viewport });
  const cancelRender = () => {
    try { renderTask.cancel(); } catch { /* A completed PDF.js render needs no cancellation. */ }
  };
  let completed = false;
  signal.addEventListener('abort', cancelRender, { once: true });
  try {
    await renderTask.promise;
    throwIfAborted(signal);
    completed = true;
    return { canvas, width, height };
  } catch (error) {
    if (signal.aborted) throw abortError();
    throw error;
  } finally {
    signal.removeEventListener('abort', cancelRender);
    if (!completed) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

async function renderRegionForOcr(
  page: PdfJsPage,
  region: PdfOcrRegion,
  rotation: number,
  signal: AbortSignal,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const normalized = expandPdfOcrRegion(region);
  if (!normalized) throw new Error('حدد مساحة أكبر قليلًا حول النص.');
  const base = page.getViewport({ scale: 1, rotation });
  const regionWidth = (normalized.x1 - normalized.x0) * base.width;
  const regionHeight = (normalized.y1 - normalized.y0) * base.height;
  const scale = pdfOcrRegionRenderScale(regionWidth, regionHeight);
  const viewport = page.getViewport({ scale, rotation });
  const bounds = pdfOcrRegionRasterBounds(viewport.width, viewport.height, normalized);
  if (!bounds) throw new Error('تعذر تحديد مساحة الصورة للمنطقة.');
  const { left, top, width, height } = bounds;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('تعذر تجهيز صورة المنطقة المحددة.');
  throwIfAborted(signal);

  const renderTask = page.render({
    canvas,
    canvasContext: context,
    viewport,
    transform: [1, 0, 0, 1, -left, -top],
  });
  const cancelRender = () => {
    try { renderTask.cancel(); } catch { /* A completed PDF.js render needs no cancellation. */ }
  };
  let completed = false;
  signal.addEventListener('abort', cancelRender, { once: true });
  try {
    await renderTask.promise;
    throwIfAborted(signal);
    completed = true;
    return { canvas, width, height };
  } catch (error) {
    if (signal.aborted) throw abortError();
    throw error;
  } finally {
    signal.removeEventListener('abort', cancelRender);
    if (!completed) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

function enhanceRegionContrast(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return;
  try {
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const histogram = new Uint32Array(256);
    const pixels = image.data;
    for (let index = 0; index < pixels.length; index += 4) {
      const luminance = Math.round(pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114);
      histogram[luminance]++;
    }
    const targetCount = image.width * image.height;
    const percentile = (fraction: number) => {
      const target = Math.floor(targetCount * fraction);
      let count = 0;
      for (let value = 0; value < histogram.length; value++) {
        count += histogram[value];
        if (count >= target) return value;
      }
      return 255;
    };
    const low = percentile(0.02);
    const high = percentile(0.98);
    if (high - low < 32) return;
    const multiplier = 255 / (high - low);
    for (let index = 0; index < pixels.length; index += 4) {
      const luminance = pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114;
      const value = Math.max(0, Math.min(255, Math.round((luminance - low) * multiplier)));
      pixels[index] = value;
      pixels[index + 1] = value;
      pixels[index + 2] = value;
    }
    context.putImageData(image, 0, 0);
  } catch {
    // Keep the original crop if the WebView cannot provide image data.
  }
}

function extractWords(data: {
  words?: TesseractWord[];
  lines?: Array<{ words?: TesseractWord[] }>;
}, width: number, height: number): PdfOcrWord[] {
  const ordered = data.lines?.length
    ? data.lines.flatMap((line, lineIndex) => (line.words ?? []).map((word, wordIndex) => ({ word, lineIndex, wordIndex })))
    : (data.words ?? []).map((word, index) => ({ word, lineIndex: 0, wordIndex: index }));
  return ordered.flatMap(({ word, lineIndex, wordIndex }) => {
    const text = word.text?.trim() ?? '';
    const box = word.bbox;
    if (!text || !box || !Number.isFinite(box.x0) || !Number.isFinite(box.y0)
      || !Number.isFinite(box.x1) || !Number.isFinite(box.y1)) return [];
    const x0 = Math.max(0, Math.min(1, (box.x0 as number) / width));
    const y0 = Math.max(0, Math.min(1, (box.y0 as number) / height));
    const x1 = Math.max(x0, Math.min(1, (box.x1 as number) / width));
    const y1 = Math.max(y0, Math.min(1, (box.y1 as number) / height));
    if (x1 <= x0 || y1 <= y0) return [];
    return [{
      text,
      confidence: Number.isFinite(word.confidence) ? Number(word.confidence) : 0,
      x0,
      y0,
      x1,
      y1,
      lineIndex,
      wordIndex,
    }];
  }).slice(0, 12_000);
}

async function recognizeCanvasLocally(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  signal: AbortSignal,
  onProgress?: (progress: PdfOcrProgress) => void,
  segmentation: 'auto' | 'block' | 'line' = 'auto',
): Promise<PdfPageOcrResult> {
  let worker: TesseractWorker | null = null;
  let createWorkerPromise: Promise<TesseractWorker> | null = null;
  let workerTerminated = false;
  const stopWorker = () => {
    if (worker && !workerTerminated) {
      workerTerminated = true;
      void worker.terminate().catch(() => {});
    }
  };
  signal.addEventListener('abort', stopWorker, { once: true });
  try {
    throwIfAborted(signal);
    onProgress?.({ status: 'loading-models', progress: 0 });
    const tesseract = await import('tesseract.js');
    throwIfAborted(signal);
    createWorkerPromise = tesseract.createWorker(PDF_OCR_LANGUAGE, tesseract.OEM.LSTM_ONLY, {
      workerPath: `${OCR_ASSET_BASE}worker.min.js`,
      corePath: `${OCR_ASSET_BASE}core/`,
      langPath: `${OCR_ASSET_BASE}lang/4.0.0_best_int`,
      cachePath: 'aew-pdf-translator-v1',
      cacheMethod: 'write',
      gzip: true,
      workerBlobURL: false,
      logger: (message: { status?: string; progress?: number }) => {
        onProgress?.({ status: message.status ?? 'recognizing', progress: Math.max(0, Math.min(1, message.progress ?? 0)) });
      },
    });
    worker = await createWorkerPromise;
    throwIfAborted(signal);
    const selectedPageSegmentation = segmentation === 'line'
      ? tesseract.PSM.SINGLE_LINE
      : segmentation === 'block' ? tesseract.PSM.SINGLE_BLOCK : tesseract.PSM.AUTO;
    await worker.setParameters({
      tessedit_pageseg_mode: String(selectedPageSegmentation),
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });
    let result = await worker.recognize(canvas);
    const firstConfidence = Number.isFinite(result.data.confidence) ? Number(result.data.confidence) : 0;
    if (segmentation !== 'auto' && (!result.data.text?.trim() || firstConfidence < 38)) {
      await worker.setParameters({ tessedit_pageseg_mode: String(tesseract.PSM.AUTO) });
      const fallback = await worker.recognize(canvas);
      const fallbackConfidence = Number.isFinite(fallback.data.confidence) ? Number(fallback.data.confidence) : 0;
      if ((fallback.data.text?.trim() && !result.data.text?.trim()) || fallbackConfidence > firstConfidence) {
        result = fallback;
      }
    }
    throwIfAborted(signal);
    const confidence = Number.isFinite(result.data.confidence) ? Number(result.data.confidence) : null;
    return {
      text: result.data.text?.trim() ?? '',
      confidence,
      width,
      height,
      words: extractWords(result.data, width, height),
    };
  } catch (error) {
    if (signal.aborted) throw abortError();
    throw error;
  } finally {
    signal.removeEventListener('abort', stopWorker);
    if (worker) {
      if (!workerTerminated) {
        workerTerminated = true;
        await worker.terminate().catch(() => {});
      }
    } else if (createWorkerPromise) {
      void createWorkerPromise.then((lateWorker) => lateWorker.terminate()).catch(() => {});
    }
  }
}

export async function recognizeNativeRenderedRegionLocally(
  imageDataUrl: string,
  signal: AbortSignal,
  onProgress?: (progress: PdfOcrProgress) => void,
  region?: NativePdfOcrRegion,
): Promise<PdfPageOcrResult> {
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(imageDataUrl)
    || imageDataUrl.length > 4_000_000
  ) throw new Error('صورة OCR المحلية غير صالحة.');
  throwIfAborted(signal);
  const image = new Image();
  let canvas: HTMLCanvasElement | null = null;
  try {
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        image.src = '';
        reject(abortError());
      };
      image.onload = () => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      };
      image.onerror = () => {
        signal.removeEventListener('abort', onAbort);
        reject(new Error('تعذر فتح صورة المنطقة المحلية.'));
      };
      signal.addEventListener('abort', onAbort, { once: true });
      image.src = imageDataUrl;
    });
    throwIfAborted(signal);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (width < 1 || height < 1 || width > PDF_OCR_MAX_EDGE || height > PDF_OCR_MAX_EDGE
      || width * height > PDF_OCR_MAX_PIXELS
    ) throw new Error('أبعاد صورة OCR المحلية تتجاوز الحد الآمن.');
    const rectification = region ? nativePdfOcrRectification(width, height, region) : null;
    const rectifiedScale = rectification
      ? Math.min(
        1,
        PDF_OCR_MAX_EDGE / Math.max(rectification.width, rectification.height),
        Math.sqrt(PDF_OCR_MAX_PIXELS / (rectification.width * rectification.height)),
      )
      : 1;
    canvas = document.createElement('canvas');
    canvas.width = rectification ? Math.max(1, Math.floor(rectification.width * rectifiedScale)) : width;
    canvas.height = rectification ? Math.max(1, Math.floor(rectification.height * rectifiedScale)) : height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('تعذر تجهيز صورة المنطقة لمسحها محليًا.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (rectification) {
      const [a, b, c, d, e, f] = rectification.matrix;
      context.setTransform(
        a * rectifiedScale,
        b * rectifiedScale,
        c * rectifiedScale,
        d * rectifiedScale,
        e * rectifiedScale,
        f * rectifiedScale,
      );
      context.drawImage(image, 0, 0, width, height);
      context.setTransform(1, 0, 0, 1, 0, 0);
    } else if (region && region.points.length >= 6) {
      const xs = region.points.filter((_, index) => index % 2 === 0);
      const ys = region.points.filter((_, index) => index % 2 === 1);
      const left = Math.min(...xs);
      const top = Math.min(...ys);
      const regionWidth = Math.max(...xs) - left;
      const regionHeight = Math.max(...ys) - top;
      if (regionWidth > 0 && regionHeight > 0) {
        context.save();
        context.beginPath();
        region.points.forEach((value, index) => {
          if (index % 2 === 0) {
            const x = ((value - left) / regionWidth) * width;
            const y = ((region.points[index + 1] - top) / regionHeight) * height;
            if (index === 0) context.moveTo(x, y);
            else context.lineTo(x, y);
          }
        });
        context.closePath();
        context.clip();
        context.drawImage(image, 0, 0, width, height);
        context.restore();
      } else {
        context.drawImage(image, 0, 0, width, height);
      }
    } else {
      context.drawImage(image, 0, 0, width, height);
    }
    enhanceRegionContrast(canvas);
    const segmentation = canvas.width >= canvas.height * 1.5 ? 'line' : 'block';
    return await recognizeCanvasLocally(canvas, canvas.width, canvas.height, signal, onProgress, segmentation);
  } finally {
    image.src = '';
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

export async function recognizePdfPageLocally(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  signal: AbortSignal,
  onProgress?: (progress: PdfOcrProgress) => void,
  rotation = 0,
): Promise<PdfPageOcrResult> {
  let canvas: HTMLCanvasElement | null = null;
  try {
    throwIfAborted(signal);
    const page = await pdf.getPage(pageNumber);
    throwIfAborted(signal);
    const rendered = await renderPageForOcr(page, signal, rotation);
    canvas = rendered.canvas;
    return await recognizeCanvasLocally(canvas, rendered.width, rendered.height, signal, onProgress);
  } finally {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

export async function recognizePdfRegionLocally(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  region: PdfOcrRegion,
  rotation: number,
  signal: AbortSignal,
  onProgress?: (progress: PdfOcrProgress) => void,
): Promise<PdfPageOcrResult> {
  let canvas: HTMLCanvasElement | null = null;
  try {
    throwIfAborted(signal);
    onProgress?.({ status: 'rendering-region', progress: 0 });
    const page = await pdf.getPage(pageNumber);
    throwIfAborted(signal);
    const rendered = await renderRegionForOcr(page, region, rotation, signal);
    canvas = rendered.canvas;
    enhanceRegionContrast(canvas);
    const segmentation = rendered.width >= rendered.height * 1.5 ? 'line' : 'block';
    return await recognizeCanvasLocally(canvas, rendered.width, rendered.height, signal, onProgress, segmentation);
  } finally {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
