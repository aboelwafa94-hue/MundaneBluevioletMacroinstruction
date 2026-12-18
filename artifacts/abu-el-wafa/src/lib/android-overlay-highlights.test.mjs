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


// Edge hit targets stay transparent. Android keeps a small inset for system back;
// desktop and web remain aligned to the workspace edge.
test('edge-swipe zones remain transparent and respect the Android back gesture area', () => {
  const edgeZones = readFileSync(new URL('../components/workspace-edge-zones.tsx', import.meta.url), 'utf8');
  const geometry = readFileSync(new URL('../lib/edge-zone-settings.ts', import.meta.url), 'utf8');
  assert.match(edgeZones, /const sideInsetPx = android \? EDGE_ZONE_SIDE_INSET_PX : EDGE_ZONE_DESKTOP_SIDE_INSET_PX/);
  assert.match(geometry, /EDGE_ZONE_SIDE_INSET_PX = 32/);
  assert.match(geometry, /EDGE_ZONE_DESKTOP_SIDE_INSET_PX = 0/);
  assert.match(edgeZones, /bg-transparent/);
  assert.doesNotMatch(edgeZones, /bg-gradient/);
});
