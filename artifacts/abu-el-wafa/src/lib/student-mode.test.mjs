import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STUDENT_MODE_ARROW_VISIBLE_MS, STUDENT_MODE_EXIT_REST_OPACITY, STUDENT_MODE_HIDDEN_TESTIDS,
  STUDENT_MODE_KEPT_TESTIDS, STUDENT_MODE_KEY, studentModeArrowState, studentModeExitOpacity,
} from './student-mode.ts';

test('outside student mode the arrows behave exactly as before', () => {
  assert.deepEqual(studentModeArrowState({ studentMode: false, lastTouchAt: null, now: 0 }), { visible: true, opacity: 1 });
});

test('in student mode the arrows stay hidden until the screen is touched', () => {
  assert.deepEqual(studentModeArrowState({ studentMode: true, lastTouchAt: null, now: 1000 }), { visible: false, opacity: 0 });
});

test('a touch shows them faintly and they fade back out', () => {
  const shown = studentModeArrowState({ studentMode: true, lastTouchAt: 1000, now: 1200 });
  assert.equal(shown.visible, true);
  assert.ok(shown.opacity > 0 && shown.opacity < 0.5, 'faint, never a full toolbar control');
  const faded = studentModeArrowState({ studentMode: true, lastTouchAt: 1000, now: 1000 + STUDENT_MODE_ARROW_VISIBLE_MS });
  assert.deepEqual(faded, { visible: false, opacity: 0 });
});

test('the exit chip fades to a quiet rest state instead of disappearing', () => {
  assert.equal(studentModeExitOpacity({ studentMode: true, lastTouchAt: null, now: 0 }), STUDENT_MODE_EXIT_REST_OPACITY);
  assert.ok(studentModeExitOpacity({ studentMode: true, lastTouchAt: 0, now: 10 }) > STUDENT_MODE_EXIT_REST_OPACITY);
  assert.equal(studentModeExitOpacity({ studentMode: false, lastTouchAt: null, now: 0 }), 0.9);
});

test('the hidden list covers every teaching surface and keeps the pen toggle', () => {
  assert.equal(STUDENT_MODE_KEY, 'aew:student-mode');
  for (const id of ['main-document-toolbar', 'floating-toolbar', 'fullscreen-reader-controls', 'fullscreen-page-counter', 'pdf-page-scrubber', 'workspace-open-documents-drawer', 'quick-control-center']) {
    assert.ok((STUDENT_MODE_HIDDEN_TESTIDS).includes(id), `${id} should hide`);
  }
  assert.ok((STUDENT_MODE_KEPT_TESTIDS).includes('button-pen-scroll-write-toggle'), 'the hand/pen toggle must stay');
  assert.ok(!(STUDENT_MODE_HIDDEN_TESTIDS).includes('button-pen-scroll-write-toggle'));
});

test('the workspace hides every teaching surface and keeps the pen toggle', async () => {
  const { readFile } = await import('node:fs/promises');
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const css = await readFile(new URL('../index.css', import.meta.url), 'utf8');
  const quick = await readFile(new URL('../components/quick-control-center.tsx', import.meta.url), 'utf8');
  const advice = await readFile(new URL('../components/advice-startup-notice.tsx', import.meta.url), 'utf8');

  assert.match(workspace, /root\.setAttribute\('data-student-mode', 'true'\)/);
  assert.match(workspace, /data-testid="button-exit-student-mode"/);
  assert.match(workspace, /testId="button-toggle-student-mode"/);
  assert.match(workspace, /onToggleStudentMode=\{toggleStudentMode\}/);
  assert.match(quick, /data-testid="quick-toggle-student-mode"/);
  assert.match(workspace, /data-student-arrows=\{studentMode \? \(studentArrowState\.visible \? 'visible' : 'hidden'\) : 'normal'\}/);
  assert.match(workspace, /opacity: studentMode \? studentArrowState\.opacity : undefined/);

  // The advice is meant to be shown to students, so student mode keeps it on
  // screen and only lifts it clear of the exit chip at bottom centre.
  assert.match(advice, /attributeFilter: \['data-student-mode'\]/);
  assert.match(advice, /studentModeOn \? 'bottom-20 sm:bottom-24' : 'bottom-4 sm:bottom-6'/);
  assert.match(advice, /data-student-lift=\{studentModeOn \? 'true' : undefined\}/);
  for (const id of ['startup-advice-notice', 'dialog-advice-presentation']) {
    assert.ok(!(STUDENT_MODE_HIDDEN_TESTIDS).includes(id), `${id} must stay visible in student mode`);
    assert.doesNotMatch(css, new RegExp(`html\\[data-student-mode="true"\\] \\[data-testid="${id}"\\]`));
  }

  for (const id of STUDENT_MODE_HIDDEN_TESTIDS) {
    assert.match(css, new RegExp(`html\\[data-student-mode="true"\\] \\[data-testid="${id}"\\]`), `${id} needs a hide rule`);
  }
  assert.doesNotMatch(css, /html\[data-student-mode="true"\] \[data-testid="button-pen-scroll-write-toggle"\][^,{]*\{\s*display: none/);
  assert.match(css, /html\[data-student-mode="true"\] \[data-testid="button-pen-scroll-write-toggle"\] \{\s*opacity: 0\.55/);
});
