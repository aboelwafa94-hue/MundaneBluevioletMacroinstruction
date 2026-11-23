import './_group.css';
import { useState } from 'react';
import {
  ArrowDownUp, BookOpen, FileText, Folder as FolderIcon, FolderInput, FolderPlus,
  MoreHorizontal, MoreVertical, PenLine, Pencil, Presentation, Star, Trash2, X,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator,
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

type MockDoc = {
  id: string;
  title: string;
  kind: 'pdf' | 'pptx' | 'note';
  pageCount: number;
  size: number;
  favorite: boolean;
  thumbnail: string;
  folderId?: string;
};
type MockFolder = { id: string; name: string; parentId: string | null };

const t = (ar: string, en: string) => ar;
const formatBytes = (size: number) => size >= 1_000_000
  ? `${(size / 1_000_000).toFixed(1)} MB`
  : `${Math.max(1, Math.round(size / 1_000))} KB`;
const folderPathLabel = (folder: MockFolder | undefined) => folder?.name ?? '';

const cover = (title: string, color: string, accent: string) => `data:image/svg+xml,${encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 480">
    <rect width="360" height="480" fill="${color}"/>
    <path d="M0 0h360v92H0z" fill="${accent}" opacity=".92"/>
    <path d="M24 128h312M24 148h230M24 378h312" stroke="#fff" stroke-opacity=".46" stroke-width="4"/>
    <circle cx="286" cy="284" r="70" fill="#fff" fill-opacity=".14"/>
    <text x="180" y="224" text-anchor="middle" font-family="sans-serif" font-size="31" font-weight="700" fill="#fff">${title}</text>
    <text x="180" y="424" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#fff" fill-opacity=".8">أبو الوفا ستوديو</text>
  </svg>
`)}`;

const sampleDocs: MockDoc[] = [
  { id: 'biology', title: 'امتحان أحياء شرح تالتة 2027', kind: 'pdf', pageCount: 344, size: 18_200_000, favorite: true, thumbnail: cover('الأحياء', '#1f5962', '#b84639'), folderId: 'science' },
  { id: 'science', title: 'مراجعة العلوم والبيئة', kind: 'pdf', pageCount: 182, size: 9_700_000, favorite: false, thumbnail: cover('العلوم', '#456b50', '#d6a742') },
  { id: 'math', title: 'حل كتاب التفوق — رياضيات', kind: 'pdf', pageCount: 276, size: 13_400_000, favorite: false, thumbnail: cover('الرياضيات', '#313b6b', '#c45653') },
  { id: 'presentation', title: 'مراجعة الفصل الثاني', kind: 'pptx', pageCount: 32, size: 6_800_000, favorite: false, thumbnail: cover('مراجعة', '#45596d', '#4a9d99') },
  { id: 'note', title: 'ملخص الدرس الأول', kind: 'note', pageCount: 8, size: 24_000, favorite: false, thumbnail: cover('ملخص', '#6b4c62', '#c39850') },
  { id: 'geology', title: 'أسئلة الجيولوجيا النهائية', kind: 'pdf', pageCount: 210, size: 11_600_000, favorite: true, thumbnail: cover('الجيولوجيا', '#725635', '#468e8b') },
];

const sampleFolders: MockFolder[] = [
  { id: 'science', name: 'علوم', parentId: null },
  { id: 'maths', name: 'رياضيات', parentId: null },
];

function MiniThumb({ doc }: { doc: MockDoc }) {
  return (
    <div className="size-14 shrink-0 overflow-hidden rounded-md border border-border bg-[hsl(var(--paper))] shadow-sm">
      <img src={doc.thumbnail} alt="" className="h-full w-full object-cover object-top" />
    </div>
  );
}

// Extracted from library.tsx; callbacks and data are static preview fixtures.
function DocCard({ doc, index, folders }: { doc: MockDoc; index: number; folders: MockFolder[] }) {
  const folder = folders.find((entry) => entry.id === doc.folderId);
  const noop = () => {};
  return (
    <div className="group rise rounded-xl" style={{ animationDelay: `${Math.min(index, 12) * 28}ms` }} data-testid={`card-doc-${doc.id}`}>
      <div className="relative">
        <button data-testid={`button-open-${doc.id}`} onClick={noop} title={doc.title} className="relative block w-full aspect-[3/4] overflow-hidden rounded-lg bg-[hsl(var(--paper))] shadow-[0_10px_30px_-14px_hsl(222_60%_2%/0.9)] ring-1 ring-[hsl(220_30%_30%/0.5)] transition-transform duration-200 group-hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-ring">
          <img src={doc.thumbnail} alt={doc.title} loading="lazy" className="h-full w-full object-cover object-top" />
          <span className={cn('absolute bottom-2 end-2 rounded px-1.5 py-0.5 text-[10px] font-semibold',
            doc.kind === 'pdf' ? 'bg-[hsl(220_45%_12%/0.85)] text-[hsl(var(--gold))]' :
              doc.kind === 'pptx' ? 'bg-[hsl(var(--petrol)/0.92)] text-[hsl(40_40%_95%)]' :
                'bg-[hsl(184_64%_25%/0.9)] text-[hsl(40_40%_95%)]')}>
            {doc.kind === 'pdf' ? 'PDF' : doc.kind === 'pptx' ? 'PPTX' : t('ملاحظة', 'Note')}
          </span>
        </button>
        <button data-testid={`button-favorite-${doc.id}`} onClick={noop} aria-pressed={doc.favorite} title={t('مفضلة', 'Favorite')}
          className={cn('absolute top-2 end-2 grid size-8 place-items-center rounded-full transition-all duration-200', doc.favorite ? 'bg-[hsl(220_45%_12%/0.85)] text-[hsl(var(--gold))] opacity-100' : 'bg-[hsl(220_45%_12%/0.7)] text-[hsl(40_30%_90%)] opacity-0 group-hover:opacity-100 focus:opacity-100')}>
          <Star className={cn('size-4 transition-transform', doc.favorite && 'fill-current scale-110')} />
        </button>
      </div>
      <div className="mt-2.5 flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <button onClick={noop} className="block w-full truncate text-start text-sm font-medium transition-colors hover:text-[hsl(var(--gold))]" title={doc.title}>{doc.title}</button>
          <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
            <span className="font-mono">{doc.pageCount}</span> {t('صفحة', 'pp')}
            {doc.size > 0 && <><span>·</span><span dir="ltr" className="font-mono">{formatBytes(doc.size)}</span></>}
            {folder && <><span>·</span><FolderIcon className="size-3" /><span className="truncate" title={folderPathLabel(folder)}>{folderPathLabel(folder)}</span></>}
          </div>
        </div>
        <DropdownMenu dir="rtl">
          <DropdownMenuTrigger asChild>
            <button data-testid={`button-doc-menu-${doc.id}`} className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"><MoreHorizontal className="size-4" /></button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem><BookOpen className="size-4" />{t('فتح', 'Open')}</DropdownMenuItem>
            <DropdownMenuItem><Star className="size-4" />{t('إضافة للمفضلة', 'Favorite')}</DropdownMenuItem>
            <DropdownMenuItem><Pencil className="size-4" />{t('إعادة تسمية', 'Rename')}</DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger><FolderInput className="size-4" />{t('نقل إلى مجلد', 'Move to folder')}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-48">
                {folders.map((entry) => <DropdownMenuItem key={entry.id}><FolderIcon className="size-4" />{entry.name}</DropdownMenuItem>)}
                <DropdownMenuItem><FolderPlus className="size-4" />{t('مجلد جديد…', 'New folder…')}</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive"><Trash2 className="size-4" />{t('حذف', 'Delete')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function CurrentTabs() {
  const [active, setActive] = useState('biology');
  const openTabs = sampleDocs.slice(0, 5);
  return (
    <header className="theme-chrome flex h-11 shrink-0 items-center gap-1.5 border-b border-border/90 bg-[hsl(221_46%_7%)] px-2 sm:px-2.5">
      <button className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground" aria-label="العودة إلى المكتبة"><X className="size-4" /></button>
      <button className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-2 text-[10px] font-medium sm:text-xs"><Presentation className="size-4" /><span>مختبر الدوائر</span></button>
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain touch-pan-x scrollbar-none" role="tablist" aria-label="ملفات مساحة العمل" data-testid="workspace-tabs">
        {openTabs.map((doc) => {
          const selected = active === doc.id;
          return (
            <div key={doc.id} role="presentation" className={cn('aew-motion-document-tab group flex h-10 shrink-0 items-center rounded-md border transition-colors', selected ? 'border-[hsl(var(--petrol)/0.55)] bg-[hsl(var(--petrol)/0.17)] shadow-[inset_0_-2px_0_hsl(var(--petrol))]' : 'border-transparent hover:border-border/70 hover:bg-secondary/60')}>
              <button type="button" role="tab" aria-selected={selected} title={doc.title} onClick={() => setActive(doc.id)} className={cn('min-h-10 max-w-[clamp(5.5rem,18vw,14rem)] touch-manipulation truncate px-2.5 text-xs', selected ? 'font-semibold text-foreground' : 'text-muted-foreground group-hover:text-foreground')}>{doc.title}</button>
              {!selected && <button type="button" aria-label={`إغلاق ${doc.title}`} className="me-0.5 grid size-5 place-items-center rounded text-muted-foreground"><X className="size-3" /></button>}
              {selected && <DropdownMenu dir="rtl">
                <DropdownMenuTrigger asChild><button type="button" aria-label={`إدارة التبويبات للملف ${doc.title}`} className="me-0.5 grid size-10 shrink-0 touch-manipulation place-items-center rounded-md text-muted-foreground"><MoreVertical className="size-4" /></button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="bottom" className="theme-chrome w-64 border-border/80 bg-[hsl(220_38%_10%)] text-foreground">
                  <DropdownMenuLabel className="text-xs">{t('إدارة التبويبات', 'Tab management')}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="min-h-11 whitespace-normal">{t('الاحتفاظ بهذا الملف وإغلاق الباقي', 'Keep this file and close the others')}</DropdownMenuItem>
                  <DropdownMenuItem className="min-h-11 whitespace-normal">{t('تقسيم الشاشة مع ملف آخر', 'Split screen with another file')}</DropdownMenuItem>
                  <DropdownMenuItem className="min-h-11 whitespace-normal">{t('فتح هذا الملف كنافذة عائمة', 'Open this file as a floating window')}</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="min-h-11 text-destructive">{t('إغلاق هذا الملف', 'Close this file')}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>}
            </div>
          );
        })}
      </div>
    </header>
  );
}

export function Current() {
  const [sort, setSort] = useState('opened');
  const filters = [
    ['all', 'الكل', BookOpen], ['pdf', 'PDF', FileText], ['pptx', 'عروض PPTX', Presentation],
    ['note', 'ملاحظات', PenLine], ['folders', 'مجلدات', FolderIcon],
  ] as const;
  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <CurrentTabs />
      <div className="flex min-h-[calc(100vh-44px)]">
        <aside className="hidden w-56 shrink-0 border-e border-border bg-sidebar p-4 lg:block">
          <div className="mb-6 flex items-center gap-2 text-lg font-semibold">استوديو أبو الوفا</div>
          {['المكتبة', 'المفضلة', 'الأخيرة', 'مساحات العمل'].map((item, index) => <div key={item} className={cn('mb-1 flex h-10 items-center justify-between rounded-lg px-3 text-sm', index === 0 && 'bg-sidebar-accent')}><span>{item}</span><span className="text-xs text-muted-foreground">{index === 0 ? 8 : 0}</span></div>)}
        </aside>
        <main className="min-w-0 flex-1 p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold">مكتبتي</h1>
              <p className="mt-1 text-sm text-muted-foreground">8 ملفات</p>
            </div>
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
              <div className="flex max-w-full flex-wrap gap-1 rounded-xl border border-border bg-card p-1">
                {filters.map(([id, label, Icon], index) => <button key={id} className={cn('flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm', index === 0 ? 'bg-secondary text-foreground shadow-sm' : 'text-muted-foreground')}><Icon className="size-3.5" />{label}</button>)}
              </div>
              <div className="relative min-w-[9rem] max-w-[18rem] grow basis-48">
                <FileText className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input aria-label="البحث في الملفات والمجلدات" placeholder="ابحث باسم الملف أو المجلد…" className="h-10 w-full rounded-xl border border-border bg-card ps-9 pe-3 text-sm outline-none placeholder:text-muted-foreground" />
              </div>
              <DropdownMenu dir="rtl">
                <DropdownMenuTrigger asChild><button className="flex h-10 shrink-0 items-center gap-2 rounded-xl border border-border px-3 text-sm"><ArrowDownUp className="size-4" />ترتيب</button></DropdownMenuTrigger>
                <DropdownMenuContent align="end"><DropdownMenuLabel>ترتيب حسب</DropdownMenuLabel><DropdownMenuRadioGroup value={sort} onValueChange={setSort}><DropdownMenuRadioItem value="opened">آخر فتح</DropdownMenuRadioItem><DropdownMenuRadioItem value="name">الاسم</DropdownMenuRadioItem></DropdownMenuRadioGroup></DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {sampleDocs.map((doc, index) => <DocCard key={doc.id} doc={doc} index={index} folders={sampleFolders} />)}
          </div>
        </main>
      </div>
    </div>
  );
}
