import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PERFORMANCE_SETTINGS, PERFORMANCE_SETTINGS_EVENT, PERFORMANCE_SETTINGS_KEY,
  defaultPerformanceSettingsForRuntime,
  normalizePerformanceSettings, renderMaxDprForQuality,
} from './performance-settings';

test('performance settings default to economy rendering, neighbor pre-render on, and local frame timing', () => {
  assert.deepEqual(DEFAULT_PERFORMANCE_SETTINGS, {
    renderQuality: 'economy', renderNeighbors: true, frameTiming: true,
  });
  assert.deepEqual(normalizePerformanceSettings(undefined), DEFAULT_PERFORMANCE_SETTINGS);
  assert.deepEqual(normalizePerformanceSettings({}), DEFAULT_PERFORMANCE_SETTINGS);
});

test('Android defaults to balanced quality without changing web or Windows defaults', () => {
  const androidDefaults = defaultPerformanceSettingsForRuntime(true);
  const desktopDefaults = defaultPerformanceSettingsForRuntime(false);
  assert.equal(androidDefaults.renderQuality, 'balanced');
  assert.equal(desktopDefaults.renderQuality, 'economy');
  assert.equal(normalizePerformanceSettings({}, androidDefaults).renderQuality, 'balanced');
  assert.equal(normalizePerformanceSettings({ renderQuality: 'economy' }, androidDefaults).renderQuality, 'economy');
});

test('a stored neighbor-pre-render off choice survives normalization', () => {
  assert.equal(normalizePerformanceSettings({ renderNeighbors: false }).renderNeighbors, false);
  assert.equal(normalizePerformanceSettings({ renderNeighbors: 'no' }).renderNeighbors, true);
});

test('a stored balanced quality and frame timing survive normalization', () => {
  assert.deepEqual(
    normalizePerformanceSettings({ renderQuality: 'balanced', renderNeighbors: true, frameTiming: true, frameTimingSettingsVersion: 2 }),
    { renderQuality: 'balanced', renderNeighbors: true, frameTiming: true },
  );
});

test('a saved current-version frame-timing opt-out is preserved', () => {
  assert.equal(normalizePerformanceSettings({
    renderNeighbors: true, frameTiming: false, frameTimingSettingsVersion: 2,
  }).frameTiming, false);
  assert.equal(normalizePerformanceSettings({ renderNeighbors: true, frameTiming: false }).frameTiming, true);
});

test('unknown values fall back instead of leaking into the reader', () => {
  assert.deepEqual(
    normalizePerformanceSettings({ renderQuality: 'ultra', renderNeighbors: 'yes', frameTiming: 1, frameTimingSettingsVersion: 2 }),
    DEFAULT_PERFORMANCE_SETTINGS,
  );
});

test('one key and one event are shared by the settings page and the reader', () => {
  assert.equal(PERFORMANCE_SETTINGS_KEY, 'aew:performance');
  assert.equal(PERFORMANCE_SETTINGS_EVENT, 'aew:performance-settings');
});

test('render sharpness caps at the device ratio and the quality ceiling', () => {
  assert.equal(renderMaxDprForQuality('economy', 2.4), 1.5);
  assert.equal(renderMaxDprForQuality('balanced', 2.4), 2);
  assert.equal(renderMaxDprForQuality('balanced', 1), 1);
  assert.equal(renderMaxDprForQuality('balanced', 2.4, true), 2.4,
    'Android balanced quality may use the screen pixel ratio up to 2.5');
  assert.equal(renderMaxDprForQuality('balanced', 3, true), 2.5);
  assert.equal(renderMaxDprForQuality('balanced', 3, false), 2,
    'Windows and web keep the existing rendering ceiling');
  assert.equal(renderMaxDprForQuality('economy', 1.3), 1.3);
  assert.equal(renderMaxDprForQuality('balanced', Number.NaN), 1);
  assert.equal(renderMaxDprForQuality('balanced', 0), 1);
});
