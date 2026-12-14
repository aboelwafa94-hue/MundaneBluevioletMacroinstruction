import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const toolbarSource = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const catalogSource = readFileSync(new URL('../components/main-toolbar-customizer.tsx', import.meta.url), 'utf8');
const settingsSource = readFileSync(new URL('../components/matepad-arc-items-settings.tsx', import.meta.url), 'utf8');

test('OCR and translation are selectable in the Huawei radial arc catalog', () => {
  assert.match(toolbarSource, /RADIAL_MAIN_ACTION_IDS:[\s\S]*?'translator'/);
  assert.match(settingsSource, /const catalog = \[\.\.\.RADIAL_TOOL_CATALOG/);
  assert.match(catalogSource, /labelAr: 'OCR والترجمة'/);
  assert.match(settingsSource, /matepad-\$\{arc\}-arc-item-\$\{item\.id\}/);
});

test('existing Huawei radial layouts add the new translator action without resetting their saved order', () => {
  assert.match(toolbarSource, /insertAfterItem\(normalizedMatepadFixedArcItems,\s*'translator',\s*'calculator'\)/);
});
