import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  isSecondWorkspaceTabTap,
  isWorkspaceTabTap,
  isWorkspaceTabTapContact,
} from './workspace-tab-gestures.ts';

const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('workspace tab management accepts primary touch, TACT-like mouse, and Wacom pen-tip contact', () => {
  assert.equal(isWorkspaceTabTapContact({ pointerType: 'touch', button: 0, isPrimary: true }), true);
  assert.equal(isWorkspaceTabTapContact({ pointerType: 'mouse', button: 0, isPrimary: true }), true);
  assert.equal(isWorkspaceTabTapContact({ pointerType: 'pen', button: -1, buttons: 1, isPrimary: false }), true);
  assert.equal(isWorkspaceTabTapContact({ pointerType: 'touch', button: 0, isPrimary: false }), false);
  assert.equal(isWorkspaceTabTapContact({ pointerType: 'pen', button: 2, buttons: 2, isPrimary: true }), false);
});

test('a swipe or long press cannot become the second tab tap', () => {
  const tap = { startX: 40, startY: 20, endX: 47, endY: 24, elapsedMs: 180 };
  assert.equal(isWorkspaceTabTap(tap), true);
  assert.equal(isWorkspaceTabTap({ ...tap, endX: 65 }), false);
  assert.equal(isWorkspaceTabTap({ ...tap, elapsedMs: 700 }), false);
  assert.equal(isSecondWorkspaceTabTap({
    docId: 'a', selectedDocId: 'a', previousDocId: 'a', elapsedMs: 900,
  }), false);
});

test('the first tap keeps normal tab activation and only a second selected-tab tap opens management', () => {
  assert.match(workspace, /onClick=\{\(\) => activateTab\(docId\)\}/);
  assert.match(workspace, /onPointerDownCapture=\{beginWorkspaceTabPointer\}/);
  assert.match(workspace, /onPointerMoveCapture=\{moveWorkspaceTabPointer\}/);
  assert.match(workspace, /onPointerUpCapture=\{finishWorkspaceTabPointer\}/);
  assert.match(workspace, /onPointerCancelCapture=\{cancelWorkspaceTabPointer\}/);
  assert.match(workspace, /selectedDocId: mainTabId/);
  assert.match(workspace, /setTabManagementMenuDocId\(pointer\.docId\)/);
});

test('active tabs always expose a large touch target for management options', () => {
  assert.match(workspace, /selected && <DropdownMenu open=\{tabManagementMenuDocId === docId\}/);
  assert.match(workspace, /data-testid=\{`workspace-tab-manage-\$\{docId\}`\}/);
  assert.match(workspace, /grid size-10 shrink-0 touch-manipulation place-items-center/);
  assert.match(workspace, /Keep this file and close the others/);
  assert.match(workspace, /Split screen with another file/);
  assert.match(workspace, /Open this file as a floating window/);
  assert.match(workspace, /Close this file/);
});

test('compact workspace tabs keep lazy covers, horizontal touch scrolling, and accessible target sizes', () => {
  assert.match(workspace, /overflow-x-auto overscroll-x-contain touch-pan-x scrollbar-none/);
  assert.match(workspace, /doc\?\.thumbnail/);
  assert.match(workspace, /loading="lazy" decoding="async" draggable=\{false\}/);
  assert.match(workspace, /max-w-\[clamp\(6rem,11vw,10rem\)\]/);
  assert.match(workspace, /className="h-7 w-5 shrink-0 rounded-sm/);
  assert.match(workspace, /flex min-h-10 min-w-0 max-w-\[clamp/);
  assert.match(workspace, /grid size-10 shrink-0 touch-manipulation place-items-center/);
  assert.match(workspace, /workspace-tab-close-\$\{docId\}[\s\S]*?size-8 shrink-0 touch-manipulation/);
  assert.match(workspace, /role="tab" aria-selected=\{selected\} aria-label=.*workspace-tab-\$\{docId\}/);
});

test('closing other tabs flushes annotations and only updates open-tab layout', () => {
  const action = workspace.match(/const closeOtherDocuments = async \(keepDocId: string\) => \{([\s\S]*?)\n  \};\n  const splitTabWithDocument/)?.[1] ?? '';
  assert.match(action, /await flushWorkspacePanes\(\)/);
  assert.match(action, /openIds: \[keepDocId\]/);
  assert.match(action, /secondaryId: null/);
  assert.doesNotMatch(action, /deleteBlob|clearPdfAnnotations|clearPresentationAnnotations|deleteDocument/);
  const closeCurrent = workspace.match(/const closeTabFromManagement = async \(docId: string\) => \{([\s\S]*?)\n  \};\n  const splitTabWithDocument/)?.[1] ?? '';
  assert.match(closeCurrent, /await flushWorkspacePanes\(\)/);
  assert.match(closeCurrent, /closeDocument\(docId\)/);
  assert.doesNotMatch(closeCurrent, /deleteBlob|clearPdfAnnotations|clearPresentationAnnotations|deleteDocument/);
});

test('split chooser only offers already-open files and keeps the active file beside the choice', () => {
  assert.match(workspace, /layout\.openIds\.filter\(\(docId\) => docId !== tabDocumentChooser\?\.activeDocId\)/);
  const action = workspace.match(/const splitTabWithDocument = async \(activeDocId: string, otherDocId: string\) => \{([\s\S]*?)\n  \};\n  const closePane/)?.[1] ?? '';
  assert.match(action, /await flushWorkspacePanes\(\)/);
  assert.match(action, /primaryId: activeDocId/);
  assert.match(action, /secondaryId: otherDocId/);
  assert.match(action, /mode: 'split'/);
});

test('floating chooser keeps the selected file in a visible floating pane', () => {
  const action = workspace.match(/const floatTabWithDocument = async \(floatingDocId: string, mainDocId: string\) => \{([\s\S]*?)\n  \};\n  const closePane/)?.[1] ?? '';
  assert.match(workspace, /action: 'float', activeDocId: docId/);
  assert.match(action, /await flushWorkspacePanes\(\)/);
  assert.match(action, /primaryId: mainDocId/);
  assert.match(action, /secondaryId: floatingDocId/);
  assert.match(action, /mode: 'floating'/);
  assert.match(action, /activePane: 'secondary'/);
  assert.match(action, /floating: \{ \.\.\.current\.floating, hidden: false \}/);
});

test('the circuit-lab shortcut has its own close button without becoming a document tab', () => {
  assert.match(workspace, /WORKSPACE_CIRCUIT_LAB_SHORTCUT_DISMISSED_KEY = 'aew:workspace-circuit-lab-shortcut-dismissed'/);
  assert.match(workspace, /sessionStorage\.getItem\(WORKSPACE_CIRCUIT_LAB_SHORTCUT_DISMISSED_KEY\) !== '1'/);
  assert.match(workspace, /sessionStorage\.setItem\(WORKSPACE_CIRCUIT_LAB_SHORTCUT_DISMISSED_KEY, '1'\)/);
  assert.match(workspace, /data-testid="button-close-workspace-circuit-shortcut"[\s\S]*?onClick=\{dismissCircuitLabShortcut\}/);
  assert.match(workspace, /data-testid="button-workspace-open-circuit-simulator"[\s\S]*?navigate\(`\/circuit-simulator/);
});
