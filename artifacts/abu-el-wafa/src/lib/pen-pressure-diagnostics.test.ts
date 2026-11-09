import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mergeDevicePressureInputReport, mergePressureInputReport, normalizeDevicePressureInputReports,
  normalizePressureInputReports, pressureReportForInput,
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

test('capability observations do not erase an earlier real pressure range', () => {
  const pressure = pressureReportForInput('pen', [0.1, 0.9], 10);
  const withPressure = mergePressureInputReport({}, pressure);
  const hover = pressureReportForInput('pen', [], 11, { hoverObserved: true });
  const restored = normalizePressureInputReports(mergePressureInputReport(withPressure, hover));
  assert.equal(restored.pen?.status, 'variable');
  assert.equal(restored.pen?.min, 0.1);
  assert.equal(restored.pen?.max, 0.9);
  assert.equal(restored.pen?.hoverObserved, true);
});

test('pressure and capability reports stay isolated between selected device profiles', () => {
  const reports = mergeDevicePressureInputReport(
    {},
    'wacom',
    pressureReportForInput('pen', [0.2, 0.8], 20),
  );
  const next = mergeDevicePressureInputReport(
    reports,
    'tact',
    pressureReportForInput('mouse', [], 21, { hoverObserved: false }),
  );
  const restored = normalizeDevicePressureInputReports(JSON.parse(JSON.stringify(next)));
  assert.equal(restored.wacom?.pen?.status, 'variable');
  assert.equal(restored.tact?.mouse?.status, 'not-applicable');
  assert.equal(restored.tact?.pen, undefined);
});

test('legacy pointer reports remain visible as unassigned automatic-profile reports', () => {
  const reports = normalizeDevicePressureInputReports({}, { pen: { min: 0.1, max: 0.9, samples: 4 } });
  assert.equal(reports.auto?.pen?.status, 'variable');
  assert.equal(reports.wacom, undefined);
});
