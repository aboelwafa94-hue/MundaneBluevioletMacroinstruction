import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PAGE_SETTINGS,
  isHorizontalPageScrollDisabled,
  pageSettingsKey,
  readDefaultPageSettings,
  readDocumentPageSettings,
  saveDefaultPageSettings,
  saveDocumentPageSettings,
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
