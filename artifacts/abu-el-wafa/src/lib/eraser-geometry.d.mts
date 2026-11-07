export interface EraserSample {
  x: number;
  y: number;
  radius: number;
}

export function eraseStrokePartially<T extends {
  id: string;
  points: number[];
  width: number;
  widths?: number[];
  breaks?: number[];
}>(stroke: T, samples: EraserSample[], createId: () => string): T[];
export function isEraserTarget(object: { type: string }, mode: 'stroke' | 'area' | 'object', onlyHighlighter?: boolean): boolean;
export function sampleEraserSweep(previous: EraserSample | null | undefined, next: EraserSample, sensitivity?: number): EraserSample[];
