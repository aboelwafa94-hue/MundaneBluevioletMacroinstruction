import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const nativeReader = readFileSync(fileURLToPath(new URL(
  '../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfReaderView.kt',
  import.meta.url,
)), 'utf8');

test('native shape conversion keeps the freehand stroke as the one-step undo value', () => {
  const commit = nativeReader.slice(
    nativeReader.indexOf('private fun commitStroke()'),
    nativeReader.indexOf('private fun cancelStroke()'),
  );
  assert.match(commit, /objects\.add\(stroke\)\s*emitUpsert\(pageIndex, stroke\)/);
  assert.match(
    commit,
    /objects\[strokeIndex\] = recognizedShape\s*rememberSmartShapeRestore\(stroke, recognizedShape, pageIndex\)\s*}\s*emitUpsert\(pageIndex, recognizedShape\)/,
  );

  const history = nativeReader.slice(
    nativeReader.indexOf('private fun emitUpsert(pageIndex: Int, annotation: JSONObject, trackHistory: Boolean)'),
    nativeReader.indexOf('private fun emitDelete'),
  );
  assert.match(history, /addHistory\(AnnotationEdit\(pageIndex, id, previous, saved\)\)/);
});

test('native annotations and the temporary preview use PDF page points', () => {
  assert.match(nativeReader, /pagePoint\(pageIndex, viewX, viewY\)/);
  assert.match(nativeReader, /recognizeNativePdfSmartShape\(flatPoints, smartShapeSensitivity\)/);
  assert.match(nativeReader, /visibleObjects\.add\(preview\)/);
});

test('recognized arrows and shape kinds keep their native geometry fields', () => {
  const conversion = nativeReader.slice(
    nativeReader.indexOf('private fun recognizedSmartShapeAnnotation'),
    nativeReader.indexOf('private fun cancelSmartShapeRecognition'),
  );
  assert.match(conversion, /"line", "arrow", "rect", "ellipse", "circle"/);
  assert.match(conversion, /recognized\.shapeKind\?\.let \{ shape\.put\("shapeKind", it\) \}/);
  assert.match(conversion, /if \(recognized\.chevronHead\) shape\.put\("chevronHead", true\)/);
  assert.match(conversion, /if \(recognized\.smooth\) shape\.put\("smooth", true\)/);
  assert.match(conversion, /if \(recognized\.cloud\) shape\.put\("cloud", true\)/);
  assert.match(conversion, /if \(recognized\.heart\) shape\.put\("heart", true\)/);
  assert.match(conversion, /recognized\.breaks\.isNotEmpty\(\)/);
  assert.match(conversion, /shape\.put\("breaks", JSONArray\(\)/);
});
