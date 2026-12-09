export type RadialOpenLevel = 0 | 1 | 2;

export function nextRadialOpenLevel(level: RadialOpenLevel): RadialOpenLevel {
  return level === 0 ? 1 : level === 1 ? 2 : 0;
}

export function radialNearScreenEdge(
  rect: { left: number; top: number; right: number; bottom: number },
  viewport: { width: number; height: number },
  margin = 48,
): boolean {
  return rect.left <= margin
    || rect.top <= margin
    || viewport.width - rect.right <= margin
    || viewport.height - rect.bottom <= margin;
}
