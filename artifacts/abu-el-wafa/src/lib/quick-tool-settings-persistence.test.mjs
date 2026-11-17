import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('quick colors and drawing profiles load from and save to local storage', async () => {
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(workspace, /normalizeQuickColors\(readJSON\(documentSettingKey\(QUICK_COLORS_KEY,\s*docId\),\s*readJSON\(QUICK_COLORS_KEY,\s*DEFAULT_QUICK_COLORS\)\)\)/);
  assert.match(workspace, /useEffect\(\(\) => writeJSON\(documentSettingKey\(QUICK_COLORS_KEY,\s*docId\),\s*quickColors\),\s*\[docId,\s*quickColors\]\)/);
  assert.match(workspace, /normalizeQuickColorOpacities\(readJSON\(documentSettingKey\(QUICK_COLOR_OPACITIES_KEY,\s*docId\),\s*readJSON\(QUICK_COLOR_OPACITIES_KEY,\s*DEFAULT_QUICK_COLOR_OPACITIES\)\)\)/);
  assert.match(workspace, /useEffect\(\(\) => writeJSON\(documentSettingKey\(QUICK_COLOR_OPACITIES_KEY,\s*docId\),\s*quickColorOpacities\),\s*\[docId,\s*quickColorOpacities\]\)/);
  assert.match(workspace, /const documentSettings = readJSON<DrawingToolSettings \| null>\(documentSettingKey\(DRAWING_TOOL_SETTINGS_KEY,\s*docId\), null\);[\s\S]*const existingSettings = normalizeDrawingToolSettings\(\s*documentSettings \?\? readJSON\(DRAWING_TOOL_SETTINGS_KEY,\s*null\),/);
  assert.match(workspace, /useEffect\(\(\) => writeJSON\(documentSettingKey\(DRAWING_TOOL_SETTINGS_KEY,\s*docId\),\s*drawingToolSettings\),\s*\[docId,\s*drawingToolSettings\]\)/);
});

test('editing a quick color slot saves that slot and applies it to the active tool', async () => {
  const toolbar = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(toolbar, /next\[index\]\s*=\s*color;[\s\S]*onColorsChange\(next\);[\s\S]*onApply\(color, opacities\[index\] \?\? undefined\)/);
  assert.match(toolbar, /const setSlotOpacity[\s\S]*onOpacitiesChange\(next\);[\s\S]*onApply\(colors\[index\]!, next\[index\]!\)/);
  assert.match(workspace, /if \(prefs\.tool === 'pen' \|\| prefs\.tool === 'highlight'\) \{\s*updateActiveDrawingProfile\(\{ color: c, \.\.\.\(opacity === undefined \? \{\} : \{ opacity \}\) \}\)/);
});
