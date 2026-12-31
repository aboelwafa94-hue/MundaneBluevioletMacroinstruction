import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createNativePdfPageGeometryCollector,
  NATIVE_PDF_PAGE_GEOMETRY_CHUNK_SIZE,
} from './native-pdf-page-geometry';

function chunk(
  pageSizes: Array<{ width: number; height: number }>,
  chunkIndex: number,
  totalPageCount: number,
  viewportId = 'viewport-a',
  docId = 'doc-a',
) {
  const chunkCount = Math.ceil(totalPageCount / NATIVE_PDF_PAGE_GEOMETRY_CHUNK_SIZE);
  const pageStart = chunkIndex * NATIVE_PDF_PAGE_GEOMETRY_CHUNK_SIZE;
  return { viewportId, docId, totalPageCount, chunkIndex, chunkCount, pageStart, pageSizes };
}

describe('native PDF page geometry chunks', () => {
  it('assembles out-of-order chunks in page order', () => {
    const collector = createNativePdfPageGeometryCollector();
    const sizes = Array.from({ length: 1001 }, (_, index) => ({ width: 500 + index, height: 700 + index }));
    const chunks = [
      chunk(sizes.slice(0, 500), 0, sizes.length),
      chunk(sizes.slice(500, 1000), 1, sizes.length),
      chunk(sizes.slice(1000), 2, sizes.length),
    ];

    assert.equal(collector.accept(chunks[2]!, 'viewport-a', 'doc-a'), null);
    assert.equal(collector.accept(chunks[0]!, 'viewport-a', 'doc-a'), null);
    assert.deepEqual(collector.accept(chunks[1]!, 'viewport-a', 'doc-a'), sizes);
  });

  it('ignores other panes and rejects malformed or duplicate chunks', () => {
    const collector = createNativePdfPageGeometryCollector();
    const sizes = Array.from({ length: 501 }, () => ({ width: 612, height: 792 }));
    const first = chunk(sizes.slice(0, 500), 0, sizes.length);
    const last = chunk(sizes.slice(500), 1, sizes.length);

    assert.equal(collector.accept(first, 'viewport-b', 'doc-a'), null);
    assert.equal(collector.accept(first, 'viewport-a', 'doc-a'), null);
    assert.equal(collector.accept(first, 'viewport-a', 'doc-a'), null);
    assert.equal(collector.accept(last, 'viewport-a', 'doc-a')?.length, 501);

    const invalid = chunk([{ width: Number.NaN, height: 792 }], 0, 1);
    assert.equal(collector.accept(invalid, 'viewport-a', 'doc-a'), null);
  });
});
