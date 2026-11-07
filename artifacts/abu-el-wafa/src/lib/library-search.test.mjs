import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesLibrarySearch } from './library-search.ts';

test('library search matches file names and nested folder paths', () => {
  assert.equal(matchesLibrarySearch('امتحان علوم', 'الصف الثالث / أحياء', 'علوم'), true);
  assert.equal(matchesLibrarySearch('درس الخلية', 'علوم / أحياء', 'احياء'), true);
  assert.equal(matchesLibrarySearch('Lesson 4', 'Biology / Grade 3', 'biology'), true);
  assert.equal(matchesLibrarySearch('Lesson 4', 'Biology / Grade 3', 'physics'), false);
});

test('library search normalizes Arabic letter forms and diacritics', () => {
  assert.equal(matchesLibrarySearch('إِنْشَاء', '', 'انشاء'), true);
  assert.equal(matchesLibrarySearch('مدرسة', '', 'مدرسه'), true);
  assert.equal(matchesLibrarySearch('فتى', '', 'فتي'), true);
  assert.equal(matchesLibrarySearch('أي ملف', '', '   '), true);
});
