import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

// Always-mounted closed dialogs must not re-render on scroll-driven commits:
// their JSX is memoized behind state none of which changes while scrolling.
test('closed dialog layer is memoized and rendered from the memo', () => {
  assert.match(src, /const closedDialogLayer = useMemo\(\(\) => \(/, 'closedDialogLayer useMemo missing');
  assert.match(src, /\{closedDialogLayer\}/, 'JSX must render the memoized layer');
  const memo = src.match(/const closedDialogLayer = useMemo\(\(\) => \([\s\S]*?\), \[([\s\S]*?)\]\);/);
  assert.ok(memo, 'closedDialogLayer dependency list not found');
  for (const dep of [
    'teacherMenuOpen', 'isFs', 'meta?.kind', 'startTeacherAction', 'onOpenScientificLibrary',
    'examQuestionOpen', 'addExamQuestion',
    'advicePresentationOpen', 'adviceItem', 'chooseAnotherAdvice', 'previousAdvice', 'adviceHistory.length', 'selectAdvice',
    'stickerLibraryOpen', 'insertImageOnActivePage', 't',
    'shortcutOwner', 'chooseAdvice',
  ]) {
    assert.ok(memo[1].includes(dep), `missing dependency: ${dep}`);
  }
  assert.ok(!memo[1].includes('scrollPad'), 'scroll state must not invalidate the dialog layer');
  assert.ok(!memo[1].includes('range'), 'scroll state must not invalidate the dialog layer');
});

test('advice handlers feeding the layer keep stable identities', () => {
  assert.match(src, /const chooseAdvice = useCallback\(/);
  assert.match(src, /const chooseAnotherAdvice = useCallback\(/);
  assert.match(src, /const previousAdvice = useCallback\(/);
  assert.match(src, /const selectAdvice = useCallback\(/);
});
