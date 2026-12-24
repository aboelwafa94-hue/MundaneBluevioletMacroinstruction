import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');
const iconDirectory = resolve(appRoot, 'src/assets/radial-modern-3d');

const expectedAssets = [
  'angle', 'brush', 'calculator', 'circle', 'color-edit', 'ellipse', 'eraser',
  'eye-closed', 'eye-open', 'felt-tip', 'files', 'fountain', 'hand', 'highlighter',
  'history-arrow', 'line', 'more-dots', 'page-arrow', 'pen', 'pencil',
  'pointer', 'rectangle', 'select', 'shape-arrow', 'shapes', 'sliders',
  'teacher-tools', 'text', 'whiteboard',
].map((name) => `${name}.png`);

test('Modern 3D radial actions resolve to locally bundled icon assets', async () => {
  const assets = (await readdir(iconDirectory)).filter((name) => name.endsWith('.png')).sort();
  assert.deepEqual(assets, expectedAssets);

  const registry = await readFile(resolve(appRoot, 'src/lib/radial-modern-3d-assets.ts'), 'utf8');
  assert.match(registry, /import\s+\w+\s+from '\.\.\/assets\/radial-modern-3d\/[^']+\.png\?url'/);
  for (const name of expectedAssets) {
    assert.ok(registry.includes(`/radial-modern-3d/${name}?url'`), `missing static local import for ${name}`);
  }
  for (const name of ['brush.png', 'felt-tip.png']) {
    const png = await readFile(resolve(iconDirectory, name));
    assert.equal(png.readUInt32BE(16), 256, `${name} width`);
    assert.equal(png.readUInt32BE(20), 256, `${name} height`);
    assert.equal(png[25], 6, `${name} must keep a transparent RGBA channel`);
  }
});

test('Classic remains the default and the Modern 3D choice persists in existing toolbar preferences', async () => {
  const [toolbar, settings, workspace] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/pages/settings-center.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8'),
  ]);

  assert.match(toolbar, /radialIconStyle: 'classic'/);
  assert.match(toolbar, /radialIconStyle: value\?\.radialIconStyle === 'modern3d' \? 'modern3d' : 'classic'/);
  assert.match(settings, /readJSON<Partial<ToolbarPresentation>>\(TOOLBAR_PRESENTATION_KEY/);
  assert.match(settings, /writeJSON\(TOOLBAR_PRESENTATION_KEY, toolbarPresentation\)/);
  assert.match(settings, /testId="select-radial-icon-style"[^]*value=\{toolbarPresentation\.radialIconStyle\}/);
  assert.match(settings, /value: 'classic', label: 'Classic'.*value: 'modern3d', label: 'Modern 3D'/);
  assert.match(workspace, /normalizeToolbarPresentation\(readJSON<Partial<ToolbarPresentation>>\(TB_PRESENTATION_KEY/);
  assert.match(workspace, /writeJSON\(TB_PRESENTATION_KEY, toolbarPresentation\)/);
});

test('3D images replace only Huawei radial icons and keep their layout handlers unchanged', async () => {
  const [toolbar, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);

  assert.match(toolbar, /const radialIconVisual = \(id: string, fallback: ReactNode, size: number, enabled = isMate\)/);
  assert.match(toolbar, /if \(!enabled \|\| p\.presentation\.radialIconStyle !== 'modern3d'\) return fallback/);
  assert.match(toolbar, /data-radial-modern-icon=\{id\}/);
  assert.match(toolbar, /radialIconVisual\(entry\.id/);
  assert.match(toolbar, /radialIconVisual\(centerToolIconId/);
  assert.match(toolbar, /p\.tool === 'pen' \|\| p\.tool === 'pencil' \? drawingTipIconId\(p\.brush\)/);
  assert.match(toolbar, /data-testid="radial-current-tool-sample"/);
  assert.match(toolbar, /entry\.onClick\(\);\s*closeAfterSelection\(\)/);
  assert.match(toolbar, /const isModern3D = isMate && p\.presentation\.radialIconStyle === 'modern3d'/);
  assert.match(toolbar, /const iconSize = Math\.round\(size \* 1\.75\)/);
  assert.match(toolbar, /className="radial-modern-icon-frame" data-radial-icon-frame=\{id\} style=\{\{ width: iconSize, height: iconSize \}\}/);
  assert.match(toolbar, /style=\{\{ width: iconSize, height: iconSize, transform: radialModern3DIconIsMirrored\(id\) \? 'scaleX\(-1\)' : undefined \}\}/);
  assert.match(toolbar, /data-radial-modern-3d=\{isModern3D \? 'true' : undefined\}/);
  assert.match(toolbar, /radialIconVisual\(centerToolIconId,[\s\S]*?isModern3D \? 13 : 16/);
  assert.match(toolbar, /radial-c-center-tool-icon absolute grid size-7 place-items-center/);
  assert.match(toolbar, /onError=\{\(event\) => event\.currentTarget\.parentElement\?\.setAttribute\('data-image-failed', 'true'\)\}/);
  assert.match(toolbar, /radial-modern-icon-fallback/);
  assert.match(css, /\.radial-modern-icon-frame\[data-image-failed="true"\] \.radial-modern-icon-fallback/);
  assert.match(toolbar, /!\s*isModern3D && <span aria-hidden="true" data-testid="radial-current-color"/);
  assert.match(css, /\.radial-modern-3d-icon\s*\{[^}]*opacity:\s*1 !important;[^}]*drop-shadow/s);
  assert.match(css, /\.radial-modern-3d-icon\s*\{[^}]*max-width: 100%;[^}]*max-height: 100%/s);
  assert.match(css, /\[data-radial-modern-3d="true"\]\.radial-tool-button,[\s\S]*?background: transparent !important;/);
  assert.match(css, /\.radial-tool-button\[data-active="true"\]\s*\{[^}]*box-shadow: 0 0 0 1\.5px/s);
  assert.match(css, /\[data-radial-modern-3d="true"\]\.radial-tool-button\s*\{[^}]*border-width: 0 !important;/s);
  assert.match(css, /\[data-radial-modern-3d="true"\]\.radial-tool-button:not\(\[data-active="true"\]\)\s*\{[^}]*box-shadow: none !important;/s);
  assert.match(css, /mix-blend-mode:\s*normal/);
});

test('Huawei Modern 3D radial reuses Floating Bar artwork and safely covers shape aliases', async () => {
  const [toolbar, radialAssets, floatingAssets, settings] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/lib/radial-modern-3d-assets.ts'), 'utf8'),
    readFile(resolve(appRoot, 'src/lib/floating-bar-3d-assets.ts'), 'utf8'),
    readFile(resolve(appRoot, 'src/pages/settings-center.tsx'), 'utf8'),
  ]);

  assert.match(toolbar, /src=\{floatingBar3DIconUrl\(id\)\}/);
  assert.match(floatingAssets, /shapes:\s*shapeLibraryUrl/);
  assert.match(floatingAssets, /laser: laserPenUrl/);
  assert.match(floatingAssets, /case 'felt-tip':[\s\S]*?case 'brush':[\s\S]*?return brush/);
  assert.match(radialAssets, /brush: brushUrl/);
  assert.match(radialAssets, /'felt-tip': feltTipUrl/);
  assert.match(radialAssets, /brush: 'brush'/);
  assert.match(radialAssets, /'felt-tip': 'felt-tip'/);
  assert.match(radialAssets, /'shape-triangle': 'shapes'/);
  assert.match(radialAssets, /'shape-polygon': 'shapes'/);
  assert.match(radialAssets, /assetNameByIconId\[id as RadialModern3DIconId\] \?\? 'shapes'/);
  assert.match(toolbar, /if \(id === 'shape-triangle' \|\| id === 'shape-polygon'\) return fallback/);
  assert.match(settings, /toolbarPresentation\.radialOrder/);
  assert.match(settings, /button-add-radial-separator/);
});
