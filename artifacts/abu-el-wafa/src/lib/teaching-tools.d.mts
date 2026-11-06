import type { SolutionCover } from './whiteboard-model';

export interface NormalizedSelection {
  x: number;
  y: number;
  width: number;
  height: number;
  points: number[];
}

export function normalizeSelectionPoints(points: number[], width: number, height: number): NormalizedSelection | null;
export function moveSolutionCover(cover: SolutionCover, dx: number, dy: number, pageWidth?: number, pageHeight?: number): SolutionCover;
export function resizeSolutionCover(cover: SolutionCover, width: number, height: number, pageWidth?: number, pageHeight?: number): SolutionCover;
export function cropRectFromSelection(
  selection: { x: number; y: number; width: number; height: number; pageWidth: number; pageHeight: number },
  pixelWidth: number,
  pixelHeight: number,
): { x: number; y: number; width: number; height: number };
export function normalizeExamCard(card: {
  question?: unknown;
  choices?: unknown;
  correctIndex?: unknown;
  selectedIndex?: unknown;
  revealed?: unknown;
}): {
  question: string;
  choices: string[];
  correctIndex: number | null;
  selectedIndex: number | null;
  revealed: boolean;
};
