import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ZOOM_PILL_HIDE_MS } from '../components/zoom-pill.tsx';

const pill = readFileSync(new URL('../components/zoom-pill.tsx', import.meta.url), 'utf8');
const ws = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('zoom pill auto-hides after about one second and is draggable anywhere', () => {
  assert.equal(ZOOM_PILL_HIDE_MS, 1000);
  assert.match(pill, /Math\.min\(window\.innerWidth - rect\.width/);
  assert.match(pill, /Math\.min\(window\.innerHeight - rect\.height/);
  assert.match(pill, /left: '50%', top: '50%'/);
  assert.match(pill, /closest\('button'\)/);
});

test('zoom pill is wired: every zoom change shows it and a blocked zoom while locked brings it back', () => {
  assert.match(ws, /<ZoomPill label=\{zoomLabel\} locked=\{zoomLocked\} onToggleLock=\{toggleZoomLock\} changeKey=\{zoom\} pingKey=\{zoomPillPing\}/);
  assert.match(ws, /if \(zoomLockedRef\.current\) \{ pingZoomPill\(\); return; \}/);
});
