import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('Huawei radial keeps fixed controls on one arc and continuously scrolls tools on the other', async () => {
  const [component, settings, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/pages/settings-center.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  assert.match(component, /ref=\{radialToolHalfRef\} data-testid="radial-mate-tool-half"/);
  assert.match(component, /onPointerDown=\{onMateRingPointerDown\} onClickCapture=\{onMateRingClickCapture\}/);
  assert.match(component, /shouldStartRadialSwipe\(\{[\s\S]*?pointerType: event\.pointerType,[\s\S]*?isIgnoredTarget,[\s\S]*?\}\)/);
  assert.match(component, /Math\.hypot\(deltaX, deltaY\) >= 14/);
  assert.match(component, /start\.axis === 'horizontal' \? nativeEvent\.clientX : nativeEvent\.clientY/);
  assert.match(component, /const didDrag = start\.dragging/);
  assert.match(component, /window\.addEventListener\('pointermove', onMove, true\)/);
  assert.match(component, /window\.addEventListener\('pointerup', onFinish, true\)/);
  assert.match(component, /onPointerDown=\{onMateRingPointerDown\} onClickCapture=\{onMateRingClickCapture\}/);
  assert.match(component, /radialSuppressClickRef\.current = true/);
  assert.match(component, /data-radial-ignore-swipe/);
  assert.match(component, /toolHalf\.addEventListener\('wheel', onMateRingWheel, \{ passive: false \}\)/);
  assert.match(component, /radialToolDragDelta\(\{\s*delta: coordinate - previousCoordinate,\s*axis: start\.axis,\s*itemExtent: 36,\s*\}\)/);
  assert.match(component, /radialToolScrollDelta\(\{ deltaX: -rawDelta \* unitScale, itemExtent: 80 \}\)/);
  assert.match(component, /const mateEntries = \[\s*\.\.\.mainEntriesWithSeparators,\s*\.\.\.shapeEntries,\s*\.\.\.utilityEntries,/);
  assert.match(component, /mateEntries\.slice\(mateFirstIndex, mateLastIndex\)/);
  assert.match(component, /setMateScrollOffset\(\(current\) => Math\.max\(0, Math\.min\(mateMaxScrollStart, current \+ scrollDelta\)\)\)/);
  assert.match(component, /data-testid="radial-mate-tool-half"/);
  assert.match(component, /data-testid=\{`radial-fixed-color-\$\{index \+ 1\}`\}/);
  assert.match(component, /data-testid=\{`radial-\$\{control\.id\}`\}/);
  assert.match(component, /data-radial-fixed-control/);
  assert.match(component, /id: 'tool-arc-toggle'/);
  assert.match(component, /fly === 'quickColors'/);
  assert.match(component, /const CenterToolIcon = isShape/);
  assert.match(component, /Math\.hypot\(event\.clientX - gesture\.startX, event\.clientY - gesture\.startY\) >= 7/);
  assert.match(component, /radialCenterSuppressClickRef\.current = true/);
  assert.match(component, /data-testid="radial-closed-half-arc"/);
  assert.match(component, /data-testid=\{`radial-closed-color-\$\{colorIndex \+ 1\}`\}/);
  assert.match(component, /p\.presentation\.closedRadialItems\.map/);
  assert.match(component, /data-testid=\{`radial-closed-tool-\$\{tool\}`\}/);
  assert.match(component, /closedRadialItems: normalizeClosedRadialItems\(value\?\.closedRadialItems\)/);
  assert.match(component, /data-testid="radial-closed-input-mode"/);
  assert.match(component, /aria-pressed=\{p\.inputMode === 'write'\}/);
  assert.match(component, /data-testid=\{`radial-closed-width-\$\{widthIndex \+ 1\}`\}/);
  assert.match(component, /data-testid="radial-closed-width-settings"/);
  assert.match(component, /setLevelClose\(widthIndex\)/);
  assert.match(component, /id: 'utility-menu', angle: 90/);
  assert.match(component, /data-testid=\{`radial-\$\{control\.id\}`\}/);
  assert.match(component, /aria-expanded=\{control\.id === 'utility-menu' \? fly === 'utility' : undefined\}/);
  const closedMateStart = component.indexOf('{!open && isMate && <>');
  const closedOtherStylesStart = component.indexOf('{!open && !isMate && <>', closedMateStart);
  assert.notEqual(closedMateStart, -1);
  assert.notEqual(closedOtherStylesStart, -1);
  const closedMate = component.slice(closedMateStart, closedOtherStylesStart);
  assert.doesNotMatch(closedMate, /button-radial-grip-closed|QuickColorRack/);
  assert.match(closedMate, /data-testid="button-radial-open"/);
  assert.doesNotMatch(component, /data-testid="radial-scroll-position"/);
  assert.match(component, /\{open && !isMate && <div className="radial-utility-rail/);
  assert.match(component, /id: 'utility-menu', angle: 90,[\s\S]*?toggleFly\('utility', event\)/);
  assert.match(component, /\{page === 2 && <>/);
  assert.match(component, /\{!isMate && <>\s*<button type="button" data-testid="radial-page-prev"/);
  assert.match(component, /<span data-testid="radial-page-indicator" dir="ltr"/);
  assert.match(component, /isMate \? p\.presentation\.matepadRadialSize/);
  assert.match(component, /matepadIconSpacing: number/);
  assert.match(component, /matepadIconSpacing: Number\.isFinite\(value\?\.matepadIconSpacing\)/);
  assert.match(component, /const mateSpacingFactor = p\.presentation\.matepadIconSpacing \/ 100/);
  assert.match(component, /const closedMateOrbitRadius = closedRadialOrbitRadius\(p\.presentation\.closedRadialItems\.length, mateSpacingFactor\)/);
  assert.match(component, /const closedMateFitScale = Math\.min\(\(viewport\.width - 24\) \/ closedMateBaseWidth, \(viewport\.height - 24\) \/ closedMateBaseHeight\)/);
  assert.match(component, /mateArcLength \/ \(36 \* mateSpacingFactor\)/);
  assert.match(component, /data-radial-spacing=\{isMate \? p\.presentation\.matepadIconSpacing : undefined\}/);
  assert.match(settings, /testId="range-matepad-radial-size" label="حجم Huawei Radial وهو مفتوح"/);
  assert.match(settings, /testId="range-matepad-radial-closed-size" label="حجم Huawei Radial وهو مطوي"/);
  assert.match(settings, /testId="range-matepad-icon-spacing" label="المسافة بين أيقونات Huawei Radial"/);
  assert.match(settings, /id: 'matepad-icon-spacing', categoryId: 'radial'/);
  assert.match(settings, /id: 'closed-radial-items', categoryId: 'radial'/);
  assert.match(settings, /items=\{toolbarPresentation\.closedRadialItems\}/);
  assert.match(component, /matepadRadialClosedSize/);
  assert.match(component, /applyMateQuickColor\(color, p\.quickColorOpacities\[colorIndex\] \?\? undefined, event, colorIndex\)/);
  assert.match(component, /لوحة ألوان كاملة/);
  const utilityRailStart = component.indexOf('className="radial-utility-rail');
  assert.notEqual(utilityRailStart, -1);
  const utilityRail = component.slice(utilityRailStart, component.indexOf('</div>}', utilityRailStart));
  assert.doesNotMatch(utilityRail, /data-testid="radial-scroll-position"/);
  assert.match(utilityRail, /data-testid="radial-utility-menu"/);
  assert.match(css, /\.radial-fixed-control/);
  assert.match(css, /\.radial-matepad-c-ring\s*\{[^}]*touch-action:\s*none;/s);
  assert.match(css, /\.radial-mate-tool-half\s*\{[^}]*clip-path:\s*inset\(0 50% 0 0\)[^}]*touch-action:\s*none/s);
  assert.doesNotMatch(css, /\.radial-scroll-track\s*\{/);
});

test('classic radial does not receive Huawei swipe or wheel handlers', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(component, /ref=\{radialToolHalfRef\} data-testid="radial-mate-tool-half"/);
  assert.match(component, /if \(!isMate \|\| !open \|\| !toolHalf\) return/);
});
