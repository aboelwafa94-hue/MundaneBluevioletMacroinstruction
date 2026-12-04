import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const autoBackup = await readFile(new URL('./auto-backup.ts', import.meta.url), 'utf8');
const capability = await readFile(new URL('../../src-tauri/capabilities/default.json', import.meta.url), 'utf8');

test('desktop snapshots are also written outside the webview profile', () => {
  assert.match(autoBackup, /export async function ensureDefaultBackupFolder\(\)/);
  // Android keeps the folder picker: a silent SAF grant is not possible.
  assert.match(autoBackup, /if \(!folderBackupSupported\(\) \|\| \/android\/i\.test\(navigator\.userAgent\)\) return null;/);
  assert.match(autoBackup, /const folder = joinBackupPath\(await documentDir\(\), DEFAULT_BACKUP_FOLDER_NAME\);/);
  assert.match(autoBackup, /if \(writer && !options\.folderWriter\) await ensureDefaultBackupFolder\(\);/);
  // The Documents folder has to be writable for that to work.
  assert.match(capability, /"fs:allow-mkdir"/);
  assert.match(capability, /"\$DOCUMENT\/\*\*"/);
});
