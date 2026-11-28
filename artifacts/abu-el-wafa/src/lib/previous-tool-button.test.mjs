import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const dock = readFileSync(new URL('./smart-dock-settings.ts', import.meta.url), 'utf8');
const toolbar = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

// Item 10: an optional toolbar button for the last-two-tools toggle (the X
// keyboard shortcut and the toggle logic already exist).
test('smart dock catalog offers the previous-tool toggle with the existing action shortcut', () => {
  assert.match(dock, /\| 'teacherTools' \| 'previousTool';/);
  assert.match(dock, /\{ id: 'previousTool', ar: 'التبديل بين آخر أداتين', en: 'Toggle last two tools', shortcut: 'togglePreviousTool' \}/);
});

test('smart dock renderer dispatches the shared previous-tool handler', () => {
  assert.match(toolbar, /onTogglePreviousTool: \(\) => void;/);
  assert.match(toolbar, /case 'previousTool': return mainButton\(entry, metadata\.ar, <History className="size-4" \/>/);
  assert.match(toolbar, /p\.onTogglePreviousTool\(\); afterAction\(true\)/);
});

test('radial toolbar offers previous-tool as an optional, non-default item', () => {
  assert.match(toolbar, /\| 'delete-selection' \| 'clear-laser-dot' \| 'toggle-toolbar' \| 'previous-tool';/);
  assert.match(toolbar, /'previous-tool': \{ labelAr: 'التبديل بين آخر أداتين', labelEn: 'Toggle last two tools', icon: History \}/);
  assert.match(toolbar, /case 'previous-tool':\s*\n\s*entry\.onClick = p\.onTogglePreviousTool;/);
  assert.match(toolbar, /item !== 'scientific-library' && item !== 'previous-tool'/);
});

test('workspace wires the button to the same toggle logic as the keyboard shortcut', () => {
  assert.match(workspace, /onTogglePreviousTool=\{\(\) => \{\s*\n\s*const next = toggleLastSelectedTool\(prefs\.tool, previousToolRef\.current\);\s*\n\s*if \(next\.tool !== prefs\.tool\) setTool\(next\.tool\);\s*\n\s*\}\}/);
});
