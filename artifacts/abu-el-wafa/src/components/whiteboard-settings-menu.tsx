import { Gauge, Paintbrush, Rows3, Settings2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useWhiteboardScrollSettings, type ScrollPreset } from '@/lib/scroll-settings';
import { useSettings, type BoardBackground } from '@/lib/settings';

const BACKGROUNDS: Array<{ value: BoardBackground; ar: string; en: string }> = [
  { value: 'light', ar: 'أبيض', en: 'White' },
  { value: 'dark', ar: 'أسود', en: 'Black' },
  { value: 'custom', ar: 'مخصص', en: 'Custom' },
];

const PRESETS: Array<{ value: ScrollPreset; ar: string; en: string }> = [
  { value: 'slow', ar: 'بطيء', en: 'Slow' },
  { value: 'normal', ar: 'عادي', en: 'Normal' },
  { value: 'fast', ar: 'سريع', en: 'Fast' },
  { value: 'turbo', ar: 'توربو', en: 'Turbo' },
];

export function WhiteboardSettingsMenu() {
  const {
    t, boardBackground, boardCustomColor, boardRuled, boardLineSpacing, boardLineColor, setValue,
  } = useSettings();
  const [scroll, setScroll] = useWhiteboardScrollSettings();
  const patchScroll = (patch: Partial<typeof scroll>) => setScroll({ ...scroll, ...patch });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" data-testid="button-whiteboard-settings"
          aria-label={t('إعدادات السبورة', 'Whiteboard settings')}
          title={t('إعدادات السبورة', 'Whiteboard settings')}
          className="pointer-events-auto grid size-6 place-items-center rounded-md border border-border/60 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
          <Settings2 className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent dir="rtl" side="top" align="start" sideOffset={8}
        data-testid="whiteboard-settings-menu"
        className="theme-chrome z-[70] w-[min(22rem,calc(100vw-24px))] max-h-[min(72dvh,34rem)] overflow-y-auto border-border bg-[hsl(220_36%_11%)] p-3 text-foreground shadow-xl">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Settings2 className="size-4 text-[hsl(var(--gold))]" />
          {t('إعدادات السبورة', 'Whiteboard settings')}
        </h2>

        <section className="space-y-2 border-b border-border/70 pb-3">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <Paintbrush className="size-3.5 text-[hsl(var(--petrol))]" />
            {t('لون الخلفية', 'Background color')}
          </h3>
          <div className="grid grid-cols-3 gap-1.5">
            {BACKGROUNDS.map((choice) => (
              <button key={choice.value} type="button" data-testid={`whiteboard-background-${choice.value}`}
                aria-pressed={boardBackground === choice.value}
                onClick={() => setValue('boardBackground', choice.value)}
                className={`flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs transition-colors ${
                  boardBackground === choice.value
                    ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground'
                    : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                <span className="size-3.5 shrink-0 rounded-full border border-border/70"
                  style={{ backgroundColor: choice.value === 'light' ? '#fff' : choice.value === 'dark' ? '#0b111b' : boardCustomColor }} />
                <span>{t(choice.ar, choice.en)}</span>
              </button>
            ))}
          </div>
          {boardBackground === 'custom' && (
            <label className="flex items-center justify-between gap-3 text-xs">
              <span>{t('اختيار لون مخصص', 'Choose custom color')}</span>
              <input data-testid="whiteboard-custom-color" type="color" value={boardCustomColor}
                onChange={(event) => setValue('boardCustomColor', event.currentTarget.value)}
                aria-label={t('لون خلفية السبورة المخصص', 'Custom whiteboard background color')}
                className="size-8 cursor-pointer rounded-md border border-border bg-transparent p-0.5" />
            </label>
          )}
        </section>

        <section className="space-y-2 border-b border-border/70 py-3">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <Rows3 className="size-3.5 text-[hsl(var(--petrol))]" />
            {t('السطور', 'Ruled lines')}
          </h3>
          <label className="flex min-h-8 cursor-pointer items-center gap-2 text-xs">
            <input data-testid="whiteboard-ruled-toggle" type="checkbox" checked={boardRuled}
              onChange={(event) => setValue('boardRuled', event.currentTarget.checked)}
              className="size-4 accent-[hsl(var(--petrol))]" />
            <span>{t('إظهار سطور على السبورة', 'Show ruled lines')}</span>
          </label>
          {boardRuled && (
            <>
              <label htmlFor="whiteboard-line-spacing" className="flex items-center justify-between gap-3 text-xs">
                <span>{t('المسافة بين السطور', 'Line spacing')}</span>
                <output data-testid="whiteboard-line-spacing-value" htmlFor="whiteboard-line-spacing"
                  className="font-mono-num text-[hsl(var(--gold))]">{boardLineSpacing} px</output>
              </label>
              <input id="whiteboard-line-spacing" data-testid="whiteboard-line-spacing" type="range"
                min={12} max={72} step={2} value={boardLineSpacing} dir="ltr"
                onChange={(event) => setValue('boardLineSpacing', Number(event.currentTarget.value))}
                aria-label={t('المسافة بين سطور السبورة', 'Whiteboard line spacing')}
                className="w-full accent-[hsl(var(--petrol))]" />
              <label className="flex items-center justify-between gap-3 text-xs">
                <span>{t('لون السطور', 'Line color')}</span>
                <input data-testid="whiteboard-line-color" type="color" value={boardLineColor}
                  onChange={(event) => setValue('boardLineColor', event.currentTarget.value)}
                  aria-label={t('لون سطور السبورة', 'Whiteboard line color')}
                  className="size-8 cursor-pointer rounded-md border border-border bg-transparent p-0.5" />
              </label>
            </>
          )}
        </section>

        <section className="space-y-2 pt-3">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <Gauge className="size-3.5 text-[hsl(var(--petrol))]" />
            {t('سرعة تمرير السبورة', 'Whiteboard scroll speed')}
          </h3>
          <div className="grid grid-cols-4 gap-1">
            {PRESETS.map((preset) => (
              <button key={preset.value} type="button" data-testid={`whiteboard-scroll-${preset.value}`}
                aria-pressed={scroll.preset === preset.value}
                onClick={() => patchScroll({ preset: preset.value })}
                className={`min-h-8 rounded-md border px-1 text-[10px] ${
                  scroll.preset === preset.value
                    ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground'
                    : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                {t(preset.ar, preset.en)}
              </button>
            ))}
          </div>
          <label htmlFor="whiteboard-scroll-sensitivity" className="flex items-center justify-between gap-3 text-xs">
            <span>{t('حساسية إضافية', 'Fine sensitivity')}</span>
            <output data-testid="whiteboard-scroll-sensitivity-value" htmlFor="whiteboard-scroll-sensitivity"
              className="font-mono-num text-[hsl(var(--gold))]">{scroll.sensitivity}%</output>
          </label>
          <input id="whiteboard-scroll-sensitivity" data-testid="whiteboard-scroll-sensitivity" type="range"
            min={50} max={200} step={5} value={scroll.sensitivity} dir="ltr"
            onChange={(event) => patchScroll({ sensitivity: Number(event.currentTarget.value) })}
            aria-label={t('حساسية تمرير السبورة', 'Whiteboard scroll sensitivity')}
            className="w-full accent-[hsl(var(--petrol))]" />
          <p className="text-[10px] leading-relaxed text-muted-foreground">
            {t('هذه السرعة منفصلة عن تمرير صفحات PDF.', 'This speed is separate from PDF scrolling.')}
          </p>
        </section>
      </PopoverContent>
    </Popover>
  );
}
