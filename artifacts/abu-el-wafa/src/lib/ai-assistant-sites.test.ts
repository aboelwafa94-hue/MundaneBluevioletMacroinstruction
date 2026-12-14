import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AI_ASSISTANT_SETTINGS_KEY,
  DEFAULT_AI_ASSISTANT_SITES,
  enabledAiAssistantSites,
  normalizeAiAssistantSettings,
  readAiAssistantSettings,
  validateAiAssistantUrl,
  writeAiAssistantSettings,
} from './ai-assistant-sites';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

test('assistant defaults provide the three providers with ChatGPT as primary', () => {
  const settings = normalizeAiAssistantSettings(null);
  assert.deepEqual(settings.sites.map((site) => site.id), ['chatgpt', 'gemini', 'claude']);
  assert.equal(settings.sites.every((site) => site.enabled), true);
  assert.equal(settings.defaultSiteId, 'chatgpt');
  assert.equal(enabledAiAssistantSites(settings)[0].id, 'chatgpt');
});

test('assistant site URLs require safe public HTTPS addresses', () => {
  assert.deepEqual(validateAiAssistantUrl(' https://example.com/path '), {
    ok: true,
    url: 'https://example.com/path',
  });
  for (const url of [
    '',
    'not-a-url',
    'http://example.com/',
    'https://user:pass@example.com/',
    'https://localhost/',
    'https://nas.local/',
    'https://printer.lan/',
    'https://192.168.1.2/',
    'https://[::1]/',
  ]) {
    assert.equal(validateAiAssistantUrl(url).ok, false, url);
  }
});

test('assistant settings are normalized and persisted locally', () => {
  const storage = memoryStorage();
  const settings = {
    sites: [
      ...DEFAULT_AI_ASSISTANT_SITES.map((site) => ({ ...site, enabled: site.id !== 'gemini' })),
      { id: 'custom-school', name: 'School AI', url: 'https://example.edu/assistant', icon: 'custom', enabled: true, builtIn: false },
      { id: 'custom-private', name: 'Private', url: 'http://192.168.1.1/', icon: 'custom', enabled: true, builtIn: false },
    ],
    defaultSiteId: 'custom-school',
  };
  const saved = writeAiAssistantSettings(settings, storage);
  const loaded = readAiAssistantSettings(storage);

  assert.equal(storage.getItem(AI_ASSISTANT_SETTINGS_KEY) !== null, true);
  assert.deepEqual(loaded, saved);
  assert.equal(loaded.sites.find((site) => site.id === 'gemini')?.enabled, false);
  assert.equal(loaded.sites.some((site) => site.id === 'custom-private'), false);
  assert.equal(enabledAiAssistantSites(loaded)[0].id, 'custom-school');
});

test('at least one safe assistant remains enabled after corrupt settings', () => {
  const settings = normalizeAiAssistantSettings({
    sites: DEFAULT_AI_ASSISTANT_SITES.map((site) => ({ ...site, enabled: false })),
    defaultSiteId: 'claude',
  });
  assert.equal(settings.sites.some((site) => site.enabled), true);
  assert.equal(settings.defaultSiteId, settings.sites.find((site) => site.enabled)?.id);
});
