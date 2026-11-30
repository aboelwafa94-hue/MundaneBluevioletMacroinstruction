import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const workspaceUrl = new URL('../pages/workspace.tsx', import.meta.url);
const scrubberUrl = new URL('../components/pdf-page-scrubber.tsx', import.meta.url);

test('pptx fullscreen reuses the PDF page scrubber as a slide scrubber', async () => {
  const workspace = await readFile(workspaceUrl, 'utf8');

  assert.match(workspace, /const pdfPageScrubberEnabled = meta\?\.kind === 'pdf' && layer === 'page' && pageCount > 1;/);
  assert.match(
    workspace,
    /const pptxSlideScrubberEnabled = meta\?\.kind === 'pptx' && layer === 'page' && isFs && pageCount > 1;/,
    'The slide scrubber is fullscreen only, so windowed PPTX keeps its toolbar page input',
  );
  assert.match(workspace, /const pageScrubberEnabled = pdfPageScrubberEnabled \|\| pptxSlideScrubberEnabled;/);
  assert.match(workspace, /\{pageScrubberEnabled && \(\s*<PdfPageScrubber/);

  // Same placement as the PDF rail; the right-edge slide arrow moves in instead.
  assert.match(workspace, /rightOffset=\{0\}/);
  assert.match(workspace, /Slide scrubber: slide \$\{currentPage\} of \$\{totalPages\}/);
  assert.match(workspace, /مقبض الشرائح/);

  // Activating the thumb opens the fullscreen page counter for both document kinds.
  assert.match(workspace, /onRequestPageInput=\{\(requestedPage\) => \{\s*if \(isPdfFullscreen \|\| isFullscreenPptx\) \{/);
  assert.match(workspace, /setFullscreenCounterEditing\(true\);\s*setFullscreenPageControlsLevel\(2\);/);
});

test('the scrubber keeps the page number in the rail for both kinds', async () => {
  const workspace = await readFile(workspaceUrl, 'utf8');
  assert.match(workspace, /const compactPageControls = pageScrubberEnabled \|\| !isFs;/);
  const gatedCounter = workspace.match(/!pageScrubberEnabled \|\| fullscreenCounterEditing/g) ?? [];
  assert.equal(gatedCounter.length, 2, 'Both the divider and the page number defer to the scrubber');
  assert.doesNotMatch(workspace, /!pdfPageScrubberEnabled \|\| fullscreenCounterEditing/);
});

test('the scrubber accepts a right offset without changing its own geometry', async () => {
  const scrubber = await readFile(scrubberUrl, 'utf8');
  assert.match(scrubber, /rightOffset\?: number;/);
  assert.match(scrubber, /rightOffset = 0,/);
  assert.match(scrubber, /right: measuredInsets\.right \+ Math\.max\(0, rightOffset\),/);
  // The offset must not leak into the measured insets the component publishes.
  assert.match(scrubber, /data-inset-right=\{measuredInsets\.right\}/);
});

test('PPTX scrubber sits flush at the edge like PDF and the right slide arrow moves in to clear it', async () => {
  const workspace = await readFile(workspaceUrl, 'utf8');
  assert.doesNotMatch(workspace, /rightOffset=\{pptxSlideScrubberEnabled/);
  assert.match(workspace, /button-pptx-previous-slide-edge"[\s\S]*?\$\{pptxSlideScrubberEnabled \? 'mr-14' : ''\}/);
});
