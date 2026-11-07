import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('visible direct actions use catalog groups for separators without changing selected order', async () => {
  const [workspace, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);

  assert.match(workspace, /MAIN_TOOLBAR_CATALOG/);
  assert.match(workspace, /const directActionItems = toolbarActionIds[\s\S]*?\.slice\(0, directActionLimit\);/);
  assert.match(workspace, /const previousItem = directActionItems\[index - 1\];/);
  assert.match(workspace, /mainToolbarGroupById\.get\(previousItem\) !== mainToolbarGroupById\.get\(item\)/);
  assert.match(workspace, /crossesGroup && <span aria-hidden="true" className="main-toolbar-group-separator"/);
  assert.match(css, /\.main-document-toolbar \.main-toolbar-group-separator\s*\{[^}]*height:\s*20px;[^}]*margin-inline:\s*4px;/s);
});
