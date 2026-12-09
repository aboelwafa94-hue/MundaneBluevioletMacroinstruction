import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { CLOSED_RADIAL_ITEM_IDS } from './closed-radial-items.mjs';

const appRoot = resolve(import.meta.dirname, '../..');

// Regression coverage for the settings crash: the radial catalog fell through
// to `{ id, ...undefined }` for 'fullscreen' (a RADIAL_MAIN_ACTION_ID with no
// MAIN_TOOLBAR_CATALOG entry), so the closed-radial settings grid rendered an
// undefined icon component and the whole settings page hit the error boundary.

test('closed-radial settings grid can render metadata for every selectable item', async () => {
  const [toolbarSource, controlSource, mainCatalogSource] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/components/closed-radial-items-control.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/components/main-toolbar-customizer.tsx'), 'utf8'),
  ]);

  const hardcodedMeta = new Set([...controlSource.matchAll(/^\s{2}(quickColor\d|quickWidth\d|widthSettings|inputMode): \{/gm)].map((m) => m[1]));
  const toolbarItemsBlock = toolbarSource.match(/const TOOLBAR_ITEMS: ToolbarItem\[\] = \[([\s\S]*?)\];/);
  const toolbarItems = new Set(toolbarItemsBlock ? [...toolbarItemsBlock[1].matchAll(/'([A-Za-z-]+)'/g)].map((i) => i[1]) : []);
  const mainCatalogIds = new Set([...mainCatalogSource.matchAll(/^\s{4}id: '([a-z-]+)',$/gm)].map((m) => m[1]));
  const utilityMeta = new Set([...toolbarSource.matchAll(/^\s{2}(?:'([a-z-]+)'|(undo|redo)): \{ labelAr:/gm)].map((m) => m[1] ?? m[2]));
  const explicitBranches = new Set([...toolbarSource.matchAll(/if \(id === '([a-z-]+)'\) return \{ id, labelAr:/g)].map((m) => m[1]));

  const covered = new Set([...hardcodedMeta, ...toolbarItems, ...mainCatalogIds, ...utilityMeta, ...explicitBranches]);
  const missing = [...CLOSED_RADIAL_ITEM_IDS].filter((id) => !covered.has(id));
  assert.deepEqual(missing, [], `closed-radial items without renderable metadata: ${missing.join(', ')}`);
});

test('radial catalog never produces a metadata-less entry', async () => {
  const toolbarSource = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  // The utility-meta fallback must be guarded so a future id cannot spread `undefined`.
  assert.match(toolbarSource, /const utility = RADIAL_UTILITY_META\[id as RadialUtilityAction\];/);
  assert.match(toolbarSource, /return utility \? \{ id, \.\.\.utility \} : \{ id, labelAr: id, labelEn: id, icon: CircleDot \};/);
  // 'fullscreen' is a radial main action without a MAIN_TOOLBAR_CATALOG entry; it needs its own branch.
  assert.match(toolbarSource, /if \(id === 'fullscreen'\) return \{ id, labelAr: 'ملء الشاشة', labelEn: 'Fullscreen', icon: Maximize2 \};/);
});
