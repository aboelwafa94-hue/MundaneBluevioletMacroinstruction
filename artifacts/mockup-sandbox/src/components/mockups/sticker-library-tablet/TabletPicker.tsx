import './_group.css';
import { useMemo, useState } from 'react';
import {
  Clock3, Folder, Grid2X2, Layers, Plus, Search, Settings2, Star, X,
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

type Sticker = { id: string; label: string; art: string; color: string; favorite?: boolean; group: string };
const stickers: Sticker[] = [
  { id: 'flower', label: 'زهرة', art: '🌸', color: '#fff0f4', favorite: true, group: 'علوم' },
  { id: 'four', label: 'رقم أربعة', art: '4', color: '#e8f1ff', group: 'رياضيات' },
  { id: 'ticket', label: 'تذكرة', art: '🎟️', color: '#fff0f1', group: 'مراجعة' },
  { id: 'blossom', label: 'زهرة كرز', art: '🌺', color: '#fff0f4', favorite: true, group: 'علوم' },
  { id: 'bulb', label: 'مصباح', art: '💡', color: '#fff7dc', group: 'علوم' },
  { id: 'target', label: 'هدف', art: '🎯', color: '#f1f5ff', group: 'مراجعة' },
  { id: 'books', label: 'كتب', art: '📚', color: '#eef9ed', group: 'علوم' },
  { id: 'star', label: 'نجمة', art: '⭐', color: '#fff7dc', favorite: true, group: 'مراجعة' },
  { id: 'brain', label: 'فكرة', art: '🧠', color: '#fff0f4', group: 'علوم' },
  { id: 'one', label: 'رقم واحد', art: '1', color: '#e8f4ef', group: 'رياضيات' },
  { id: 'two', label: 'رقم اثنين', art: '2', color: '#f4efff', group: 'رياضيات' },
  { id: 'pencil', label: 'قلم', art: '✏️', color: '#fff7dc', group: 'بدون مجموعة' },
];

const categories = [
  { id: 'recent', title: 'الأخيرة', Icon: Clock3 },
  { id: 'favorites', title: 'المفضلة', Icon: Star },
  { id: 'all', title: 'الكل', Icon: Grid2X2 },
  { id: 'science', title: 'علوم', Icon: Layers },
  { id: 'math', title: 'رياضيات', Icon: Folder },
];

export function TabletPicker() {
  const [category, setCategory] = useState('recent');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [inserted, setInserted] = useState<string | null>(null);
  const visible = useMemo(() => stickers.filter((sticker) => {
    if (category === 'favorites' && !sticker.favorite) return false;
    if (category === 'science' && sticker.group !== 'علوم') return false;
    if (category === 'math' && sticker.group !== 'رياضيات') return false;
    if (category === 'recent' && !['flower', 'four', 'ticket', 'blossom', 'bulb', 'target', 'books', 'star'].includes(sticker.id)) return false;
    return !query || sticker.label.includes(query);
  }), [category, query]);

  return (
    <div dir="rtl" className="relative min-h-screen overflow-hidden bg-[#eeeae0] p-3 text-foreground">
      <div className="absolute inset-0 opacity-60" aria-hidden="true">
        <div className="absolute inset-y-0 start-[18%] w-[64%] border-x border-[#cfc8b6] bg-[#fffefa] shadow-[0_0_28px_-18px_#5b5140]" />
        <div className="absolute inset-x-0 top-0 h-10 border-b border-[#d6d0c2] bg-[#faf8f1]" />
        <div className="absolute inset-x-0 top-10 h-12 border-b border-[#d6d0c2] bg-[#f6f3eb]" />
        <div className="absolute start-[23%] top-24 h-[420px] w-[54%] rounded-sm bg-white shadow-[0_0_18px_-12px_#333]" />
      </div>
      <div className="relative z-10 flex min-h-[570px] items-center justify-center">
        <section data-testid="tablet-sticker-picker" className="flex w-[min(330px,calc(100vw-1.5rem))] max-h-[min(550px,calc(100dvh-1.5rem))] flex-col overflow-hidden rounded-[1.35rem] border border-[#d5d9d6] bg-[#fbfaf6]/95 shadow-[0_22px_55px_-24px_rgba(20,35,34,.42)] backdrop-blur-xl">
          <header className="flex h-12 shrink-0 items-center gap-2 border-b border-[#e3e5e2] px-3">
            <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#e3efec] text-[#267b7d]"><Layers className="size-[18px]" /></div>
            <h1 className="min-w-0 flex-1 text-center text-sm font-semibold tracking-tight">Stickers</h1>
            <button type="button" onClick={() => setSearchOpen((value) => !value)} aria-label="بحث" className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Search className="size-4" /></button>
            <button type="button" aria-label="إدارة المكتبة" className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Settings2 className="size-4" /></button>
            <button type="button" aria-label="إغلاق" className="grid size-7 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="size-4" /></button>
          </header>
          {searchOpen && <div className="shrink-0 px-3 pt-2"><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث عن ملصق…" className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-[#4d9998]" /></div>}
          <div className="shrink-0 px-3 pb-2 pt-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold text-slate-700">Recently used</h2>
              <span className="text-[10px] text-slate-400">الأخيرة</span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
              {stickers.slice(0, 4).map((sticker) => (
                <button key={sticker.id} type="button" title={sticker.label} onClick={() => setInserted(sticker.label)} className="grid size-[54px] shrink-0 place-items-center rounded-xl border border-white bg-white shadow-sm transition-transform hover:-translate-y-0.5" style={{ backgroundColor: sticker.color }}>
                  <span className="text-[27px] leading-none">{sticker.art}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col border-t border-[#e6e7e3] px-3 pb-1 pt-2">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold text-slate-700">{categories.find((item) => item.id === category)?.title ?? 'الملصقات'}</h2>
              <span className="text-[10px] text-slate-400">{visible.length} ملصق</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 [scrollbar-width:thin]">
              <div className="grid grid-cols-4 gap-2">
                {visible.map((sticker) => (
                  <button key={sticker.id} type="button" title={sticker.label} aria-label={`إدراج ${sticker.label}`} onClick={() => setInserted(sticker.label)}
                    className="group relative grid aspect-square min-w-0 place-items-center overflow-hidden rounded-xl border border-white bg-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#287f80] active:scale-95"
                    style={{ backgroundColor: sticker.color }}>
                    <span className={`leading-none ${sticker.art.length < 3 ? 'text-[30px] font-black text-[#ff5683]' : 'text-[29px]'}`}>{sticker.art}</span>
                    {sticker.favorite && <Star className="absolute bottom-1 end-1 size-3.5 fill-[#e9b940] text-[#c99b25]" />}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {inserted && <div role="status" className="absolute inset-x-3 bottom-[4.4rem] rounded-lg bg-[#267b7d] px-3 py-2 text-center text-[11px] font-medium text-white shadow-lg">تم اختيار «{inserted}»</div>}
          <nav aria-label="تصنيفات الملصقات" className="flex h-[62px] shrink-0 items-center gap-1 border-t border-[#dfe3df] bg-[#fffefa]/95 px-2">
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]" dir="rtl">
              {categories.map(({ id, title, Icon }) => (
                <button key={id} type="button" title={title} aria-label={title} aria-pressed={category === id} onClick={() => setCategory(id)}
                  className={`grid size-11 shrink-0 place-items-center rounded-xl transition-colors ${category === id ? 'bg-[#e0eeea] text-[#287f80]' : 'text-slate-500 hover:bg-slate-100'}`}>
                  <Icon className={`size-[21px] ${id === 'favorites' && category === id ? 'fill-current' : ''}`} />
                </button>
              ))}
            </div>
            <DropdownMenu dir="rtl">
              <DropdownMenuTrigger asChild>
                <button type="button" title="إضافة" aria-label="إضافة ملصق أو مجموعة" className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#267b7d] text-white shadow-sm transition-transform hover:scale-[1.03]"><Plus className="size-6" /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="end" className="min-w-48 rounded-xl">
                <DropdownMenuItem>إضافة صور</DropdownMenuItem>
                <DropdownMenuItem>استيراد ZIP</DropdownMenuItem>
                <DropdownMenuItem>إنشاء مجموعة</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
        </section>
      </div>
    </div>
  );
}
