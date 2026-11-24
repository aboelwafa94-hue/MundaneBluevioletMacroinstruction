import { Gauge, MoveVertical, Settings2, Zap } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { Slider } from '@/components/ui/slider';
import type { ScrollSettings } from '@/lib/scroll-settings';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: ScrollSettings;
  onSettings: (settings: ScrollSettings) => void;
}

const PRESETS: Array<{ id: ScrollSettings['preset']; ar: string; en: string; hint: string }> = [
  { id: 'slow', ar: 'بطيء', en: 'Slow', hint: '0.72×' },
  { id: 'normal', ar: 'عادي', en: 'Normal', hint: '1×' },
  { id: 'fast', ar: 'سريع', en: 'Fast', hint: '1.35×' },
  { id: 'turbo', ar: 'توربو', en: 'Turbo', hint: '1.75×' },
];

export function ScrollSettingsDialog({ open, onOpenChange, settings, onSettings }: Props) {
  const { t } = useSettings();
  const patch = (next: Partial<ScrollSettings>) => onSettings({ ...settings, ...next });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ToolSettingsPanel asChild variant="dialog">
      <DialogContent data-testid="scroll-settings-dialog" dir="rtl" className="max-w-xl border-border bg-card text-card-foreground">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl">
            <MoveVertical className="size-5 text-[hsl(var(--petrol))]" />
            {t('إعدادات سرعة التمرير', 'Scroll speed settings')}
          </DialogTitle>
          <DialogDescription>{t('تتطبق على سحب الإصبع والقلم في وضع التمرير، وعجلة الماوس والريموت وإيماءات التراكباد. محفوظة محليًا.', 'Applies to finger and pen drags in scroll mode, mouse and remote wheels, and trackpad gestures. Saved locally.')}</DialogDescription>
        </DialogHeader>

        <section className="space-y-3 rounded-xl border border-border bg-background/25 p-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Gauge className="size-4 text-[hsl(var(--gold))]" />{t('سرعة التمرير', 'Scroll speed')}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={t('سرعة التمرير', 'Scroll speed')}>
            {PRESETS.map(({ id, ar, en, hint }) => (
              <button key={id} type="button" role="radio" aria-checked={settings.preset === id}
                data-testid={`scroll-preset-${id}`} onClick={() => patch({ preset: id })}
                className={cn('flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg border text-sm transition-colors',
                  settings.preset === id ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/0.10)] text-foreground' : 'border-border bg-background/30 text-muted-foreground hover:bg-secondary')}>
                <span>{t(ar, en)}</span><span className="font-mono-num text-[10px] opacity-65">{hint}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <label htmlFor="scroll-sensitivity" className="text-sm">{t('حساسية إضافية', 'Fine sensitivity')}</label>
            <output data-testid="text-scroll-sensitivity" htmlFor="scroll-sensitivity" className="font-mono-num text-sm text-[hsl(var(--gold))]">{settings.sensitivity}%</output>
          </div>
          <Slider id="scroll-sensitivity" data-testid="slider-scroll-sensitivity" dir="ltr" aria-label={t('حساسية التمرير', 'Scroll sensitivity')}
            min={50} max={200} step={5} value={[settings.sensitivity]} onValueChange={([value]) => patch({ sensitivity: value ?? 115 })} />
          <div dir="ltr" className="flex justify-between text-[11px] text-muted-foreground"><span>50%</span><span>{t('استجابة أعلى', 'Higher response')}</span><span>200%</span></div>
        </section>

        <section className="space-y-2">
          <ScrollToggle id="scroll-smooth" testId="toggle-scroll-smooth" checked={settings.smooth} onChange={(smooth) => patch({ smooth })}
            title={t('تمرير ناعم', 'Smooth scrolling')}
            detail={t('تدرّج قصير للعجلة والتنقل بين الصفحات بلا انجراف بعد رفع اليد؛ سحب TACT يظل مباشرًا لتقليل التأخير.', 'Short easing for wheels and page navigation, without drift; TACT dragging stays direct for low latency.')} />
          <ScrollToggle id="scroll-acceleration" testId="toggle-scroll-acceleration" checked={settings.acceleration} onChange={(acceleration) => patch({ acceleration })}
            title={t('تسارع الإيماءة', 'Gesture acceleration')}
            detail={t('السحبة السريعة تقطع صفحات أكثر، وتزداد السرعة مع تتابع السحبات؛ السحب البطيء يظل دقيقًا.', 'A fast swipe travels several pages, and quick repeated swipes build speed while slow dragging stays precise.')} />
        </section>

        <div className="rounded-xl border border-[hsl(var(--petrol)/0.35)] bg-[hsl(var(--petrol)/0.06)] p-3 text-xs leading-6 text-muted-foreground">
          <p className="flex items-center gap-2 font-medium text-foreground"><Zap className="size-3.5 text-[hsl(var(--gold))]" />{t('تحكم موحد', 'Unified control')}</p>
          <p>{t('عجلة الماوس والتراكباد وعجلة Air Mouse تمر عبر نفس الإعدادات. أزرار الصفحة من الريموت تحترم خيار التمرير الناعم. سحب مقبض شريط التمرير يظل مباشرًا إلى الموضع الذي تختاره.', 'Mouse, trackpad, and Air Mouse wheels use the same settings. Remote page keys respect smooth scrolling. Dragging the scrollbar thumb remains a direct move to the position you choose.')}</p>
        </div>
      </DialogContent>
      </ToolSettingsPanel>
    </Dialog>
  );
}

function ScrollToggle({ id, testId, checked, onChange, title, detail }: {
  id: string; testId: string; checked: boolean; onChange: (value: boolean) => void; title: string; detail: string;
}) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background/25 p-3">
      <input id={id} data-testid={testId} type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-[hsl(var(--petrol))]" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{detail}</span>
      </span>
      <Settings2 className={cn('mt-0.5 size-4 shrink-0', checked ? 'text-[hsl(var(--petrol))]' : 'text-muted-foreground')} />
    </label>
  );
}
