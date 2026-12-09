const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const normalizedProgress = (progress) => clamp(Number.isFinite(Number(progress)) ? Number(progress) : 0, 0, 1);

export function solutionCoverProgress(cover) {
  if (cover.revealed) return 1;
  const progress = Number(cover.revealProgress);
  return Number.isFinite(progress) ? clamp(progress, 0, 1) : 0;
}

export function solutionCoverProgressAfterDrag(startProgress, deltaY, coverHeight) {
  if (!Number.isFinite(coverHeight) || coverHeight <= 0 || !Number.isFinite(deltaY)) {
    return clamp(startProgress, 0, 1);
  }
  const next = clamp(startProgress + deltaY / coverHeight, 0, 1);
  return Math.round(next * 4) / 4;
}

export function setSolutionCoverProgress(objects, id, progress) {
  const normalized = Math.round(normalizedProgress(progress) * 4) / 4;
  return objects.map((object) => object.id === id && object.type === 'solution-cover'
    ? { ...object, revealProgress: normalized, revealed: normalized >= 1 }
    : object);
}

export function setAllSolutionCoversProgress(objects, progress) {
  const normalized = Math.round(normalizedProgress(progress) * 4) / 4;
  return objects.map((object) => object.type === 'solution-cover'
    ? { ...object, revealProgress: normalized, revealed: normalized >= 1 }
    : object);
}

export function toggledSolutionCover(cover) {
  const progress = solutionCoverProgress(cover) < 1 ? 1 : 0;
  return { ...cover, revealProgress: progress, revealed: progress >= 1 };
}
