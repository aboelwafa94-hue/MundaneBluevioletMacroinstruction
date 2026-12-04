import { useState } from 'react';
import { RotateCcw, WandSparkles } from 'lucide-react';
import { useSettings } from '@/lib/settings';
import {
  TACT_GESTURE_ACTIONS,
  resetInputModeButtonPosition,
  type TactGestureId,
  type TactInputShortcutSettings,
} from '@/lib/tact-input-shortcuts';
import { useTactInputShortcutSettings } from '@/lib/tact-input-shortcuts-store';
import { cn } from '@/lib/utils';

function PointerEventProbe() {
  const { t } = useSettings();
  const [sample, setSample] = useState('لم يصل حدث بعد');
  const describe = (event: React.PointerEvent<HTMLDivElement>, name: string) => {
    setSample(`${name} · pointerType=${event.pointerType || 'غير معروف'} · button=${event.button} · buttons=${event.buttons} · primary=${event.isPrimary ? 'true' : 'false'}`);
  };
  return (
    <div
      data-testid="tact-pointer-event-probe"
      role="group"
      aria-label={t('اختبار حدث القلم', 'Pointer event test')}
      onPointerDown={(event) => {
        describe(event, 'down');
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Some drivers do not support pointer capture. */ }
      }}
      onPointerUp={(event) => describe(event, 'up')}
      onPointerCancel={(event) => describe(event, 'cancel')}
      className="touch-none select-none rounded-lg border border-dashed border-[hsl(var(--petrol)/.55)] bg-background/50 p-3 text-center text-xs text-muted-foreground"
    >
      <span className="mb-1 block font-semibold text-foreground">{t('اختبر هنا ما يرسله القلم فعليًا', 'Test the actual pointer event here')}</span>
      <span>{t('المس بالقلم مرة أو حرّكه؛ نعرض نوع الحدث كما يبلّغ عنه Windows والمتصفح.', 'Tap or move the stylus; this reports the event type received from Windows and the browser.')}</span>
      <code dir="ltr" data-testid="tact-pointer-event-value" aria-live="polite" className="mt-2 block break-all rounded bg-secondary px-2 py-1.5 font-mono-num text-[11px] text-foreground">{sample}</code>
    </div>
  );
}

export function TactInputShortcutsSettings({ onSettingsChange }: { onSettingsChange?: () => void }) {
  const { t } = useSettings();
  const [settings, setSettings, resetSettings] = useTactInputShortcutSettings();
  const enabledCount = Number(settings.longPress.enabled) + Number(settings.doubleClick.enabled);
  const sameActionConflict = enabledCount === 2 && settings.longPress.action === settings.doubleClick.action;
  const applySettings = (next: TactInputShortcutSettings) => {
    setSettings(next);
    onSettingsChange?.();
  };
  const restoreModeButtonPosition = () => {
    resetInputModeButtonPosition(window.localStorage);
    window.dispatchEvent(new Event('aew:input-mode-button-position-change'));
    onSettingsChange?.();
  };
  const updateBinding = (id: TactGestureId, patch: Partial<TactInputShortcutSettings[TactGestureId]>) => {
    applySettings({ ...settings, [id]: { ...settings[id], ...patch } });
  };
  const renderGesture = (id: TactGestureId, title: string, description: string) => {
    const binding = settings[id];
    return (
      <section key={id} data-testid={`tact-gesture-${id}`} className="space-y-3 rounded-lg border border-border bg-background/40 p-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-semibold">{title}</h4>
            <p className="mt-1 text-xs text-muted-foreground">{description}</p>
          </div>
          <label className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs">
            <input
              type="checkbox"
              data-testid={`toggle-tact-gesture-${id}`}
              checked={binding.enabled}
              onChange={(event) => updateBinding(id, { enabled: event.target.checked })}
              className="accent-[hsl(var(--petrol))]"
            />
            {binding.enabled ? t('مفعّل', 'Enabled') : t('متوقف', 'Off')}
          </label>
        </div>
        <label className={cn('grid gap-2 sm:grid-cols-[120px_minmax(0,1fr)] sm:items-center', !binding.enabled && 'opacity-80')}>
          <span className="text-xs text-muted-foreground">{t('الوظيفة المرتبطة', 'Assigned action')}</span>
          <select
            data-testid={`select-tact-gesture-action-${id}`}
            value={binding.action}
            onChange={(event) => updateBinding(id, { action: event.target.value as TactInputShortcutSettings[TactGestureId]['action'] })}
            className="h-9 min-w-0 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-ring"
          >
            {TACT_GESTURE_ACTIONS.map((action) => <option key={action.id} value={action.id}>{t(action.ar, action.en)}</option>)}
          </select>
        </label>
      </section>
    );
  };

  return (
    <section
      id="tact-input-shortcuts"
      data-setting-id="tact-input-shortcuts"
      className="scroll-mt-8 space-y-4 rounded-xl border border-border bg-card/50 p-4"
    >
      <header>
        <h3 className="flex items-center gap-2 font-semibold"><WandSparkles className="size-4 text-[hsl(var(--gold))]" />اختصارات إيماءات قلم TACT</h3>
        <p className="mt-1 text-xs text-muted-foreground">اختيارية ومحفوظة محليًا. لا تحتاج إلى زر جانبي أو حساسية ضغط.</p>
      </header>
      <div className="space-y-4" data-testid="tact-input-shortcuts-settings">
        <div className="rounded-lg border border-[hsl(var(--gold)/.35)] bg-[hsl(var(--gold)/.06)] p-3 text-xs leading-relaxed text-muted-foreground">
          <p className="font-semibold text-foreground">الضغط المطوّل يبدّل الأداة مؤقتًا في WRITE، ويعمل كأمر في SCROLL.</p>
          <p className="mt-1">في WRITE اختر الممحاة أو التبديل بين القلم والممحاة أو الأداة السابقة. إذا تحرك القلم أكثر من 8 بكسل يبدأ الرسم فورًا بالأداة الحالية؛ وإذا ظل ثابتًا حتى انتهاء المدة، تعمل الأداة البديلة حتى رفع القلم ثم تعود الأداة الأصلية. النقر المزدوج يعمل في SCROLL فقط.</p>
          <p className="mt-1">الأزرار واللمس العادي لا يشغّلان اختصار القلم. يعتمد التطبيق على نوع المؤشر وحالة الأزرار التي يبلّغ عنها النظام، ولا يفترض نوعًا أو ضغطًا معينًا لقلم TACT.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs">
            <span className="flex justify-between"><span>مدة الضغط المطوّل</span><span className="font-mono-num">{settings.longPressMs} ms</span></span>
            <input
              data-testid="slider-tact-long-press-duration"
              type="range" min={300} max={2000} step={50} value={settings.longPressMs}
              onChange={(event) => applySettings({ ...settings, longPressMs: Number(event.target.value) })}
              className="w-full accent-[hsl(var(--petrol))]"
            />
          </label>
          <label className="space-y-1.5 text-xs">
            <span className="flex justify-between"><span>نافذة النقر المزدوج</span><span className="font-mono-num">{settings.doubleClickMs} ms</span></span>
            <input
              data-testid="slider-tact-double-click-window"
              type="range" min={150} max={400} step={25} value={settings.doubleClickMs}
              onChange={(event) => applySettings({ ...settings, doubleClickMs: Number(event.target.value) })}
              className="w-full accent-[hsl(var(--petrol))]"
            />
          </label>
        </div>

        <div className="space-y-3">
          {renderGesture('longPress', 'ضغط مطوّل', 'ثبّت المؤشر دون حركة حتى تنتهي المدة المحددة.')}
          {renderGesture('doubleClick', 'نقر مزدوج', 'نقرتان متتاليتان في الموضع نفسه تقريبًا وبنوع المؤشر نفسه.')}
        </div>

        {sameActionConflict && (
          <p role="status" data-testid="tact-gesture-conflict" className="rounded-lg border border-[hsl(var(--gold)/.4)] bg-[hsl(var(--gold)/.08)] p-3 text-xs text-foreground">
            الإيماءتان مفعّلتان للوظيفة نفسها؛ غيّر أحد الربطين أو أوقفه لتجنب التكرار.
          </p>
        )}
        {enabledCount > 0 && (
          <p className="rounded-lg border border-border bg-background/30 p-3 text-xs leading-relaxed text-muted-foreground">
            قد تستهلك الإيماءة نقرة ثابتة أو ضغطًا مطوّلًا في مساحة المستند أثناء SCROLL. أوقفها إذا تعارضت مع طريقة التصفح لديك.
          </p>
        )}

        <PointerEventProbe />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <span className="text-xs text-muted-foreground">الإعدادات الافتراضية توقف الإيماءتين؛ زر الوضع العائم والاختصارات الحالية يظلان متاحين.</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="button-reset-tact-input-shortcuts"
              onClick={() => { resetSettings(); onSettingsChange?.(); }}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-secondary px-3 text-xs hover:bg-secondary/75"
            >
              <RotateCcw className="size-3.5" />
              استعادة اختصارات TACT
            </button>
            <button
              type="button"
              data-testid="button-reset-mode-button-position"
              onClick={restoreModeButtonPosition}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs hover:bg-secondary/75"
            >
              <RotateCcw className="size-3.5" />
              إعادة موضع زر WRITE/SCROLL
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * The floating WRITE / SCROLL button exists on every platform, so its position
 * reset is its own card instead of living inside the Windows-only TACT gestures.
 */
export function ModeButtonPositionSettings({ onSettingsChange }: { onSettingsChange?: () => void }) {
  const { t } = useSettings();
  return (
    <section data-testid="mode-button-position-settings" className="rounded-xl border border-border bg-background/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">{t('موضع زر WRITE / SCROLL العائم', 'Floating WRITE / SCROLL button position')}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('اسحب الزر إلى أي موضع ويُحفظ تلقائيًا. هذا الزر يعيده إلى موضعه الأول.', 'Drag the button anywhere and it saves itself. This restores the default position.')}
          </p>
        </div>
        <button
          type="button"
          data-testid="button-reset-mode-button-position-card"
          onClick={() => { resetInputModeButtonPosition(window.localStorage); window.dispatchEvent(new Event('aew:input-mode-button-position-change')); onSettingsChange?.(); }}
          className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg border border-border px-3 text-xs hover:bg-secondary/75"
        >
          <RotateCcw className="size-3.5" />
          {t('إعادة الموضع', 'Reset position')}
        </button>
      </div>
    </section>
  );
}
