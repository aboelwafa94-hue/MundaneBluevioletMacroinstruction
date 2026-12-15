import { readArabTermSearch, readArabTermStatus } from '@/lib/arabterm';

type SearchRequest = { requestId: number; query: string };
type SearchResponse =
  | { requestId: number; type: 'results'; installed: boolean; entries: Awaited<ReturnType<typeof readArabTermSearch>> }
  | { requestId: number; type: 'error'; message: string };

self.addEventListener('message', (event: MessageEvent<SearchRequest>) => {
  const request = event.data;
  if (!request || typeof request.requestId !== 'number' || typeof request.query !== 'string') return;
  void readArabTermStatus()
    .then(async (status) => {
      const entries = status.installed ? await readArabTermSearch(request.query) : [];
      const response: SearchResponse = {
        requestId: request.requestId,
        type: 'results',
        installed: status.installed,
        entries,
      };
      self.postMessage(response);
    })
    .catch((error: unknown) => {
      const response: SearchResponse = {
        requestId: request.requestId,
        type: 'error',
        message: error instanceof Error ? error.message : 'تعذر البحث في فهرس ArabTerm المحلي',
      };
      self.postMessage(response);
    });
});
