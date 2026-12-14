import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  DEFAULT_TRANSLATION_SITE_URL,
  validateTranslationSiteUrl,
} from './translation-site';

const readSource = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Google Translate is the safe default and custom HTTPS URLs are normalized', () => {
  assert.deepEqual(validateTranslationSiteUrl(DEFAULT_TRANSLATION_SITE_URL), {
    ok: true,
    url: 'https://translate.google.com/',
  });
  assert.deepEqual(validateTranslationSiteUrl('  https://www.deepl.com/translator  '), {
    ok: true,
    url: 'https://www.deepl.com/translator',
  });
});

test('translation URL rejects missing, malformed, insecure, and credential-bearing values', () => {
  assert.deepEqual(validateTranslationSiteUrl(''), { ok: false, error: 'required' });
  assert.deepEqual(validateTranslationSiteUrl('not a url'), { ok: false, error: 'invalid' });
  assert.deepEqual(validateTranslationSiteUrl('http://translate.example.com/'), { ok: false, error: 'https-only' });
  assert.deepEqual(validateTranslationSiteUrl('javascript:alert(1)'), { ok: false, error: 'https-only' });
  assert.deepEqual(validateTranslationSiteUrl('https://user:pass@example.com/'), { ok: false, error: 'credentials' });
});

test('translation URL rejects loopback, private, and local-only hosts', () => {
  for (const url of [
    'https://localhost/',
    'https://printer.local/',
    'https://nas.lan/',
    'https://printer.home.arpa/',
    'https://private.internal/',
    'https://192.168.1.25/',
    'https://10.0.0.2/',
    'https://172.20.1.4/',
    'https://100.64.0.1/',
    'https://[::1]/',
    'https://[2001:db8::1]/',
    'https://intranet/',
  ]) {
    assert.deepEqual(validateTranslationSiteUrl(url), { ok: false, error: 'private-host' }, url);
  }
});

test('settings save the chosen site locally and restore Google Translate', () => {
  const settings = readSource('../pages/settings-center.tsx');
  assert.match(settings, /id: 'ocr-translation'/);
  assert.match(settings, /data-testid="input-translator-site-url"/);
  assert.match(settings, /readJSON<unknown>\(TRANSLATION_SITE_URL_KEY, DEFAULT_TRANSLATION_SITE_URL\)/);
  assert.match(settings, /writeJSON\(TRANSLATION_SITE_URL_KEY, result\.url\)/);
  assert.match(settings, /data-testid="button-reset-translator-site-url"/);
  assert.match(settings, /case 'ocr-translation':\s*writeJSON\(TRANSLATION_SITE_URL_KEY, DEFAULT_TRANSLATION_SITE_URL\)/);
});

test('PDF translation validates and opens the saved URL without changing ChatGPT', () => {
  const workspace = readSource('../pages/workspace.tsx');
  const panel = readSource('../components/smart-ocr-translator-panel.tsx');
  const selection = readSource('../components/pdf-text-selection-layer.tsx');
  const launcher = readSource('./chatgpt-launcher.ts');

  assert.match(workspace, /validateTranslationSiteUrl\(configuredUrl\)/);
  assert.match(workspace, /openScientificBrowser\(destinationUrl, \{ focusedPanel: true \}\)/);
  assert.match(workspace, /window\.open\(destinationUrl, '_blank'\)/);
  assert.match(workspace, /await navigator\.clipboard\.writeText\(text\)/);
  assert.match(panel, /نسخ النص وفتح موقع الترجمة/);
  assert.match(selection, /t\('ترجمة', 'Translate'\)/);
  assert.match(launcher, /CHATGPT_OFFICIAL_URL/);
  assert.doesNotMatch(workspace, /translate\.google\.com/);
});
