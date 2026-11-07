import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('quick colors and drawing profiles load from and save to local storage', async () => {
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(workspace, /normalizeQuickColors\(readJSON\(QUICK_COLORS_KEY,\s*DEFAULT_QUICK_COLORS\)\)/);
  assert.match(workspace, /useEffect\(\(\) => writeJSON\(QUICK_COLORS_KEY,\s*quickColors\),\s*\[quickColors\]\)/);
  assert.match(workspace, /normalizeDrawingToolSettings\(readJSON\(DRAWING_TOOL_SETTINGS_KEY/);
  assert.match(workspace, /useEffect\(\(\) => writeJSON\(DRAWING_TOOL_SETTINGS_KEY,\s*drawingToolSettings\),\s*\[drawingToolSettings\]\)/);
});

test('editing a quick color slot saves that slot and applies it to the active tool', async () => {
  const toolbar = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(toolbar, /next\[index\]\s*=\s*color;[\s\S]*onColorsChange\(next\);[\s\S]*onApply\(color\)/);
  assert.match(workspace, /if \(prefs\.tool === 'pen' \|\| prefs\.tool === 'highlight'\) updateActiveDrawingProfile\(\{ color: c \}\)/);
});
