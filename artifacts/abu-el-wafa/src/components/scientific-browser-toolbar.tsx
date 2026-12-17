import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { ArrowLeft, ArrowRight, Home, Minimize2, Plus, RotateCw, Search, X } from 'lucide-react';
import {
  SCIENTIFIC_BROWSER_HOME_URL,
  SCIENTIFIC_BROWSER_MAX_TABS,
  SCIENTIFIC_BROWSER_QUICK_SITES,
  activateBrowserTab,
  browserTabTitle,
  closeBrowserTab,
  emptyBrowserTabsState,
  patchBrowserTab,
  registerBrowserTab,
  resolveBrowserInput,
  type BrowserTabsState,
} from '@/lib/scientific-browser';

type TabEventPayload = { id: string; url: string; title?: string | null; loading?: boolean | null };
type SnapshotPayload = { tabs: TabEventPayload[]; active: string | null; focusedPanel?: boolean; assistantPanel?: boolean };
type PresentationEvent = { focusedPanel: boolean; assistantPanel?: boolean };
type DownloadRequest = { url: string; fileName: string; tab: string };
type Notice = { kind: 'info' | 'error'; text: string };

const REJECT_TEXT: Record<string, string> = {
  'unsupported-type': 'الملف ده مش GLB أو glTF، فاتلغى.',
  size: 'حجم الملف أكبر من المسموح أو فاضي، فاتلغى.',
  failed: 'فشل التنزيل.',
};

/** Local toolbar of the Scientific Browser window. The web pages themselves are separate native webviews below it. */
export function ScientificBrowserToolbar() {
  const [tabs, setTabs] = useState<BrowserTabsState>(emptyBrowserTabsState);
  const [focusedPanel, setFocusedPanel] = useState(false);
  const [assistantPanel, setAssistantPanel] = useState(false);
  const [address, setAddress] = useState('');
  const [editing, setEditing] = useState(false);
  const [request, setRequest] = useState<DownloadRequest | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const editingRef = useRef(false);
  editingRef.current = editing;

  const active = useMemo(() => tabs.tabs.find((tab) => tab.id === tabs.activeId) ?? null, [tabs]);

  useEffect(() => {
    if (!editing) setAddress(active?.url ?? '');
  }, [active?.id, active?.url, editing]);

  useEffect(() => {
    let disposed = false;
    const unlisten: UnlistenFn[] = [];
    const add = async (name: string, handler: (payload: never) => void) => {
      const off = await listen(name, (event) => handler(event.payload as never));
      if (disposed) off();
      else unlisten.push(off);
    };
    void (async () => {
      try {
      await add('sci-browser-tab-opened', (p: TabEventPayload) => setTabs((s) => registerBrowserTab(s, p.id, p.url)));
      await add('sci-browser-presentation', (p: PresentationEvent) => {
        setFocusedPanel(p.focusedPanel === true);
        setAssistantPanel(p.assistantPanel === true);
      });
      await add('sci-browser-tab-updated', (p: TabEventPayload) =>
        setTabs((s) => patchBrowserTab(s, p.id, {
          ...(p.url ? { url: p.url } : {}),
          ...(p.title ? { title: p.title } : {}),
          ...(p.loading === null || p.loading === undefined ? {} : { loading: p.loading }),
        })),
      );
      await add('sci-browser-download-request', (p: DownloadRequest) => setRequest(p));
      await add('sci-browser-download-rejected', (p: { fileName: string; reason: string }) =>
        setNotice({ kind: 'error', text: REJECT_TEXT[p.reason] ?? 'تم رفض التنزيل.' }),
      );
      await add('sci-browser-download-finished', (p: { fileName: string }) => {
        try { new BroadcastChannel('aew-3d-models').postMessage({ type: 'staged', fileName: p.fileName }); } catch { /* the library checks again when it gets focus */ }
        setNotice({ kind: 'info', text: `تم تنزيل ${p.fileName}. افتح صفحة المجسمات ثلاثية الأبعاد في التطبيق عشان تستورده.` });
      });
      try {
        const snapshot = await invoke<SnapshotPayload>('browser_snapshot');
        if (disposed) return;
        setFocusedPanel(snapshot.focusedPanel === true);
        setAssistantPanel(snapshot.assistantPanel === true);
        setTabs((s) => {
          let next = s;
          for (const tab of snapshot.tabs) next = registerBrowserTab(next, tab.id, tab.url, false);
          return snapshot.active ? activateBrowserTab(next, snapshot.active) : next;
        });
      } catch {
        // The window is closing; nothing to show.
      }
      } catch {
        // Not running inside the desktop app (no native bridge); the toolbar stays empty.
      }
    })();
    return () => {
      disposed = true;
      unlisten.forEach((off) => off());
    };
  }, []);

  const run = useCallback(async (command: string, args?: Record<string, unknown>) => {
    try {
      await invoke(command, args);
    } catch (error) {
      setNotice({ kind: 'error', text: error === 'too-many-tabs' ? 'وصلت للحد الأقصى من التبويبات.' : error === 'blocked-url' ? 'العنوان ده مش مسموح.' : 'تعذر تنفيذ الأمر.' });
    }
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = resolveBrowserInput(address);
    if (!result.ok) {
      setNotice({ kind: 'error', text: result.reason === 'empty' ? 'اكتب عنوان أو كلمة بحث.' : 'العنوان ده مش مسموح، المسموح مواقع http وhttps العامة بس.' });
      return;
    }
    setNotice(null);
    setEditing(false);
    if (active) void run('browser_tab_navigate', { id: active.id, url: result.url });
    else void run('browser_tab_open', { url: result.url });
  };

  const selectTab = (id: string) => {
    setTabs((s) => activateBrowserTab(s, id));
    void run('browser_tab_activate', { id });
  };
  const closeTab = (id: string) => {
    setTabs((s) => closeBrowserTab(s, id));
    void run('browser_tab_close', { id });
  };
  const act = (action: 'back' | 'forward' | 'reload' | 'home') => {
    if (active) void run('browser_tab_action', { id: active.id, action });
  };

  const answer = async (allow: boolean) => {
    setRequest(null);
    await run(allow ? 'browser_download_approve' : 'browser_download_decline');
  };

  // A disabled control keeps its shape and border and only loses contrast, so the
  // icon still reads as a button instead of fading into the bar.
  const buttonClass = 'grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-foreground hover:bg-muted disabled:border-border/60 disabled:bg-card disabled:text-muted-foreground/45';
  const navIcon = 'h-5 w-5';
  const focusedTitle = assistantPanel ? 'مساعد الذكاء الاصطناعي' : active?.url.includes('translate.google.com')
    ? 'Google Translate'
    : active?.url.includes('chatgpt.com') ? 'ChatGPT' : 'المتصفح';

  return (
    <div dir="rtl" className="flex h-[100dvh] select-none flex-col gap-1 overflow-hidden bg-background px-2 py-1 text-foreground">
      <div className="flex items-center gap-1">
        <button type="button" data-testid="button-browser-back" className={buttonClass} title="رجوع" aria-label="رجوع" disabled={!active} onClick={() => act('back')}><ArrowRight className={navIcon} strokeWidth={2.6} /></button>
        <button type="button" data-testid="button-browser-forward" className={buttonClass} title="تقدم" aria-label="تقدم" disabled={!active} onClick={() => act('forward')}><ArrowLeft className={navIcon} strokeWidth={2.6} /></button>
        <button type="button" data-testid="button-browser-reload" className={buttonClass} title="تحديث" aria-label="تحديث" disabled={!active} onClick={() => act('reload')}><RotateCw className={`${navIcon} ${active?.loading ? 'animate-spin' : ''}`} strokeWidth={2.4} /></button>
        {!focusedPanel && <button type="button" data-testid="button-browser-home" className={buttonClass} title="الصفحة الرئيسية" aria-label="الصفحة الرئيسية" disabled={!active} onClick={() => act('home')}><Home className={navIcon} strokeWidth={2.4} /></button>}
        <button type="button" data-testid="button-browser-minimize" className={buttonClass}
          title={assistantPanel ? 'تصغير المساعد إلى فقاعة' : focusedPanel ? 'تصغير الصفحة العائمة إلى فقاعة' : 'تصغير المتصفح'}
          aria-label={assistantPanel ? 'تصغير المساعد إلى فقاعة' : focusedPanel ? 'تصغير الصفحة العائمة إلى فقاعة' : 'تصغير المتصفح'}
          onClick={() => void run('browser_minimize')}>
          <Minimize2 className={navIcon} />
        </button>
        {!focusedPanel && <form className="flex min-w-0 flex-1 items-center gap-1" onSubmit={submit}>
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              dir="ltr"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              onFocus={(event) => { setEditing(true); event.currentTarget.select(); }}
              onBlur={() => setEditing(false)}
              placeholder="اكتب عنوان موقع أو كلمة بحث"
              aria-label="شريط العنوان والبحث"
              spellCheck={false}
              autoComplete="off"
              className="h-8 w-full rounded-md border border-border bg-card pr-8 pl-2 text-sm outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <button type="submit" className="h-8 rounded-md bg-primary px-3 text-sm text-primary-foreground">اذهب</button>
        </form>}
        {focusedPanel && <span data-testid="text-browser-focused-title" className="min-w-0 flex-1 truncate px-2 text-sm font-medium">{focusedTitle}</span>}
        <button type="button" data-testid="button-browser-close" className={buttonClass}
          title="إغلاق الصفحة والعودة للتطبيق" aria-label="إغلاق الصفحة والعودة للتطبيق"
          onClick={() => void run('browser_close')}>
          <X className={navIcon} />
        </button>
      </div>

      {!focusedPanel && <div className="flex items-center gap-1 overflow-x-auto">
        {tabs.tabs.map((tab) => (
          <div key={tab.id} className={`flex h-7 max-w-[11rem] shrink-0 items-center gap-1 rounded-md border px-2 text-xs ${tab.id === tabs.activeId ? 'border-primary bg-card' : 'border-border bg-muted/40'}`}>
            <button type="button" className="min-w-0 flex-1 truncate text-right" onClick={() => selectTab(tab.id)} title={tab.url}>{browserTabTitle(tab)}</button>
            <button type="button" aria-label="إغلاق التبويب" className="grid h-4 w-4 place-items-center rounded hover:bg-muted" onClick={() => closeTab(tab.id)}><X className="h-3 w-3" /></button>
          </div>
        ))}
        <button type="button" className={buttonClass + ' !h-7 !w-7 shrink-0'} title="تبويب جديد" aria-label="تبويب جديد" disabled={tabs.tabs.length >= SCIENTIFIC_BROWSER_MAX_TABS} onClick={() => void run('browser_tab_open', { url: SCIENTIFIC_BROWSER_HOME_URL })}><Plus className="h-4 w-4" /></button>
        <span className="mx-1 h-4 w-px shrink-0 bg-border" />
        {SCIENTIFIC_BROWSER_QUICK_SITES.map((site) => (
          <button key={site.id} type="button" className="h-7 shrink-0 rounded-md border border-border px-2 text-xs hover:bg-muted" onClick={() => (active ? void run('browser_tab_navigate', { id: active.id, url: site.url }) : void run('browser_tab_open', { url: site.url }))}>{site.label}</button>
        ))}
      </div>}

      {request ? (
        <div role="alertdialog" className="flex items-center gap-2 rounded-md border border-primary bg-card px-2 py-1 text-xs">
          <span className="min-w-0 flex-1 truncate">الموقع بيطلب تنزيل <b dir="ltr">{request.fileName}</b> من <span dir="ltr">{safeHost(request.url)}</span>. تسمح؟</span>
          <button type="button" className="rounded bg-primary px-2 py-1 text-primary-foreground" onClick={() => void answer(true)}>سماح</button>
          <button type="button" className="rounded border border-border px-2 py-1" onClick={() => void answer(false)}>رفض</button>
        </div>
      ) : notice ? (
        <div role="status" className={`flex items-center gap-2 rounded-md border px-2 py-1 text-xs ${notice.kind === 'error' ? 'border-destructive text-destructive' : 'border-border'}`}>
          <span className="min-w-0 flex-1 truncate">{notice.text}</span>
          <button type="button" aria-label="إخفاء" onClick={() => setNotice(null)}><X className="h-3 w-3" /></button>
        </div>
      ) : null}
    </div>
  );
}

function safeHost(raw: string): string {
  try {
    return new URL(raw).hostname;
  } catch {
    return '';
  }
}
