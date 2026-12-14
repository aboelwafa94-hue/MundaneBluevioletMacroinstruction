import { parseStarDict, searchFreeDict, type FreeDictEntry } from '@/lib/dictionary-text';

type SearchRequest = { requestId: number; query: string };
type SearchResponse =
  | { requestId: number; type: 'results'; entries: ReturnType<typeof searchFreeDict> }
  | { requestId: number; type: 'error'; message: string };

let dictionaryPromise: Promise<FreeDictEntry[]> | null = null;

async function gunzip(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`تعذر تحميل ملف القاموس المحلي (${response.status})`);
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('فك ضغط القاموس المحلي غير مدعوم في هذا المتصفح');
  }
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function loadDictionary(): Promise<FreeDictEntry[]> {
  if (dictionaryPromise) return dictionaryPromise;
  const base = `${import.meta.env.BASE_URL}dictionaries/`;
  dictionaryPromise = Promise.all([
    gunzip(`${base}ara-eng.idx.gz`),
    gunzip(`${base}ara-eng.dict.dz`),
  ]).then(([indexBytes, dictionaryBytes]) => parseStarDict(indexBytes, dictionaryBytes))
    .catch((error) => {
      dictionaryPromise = null;
      throw error;
    });
  return dictionaryPromise;
}

self.addEventListener('message', (event: MessageEvent<SearchRequest>) => {
  const request = event.data;
  if (!request || typeof request.requestId !== 'number' || typeof request.query !== 'string') return;
  void loadDictionary()
    .then((entries) => {
      const response: SearchResponse = {
        requestId: request.requestId,
        type: 'results',
        entries: searchFreeDict(entries, request.query),
      };
      self.postMessage(response);
    })
    .catch((error: unknown) => {
      const response: SearchResponse = {
        requestId: request.requestId,
        type: 'error',
        message: error instanceof Error ? error.message : 'تعذر البحث في القاموس المحلي',
      };
      self.postMessage(response);
    });
});
