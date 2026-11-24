import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path) => readFileSync(resolve(projectRoot, path), 'utf8');

const settingsSurfaces = [
  'src/components/pen-settings-dialog.tsx',
  'src/components/handwriting-conversion-dialog.tsx',
  'src/components/sticker-library-dialog.tsx',
  'src/components/toolbar-settings-dialog.tsx',
  'src/components/scroll-settings-dialog.tsx',
  'src/components/whiteboard-settings-menu.tsx',
  'src/components/geometry-tools.tsx',
  'src/components/annotation-layer.tsx',
  'src/components/floating-toolbar.tsx',
  'src/components/calculator.tsx',
  'src/components/quick-control-center.tsx',
  'src/components/main-toolbar-customizer.tsx',
  'src/components/page-settings-panel.tsx',
  'src/components/shortcut-settings.tsx',
  'src/components/whiteboard-page-manager.tsx',
  'src/components/whiteboard-export-dialog.tsx',
  'src/components/pdf-annotation-export-dialog.tsx',
];

test('all current tool settings surfaces use the shared panel', () => {
  for (const path of settingsSurfaces) {
    const source = read(path);
    assert.match(source, /ToolSettingsPanel/, `${path} should use the shared settings panel`);
    if (path === 'src/components/sticker-library-dialog.tsx') {
      const outsideCategoryRail = source.replace(/<div ref=\{categoryScrollRef\}[\s\S]*?data-testid="sticker-category-rail">[\s\S]*?<\/div>/, '');
      assert.match(source, /overflow-x-auto overscroll-x-contain[\s\S]*?touch-action:pan-x[\s\S]*?data-testid="sticker-category-rail"/);
      assert.doesNotMatch(outsideCategoryRail, /overflow-x-(?:auto|scroll)/, `${path} may only scroll horizontally inside its category rail`);
    } else {
    assert.doesNotMatch(source, /overflow-x-(?:auto|scroll)/, `${path} must not expose horizontal panel scrolling`);
    }
  }
});

test('shared settings panel enforces vertical-only touch scrolling and contains gestures', () => {
  const component = read('src/components/tool-settings-panel.tsx');
  assert.match(component, /overflowX:\s*'hidden'/);
  assert.match(component, /overflowY:\s*'auto'/);
  assert.match(component, /overscrollBehavior:\s*'contain'/);
  assert.match(component, /touchAction:\s*'pan-y'/);
  assert.match(component, /event\.stopPropagation\(\)/);

  const styles = read('src/index.css');
  assert.match(styles, /\.tool-settings-panel\s*\{/);
  assert.match(styles, /overflow-x:\s*hidden\s*!important/);
  assert.match(styles, /overflow-y:\s*auto\s*!important/);
  assert.match(styles, /touch-action:\s*pan-y/);
  assert.match(styles, /overscroll-behavior:\s*contain/);
});

test('shared panel retains the important tool settings controls', () => {
  const requiredControls = [
    ['src/components/pen-settings-dialog.tsx', 'pen-settings-dialog'],
    ['src/components/handwriting-conversion-dialog.tsx', 'dialog-handwriting-review'],
    ['src/components/sticker-library-dialog.tsx', 'StickerLibraryDialog'],
    ['src/components/toolbar-settings-dialog.tsx', 'dialog-toolbar-settings'],
    ['src/components/scroll-settings-dialog.tsx', 'scroll-settings-dialog'],
    ['src/components/whiteboard-settings-menu.tsx', 'whiteboard-settings-menu'],
    ['src/components/geometry-tools.tsx', 'geometry-tools-panel'],
    ['src/components/annotation-layer.tsx', 'teacher-image-crop-controls'],
    ['src/components/annotation-layer.tsx', 'geometry-properties'],
    ['src/components/annotation-layer.tsx', 'multi-geometry-properties'],
    ['src/components/floating-toolbar.tsx', 'radial-tool-options'],
    ['src/components/calculator.tsx', 'calculator-settings-menu'],
    ['src/components/shortcut-settings.tsx', 'dialog-shortcut-settings'],
    ['src/components/whiteboard-page-manager.tsx', 'whiteboard-page-manager'],
    ['src/components/whiteboard-export-dialog.tsx', 'whiteboard-export-dialog'],
    ['src/components/pdf-annotation-export-dialog.tsx', 'pdf-annotation-export-dialog'],
  ];
  for (const [path, marker] of requiredControls) {
    assert.ok(read(path).includes(marker), `${marker} should remain available in ${path}`);
  }
});
