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

test('editing a quick color slot saves that slot and applies it to the active tool', async () => {
  const toolbar = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(toolbar, /next\[index\]\s*=\s*color;[\s\S]*onColorsChange\(next\);[\s\S]*onApply\(color, opacities\[index\] \?\? undefined\)/);
  assert.match(toolbar, /const setSlotOpacity[\s\S]*onOpacitiesChange\(next\);[\s\S]*onApply\(colors\[index\]!, next\[index\]!\)/);
  assert.match(workspace, /if \(isInkTool \|\| prefs\.tool === 'highlight'\) \{\s*updateActiveDrawingProfile\(\{ color: c, \.\.\.\(opacity === undefined \? \{\} : \{ opacity \}\) \}\)/);
});
