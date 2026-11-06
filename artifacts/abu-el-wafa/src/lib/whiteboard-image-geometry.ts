import type { BoardImage } from './whiteboard-model';

export type BoardImageResizeHandle =
  | 'left' | 'right' | 'top' | 'bottom'
  | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface WhiteboardPoint { x: number; y: number }
export interface WhiteboardRect { left: number; top: number; width: number; height: number }

const MIN_IMAGE_EDGE = 36;
const clamp = (value: number, min: number, max: number) =>
  Math.max(Math.min(min, max), Math.min(max, value));

/** Convert a client pointer coordinate into logical whiteboard page units. */
export function clientPointToWhiteboard(
  point: WhiteboardPoint,
  rect: WhiteboardRect,
  pageWidth: number,
  pageHeight: number,
): WhiteboardPoint {
  const scaleX = rect.width / Math.max(1, pageWidth);
  const scaleY = rect.height / Math.max(1, pageHeight);
  return {
    x: (point.x - rect.left) / Math.max(0.0001, scaleX),
    y: (point.y - rect.top) / Math.max(0.0001, scaleY),
  };
}

export function moveBoardImage(
  image: BoardImage,
  start: WhiteboardPoint,
  current: WhiteboardPoint,
  pageWidth: number,
  pageHeight: number,
): BoardImage {
  const maxX = Math.max(0, pageWidth - image.width);
  const maxY = Math.max(0, pageHeight - image.height);
  const minX = clamp(image.x + current.x - start.x, 0, maxX);
  const minY = clamp(image.y + current.y - start.y, 0, maxY);
  return { ...image, x: minX, y: minY };
}

/** Apply an absolute gesture delta to its original image snapshot, not the last pointer frame. */
export function updateBoardImageFromGesture(
  original: BoardImage,
  start: WhiteboardPoint,
  current: WhiteboardPoint,
  handle: 'move' | BoardImageResizeHandle,
  pageWidth: number,
  pageHeight: number,
  preserveAspectRatio: boolean,
): BoardImage {
  return handle === 'move'
    ? moveBoardImage(original, start, current, pageWidth, pageHeight)
    : resizeBoardImage(original, start, current, handle, pageWidth, pageHeight, preserveAspectRatio);
}

export function resizeBoardImage(
  image: BoardImage,
  start: WhiteboardPoint,
  current: WhiteboardPoint,
  handle: BoardImageResizeHandle,
  pageWidth: number,
  pageHeight: number,
  preserveAspectRatio: boolean,
): BoardImage {
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  const left = image.x;
  const top = image.y;
  const right = left + image.width;
  const bottom = top + image.height;
  const minWidth = Math.min(MIN_IMAGE_EDGE, pageWidth);
  const minHeight = Math.min(MIN_IMAGE_EDGE, pageHeight);

  if (handle === 'left' || handle === 'right') {
    const nextLeft = handle === 'left' ? clamp(left + dx, 0, right - minWidth) : left;
    const nextRight = handle === 'right' ? clamp(right + dx, left + minWidth, pageWidth) : right;
    return { ...image, x: nextLeft, width: nextRight - nextLeft };
  }
  if (handle === 'top' || handle === 'bottom') {
    const nextTop = handle === 'top' ? clamp(top + dy, 0, bottom - minHeight) : top;
    const nextBottom = handle === 'bottom' ? clamp(bottom + dy, top + minHeight, pageHeight) : bottom;
    return { ...image, y: nextTop, height: nextBottom - nextTop };
  }

  const leftHandle = handle.endsWith('left');
  const topHandle = handle.startsWith('top');
  const signX = leftHandle ? -1 : 1;
  const signY = topHandle ? -1 : 1;
  const maxWidth = leftHandle ? right : pageWidth - left;
  const maxHeight = topHandle ? bottom : pageHeight - top;
  let nextWidth = clamp(image.width + signX * dx, minWidth, maxWidth);
  let nextHeight = clamp(image.height + signY * dy, minHeight, maxHeight);

  if (preserveAspectRatio) {
    const relativeWidthChange = Math.abs(nextWidth - image.width) / Math.max(1, image.width);
    const relativeHeightChange = Math.abs(nextHeight - image.height) / Math.max(1, image.height);
    const minScale = Math.max(minWidth / image.width, minHeight / image.height);
    const maxScale = Math.min(maxWidth / image.width, maxHeight / image.height);
    const desiredScale = relativeWidthChange >= relativeHeightChange
      ? nextWidth / image.width
      : nextHeight / image.height;
    const scale = clamp(desiredScale, minScale, maxScale);
    nextWidth = image.width * scale;
    nextHeight = image.height * scale;
  }

  return {
    ...image,
    x: leftHandle ? right - nextWidth : left,
    y: topHandle ? bottom - nextHeight : top,
    width: nextWidth,
    height: nextHeight,
  };
}
