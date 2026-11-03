import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COLOR_RECOVERY_KEY,
  colorValueType,
  inspectAndPreserveInvalidColors,
  isSupportedStoredColor,
  normalizeStoredColor,
  preserveInvalidColorSnapshot,
} from './color-safety.js';

test('stored colors normalize known hex strings and safely reject unknown representations', () => {
  assert.equal(normalizeStoredColor(' #aBc '), '#aabbcc');
  assert.equal(normalizeStoredColor('#12abef'), '#12abef');
  assert.equal(normalizeStoredColor({ r: 18, g: 34, b: 56 }), '#13213a');
  assert.equal(normalizeStoredColor(['#fff']), '#13213a');
  assert.equal(isSupportedStoredColor('#abc'), true);
  assert.equal(isSupportedStoredColor('#12abef'), true);
  assert.equal(isSupportedStoredColor('rgb(1, 2, 3)'), false);
  assert.equal(colorValueType({ toHex: () => '#123456' }), 'object');
});

test('a persisted color object with a toHex member is never invoked', () => {
  let called = false;
  const staleColor = {
    toHex() {
      called = true;
      throw new TypeError('toHex is not a function');
    },
  };
  assert.equal(normalizeStoredColor(staleColor, '#abcdef'), '#abcdef');
  assert.equal(called, false);
});

test('invalid persisted colors keep a bounded local recovery snapshot without duplicating it', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  };
  const settingsJson = '{"ink":{"broken":true},"tool":"pen"}';
  const entry = { source: 'document-tool-prefs', field: 'ink', value: { broken: true }, settingsJson, storage };

  assert.equal(preserveInvalidColorSnapshot(entry), true);
  assert.equal(preserveInvalidColorSnapshot(entry), false);
  const recovery = JSON.parse(values.get(COLOR_RECOVERY_KEY));
  assert.equal(recovery.version, 1);
  assert.equal(recovery.entries.length, 1);
  assert.equal(recovery.entries[0].source, 'document-tool-prefs');
  assert.equal(recovery.entries[0].valueType, 'object');
  assert.equal(recovery.entries[0].settingsJson, settingsJson);
  assert.equal(preserveInvalidColorSnapshot({ ...entry, settingsJson: 'x'.repeat(8193) }), false);
});

test('stored preference inspection preserves malformed colors before callers normalize them', () => {
  const values = new Map([['tools', '{"ink":{"toHex":null},"hl":"#abc"}']]);
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  };
  const issues = inspectAndPreserveInvalidColors({
    storageKey: 'tools',
    source: 'document-tool-prefs',
    fields: ['ink', 'hl'],
    storage,
  });
  assert.deepEqual(issues, [{ source: 'document-tool-prefs', field: 'ink', valueType: 'object' }]);
  assert.equal(JSON.parse(values.get(COLOR_RECOVERY_KEY)).entries[0].settingsJson, values.get('tools'));
});
