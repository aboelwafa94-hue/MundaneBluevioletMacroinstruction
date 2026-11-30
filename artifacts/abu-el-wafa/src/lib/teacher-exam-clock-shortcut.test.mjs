import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../components/teacher-tools.tsx', import.meta.url), 'utf8');

test('teacher tools menu has an exam clock entry with a compact start/stop/hide panel', () => {
  assert.match(src, /data-testid="teacher-tool-exam-clock"/);
  assert.match(src, /ساعة الامتحان/);
  assert.match(src, /data-testid="teacher-exam-clock-panel"/);
  assert.match(src, /saveExamClockState\(startExamClock\(/);
  assert.match(src, /saveExamClockState\(stopExamClock\(/);
  assert.match(src, /saveExamClockState\(\{ hidden: !state\.hidden \}\)/);
  assert.match(src, /useState\(\(\) => String\(readExamClockState\(\)\.durationMinutes\)\)/);
});
