import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('./settings.tsx', import.meta.url), 'utf8');

test('settings that could not be read are not overwritten with defaults on load', () => {
  assert.match(source, /const storedSettingsUnreadable = useRef\(false\)/);
  const readFailure = source.match(/catch \{\s*\/\/ Use the normalized defaults[\s\S]{0,600}?storedSettingsUnreadable\.current/);
  assert.ok(readFailure, 'a failed read records that stored settings existed');

  const saveEffect = source.match(/useEffect\(\(\) => \{\s*if \(storedSettingsUnreadable\.current\)[\s\S]{0,400}?\}, \[s\]\);/);
  assert.ok(saveEffect, 'the settings save effect guards on the failed read');
  assert.ok(
    saveEffect[0].indexOf('storedSettingsUnreadable.current') < saveEffect[0].indexOf('writeJSON(KEY, s)'),
    'the guard runs before the write',
  );
  assert.match(saveEffect[0], /return;\s*\}/);
});
