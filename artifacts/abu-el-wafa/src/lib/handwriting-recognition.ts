import { unionBox, type AnnObj, type Box, type StrokeObj } from '@/lib/annotations';
import type { AndroidNativePdfBridge } from '@/lib/android-native-pdf';

export const HANDWRITING_OCR_MAX_EDGE = 2048;
export const HANDWRITING_OCR_MAX_SCALE = 4;

export function selectedVisibleHandwritingStrokes(objects: AnnObj[], selectedIds: string[]): StrokeObj[] {
  const selected = new Set(selectedIds);
  return objects.filter((object): object is StrokeObj =>
    selected.has(object.id)
    && !object.hidden
    && (object.type === 'pen' || object.type === 'highlight'),
  );
}

export function handwritingRasterDimensions(
  box: Box,
  maxEdge = HANDWRITING_OCR_MAX_EDGE,
  maxScale = HANDWRITING_OCR_MAX_SCALE,
) {
  const padding = Math.max(8, Math.min(24, Math.max(box.w, box.h) * 0.04));
  const width = Math.max(1, box.w + padding * 2);
  const height = Math.max(1, box.h + padding * 2);
  const scale = Math.min(maxScale, maxEdge / Math.max(width, height));
  return {
    padding,
    scale,
    width: Math.max(1, Math.min(maxEdge, Math.ceil(width * scale))),
    height: Math.max(1, Math.min(maxEdge, Math.ceil(height * scale))),
  };
}

function validStroke(stroke: StrokeObj) {
  return stroke.points.length >= 2
    && stroke.points.length % 2 === 0
    && stroke.points.every(Number.isFinite)
    && Number.isFinite(stroke.width)
    && stroke.width > 0;
}

/** Rasterizes only the selected local ink; it does not upload or persist the image. */
export function rasterizeHandwritingStrokes(strokes: StrokeObj[]) {
  const usable = strokes.filter(validStroke);
  const box = unionBox(usable as AnnObj[]);
  if (!box) throw new Error('Select visible handwriting before recognition.');

  const dimensions = handwritingRasterDimensions(box);
  const canvas = document.createElement('canvas');
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const context = canvas.getContext('2d', { willReadFrequently: false });
  if (!context) throw new Error('This browser cannot create a local handwriting preview.');

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = '#171717';
  context.fillStyle = '#171717';
  context.lineCap = 'round';
  context.lineJoin = 'round';

  for (const stroke of usable) {
    const points = stroke.points;
    const breakIndexes = new Set((stroke.breaks ?? []).filter((value) => Number.isInteger(value) && value > 0 && value < points.length / 2));
    let startIndex = 0;
    const drawPart = (endIndex: number) => {
      if (endIndex <= startIndex) return;
      context.beginPath();
      const firstX = (points[startIndex * 2]! - box.x + dimensions.padding) * dimensions.scale;
      const firstY = (points[startIndex * 2 + 1]! - box.y + dimensions.padding) * dimensions.scale;
      context.moveTo(firstX, firstY);
      if (endIndex - startIndex === 1) {
        context.arc(firstX, firstY, Math.max(0.6, stroke.width * dimensions.scale / 2), 0, Math.PI * 2);
        context.fill();
        return;
      }
      for (let index = startIndex + 1; index < endIndex; index += 1) {
        context.lineTo(
          (points[index * 2]! - box.x + dimensions.padding) * dimensions.scale,
          (points[index * 2 + 1]! - box.y + dimensions.padding) * dimensions.scale,
        );
      }
      context.lineWidth = Math.max(1, stroke.width * dimensions.scale);
      context.stroke();
    };
    for (let pointIndex = 1; pointIndex <= points.length / 2; pointIndex += 1) {
      if (breakIndexes.has(pointIndex)) {
        drawPart(pointIndex);
        startIndex = pointIndex;
      }
    }
    drawPart(points.length / 2);
  }

  return { canvas, box };
}

export interface HandwritingRecognitionResult {
  text: string;
  confidence: number | null;
}

type NativeHandwritingResultEvent = CustomEvent<{
  requestId: string;
  text: string;
  confidence: number | null;
  error: string | null;
}>;

function throwIfRecognitionAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Recognition cancelled.', 'AbortError');
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

async function installNativeHandwritingModels(
  bridge: AndroidNativePdfBridge,
  signal?: AbortSignal,
  onProgress?: (progress: number) => void,
): Promise<void> {
  if (!bridge.isHandwritingModelInstalled || !bridge.beginHandwritingModelTransfer
    || !bridge.appendHandwritingModelTransferChunk || !bridge.finishHandwritingModelTransfer
  ) {
    throw new Error('التعرف العربي الأصلي غير متاح في إصدار التطبيق هذا.');
  }
  const languages = ['ara', 'eng'] as const;
  const chunkBytes = 256 * 1024;
  for (let languageIndex = 0; languageIndex < languages.length; languageIndex += 1) {
    throwIfRecognitionAborted(signal);
    const language = languages[languageIndex]!;
    if (bridge.isHandwritingModelInstalled(language)) continue;

    const modelUrl = `${import.meta.env.BASE_URL}ocr/lang/4.0.0_best_int/${language}.traineddata.gz`;
    const response = await fetch(modelUrl, { signal, cache: 'force-cache' });
    if (!response.ok) throw new Error(`تعذر تحميل نموذج التعرف المحلي للغة ${language === 'ara' ? 'العربية' : 'الإنجليزية'}.`);
    const modelBytes = new Uint8Array(await response.arrayBuffer());
    if (!modelBytes.length || modelBytes.length > 10 * 1024 * 1024) {
      throw new Error('حجم نموذج التعرف المحلي غير صالح.');
    }
    const transferId = bridge.beginHandwritingModelTransfer(language, modelBytes.length);
    if (!transferId || transferId.startsWith('ERROR:')) {
      throw new Error(transferId?.slice('ERROR:'.length) || 'تعذر بدء تجهيز نموذج التعرف المحلي.');
    }
    try {
      for (let offset = 0; offset < modelBytes.length; offset += chunkBytes) {
        throwIfRecognitionAborted(signal);
        const end = Math.min(modelBytes.length, offset + chunkBytes);
        if (!bridge.appendHandwritingModelTransferChunk(transferId, encodeBase64(modelBytes.subarray(offset, end)))) {
          throw new Error('توقف تجهيز نموذج التعرف المحلي.');
        }
        onProgress?.(((languageIndex + end / modelBytes.length) / languages.length) * 0.35);
        if (offset + chunkBytes < modelBytes.length) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        }
      }
      if (!bridge.finishHandwritingModelTransfer(transferId)) {
        throw new Error('لم يكتمل تثبيت نموذج التعرف المحلي.');
      }
    } catch (error) {
      bridge.cancelHandwritingModelTransfer?.(transferId);
      throw error;
    }
  }
}

async function recognizeHandwritingWithNativeAndroid(
  canvas: HTMLCanvasElement,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<HandwritingRecognitionResult> {
  const { androidNativePdfBridge } = await import('@/lib/android-native-pdf');
  const bridge = androidNativePdfBridge();
  if (!bridge?.recognizeHandwriting) throw new Error('محرك التعرف الأصلي غير متاح.');
  await installNativeHandwritingModels(bridge, signal, onProgress);
  throwIfRecognitionAborted(signal);

  const encodedImage = canvas.toDataURL('image/jpeg', 0.92);
  const base64Jpeg = encodedImage.slice(encodedImage.indexOf(',') + 1);
  if (!base64Jpeg || base64Jpeg.length > 12 * 1024 * 1024) {
    throw new Error('صورة الخط المحدد أكبر من الحد المدعوم للتعرف المحلي.');
  }
  const requestId = `handwriting-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  onProgress?.(0.4);

  return new Promise<HandwritingRecognitionResult>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      window.removeEventListener('aew:native-handwriting-result', onResult);
      signal?.removeEventListener('abort', onAbort);
      window.clearTimeout(timeout);
    };
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback();
    };
    const onResult = (event: Event) => {
      const detail = (event as NativeHandwritingResultEvent).detail;
      if (!detail || detail.requestId !== requestId) return;
      if (detail.error) {
        finish(() => reject(new Error(detail.error!)));
        return;
      }
      onProgress?.(1);
      finish(() => resolve({
        text: typeof detail.text === 'string' ? detail.text.trim() : '',
        confidence: typeof detail.confidence === 'number' && Number.isFinite(detail.confidence)
          ? Math.max(0, Math.min(100, Math.round(detail.confidence)))
          : null,
      }));
    };
    const onAbort = () => {
      bridge.cancelHandwritingRecognition?.(requestId);
      finish(() => reject(new DOMException('Recognition cancelled.', 'AbortError')));
    };
    const timeout = window.setTimeout(() => {
      bridge.cancelHandwritingRecognition?.(requestId);
      finish(() => reject(new Error('انتهت مهلة التعرف على الخط. حاول تحديد مساحة أصغر.')));
    }, 120_000);

    window.addEventListener('aew:native-handwriting-result', onResult);
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) {
      onAbort();
      return;
    }
    if (!bridge.recognizeHandwriting!(requestId, base64Jpeg)) {
      finish(() => reject(new Error('لم يبدأ محرك التعرف الأصلي.')));
    }
  });
}

export async function recognizeHandwritingLocally(
  canvas: HTMLCanvasElement,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<HandwritingRecognitionResult> {
  if (signal?.aborted) throw new DOMException('Recognition cancelled.', 'AbortError');
  const { isAndroidTauriRuntime } = await import('@/lib/pdf-runtime-diagnostics');
  if (isAndroidTauriRuntime()) {
    return recognizeHandwritingWithNativeAndroid(canvas, onProgress, signal);
  }

  const tesseract = await import('tesseract.js');
  const basePath = `${import.meta.env.BASE_URL}ocr/`;
  const worker = await tesseract.createWorker('ara+eng', tesseract.OEM.LSTM_ONLY, {
    workerPath: `${basePath}worker.min.js`,
    corePath: `${basePath}core/`,
    langPath: `${basePath}lang/4.0.0_best_int`,
    gzip: true,
    cacheMethod: 'write',
    cachePath: 'aew-calculator-scan-v1',
    workerBlobURL: false,
    logger: (message) => {
      if (typeof message.progress === 'number') onProgress?.(Math.max(0, Math.min(1, message.progress)));
    },
  });

  const terminateOnAbort = () => { void worker.terminate(); };
  signal?.addEventListener('abort', terminateOnAbort, { once: true });
  try {
    if (signal?.aborted) throw new DOMException('Recognition cancelled.', 'AbortError');
    await worker.setParameters({
      tessedit_pageseg_mode: tesseract.PSM.AUTO,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });
    const result = await worker.recognize(canvas);
    const text = result.data.text.trim();
    const confidence = Number.isFinite(result.data.confidence)
      ? Math.max(0, Math.min(100, Math.round(result.data.confidence)))
      : null;
    return { text, confidence };
  } finally {
    signal?.removeEventListener('abort', terminateOnAbort);
    await worker.terminate();
  }
}
