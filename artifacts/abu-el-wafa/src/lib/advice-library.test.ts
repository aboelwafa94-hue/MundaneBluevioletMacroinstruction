import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer, File } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import {
  ADVICE_HISTORY_KEY, ADVICE_LIBRARY_KEY, DEFAULT_ADVICE_DISPLAY_SETTINGS, chooseAdviceForDisplay, exportAdviceLibrary,
  importAdviceLibrary, readAdviceDisplaySettings, readAdviceLibrary, rememberAdviceForDisplay, saveAdviceDisplaySettings, saveAdviceLibrary, setAdviceFavorite, storeAdviceImage,
} from './advice-library';
import { clearAllData, exportLocalBackup, getBlob, importLocalBackup } from './db';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(String(key), String(value)); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
}

class TestFileReader {
  result: string | ArrayBuffer | null = null;
  error: DOMException | null = null;
  onload: ((event: ProgressEvent<FileReader>) => unknown) | null = null;
  onerror: ((event: ProgressEvent<FileReader>) => unknown) | null = null;
  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((buffer) => {
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buffer).toString('base64')}`;
      this.onload?.({ target: this } as unknown as ProgressEvent<FileReader>);
    }).catch((error: unknown) => {
      this.error = error instanceof DOMException ? error : new DOMException('Read failed');
      this.onerror?.({ target: this } as unknown as ProgressEvent<FileReader>);
    });
  }
}

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });
Object.defineProperty(globalThis, 'FileReader', { configurable: true, value: TestFileReader as unknown as typeof FileReader });

test('advice starter library persists, avoids recent repeats, and transfers its images', async () => {
  localStorage.clear();
  saveAdviceDisplaySettings({ ...DEFAULT_ADVICE_DISPLAY_SETTINGS, floatingButtonEnabled: true, floatingButtonPosition: { x: 1.4, y: -0.2 } });
  assert.deepEqual(readAdviceDisplaySettings().floatingButtonPosition, { x: 1, y: 0 }, 'floating position is clamped to the available screen area');
  const starter = readAdviceLibrary();
  assert.equal(starter.items.length, 50);
  assert.equal(new Set(starter.items.map((item) => item.category)).size, 10);
  setAdviceFavorite(starter.items[1].id, true);
  const favoritedStarter = readAdviceLibrary();
  saveAdviceLibrary({ ...favoritedStarter, items: favoritedStarter.items.map((item) => ({ ...item, enabled: false })) });
  assert.equal(readAdviceLibrary().items.length, 50, 're-reading should not recreate the starter list');
  assert.equal(readAdviceLibrary().items[1].favorite, true, 'favorites should persist with the library');

  const activeLibrary = readAdviceLibrary();
  saveAdviceLibrary({
    ...activeLibrary,
    items: activeLibrary.items.map((item, index) => ({ ...item, enabled: index < 2 })),
  });
  const originalRandom = Math.random;
  Math.random = () => 0;
  try {
    localStorage.removeItem(ADVICE_HISTORY_KEY);
    const first = await chooseAdviceForDisplay();
    const second = await chooseAdviceForDisplay();
    assert.ok(first && second);
    assert.notEqual(first.id, second.id, 'the last selected item should be excluded from the next choice');
    localStorage.removeItem(ADVICE_HISTORY_KEY);
    rememberAdviceForDisplay('starter-01');
    const afterManualPick = await chooseAdviceForDisplay();
    assert.notEqual(afterManualPick?.id, 'starter-01', 'manual selections should also be excluded from near-term random picks');
    localStorage.removeItem(ADVICE_HISTORY_KEY);
    const categoryPick = await chooseAdviceForDisplay(10, 'الاجتهاد');
    assert.equal(categoryPick?.category, 'الاجتهاد');
    assert.equal(await chooseAdviceForDisplay(10, 'النجاح'), null, 'disabled items must not be shown even when a category is requested');
  } finally {
    Math.random = originalRandom;
  }

  const file = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'sample.png', { type: 'image/png' });
  const image = await storeAdviceImage(file);
  const withImage = readAdviceLibrary();
  withImage.items.push({
    id: 'test-image-tip',
    title: 'نصيحة بصورة',
    text: 'نص تجريبي للتحقق من حفظ الصورة.',
    description: '',
    category: 'الاجتهاد',
    groupId: null,
    images: [image],
    enabled: true,
    favorite: false,
    order: withImage.items.length,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  saveAdviceLibrary(withImage);

  const adviceExport = await exportAdviceLibrary();
  const exportJson = JSON.parse(await adviceExport.text()) as { images: Array<{ id: string; data: string }> };
  assert.equal(exportJson.images.length, 1);
  assert.ok(exportJson.images[0].data.length > 0);
  await importAdviceLibrary(new File([adviceExport], 'advice.json', { type: 'application/json' }), 'replace');
  const restoredTip = readAdviceLibrary().items.find((item) => item.id === 'test-image-tip');
  assert.ok(restoredTip);
  assert.equal(readAdviceLibrary().items.find((item) => item.id === 'starter-02')?.favorite, true, 'favorite state must export and import');
  assert.notEqual(restoredTip.images[0].id, image.id, 'replace import should safely allocate new image IDs');
  assert.ok(await getBlob(restoredTip.images[0].id));

  const fullBackup = await exportLocalBackup();
  const backupJson = JSON.parse(await fullBackup.text()) as {
    preferences: Array<[string, string]>;
    blobs: Array<{ key: string; data: string }>;
  };
  assert.ok(backupJson.preferences.some(([key]) => key === ADVICE_LIBRARY_KEY));
  assert.ok(backupJson.blobs.some((blob) => blob.key === restoredTip.images[0].id));
  await importLocalBackup(new File([fullBackup], 'full-backup.json', { type: 'application/json' }));
  const afterFullRestore = readAdviceLibrary().items.find((item) => item.id === 'test-image-tip');
  assert.ok(afterFullRestore);
  assert.ok(await getBlob(afterFullRestore.images[0].id), 'the full local backup must retain advice images');
  await clearAllData();
  assert.ok(readAdviceLibrary().items.some((item) => item.id === 'test-image-tip'));
  assert.ok(await getBlob(afterFullRestore.images[0].id), 'clearing document library data must not orphan the separate advice library');
});

test('inspiration display settings clamp controls and migrate older saved records', () => {
  localStorage.setItem('aew:advice-settings:v1', JSON.stringify({
    startupNoticeDurationSeconds: 999,
    floatingButtonSize: 90,
    floatingButtonOpacity: 10,
    floatingButtonLongPressLabel: false,
    studentControlsAutoHide: false,
    studentControlsHideDelay: 5,
    presentationFontScale: 180,
  }));
  assert.deepEqual(readAdviceDisplaySettings(), {
    ...DEFAULT_ADVICE_DISPLAY_SETTINGS,
    floatingButtonSize: 64,
    floatingButtonOpacity: 25,
    floatingButtonLongPressLabel: false,
    studentControlsAutoHide: false,
    studentControlsHideDelay: 5,
    presentationFontScale: 160,
  });
  saveAdviceDisplaySettings({ ...DEFAULT_ADVICE_DISPLAY_SETTINGS, startupNoticeDurationSeconds: 60 });
  assert.equal(readAdviceDisplaySettings().startupNoticeDurationSeconds, 60);
  saveAdviceDisplaySettings({ ...DEFAULT_ADVICE_DISPLAY_SETTINGS, startupNoticeDurationSeconds: 0 });
  assert.equal(readAdviceDisplaySettings().startupNoticeDurationSeconds, 0);
  localStorage.setItem('aew:advice-settings:v1', JSON.stringify({ floatingButtonEnabled: true }));
  assert.deepEqual(readAdviceDisplaySettings(), { ...DEFAULT_ADVICE_DISPLAY_SETTINGS, floatingButtonEnabled: true });
});

test('temporary history storage failures do not prevent choosing advice to display', async () => {
  localStorage.clear();
  readAdviceLibrary();
  const originalSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = () => { throw new Error('temporary storage failure'); };

  try {
    const selected = await chooseAdviceForDisplay();
    assert.ok(selected);
  } finally {
    localStorage.setItem = originalSetItem;
  }
});

test('startup advice auto-hides on its configured schedule without timing the student presentation', async () => {
  const [notice, presentation, settings] = await Promise.all([
    readFile(new URL('../components/advice-startup-notice.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/advice-presentation-dialog.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8'),
  ]);

  assert.match(notice, /readAdviceDisplaySettings\(\)\.showOnStartup/);
  assert.doesNotMatch(notice, /sessionStorage|SESSION_NOTICE_KEY/);
  assert.match(notice, /}, 1200\)/);
  assert.match(notice, /attempts < 2/);
  assert.match(notice, /data-testid="startup-advice-notice"/);
  assert.match(notice, /startupNoticeDurationSeconds/);
  assert.match(notice, /window\.setTimeout\(\(\) => setVisible\(false\), durationSeconds \* 1000\)/);
  assert.match(notice, /return \(\) => window\.clearTimeout\(timer\)/);
  assert.match(notice, /onClick=\{\(\) => setPresentationOpen\(true\)\}/);
  assert.match(settings, /testId="select-advice-startup-duration"[\s\S]*?value: '90', label: t\('دقيقة و30 ثانية', '1 minute 30 seconds'\)/);
  assert.match(presentation, /data-testid="button-toggle-advice-fullscreen"/);
  assert.match(presentation, /setFullscreen\(\(value\) => !value\)/);
});
