import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const workspaceUrl = new URL('../pages/workspace.tsx', import.meta.url);
const scrubberUrl = new URL('../components/pdf-page-scrubber.tsx', import.meta.url);

test('pptx fullscreen reuses the PDF page scrubber as a slide scrubber', async () => {
  const [workspace, scrubber] = await Promise.all([
    readFile(workspaceUrl, 'utf8'),
    readFile(scrubberUrl, 'utf8'),
  ]);

  assert.match(workspace, /const pdfPageScrubberEnabled = meta\?\.kind === 'pdf' && layer === 'page' && pageCount > 1;/);
  assert.match(
    workspace,
    /const pptxSlideScrubberEnabled = meta\?\.kind === 'pptx' && layer === 'page' && pageCount > 1;/,
    'The slide scrubber is fullscreen only, so windowed PPTX keeps its toolbar page input',
  );
  assert.match(workspace, /const pageScrubberEnabled = pdfPageScrubberEnabled \|\| pptxSlideScrubberEnabled;/);
  assert.match(workspace, /const pageScrubberVisible = pdfPageScrubberEnabled\s*\|\|\s*\(pptxSlideScrubberEnabled && layout\?\.horizontal\);/,
    'PDF keeps its page scrubber in vertical mode while PPTX remains limited to horizontal mode');
  assert.match(workspace, /\{pageScrubberVisible && \(\s*<PdfPageScrubber/);
  assert.match(workspace, /revealOnPageChange=\{!pptxSlideScrubberEnabled\}/);
  assert.match(scrubber, /revealOnPageChange\?: boolean;/);
  assert.match(scrubber, /revealOnPageChange = true,/);
  assert.match(scrubber, /if \(revealOnPageChange\) revealTemporarily\(\);/);

  // Same placement as the PDF rail; the right-edge slide arrow moves in instead.
  assert.match(workspace, /rightOffset=\{0\}/);
  assert.match(workspace, /Slide scrubber: slide \$\{currentPage\} of \$\{totalPages\}/);
  assert.match(workspace, /مقبض الشرائح/);

  // The page-number editor opens inside the scrubber, next to the thumb.
  assert.match(scrubber, /const handleClick = \(\) => \{[\s\S]*?openPageInput\(\);/);
  assert.match(scrubber, /data-testid="input-pdf-scrubber-page"/);
  assert.doesNotMatch(workspace, /onRequestPageInput=/);
});

test('PDF page count stays separate when the vertical scrubber is hidden', async () => {
  const workspace = await readFile(workspaceUrl, 'utf8');
  assert.match(workspace, /const compactPageControls = pageScrubberEnabled \|\| !isFs;/);
  assert.match(workspace, /const persistentPdfPageCounter = meta\?\.kind === 'pdf' && layer === 'page';/);
  assert.match(
    workspace,
    /\(fullscreenPageControlsShowNumber && \(!pageScrubberEnabled \|\| fullscreenCounterEditing\)\) \|\| persistentPdfPageCounter/,
    'PDF page count stays visible outside the edge scrubber',
  );
  assert.match(workspace, /!isFs && !persistentPdfPageCounter && !pdfPageScrubberEnabled/);
  const gatedCounter = workspace.match(/!pageScrubberEnabled \|\| fullscreenCounterEditing/g) ?? [];
  assert.equal(gatedCounter.length, 1, 'Non-PDF counters retain their existing scrubber behavior');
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

test('PPTX scrubber sits flush at the edge like PDF and the right slide arrow also sits against the edge, partly tucked', async () => {
  const workspace = await readFile(workspaceUrl, 'utf8');
  assert.doesNotMatch(workspace, /rightOffset=\{pptxSlideScrubberEnabled/);
  assert.match(workspace, /button-pptx-previous-slide-edge"[\s\S]*?translate-x-3/);
});
