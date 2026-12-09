export function selectionBounds(points) {
  if (!Array.isArray(points) || points.length < 4 || points.length % 2 !== 0) return null;
  const xs = [], ys = [];
  for (let i = 0; i < points.length; i += 2) {
    const x = Number(points[i]), y = Number(points[i + 1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    xs.push(x); ys.push(y);
  }
  const x = Math.min(...xs), y = Math.min(...ys);
  const w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  return Number.isFinite(w * h) ? { x, y, w, h } : null;
}

export function canStartTeacherSelectionPointer(
  pointerType,
  button,
  isPrimary,
  allowTouch = false,
  buttons = 0,
  allowWindowsTabletFallback = false,
) {
  const penTipContact = pointerType === 'pen'
    && (button === 0 || (button === -1 && (Number(buttons) & 1) === 1));
  const trackedMouseContact = allowWindowsTabletFallback
    && pointerType === 'mouse' && button === 0 && (Number(buttons) & 1) === 1;
  const primaryPress = button === 0 || penTipContact;
  const primaryPointer = isPrimary === true
    || (allowWindowsTabletFallback && penTipContact)
    || trackedMouseContact;
  return primaryPress && primaryPointer
    && (pointerType === 'mouse' || pointerType === 'pen' || (allowTouch && pointerType === 'touch'));
}

export function normalizeSelection(points, pageWidth, pageHeight, minArea = 9) {
  const width = Number(pageWidth), height = Number(pageHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  if (!Array.isArray(points) || points.length < 6 || points.length % 2 !== 0) return null;
  const clamped = [];
  for (let i = 0; i < points.length; i += 2) {
    const x = Number(points[i]), y = Number(points[i + 1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    clamped.push(Math.min(width, Math.max(0, x)), Math.min(height, Math.max(0, y)));
  }
  const bounds = selectionBounds(clamped);
  return bounds && bounds.w * bounds.h >= minArea ? { points: clamped, bounds } : null;
}

export function resizeBoxFromHandle(start, handle, pointer, lockRatio = false, minSize = 12) {
  let left = start.x, right = start.x + start.w, top = start.y, bottom = start.y + start.h;
  if (handle.includes('w')) left = Math.min(pointer.x, right - minSize);
  if (handle.includes('e')) right = Math.max(pointer.x, left + minSize);
  if (handle.includes('n')) top = Math.min(pointer.y, bottom - minSize);
  if (handle.includes('s')) bottom = Math.max(pointer.y, top + minSize);
  if (lockRatio && handle.length === 2 && start.w > 0 && start.h > 0) {
    const ratio = start.w / start.h;
    const anchorX = handle.includes('w') ? right : left;
    const anchorY = handle.includes('n') ? bottom : top;
    const dx = pointer.x - anchorX, dy = pointer.y - anchorY;
    const widthFromX = Math.max(minSize, Math.abs(dx));
    const heightFromY = Math.max(minSize, Math.abs(dy));
    const w = Math.max(widthFromX, heightFromY * ratio);
    const h = w / ratio;
    left = handle.includes('w') ? anchorX - w : anchorX;
    right = handle.includes('w') ? anchorX : anchorX + w;
    top = handle.includes('n') ? anchorY - h : anchorY;
    bottom = handle.includes('n') ? anchorY : anchorY + h;
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export function scalePointsToBox(points, start, next) {
  const sx = start.w > 0 ? next.w / start.w : 1;
  const sy = start.h > 0 ? next.h / start.h : 1;
  return points.map((value, index) => index % 2 === 0
    ? next.x + (value - start.x) * sx
    : next.y + (value - start.y) * sy);
}

export function cropCanvasToPng(source, pageWidth, pageHeight, points, rotation = 0) {
  const region = normalizeSelection(points, pageWidth, pageHeight);
  if (!source || !region || !source.width || !source.height || typeof document === 'undefined') return null;
  const normalizedRotation = ((Number(rotation) || 0) % 360 + 360) % 360;
  if (![0, 90, 180, 270].includes(normalizedRotation)) return null;
  const { bounds } = region;
  const sourceScaleX = source.width / pageWidth;
  const sourceScaleY = source.height / pageHeight;
  const desiredWidth = Math.max(1, Math.ceil(bounds.w * sourceScaleX));
  const desiredHeight = Math.max(1, Math.ceil(bounds.h * sourceScaleY));
  const downscale = Math.min(1, 4096 / Math.max(desiredWidth, desiredHeight), Math.sqrt(12_000_000 / (desiredWidth * desiredHeight)));
  const outputWidth = Math.max(1, Math.floor(desiredWidth * downscale));
  const outputHeight = Math.max(1, Math.floor(desiredHeight * downscale));
  const crop = document.createElement('canvas');
  crop.width = outputWidth; crop.height = outputHeight;
  let rotated = null;
  try {
    const context = crop.getContext('2d');
    if (!context) return null;
    const sx = sourceScaleX * (outputWidth / (bounds.w * sourceScaleX));
    const sy = sourceScaleY * (outputHeight / (bounds.h * sourceScaleY));
    context.beginPath();
    for (let i = 0; i < region.points.length; i += 2) {
      const x = (region.points[i] - bounds.x) * sx, y = (region.points[i + 1] - bounds.y) * sy;
      if (i === 0) context.moveTo(x, y); else context.lineTo(x, y);
    }
    context.closePath();
    context.clip();
    context.drawImage(
      source,
      bounds.x * sourceScaleX, bounds.y * sourceScaleY, bounds.w * sourceScaleX, bounds.h * sourceScaleY,
      0, 0, outputWidth, outputHeight,
    );
    if (normalizedRotation === 0) return crop.toDataURL('image/png');
    rotated = document.createElement('canvas');
    rotated.width = normalizedRotation % 180 === 0 ? crop.width : crop.height;
    rotated.height = normalizedRotation % 180 === 0 ? crop.height : crop.width;
    const rotatedContext = rotated.getContext('2d');
    if (!rotatedContext) return null;
    if (normalizedRotation === 90) {
      rotatedContext.translate(rotated.width, 0); rotatedContext.rotate(Math.PI / 2);
    } else if (normalizedRotation === 180) {
      rotatedContext.translate(rotated.width, rotated.height); rotatedContext.rotate(Math.PI);
    } else {
      rotatedContext.translate(0, rotated.height); rotatedContext.rotate(-Math.PI / 2);
    }
    rotatedContext.drawImage(crop, 0, 0);
    return rotated.toDataURL('image/png');
  } finally {
    // The encoded PNG is now the persistent image. Release temporary pixel
    // buffers immediately instead of waiting for a later garbage collection.
    crop.width = 0; crop.height = 0;
    if (rotated) { rotated.width = 0; rotated.height = 0; }
  }
}

export function validateExamQuestion(question, optionLines, correctIndex) {
  const cleanQuestion = String(question ?? '').trim();
  const entries = (Array.isArray(optionLines) ? optionLines : []).map((option) => String(option ?? '').trim()).slice(0, 6);
  const options = entries.filter(Boolean);
  const answer = Number(correctIndex);
  if (!cleanQuestion) return { ok: false, error: 'question-required' };
  if (options.length < 2) return { ok: false, error: 'two-options-required' };
  if (!Number.isInteger(answer) || answer < 0 || answer >= entries.length || !entries[answer]) return { ok: false, error: 'correct-answer-required' };
  const normalizedAnswer = entries.slice(0, answer).filter(Boolean).length;
  return { ok: true, question: cleanQuestion, options, correctIndex: normalizedAnswer };
}
