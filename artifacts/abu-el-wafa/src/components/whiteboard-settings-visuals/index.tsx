import { Check } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useSettings } from '@/lib/settings';
import { TemplateGuide, type TemplateKind } from './template-guide';

export type PaperOptionCardProps = {
  value: string;
  label: string;
  width: number;
  height: number;
  dimensions: string;
  selected: boolean;
  onSelect: () => void;
};

export type OrientationOptionCardProps = {
  value: string;
  label: string;
  landscape: boolean;
  selected: boolean;
  onSelect: () => void;
};

export type TemplateOptionCardProps = {
  value: string;
  label: string;
  kind: TemplateKind;
  selected: boolean;
  onSelect: () => void;
  splitAxis?: 'vertical' | 'horizontal';
  splitRatio?: number;
  backgroundColor?: string;
  lineColor?: string;
  lineOpacity?: number;
  compact?: boolean;
};

export type WhiteboardSettingsPreviewProps = {
  orientationLabel: string;
  paperLabel: string;
  dimensions: string;
  templateLabel: string;
  backgroundLabel?: string;
  lineSummary?: string;
  width: number;
  height: number;
  templateKind: TemplateKind;
  splitAxis?: 'vertical' | 'horizontal';
  splitRatio?: number;
  backgroundColor?: string;
  lineColor?: string;
  lineOpacity?: number;
};

const cardBase =
  'group relative flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1 rounded-lg border p-1.5 text-center transition-[border-color,background-color,transform,box-shadow] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))] focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.985] motion-reduce:transition-none motion-reduce:active:scale-100';

function SelectionMark({ selected }: { selected: boolean }) {
  return (
    <span
      className={`absolute right-1 top-1 grid size-4 place-items-center rounded-full border transition-[opacity,transform] duration-200 motion-reduce:transition-none ${
        selected
          ? 'scale-100 border-[hsl(var(--gold))] bg-[hsl(var(--gold))] text-[hsl(var(--ink))] opacity-100'
          : 'scale-90 border-border/70 bg-card/80 text-transparent opacity-0 group-hover:opacity-50'
      }`}
      aria-hidden="true"
    >
      <Check className="size-3.5" strokeWidth={2.6} />
    </span>
  );
}

function OptionButton({
  selected,
  onSelect,
  value,
  label,
  children,
  className = '',
  testId,
}: {
  selected: boolean;
  onSelect: () => void;
  value: string;
  label: string;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      value={value}
      aria-label={label}
      aria-pressed={selected}
      onClick={onSelect}
      className={`${cardBase} ${
        selected
          ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.09)] shadow-[0_0_0_1px_hsl(var(--gold)/.34),0_5px_16px_hsl(220_40%_5%/.16)]'
          : 'border-border/80 bg-card/70 hover:border-[hsl(var(--petrol)/.58)] hover:bg-card'
      } ${className}`}
    >
      <SelectionMark selected={selected} />
      {children}
    </button>
  );
}

function fitPageStyle(width: number, height: number, landscape = false, maxWidth = 76, maxHeight = 88): CSSProperties {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 1;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 1;
  const ratio = landscape ? Math.max(safeWidth, safeHeight) / Math.min(safeWidth, safeHeight) : safeWidth / safeHeight;
  const fittedWidth = Math.min(maxWidth, maxHeight * ratio);
  const fittedHeight = fittedWidth / ratio;
  return { width: `${fittedWidth}px`, height: `${fittedHeight}px` };
}

export function PaperOptionCard({
  value,
  label,
  width,
  height,
  dimensions,
  selected,
  onSelect,
}: PaperOptionCardProps) {
  return (
    <OptionButton value={value} label={label} selected={selected} onSelect={onSelect} testId={`whiteboard-paper-size-${value}`}>
      <span className="flex h-[38px] w-full items-center justify-center">
        <span
          className="block overflow-hidden rounded-[3px] shadow-[0_1px_4px_hsl(220_40%_4%/.26)] ring-1 ring-[hsl(218_26%_66%/.6)] transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0"
          style={fitPageStyle(width, height, false, 36, 38)}
        >
          <TemplateGuide kind="blank" className="block h-full w-full" />
        </span>
      </span>
      <span className="w-full truncate text-[11px] font-semibold leading-tight text-foreground">{label}</span>
      <span className="font-mono-num text-[9px] leading-tight text-muted-foreground" dir="ltr">
        {dimensions}
      </span>
    </OptionButton>
  );
}

export function OrientationOptionCard({
  value,
  label,
  landscape,
  selected,
  onSelect,
}: OrientationOptionCardProps) {
  return (
    <OptionButton
      value={value}
      label={label}
      selected={selected}
      onSelect={onSelect}
      testId={`whiteboard-orientation-${value}`}
      className="min-h-[64px] flex-1"
    >
      <span className="flex h-[38px] w-full items-center justify-center">
        <span
          className={`block overflow-hidden rounded shadow-[0_1px_4px_hsl(220_40%_4%/.22)] ring-1 ring-[hsl(218_26%_66%/.65)] transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 ${
            landscape ? 'h-[24px] w-[36px]' : 'h-[34px] w-[24px]'
          }`}
        >
          <TemplateGuide kind="blank" className="block h-full w-full" />
        </span>
      </span>
      <span className="max-w-full truncate text-[11px] font-semibold leading-tight text-foreground">{label}</span>
    </OptionButton>
  );
}

export function TemplateOptionCard({
  value,
  label,
  kind,
  selected,
  onSelect,
  splitAxis,
  splitRatio,
  backgroundColor,
  lineColor,
  lineOpacity,
  compact = false,
}: TemplateOptionCardProps) {
  return (
    <OptionButton value={value} label={label} selected={selected} onSelect={onSelect} className={compact ? 'min-h-[60px] p-1' : 'min-h-[64px]'} testId={`whiteboard-template-${value}`}>
      <span className={`flex ${compact ? 'h-[34px]' : 'h-[38px]'} w-full items-center justify-center`}>
        <span className={`block ${compact ? 'h-[32px] w-[24px]' : 'h-[36px] w-[28px]'} overflow-hidden rounded shadow-[0_1px_4px_hsl(220_40%_4%/.24)] ring-1 ring-[hsl(218_26%_66%/.6)] transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0`}>
          <TemplateGuide kind={kind} splitAxis={splitAxis} splitRatio={splitRatio} backgroundColor={backgroundColor} lineColor={lineColor} lineOpacity={lineOpacity} className="block h-full w-full" />
        </span>
      </span>
      <span className="max-w-full truncate text-[10px] font-semibold leading-tight text-foreground">{label}</span>
    </OptionButton>
  );
}

export function WhiteboardSettingsPreview({
  orientationLabel,
  paperLabel,
  dimensions,
  templateLabel,
  backgroundLabel,
  lineSummary,
  width,
  height,
  templateKind,
  splitAxis,
  splitRatio,
  backgroundColor,
  lineColor,
  lineOpacity,
}: WhiteboardSettingsPreviewProps) {
  const { t } = useSettings();
  const landscape = width > height;
  return (
    <section
      dir="rtl"
      aria-label={t('معاينة إعدادات السبورة', 'Whiteboard settings preview')}
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-[hsl(var(--petrol)/.26)] bg-[hsl(var(--petrol)/.055)] p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
    >
      <div className="min-w-0 space-y-2">
        <h3 className="text-sm font-bold text-foreground">{t('معاينة سريعة للإعداد الحالي', 'Quick preview of current settings')}</h3>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground">{orientationLabel}</span>
          <span aria-hidden="true" className="text-[hsl(var(--gold))]">·</span>
          <span className="font-semibold text-foreground">{paperLabel}</span>
          <span dir="ltr" className="font-mono-num text-[11px]">{dimensions}</span>
          <span aria-hidden="true" className="text-[hsl(var(--gold))]">·</span>
          <span>{templateLabel}</span>
          {backgroundLabel && <>
            <span aria-hidden="true" className="text-[hsl(var(--gold))]">·</span>
            <span>{backgroundLabel}</span>
          </>}
          {lineSummary && <>
            <span aria-hidden="true" className="text-[hsl(var(--gold))]">·</span>
            <span dir="auto">{lineSummary}</span>
          </>}
        </p>
      </div>
        <div className="flex min-h-[82px] shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/45 px-4 py-2 sm:w-[156px]">
        <span
          className="block overflow-hidden rounded shadow-[0_3px_8px_hsl(220_40%_4%/.25)] ring-1 ring-[hsl(218_26%_66%/.65)]"
          style={fitPageStyle(width, height, landscape, 58, 68)}
        >
          <TemplateGuide kind={templateKind} splitAxis={splitAxis} splitRatio={splitRatio} backgroundColor={backgroundColor} lineColor={lineColor} lineOpacity={lineOpacity} className="block h-full w-full" />
        </span>
      </div>
    </section>
  );
}

export type { TemplateKind };
