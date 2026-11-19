import assert from 'node:assert/strict';
import test from 'node:test';
import {
  setAllSolutionCoversProgress, setSolutionCoverProgress, solutionCoverProgress, solutionCoverProgressAfterDrag,
  toggledSolutionCover,
} from './solution-cover-reveal.mjs';

test('solution cover progress keeps legacy hidden and revealed records compatible', () => {
  assert.equal(solutionCoverProgress({ revealed: false }), 0);
  assert.equal(solutionCoverProgress({ revealed: true, revealProgress: 0.25 }), 1);
  assert.equal(solutionCoverProgress({ revealed: false, revealProgress: -1 }), 0);
  assert.equal(solutionCoverProgress({ revealed: false, revealProgress: 1.5 }), 1);
});

test('solution cover drag snaps to quarter reveals and reverses smoothly', () => {
  assert.equal(solutionCoverProgressAfterDrag(0, 24, 100), 0.25);
  assert.equal(solutionCoverProgressAfterDrag(0.25, 30, 100), 0.5);
  assert.equal(solutionCoverProgressAfterDrag(0.5, 30, 100), 0.75);
  assert.equal(solutionCoverProgressAfterDrag(0.75, 30, 100), 1);
  assert.equal(solutionCoverProgressAfterDrag(1, -30, 100), 0.75);
  assert.equal(solutionCoverProgressAfterDrag(0.25, -50, 100), 0);
  assert.equal(solutionCoverProgressAfterDrag(0.25, 50, 0), 0.25);
});

test('cover reveal updates only cover records and leaves explanation ink untouched', () => {
  const ink = { id: 'explanation', type: 'pen', points: [10, 10, 20, 20] };
  const first = { id: 'cover-a', type: 'solution-cover', revealed: false };
  const second = { id: 'cover-b', type: 'solution-cover', revealed: false };
  const partial = setSolutionCoverProgress([ink, first, second], 'cover-a', 0.5);
  assert.equal(partial[0], ink);
  assert.deepEqual(partial[1], { ...first, revealProgress: 0.5, revealed: false });
  assert.equal(partial[2], second);
  const allRevealed = setAllSolutionCoversProgress(partial, 1);
  assert.equal(allRevealed[0], ink);
  assert.equal(allRevealed[1].revealed, true);
  assert.equal(allRevealed[2].revealed, true);
  const allHidden = setAllSolutionCoversProgress(allRevealed, 0);
  assert.equal(allHidden[0], ink);
  assert.equal(allHidden[1].revealProgress, 0);
});

test('eye toggles partial reveals to full and a second click restores the cover', () => {
  const partial = { id: 'cover', type: 'solution-cover', revealed: false, revealProgress: 0.5 };
  const fullyVisible = toggledSolutionCover(partial);
  assert.equal(solutionCoverProgress(fullyVisible), 1);
  const hidden = toggledSolutionCover(fullyVisible);
  assert.equal(solutionCoverProgress(hidden), 0);
});
