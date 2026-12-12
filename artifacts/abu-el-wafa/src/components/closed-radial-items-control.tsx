import { ChevronDown, ChevronUp, CircleDot, Hand, Minus, SlidersHorizontal } from 'lucide-react';
import { useSettings } from '@/lib/settings';
import { RADIAL_TOOL_CATALOG, type RadialToolItem } from '@/components/floating-toolbar';
import {
  CLOSED_RADIAL_ITEM_IDS, moveClosedRadialItem, toggleClosedRadialItem,
  type ClosedRadialItem,
} from '@/lib/closed-radial-items.mjs';
import { cn } from '@/lib/utils';

type ItemMeta = { ar: string; en: string; icon: typeof CircleDot };
const radialItemMeta = Object.fromEntries(RADIAL_TOOL_CATALOG.map((item) => [
  item.id, { ar: item.labelAr, en: item.labelEn, icon: item.icon },
])) as Record<RadialToolItem, ItemMeta>;
const ITEM_META = {
  quickColor1: { ar: 'اللون السريع 1', en: 'Quick color 1', icon: CircleDot },
  quickColor2: { ar: 'اللون السريع 2', en: 'Quick color 2', icon: CircleDot },
  quickColor3: { ar: 'اللون السريع 3', en: 'Quick color 3', icon: CircleDot },
  quickWidth1: { ar: 'سُمك الخط السريع 1', en: 'Quick line thickness 1', icon: Minus },
  quickWidth2: { ar: 'سُمك الخط السريع 2', en: 'Quick line thickness 2', icon: Minus },
  quickWidth3: { ar: 'سُمك الخط السريع 3', en: 'Quick line thickness 3', icon: Minus },
  widthSettings: { ar: 'ضبط سُمك الخط', en: 'Adjust line thickness', icon: SlidersHorizontal },
  inputMode: { ar: 'الكتابة / السحب', en: 'Write / Scroll', icon: Hand },
  ...radialItemMeta,
} as Record<ClosedRadialItem, ItemMeta>;

export function ClosedRadialItemsControl({
  items,
  onChange,
  className,
}: {
  items: ClosedRadialItem[];
  onChange: (items: ClosedRadialItem[]) => void;
  className?: string;
}) {
  const { t } = useSettings();
  const selected = new Set(items);

  return (
    <section data-testid="closed-radial-items-control" className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold">{t('اختصارات Huawei Radial عند الحافة', 'Huawei radial edge shortcuts')}</h4>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            {t('اختر الأيقونات التي تظهر عند فتح الراديال المطوي قرب حافة الشاشة، ورتّبها. تختفي الاختصارات عند فتح القوسين؛ ويظل زر الوسط للفتح والتحريك.', 'Choose and order the shortcuts shown when the collapsed radial is opened near a screen edge. They hide when the two arcs open; the center button remains available to open and move the radial.')}
          </p>
        </div>
        <output data-testid="closed-radial-item-count" className="rounded-full border border-border px-2.5 py-1 text-xs font-mono-num">
          {items.length}/{CLOSED_RADIAL_ITEM_IDS.length}
        </output>
      </div>

      <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3" role="group" aria-label={t('اختيار أيقونات الراديال المطوي', 'Choose collapsed radial icons')}>
        {CLOSED_RADIAL_ITEM_IDS.map((item) => {
          const meta = ITEM_META[item];
          const Icon = meta.icon;
          const checked = selected.has(item);
          return (
            <button key={item} type="button" role="checkbox" aria-checked={checked}
              data-testid={`closed-radial-item-${item}`}
              onClick={() => onChange(toggleClosedRadialItem(items, item, !checked))}
              className={cn('flex min-h-10 min-w-0 items-center gap-2 rounded-lg border px-2 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                checked ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.12)] text-foreground' : 'border-border bg-background/40 text-muted-foreground hover:bg-secondary')}>
              <Icon className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate text-start">{t(meta.ar, meta.en)}</span>
              <span aria-hidden className={cn('grid size-4 shrink-0 place-items-center rounded-full border text-[9px]',
                checked ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol))] text-white' : 'border-muted-foreground/50')}>
                {checked ? '✓' : ''}
              </span>
            </button>
          );
        })}
      </div>

      <div className="space-y-1.5 border-t border-border pt-3">
        <div className="flex items-center justify-between gap-2">
          <h5 className="text-xs font-semibold">{t('ترتيب الأيقونات على القوس', 'Order along the arc')}</h5>
          <span className="text-[10px] text-muted-foreground">{t('من أعلى لأسفل', 'Top to bottom')}</span>
        </div>
        <ol className="max-h-40 space-y-1 overflow-y-auto">
          {items.map((item, index) => {
            const meta = ITEM_META[item];
            const Icon = meta.icon;
            return (
              <li key={item} data-testid={`closed-radial-order-${item}`} className="flex min-h-9 items-center gap-2 rounded-lg border border-border/70 bg-background/30 px-2">
                <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-xs">{t(meta.ar, meta.en)}</span>
                <button type="button" data-testid={`closed-radial-order-up-${item}`} aria-label={t('تحريك لأعلى', 'Move up')}
                  disabled={index === 0} onClick={() => onChange(moveClosedRadialItem(items, item, -1))}
                  className="grid size-7 place-items-center rounded-md hover:bg-secondary disabled:opacity-30"><ChevronUp className="size-3.5" /></button>
                <button type="button" data-testid={`closed-radial-order-down-${item}`} aria-label={t('تحريك لأسفل', 'Move down')}
                  disabled={index === items.length - 1} onClick={() => onChange(moveClosedRadialItem(items, item, 1))}
                  className="grid size-7 place-items-center rounded-md hover:bg-secondary disabled:opacity-30"><ChevronDown className="size-3.5" /></button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
