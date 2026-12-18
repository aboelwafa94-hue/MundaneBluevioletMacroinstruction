import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { useSettings } from '@/lib/settings';

type PenLogWindow = Window & { __aewPenLog?: string[] };

function stamp() {
  const d = new Date();
  return d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0');
}

/** Read-only diagnostics: shows what the pen sends to the app (native keys, buttons, devices, broadcast, web events). */
export default function PenDebugPage() {
  const { t } = useSettings();
  const [, navigate] = useLocation();
  const [lines, setLines] = useState<string[]>(() => [...((window as PenLogWindow).__aewPenLog ?? [])]);
  const [copied, setCopied] = useState(false);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  const push = useCallback((line: string) => setLines((current) => [...current.slice(-299), line]), []);

  useEffect(() => {
    const onNative = (event: Event) => push((event as CustomEvent<string>).detail);
    const onKey = (event: KeyboardEvent) => push(`${stamp()} WEBKEY ${event.type} key=${event.key} code=${event.code} keyCode=${event.keyCode}`);
    let lastButtons = 0;
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== 'pen' && event.buttons === lastButtons) return;
      if (event.type === 'pointermove' && event.buttons === lastButtons) return;
      lastButtons = event.buttons;
      push(`${stamp()} WEBPOINTER ${event.type} type=${event.pointerType} buttons=${event.buttons} button=${event.button} pressure=${event.pressure.toFixed(2)}`);
    };
    window.addEventListener('aew:pen-native', onNative);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointerenter', 'pointerleave'] as const) {
      window.addEventListener(type, onPointer, true);
    }
    return () => {
      window.removeEventListener('aew:pen-native', onNative);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointerenter', 'pointerleave'] as const) {
        window.removeEventListener(type, onPointer, true);
      }
    };
  }, [push]);

  const text = lines.join('\n');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      boxRef.current?.select();
      document.execCommand('copy');
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <main dir="rtl" data-testid="page-pen-debug" className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <button type="button" data-testid="button-pen-debug-back" onClick={() => navigate('/settings')} className="min-h-11 rounded-lg border border-border px-4">
          {t('رجوع', 'Back')}
        </button>
        <h1 className="flex-1 text-lg font-bold">{t('تشخيص القلم', 'Pen debug')}</h1>
      </div>
      <p className="rounded-lg border border-border bg-card p-3 text-sm leading-relaxed">
        {t(
          'امسح السجل، اكتب بالقلم، ثم ارفع السن مع إبقاء راحة اليد ملامسة للشاشة وحرّكها مرة. لتشخيص جسم القلم، اضغط عليه مرتين. انسخ السجل وأرسله؛ تفاصيل MotionEvent الأصلية تظهر في نسخة Android التشخيصية فقط.',
          'Clear the log, write with the pen, then lift its tip while keeping your palm on the screen and move it once. To diagnose the pen body, double-tap it. Copy and send the log; native MotionEvent details appear only in an Android diagnostic build.',
        )}
      </p>
      <div className="flex gap-2">
        <button type="button" data-testid="button-pen-debug-copy" onClick={() => { void copy(); }} className="min-h-11 flex-1 rounded-lg bg-[hsl(var(--petrol))] px-4 font-semibold text-white">
          {copied ? t('تم النسخ', 'Copied') : t('نسخ', 'Copy')}
        </button>
        <button type="button" data-testid="button-pen-debug-clear" onClick={() => { (window as PenLogWindow).__aewPenLog = []; setLines([]); }} className="min-h-11 rounded-lg border border-border px-4">
          {t('مسح', 'Clear')}
        </button>
      </div>
      <textarea ref={boxRef} data-testid="text-pen-debug-log" dir="ltr" readOnly value={text} className="min-h-[60dvh] flex-1 rounded-lg border border-border bg-background p-2 font-mono text-[11px] leading-snug" />
    </main>
  );
}
