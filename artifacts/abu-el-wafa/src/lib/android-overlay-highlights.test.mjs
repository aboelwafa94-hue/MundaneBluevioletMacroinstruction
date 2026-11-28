import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

// The user saw a translucent bluish frame over the page on Android while
// scrolling: the WebView default tap highlight and edge overscroll glow.
test('Android WebView tap highlight is suppressed app-wide', () => {
  assert.match(css, /-webkit-tap-highlight-color:\s*transparent/);
});

test('workspace scroller opts out of overscroll glow and scroll chaining', () => {
  const rule = /\[data-testid="workspace-scroll"\]\s*\{[^}]*\}/.exec(css);
  assert.ok(rule, 'workspace-scroll rule must exist');
  assert.match(rule[0], /overscroll-behavior:\s*none/);
});


// Root cause of the bluish side bands in the user's screenshots: the
// always-visible petrol gradient edge-swipe strips. On Android they must be
// invisible; the swipe zones themselves stay active. Windows keeps the hint.
test('Android edge-swipe zones render without the visible petrol gradient', () => {
  const ws = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(ws, /androidEdgeGestures \? 'left-7' : 'left-5', !androidEdgeGestures && 'bg-gradient-to-r/);
  assert.match(ws, /androidEdgeGestures \? 'right-7' : 'right-5', !androidEdgeGestures && 'bg-gradient-to-l/);
});
