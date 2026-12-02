import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Behavioral tests for the long-press replay sample expansion in
// use-input-mode.ts. The helpers are module-private, so we extract the two
// pure function bodies from source (string-index based, robust to rewrites)
// and evaluate them with fake pointer events.
const src = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');

function extractFunction(name) {
  const start = src.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} must exist in use-input-mode.ts`);
  let depth = 0; let i = src.indexOf('{', start);
  const bodyStart = i;
  for (; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') { depth -= 1; if (depth === 0) break; }
  }
  assert.ok(depth === 0, `${name} braces must balance`);
  return src.slice(start, i + 1)
    .replace(/: PointerEventInit\[\]/g, '').replace(/: PointerEventInit/g, '').replace(/: PointerEvent\b/g, '');
}

const factory = new Function(
  `${extractFunction('pointerSnapshot')}\n${extractFunction('pointerMoveSnapshots')}\nreturn { pointerSnapshot, pointerMoveSnapshots };`,
);
const { pointerMoveSnapshots } = factory();

function fakePointer(fields) {
  return {
    pointerId: 7, pointerType: 'pen', isPrimary: true, width: 1, height: 1,
    tangentialPressure: 0, tiltX: 0, tiltY: 0, twist: 0, button: 0, buttons: 1,
    screenX: fields.clientX ?? 0, screenY: fields.clientY ?? 0,
    altKey: false, ctrlKey: false, shiftKey: false, metaKey: false, view: null,
    ...fields,
  };
}

test('replay expansion keeps sample order and per-point pressure', () => {
  const samples = [
    fakePointer({ clientX: 10, clientY: 20, pressure: 0.21 }),
    fakePointer({ clientX: 12, clientY: 24, pressure: 0.55 }),
    fakePointer({ clientX: 15, clientY: 30, pressure: 0.93 }),
  ];
  const outer = fakePointer({ clientX: 15, clientY: 30, pressure: 0.93 });
  outer.getCoalescedEvents = () => samples;
  const out = pointerMoveSnapshots(outer);
  assert.equal(out.length, 3, 'one synthetic move per hardware sample');
  assert.deepEqual(out.map((s) => s.pressure), [0.21, 0.55, 0.93], 'pressure of every sample retained, in order');
  assert.deepEqual(out.map((s) => [s.clientX, s.clientY]), [[10, 20], [12, 24], [15, 30]], 'coordinates kept in sample order');
  assert.ok(out.every((s) => s.pointerId === 7 && s.pointerType === 'pen'), 'identity fields preserved');
});

test('duplicate outer events do not collapse distinct samples', () => {
  // Two native moves whose coalesced lists share the terminal point: the
  // expansion must still emit every sample; cross-event dedupe is owned and
  // covered by orderAndDedupePointerSamples (pen-pointer-samples.test.ts).
  const s1 = [fakePointer({ clientX: 1, clientY: 1, pressure: 0.3 }), fakePointer({ clientX: 2, clientY: 2, pressure: 0.4 })];
  const s2 = [fakePointer({ clientX: 2, clientY: 2, pressure: 0.4 }), fakePointer({ clientX: 3, clientY: 3, pressure: 0.5 })];
  const e1 = fakePointer({ clientX: 2, clientY: 2, pressure: 0.4 }); e1.getCoalescedEvents = () => s1;
  const e2 = fakePointer({ clientX: 3, clientY: 3, pressure: 0.5 }); e2.getCoalescedEvents = () => s2;
  const out = [...pointerMoveSnapshots(e1), ...pointerMoveSnapshots(e2)];
  assert.equal(out.length, 4, 'both native events expand fully');
  assert.deepEqual(out.map((s) => s.pressure), [0.3, 0.4, 0.4, 0.5], 'no sample lost to overlap between events');
});

test('synthetic events without coalesced samples fall back to one snapshot', () => {
  const synthetic = fakePointer({ clientX: 5, clientY: 6, pressure: 0.5 });
  synthetic.getCoalescedEvents = () => [];
  const out = pointerMoveSnapshots(synthetic);
  assert.equal(out.length, 1);
  assert.equal(out[0].pressure, 0.5, 'fallback keeps the outer event pressure');
  const noCoalesced = fakePointer({ clientX: 5, clientY: 6, pressure: 0.5 });
  assert.equal(pointerMoveSnapshots(noCoalesced).length, 1, 'missing API still yields one snapshot');
});
