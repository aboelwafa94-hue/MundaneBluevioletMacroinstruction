import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const workspace = await readFile(resolve(import.meta.dirname, '../pages/workspace.tsx'), 'utf8');
const libraryPage = await readFile(resolve(import.meta.dirname, '../pages/scientific-library.tsx'), 'utf8');
const teacherTools = await readFile(resolve(import.meta.dirname, '../components/teacher-tools.tsx'), 'utf8');
const { SCIENTIFIC_DIAGRAMS, countScientificDiagramsByCategory } = await import('./scientific-diagram-assets.ts');

test('scientific library is reachable from the open-document header', () => {
  assert.match(workspace, /data-testid="button-workspace-open-scientific-library"[\s\S]*navigate\('\/scientific-library'\)/);
  assert.match(workspace, /aria-label=\{t\('فتح المكتبة العلمية', 'Open scientific library'\)\}/);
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
