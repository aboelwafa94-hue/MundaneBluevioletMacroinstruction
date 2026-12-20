import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('quick colors and drawing profiles load from and save to local storage', async () => {
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(workspace, /normalizeQuickColors\(readJSON\(documentSettingKey\(QUICK_COLORS_KEY,\s*docId\),\s*readJSON\(QUICK_COLORS_KEY,\s*DEFAULT_QUICK_COLORS\)\)\)/);
  assert.match(workspace, /if \(androidAutoInputRouting[\s\S]*activeAndroidInputSource !== 'stylus'\)\) return;\s*writeJSON\(documentSettingKey\(QUICK_COLORS_KEY,\s*docId\),\s*quickColors\)/);
  assert.match(workspace, /normalizeQuickColorOpacities\(readJSON\(documentSettingKey\(QUICK_COLOR_OPACITIES_KEY,\s*docId\),\s*readJSON\(QUICK_COLOR_OPACITIES_KEY,\s*DEFAULT_QUICK_COLOR_OPACITIES\)\)\)/);
  assert.match(workspace, /if \(androidAutoInputRouting[\s\S]*activeAndroidInputSource !== 'stylus'\)\) return;\s*writeJSON\(documentSettingKey\(QUICK_COLOR_OPACITIES_KEY,\s*docId\),\s*quickColorOpacities\)/);
  assert.match(workspace, /const surfaceSettings = readJSON<DrawingToolSettings \| null>\(documentSettingKey\(DRAWING_TOOL_SETTINGS_KEY,\s*surfaceId\), null\)/);
  assert.match(workspace, /const documentSettings = surfaceSettings\s*\?\?\s*readJSON<DrawingToolSettings \| null>\(documentSettingKey\(DRAWING_TOOL_SETTINGS_KEY,\s*docId\), null\)/);
  assert.match(workspace, /documentSettings \?\? readJSON\(DRAWING_TOOL_SETTINGS_KEY,\s*null\)/);
  assert.match(workspace, /if \(!toolStateReady \|\| \(androidAutoInputRouting[\s\S]*activeAndroidInputSource !== 'stylus'\)\) return;[\s\S]*writeJSON\(documentSettingKey\(DRAWING_TOOL_SETTINGS_KEY,\s*toolSurface\),\s*drawingToolSettings\)/);
  assert.match(workspace, /if \(layer !== 'board'\) writeJSON\(documentSettingKey\(DRAWING_TOOL_SETTINGS_KEY,\s*docId\),\s*drawingToolSettings\)/);
  assert.match(workspace, /replaceAndroidInputProfile\(cached\.profiles,\s*activeAndroidInputSourceRef\.current,\s*current\)[\s\S]*writeAndroidInputProfiles\(window\.localStorage,\s*toolSurface,\s*profiles\)/);
});

test('shape settings hydrate and persist independently for each drawing surface', async () => {
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  const start = workspace.indexOf('useLayoutEffect(() => {\n    if (!shortcutOwner) return;\n    const nextPrefs');
  const end = workspace.indexOf('const highlightBehindInk', start);
  const hydration = start >= 0 && end > start ? workspace.slice(start, end) : '';
  const dependencies = hydration.slice(hydration.lastIndexOf('}, ['));

  assert.ok(hydration, 'expected the active tool-surface hydration effect');
  assert.match(hydration, /const nextShapeToolSettings = readDocumentShapeToolSettings\(docId,\s*toolSurface,\s*nextPrefs\)/);
  assert.match(hydration, /setShapeToolSettings\(nextShapeToolSettings\)/);
  assert.match(hydration, /shapeToolSettings:\s*nextShapeToolSettings/);
  assert.doesNotMatch(dependencies, /\bshapeToolSettings\b/);
  assert.match(workspace, /function readDocumentShapeToolSettings\(docId:\s*string,\s*surfaceId:\s*string,\s*prefs:\s*ToolPrefs\)/);
  assert.match(workspace, /readJSON<ShapeToolSettings \| null>\(documentSettingKey\(SHAPE_TOOL_SETTINGS_KEY,\s*surfaceId\),\s*null\)/);
  assert.match(workspace, /readJSON<ShapeToolSettings \| null>\(documentSettingKey\(SHAPE_TOOL_SETTINGS_KEY,\s*docId\),\s*null\)/);
  assert.match(workspace, /writeJSON\(documentSettingKey\(SHAPE_TOOL_SETTINGS_KEY,\s*toolSurface\),\s*shapeToolSettings\)/);
  assert.doesNotMatch(workspace, /writeJSON\(SHAPE_TOOL_SETTINGS_KEY,\s*shapeToolSettings\)/);
});

test('Android profile writes cannot cross into a surface before its state is loaded', async () => {
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  const saveStart = workspace.indexOf('useEffect(() => {\n    if (!androidAutoInputRouting || !toolStateReady || androidProfileReadySurface !== toolSurface) return;');
  const saveEnd = workspace.indexOf('\n  }, [', saveStart);
  const saveEffect = saveStart >= 0 && saveEnd > saveStart ? workspace.slice(saveStart, saveEnd) : '';
  const hydrateStart = workspace.indexOf('useLayoutEffect(() => {\n    if (!shortcutOwner) return;\n    const nextPrefs');
  const hydrateEnd = workspace.indexOf('const highlightBehindInk', hydrateStart);
  const hydrateEffect = hydrateStart >= 0 && hydrateEnd > hydrateStart
    ? workspace.slice(hydrateStart, hydrateEnd)
    : '';

  assert.ok(saveEffect, 'expected the active profile persistence effect');
  assert.match(saveEffect, /!toolStateReady \|\| androidProfileReadySurface !== toolSurface/);
  assert.match(saveEffect, /cached\.surfaceId !== toolSurface/);
  assert.match(saveEffect, /replaceAndroidInputProfile\(cached\.profiles,\s*activeAndroidInputSourceRef\.current,\s*current\)/);
  assert.match(saveEffect, /writeAndroidInputProfiles\(window\.localStorage,\s*toolSurface,\s*profiles\)/);
  assert.ok(hydrateEffect, 'expected active surface hydration');
  assert.match(hydrateEffect, /setToolStateSurface\(toolSurface\)/);
  assert.match(hydrateEffect, /readAndroidInputProfiles\(window\.localStorage,\s*toolSurface,\s*legacyProfile\)/);
  assert.match(hydrateEffect, /androidInputProfilesRef\.current = \{ surfaceId: toolSurface, profiles \}/);
});

test('Finger profiles do not inherit stylus-only pressure settings', async () => {
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(workspace, /if \(source === 'finger'\) prefs\.eraserPressureEnabled = false/);
  assert.match(workspace, /eraserPressureAvailable=\{pressureCapability === 'available'[\s\S]*activeAndroidInputSource === 'stylus'\)\}/);
  assert.match(workspace, /pressureModeEnabled=\{penSettings\.pressureMode === 'auto' && \(!androidAutoInputRouting \|\| activeAndroidInputSource === 'stylus'\)\}/);
});

test('editing a quick color slot saves that slot and applies it to the active tool', async () => {
  const toolbar = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(toolbar, /next\[index\]\s*=\s*color;[\s\S]*onColorsChange\(next\);[\s\S]*onApply\(color, opacities\[index\] \?\? undefined\)/);
  assert.match(toolbar, /const setSlotOpacity[\s\S]*onOpacitiesChange\(next\);[\s\S]*onApply\(colors\[index\]!, next\[index\]!\)/);
  assert.match(workspace, /if \(isInkTool \|\| prefs\.tool === 'highlight'\) \{\s*updateActiveDrawingProfile\(\{ color: c, \.\.\.\(opacity === undefined \? \{\} : \{ opacity \}\) \}\)/);
});
