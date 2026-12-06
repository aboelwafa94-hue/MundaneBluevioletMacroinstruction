import { memo, useEffect, useRef, useState } from 'react';
import type { PptxRenderer, PptxSlideTransition } from 'pptx-browser';
import { renderStaticPptxSlide, resolvePptxNavigationTransition } from '@/lib/pptx-rendering';
import { shouldPauseBackgroundRender } from '@/lib/app-render-holds';

interface Props {
  renderer: PptxRenderer;
  pageNumber: number;
  pageWidth: number;
  zoom: number;
  maxDpr: number;
  onRendered: (page: number) => void;
  onError: (message: string) => void;
  transitionFromPage?: number | null;
  transitionId?: number | null;
  onTransitionComplete?: (id: number) => void;
}

export const PptxSlideCanvas = memo(function PptxSlideCanvas({
  renderer, pageNumber, pageWidth, zoom, maxDpr, onRendered, onError,
  transitionFromPage = null, transitionId = null, onTransitionComplete,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderId = useRef(0);
  const hasFrame = useRef(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [hasRendered, setHasRendered] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const currentRender = ++renderId.current;
    let active = true;
    let animationFrame = 0;
    let resolveAnimation: (() => void) | null = null;
    const deviceDpr = Math.max(1, Math.min(window.devicePixelRatio || 1, maxDpr));
    const width = Math.max(600, Math.min(2560, Math.round(pageWidth * zoom * deviceDpr)));

    const displayCanvas = (source: HTMLCanvasElement) => {
      canvas.width = source.width;
      canvas.height = source.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('تعذر إنشاء سطح عرض الشريحة');
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      hasFrame.current = true;
      setHasRendered(true);
    };

    void (async () => {
      const target = document.createElement('canvas');
      try {
        setRenderError(null);
        await renderStaticPptxSlide(renderer, pageNumber, target, width);
        if (!active || currentRender !== renderId.current) return;

        let transition: PptxSlideTransition | null = null;
        try {
          if (transitionFromPage && transitionFromPage !== pageNumber && !shouldPauseBackgroundRender(1)) {
            transition = resolvePptxNavigationTransition(renderer, transitionFromPage, pageNumber);
          }
        } catch {
          transition = null;
        }

        if (transition && transitionFromPage) {
          const previous = document.createElement('canvas');
          try {
            await renderStaticPptxSlide(renderer, transitionFromPage, previous, width);
            if (!active || currentRender !== renderId.current) return;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('تعذر إنشاء سطح عرض الشريحة');
            canvas.width = target.width;
            canvas.height = target.height;
            context.drawImage(previous, 0, 0, canvas.width, canvas.height);
            hasFrame.current = true;
            setHasRendered(true);

            const { renderTransitionFrame } = await import('pptx-browser/animation');
            const start = performance.now();
            await new Promise<void>((resolve) => {
              resolveAnimation = resolve;
              const frame = (now: number) => {
                if (!active || currentRender !== renderId.current) {
                  resolve();
                  return;
                }
                const progress = Math.max(0, Math.min(1, (now - start) / transition!.duration));
                try {
                  renderTransitionFrame(context, previous, target, transition!, progress);
                } catch {
                  displayCanvas(target);
                  resolve();
                  return;
                }
                if (progress >= 1) {
                  resolve();
                  return;
                }
                animationFrame = requestAnimationFrame(frame);
              };
              animationFrame = requestAnimationFrame(frame);
            });
          } catch {
            if (active && currentRender === renderId.current) displayCanvas(target);
          } finally {
            previous.width = 0;
            previous.height = 0;
          }
        } else {
          displayCanvas(target);
        }

        if (active && currentRender === renderId.current) {
          setRenderError(null);
          onRendered(pageNumber);
        }
      } catch (error: unknown) {
        if (active && currentRender === renderId.current) {
          const message = error instanceof Error ? error.message : 'تعذر عرض الشريحة';
          setRenderError(message);
          onError(message);
          onRendered(pageNumber);
        }
      } finally {
        target.width = 0;
        target.height = 0;
        if (active && transitionId !== null) onTransitionComplete?.(transitionId);
      }
    })();

    return () => {
      active = false;
      renderId.current++;
      if (animationFrame) cancelAnimationFrame(animationFrame);
      resolveAnimation?.();
    };
  }, [
    maxDpr, onError, onRendered, onTransitionComplete, pageNumber, pageWidth, renderer, retryKey, transitionFromPage,
    transitionId, zoom,
  ]);

  return (
    <div className="absolute inset-0 bg-white" data-testid={`pptx-slide-surface-${pageNumber}`}
      data-render-state={renderError ? 'error' : hasRendered ? 'ready' : 'loading'}>
      <canvas ref={canvasRef} aria-label={`PowerPoint slide ${pageNumber}`}
        className="absolute inset-0 h-full w-full" data-testid={`pptx-slide-canvas-${pageNumber}`} />
      {!hasFrame.current && !renderError && (
        <div aria-label="جارٍ عرض الشريحة" className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="size-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" />
        </div>
      )}
      {renderError && (
        <div role="alert" className={hasFrame.current
          ? 'absolute inset-x-3 bottom-3 z-10 flex items-center justify-between gap-3 rounded-lg bg-white/95 px-3 py-2 text-xs text-slate-700 shadow'
          : 'absolute inset-0 z-10 grid place-items-center bg-white/95 p-4 text-center text-sm text-slate-700'}>
          <span className="min-w-0 break-words">{renderError}</span>
          <button type="button" onClick={() => setRetryKey((key) => key + 1)}
            className="shrink-0 rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-100">
            إعادة عرض الشريحة
          </button>
        </div>
      )}
    </div>
  );
});
