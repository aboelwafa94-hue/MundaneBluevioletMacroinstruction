import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { edgeTuckSide, isEdgeRadialExpanded, radialEdgeHandleNudge, tuckedLeft } from './edge-tuck.ts';

test('buttons near a side edge tuck, mid-screen ones do not', () => {
  assert.equal(edgeTuckSide(8, 1000, 56, 8), 'left');
  assert.equal(edgeTuckSide(30, 1000, 56, 8), 'left');
  assert.equal(edgeTuckSide(1000 - 56 - 8, 1000, 56, 8), 'right');
  assert.equal(edgeTuckSide(500, 1000, 56, 8), null);
});
test('tucked position hides half the button', () => {
  assert.equal(tuckedLeft('left', 1000, 56), -28);
  assert.equal(tuckedLeft('right', 1000, 56), 972);
});
test('inspiration button tucks, expands on tap, and keeps its drag handlers', () => {
  const src = readFileSync(new URL('../components/inspiration-floating-button.tsx', import.meta.url), 'utf8');
  assert.match(src, /data-edge-tucked/);
  assert.match(src, /if \(tucked\) \{[\s\S]*setExpanded\(true\)/);
  for (const h of ['onPointerDown={startDrag}', 'onPointerMove={moveDrag}', 'onPointerUp={finishDrag}', 'onPointerCancel={cancelDrag}']) assert.ok(src.includes(h), h);
  assert.match(src, /floatingButtonPosition/);
});

import { radialEdgeTuck } from './edge-tuck.ts';
test('radial edge mode is detected without translating the centre away from touch', () => {
  const base = { width: 110, parentWidth: 1000 };
  assert.deepEqual(radialEdgeTuck({ ...base, left: 8, arcOnRight: true }), { side: 'left' });
  assert.equal(radialEdgeTuck({ ...base, left: 300, arcOnRight: true }), null);
  assert.deepEqual(radialEdgeTuck({ ...base, left: 1000 - 110 - 8, arcOnRight: false }), { side: 'right' });
  assert.equal(radialEdgeTuck({ ...base, left: 500, arcOnRight: false }), null);
});
test('an edge-expanded radial stays expanded when open geometry no longer qualifies as tucked', () => {
  assert.equal(isEdgeRadialExpanded(1, true), true);
  assert.equal(isEdgeRadialExpanded(2, true), true);
  assert.equal(isEdgeRadialExpanded(2, false), false);
  assert.equal(isEdgeRadialExpanded(0, true), false);
});
test('a tucked radial moves inward only when its center control overlaps the active edge handle', () => {
  const radial = { left: 18, right: 66, top: 200, bottom: 248 };
  const handle = { left: 32, right: 76, top: 190, bottom: 238 };
  assert.equal(radialEdgeHandleNudge({ side: 'left', radial, handle, currentNudgeX: 0 }), 66);
  assert.equal(radialEdgeHandleNudge({
    side: 'left', radial: { ...radial, left: radial.left + 66, right: radial.right + 66 },
    handle, currentNudgeX: 66,
  }), 66);
  assert.equal(radialEdgeHandleNudge({
    side: 'left', radial, handle: { ...handle, top: 260, bottom: 308 }, currentNudgeX: 0,
  }), 0);
  assert.equal(radialEdgeHandleNudge({
    side: 'right',
    radial: { left: 934, right: 982, top: 200, bottom: 248 },
    handle: { left: 924, right: 968, top: 190, bottom: 238 },
    currentNudgeX: 0,
  }), -66);
});
test('radial tuck is wired without touching the drag handlers', () => {
  const src = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
  assert.match(src, /if \(edgeTucked\) \{[\s\S]*?setEdgeTuckExpanded\(true\);[\s\S]*?setMateRadialLevel\(1\);[\s\S]*?return;/);
  assert.match(src, /edgeTucked && 'invisible'/);
  assert.match(src, /onPointerDown=\{onRadialCenterPointerDown\} onPointerMove=\{onRadialCenterPointerMove\}/);
  assert.match(src, /const edgeTuckGeom = isMate && !drag/);
});

test('radial closed arc uses its configured opening animation and respects no-motion mode', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const src = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
  assert.match(css, /\.radial-closed-arc\s*\{[^}]*animation:\s*radial-arc-open/s);
  assert.match(css, /\[data-radial-animation="none"\] \.radial-closed-arc \{ animation: none; \}/);
  assert.match(src, /data-testid="radial-closed-arc"/);
  assert.match(src, /onPointerDown=\{onRadialCenterPointerDown\} onPointerMove=\{onRadialCenterPointerMove\}/);
});

test('tucked radial: edge tap reveals the first half while drag remains a separate gesture', () => {
  const src = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
  assert.match(src, /p\.state\.dock === 'left' \|\| p\.state\.dock === 'right'/);
  assert.match(src, /left: p\.state\.dock === 'left' \? 8/);
  assert.match(src, /const outward = edgeTuck\.side === 'left' \? dx : -dx;/);
  assert.match(src, /outward >= 5 && outward > Math\.abs\(dy\)/);
  assert.match(src, /setEdgeTuckExpanded\(true\);[\s\S]*?setMateRadialLevel\(1\)/);
  assert.match(src, /onPointerDown=\{onRadialCenterPointerDown\} onPointerMove=\{onRadialCenterPointerMove\}/);
  // A dock-left radial at the edge is tucked; one far from the edge is not.
  assert.deepEqual(radialEdgeTuck({ left: 8, width: 110, parentWidth: 1200, arcOnRight: true }), { side: 'left' });
});

test('pen/hand toggle tucks half into a side edge, a tap slides it out first, and it re-tucks when idle', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(src, /edgeTuckSide\(modeButtonPosition\.x, window\.innerWidth, 48, 8\)/);
  assert.match(src, /if \(modeButtonTucked\) \{ setModeButtonExpanded\(true\); scheduleModeButtonRetuck\(\); return; \}/);
  assert.match(src, /tuckedLeft\(modeButtonTuckSide, window\.innerWidth, 48\)/);
});

test('tucked radial: the first tap reveals the first half rather than opening the full circle', () => {
  const src = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
  const clickStart = src.indexOf('const onRadialCenterClick =');
  const effectStart = src.indexOf('useLayoutEffect(() => {', clickStart);
  const clickHandler = src.slice(clickStart, effectStart);
  const edgeBranchStart = clickHandler.indexOf('if (edgeTucked)');
  const edgeBranchEnd = clickHandler.indexOf('if (isMate)', edgeBranchStart);
  const edgeBranch = clickHandler.slice(edgeBranchStart, edgeBranchEnd);
  assert.match(edgeBranch, /setEdgeTuckExpanded\(true\);[\s\S]*?setMateRadialLevel\(1\);[\s\S]*?return;/);
  assert.doesNotMatch(edgeBranch, /setOpen\(true\)/);
  assert.match(src, /mateRadialLevel === 0 \|\| drag \|\| edgeRadialExpanded/);
});

test('radial at the side edge keeps the first arc open and the revealed centre above the edge-swipe strip', () => {
  const src = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
  const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(src, /const edgeTuck = radialGeometryOpen \? null : edgeTuckGeom;/);
  assert.match(src, /if \(open && edgeTuckGeom && !edgeRadialExpanded\) close\(\)/);
  assert.match(src, /const edgeRadialExpanded = isEdgeRadialExpanded\(mateRadialLevel, edgeTuckExpanded\)/);
  assert.match(src, /if \(!isMate \|\| mateRadialLevel === 0 \|\| drag \|\| edgeRadialExpanded\) return/);
  assert.match(src, /\(edgeTuckGeom \|\| edgeTuckExpanded\) \? 'z-\[85\]'/);
  assert.match(src, /workspace-edge-handle-\$\{edgeTuckGeom\.side\}/);
  assert.match(src, /radialEdgeHandleNudge\(/);
  assert.match(workspace, /edgeHandleAvoidance=\{\{[\s\S]*?fileDrawerSettings\.mode === 'handle'[\s\S]*?fileDrawerSettings\.leftAction !== 'none'[\s\S]*?fileDrawerSettings\.rightAction !== 'none'/);
  assert.doesNotMatch(src, /if \(open\) \{[\s\S]{0,220}setEdgeTuckExpanded\(false\)/);
  assert.doesNotMatch(src, /transform: `translateX\(\$\{edgeTuck\.shift\}px\)`/);
  assert.match(src, /const radialGeometryOpen = open \|\| \(isMate && mateArcsClosing\)/);
  assert.match(src, /const mateCenterAnchorTranslate = isMate && radialGeometryOpen/);
  assert.match(src, /const radialWidth = radialGeometryOpen \? radialCanvasSize/);
});

test('edge shortcuts hide when both arcs open and the third tap returns to tucked center', () => {
  const src = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
  assert.match(src, /if \(edgeTucked\) \{[\s\S]*?setEdgeTuckExpanded\(true\);[\s\S]*?setMateRadialLevel\(1\);[\s\S]*?return;/);
  assert.match(src, /setOpen\(nextLevel > 0 && \(nextLevel === 2 \|\| !edgeTuckExpanded\)\)/);
  assert.match(src, /\{!radialVisualOpen && isMate && <>[\s\S]*?data-testid="radial-closed-arc"/);
  assert.match(src, /setMateRadialLevel\(0\);\s*if \(!isMate \|\| !open\) setEdgeTuckExpanded\(false\);\s*setOpen\(false\)/);
  assert.match(src, /mateArcCloseTimerRef\.current = window\.setTimeout\(\(\) => \{[\s\S]*?setEdgeTuckExpanded\(false\)/);
});
