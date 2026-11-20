import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const source = await readFile(resolve(import.meta.dirname, '../pages/settings-center.tsx'), 'utf8');
const workspace = await readFile(resolve(import.meta.dirname, '../pages/workspace.tsx'), 'utf8');

test('application PDF settings expose the same direction and page-turn choices as document settings', () => {
  assert.match(source, /testId="select-default-page-scroll-direction"/);
  assert.match(source, /value: 'vertical', label: t\('رأسي', 'Vertical'\)/);
  assert.match(source, /value: 'horizontal', label: t\('أفقي', 'Horizontal'\), disabled: isHorizontalPageScrollDisabled\(defaultPageSettings\.turnMode\)/);
  assert.match(source, /value: 'auto', label: t\('تلقائي حسب شكل الصفحة', 'Automatic by page shape'\)/);
  assert.match(source, /testId="select-default-page-turn-mode"/);
  assert.match(source, /value: 'continuous', label: t\('تمرير متصل', 'Continuous'\)/);
  assert.match(source, /value: 'spread', label: t\('صفحتان متقابلتان', 'Two-page spread'\)/);
  assert.match(source, /testId="preview-default-page-scroll-direction"/);
  assert.match(source, /testId="preview-default-page-turn-mode"/);
  assert.match(source, /function PageFlowPreview/);
  assert.match(source, /The current page appears between parts of the previous and next pages/);
  assert.match(source, /One page at a time, with previous and next navigation/);
  assert.match(source, /Two neighboring pages appear as an open book/);
});

test('application PDF choices save to shared defaults for new documents', () => {
  assert.match(source, /useState<PageSettings>\(\(\) => readDefaultPageSettings\(\)\)/);
  assert.match(source, /saveDefaultPageSettings\(next\)/);
  assert.match(source, /تؤثر هذه الاختيارات في المستندات الجديدة/);
  assert.match(workspace, /const defaults = readDefaultPageSettings\(\);[\s\S]*?setPageSettings\(defaults\)/);
});
