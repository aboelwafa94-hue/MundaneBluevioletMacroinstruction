export type CalculatorKeypadMode = 'basic' | 'scientific';

export interface CalculatorSize {
  w: number;
  h: number;
}

export function fittedCalculatorSize(
  viewport: { width: number; height: number },
  mode: CalculatorKeypadMode,
): CalculatorSize {
  const maxWidth = Math.max(280, Math.min(760, viewport.width - 16));
  const maxHeight = Math.max(300, Math.min(850, viewport.height - 16));
  const preferred = mode === 'scientific' ? { w: 680, h: 560 } : { w: 420, h: 560 };
  return {
    w: Math.round(Math.max(Math.min(320, maxWidth), Math.min(maxWidth, preferred.w))),
    h: Math.round(Math.max(Math.min(360, maxHeight), Math.min(maxHeight, preferred.h))),
  };
}
