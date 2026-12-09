/**
 * Free paper movement (ON): extra empty room on both sides of each page that can be written on.
 * Ink keeps the existing page-coordinate format: a stroke in the side room simply has negative x
 * or x greater than the page width. With room 0 (OFF, or any rotated/horizontal layout) every frame below
 * is identical to the original one, so old documents render exactly as before.
 */
export const FREE_SIDE_ROOM_RATIO = 0.5;

export function freeSideRoomPx(input: {
  enabled: boolean; viewportWidth: number; layer: string; kind: string | undefined; horizontal: boolean; rotation: number;
}): number {
  if (!input.enabled || input.layer !== 'page' || input.horizontal || input.rotation !== 0) return 0;
  if (input.kind !== 'pdf' && input.kind !== 'pptx') return 0;
  if (!Number.isFinite(input.viewportWidth) || input.viewportWidth <= 0) return 0;
  return Math.round(input.viewportWidth * FREE_SIDE_ROOM_RATIO);
}

/** SVG frame for a page ink layer. roomCss is in CSS px, scaleX converts page units to CSS px. */
export function inkSvgFrame(pageW: number, pageH: number, roomCss: number, scaleX: number) {
  const room = Math.max(0, roomCss);
  if (room === 0 || !(scaleX > 0)) {
    return { viewBox: `0 0 ${pageW} ${pageH}`, extended: false, style: undefined as undefined | { left: number; width: string } };
  }
  const m = room / scaleX;
  return {
    viewBox: `${-m} 0 ${pageW + 2 * m} ${pageH}`,
    extended: true,
    style: { left: -room, width: `calc(100% + ${2 * room}px)` },
  };
}
