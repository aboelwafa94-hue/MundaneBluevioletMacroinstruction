type Point = { x: number; y: number };
type Viewport = { width: number; height: number };

export function clampFloatingBubblePosition(point: Point, viewport: Viewport, bubbleSize?: number, margin?: number): Point;
export function floatingBubblesShouldGroup(first: Point | null | undefined, second: Point | null | undefined, threshold?: number): boolean;
export function shouldAutoCollapseFloatingWindow(options?: { primaryPdf?: boolean; pinned?: boolean }): boolean;
export function scaleFloatingWindow(rect: Point & { width: number; height: number }, viewport: Viewport, factor: number): Point & { width: number; height: number };
export function resizeFloatingWindowFromCorner(
  rect: Point & { width: number; height: number },
  viewport: Viewport,
  corner: 'left' | 'right',
  deltaX: number,
  deltaY: number,
): Point & { width: number; height: number };
export function separateFloatingBubblePositions(point: Point, viewport: Viewport, bubbleSize?: number, gap?: number, margin?: number): [Point, Point];
