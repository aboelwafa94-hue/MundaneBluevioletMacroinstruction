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


// Edge hit targets stay visually transparent on every platform to avoid
// repaint shimmer over the changing PDF page.
test('edge-swipe zones remain transparent and keep the platform-specific inset', () => {
  const edgeZones = readFileSync(new URL('../components/workspace-edge-zones.tsx', import.meta.url), 'utf8');
  assert.match(edgeZones, /android \? 'left-7' : 'left-5'/);
  assert.match(edgeZones, /android \? 'right-7' : 'right-5'/);
  assert.match(edgeZones, /bg-transparent/);
  assert.doesNotMatch(edgeZones, /bg-gradient/);
});
