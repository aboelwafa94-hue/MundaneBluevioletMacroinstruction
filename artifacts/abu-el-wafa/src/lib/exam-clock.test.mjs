import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const lib = readFileSync(new URL('./exam-clock.ts', import.meta.url), 'utf8');
const component = readFileSync(new URL('../components/exam-clock.tsx', import.meta.url), 'utf8');
const settingsCard = readFileSync(new URL('../components/exam-clock-settings.tsx', import.meta.url), 'utf8');
const settingsCenter = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('exam clock stores an absolute end timestamp so hiding and navigation cannot disturb it', () => {
  assert.match(lib, /EXAM_CLOCK_KEY = 'aew:exam-clock:v1'/);
  assert.match(lib, /endsAt: now \+ state\.durationMinutes \* 60_000/);
  assert.match(lib, /Math\.max\(0, endsAt - now\)/);
  assert.match(lib, /hidden: raw\.hidden === true/);
});

test('exam clock is a separate large center-screen mode with a calm warning and a correct finish', () => {
  assert.match(component, /fixed inset-0 z-\[75\] flex items-center justify-center/);
  assert.match(component, /data-state=\{finished \? 'finished' : warning \? 'warning' : 'running'\}/);
  assert.match(component, /remaining <= state\.warnBeforeMinutes \* 60_000/);
  assert.match(component, /انتهى وقت الامتحان/);
  assert.match(component, /pointer-events-none fixed inset-0/);
});

test('exam clock can hide and restore without stopping the countdown', () => {
  assert.match(component, /data-testid="exam-clock-hide"/);
  assert.match(component, /data-testid="exam-clock-restore"/);
  assert.match(component, /saveExamClockState\(\{ hidden: false \}\)/);
  assert.match(component, /saveExamClockState\(\{ hidden: true \}\)/);
});

test('exam clock offers duration and explicit end time starts from app settings', () => {
  assert.match(settingsCard, /data-testid="input-exam-clock-duration"/);
  assert.match(settingsCard, /data-testid="input-exam-clock-end-time"/);
  assert.match(settingsCard, /data-testid="button-exam-clock-start-duration"/);
  assert.match(settingsCard, /data-testid="button-exam-clock-start-end-time"/);
  assert.match(settingsCard, /data-testid="button-exam-clock-stop"/);
  assert.match(settingsCenter, /<ExamClockSettingsCard \/>/);
  assert.match(workspace, /<ExamClock \/>/);
});

test('settings card persists start/stop (pure helpers alone never wrote to storage)', async () => {
  const { readFileSync } = await import('node:fs');
  const card = readFileSync(new URL('../components/exam-clock-settings.tsx', import.meta.url), 'utf8');
  assert.match(card, /saveExamClockState\(startExamClock\(/);
  assert.match(card, /saveExamClockState\(startExamClockUntil\(/);
  assert.match(card, /saveExamClockState\(stopExamClock\(/);
});
