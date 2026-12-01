import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PERFORMANCE_SETTINGS, PERFORMANCE_SETTINGS_EVENT, PERFORMANCE_SETTINGS_KEY,
  normalizePerformanceSettings,
} from './performance-settings';

test('performance settings default to economy rendering with frame timing off', () => {
  assert.deepEqual(DEFAULT_PERFORMANCE_SETTINGS, {
    renderQuality: 'economy', renderNeighbors: false, frameTiming: false,
  });
  assert.deepEqual(normalizePerformanceSettings(undefined), DEFAULT_PERFORMANCE_SETTINGS);
  assert.deepEqual(normalizePerformanceSettings({}), DEFAULT_PERFORMANCE_SETTINGS);
});

test('a stored balanced quality and frame timing survive normalization', () => {
  assert.deepEqual(
    normalizePerformanceSettings({ renderQuality: 'balanced', renderNeighbors: true, frameTiming: true }),
    { renderQuality: 'balanced', renderNeighbors: true, frameTiming: true },
  );
});

test('unknown values fall back instead of leaking into the reader', () => {
  assert.deepEqual(
    normalizePerformanceSettings({ renderQuality: 'ultra', renderNeighbors: 'yes', frameTiming: 1 }),
    DEFAULT_PERFORMANCE_SETTINGS,
  );
});

test('one key and one event are shared by the settings page and the reader', () => {
  assert.equal(PERFORMANCE_SETTINGS_KEY, 'aew:performance');
  assert.equal(PERFORMANCE_SETTINGS_EVENT, 'aew:performance-settings');
});
