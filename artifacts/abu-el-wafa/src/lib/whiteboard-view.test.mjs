import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateWhiteboardViewFrame } from './whiteboard-view.ts';

const viewport = { width: 1200, height: 760 };
const portrait = { width: 612, height: 792 };

test('Fill Screen covers the viewer with one uniform scale and permits overflow for panning', () => {
  const frame = calculateWhiteboardViewFrame(viewport.width, viewport.height, portrait.width, portrait.height, 'portrait', 'fill');
  assert.ok(frame.paperWidth >= viewport.width);
  assert.ok(frame.paperHeight >= viewport.height);
  assert.equal(frame.contentScaleX, frame.contentScaleY);
  assert.ok(frame.paperWidth > viewport.width || frame.paperHeight > viewport.height);
});

test('Fit Page contains the entire page without changing its proportions', () => {
  const frame = calculateWhiteboardViewFrame(viewport.width, viewport.height, portrait.width, portrait.height, 'portrait', 'fit-page');
  assert.ok(frame.paperWidth <= viewport.width);
  assert.ok(frame.paperHeight <= viewport.height);
  assert.equal(frame.paperWidth / frame.paperHeight, portrait.width / portrait.height);
  assert.ok(frame.paperLeft > 0 || frame.paperTop > 0);
});

test('Stretch fills both dimensions and changes the content ratio only when explicitly selected', () => {
  const frame = calculateWhiteboardViewFrame(viewport.width, viewport.height, portrait.width, portrait.height, 'portrait', 'stretch');
  assert.equal(frame.paperWidth, viewport.width);
  assert.equal(frame.paperHeight, viewport.height);
  assert.equal(frame.contentScaleX, viewport.width / portrait.width);
  assert.equal(frame.contentScaleY, viewport.height / portrait.height);
  assert.notEqual(frame.contentScaleX, frame.contentScaleY);
});

test('Landscape changes the page frame while keeping a portrait content stage centered and undistorted', () => {
  const frame = calculateWhiteboardViewFrame(viewport.width, viewport.height, portrait.width, portrait.height, 'landscape', 'fit-page');
  assert.equal(frame.pageWidth, portrait.height);
  assert.equal(frame.pageHeight, portrait.width);
  assert.equal(frame.contentScaleX, frame.contentScaleY);
  assert.ok(frame.contentLeft > 0);
  assert.equal(frame.contentTop, 0);
  assert.equal(frame.contentWidth / frame.contentHeight, portrait.width / portrait.height);
});
