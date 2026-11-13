import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAppLanguage, localizeText, normalizeAppLanguage } from './app-language';

test('language selection is validated and translations return one primary language', () => {
  assert.equal(normalizeAppLanguage('en'), 'en');
  assert.equal(normalizeAppLanguage('ar'), 'ar');
  assert.equal(normalizeAppLanguage('unknown'), 'ar');
  assert.equal(localizeText('حفظ', 'Save', 'ar'), 'حفظ');
  assert.equal(localizeText('حفظ', 'Save', 'ar', true), 'حفظ · Save');
  assert.equal(localizeText('حفظ', 'Save', 'en', true), 'Save');
});

test('language sets document language and reading direction', () => {
  const root = { lang: '', dir: '', dataset: {} } as HTMLElement;
  applyAppLanguage(root, 'en');
  assert.equal(root.lang, 'en');
  assert.equal(root.dir, 'ltr');
  assert.equal(root.dataset.appLanguage, 'en');
  applyAppLanguage(root, 'ar');
  assert.equal(root.lang, 'ar');
  assert.equal(root.dir, 'rtl');
});
