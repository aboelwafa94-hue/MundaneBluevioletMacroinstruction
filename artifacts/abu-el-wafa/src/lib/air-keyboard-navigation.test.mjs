import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveArrowNavigation,
  shouldIgnoreGlobalDocumentKeys,
  shouldRouteRemoteArrowFromFocusedButton,
} from './air-keyboard-navigation.mjs';

test('smart vertical flow scrolls with vertical arrows and keeps horizontal panning available', () => {
  assert.equal(resolveArrowNavigation('ArrowUp', 'smart', 'vertical'), 'scrollUp');
  assert.equal(resolveArrowNavigation('ArrowDown', 'smart', 'vertical'), 'scrollDown');
  assert.equal(resolveArrowNavigation('ArrowLeft', 'smart', 'vertical'), 'scrollLeft');
  assert.equal(resolveArrowNavigation('ArrowRight', 'smart', 'vertical'), 'scrollRight');
});

test('smart horizontal flow turns pages with left/right and pans vertically with up/down', () => {
  assert.equal(resolveArrowNavigation('ArrowLeft', 'smart', 'horizontal'), 'previousPage');
  assert.equal(resolveArrowNavigation('ArrowRight', 'smart', 'horizontal'), 'nextPage');
  assert.equal(resolveArrowNavigation('ArrowUp', 'smart', 'horizontal'), 'scrollUp');
  assert.equal(resolveArrowNavigation('ArrowDown', 'smart', 'horizontal'), 'scrollDown');
});

test('page mode overrides flow and maps all arrows to page navigation', () => {
  for (const flow of ['vertical', 'horizontal']) {
    assert.equal(resolveArrowNavigation('ArrowLeft', 'page', flow), 'previousPage');
    assert.equal(resolveArrowNavigation('ArrowUp', 'page', flow), 'previousPage');
    assert.equal(resolveArrowNavigation('ArrowRight', 'page', flow), 'nextPage');
    assert.equal(resolveArrowNavigation('ArrowDown', 'page', flow), 'nextPage');
  }
});

test('pan mode overrides flow and pans in the physical arrow direction', () => {
  for (const flow of ['vertical', 'horizontal']) {
    assert.equal(resolveArrowNavigation('ArrowLeft', 'pan', flow), 'scrollLeft');
    assert.equal(resolveArrowNavigation('ArrowRight', 'pan', flow), 'scrollRight');
    assert.equal(resolveArrowNavigation('ArrowUp', 'pan', flow), 'scrollUp');
    assert.equal(resolveArrowNavigation('ArrowDown', 'pan', flow), 'scrollDown');
  }
});

test('non-arrow keys are not intercepted by smart navigation', () => {
  assert.equal(resolveArrowNavigation('PageDown', 'smart', 'horizontal'), null);
  assert.equal(resolveArrowNavigation('a', 'page', 'vertical'), null);
});

test('mapped remote arrows navigate the PDF while focus remains on a toolbar button', () => {
  for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    assert.equal(shouldRouteRemoteArrowFromFocusedButton({
      key,
      action: 'scrollDown',
      focusedButton: true,
    }), true);
  }
  assert.equal(shouldRouteRemoteArrowFromFocusedButton({
    key: 'ArrowRight',
    action: 'nextPage',
    focusedButton: true,
  }), true);
});

test('remote arrows keep native behavior in editors, menus, dialogs, and sliders', () => {
  const base = { key: 'ArrowDown', action: 'scrollDown', focusedButton: true };
  for (const option of ['editableTarget', 'calculatorTarget', 'dialogOpen', 'menuItemTarget', 'sliderTarget']) {
    assert.equal(shouldRouteRemoteArrowFromFocusedButton({ ...base, [option]: true }), false, `${option} should keep native behavior`);
  }
  assert.equal(shouldRouteRemoteArrowFromFocusedButton({ ...base, action: 'toolPen' }), false);
  assert.equal(shouldRouteRemoteArrowFromFocusedButton({ ...base, key: 'Enter' }), false);
  assert.equal(shouldRouteRemoteArrowFromFocusedButton({ ...base, focusedButton: false }), false);
});

test('document navigation yields to editable controls, dialogs, calculator, and captured shortcuts', () => {
  assert.equal(shouldIgnoreGlobalDocumentKeys(), false);
  for (const option of [
    'defaultPrevented',
    'isComposing',
    'editableTarget',
    'interactiveTarget',
    'calculatorTarget',
    'dialogOpen',
    'capturingShortcut',
    'userShortcutMatches',
  ]) {
    assert.equal(shouldIgnoreGlobalDocumentKeys({ [option]: true }), true, `${option} should keep normal UI behavior`);
  }
});
