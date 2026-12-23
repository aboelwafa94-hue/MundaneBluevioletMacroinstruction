import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const workspace = await readFile(resolve(import.meta.dirname, '../pages/workspace.tsx'), 'utf8');
const libraryPage = await readFile(resolve(import.meta.dirname, '../pages/scientific-library.tsx'), 'utf8');
const teacherTools = await readFile(resolve(import.meta.dirname, '../components/teacher-tools.tsx'), 'utf8');
const toolbarCatalog = await readFile(resolve(import.meta.dirname, '../components/main-toolbar-customizer.tsx'), 'utf8');
const { SCIENTIFIC_DIAGRAMS, countScientificDiagramsByCategory } = await import('./scientific-diagram-assets.ts');

test('scientific library is an optional toolbar action with a bottom-left shortcut', () => {
  assert.match(toolbarCatalog, /id: 'scientific-library'[\s\S]*group: 'teaching'/);
  assert.match(toolbarCatalog, /data-testid=\{`switch-drawer-\$\{section\}-\$\{id\}`\}/);
  assert.match(workspace, /testId="button-open-scientific-library-bottom-left"/);
  assert.match(workspace, /const openScientificLibrary = useCallback\(async \(\) => \{[\s\S]*await flushWorkspacePanes\(\)[\s\S]*persistSessionSnapshotNow\(\)[\s\S]*navigate\(scientificLibraryHref\(currentLocation,[\s\S]*\}\, \[/);
  assert.doesNotMatch(workspace, /button-workspace-open-scientific-library/);
  assert.match(libraryPage, /onClick=\{\(\) => navigate\(returnPath\)\}/);
  assert.match(teacherTools, /data-testid="teacher-tool-scientific-library"[\s\S]*onOpenScientificLibrary\(\)/);
  assert.match(teacherTools, /المكتبة العلمية[\s\S]*رسوم تعليمية جاهزة/);
});

test('scientific library shows category counts and has a clear built-in contents overview', () => {
  assert.equal(SCIENTIFIC_DIAGRAMS.length, 37);
  assert.deepEqual(countScientificDiagramsByCategory(), {
    biology: 5,
    geology: 6,
    'integrated-science': 5,
    physics: 6,
    astronomy: 5,
    mathematics: 5,
    'general-science': 5,
  });
  assert.match(libraryPage, /const count = entries\.filter\(\(entry\) => entry\.category === id\)\.length/);
  assert.match(libraryPage, /aria-label=\{`\$\{SCIENTIFIC_CATEGORY_LABELS\[id\]\[language\]\} \(\$\{count\}\)`\}/);
});
