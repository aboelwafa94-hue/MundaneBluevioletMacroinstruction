import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, isWindowsDesktopRuntime, readSystemControlBarSettings,
  saveSystemControlBarSettings, systemControlBarWindowSize, SYSTEM_CONTROL_BAR_KEY,
  type SystemControlBarSettings,
} from '@/lib/system-control-bar';

export function SystemControlBarSettings() {
  const [settings, setSettings] = useState(readSystemControlBarSettings);
  const supported = isWindowsDesktopRuntime();
  const isEnglish = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem('aew:settings') ?? '{}');
      return saved?.english === true || saved?.language === 'en';
    } catch { return false; }
  })();
  const t = (ar: string, en: string) => isEnglish ? en : ar;

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SYSTEM_CONTROL_BAR_KEY) setSettings(readSystemControlBarSettings());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const update = (patch: Partial<SystemControlBarSettings>) => {
    const next = saveSystemControlBarSettings({ ...settings, ...patch });
    setSettings(next);
    if (!supported) return;
    if (!next.enabled) {
      void invoke('system_bar_close').catch((error) => console.error('Could not close System Control Bar', error));
      return;
    }
    void invoke('system_bar_open').then(() => {
      const dimensions = systemControlBarWindowSize(next, false);
      const x = next.x ?? (next.edge === 'left' ? 8 : Math.max(0, window.screen.availWidth - dimensions.width - 8));
      const y = next.y ?? Math.max(8, Math.round((window.screen.availHeight - dimensions.height) / 2));
      return invoke('system_bar_set_layout', {
        x, y, ...dimensions, alwaysOnTop: next.alwaysOnTop,
      });
    }).catch((error) => console.error('Could not update System Control Bar', error));
  };

  const fieldClass = 'min-h-11 rounded-lg border border-border bg-background px-3 text-sm text-foreground';
  const toggle = (key: 'enabled' | 'draggable' | 'autoHide' | 'alwaysOnTop', label: string, detail?: string) => (
    <label key={key} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-border/70 px-3 py-2.5">
      <input type="checkbox" role="switch" data-testid={`toggle-system-bar-${key}`}
        checked={settings[key]} disabled={!supported} onChange={(event) => update({ [key]: event.target.checked })}
        className="mt-1 size-4 accent-[hsl(var(--petrol))] disabled:cursor-not-allowed disabled:opacity-50" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        {detail && <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{detail}</span>}
      </span>
    </label>
  );

  return (
    <section data-testid="system-control-bar-settings" className="space-y-3 rounded-xl border border-border/70 bg-background/50 p-4">
      <div>
        <h3 className="text-sm font-semibold">{t('إعدادات System Control Bar', 'System Control Bar settings')}</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t('شريط نظام مستقل بنافذة شفافة، يعمل في Windows وإعداداته محلية. يبقى الشريط فوق البرامج، بينما تظل تعليقات المستند داخل مساحة العمل.', 'A separate transparent system window for Windows with local settings. The bar stays over other apps; document annotations remain in the workspace.')}
        </p>
      </div>
      {!supported && (
        <p data-testid="system-bar-windows-only" role="note" className="rounded-lg bg-secondary/70 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          {t('ستظهر أوامر سطح المكتب وقائمة ابدأ عند تشغيل نسخة Windows المثبتة.', 'Desktop and Start Menu actions appear in the installed Windows app.')}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {toggle('enabled', t('إظهار السهم العائم', 'Show the floating arrow'), t('يبدأ الشريط مطويًا؛ إيقافه يغلق نافذته.', 'The bar starts collapsed; turning this off closes its window.'))}
        {toggle('draggable', t('السماح بالسحب والتحريك', 'Allow dragging'), t('اسحب مقبض الشريط لتغيير مكانه.', 'Drag the bar handle to reposition it.'))}
        {toggle('autoHide', t('الطي التلقائي', 'Auto hide'), t('يطوي قائمة الأدوات بعد 6.5 ثوانٍ من فتحها.', 'Collapses the tools after 6.5 seconds.'))}
        {toggle('alwaysOnTop', t('البقاء فوق النوافذ', 'Always on top'), t('يضبط نافذة الشريط الأصلية فوق نوافذ Windows.', 'Keeps the native control window above other Windows.'))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs font-medium">
          {t('موضع البدء', 'Starting side')}
          <select data-testid="select-system-bar-edge" value={settings.edge}
            disabled={!supported}
            onChange={(event) => update({ edge: event.target.value as SystemControlBarSettings['edge'], x: null, y: null })}
            className={fieldClass}>
            <option value="left">{t('الجانب الأيسر', 'Left side')}</option>
            <option value="right">{t('الجانب الأيمن', 'Right side')}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium">
          {t('حجم الشريط', 'Bar size')} · {settings.size} px
          <input data-testid="range-system-bar-size" type="range" min="42" max="72" step="2" value={settings.size}
            disabled={!supported}
            onChange={(event) => update({ size: Number(event.target.value) })}
            className="h-11 accent-[hsl(var(--petrol))] disabled:cursor-not-allowed disabled:opacity-50" />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium">
          {t('شفافية الخلفية', 'Background opacity')} · {settings.opacity}%
          <input data-testid="range-system-bar-opacity" type="range" min="25" max="100" step="5" value={settings.opacity}
            disabled={!supported}
            onChange={(event) => update({ opacity: Number(event.target.value) })}
            className="h-11 accent-[hsl(var(--petrol))] disabled:cursor-not-allowed disabled:opacity-50" />
        </label>
      </div>
      <button type="button" data-testid="button-system-bar-reset-position"
        disabled={!supported}
        onClick={() => update({ x: DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS.x, y: DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS.y })}
        className="min-h-10 rounded-lg border border-border px-3 text-xs font-medium hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50">
        {t('إعادة الشريط إلى موضعه الأصلي', 'Reset bar position')}
      </button>
    </section>
  );
}
