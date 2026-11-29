export type RecognizedShape = {
  type: 'line' | 'arrow' | 'rect' | 'ellipse' | 'circle' | 'triangle' | 'polyline' | 'star' | 'axes';
  confidence: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  points?: number[];
  closed?: boolean;
  cloud?: boolean;
  heart?: boolean;
};

export function recognizeSmartShape(
  flatPoints: number[],
  options?: {
    minConfidence?: number;
    sensitivity?: 'conservative' | 'balanced' | 'sensitive';
  },
): RecognizedShape | null;
