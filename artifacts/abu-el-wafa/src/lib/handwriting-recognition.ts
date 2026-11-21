import { unionBox, type AnnObj, type Box, type StrokeObj } from '@/lib/annotations';

export const HANDWRITING_OCR_MAX_EDGE = 2048;
export const HANDWRITING_OCR_MAX_SCALE = 4;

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

export async function recognizeHandwritingLocally(
  canvas: HTMLCanvasElement,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<HandwritingRecognitionResult> {
  if (signal?.aborted) throw new DOMException('Recognition cancelled.', 'AbortError');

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
