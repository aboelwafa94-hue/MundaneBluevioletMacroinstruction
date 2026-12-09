import './_group.css';
import {
  Download, Folder, FolderPlus, Grid2X2, ImagePlus, MoreVertical,
  Search, Star, Upload, X,
} from 'lucide-react';

const stickers = [
  { name: 'زهرة', art: '🌸', group: 'علوم' },
  { name: 'رقم أربعة', art: '4️⃣', group: 'رياضيات' },
  { name: 'ملاحظة', art: '🗒️', group: 'بدون مجموعة' },
  { name: 'هدف', art: '🎯', group: 'مراجعة' },
  { name: 'مصباح', art: '💡', group: 'علوم' },
  { name: 'نجمة', art: '⭐', group: 'مفضلة' },
  { name: 'كتاب', art: '📚', group: 'مراجعة' },
  { name: 'فكرة', art: '🧠', group: 'علوم' },
];

function CurrentStickerCard({ sticker }: { sticker: (typeof stickers)[number] }) {
  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="relative grid aspect-square place-items-center bg-white text-4xl">
        <span>{sticker.art}</span>
        <button type="button" aria-label="إضافة إلى المفضلة" className="absolute start-2 top-2 grid size-7 place-items-center rounded-full bg-white/95 text-slate-500 shadow-sm">
          <Star className="size-4" />
        </button>
      </div>
      <div className="space-y-1 p-2.5">
        <div className="truncate text-xs font-semibold">{sticker.name}</div>
        <div className="truncate text-[10px] text-muted-foreground">{sticker.group}</div>
        <div className="grid grid-cols-3 gap-1 pt-1">
          <button className="rounded-md border border-border py-1 text-[10px]">تعديل</button>
          <button className="rounded-md border border-border py-1 text-[10px]">مجموعة</button>
          <button className="rounded-md bg-[hsl(var(--petrol))] py-1 text-[10px] text-white">إدراج</button>
        </div>
      </div>
    </article>
  );
}

export function Current() {
  return (
    <div dir="rtl" className="min-h-screen bg-[hsl(var(--background))] p-3 text-foreground sm:p-5">
      <section className="mx-auto flex min-h-[560px] max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        <header className="flex items-center gap-3 border-b border-border px-4 py-3">
          <div className="grid size-10 place-items-center rounded-xl bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]">▤</div>
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-bold">مكتبة الملصقات</h1>
            <p className="mt-0.5 text-[11px] text-muted-foreground">صورك محفوظة على هذا الجهاز، جاهزة للدروس والسبورة.</p>
          </div>
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] text-muted-foreground">8 ملصقات</span>
          <button aria-label="إغلاق" className="grid size-8 place-items-center rounded-lg text-muted-foreground"><X className="size-4" /></button>
        </header>
        <div className="flex flex-1 flex-col gap-3 overflow-hidden p-3 sm:p-4">
          <section className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-secondary/40 p-3">
            <div className="min-w-36 flex-1">
              <div className="text-xs font-semibold">أضف صورًا إلى مكتبتك</div>
              <div className="mt-1 text-[10px] text-muted-foreground">تُحفظ الملفات محليًا دون رفعها إلى الإنترنت.</div>
            </div>
            <button className="flex h-9 items-center gap-1.5 rounded-lg bg-[hsl(var(--petrol))] px-3 text-[11px] font-semibold text-white"><ImagePlus className="size-4" />اختيار صور</button>
            <button className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[11px]"><Download className="size-4" />تصدير ZIP</button>
            <button className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[11px]"><Upload className="size-4" />استيراد ZIP</button>
          </section>
          <section className="grid grid-cols-[1fr_0.65fr] gap-2 rounded-xl border border-border bg-secondary/30 p-2">
            <label className="relative">
              <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input className="h-10 w-full rounded-lg border border-border bg-card ps-9 pe-3 text-xs outline-none" placeholder="ابحث بالاسم أو الوصف أو الوسوم…" />
            </label>
            <input className="h-10 rounded-lg border border-border bg-card px-3 text-xs outline-none" placeholder="تصفية بوسم…" />
          </section>
          <div className="grid min-h-0 flex-1 gap-3 overflow-hidden lg:grid-cols-[minmax(0,1fr)_10rem]">
            <section className="min-h-0 overflow-y-auto pe-1">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {stickers.map((sticker) => <CurrentStickerCard key={sticker.name} sticker={sticker} />)}
              </div>
            </section>
            <aside className="hidden rounded-xl border border-border bg-secondary/30 p-3 lg:block">
              <div className="mb-3 text-xs font-bold">مجموعات الملصقات</div>
              <div className="mb-3 text-[10px] leading-relaxed text-muted-foreground">رتّب القصاصات بحسب الدرس أو الموضوع.</div>
              <button className="mb-2 flex h-9 w-full items-center justify-center gap-1 rounded-lg bg-[hsl(var(--petrol))] text-[10px] font-semibold text-white"><FolderPlus className="size-4" />مجموعة جديدة</button>
              {['🧠 علوم', '🔢 رياضيات', '📚 مراجعة'].map((group) => (
                <div key={group} className="mb-1 flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-2 text-[10px]">
                  <Folder className="size-3.5 text-[hsl(var(--petrol))]" /><span className="min-w-0 flex-1 truncate">{group}</span><MoreVertical className="size-3" />
                </div>
              ))}
            </aside>
          </div>
        </div>
        <nav className="flex items-center justify-around border-t border-border bg-secondary/30 px-2 py-2 text-[10px] text-muted-foreground">
          <span className="rounded-lg bg-[hsl(var(--petrol)/.12)] px-3 py-2 text-[hsl(var(--petrol))]"><Grid2X2 className="mx-auto mb-1 size-4" />الكل</span>
          <span className="px-3 py-2"><Folder className="mx-auto mb-1 size-4" />بدون مجموعة</span>
          <span className="px-3 py-2"><Star className="mx-auto mb-1 size-4" />المفضلة</span>
          <span className="px-3 py-2">◷<div className="mt-1">الأخيرة</div></span>
          <button className="grid size-10 place-items-center rounded-xl bg-[hsl(var(--petrol))] text-white"><ImagePlus className="size-5" /></button>
        </nav>
      </section>
    </div>
  );
}
