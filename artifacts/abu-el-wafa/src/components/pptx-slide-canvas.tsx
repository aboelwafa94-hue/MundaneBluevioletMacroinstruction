import { memo, useEffect, useRef } from 'react';
import type { PptxRenderer } from 'pptx-browser';
import { renderStaticPptxSlide } from '@/lib/pptx-rendering';

interface Props {
  renderer: PptxRenderer;
  pageNumber: number;
  pageWidth: number;
  zoom: number;
  maxDpr: number;
  onRendered: (page: number) => void;
  onError: (message: string) => void;
}

export const PptxSlideCanvas = memo(function PptxSlideCanvas({
  renderer, pageNumber, pageWidth, zoom, maxDpr, onRendered, onError,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderId = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const currentRender = ++renderId.current;
    let active = true;
    const deviceDpr = Math.max(1, Math.min(window.devicePixelRatio || 1, maxDpr));
    const width = Math.max(600, Math.min(2560, Math.round(pageWidth * zoom * deviceDpr)));

    void renderStaticPptxSlide(renderer, pageNumber, canvas, width).then((renderedPage) => {
      if (!active || currentRender !== renderId.current) return;
      onRendered(renderedPage);
    }).catch((error: unknown) => {
      if (active && currentRender === renderId.current) {
        onError(error instanceof Error ? error.message : 'تعذر عرض الشريحة');
      }
    });

    return () => {
      active = false;
      renderId.current++;
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [maxDpr, onError, onRendered, pageNumber, pageWidth, renderer, zoom]);

  return <canvas ref={canvasRef} aria-label={`PowerPoint slide ${pageNumber}`} className="absolute inset-0 h-full w-full" data-testid={`pptx-slide-canvas-${pageNumber}`} />;
});
