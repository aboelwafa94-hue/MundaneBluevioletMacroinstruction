import type { MatepadArcOpenAnimation } from '@/components/floating-toolbar';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

const arcAnimations: {
  id: MatepadArcOpenAnimation;
  ar: string;
  en: string;
  detailAr: string;
  detailEn: string;
}[] = [
  { id: 'ripple', ar: 'موجة', en: 'Ripple', detailAr: 'حلقة تنتشر للخارج', detailEn: 'A ring expands outward' },
  { id: 'expand', ar: 'توسّع', en: 'Expand', detailAr: 'القوس يكبر بهدوء', detailEn: 'The arc grows smoothly' },
  { id: 'accordion', ar: 'Accordion', en: 'Accordion', detailAr: 'يفتح من المركز للخارج', detailEn: 'Unfolds from the center' },
  { id: 'slide', ar: 'انزلاق', en: 'Slide', detailAr: 'ينزلق القوس إلى مكانه', detailEn: 'The arc slides into place' },
  { id: 'spring', ar: 'Spring', en: 'Spring', detailAr: 'ارتداد مرن وخفيف', detailEn: 'A soft spring response' },
  { id: 'fade', ar: 'ظهور', en: 'Fade', detailAr: 'تدرّج شفافية فقط', detailEn: 'Fade in and out' },
  { id: 'none', ar: 'بدون حركة', en: 'None', detailAr: 'فتح فوري', detailEn: 'Opens immediately' },
];

interface MatepadArcAnimationPickerProps {
  value: MatepadArcOpenAnimation;
  onChange: (animation: MatepadArcOpenAnimation) => void;
}

export function MatepadArcAnimationPicker({ value, onChange }: MatepadArcAnimationPickerProps) {
  const { t } = useSettings();

  return <div data-testid="matepad-arc-animation-picker" className="space-y-2">
    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('حركة فتح الأقواس', 'Arc opening animation')}>
      {arcAnimations.map((animation) => (
        <button key={animation.id} type="button" role="radio" aria-checked={value === animation.id}
          data-testid={`matepad-arc-animation-${animation.id}`}
          onClick={() => onChange(animation.id)}
          className={cn(
            'matepad-arc-animation-option flex min-h-20 items-center gap-2 rounded-xl border p-2 text-start transition-colors',
            value === animation.id
              ? 'border-[hsl(var(--gold))] bg-secondary/80'
              : 'border-border bg-background/40 hover:bg-secondary/60',
          )}>
          <span aria-hidden="true" className="radial-animation-preview shrink-0" data-preview-animation={animation.id}>
            <i className="radial-animation-preview-center" />
            <i className="radial-animation-preview-arc" />
            <i className="radial-animation-preview-wave" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold">{t(animation.ar, animation.en)}</span>
            <span className="mt-0.5 block text-[10px] leading-4 text-muted-foreground">{t(animation.detailAr, animation.detailEn)}</span>
          </span>
        </button>
      ))}
    </div>
    <p className="text-[10px] leading-relaxed text-muted-foreground">
      {t('اختيار واحد يطبّق على القوسين، وتحترم الحركة إعداد تقليل الحركة.', 'One choice applies to both arcs and respects reduced-motion settings.')}
    </p>
  </div>;
}
