import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAnnotatedPptxRenderer,
  renderStaticPptxSlide,
  visitPptxSlideAnnotations,
} from './pptx-rendering';

const fakeCanvas = {} as HTMLCanvasElement;

test('static PPTX rendering maps 1-based viewer pages to the renderer slide index and rejects invalid pages', async () => {
  const rendered: Array<[number, unknown, number | undefined]> = [];
  const renderer = {
    slideCount: 3,
    slideSize: { cx: 960, cy: 540 },
    async renderSlide(index: number, canvas: HTMLCanvasElement, width?: number) {
      rendered.push([index, canvas, width]);
    },
  };

  assert.equal(await renderStaticPptxSlide(renderer, 2, fakeCanvas, 1200), 2);
  assert.deepEqual(rendered, [[1, fakeCanvas, 1200]]);
  await assert.rejects(renderStaticPptxSlide(renderer, 0, fakeCanvas), RangeError);
  await assert.rejects(renderStaticPptxSlide(renderer, 4, fakeCanvas), RangeError);
});

test('PPTX PDF export renders the right slide first, then overlays annotations from that same page', async () => {
  const calls: string[] = [];
  const renderer = {
    slideCount: 3,
    slideSize: { cx: 1000, cy: 600 },
    async renderSlide(index: number) { calls.push(`render:${index}`); },
  };
  const annotated = createAnnotatedPptxRenderer(
    renderer,
    async (page) => { calls.push(`read:${page}`); return [{ id: `mark-${page}` }]; },
    async (_canvas, annotations, width, height) => { calls.push(`draw:${annotations[0]?.id}:${width}x${height}`); },
    1000,
    600,
  );

  await annotated.renderSlide(1, fakeCanvas, 1400);
  assert.deepEqual(calls, ['render:1', 'read:2', 'draw:mark-2:1000x600']);
  await assert.rejects(annotated.renderSlide(3, fakeCanvas), RangeError);
});

test('PPTX overlay export visits each slide once, skips empty annotations, and reports progress', async () => {
  const visits: Array<[number, string[]]> = [];
  const progress: Array<[number, number]> = [];
  await visitPptxSlideAnnotations(
    3,
    async (page) => page === 2 ? [{ id: 'slide-2-a' }, { id: 'slide-2-b' }] : [],
    async (slideIndex, annotations) => visits.push([slideIndex, annotations.map((entry) => String(entry.id))]),
    (done, total) => progress.push([done, total]),
  );

  assert.deepEqual(visits, [[1, ['slide-2-a', 'slide-2-b']]]);
  assert.deepEqual(progress, [[1, 3], [2, 3], [3, 3]]);
});
