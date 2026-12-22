import assert from 'node:assert/strict';
import test from 'node:test';
import {
  shouldStartPointerDrag,
  shouldStartToolbarPan,
  shouldStartRadialSwipe,
  radialToolDragDelta,
  radialSwipeStartThreshold,
  radialToolSettingsPosition,
  radialToolScrollDelta,
  toolbarPanMomentumStep,
  toolbarPanPosition,
  toolbarPopoverPosition,
  toolbarWheelDelta,
} from './toolbar-scroll.ts';

test('primary pointer dragging handles Wacom pen contacts without widening Android touch behavior', () => {
  assert.equal(shouldStartPointerDrag({
    pointerType: 'pen', button: -1, buttons: 1, isPrimary: false,
  }), false, 'the non-primary pen fallback is opt-in');
  assert.equal(shouldStartPointerDrag({
    pointerType: 'pen', button: -1, buttons: 1, isPrimary: false, allowNonPrimaryPen: true,
  }), true);
  assert.equal(shouldStartPointerDrag({
    pointerType: 'pen', button: 0, buttons: 1, isPrimary: false, allowNonPrimaryPen: true,
  }), true);
  assert.equal(shouldStartPointerDrag({
    pointerType: 'touch', button: 0, isPrimary: false,
  }), false);
  assert.equal(shouldStartPointerDrag({
    pointerType: 'touch', button: 0, isPrimary: true,
  }), true, 'normal Android touch behavior stays unchanged');
  assert.equal(shouldStartPointerDrag({
    pointerType: 'mouse', button: 2, buttons: 2, isPrimary: true,
  }), false);
});

test('toolbar pan accepts primary mouse and single-pointer pen input only on blank space', () => {
  assert.equal(shouldStartToolbarPan({
    pointerType: 'mouse', button: 0, isPrimary: true, isInteractiveTarget: false,
  }), true);
  assert.equal(shouldStartToolbarPan({
    pointerType: 'pen', button: 0, isPrimary: true, isInteractiveTarget: false,
  }), true);
  assert.equal(shouldStartToolbarPan({
    pointerType: 'pen', button: 0, isPrimary: true, isInteractiveTarget: true,
  }), false);
  assert.equal(shouldStartToolbarPan({
    pointerType: 'touch', button: 0, isPrimary: true, isInteractiveTarget: false,
  }), false);
  assert.equal(shouldStartToolbarPan({
    pointerType: 'pen', button: 0, isPrimary: false, isInteractiveTarget: false,
    allowNonPrimaryPen: true,
  }), true, 'a pen tip remains a single primary contact even on drivers that misreport isPrimary');
  assert.equal(shouldStartToolbarPan({
    pointerType: 'pen', button: -1, buttons: 1, isPrimary: false, isInteractiveTarget: false,
    allowNonPrimaryPen: true,
  }), true, 'Windows pen drivers may report the tip contact through buttons instead of button');
});

test('Smart Dock may begin a single-pointer pan on a tool button without treating it as a click', () => {
  for (const pointerType of ['mouse', 'pen', 'touch']) {
    assert.equal(shouldStartToolbarPan({
      pointerType, button: 0, isPrimary: true, isInteractiveTarget: true,
      allowInteractiveTargets: true, allowTouch: true,
    }), true);
  }
  assert.equal(shouldStartToolbarPan({
    pointerType: 'pen', button: 2, isPrimary: true, isInteractiveTarget: true,
    allowInteractiveTargets: true, allowTouch: true,
  }), false);
  assert.equal(shouldStartToolbarPan({
    pointerType: 'touch', button: 0, isPrimary: false, isInteractiveTarget: true,
    allowInteractiveTargets: true, allowTouch: true,
  }), false);
});

test('toolbar wheel input converts vertical or horizontal scrolling without hijacking zoom', () => {
  assert.equal(toolbarWheelDelta({ deltaX: 0, deltaY: 80, shiftKey: false, ctrlKey: false }), 80);
  assert.equal(toolbarWheelDelta({ deltaX: -35, deltaY: 4, shiftKey: false, ctrlKey: false }), -35);
  assert.equal(toolbarWheelDelta({ deltaX: 0, deltaY: 45, shiftKey: true, ctrlKey: false }), 45);
  assert.equal(toolbarWheelDelta({ deltaX: 0, deltaY: 45, shiftKey: false, ctrlKey: true }), null);
  assert.equal(toolbarWheelDelta({ deltaX: 0, deltaY: 0, shiftKey: false, ctrlKey: false }), null);
});

test('toolbar swipe momentum decays smoothly and preserves direction on either axis', () => {
  const forward = toolbarPanMomentumStep({ velocityPxPerMs: 0.5, elapsedMs: 16 });
  const reverse = toolbarPanMomentumStep({ velocityPxPerMs: -0.5, elapsedMs: 16 });
  assert.ok(forward.deltaPx > 0);
  assert.ok(forward.velocityPxPerMs > 0 && forward.velocityPxPerMs < 0.5);
  assert.equal(reverse.deltaPx, -forward.deltaPx);
  assert.equal(reverse.velocityPxPerMs, -forward.velocityPxPerMs);
  assert.ok(toolbarPanMomentumStep({ velocityPxPerMs: 1, elapsedMs: 100 }).deltaPx
    < toolbarPanMomentumStep({ velocityPxPerMs: 1, elapsedMs: 32 }).deltaPx * 2);
});

test('radial horizontal swipes scroll continuously with drag distance', () => {
  assert.equal(radialToolScrollDelta({ deltaX: -36 }), 1);
  assert.equal(radialToolScrollDelta({ deltaX: 18 }), -0.5);
  assert.equal(radialToolScrollDelta({ deltaX: -130, itemExtent: 65 }), 2);
  assert.equal(radialToolScrollDelta({ deltaX: 0 }), null);
  assert.equal(radialToolScrollDelta({ deltaX: Number.NaN }), null);
});

test('Huawei radial icons follow vertical finger movement in both arc layouts', () => {
  assert.equal(radialToolDragDelta({ delta: -36, axis: 'vertical' }), 1);
  assert.equal(radialToolDragDelta({ delta: 36, axis: 'vertical' }), -1);
  const startOffset = 8;
  const upOffset = startOffset + radialToolDragDelta({ delta: -36, axis: 'vertical' });
  const downOffset = startOffset + radialToolDragDelta({ delta: 36, axis: 'vertical' });
  assert.equal(upOffset, 9, 'an upward drag moves the icons upward on stacked arcs');
  assert.equal(downOffset, 7, 'a downward drag moves the icons downward on stacked arcs');
  assert.equal(radialToolDragDelta({ delta: -36, axis: 'vertical', verticalDirection: 1 }), -1,
    'opposed tool arcs use the opposite scroll sign because their angle order is reversed');
  assert.equal(radialToolDragDelta({ delta: 36, axis: 'vertical', verticalDirection: 1 }), 1);
  assert.equal(radialToolDragDelta({ delta: 36, axis: 'horizontal' }), -1);
  assert.equal(radialToolDragDelta({ delta: Number.NaN, axis: 'vertical' }), null);
});

test('Huawei radial keeps touch selection taps distinct from swipes on tool icons and shortcuts', () => {
  assert.equal(radialSwipeStartThreshold({ pointerType: 'touch', startsOnButton: true }), 22);
  assert.equal(radialSwipeStartThreshold({ pointerType: 'touch', startsOnButton: false }), 14,
    'a swipe from empty space keeps its existing start distance');
  assert.equal(radialSwipeStartThreshold({ pointerType: 'touch', startsOnButton: true, fallbackThreshold: 12 }), 22,
    'collapsed shortcut buttons also get a larger touch-tap margin');
  assert.equal(radialSwipeStartThreshold({ pointerType: 'touch', startsOnButton: false, fallbackThreshold: 12 }), 12,
    'empty-space shortcut swipes keep their original start distance');
  assert.equal(radialSwipeStartThreshold({ pointerType: 'pen', startsOnButton: true }), 14,
    'stylus swipe behavior stays unchanged');
  assert.equal(radialSwipeStartThreshold({ pointerType: 'mouse', startsOnButton: true }), 14,
    'mouse swipe behavior stays unchanged');
});

test('Android Huawei radial gives stylus and finger taps extra room before treating them as swipes', () => {
  assert.equal(radialSwipeStartThreshold({ pointerType: 'touch', startsOnButton: true, androidTouch: true }), 34);
  assert.equal(radialSwipeStartThreshold({ pointerType: 'pen', startsOnButton: true, androidTouch: true }), 24);
  assert.equal(radialSwipeStartThreshold({ pointerType: 'touch', startsOnButton: false, androidTouch: true }), 14,
    'swiping from the arc track keeps its existing threshold');
  assert.equal(radialSwipeStartThreshold({ pointerType: 'pen', startsOnButton: true }), 14,
    'Windows and non-Android stylus behavior stays unchanged');
});

test('Huawei radial swipe accepts primary mouse, pen, and touch but not option controls', () => {
  for (const pointerType of ['mouse', 'pen', 'touch']) {
    assert.equal(shouldStartRadialSwipe({
      pointerType, button: 0, isPrimary: true, isIgnoredTarget: false,
    }), true);
  }
  assert.equal(shouldStartRadialSwipe({
    pointerType: 'pen', button: 0, isPrimary: true, isIgnoredTarget: true,
  }), false);
  assert.equal(shouldStartRadialSwipe({
    pointerType: 'pen', button: 0, isPrimary: true, isIgnoredTarget: false, isInteractiveTarget: true,
  }), false, 'a stylus tap or slight drift on a tool button must select the tool, not start a radial swipe');
  assert.equal(shouldStartRadialSwipe({
    pointerType: 'pen', button: 0, isPrimary: true, isIgnoredTarget: false, isInteractiveTarget: false,
  }), true, 'a stylus can still swipe from an empty part of the tool arc');
  assert.equal(shouldStartRadialSwipe({
    pointerType: 'pen', button: 0, isPrimary: false, isIgnoredTarget: false, allowNonPrimaryPen: true,
  }), true, 'a stylus tip should not be rejected when the driver misreports isPrimary');
  assert.equal(shouldStartRadialSwipe({
    pointerType: 'pen', button: -1, buttons: 1, isPrimary: false, isIgnoredTarget: false,
    allowNonPrimaryPen: true,
  }), true, 'a Windows stylus tip reported through buttons can swipe the empty arc');
  assert.equal(shouldStartRadialSwipe({
    pointerType: 'mouse', button: 2, isPrimary: true, isIgnoredTarget: false,
  }), false);
  assert.equal(shouldStartRadialSwipe({
    pointerType: 'touch', button: 0, isPrimary: false, isIgnoredTarget: false,
  }), false);
});

test('toolbar drag waits for a deliberate threshold and reverses drag into scroll position', () => {
  assert.deepEqual(toolbarPanPosition({
    startX: 100, currentX: 96, startScrollLeft: 30, threshold: 6, alreadyDragging: false,
  }), { dragging: false, scrollLeft: 30 });
  assert.deepEqual(toolbarPanPosition({
    startX: 100, currentX: 70, startScrollLeft: 30, threshold: 6, alreadyDragging: false,
  }), { dragging: true, scrollLeft: 60 });
  assert.deepEqual(toolbarPanPosition({
    startX: 100, currentX: 135, startScrollLeft: 30, threshold: 6, alreadyDragging: true,
  }), { dragging: true, scrollLeft: 0 });
});

test('RTL toolbar drag advances through negative scroll positions in both directions', () => {
  assert.deepEqual(toolbarPanPosition({
    startX: 100, currentX: 90, startScrollLeft: 0, direction: 'rtl', threshold: 6, alreadyDragging: false,
  }), { dragging: true, scrollLeft: -10 });
  assert.deepEqual(toolbarPanPosition({
    startX: 100, currentX: 110, startScrollLeft: -50, direction: 'rtl', threshold: 6, alreadyDragging: true,
  }), { dragging: true, scrollLeft: -40 });
  assert.deepEqual(toolbarPanPosition({
    startX: 100, currentX: 130, startScrollLeft: -30, direction: 'rtl', threshold: 6, alreadyDragging: true,
  }), { dragging: true, scrollLeft: 0 });
});

test('toolbar menus flip to the available side and stay inside the viewport', () => {
  assert.deepEqual(toolbarPopoverPosition({
    anchor: { top: 8, left: 130, right: 170, bottom: 40 },
    panelWidth: 220, panelHeight: 300, viewportWidth: 600, viewportHeight: 480, preferredSide: 'top',
  }), { top: 48, left: 130, side: 'bottom' });
  assert.deepEqual(toolbarPopoverPosition({
    anchor: { top: 160, left: 550, right: 590, bottom: 190 },
    panelWidth: 220, panelHeight: 160, viewportWidth: 600, viewportHeight: 480, preferredSide: 'right',
  }), { top: 160, left: 322, side: 'left' });
});

test('radial tool settings stay beside the radial and flip inward near screen edges', () => {
  assert.deepEqual(radialToolSettingsPosition({
    radial: { top: 100, left: 20, right: 170, bottom: 300 },
    panelWidth: 380, panelHeight: 500, viewportWidth: 1200, viewportHeight: 800,
  }), { top: 8, left: 182, side: 'right' });
  assert.deepEqual(radialToolSettingsPosition({
    radial: { top: 180, left: 1060, right: 1190, bottom: 360 },
    panelWidth: 380, panelHeight: 500, viewportWidth: 1200, viewportHeight: 800,
  }), { top: 20, left: 668, side: 'left' });
});

test('radial tool settings remain clamped when the radial is near the viewport center or bottom', () => {
  const position = radialToolSettingsPosition({
    radial: { top: 690, left: 500, right: 650, bottom: 790 },
    panelWidth: 380, panelHeight: 680, viewportWidth: 900, viewportHeight: 800,
  });
  assert.equal(position.side, 'left');
  assert.ok(position.left >= 8 && position.left + 380 <= 892);
  assert.ok(position.top >= 8 && position.top + 680 <= 792);
});
