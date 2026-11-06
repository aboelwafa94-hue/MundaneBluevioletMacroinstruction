import assert from 'node:assert/strict';
import test from 'node:test';
import { cropRectFromSelection, moveSolutionCover, normalizeExamCard, normalizeSelectionPoints, resizeSolutionCover } from './teaching-tools.mjs';

test('rectangular and freeform selections are bounded to page coordinates', () => {
  assert.deepEqual(normalizeSelectionPoints([-4, 10, 90, 10, 90, 60, 12, 60], 80, 50), {
    x: 0, y: 10, width: 80, height: 40, points: [0, 10, 80, 10, 80, 50, 12, 50],
  });
  assert.equal(normalizeSelectionPoints([1, 1, 1, 1], 100, 100), null);
});

test('solution covers can move and resize, preserving freeform geometry', () => {
  const cover = { id: 'c', kind: 'freeform', x: 10, y: 10, width: 20, height: 20, points: [10, 10, 30, 10, 20, 30], revealed: false };
  const moved = moveSolutionCover(cover, 5, -2);
  assert.deepEqual(moved.points, [15, 8, 35, 8, 25, 28]);
  const resized = resizeSolutionCover(moved, 40, 10);
  assert.deepEqual(resized.points, [15, 8, 55, 8, 35, 20], 'minimum handle size clamps the short axis safely');
  const atEdge = moveSolutionCover(cover, 100, 100, 80, 60);
  assert.equal(atEdge.x, 60);
  assert.equal(atEdge.y, 40);
  assert.deepEqual(atEdge.points, [60, 40, 80, 40, 70, 60], 'moving a cover cannot take it outside the page');
});

test('crop mapping preserves page-relative bounds at rendered canvas resolution', () => {
  assert.deepEqual(cropRectFromSelection({ x: 100, y: 50, width: 200, height: 100, pageWidth: 600, pageHeight: 400 }, 1800, 1200), {
    x: 300, y: 150, width: 600, height: 300,
  });
});

test('exam card validation keeps only valid correct and selected choice indexes', () => {
  assert.deepEqual(normalizeExamCard({ question: '  Q? ', choices: [' A ', '', 'B'], correctIndex: 1, selectedIndex: 1, revealed: true }), {
    question: 'Q?', choices: ['A', 'B'], correctIndex: null, selectedIndex: null, revealed: true,
  });
});
