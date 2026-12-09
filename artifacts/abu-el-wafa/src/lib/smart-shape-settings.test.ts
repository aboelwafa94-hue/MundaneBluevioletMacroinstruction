import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_SMART_SHAPE_SETTINGS,
  loadSmartShapeSettings,
  normalizeSmartShapeSettings,
} from './smart-shape-settings';

test('smart shape settings default to a half-second conversion delay', () => {
  assert.deepEqual(DEFAULT_SMART_SHAPE_SETTINGS, { enabled: true, holdDelayMs: 500, sensitivity: 'balanced' });
  assert.deepEqual(normalizeSmartShapeSettings({ enabled: true }), { enabled: true, holdDelayMs: 500, sensitivity: 'balanced' });
});

test('smart shape recognition migrates old opt-in settings without losing delay or sensitivity', () => {
  assert.deepEqual(loadSmartShapeSettings(null, { enabled: false, holdDelayMs: 900, sensitivity: 'sensitive' }), {
    enabled: true,
    holdDelayMs: 900,
    sensitivity: 'sensitive',
  });
  assert.equal(loadSmartShapeSettings({ enabled: false }, { enabled: true }).enabled, false);
});

test('smart shape delay accepts immediate conversion and clamps invalid values', () => {
  assert.equal(normalizeSmartShapeSettings({ holdDelayMs: 0 }).holdDelayMs, 0);
  assert.equal(normalizeSmartShapeSettings({ holdDelayMs: 870 }).holdDelayMs, 870);
  assert.equal(normalizeSmartShapeSettings({ holdDelayMs: -20 }).holdDelayMs, 0);
  assert.equal(normalizeSmartShapeSettings({ holdDelayMs: 9000 }).holdDelayMs, 2000);
  assert.equal(normalizeSmartShapeSettings({ holdDelayMs: Number.NaN }).holdDelayMs, 500);
});

test('smart shape sensitivity is retained and invalid or older preferences become balanced', () => {
  assert.equal(normalizeSmartShapeSettings({ sensitivity: 'conservative' }).sensitivity, 'conservative');
  assert.equal(normalizeSmartShapeSettings({ sensitivity: 'sensitive' }).sensitivity, 'sensitive');
  assert.equal(normalizeSmartShapeSettings({ sensitivity: 'unknown' }).sensitivity, 'balanced');
  assert.equal(normalizeSmartShapeSettings({}).sensitivity, 'balanced');
});
