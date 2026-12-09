import type { MiniWhiteboardPageFlow } from '@/lib/mini-whiteboard';

export interface MiniWhiteboardRasterSlice {
  sourceTop: number;
  sourceHeight: number;
  displayTop: number;
  pixelHeight: number;
}

export interface MiniWhiteboardRasterPlan {
  outputHeight: number;
  slices: MiniWhiteboardRasterSlice[];
}

export function miniWhiteboardRasterPlan(flow: MiniWhiteboardPageFlow, sourcePixelHeight: number, sourcePageHeight: number): MiniWhiteboardRasterPlan {
  const ratio = sourcePixelHeight / Math.max(1, sourcePageHeight);
  return {
    outputHeight: Math.max(1, Math.ceil(flow.height * ratio)),
    slices: flow.segments.map((segment) => {
      const sourceTop = Math.round(segment.sourceTop * ratio);
      const sourceBottom = Math.round(segment.sourceBottom * ratio);
      return {
        sourceTop,
        sourceHeight: Math.max(0, sourceBottom - sourceTop),
        displayTop: Math.round(segment.displayTop * ratio),
        pixelHeight: Math.max(0, sourceBottom - sourceTop),
      };
    }).filter((slice) => slice.sourceHeight > 0),
  };
}

export function composeMiniWhiteboardPageRaster(
  source: HTMLCanvasElement,
  flow: MiniWhiteboardPageFlow,
  logicalPageHeight: number,
): HTMLCanvasElement {
  if (!source.width || !source.height || !Number.isFinite(logicalPageHeight) || logicalPageHeight <= 0) {
    throw new Error('أبعاد صفحة السبورة المصغرة غير صالحة');
  }
  const plan = miniWhiteboardRasterPlan(flow, source.height, logicalPageHeight);
  const output = document.createElement('canvas');
  output.width = source.width;
  output.height = plan.outputHeight;
  const context = output.getContext('2d');
  if (!context) {
    output.width = 0;
    output.height = 0;
    throw new Error('تعذر إنشاء طبقة صفحة السبورة المصغرة');
  }
  for (const slice of plan.slices) {
    context.drawImage(
      source,
      0, slice.sourceTop, source.width, slice.sourceHeight,
      0, slice.displayTop, source.width, slice.pixelHeight,
    );
  }
  return output;
}
