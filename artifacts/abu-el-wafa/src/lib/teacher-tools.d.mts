export interface TeacherBounds { x: number; y: number; w: number; h: number }
export function selectionBounds(points: number[]): TeacherBounds | null;
export function canStartTeacherSelectionPointer(
  pointerType: string,
  button: number,
  isPrimary: boolean,
  allowTouch?: boolean,
  buttons?: number,
  allowWindowsTabletFallback?: boolean,
): boolean;
export function normalizeSelection(points: number[], pageWidth: number, pageHeight: number, minArea?: number): { points: number[]; bounds: TeacherBounds } | null;
export function resizeBoxFromHandle(start: TeacherBounds, handle: string, pointer: { x: number; y: number }, lockRatio?: boolean, minSize?: number): TeacherBounds;
export function scalePointsToBox(points: number[], start: TeacherBounds, next: TeacherBounds): number[];
export function cropCanvasToPng(source: HTMLCanvasElement | null, pageWidth: number, pageHeight: number, points: number[], rotation?: number): string | null;
export function validateExamQuestion(question: string, optionLines: string[], correctIndex: number): { ok: true; question: string; options: string[]; correctIndex: number } | { ok: false; error: string };
