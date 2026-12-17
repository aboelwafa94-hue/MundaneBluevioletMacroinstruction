import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PAGE_SETTINGS,
  isHorizontalPageScrollDisabled,
  normalizePageRotation,
  normalizePageSettings,
  pageRotationForPage,
  pageSettingsKey,
  readDefaultPageSettings,
  readDocumentPageSettings,
  rotateAllPageRotations,
  rotatedPageBounds,
  saveDefaultPageSettings,
  saveDocumentPageSettings,
  withPageRotation,
} from './page-settings';
import type { PageSettings } from './page-settings';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
}

test('Page Settings persist separately per document and unsupported spread direction is explained and normalized', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });
  try {
    const requested: PageSettings = {
      ...DEFAULT_PAGE_SETTINGS,
      scrollDirection: 'horizontal',
      turnMode: 'spread',
      rotation: 90,
      dragResistance: 35,
    };
    assert.equal(isHorizontalPageScrollDisabled(requested.turnMode), true);
    saveDocumentPageSettings('pptx-one', requested);
    const loaded = readDocumentPageSettings('pptx-one');
    assert.equal(loaded.scrollDirection, 'vertical');
    assert.equal(loaded.turnMode, 'spread');
    assert.equal(loaded.rotation, 90);
    assert.equal(loaded.dragResistance, 35);
    assert.equal(localStorage.getItem(pageSettingsKey('pptx-one')) !== null, true);

    saveDocumentPageSettings('pdf-two', { ...DEFAULT_PAGE_SETTINGS, scrollDirection: 'horizontal' });
    assert.equal(readDocumentPageSettings('pdf-two').scrollDirection, 'horizontal');
    assert.equal(readDefaultPageSettings().scrollDirection, 'auto');

    saveDefaultPageSettings({
      ...DEFAULT_PAGE_SETTINGS,
      fitMode: 'page',
      scrollDirection: 'horizontal',
      turnMode: 'single',
    });
    assert.equal(readDefaultPageSettings().fitMode, 'page');
    assert.equal(readDefaultPageSettings().scrollDirection, 'horizontal');
    assert.equal(readDefaultPageSettings().turnMode, 'single');
    assert.equal(readDocumentPageSettings('new-doc').fitMode, 'page');
    assert.equal(readDocumentPageSettings('new-doc').scrollDirection, 'horizontal');
    assert.equal(readDocumentPageSettings('new-doc').turnMode, 'single');
    assert.equal(readDocumentPageSettings('pptx-one').fitMode, 'width');
    assert.equal(readDocumentPageSettings('pptx-one').scrollDirection, 'vertical');
    assert.equal(isHorizontalPageScrollDisabled('continuous'), false);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('custom rotation is normalized and layout bounds keep the full rotated page visible', () => {
  assert.equal(normalizePageRotation(70), 70);
  assert.equal(normalizePageRotation(-90), 270);
  assert.equal(normalizePageRotation(450), 90);
  assert.equal(normalizePageSettings({ rotation: '80.5' }).rotation, 80.5);
  assert.deepEqual(rotatedPageBounds(100, 200, 0), { w: 100, h: 200 });
  const quarterTurn = rotatedPageBounds(100, 200, 90);
  assert.ok(Math.abs(quarterTurn.w - 200) < 1e-9);
  assert.ok(Math.abs(quarterTurn.h - 100) < 1e-9);
  const bounds = rotatedPageBounds(100, 200, 70);
  assert.ok(bounds.w > 200 && bounds.h > 100);
  assert.ok(Math.abs(bounds.w - (100 * Math.cos(70 * Math.PI / 180) + 200 * Math.sin(70 * Math.PI / 180))) < 1e-9);
});

test('Android PDF book mode is stored separately without changing the platform-neutral turn mode', () => {
  const bookMode = normalizePageSettings({
    ...DEFAULT_PAGE_SETTINGS,
    turnMode: 'spread',
    androidPdfBookMode: true,
  });
  assert.equal(bookMode.androidPdfBookMode, true);
  assert.equal(bookMode.turnMode, 'spread');
  assert.equal(normalizePageSettings({ turnMode: 'page' }).androidPdfBookMode, false);
});

test('page rotation stays independent on tap and long rotation advances every page by the same delta', () => {
  const pageOne = withPageRotation(DEFAULT_PAGE_SETTINGS, 1, 90);
  const pageTwo = withPageRotation(pageOne, 2, 180);
  assert.equal(pageRotationForPage(pageTwo, 1), 90);
  assert.equal(pageRotationForPage(pageTwo, 2), 180);
  assert.equal(pageRotationForPage(pageTwo, 3), 0);

  const allRight = rotateAllPageRotations(pageTwo, 3, 90);
  assert.equal(pageRotationForPage(allRight, 1), 180);
  assert.equal(pageRotationForPage(allRight, 2), 270);
  assert.equal(pageRotationForPage(allRight, 3), 90);
  assert.equal(allRight.rotation, 90);

  const allLeft = rotateAllPageRotations(allRight, 3, -90);
  assert.equal(pageRotationForPage(allLeft, 1), 90);
  assert.equal(pageRotationForPage(allLeft, 2), 180);
  assert.equal(pageRotationForPage(allLeft, 3), 0);
});

test('per-page rotation overrides survive document reload but never become defaults for new files', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });
  try {
    const settings = withPageRotation(DEFAULT_PAGE_SETTINGS, 4, 270);
    saveDocumentPageSettings('rotated-doc', settings);
    assert.equal(pageRotationForPage(readDocumentPageSettings('rotated-doc'), 4), 270);
    saveDefaultPageSettings(settings);
    assert.deepEqual(readDefaultPageSettings().rotationByPage, {});
    assert.equal(pageRotationForPage(readDocumentPageSettings('another-doc'), 4), 0);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
