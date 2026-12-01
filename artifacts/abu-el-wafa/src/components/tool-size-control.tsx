import { useSettings } from '@/lib/settings';
import { CaptureRange } from '@/components/capture-range';

/** A stroke sample drawn at the real line width (clamped so it still fits the swatch). */
/** 'dark' or 'light' for a #rrggbb colour so the sample can sit on a contrasting chip in dark mode. */
export function strokeSampleTone(color: string): 'dark' | 'light' | null {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return null;
  const n = parseInt(match[1]!, 16);
  const luminance = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return luminance < 0.45 ? 'dark' : 'light';
}

export function StrokeSample({ width, color, className = 'h-6 w-12' }: { width: number; color: string; className?: string }) {
  return (
    <svg viewBox="0 0 48 24" className={className} aria-hidden data-stroke-sample data-sample-tone={strokeSampleTone(color) ?? undefined}>
      <path d="M4 16 C12 2, 18 22, 26 10 S40 6, 44 12" fill="none" stroke={color} strokeWidth={Math.max(1, Math.min(12, width))} strokeLinecap="round" />
    </svg>
  );
}

/** Eraser diameter shown as a circle that grows with the size. */
export function EraserCircle({ value, min, max, className = '' }: { value: number; min: number; max: number; className?: string }) {
  const span = max > min ? (value - min) / (max - min) : 0;
  const size = Math.round(8 + Math.max(0, Math.min(1, span)) * 28);
  return <span data-eraser-circle className={`block shrink-0 rounded-full border-2 border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.12)] ${className}`} style={{ width: size, height: size }} />;
}

export function ToolSizeControl({
  value, min, max, onChange, testId, label, color = '#172033', compact = false, kind = 'stroke',
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  testId: string;
  label: string;
  color?: string;
  compact?: boolean;
  kind?: 'stroke' | 'eraser';
}) {
  const { t } = useSettings();
  const safeValue = Number.isFinite(value) ? value : min;

  return (
    <div className={`rounded-lg border border-border/70 bg-background/50 ${compact ? 'space-y-1.5 p-2' : 'space-y-2 p-2.5'}`}
      data-testid={`${testId}-control`}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-xs font-medium">{label}</span>
        <span aria-hidden className="grid h-10 w-12 shrink-0 place-items-center">
          {kind === 'eraser' ? <EraserCircle value={safeValue} min={min} max={max} /> : <StrokeSample width={safeValue} color={color} />}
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
      <WedgeSizeSlider value={safeValue} min={min} max={max} onChange={onChange} testId={testId} label={label} color={color} showValue={false} />
    </div>
  );
}

/** Compact wedge slider: thin at the small end, thick at the large end, with the value written beside it.
 *  Uses CaptureRange (pointer-capture drag) instead of a native range: on some Android/HarmonyOS
 *  WebViews the native control drops and re-anchors stylus drags; this keeps pen, touch and mouse identical. */
export function WedgeSizeSlider({ value, min, max, onChange, testId, label, color = '#172033', showValue = true }: {
  value: number; min: number; max: number; onChange: (value: number) => void; testId: string; label: string; color?: string; showValue?: boolean;
}) {
  const safeValue = Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : min;
  return (
    <div dir="ltr" data-testid={`${testId}-control`} className="flex items-center gap-3 px-1 py-1">
      {showValue && <span data-testid={`${testId}-value`} className="w-8 shrink-0 text-start font-mono-num text-xs">{Number(safeValue.toFixed(1))}</span>}
      <CaptureRange value={safeValue} min={min} max={max} step={0.1} onChange={onChange} testId={`${testId}-slider`} label={label}
        className="h-7 min-w-0 flex-1 cursor-pointer"
        thumbClassName="size-6 rounded-full border-2 border-black/25 bg-white shadow-md">
        <div aria-hidden className="absolute inset-0 opacity-60" style={{ background: color, clipPath: 'polygon(0 44%, 100% 0, 100% 100%, 0 56%)' }} />
      </CaptureRange>
    </div>
  );
}
