import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultShapeToolSettings, normalizeShapeToolSettings, shapeAnnotationStyle, shapeSupportsFill, shapeToolStyle,
} from './shape-tool-settings';

test('shape defaults initialize from the existing shape color and width', () => {
  const settings = defaultShapeToolSettings({ color: '#345678', width: 3.4 });
  assert.equal(settings.defaultStyle.color, '#345678');
  assert.equal(settings.defaultStyle.width, 3.4);
  assert.deepEqual(settings.tools, {});
  assert.deepEqual(shapeToolStyle(settings, 'line'), settings.defaultStyle);
});

test('saved shape styles are clamped and invalid entries fall back safely', () => {
  const fallback = defaultShapeToolSettings({ color: '#345678', width: 2.2 });
  const settings = normalizeShapeToolSettings({
    defaultStyle: { color: 'bad-color', width: 100, lineStyle: 'wavy', strokeOpacity: -1, filled: true, fillOpacity: 2 },
    tools: { rect: { color: '#ff0000', width: 0.1, lineStyle: 'dotted', strokeOpacity: 0.4 } },
  }, fallback);
  assert.equal(settings.defaultStyle.color, '#345678');
  assert.equal(settings.defaultStyle.width, 30);
  assert.equal(settings.defaultStyle.lineStyle, 'solid');
  assert.equal(settings.defaultStyle.strokeOpacity, 0);
  assert.equal(settings.defaultStyle.fillOpacity, 1);
  assert.equal(settings.tools.rect?.width, 0.5);
  assert.equal(settings.tools.rect?.lineStyle, 'dotted');
  assert.equal(settings.tools.rect?.strokeOpacity, 0.4);
});

test('shape overrides stay independent and filled shapes map to annotation data', () => {
  const settings = normalizeShapeToolSettings({
    defaultStyle: { color: '#13213a', width: 2.2, lineStyle: 'solid', strokeOpacity: 1, filled: false, fillColor: '#ffffff', fillOpacity: 0.22 },
    tools: { rect: { color: '#cc3311', width: 4, lineStyle: 'dashed', strokeOpacity: 0.7, filled: true, fillColor: '#00aa88', fillOpacity: 0.35 } },
  });
  assert.equal(shapeToolStyle(settings, 'rect').color, '#cc3311');
  assert.equal(shapeToolStyle(settings, 'ellipse').color, settings.defaultStyle.color);
  assert.equal(shapeSupportsFill('cube'), false);
  assert.equal(shapeSupportsFill('polygon'), true);
  assert.deepEqual(shapeAnnotationStyle(settings, 'rect', 0.6), {
    color: '#cc3311', width: 4, opacity: 0.6, lineStyle: 'dashed', strokeOpacity: 0.7,
    fillColor: '#00aa88', fillOpacity: 0.35,
  });
  assert.equal(shapeAnnotationStyle(settings, 'line', 1).fillColor, null);
});

test('the curve drawing mode is saved per curve tool and invalid values use the safe default', () => {
  const settings = normalizeShapeToolSettings({
    tools: { curve: { curveMode: 'custom' }, line: { curveMode: 'not-a-mode' } },
  });
  assert.equal(shapeToolStyle(settings, 'curve').curveMode, 'custom');
  assert.equal(shapeToolStyle(settings, 'line').curveMode, 'freehand');
});
