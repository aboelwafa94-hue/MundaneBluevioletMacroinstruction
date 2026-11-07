import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mergePressureInputReport, normalizePressureInputReports, pressureReportForInput,
} from './pen-pressure-diagnostics';

test('pressure is supported only for variable pen events, never inferred from mouse or touch', () => {
  assert.equal(pressureReportForInput('pen', [0.15, 0.9], 1).status, 'variable');
  assert.equal(pressureReportForInput('pen', [0.5, 0.5], 2).status, 'not-variable');
  assert.equal(pressureReportForInput('mouse', [0, 0.5, 0], 3).status, 'not-applicable');
  assert.equal(pressureReportForInput('touch', [0.2, 0.8], 4).status, 'not-applicable');
});

test('input reports persist normalized pointer type and observed range', () => {
  const report = pressureReportForInput('mouse', [0, 0.5], 77);
  const saved = mergePressureInputReport({}, report);
  const restored = normalizePressureInputReports(JSON.parse(JSON.stringify(saved)));
  assert.equal(restored.mouse?.status, 'not-applicable');
  assert.equal(restored.mouse?.min, 0);
  assert.equal(restored.mouse?.max, 0.5);
  assert.equal(restored.mouse?.testedAt, 77);
  assert.deepEqual(normalizePressureInputReports({ pen: { min: 0, max: 1, samples: 9 } }).pen?.status, 'variable');
});
