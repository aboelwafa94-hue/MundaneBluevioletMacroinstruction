import { useSettings } from '@/lib/settings';

export function ToolSizeControl({
  value, min, max, onChange, testId, label, color = '#172033', compact = false,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  testId: string;
  label: string;
  color?: string;
  compact?: boolean;
}) {
  const { t } = useSettings();
  const safeValue = Number.isFinite(value) ? value : min;
  const previewWidth = Math.max(1, Math.min(18, safeValue * 1.2));

  return (
    <div className={`rounded-lg border border-border/70 bg-background/50 ${compact ? 'space-y-1.5 p-2' : 'space-y-2 p-2.5'}`}
      data-testid={`${testId}-control`}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-xs font-medium">{label}</span>
        <span aria-hidden className="grid h-6 w-7 shrink-0 place-items-center">
          <span className="block w-full rounded-full" style={{ height: previewWidth, background: color }} />
        </span>
        <label className="sr-only" htmlFor={`${testId}-number`}>{label}</label>
        <input
          id={`${testId}-number`}
          data-testid={`${testId}-number`}
          type="number"
          min={min}
          max={max}
          step="0.1"
          value={Number(safeValue.toFixed(1))}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(next);
          }}
          className="h-8 w-[4.5rem] rounded-md border border-input bg-background px-2 text-center font-mono-num text-xs"
          aria-label={t(`${label} بقيمة دقيقة`, `${label} exact value`)}
        />
      </div>
      <input
        data-testid={`${testId}-slider`}
        type="range"
        min={min}
        max={max}
        step="0.1"
        value={safeValue}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-[hsl(var(--gold))]"
        aria-label={label}
      />
    </div>
  );
}

/** Compact wedge slider: thin at the small end, thick at the large end, with the value written beside it. */
export function WedgeSizeSlider({ value, min, max, onChange, testId, label, color = '#172033' }: {
  value: number; min: number; max: number; onChange: (value: number) => void; testId: string; label: string; color?: string;
}) {
  const safeValue = Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : min;
  return (
    <div dir="ltr" data-testid={`${testId}-control`} className="flex items-center gap-3 px-1 py-1">
      <span data-testid={`${testId}-value`} className="w-8 shrink-0 text-start font-mono-num text-xs">{Number(safeValue.toFixed(1))}</span>
      <div className="relative h-7 min-w-0 flex-1">
        <div aria-hidden className="absolute inset-0 opacity-60" style={{ background: color, clipPath: 'polygon(0 44%, 100% 0, 100% 100%, 0 56%)' }} />
        <input data-testid={`${testId}-slider`} type="range" min={min} max={max} step="0.1" value={safeValue} aria-label={label}
          onChange={(event) => onChange(Number(event.target.value))} className="wedge-range absolute inset-0 h-full w-full" />
      </div>
    </div>
  );
}
