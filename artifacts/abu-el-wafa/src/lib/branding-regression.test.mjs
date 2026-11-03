import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { resolve } from 'node:path';

const appRoot = resolve(import.meta.dirname, '../..');

test('app branding uses the approved Arabic name and spelling', async () => {
  const files = [
    'index.html',
    'src/App.tsx',
    'src/components/startup-splash.tsx',
    'src/components/brand.tsx',
    'src/components/settings-center-shell.tsx',
    'src/pages/library.tsx',
    'src/pages/settings-center.tsx',
    'src-tauri/tauri.conf.json',
  ];
  const contents = await Promise.all(files.map((file) => readFile(resolve(appRoot, file), 'utf8')));
  const allSource = contents.join('\n');

  assert.match(allSource, /دكتور عبدالرحمن ابوالوفا/);
  assert.match(allSource, /استوديو ابوالوفا/);
  assert.match(allSource, /Abu El Wafa Studio/);
  const forbiddenForms = [
    [0x0623, 0x0628, 0x0648, 0x0020, 0x0627, 0x0644, 0x0648, 0x0641, 0x0627, 0x0621],
    [0x0627, 0x0628, 0x0648, 0x0020, 0x0627, 0x0644, 0x0648, 0x0641, 0x0627, 0x0621],
  ].map((points) => String.fromCodePoint(...points));
  for (const forbiddenForm of forbiddenForms) {
    assert.equal(allSource.includes(forbiddenForm), false);
  }
});
