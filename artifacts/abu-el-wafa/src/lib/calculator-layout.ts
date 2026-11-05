export type CalculatorKeypadMode = 'basic' | 'scientific';

export interface CalculatorSize {
  w: number;
  h: number;
}

export function resolveCalculatorKeypadMode(
  savedMode: unknown,
  explicitChoice: boolean,
): CalculatorKeypadMode {
  return explicitChoice && savedMode === 'basic' ? 'basic' : 'scientific';
}

function availableCalculatorSize(viewport: { width: number; height: number }): CalculatorSize {
  const maxWidth = Math.max(280, Math.min(760, viewport.width - 16));
  const maxHeight = Math.max(300, Math.min(850, viewport.height - 16));
  return { w: maxWidth, h: maxHeight };
}

export function maximumCalculatorSize(viewport: { width: number; height: number }): CalculatorSize {
  return availableCalculatorSize(viewport);
}

export function minimumCalculatorSize(
  viewport: { width: number; height: number },
  mode: CalculatorKeypadMode,
): CalculatorSize {
  const available = availableCalculatorSize(viewport);
  const minimum = mode === 'scientific' ? { w: 390, h: 420 } : { w: 320, h: 340 };
  return {
    w: Math.min(available.w, minimum.w),
    h: Math.min(available.h, minimum.h),
  };
}

export function constrainCalculatorSize(
  viewport: { width: number; height: number },
  mode: CalculatorKeypadMode,
  requested: CalculatorSize,
): CalculatorSize {
  const available = availableCalculatorSize(viewport);
  const minimum = minimumCalculatorSize(viewport, mode);
  const width = Number.isFinite(requested.w) ? requested.w : minimum.w;
  const height = Number.isFinite(requested.h) ? requested.h : minimum.h;
  return {
    w: Math.round(Math.min(available.w, Math.max(minimum.w, width))),
    h: Math.round(Math.min(available.h, Math.max(minimum.h, height))),
  };
}

export function fittedCalculatorSize(
  viewport: { width: number; height: number },
  mode: CalculatorKeypadMode,
): CalculatorSize {
  const preferred = mode === 'scientific' ? { w: 440, h: 450 } : { w: 380, h: 380 };
  return constrainCalculatorSize(viewport, mode, preferred);
}
