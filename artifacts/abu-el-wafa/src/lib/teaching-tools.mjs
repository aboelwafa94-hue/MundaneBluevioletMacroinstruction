export function normalizeSelectionPoints(points, width, height) {
  if (!Array.isArray(points) || points.length < 4 || points.length % 2 !== 0) return null;
  const safe = points.map((point) => Number(point));
  if (safe.some((point) => !Number.isFinite(point))) return null;
  const bounded = safe.map((point, index) => Math.max(0, Math.min(index % 2 === 0 ? width : height, point)));
  const xs = bounded.filter((_, index) => index % 2 === 0);
  const ys = bounded.filter((_, index) => index % 2 === 1);
  const x = Math.min(...xs), y = Math.min(...ys);
  const w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  if (w < 2 || h < 2) return null;
  return { x, y, width: w, height: h, points: bounded };
}

export function moveSolutionCover(cover, dx, dy, pageWidth = Number.POSITIVE_INFINITY, pageHeight = Number.POSITIVE_INFINITY) {
  const nextX = Math.max(0, Math.min(pageWidth - cover.width, cover.x + dx));
  const nextY = Math.max(0, Math.min(pageHeight - cover.height, cover.y + dy));
  const actualDx = nextX - cover.x;
  const actualDy = nextY - cover.y;
  return {
    ...cover,
    x: nextX,
    y: nextY,
    ...(cover.points ? { points: cover.points.map((point, index) => point + (index % 2 === 0 ? actualDx : actualDy)) } : {}),
  };
}

export function resizeSolutionCover(cover, width, height, pageWidth = Number.POSITIVE_INFINITY, pageHeight = Number.POSITIVE_INFINITY) {
  const nextWidth = Math.max(12, Math.min(pageWidth - cover.x, width));
  const nextHeight = Math.max(12, Math.min(pageHeight - cover.y, height));
  if (!cover.points?.length) return { ...cover, width: nextWidth, height: nextHeight };
  const sx = nextWidth / Math.max(1, cover.width);
  const sy = nextHeight / Math.max(1, cover.height);
  return {
    ...cover,
    width: nextWidth,
    height: nextHeight,
    points: cover.points.map((point, index) => index % 2 === 0
      ? cover.x + (point - cover.x) * sx
      : cover.y + (point - cover.y) * sy),
  };
}

export function cropRectFromSelection(selection, pixelWidth, pixelHeight) {
  const x = Math.max(0, Math.floor(selection.x / selection.pageWidth * pixelWidth));
  const y = Math.max(0, Math.floor(selection.y / selection.pageHeight * pixelHeight));
  const right = Math.min(pixelWidth, Math.ceil((selection.x + selection.width) / selection.pageWidth * pixelWidth));
  const bottom = Math.min(pixelHeight, Math.ceil((selection.y + selection.height) / selection.pageHeight * pixelHeight));
  return { x, y, width: Math.max(1, right - x), height: Math.max(1, bottom - y) };
}

export function normalizeExamCard(card) {
  const question = typeof card?.question === 'string' ? card.question.trim() : '';
  const sourceChoices = Array.isArray(card?.choices)
    ? card.choices.map((choice, sourceIndex) => ({ text: String(choice).trim(), sourceIndex })).filter(({ text }) => Boolean(text)).slice(0, 8)
    : [];
  const choices = sourceChoices.map(({ text }) => text);
  const correctIndex = Number.isInteger(card?.correctIndex)
    ? sourceChoices.findIndex(({ sourceIndex }) => sourceIndex === card.correctIndex)
    : null;
  const selectedIndex = Number.isInteger(card?.selectedIndex)
    ? sourceChoices.findIndex(({ sourceIndex }) => sourceIndex === card.selectedIndex)
    : null;
  return {
    question,
    choices,
    correctIndex: correctIndex === -1 ? null : correctIndex,
    selectedIndex: selectedIndex === -1 ? null : selectedIndex,
    revealed: card?.revealed === true,
  };
}
