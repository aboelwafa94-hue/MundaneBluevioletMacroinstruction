import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Crosshair, Keyboard, RotateCcw, Unlink, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { dialogRtl } from '@/components/dialogs';
import {
  ACTIONS, POINTER_COLORS, builtinFor, comboFromEvent, comboId, comboLabel, isModifierOnly, useRemote,
  type ActionId, type Combo, type PointerStyle,
} from '@/lib/remote';
import { MAX_PRESENTER_LASER_TRAIL_DURATION_SECONDS, MIN_PRESENTER_LASER_TRAIL_DURATION_SECONDS } from '@/lib/presenter-laser-trail.mjs';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

const CAPTURE_MS = 10000;

/** Embeddable panel: presenter pointer look + key capture for every mapped action. */
export function ShortcutSettingsPanel() {
  const { t } = useSettings();
  const r = useRemote();
  const [capturing, setCap] = useState<ActionId | null>(null);
  const [detected, setDetected] = useState<Combo | null>(null);
  const [lastKey, setLastKey] = useState<Combo | null>(null);
  const [left, setLeft] = useState(0);
  const timer = useRef<number | null>(null);

  const stop = () => {
    setCap(null); setDetected(null); r.setCapturing(false);
    if (timer.current) { window.clearInterval(timer.current); timer.current = null; }
  };
  const start = (a: ActionId) => {
    setDetected(null); setCap(a); r.setCapturing(true);
    const until = Date.now() + CAPTURE_MS;
    setLeft(CAPTURE_MS / 1000);
    if (timer.current) window.clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      const s = Math.ceil((until - Date.now()) / 1000);
      if (s <= 0) stop(); else setLeft(s);
    }, 250);
  };
  useEffect(() => () => { r.setCapturing(false); if (timer.current) window.clearInterval(timer.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onTestKey = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229 || isModifierOnly(event)) return;
      setLastKey(comboFromEvent(event));
    };
    window.addEventListener('keydown', onTestKey, true);
    return () => window.removeEventListener('keydown', onTestKey, true);
  }, []);

  useEffect(() => {
    if (!capturing || detected) return;
    const onKey = (e: KeyboardEvent) => {
      // Swallow everything (incl. Escape and dialog keys) while listening.
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.isComposing || e.keyCode === 229 || isModifierOnly(e) || e.repeat) return;
      const k = comboFromEvent(e);
      if (!comboId(k)) return;
      setDetected(k);
      if (timer.current) { window.clearInterval(timer.current); timer.current = null; }
    };
    const swallowUp = (e: KeyboardEvent) => { e.stopImmediatePropagation(); };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', swallowUp, true);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', swallowUp, true); };
  }, [capturing, detected]);

  const save = () => { if (capturing && detected) r.setBinding(capturing, detected); stop(); };
  const others = (a: ActionId, k: Combo | null) => {
    if (!k) return [];
    return (r.conflicts.get(comboId(k)) ?? []).filter((x) => x !== a);
  };
  const name = (a: ActionId) => { const d = ACTIONS.find((x) => x.id === a)!; return t(d.ar, d.en); };
  const p = r.presenter;
  const anyConflict = [...r.conflicts.values()].some((v) => v.length > 1);

  return (
    <div className="space-y-4" data-testid="panel-shortcut-settings">
      <section className="rounded-xl border border-border p-4 space-y-3">
          <h3 className="font-semibold flex items-center gap-2"><Crosshair className="size-4 text-[hsl(var(--gold))]" />{t('مؤشر العرض', 'Presenter pointer')}</h3>
        <p className="text-xs text-muted-foreground leading-relaxed">{t('يحل محل مؤشر الماوس فوق الصفحة والسبورة ولا يضيف حبرًا. «خط الليزر» يرسم أثناء الضغط، وتتحكم في مدة بقائه بعد الرفع من الإعداد أدناه.', 'Replaces the mouse cursor over page and board without adding ink. Laser line draws while held; set how long it remains after release below.')}</p>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('شكل المؤشر', 'Pointer style')}>
          {([['laser', 'نقطة ليزر', 'Laser dot'], ['laser-line', 'خط ليزر', 'Laser line'], ['dot', 'نقطة ملونة', 'Colored dot'], ['ring', 'حلقة', 'Ring'], ['spotlight', 'بقعة ضوء', 'Spotlight']] as Array<[PointerStyle, string, string]>).map(([s, ar, en]) => (
            <button key={s} type="button" role="radio" aria-checked={p.style === s} data-testid={`pointer-style-${s}`} onClick={() => r.setPresenter({ style: s })}
              className={cn('h-9 px-3 rounded-lg text-sm border transition-colors', p.style === s ? 'bg-primary text-primary-foreground border-transparent ring-1 ring-[hsl(var(--gold))]' : 'border-border hover:bg-secondary')}>{t(ar, en)}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            {t('الحجم', 'Size')}
            <input data-testid="input-pointer-size" type="range" min={8} max={48} value={p.size} onChange={(e) => r.setPresenter({ size: Number(e.target.value) })} className="accent-[hsl(var(--gold))] w-32" />
            <span className="font-mono-num text-xs w-6">{p.size}</span>
          </label>
          <label className="flex min-w-56 flex-1 items-center gap-2 text-sm">
            <span className="shrink-0">{t('مدة خط الليزر', 'Laser line duration')}</span>
            <input data-testid="input-pointer-trail-duration" type="range"
              min={MIN_PRESENTER_LASER_TRAIL_DURATION_SECONDS} max={MAX_PRESENTER_LASER_TRAIL_DURATION_SECONDS}
              value={p.trailDurationSeconds}
              onChange={(e) => r.setPresenter({ trailDurationSeconds: Number(e.target.value) })}
              className="min-w-0 flex-1 accent-[hsl(var(--gold))]" />
            <span className="w-10 shrink-0 text-end font-mono-num text-xs">{p.trailDurationSeconds} {t('ث', 's')}</span>
          </label>
          <div className={cn('flex items-center gap-1.5', p.style === 'laser' && 'opacity-40')} role="radiogroup" aria-label={t('اللون', 'Color')}>
            {POINTER_COLORS.map((col) => (
              <button key={col} type="button" role="radio" aria-checked={p.color === col} aria-label={col} data-testid={`pointer-color-${col.slice(1)}`} disabled={p.style === 'laser'} onClick={() => r.setPresenter({ color: col })}
                className={cn('size-7 rounded-full ring-offset-2 ring-offset-[hsl(219_40%_11%)]', p.color === col && 'ring-2 ring-[hsl(var(--gold))]')} style={{ background: col }} />
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" data-testid="checkbox-pointer-visible" checked={p.visible} onChange={(e) => r.setPresenter({ visible: e.target.checked })} className="accent-[hsl(var(--gold))]" />
            {t('إظهار المؤشر', 'Show pointer')}
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-border p-4 space-y-3">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold flex items-center gap-2 flex-1"><Keyboard className="size-4 text-[hsl(184_50%_60%)]" />{t('الاختصارات وجهاز التحكم', 'Shortcuts & remote')}</h3>
          <button type="button" data-testid="button-reset-shortcuts" onClick={() => { stop(); r.resetDefaults(); }} className="h-8 px-3 rounded-lg bg-secondary text-xs flex items-center gap-1.5 hover:bg-secondary/75"><RotateCcw className="size-3.5" />{t('استعادة الافتراضي', 'Reset defaults')}</button>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">{t('اضغط «التقاط» ثم زر الريموت أو المفتاح. يسجّل التطبيق ما يبلّغ عنه المتصفح فقط؛ بعض أزرار الريموت (الطاقة، الصوت، الرئيسية، أزرار النظام) قد يلتقطها Windows أو المتصفح ولا تصل للتطبيق أبداً، ولا يمكن ربطها. أزرار الريموت التي ترسل حركة ماوس فقط لا تظهر كمفاتيح.', 'Press Capture, then the remote button. Only keys the browser reports can be recorded; some remote buttons (power, volume, home, system keys) may be consumed by Windows or the browser and never arrive. Buttons that only move the mouse are not keys.')}</p>
        <section data-testid="air-keyboard-controls" className="grid gap-3 rounded-lg border border-border bg-background/40 p-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <h4 className="text-sm font-semibold">{t('لوحة مفاتيح Air Keyboard والريموت', 'Air Keyboard & remote control')}</h4>
            <p data-testid="text-arrow-navigation-help" className="mt-1 text-xs text-muted-foreground">
              {r.arrowNavigationMode === 'smart'
                ? t('ذكي: يتبع اتجاه العرض المختار؛ رأسيًا ↑↓ للتمرير، وأفقيًا ←→ لتقليب الصفحات. PageUp/Down للتنقل دائمًا.', 'Smart: follows the selected viewer flow; vertical uses ↑↓ to scroll, horizontal uses ←→ to turn pages. PageUp/Down always navigate.')
                : r.arrowNavigationMode === 'page'
                  ? t('تقليب الصفحات: ←↑ للسابق و→↓ للتالي. PageUp/Down يظلان يعملان.', 'Page navigation: ←↑ previous, →↓ next. PageUp/Down remain available.')
                  : t('تحريك المستند: الأسهم تحرك الصفحة فعليًا أفقيًا ورأسيًا. PageUp/Down للتنقل بين الصفحات.', 'Pan: arrows move the document on the corresponding physical axis. PageUp/Down navigate pages.')}
              {' '}{t('وتظل الأسهم للتحرير عند التركيز داخل حقل كتابة.', 'Arrows remain available to edit text when an input has focus.')}
            </p>
            <p data-testid="text-live-key-test" aria-live="polite" className="mt-2 text-xs font-mono-num text-[hsl(var(--petrol))]">
              {lastKey
                ? `${t('آخر مفتاح وصل', 'Last key received')}: ${comboLabel(lastKey)} · key="${lastKey.key}" · code="${lastKey.code || '-'}"`
                : t('اضغط أي مفتاح من الريموت لاختبار ما يصل فعليًا.', 'Press a remote key to see what the app actually receives.')}
            </p>
          </div>
          <label className="grid gap-1.5 text-xs sm:min-w-52">
            <span className="font-medium">{t('سلوك الأسهم', 'Arrow-key behavior')}</span>
            <select data-testid="select-arrow-navigation-mode" aria-label={t('سلوك الأسهم', 'Arrow-key behavior')}
              value={r.arrowNavigationMode} onChange={(event) => r.setArrowNavigationMode(event.target.value as 'smart' | 'page' | 'pan')}
              className="h-9 rounded-lg border border-border bg-background px-2 text-sm outline-none focus:border-ring">
              <option value="smart">{t('ذكي حسب اتجاه العرض', 'Smart by viewer flow')}</option>
              <option value="page">{t('تقليب الصفحات', 'Page navigation')}</option>
              <option value="pan">{t('تحريك المستند', 'Pan document')}</option>
            </select>
          </label>
          <button type="button" data-testid="button-presentation-remote-mode" aria-pressed={p.presentationMode}
            onClick={() => r.setPresenter({ presentationMode: !p.presentationMode })}
            className={cn('min-h-10 rounded-lg border px-3 text-xs font-semibold', p.presentationMode ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.16)] text-foreground' : 'border-border hover:bg-secondary')}>
            {p.presentationMode ? t('وضع العرض مفعل', 'Presentation mode on') : t('تفعيل وضع العرض', 'Enable presentation mode')}
          </button>
        </section>
        {anyConflict && (
          <p role="alert" data-testid="text-shortcut-conflict" className="text-xs rounded-lg px-3 py-2 bg-[hsl(5_45%_16%)] text-[hsl(5_70%_80%)] flex items-center gap-2"><AlertTriangle className="size-4 shrink-0" />{t('يوجد مفتاح مربوط بأكثر من إجراء؛ لن يعمل أي منهما حتى تزيل التعارض.', 'A key is bound to several actions; none of them will run until resolved.')}</p>
        )}
        <ul className="divide-y divide-border/60">
          {ACTIONS.map((a) => {
            const k = r.bindings[a.id];
            const clash = others(a.id, k);
            const isCap = capturing === a.id;
            const detClash = isCap && detected ? others(a.id, detected) : [];
            const detBuiltin = isCap && detected ? builtinFor(detected) : undefined;
            return (
              <li key={a.id} className="py-2" data-testid={`row-shortcut-${a.id}`}>
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-sm">{t(a.ar, a.en)}</span>
                  <kbd dir="ltr" data-testid={`text-binding-${a.id}`} className={cn('font-mono-num text-[11px] px-2 py-1 rounded min-w-12 text-center', k ? 'bg-secondary' : 'text-muted-foreground border border-dashed border-border', clash.length && 'ring-1 ring-[hsl(5_70%_60%)]')}>{k ? comboLabel(k) : t('غير مربوط', 'Unbound')}</kbd>
                  <button type="button" data-testid={`button-capture-${a.id}`} onClick={() => (isCap ? stop() : start(a.id))} aria-pressed={isCap}
                    className={cn('h-8 px-2.5 rounded-lg text-xs border transition-colors', isCap ? 'border-[hsl(var(--gold))] text-[hsl(var(--gold))]' : 'border-border hover:bg-secondary')}>{isCap ? t('إلغاء', 'Cancel') : t('التقاط', 'Capture')}</button>
                  <button type="button" data-testid={`button-unbind-${a.id}`} aria-label={t('إلغاء الربط', 'Unbind')} title={t('إلغاء الربط', 'Unbind')} disabled={!k} onClick={() => r.setBinding(a.id, null)} className="size-8 grid place-items-center rounded-lg hover:bg-secondary disabled:opacity-30"><Unlink className="size-3.5" /></button>
                </div>
                {clash.length > 0 && !isCap && (
                  <p className="text-[11px] text-[hsl(5_70%_72%)] mt-1">{t('تعارض مع', 'Conflicts with')}: {clash.map(name).join('، ')}</p>
                )}
                {isCap && (
                  <div role="status" aria-live="assertive" data-testid="status-capture" className="mt-2 rounded-lg border border-[hsl(var(--gold)/0.5)] bg-[hsl(var(--gold)/0.08)] p-3 text-sm space-y-2">
                    {!detected ? (
                      <p className="flex items-center gap-2"><span className="size-2 rounded-full bg-[hsl(var(--gold))] pulse-dot" />{t('اضغط المفتاح أو زر الريموت الآن…', 'Press key / button now…')} <span className="font-mono-num text-xs text-muted-foreground ms-auto">{left}s</span></p>
                    ) : (
                      <>
                        <p className="flex items-center gap-2">{t('تم اكتشاف', 'Detected')}: <kbd dir="ltr" data-testid="text-detected-key" className="font-mono-num px-2 py-0.5 rounded bg-secondary">{comboLabel(detected)}</kbd>
                          <span dir="ltr" className="text-[10.5px] text-muted-foreground font-mono-num">key="{detected.key}" code="{detected.code || '-'}"</span></p>
                        {detClash.length > 0 && <p className="text-xs text-[hsl(5_70%_75%)] flex items-center gap-1.5"><AlertTriangle className="size-3.5" />{t('مستخدم حالياً لـ', 'Already used by')}: {detClash.map(name).join('، ')} — {t('لن يعمل أي منهما حتى تزيل أحد الربطين.', 'neither will run until one is unbound.')}</p>}
                        {detBuiltin && <p className="text-xs text-amber-300 flex items-center gap-1.5"><AlertTriangle className="size-3.5" />{t('يستبدل الاختصار المدمج', 'Overrides built-in')}: {t(detBuiltin.ar, detBuiltin.en)}</p>}
                        <div className="flex gap-2">
                          <button type="button" data-testid="button-capture-save" onClick={save} className="h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs">{t('حفظ', 'Save')}</button>
                          <button type="button" data-testid="button-capture-retry" onClick={() => start(a.id)} className="h-8 px-3 rounded-lg bg-secondary text-xs">{t('إعادة الالتقاط', 'Try again')}</button>
                          <button type="button" data-testid="button-capture-cancel" onClick={stop} className="h-8 px-3 rounded-lg bg-secondary text-xs flex items-center gap-1"><X className="size-3" />{t('إلغاء', 'Cancel')}</button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-[11px] text-muted-foreground">{t('اختصارات ثابتة: Ctrl+= / Ctrl+- تكبير، Ctrl+0 ملاءمة، Ctrl+S حفظ، Delete حذف المحدد، T/L/A/R/O للنص والأشكال. الأسهم للتمرير، PageUp / PageDown للصفحات، وHome / End للبداية والنهاية. في وضع العرض تعمل الأسهم حتى مع تركيز زر غير قابل للتحرير. في ملء الشاشة قد يستهلك المتصفح Esc للخروج.', 'Fixed: Ctrl+= / Ctrl+- zoom, Ctrl+0 fit, Ctrl+S save, Delete, T/L/A/R/O text & shapes. Arrows scroll, PageUp/PageDown change pages, Home/End go to the start/end. Presentation mode keeps navigation working when a non-editable button has focus. In fullscreen the browser may consume Esc to exit.')}</p>
      </section>
    </div>
  );
}

export function ShortcutSettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useSettings();
  const { capturingRef } = useRemote();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ToolSettingsPanel asChild variant="dialog">
      <DialogContent dir="rtl" data-testid="dialog-shortcut-settings" onEscapeKeyDown={(e) => { if (capturingRef.current) e.preventDefault(); }}
        className={cn(dialogRtl, 'max-w-2xl')}>
        <DialogHeader className="text-start">
          <DialogTitle className="font-display text-2xl">{t('الاختصارات والريموت ومؤشر العرض', 'Shortcuts, remote & pointer')}</DialogTitle>
          <DialogDescription>{t('تُحفظ على هذا الجهاز فقط.', 'Saved on this device only.')}</DialogDescription>
        </DialogHeader>
        <ShortcutSettingsPanel />
      </DialogContent>
      </ToolSettingsPanel>
    </Dialog>
  );
}
