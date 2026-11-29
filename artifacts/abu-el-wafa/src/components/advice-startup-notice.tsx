import { useEffect, useState } from 'react';
import { X, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AdviceImage } from '@/components/advice-image';
import { AdvicePresentationDialog } from '@/components/advice-presentation-dialog';
import { AdviceItem, chooseAdviceForDisplay, readAdviceDisplaySettings, rememberAdviceForDisplay } from '@/lib/advice-library';
import { useSettings } from '@/lib/settings';

export function StartupAdviceNotice() {
  const { t } = useSettings();
  const [item, setItem] = useState<AdviceItem | null>(null);
  const [history, setHistory] = useState<AdviceItem[]>([]);
  const [visible, setVisible] = useState(false);
  const [presentationOpen, setPresentationOpen] = useState(false);

  useEffect(() => {
    if (!readAdviceDisplaySettings().showOnStartup) return;
    let disposed = false;
    let timer = 0;
    let attempts = 0;
    const loadAdvice = async () => {
      try {
        const next = await chooseAdviceForDisplay();
        if (disposed || !next) return;
        setItem(next);
        setVisible(true);
      } catch (error) {
        if (disposed) return;
        if (attempts < 2) {
          attempts += 1;
          timer = window.setTimeout(() => { void loadAdvice(); }, 700 * attempts);
          return;
        }
        console.error('Could not load startup advice after retries', error);
      }
    };
    timer = window.setTimeout(() => { void loadAdvice(); }, 1200);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!visible || !item) return;
    const durationSeconds = readAdviceDisplaySettings().startupNoticeDurationSeconds;
    if (durationSeconds === 0) return;
    const timer = window.setTimeout(() => setVisible(false), durationSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [visible, item?.id]);

  const another = (category?: string) => {
    void chooseAdviceForDisplay(10, category).then((next) => {
      if (!next) return;
      setHistory((current) => item && item.id !== next.id ? [...current, item].slice(-50) : current);
      setItem(next);
    }).catch((error: unknown) => console.error('Could not select another advice item', error));
  };
  const previous = () => {
    const prior = history.at(-1);
    if (!prior) return;
    setItem(prior);
    setHistory((current) => current.slice(0, -1));
  };
  // Student mode shows only the page and the ink. The advice card would sit over
  // the exit chip at the bottom of the screen, so it stays off the whole time.
  const [studentModeOn, setStudentModeOn] = useState(
    () => document.documentElement.getAttribute('data-student-mode') === 'true',
  );
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setStudentModeOn(root.getAttribute('data-student-mode') === 'true');
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-student-mode'] });
    sync();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!studentModeOn) return;
    setVisible(false);
    setPresentationOpen(false);
  }, [studentModeOn]);

  const selectItem = (next: AdviceItem) => {
    rememberAdviceForDisplay(next.id);
    setHistory((current) => item && item.id !== next.id ? [...current, item].slice(-50) : current);
    setItem(next);
  };

  if (!visible || !item || studentModeOn) return <AdvicePresentationDialog
    open={presentationOpen && !studentModeOn}
    item={item}
    onOpenChange={setPresentationOpen}
    onAnother={another}
    onPrevious={history.length ? previous : undefined}
    onSelectItem={selectItem}
  />;

  return (
    <>
      <aside
        data-testid="startup-advice-notice"
        dir="rtl"
        className="fixed bottom-4 end-4 z-[70] w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-[hsl(var(--petrol)/.25)] bg-card/95 p-3 shadow-xl backdrop-blur-md sm:bottom-6 sm:end-6 sm:p-4"
        aria-label={t('نصيحة تحفيزية', 'Motivational advice')}
      >
        <div className="flex items-start gap-3">
          {item.images[0] && <AdviceImage id={item.images[0].id} alt={item.images[0].alt || item.images[0].name} fit={item.images[0].fit} eager className="size-14 shrink-0 bg-secondary/30" />}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[hsl(var(--petrol))]">
              <Sparkles className="size-3.5" />{item.category}
            </div>
            <h2 className="mt-1 line-clamp-1 font-display text-base font-semibold">{item.title || t('رسالة اليوم', 'Today’s message')}</h2>
            {item.text && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{item.text}</p>}
          </div>
          <button type="button" aria-label={t('إخفاء النصيحة', 'Dismiss advice')} onClick={() => setVisible(false)}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" onClick={() => another()} className="min-h-10 px-3 text-xs">{t('نصيحة أخرى', 'Another tip')}</Button>
          <Button type="button" onClick={() => setPresentationOpen(true)} className="min-h-10 px-4 text-xs">{t('اعرضها للطلاب', 'Show to students')}</Button>
        </div>
      </aside>
      <AdvicePresentationDialog
        open={presentationOpen}
        item={item}
        onOpenChange={setPresentationOpen}
        onAnother={another}
        onPrevious={history.length ? previous : undefined}
        onSelectItem={selectItem}
      />
    </>
  );
}
