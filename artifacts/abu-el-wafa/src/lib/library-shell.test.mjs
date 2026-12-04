import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

// The library is an app shell: the page itself never scrolls, the sidebar and the
// header column stay put, and only the document grid moves. A body scroll is what
// made the whole screen (sidebar included) travel with the finger.
test('the library shell owns the viewport instead of scrolling the page', async () => {
  const source = await readFile(new URL('../pages/library.tsx', import.meta.url), 'utf8');

  assert.match(source, /className="grain aew-app-wallpaper-surface h-\[100dvh\] overflow-hidden flex bg-background"/);
  assert.doesNotMatch(source, /min-h-\[100dvh\] flex bg-background/);

  // sidebar: a fixed column, not a sticky element inside a scrolling page
  assert.match(source, /bg-sidebar border-e border-sidebar-border h-full z-10/);
  assert.doesNotMatch(source, /sticky top-0 h-\[100dvh\]/);

  // main column clips, so nothing inside it can push the page
  assert.match(source, /className="library-main relative flex flex-1 flex-col min-w-0 min-h-0 h-full overflow-hidden z-\[2\]"/);

  // header and toolbar live above the scroller, the grid alone scrolls
  assert.match(source, /data-testid="library-header-shell"/);
  assert.match(source, /data-testid="library-content-scroll" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y"/);

  const headerShell = source.indexOf('data-testid="library-header-shell"');
  const scroller = source.indexOf('data-testid="library-content-scroll"');
  const header = source.indexOf('<header');
  assert.ok(header > headerShell && header < scroller, 'the page header sits in the fixed shell, above the scroller');

  const grid = source.indexOf('<LibraryGrid');
  assert.ok(grid > scroller, 'the document grid is inside the scroller');
});
