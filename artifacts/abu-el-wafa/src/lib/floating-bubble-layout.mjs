export function clampFloatingBubblePosition(point, viewport, bubbleSize = 48, margin = 8) {
  const width = Math.max(1, Number(viewport?.width) || 1);
  const height = Math.max(1, Number(viewport?.height) || 1);
  return {
    x: Math.max(margin, Math.min(width - bubbleSize - margin, Number(point?.x) || 0)),
    y: Math.max(margin, Math.min(height - bubbleSize - margin, Number(point?.y) || 0)),
  };
}

export function floatingBubblesShouldGroup(first, second, threshold = 58) {
  if (!first || !second) return false;
  return Math.hypot(first.x - second.x, first.y - second.y) <= threshold;
}

export function shouldAutoCollapseFloatingWindow({ primaryPdf = false, pinned = false } = {}) {
  return primaryPdf && !pinned;
}

export function separateFloatingBubblePositions(point, viewport, bubbleSize = 48, gap = 6, margin = 8) {
  const center = clampFloatingBubblePosition(point, viewport, bubbleSize, margin);
  const horizontalRoom = viewport.width >= bubbleSize * 2 + gap + margin * 2;
  if (horizontalRoom && center.x <= viewport.width - bubbleSize * 2 - gap - margin) {
    return [
      clampFloatingBubblePosition({ x: center.x, y: center.y }, viewport, bubbleSize, margin),
      clampFloatingBubblePosition({ x: center.x + bubbleSize + gap, y: center.y }, viewport, bubbleSize, margin),
    ];
  }
  return [
    clampFloatingBubblePosition({ x: center.x, y: center.y }, viewport, bubbleSize, margin),
    clampFloatingBubblePosition({ x: center.x, y: center.y + bubbleSize + gap }, viewport, bubbleSize, margin),
  ];
}
