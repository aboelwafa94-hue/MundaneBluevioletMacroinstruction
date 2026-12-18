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


// Edge hit targets stay visually transparent and start at the physical screen
// boundary so a swipe begun at the edge can reach them on every platform.
test('edge-swipe zones remain transparent and use shared edge geometry', () => {
  const edgeZones = readFileSync(new URL('../components/workspace-edge-zones.tsx', import.meta.url), 'utf8');
  assert.match(edgeZones, /const swipePosition = isLeft \? 'left-0' : 'right-0'/);
  assert.match(edgeZones, /bg-transparent/);
  assert.doesNotMatch(edgeZones, /bg-gradient/);
});
