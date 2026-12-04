import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const r = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('the three settings buttons in the open bottom bar use different icons and tooltips', () => {
  const ws = r('../pages/workspace.tsx');
  const board = r('../components/whiteboard-settings-menu.tsx');
  const menu = r('../components/workspace-settings-menu.tsx');
  const fit = ws.slice(ws.indexOf('button-reader-page-settings'));
  assert.match(fit.slice(0, 900), /title=\{t\('الملاءمة والعرض', 'Fit and view'\)\}[\s\S]*<Scaling className="size-4" \/>/);
  const trigger = board.slice(board.indexOf('data-testid="button-whiteboard-settings"'));
  assert.match(trigger.slice(0, 900), /title=\{t\('إعدادات السبورة', 'Whiteboard settings'\)\}[\s\S]*<LayoutTemplate/);
  const docTrigger = menu.slice(menu.indexOf('data-testid={triggerTestId}'));
  assert.match(docTrigger.slice(0, 800), /title=\{triggerLabel\}[\s\S]*<FileCog/);
});

test('a separator splits the whiteboard group from the document settings button', () => {
  const ws = r('../pages/workspace.tsx');
  assert.match(ws, /separator-whiteboard-document-settings[\s\S]{0,200}<WorkspaceSettingsMenu/);
});
