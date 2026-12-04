import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('whiteboard hydration effect does not depend on the state its own write rebuilds', () => {
  const effect = src.match(
    /\}, \[docId, initialView, layer, meta, pdf, sourceReferenceScopeId[^\]]*\]\);/,
  );
  assert.ok(effect, 'hydration effect dependency list not found');
  assert.doesNotMatch(
    effect[0],
    /whiteboardFileDefaults\b/,
    'hydration effect must not depend on whiteboardFileDefaults: it rebuilds that object, so the effect re-ran on every commit and kept the reader rendering forever',
  );
});

test('hydration reads the current whiteboard file defaults through a ref', () => {
  assert.match(
    src,
    /const whiteboardFileDefaultsRef = useRef\(whiteboardFileDefaults\);\s*\n\s*whiteboardFileDefaultsRef\.current = whiteboardFileDefaults;/,
    'the file defaults ref must be kept current on every render',
  );
  assert.match(
    src,
    /normalizeWhiteboardPageState\(saved, count, legacyPageNumbers, fallbackSizes, whiteboardFileDefaultsRef\.current\)/,
    'hydration must read whiteboardFileDefaultsRef.current',
  );
});
