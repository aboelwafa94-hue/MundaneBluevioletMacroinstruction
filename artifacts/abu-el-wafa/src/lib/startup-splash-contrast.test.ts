import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  applyStartupSplashPreset,
  clampStartupLayerPosition,
  createDefaultStartupSplashDesign,
  hasStartupSplashChanges,
  normalizeStartupSplashDesign,
  startupTextContrastIssues,
} from './startup-splash-design';

const splashStyle = new URL('../components/startup-splash.css', import.meta.url);
const stageStyle = new URL('../components/startup-splash-stage.css', import.meta.url);
const splashComponent = new URL('../components/startup-splash.tsx', import.meta.url);
const startupEditor = new URL('../components/startup-screen-editor.tsx', import.meta.url);
const settingsPage = new URL('../pages/settings-center.tsx', import.meta.url);

test('startup screen covers the window without blocking the app and has a split loading indicator', async () => {
  const [splashCss, stageCss, component] = await Promise.all([
    readFile(splashStyle, 'utf8'), readFile(stageStyle, 'utf8'), readFile(splashComponent, 'utf8'),
  ]);
  assert.match(splashCss, /position:\s*fixed/);
  assert.match(splashCss, /pointer-events:\s*none/);
  assert.match(component, /SPLASH_DURATION\s*=\s*900/);
  assert.match(stageCss, /\.aew-startup-stage-shell--fullscreen[\s\S]*?inset:\s*0/);
  assert.match(stageCss, /\.aew-startup-stage__loader-ring\s*>\s*i:nth-child\(2\)/);
  assert.match(stageCss, /animation-direction:\s*reverse/);
});

test('migrated light and dark startup designs keep visible text at accessible contrast', () => {
  for (const theme of ['light', 'dark'] as const) {
    assert.deepEqual(startupTextContrastIssues(createDefaultStartupSplashDesign(theme)), [], `${theme} default contrast`);
  }
  const darkDesign = createDefaultStartupSplashDesign('dark');
  const lowContrast = {
    ...darkDesign,
    texts: {
      ...darkDesign.texts,
      arabicName: { ...darkDesign.texts.arabicName, color: darkDesign.background.color },
    },
  };
  assert.ok(startupTextContrastIssues(lowContrast).includes('arabicName'));
});

test('old caption and portrait settings migrate into the independent startup design', () => {
  const design = normalizeStartupSplashDesign(null, {
    theme: 'light',
    captionAr: 'نص عربي محفوظ',
    captionEn: 'Saved English caption',
    portraitAdjustments: {
      fit: 'cover', x: 17, y: 72, zoom: 135, opacity: 82, blur: 2,
      brightness: 110, overlayColor: '#234567',
    },
    portraitOverlay: 25,
  });
  assert.equal(design.texts.description.textAr, 'نص عربي محفوظ');
  assert.equal(design.texts.description.textEn, 'Saved English caption');
  assert.equal(design.portrait.cropX, 17);
  assert.equal(design.portrait.cropY, 72);
  assert.equal(design.portrait.zoom, 135);
  assert.equal(design.portrait.overlayColor, '#234567');
  assert.equal(design.portrait.overlayOpacity, 25);
  assert.equal(design.portrait.visible, true);
});

test('startup layout presets and drag positions keep layers inside the canvas', () => {
  const centered = applyStartupSplashPreset(createDefaultStartupSplashDesign(), 'centered');
  assert.equal(centered.preset, 'centered');
  assert.ok(centered.portrait.x >= 0 && centered.portrait.x + centered.portrait.width <= 100);
  assert.ok(centered.portrait.y >= 0 && centered.portrait.y + centered.portrait.height <= 100);

  const moved = clampStartupLayerPosition({ x: 20, y: 30, width: 35, height: 40 }, 96, 98);
  assert.equal(moved.x, 65);
  assert.equal(moved.y, 60);
  const normalized = normalizeStartupSplashDesign({
    portrait: { x: 96, y: 98, width: 35, height: 40 },
    texts: { arabicName: { x: 97, y: 99, width: 20 } },
  });
  assert.equal(normalized.portrait.x, 65);
  assert.equal(normalized.portrait.y, 60);
  assert.equal(normalized.texts.arabicName.x, 80);
});

test('changing or clearing only the startup image enables saving', () => {
  const design = createDefaultStartupSplashDesign();
  assert.equal(hasStartupSplashChanges(design, design), false, 'no changes stay clean');
  assert.equal(hasStartupSplashChanges(design, design, true), true, 'a staged image or removal is a saveable change');
  assert.equal(hasStartupSplashChanges({ ...design, preset: 'custom' }, design), true, 'design edits remain saveable');
});

test('startup image drafts are connected to the editor save state', async () => {
  const [editor, page] = await Promise.all([
    readFile(startupEditor, 'utf8'),
    readFile(settingsPage, 'utf8'),
  ]);
  assert.match(editor, /hasStartupSplashChanges\(draft,\s*currentDesign,\s*hasPendingImageChanges\)/);
  assert.match(page, /hasPendingImageChanges=\{Boolean\([\s\S]*?startupBackgroundCleared[\s\S]*?startupPortraitCleared/);
});

test('invalid and older startup settings normalize safely without losing the saved layer content', () => {
  const design = normalizeStartupSplashDesign({
    version: 0,
    preset: 'unknown',
    background: { kind: 'invalid', color: 'bad' },
    texts: {
      custom: { visible: true, textAr: 'ملاحظة', textEn: 'Note', x: 99, width: 80 },
    },
    layerOrder: ['custom', 'custom', 'invalid'],
  });
  assert.equal(design.version, 1);
  assert.equal(design.background.kind, 'linear');
  assert.equal(design.texts.custom.textAr, 'ملاحظة');
  assert.equal(design.texts.custom.x + design.texts.custom.width, 100);
  assert.equal(new Set(design.layerOrder).size, design.layerOrder.length);
  assert.equal(design.layerOrder.length, 7);
});
