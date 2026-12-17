import { readJSON, writeJSON } from './settings';

export type PageSettings = {
  scrollDirection: 'vertical' | 'horizontal' | 'auto';
  turnMode: 'continuous' | 'single' | 'page' | 'spread';
  /** Android-only PDF view preference; other platforms keep using turnMode unchanged. */
  androidPdfBookMode: boolean;
  pageNumberPosition: 'top' | 'bottom' | 'hidden';
  pageSelection: boolean;
  insertPage: 'end' | 'after-current';
  navigationStep: 1 | 2;
  freeMoving: boolean;
  dragResistance: number;
  fitMode: 'width' | 'page';
  rotation: number;
  rotationByPage: Record<string, number>;
  preserveViewOnResize: boolean;
  /** Free paper movement: OFF (default) keeps a fit-width page from drifting sideways; ON lets the page pan left/right freely. */
  freePaperMovement: boolean;
};

export const DEFAULT_PAGE_SETTINGS: PageSettings = {
  scrollDirection: 'auto',
  turnMode: 'continuous',
  androidPdfBookMode: false,
  pageNumberPosition: 'bottom',
  pageSelection: false,
  insertPage: 'end',
  navigationStep: 1,
  freeMoving: true,
  dragResistance: 0,
  fitMode: 'width',
  rotation: 0,
  rotationByPage: {},
  preserveViewOnResize: true,
  freePaperMovement: false,
};

export const PAGE_SETTINGS_DEFAULTS_KEY = 'aew:page-settings:defaults';
export const PAGE_ROTATION_LONG_PRESS_MS = 600;
export const pageSettingsKey = (docId: string) => `aew:page-settings:${docId}`;
export const TWO_PAGE_SPREAD_SCROLL_NOTICE =
  'Two-page spread is arranged as vertical rows in this viewer. Horizontal scrolling is unavailable in that mode.';
export const isHorizontalPageScrollDisabled = (turnMode: PageSettings['turnMode']) => turnMode === 'spread';

export function normalizePageRotation(value: unknown) {
  const degrees = Number(value);
  if (!Number.isFinite(degrees)) return 0;
  const normalized = ((degrees % 360) + 360) % 360;
  return Math.abs(normalized) < 0.01 || Math.abs(normalized - 360) < 0.01
    ? 0
    : Math.round(normalized * 10) / 10;
}

function normalizePageRotationMap(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([page]) => /^\d+$/.test(page) && Number(page) > 0 && Number(page) <= 100_000)
    .slice(0, 20_000);
  return Object.fromEntries(entries.map(([page, rotation]) => [page, normalizePageRotation(rotation)]));
}

export function pageRotationForPage(settings: Pick<PageSettings, 'rotation' | 'rotationByPage'>, pageNumber: number) {
  const page = Math.floor(pageNumber);
  if (page < 1) return normalizePageRotation(settings.rotation);
  return normalizePageRotation(settings.rotationByPage[String(page)] ?? settings.rotation);
}

export function withPageRotation(settings: PageSettings, pageNumber: number, degrees: number): PageSettings {
  const page = Math.floor(pageNumber);
  if (page < 1) return settings;
  const rotation = normalizePageRotation(degrees);
  const rotationByPage = { ...settings.rotationByPage };
  if (rotation === settings.rotation) delete rotationByPage[String(page)];
  else rotationByPage[String(page)] = rotation;
  return { ...settings, rotationByPage };
}

export function rotateAllPageRotations(settings: PageSettings, pageCount: number, delta: number): PageSettings {
  const rotation = normalizePageRotation(settings.rotation + delta);
  const rotationByPage: Record<string, number> = {};
  for (const [page, current] of Object.entries(settings.rotationByPage)) {
    const pageNumber = Number(page);
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pageCount) continue;
    const next = normalizePageRotation(current + delta);
    if (next !== rotation) rotationByPage[page] = next;
  }
  return { ...settings, rotation, rotationByPage };
}

export function rotatedPageBounds(width: number, height: number, rotation: number) {
  const radians = normalizePageRotation(rotation) * Math.PI / 180;
  const cosine = Math.abs(Math.cos(radians));
  const sine = Math.abs(Math.sin(radians));
  return {
    w: Math.max(1, width * cosine + height * sine),
    h: Math.max(1, width * sine + height * cosine),
  };
}

export function normalizePageSettings(value: unknown): PageSettings {
  const saved = value && typeof value === 'object' ? value as Partial<PageSettings> : {};
  const rotation = normalizePageRotation(saved.rotation);
  const turnMode = saved.turnMode === 'single' || saved.turnMode === 'page' || saved.turnMode === 'spread'
    ? saved.turnMode
    : 'continuous';
  const requestedScrollDirection = saved.scrollDirection === 'vertical' || saved.scrollDirection === 'horizontal'
    ? saved.scrollDirection
    : 'auto';
  return {
    // Spread mode lays each pair across one row, with rows stacked vertically.
    // Persist a supported value rather than silently letting viewer and control
    // state disagree about the active scroll axis.
    scrollDirection: turnMode === 'spread' && requestedScrollDirection === 'horizontal'
      ? 'vertical'
      : requestedScrollDirection,
    turnMode,
    androidPdfBookMode: saved.androidPdfBookMode === true,
    pageNumberPosition: saved.pageNumberPosition === 'top' || saved.pageNumberPosition === 'hidden' ? saved.pageNumberPosition : 'bottom',
    pageSelection: saved.pageSelection === true,
    insertPage: saved.insertPage === 'after-current' ? 'after-current' : 'end',
    navigationStep: saved.navigationStep === 2 ? 2 : 1,
    freeMoving: saved.freeMoving !== false,
    dragResistance: Number.isFinite(saved.dragResistance) ? Math.max(0, Math.min(80, Math.round(saved.dragResistance!))) : 0,
    fitMode: saved.fitMode === 'page' ? 'page' : 'width',
    rotation,
    rotationByPage: normalizePageRotationMap(saved.rotationByPage),
    preserveViewOnResize: saved.preserveViewOnResize !== false,
    freePaperMovement: saved.freePaperMovement === true,
  };
}

export function readDefaultPageSettings() {
  return { ...normalizePageSettings(readJSON(PAGE_SETTINGS_DEFAULTS_KEY, DEFAULT_PAGE_SETTINGS)), rotationByPage: {} };
}

export function readDocumentPageSettings(docId: string) {
  const defaults = readDefaultPageSettings();
  if (!docId) return defaults;
  return normalizePageSettings(readJSON(pageSettingsKey(docId), defaults));
}

export function saveDocumentPageSettings(docId: string, settings: PageSettings) {
  if (docId) writeJSON(pageSettingsKey(docId), normalizePageSettings(settings));
}

export function saveDefaultPageSettings(settings: PageSettings) {
  writeJSON(PAGE_SETTINGS_DEFAULTS_KEY, normalizePageSettings({ ...settings, rotationByPage: {} }));
}
