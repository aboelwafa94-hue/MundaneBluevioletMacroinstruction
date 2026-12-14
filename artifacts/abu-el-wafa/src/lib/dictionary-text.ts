export interface FreeDictEntry {
  id: string;
  source: string;
  sourceLanguage: 'ar' | 'en';
  meanings: string[];
  favorite: false;
  updatedAt: 0;
}

export interface FreeDictWordResult {
  id: string;
  source: string;
  sourceLanguage: 'ar' | 'en';
  meanings: string[];
  favorite: false;
  updatedAt: 0;
}

const ENTITY_MAP: Record<string, string> = {
  amp: '&',
  apos: "'",
  gt: '>',
  ldquo: '"',
  lsquo: "'",
  lt: '<',
  mdash: '—',
  nbsp: ' ',
  ndash: '–',
  quot: '"',
  rdquo: '"',
  rsquo: "'",
};

export function normalizeDictionaryTerm(value: string): string {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/[‐‑‒–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const hex = entity[1]?.toLowerCase() === 'x';
      const codePoint = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff) {
        try {
          return String.fromCodePoint(codePoint);
        } catch {
          return match;
        }
      }
      return match;
    }
    return ENTITY_MAP[entity.toLowerCase()] ?? match;
  });
}

export function parseFreeDictHtml(value: string): string[] {
  const plain = decodeHtmlEntities(value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:div|li|p|h[1-6])\s*>/gi, '\n')
    .replace(/<[^>]*>/g, ' '));
  const meanings: string[] = [];
  const seen = new Set<string>();
  for (const line of plain.split(/\n+/)) {
    const meaning = line.replace(/\s+/g, ' ').trim();
    if (!meaning) continue;
    const normalized = normalizeDictionaryTerm(meaning);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    meanings.push(meaning);
  }
  return meanings;
}

function isArabic(value: string): boolean {
  return /[\u0600-\u06ff]/u.test(value);
}

/**
 * Parse the uncompressed StarDict .idx and .dict data supplied by FreeDict.
 * The index uses UTF-8 NUL-terminated keys followed by two big-endian uint32 values.
 */
export function parseStarDict(indexBytes: Uint8Array, dictionaryBytes: Uint8Array): FreeDictEntry[] {
  const decoder = new TextDecoder('utf-8');
  const entries = new Map<string, FreeDictEntry>();
  let cursor = 0;

  while (cursor < indexBytes.length) {
    const wordEnd = indexBytes.indexOf(0, cursor);
    if (wordEnd < 0 || wordEnd + 9 > indexBytes.length) {
      throw new Error('ملف فهرس القاموس المحلي غير صالح');
    }
    const source = decoder.decode(indexBytes.subarray(cursor, wordEnd)).trim();
    const view = new DataView(indexBytes.buffer, indexBytes.byteOffset + wordEnd + 1, 8);
    const offset = view.getUint32(0, false);
    const length = view.getUint32(4, false);
    const end = offset + length;
    if (end > dictionaryBytes.length || !source) {
      throw new Error('بيانات القاموس المحلي غير مكتملة');
    }

    const meanings = parseFreeDictHtml(decoder.decode(dictionaryBytes.subarray(offset, end)));
    const normalizedSource = normalizeDictionaryTerm(source);
    if (meanings.length && normalizedSource) {
      const existing = entries.get(normalizedSource);
      if (existing) {
        const known = new Set(existing.meanings.map(normalizeDictionaryTerm));
        existing.meanings.push(...meanings.filter((meaning) => !known.has(normalizeDictionaryTerm(meaning))));
      } else {
        entries.set(normalizedSource, {
          id: `freedict:${encodeURIComponent(source)}`,
          source,
          sourceLanguage: isArabic(source) ? 'ar' : 'en',
          meanings,
          favorite: false,
          updatedAt: 0,
        });
      }
    }
    cursor = wordEnd + 9;
  }

  return [...entries.values()];
}

function createReverseResult(source: string, meaning: string, key: string): FreeDictWordResult {
  return {
    id: `freedict-reverse:${encodeURIComponent(key)}:${encodeURIComponent(meaning)}`,
    source: meaning,
    sourceLanguage: 'en',
    meanings: [source],
    favorite: false,
    updatedAt: 0,
  };
}

/** Search Arabic headwords and reverse-search their English meanings. */
export function searchFreeDict(entries: FreeDictEntry[], query: string, limit = 40): FreeDictWordResult[] {
  const normalizedQuery = normalizeDictionaryTerm(query);
  if (!normalizedQuery) return [];

  const arabicQuery = isArabic(query);
  const matches: Array<{ rank: number; entry: FreeDictWordResult }> = [];
  for (const entry of entries) {
    const source = normalizeDictionaryTerm(entry.source);
    if (arabicQuery) {
      if (entry.sourceLanguage !== 'ar' || !source.includes(normalizedQuery)) continue;
      const rank = source === normalizedQuery ? 0 : source.startsWith(normalizedQuery) ? 1 : 2;
      matches.push({ rank, entry });
      continue;
    }

    if (entry.sourceLanguage === 'en' && source.includes(normalizedQuery)) {
      matches.push({
        rank: source === normalizedQuery ? 0 : source.startsWith(normalizedQuery) ? 1 : 2,
        entry,
      });
    }
    for (const meaning of entry.meanings) {
      const normalizedMeaning = normalizeDictionaryTerm(meaning);
      if (!normalizedMeaning.includes(normalizedQuery)) continue;
      const rank = normalizedMeaning === normalizedQuery
        ? 1
        : normalizedMeaning.startsWith(normalizedQuery) ? 2 : 3;
      matches.push({ rank, entry: createReverseResult(entry.source, meaning, entry.source) });
    }
  }

  matches.sort((a, b) => a.rank - b.rank || a.entry.source.localeCompare(b.entry.source));
  const unique = new Map<string, FreeDictWordResult>();
  for (const result of matches) {
    const key = `${normalizeDictionaryTerm(result.entry.source)}|${result.entry.meanings.map(normalizeDictionaryTerm).join('|')}`;
    if (!unique.has(key)) unique.set(key, result.entry);
    if (unique.size >= limit) break;
  }
  return [...unique.values()];
}
