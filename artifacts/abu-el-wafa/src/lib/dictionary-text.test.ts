import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeDictionaryTerm,
  parseFreeDictHtml,
  parseStarDict,
  searchFreeDict,
} from './dictionary-text';

function starDictFixture(entries: Array<{ word: string; html: string }>) {
  const encoder = new TextEncoder();
  const dictionaryChunks = entries.map((entry) => encoder.encode(entry.html));
  const totalLength = dictionaryChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const dictionary = new Uint8Array(totalLength);
  const indexParts: Uint8Array[] = [];
  let offset = 0;
  for (const [position, entry] of entries.entries()) {
    const word = encoder.encode(entry.word);
    const html = dictionaryChunks[position];
    dictionary.set(html, offset);
    const tail = new Uint8Array(8);
    const view = new DataView(tail.buffer);
    view.setUint32(0, offset, false);
    view.setUint32(4, html.length, false);
    indexParts.push(word, new Uint8Array([0]), tail);
    offset += html.length;
  }
  const index = new Uint8Array(indexParts.reduce((sum, part) => sum + part.length, 0));
  let cursor = 0;
  for (const part of indexParts) {
    index.set(part, cursor);
    cursor += part.length;
  }
  return { index, dictionary };
}

test('normalizes Arabic marks, hamza forms and equivalent spacing', () => {
  assert.equal(normalizeDictionaryTerm('أَسَدٌ'), 'اسد');
  assert.equal(normalizeDictionaryTerm('  test\u00a0word  '), 'test word');
  assert.equal(normalizeDictionaryTerm('كِتَاب'), 'كتاب');
});

test('extracts readable meanings from FreeDict HTML and entities', () => {
  assert.deepEqual(parseFreeDictHtml('<b>كتاب</b><br>book &amp; volume<br><div>book &amp; volume</div>'), [
    'كتاب',
    'book & volume',
  ]);
});

test('parses StarDict records and supports Arabic and reverse English lookup', () => {
  const fixture = starDictFixture([
    { word: 'أَسَدٌ', html: '<b>lion</b><br>large cat' },
    { word: 'بيت', html: '<b>house</b><br>home' },
  ]);
  const entries = parseStarDict(fixture.index, fixture.dictionary);
  assert.equal(entries.length, 2);
  assert.deepEqual(searchFreeDict(entries, 'اسد').map((entry) => entry.source), ['أَسَدٌ']);
  assert.ok(searchFreeDict(entries, 'house').some((entry) =>
    entry.source === 'house' && entry.meanings.includes('بيت'),
  ));
});

test('rejects malformed local dictionary indexes and data offsets', () => {
  assert.throws(() => parseStarDict(new Uint8Array([0x61, 0]), new Uint8Array()), /غير صالح/);
  const fixture = starDictFixture([{ word: 'word', html: 'meaning' }]);
  const invalid = fixture.index.slice();
  new DataView(invalid.buffer).setUint32(5, 100, false);
  assert.throws(() => parseStarDict(invalid, fixture.dictionary), /غير مكتملة/);
});
