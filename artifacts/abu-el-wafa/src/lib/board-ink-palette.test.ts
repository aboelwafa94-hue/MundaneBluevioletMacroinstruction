import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { BOARD_INK_COLORS, INK_COLORS, INK_PALETTE } from './annotations';

const luminance = (hex: string) => {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('the original inks are untouched and the bright board inks are only added', () => {
  assert.deepEqual(INK_PALETTE.slice(0, INK_COLORS.length), INK_COLORS);
  assert.equal(INK_PALETTE.length, INK_COLORS.length + BOARD_INK_COLORS.length);
  assert.equal(new Set(INK_PALETTE).size, INK_PALETTE.length);
});

test('every bright board ink reads clearly on the black board (#0b111b)', () => {
  for (const color of BOARD_INK_COLORS) assert.ok(contrast(color, '#0b111b') >= 6, `${color} contrast`);
});

test('pen color pickers use the extended palette', () => {
  const source = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
  assert.equal(source.split('INK_PALETTE').length - 1, 4);
});
