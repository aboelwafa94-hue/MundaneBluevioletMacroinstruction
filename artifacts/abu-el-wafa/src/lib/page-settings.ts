import { readJSON, writeJSON } from './settings';

export type PageSettings = {
  scrollDirection: 'vertical' | 'horizontal' | 'auto';
  turnMode: 'continuous' | 'single' | 'page' | 'spread';
  pageNumberPosition: 'top' | 'bottom' | 'hidden';
  pageSelection: boolean;
  insertPage: 'end' | 'after-current';
  navigationStep: 1 | 2;
  freeMoving: boolean;
  dragResistance: number;
  fitMode: 'width' | 'page';
  rotation: 0 | 90 | 180 | 270;
  preserveViewOnResize: boolean;
  fitOnFullscreen: boolean;
};

export const DEFAULT_PAGE_SETTINGS: PageSettings = {
  scrollDirection: 'auto',
  turnMode: 'continuous',
  pageNumberPosition: 'bottom',
  pageSelection: false,
  insertPage: 'end',
  navigationStep: 1,
  freeMoving: true,
  dragResistance: 0,
  fitMode: 'width',
  rotation: 0,
  preserveViewOnResize: true,
  fitOnFullscreen: false,
};

export const PAGE_SETTINGS_DEFAULTS_KEY = 'aew:page-settings:defaults';
export const pageSettingsKey = (docId: string) => `aew:page-settings:${docId}`;
export const TWO_PAGE_SPREAD_SCROLL_NOTICE =
  'Two-page spread is arranged as vertical rows in this viewer. Horizontal scrolling is unavailable in that mode.';
export const isHorizontalPageScrollDisabled = (turnMode: PageSettings['turnMode']) => turnMode === 'spread';

const rotations = new Set([0, 90, 180, 270]);

export function normalizePageSettings(value: unknown): PageSettings {
  const saved = value && typeof value === 'object' ? value as Partial<PageSettings> : {};
  const rotation = Number(saved.rotation);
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
    pageNumberPosition: saved.pageNumberPosition === 'top' || saved.pageNumberPosition === 'hidden' ? saved.pageNumberPosition : 'bottom',
    pageSelection: saved.pageSelection === true,
    insertPage: saved.insertPage === 'after-current' ? 'after-current' : 'end',
    navigationStep: saved.navigationStep === 2 ? 2 : 1,
    freeMoving: saved.freeMoving !== false,
    dragResistance: Number.isFinite(saved.dragResistance) ? Math.max(0, Math.min(80, Math.round(saved.dragResistance!))) : 0,
    fitMode: saved.fitMode === 'page' ? 'page' : 'width',
    rotation: rotations.has(rotation) ? rotation as PageSettings['rotation'] : 0,
    preserveViewOnResize: saved.preserveViewOnResize !== false,
    fitOnFullscreen: saved.fitOnFullscreen === true,
  };
}

export function readDefaultPageSettings() {
  return normalizePageSettings(readJSON(PAGE_SETTINGS_DEFAULTS_KEY, DEFAULT_PAGE_SETTINGS));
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
  writeJSON(PAGE_SETTINGS_DEFAULTS_KEY, normalizePageSettings(settings));
}
