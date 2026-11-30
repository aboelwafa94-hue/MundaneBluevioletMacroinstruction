import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const tb = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const fr = readFileSync(new URL('../components/smart-dock-frame.tsx', import.meta.url), 'utf8');
test('smart dock icons follow the modern icon style with line-icon fallback', () => {
  const dock = tb.slice(tb.indexOf('function SmartDockToolbar'));
  assert.match(dock, /const dockIcon = .*floatingBarIconStyle !== 'modern3d' \? fallback/s);
  for (const id of ['select', 'pencil', 'highlight', 'eraser', 'shapes', 'text', 'undo', 'pointer', 'calculator']) assert.ok(dock.includes(`dockIcon('${id}'`), id);
  assert.match(fr, /\.smart-dock-3d-icon/);
});
