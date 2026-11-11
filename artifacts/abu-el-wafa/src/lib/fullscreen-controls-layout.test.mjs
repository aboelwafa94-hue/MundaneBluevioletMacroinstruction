import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const workspaceSource = readFileSync(
  fileURLToPath(new URL('../pages/workspace.tsx', import.meta.url)),
  'utf8',
);

test('fullscreen file, back, teacher, and geometry controls share one responsive row', () => {
  const controlGroup = workspaceSource.match(
    /<div data-testid="fullscreen-top-utility-controls"[\s\S]*?<\/div>/,
  )?.[0];

  assert.ok(controlGroup, 'expected a shared fullscreen utility-control group');
  for (const testId of [
    'button-fullscreen-files',
    'button-fullscreen-back-library',
    'button-open-teacher-tools-fullscreen',
    'button-geometry-tools-fullscreen',
  ]) {
    assert.ok(controlGroup.includes(`data-testid="${testId}"`), `${testId} must be in the shared group`);
  }
  assert.match(controlGroup, /absolute left-3 top-3[\s\S]*sm:flex-row/);
  assert.equal(
    (workspaceSource.match(/data-testid="button-open-teacher-tools-fullscreen"/g) ?? []).length,
    1,
    'teacher tools must not be rendered as a second overlapping fullscreen button',
  );
  assert.equal(
    (workspaceSource.match(/data-testid="button-geometry-tools-fullscreen"/g) ?? []).length,
    1,
    'geometry tools must not be rendered as a second overlapping fullscreen button',
  );
});

test('fullscreen exit stays visible at the upper-right even when the bottom bar is collapsed', () => {
  const control = workspaceSource.match(
    /<button type="button" data-testid="button-fullscreen-toggle-pinned"[\s\S]*?<\/button>/,
  )?.[0];

  assert.ok(control, 'expected a persistent fullscreen exit button');
  assert.match(control, /absolute right-3 top-3/);
  assert.match(control, /onClick=\{toggleFullscreen\}/);
  assert.match(control, /<Minimize2/);
  assert.match(workspaceSource, /\{isFs && shortcutOwner && \(\s*<button type="button" data-testid="button-fullscreen-toggle-pinned"/);
});
