import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  DEFAULT_LIBRARY_DENSITY,
  LIBRARY_DENSITY_LAYOUTS,
  libraryGridStyle,
  normalizeLibraryDensity,
} from './library-display';

const librarySource = await readFile(new URL('../pages/library.tsx', import.meta.url), 'utf8');
const settingsSource = await readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');

test('library density defaults to medium and rejects unknown saved values', () => {
  assert.equal(DEFAULT_LIBRARY_DENSITY, 'medium');
  assert.equal(normalizeLibraryDensity(undefined), 'medium');
  assert.equal(normalizeLibraryDensity('extra-dense'), 'medium');
});

test('library density only accepts the three supported display modes', () => {
  assert.equal(normalizeLibraryDensity('large'), 'large');
  assert.equal(normalizeLibraryDensity('medium'), 'medium');
  assert.equal(normalizeLibraryDensity('compact'), 'compact');
});

test('medium cards are sized to allow six columns when the library has room', () => {
  const style = libraryGridStyle('medium');
  const columnsAtWidth = (width: number, density: keyof typeof LIBRARY_DENSITY_LAYOUTS) => {
    const { minCardWidth, columnGap } = LIBRARY_DENSITY_LAYOUTS[density];
    return Math.floor((width + columnGap) / (minCardWidth + columnGap));
  };
  assert.match(style.gridTemplateColumns, /auto-fill/);
  assert.match(style.gridTemplateColumns, /148px/);
  assert.equal(columnsAtWidth(968, 'medium'), 6);
  assert.equal(columnsAtWidth(968, 'large'), 4);
  assert.equal(columnsAtWidth(968, 'compact'), 8);
  assert.equal(columnsAtWidth(360, 'compact'), 3);
  assert.equal(LIBRARY_DENSITY_LAYOUTS.medium.columnGap, 14);
  assert.equal(LIBRARY_DENSITY_LAYOUTS.medium.rowGap, 20);
});

test('large and compact modes keep a distinct card size and spacing', () => {
  assert.ok(LIBRARY_DENSITY_LAYOUTS.large.minCardWidth > LIBRARY_DENSITY_LAYOUTS.medium.minCardWidth);
  assert.ok(LIBRARY_DENSITY_LAYOUTS.compact.minCardWidth < LIBRARY_DENSITY_LAYOUTS.medium.minCardWidth);
  assert.ok(LIBRARY_DENSITY_LAYOUTS.compact.columnGap < LIBRARY_DENSITY_LAYOUTS.medium.columnGap);
  assert.ok(LIBRARY_DENSITY_LAYOUTS.compact.rowGap < LIBRARY_DENSITY_LAYOUTS.medium.rowGap);
});

test('library cards keep cover proportions, full names, metadata, and drag behavior', () => {
  assert.match(librarySource, /aspect-\[3\/4\]/);
  assert.match(librarySource, /data-library-density=\{density\}/);
  assert.match(librarySource, /title=\{doc\.title\}/);
  assert.match(librarySource, /doc\.pageCount/);
  assert.match(librarySource, /formatBytes\(doc\.size\)/);
  assert.match(librarySource, /draggable=\{draggable\}/);
  assert.match(librarySource, /data-testid="library-document-grid"/);
});

test('library display setting offers all modes and persists beside existing sort preference', () => {
  assert.match(settingsSource, /testPrefix="library-density"/);
  assert.match(settingsSource, /value: 'large'/);
  assert.match(settingsSource, /value: 'medium'/);
  assert.match(settingsSource, /value: 'compact'/);
  assert.match(settingsSource, /density: libraryDensity/);
  assert.match(librarySource, /sort,\s*density: libraryDensity/);
});
