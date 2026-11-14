import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const component = await readFile(resolve(import.meta.dirname, '../components/floating-toolbar.tsx'), 'utf8');
const settings = await readFile(resolve(import.meta.dirname, '../components/toolbar-settings-dialog.tsx'), 'utf8');
const styles = await readFile(resolve(import.meta.dirname, '../index.css'), 'utf8');

test('Floating Bar can pan from tool buttons on touch without turning a drag into a click', () => {
  assert.match(component, /allowInteractiveTargets:\s*true,\s*allowTouch:\s*true/);
  assert.match(component, /suppressToolbarClickRef\.current = true/);
  assert.match(component, /onClickCapture=\{horizontalScroll \? suppressToolbarClick : undefined\}/);
});

test('Floating Bar keeps its mode and move controls fixed and exposes a saved visible-count setting', () => {
  assert.match(component, /barVisibleCount:\s*6/);
  assert.match(component, /data-toolbar-visible-count=\{horizontalScroll \? p\.presentation\.barVisibleCount : undefined\}/);
  assert.match(component, /toolbar-horizontal-fixed-(?:grip|scroll|mode)/);
  assert.match(settings, /data-testid="range-toolbar-visible-count"/);
  assert.match(styles, /\.toolbar-horizontal-scroll \.toolbar-horizontal-fixed-mode\s*\{ inset-inline-start: 48px; \}/);
});
