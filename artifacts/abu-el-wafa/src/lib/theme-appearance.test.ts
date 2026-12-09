import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS, DEFAULT_STARTUP_PORTRAIT_OVERLAY,
  DEFAULT_THEME_SURFACE_COLORS, DEFAULT_WALLPAPER_ADJUSTMENTS, hexToHslChannels, hexToRgba,
  normalizeHexColor, normalizeThemeSurfaceColors, normalizeWallpaperAdjustments, readableForeground,
} from './theme-appearance';

test('theme color values normalize without changing the light and dark defaults', () => {
  assert.deepEqual(normalizeThemeSurfaceColors({ background: '#fff', surface: 'invalid' }, 'light'), {
    background: '#ffffff',
    surface: DEFAULT_THEME_SURFACE_COLORS.light.surface,
  });
  assert.equal(normalizeHexColor(' #ABC ', '#000000'), '#aabbcc');
  assert.equal(normalizeHexColor('url(image)', '#112233'), '#112233');
  assert.equal(hexToHslChannels('#ffffff'), '0 0% 100%');
  assert.equal(hexToHslChannels('#000000'), '0 0% 0%');
  assert.equal(readableForeground('#ffffff'), '#000000');
  assert.equal(readableForeground('#000000'), '#ffffff');
});

test('wallpaper adjustments clamp values and retain safe fit defaults', () => {
  assert.deepEqual(normalizeWallpaperAdjustments({
    fit: 'unknown', x: 120, y: -5, zoom: 300, opacity: -10, blur: 50, brightness: 10, overlayColor: 'rgb(0,0,0)',
  }, 'dark'), {
    ...DEFAULT_WALLPAPER_ADJUSTMENTS.dark,
    x: 100,
    y: 0,
    zoom: 250,
    opacity: 0,
    blur: 20,
    brightness: 40,
  });
  assert.equal(hexToRgba('#102030', 50), 'rgba(16, 32, 48, 0.5)');
});

test('startup portrait adjustments preserve the original fit and normalize every image control', () => {
  assert.equal(DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS.fit, 'contain');
  assert.equal(DEFAULT_STARTUP_PORTRAIT_OVERLAY, 0);
  assert.deepEqual(normalizeWallpaperAdjustments({
    ...DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS,
    fit: 'cover',
    x: 130,
    y: -10,
    zoom: 300,
    opacity: 55,
    blur: 30,
    brightness: 20,
    overlayColor: '#abc',
  }, 'dark'), {
    ...DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS,
    fit: 'cover',
    x: 100,
    y: 0,
    zoom: 250,
    opacity: 55,
    blur: 20,
    brightness: 40,
    overlayColor: '#aabbcc',
  });
});
