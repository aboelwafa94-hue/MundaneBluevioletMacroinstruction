import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const [tooltip, toolbar, workspace, inspiration] = await Promise.all([
  readFile(new URL('components/ui/tooltip.tsx', root), 'utf8'),
  readFile(new URL('components/floating-toolbar.tsx', root), 'utf8'),
  readFile(new URL('pages/workspace.tsx', root), 'utf8'),
  readFile(new URL('components/inspiration-floating-button.tsx', root), 'utf8'),
]);

test('shared tooltips are larger, readable, and do not intercept pointer input', () => {
  assert.match(tooltip, /max-w-\[min\(18rem,calc\(100vw-1rem\)\)\][\s\S]*?px-4 py-2\.5 text-sm[\s\S]*?shadow-xl pointer-events-none/);
});

test('floating bar and Huawei radial icons show the shared expanded tooltip', () => {
  assert.match(toolbar, /<TooltipContent side=\{side\}>/);
  assert.match(toolbar, /<TooltipContent side=\{y > 0 \? 'top' : 'bottom'\}>\{entry\.label\}/);
  assert.match(toolbar, /<TooltipContent side=\{y > 0 \? 'top' : 'bottom'\}>\{control\.label\}/);
});

test('open tabs, split mode, and fullscreen controls use expanded tooltips', () => {
  assert.match(workspace, /data-testid="button-workspace-open-mode-menu"[\s\S]*?<TooltipContent side="bottom">/);
  assert.match(workspace, /data-testid="button-workspace-fullscreen-toggle"[\s\S]*?<TooltipContent side="bottom">/);
  assert.match(workspace, /data-testid=\{`workspace-tab-\$\{docId\}`\}[\s\S]*?<TooltipContent side="bottom">\{title\}/);
});

test('inspiration tooltip keeps the draggable button interactions intact', () => {
  assert.match(inspiration, /<TooltipTrigger asChild>[\s\S]*data-testid="inspiration-floating-button"/);
  assert.match(inspiration, /onPointerDown=\{startDrag\}[\s\S]*onPointerMove=\{moveDrag\}[\s\S]*onPointerUp=\{finishDrag\}/);
  assert.match(inspiration, /<TooltipContent side="top">/);
});
