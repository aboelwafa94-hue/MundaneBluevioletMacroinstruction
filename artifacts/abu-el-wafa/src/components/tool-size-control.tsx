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
