import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const db = await readFile(new URL('./db.ts', import.meta.url), 'utf8');
const library = await readFile(new URL('../pages/library.tsx', import.meta.url), 'utf8');
const settings = await readFile(new URL('./settings.tsx', import.meta.url), 'utf8');

test('the origin asks for persistent storage once, after the first committed write', () => {
  assert.match(db, /export function ensurePersistentStorage\(\)/);
  assert.match(db, /if \(persistenceRequested\) return;\s*persistenceRequested = true;/);
  assert.match(db, /if \(mode === 'readwrite'\) ensurePersistentStorage\(\);/);
  // It hangs off the committed write, not off a read or an open.
  assert.match(db, /tx\.oncomplete = \(\) => \{\s*if \(mode === 'readwrite'\) ensurePersistentStorage\(\);/);
});

test('an empty library surfaces a snapshot restore instead of hiding it in settings', () => {
  assert.match(library, /import \{ listAutoBackupMetas, restoreAutoBackupSnapshot \} from '@\/lib\/auto-backup';/);
  assert.match(library, /data-testid="banner-empty-library-recovery"/);
  assert.match(library, /data-testid="button-restore-empty-library"/);
  assert.match(library, /data-testid="button-confirm-restore-empty-library"/);
  // Never silent: the restore needs an explicit confirm step.
  assert.match(library, /onClick=\{\(\) => setRecoveryConfirm\(true\)\}/);
  assert.match(library, /if \(!recoverySnapshot\) return;/);
});

test('a stored value that cannot be read is not overwritten by the fallback', () => {
  assert.match(settings, /const unreadableKeys = new Set<string>\(\);/);
  assert.match(settings, /catch \{\s*unreadableKeys\.add\(key\);\s*return fallback;\s*\}/);
  assert.match(settings, /if \(unreadableKeys\.has\(key\)\) \{\s*unreadableKeys\.delete\(key\);\s*return;\s*\}/);
});
