export type ImageToolbarBounds = { x: number; y: number; w: number; h: number };

export function positionImageToolbar({
  box,
  pageWidth,
  pageHeight,
  toolbarWidth,
  toolbarHeight,
  margin = 4,
  gap = 8,
}: {
  box: ImageToolbarBounds;
  pageWidth: number;
  pageHeight: number;
  toolbarWidth: number;
  toolbarHeight: number;
  margin?: number;
  gap?: number;
}) {
  const availableWidth = Math.max(0, pageWidth - margin * 2);
  const fittedWidth = Math.min(toolbarWidth, availableWidth);
  const maxLeft = Math.max(margin, pageWidth - fittedWidth - margin);
  const left = Math.max(margin, Math.min(maxLeft, box.x));
  const above = box.y - toolbarHeight - gap;
  const below = box.y + box.h + gap;
  const top = above >= margin
    ? above
    : below + toolbarHeight <= pageHeight - margin
      ? below
      : Math.max(margin, pageHeight - toolbarHeight - margin);

  return { left, top, maxWidth: fittedWidth };
}
