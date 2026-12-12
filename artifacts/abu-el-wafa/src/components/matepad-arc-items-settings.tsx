import { MATEPAD_ARC_CONTROL_CATALOG, MATEPAD_ARC_SHAPE_CATALOG, RADIAL_TOOL_CATALOG, type MatepadArcItem } from '@/components/floating-toolbar';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  toolArcItems: MatepadArcItem[];
  fixedArcItems: MatepadArcItem[];
  onToolArcItems: (items: MatepadArcItem[]) => void;
  onFixedArcItems: (items: MatepadArcItem[]) => void;
}

const catalog = [...RADIAL_TOOL_CATALOG, ...MATEPAD_ARC_SHAPE_CATALOG, ...MATEPAD_ARC_CONTROL_CATALOG];
const moveItem = (items: MatepadArcItem[], index: number, delta: -1 | 1) => {
  const target = index + delta;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
};

export function MatepadArcItemsSettings({
  toolArcItems, fixedArcItems, onToolArcItems, onFixedArcItems,
}: Props) {
  const renderArc = (
    arc: 'tool' | 'fixed',
    label: string,
    items: MatepadArcItem[],
    onChange: (items: MatepadArcItem[]) => void,
  ) => (
    <section className="space-y-2 rounded-lg border border-border p-3" data-testid={`matepad-${arc}-arc-items`}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold">{label}</h4>
        <span className="text-[10px] text-muted-foreground">{items.length} عنصر</span>
      </div>
      <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3" role="group" aria-label={label}>
        {catalog.map((item) => {
          const Icon = item.icon;
          const selected = items.includes(item.id);
          return <button key={item.id} type="button" role="checkbox" aria-checked={selected}
            aria-label={item.labelAr} data-testid={`matepad-${arc}-arc-item-${item.id}`}
            onClick={() => onChange(selected ? items.filter((id) => id !== item.id) : [...items, item.id])}
            className={cn('flex min-h-10 items-center gap-2 rounded-lg border px-2 text-xs transition-colors',
              selected
                ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.12)] text-foreground'
                : 'border-border bg-background/40 text-muted-foreground hover:bg-secondary')}>
            <Icon className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-start">{item.labelAr}</span>
            <span aria-hidden className={cn('grid size-4 shrink-0 place-items-center rounded-full border text-[9px]',
              selected ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol))] text-white' : 'border-muted-foreground/50')}>
              {selected ? '✓' : ''}
            </span>
          </button>;
        })}
      </div>
      <ol className="max-h-40 space-y-1 overflow-y-auto border-t border-border pt-2" aria-label={`${label} ترتيب الأيقونات`}>
        {items.map((id, index) => {
          const item = catalog.find((candidate) => candidate.id === id);
          if (!item) return null;
          const Icon = item.icon;
          return <li key={id} data-testid={`matepad-${arc}-arc-order-${id}`}
            className="flex min-h-9 items-center gap-2 rounded-lg border border-border/70 bg-background/30 px-2">
            <Icon className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate text-xs">{item.labelAr}</span>
            <button type="button" data-testid={`matepad-${arc}-arc-order-up-${id}`}
              aria-label={`تحريك ${item.labelAr} لأعلى`} disabled={index === 0}
              onClick={() => onChange(moveItem(items, index, -1))}
              className="grid size-7 place-items-center rounded-md hover:bg-secondary disabled:opacity-30">
              <ChevronUp className="size-3.5" />
            </button>
            <button type="button" data-testid={`matepad-${arc}-arc-order-down-${id}`}
              aria-label={`تحريك ${item.labelAr} لأسفل`} disabled={index === items.length - 1}
              onClick={() => onChange(moveItem(items, index, 1))}
              className="grid size-7 place-items-center rounded-md hover:bg-secondary disabled:opacity-30">
              <ChevronDown className="size-3.5" />
            </button>
          </li>;
        })}
      </ol>
    </section>
  );

  return <div className="space-y-3" data-testid="matepad-arc-items-settings">
    <p className="text-xs leading-relaxed text-muted-foreground">
      اختر أدوات كل قوس ورتّبها بصورة مستقلة. يمكن للقوسين عرض الأداة نفسها أو مجموعات مختلفة، ويُحفظ موضع السحب لكل قوس.
    </p>
    {renderArc('tool', 'أدوات القوس الأول', toolArcItems, onToolArcItems)}
    {renderArc('fixed', 'أدوات القوس الثاني', fixedArcItems, onFixedArcItems)}
  </div>;
}
