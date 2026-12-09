import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnnObj } from './annotations';
import {
  desktopOverlayAnnotationKey, desktopOverlaySettingsForBrush, desktopOverlaySettingsForTool,
  loadDesktopOverlayAnnotations, normalizeDesktopOverlayStatus, normalizeDesktopOverlayToolSettings,
  readDesktopOverlayToolSettings, saveDesktopOverlayAnnotations, writeDesktopOverlayToolSettings,
  DESKTOP_OVERLAY_TOOL_KEY,
} from './desktop-drawing-overlay';
import { defaultDrawingToolSettings, DRAWING_TOOL_SETTINGS_KEY } from './drawing-tool-settings';

function withStorage(run: () => void) {
  const values = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, String(value)); },
      removeItem: (key: string) => { values.delete(key); },
      clear: () => values.clear(),
    },
  });
  try { run(); } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  }
}

test('desktop overlay status defaults safely to interaction mode', () => {
  assert.deepEqual(normalizeDesktopOverlayStatus({ open: true, mode: 'drawing', visible: false }), {
    open: true, ready: false, mode: 'drawing', visible: false,
  });
  assert.deepEqual(normalizeDesktopOverlayStatus({ open: true, mode: 'bad', visible: 0 }), {
    open: true, ready: false, mode: 'interaction', visible: true,
  });
});

test('annotations are saved independently for each monitor window', () => withStorage(() => {
  const first = desktopOverlayAnnotationKey('desktop-drawing-overlay-0');
  const second = desktopOverlayAnnotationKey('desktop-drawing-overlay-1');
  assert.notEqual(first, second);
  const stroke: AnnObj = { id: 'overlay-ink', type: 'pen', color: '#173333', width: 3, points: [1, 2, 3, 4] };
  assert.equal(saveDesktopOverlayAnnotations('desktop-drawing-overlay-0', [stroke]), true);
  assert.deepEqual(loadDesktopOverlayAnnotations('desktop-drawing-overlay-0'), [stroke]);
  assert.deepEqual(loadDesktopOverlayAnnotations('desktop-drawing-overlay-1'), []);
}));

test('desktop overlay tool controls reuse the saved drawing profile settings', () => withStorage(() => {
  const saved = defaultDrawingToolSettings();
  saved.profiles.pen.color = '#112233';
  saved.profiles.pen.width = 4.5;
  saved.profiles.highlight.color = '#f4de35';
  saved.profiles.highlight.width = 22;
  saved.profiles.highlight.opacity = 34;
  localStorage.setItem(DRAWING_TOOL_SETTINGS_KEY, JSON.stringify(saved));
  const current = readDesktopOverlayToolSettings();
  const highlighter = desktopOverlaySettingsForTool(current, 'highlight');
  assert.equal(highlighter.color, '#f4de35');
  assert.equal(highlighter.width, 22);
  assert.equal(highlighter.highlightOpacity, 34);
  const marker = desktopOverlaySettingsForBrush(highlighter, 'marker');
  assert.equal(marker.brush, 'marker');
  assert.equal(marker.brushPresetId, null);
  const normalized = writeDesktopOverlayToolSettings(marker);
  assert.deepEqual(JSON.parse(localStorage.getItem(DESKTOP_OVERLAY_TOOL_KEY)!), normalized);
}));

test('invalid stored tool and color values are normalized before rendering', () => {
  assert.deepEqual(normalizeDesktopOverlayToolSettings({ tool: 'not-a-tool', color: 'url(javascript:alert(1))', width: 900 }), {
    tool: 'pen', brush: 'pen', brushPresetId: null, color: '#172333', width: 80, highlightOpacity: 40,
  });
});
