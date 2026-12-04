import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  OVERLAY_FLOATING_TOOLBAR_KEY, readOverlayFloatingToolbarSettings, writeOverlayFloatingToolbarSettings,
} from '@/lib/desktop-overlay-floating-toolbar';
import {
  DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, isWindowsDesktopRuntime, readSystemControlBarSettings,
  saveSystemControlBarSettings,
  SYSTEM_CONTROL_BAR_ACTIONS, SYSTEM_CONTROL_BAR_KEY,
  type SystemControlBarSettings,
} from '@/lib/system-control-bar';

export function SystemControlBarSettings() {
  const [settings, setSettings] = useState(readSystemControlBarSettings);
  const supported = isWindowsDesktopRuntime();
  const [overlayToolbar, setOverlayToolbar] = useState(readOverlayFloatingToolbarSettings);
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
    void invoke('system_bar_open').catch((error) => console.error('Could not open System Control Bar', error));
  };

  const setActionEnabled = (action: SystemControlBarSettings['actions'][number], enabled: boolean) => {
    const selected = new Set(settings.actions);
    if (enabled) selected.add(action);
    else selected.delete(action);
    update({ actions: SYSTEM_CONTROL_BAR_ACTIONS.filter(({ id }) => selected.has(id)).map(({ id }) => id) });
  };

  const fieldClass = 'min-h-11 rounded-lg border border-border bg-background px-3 text-sm text-foreground';
  const toggle = (key: 'enabled' | 'draggable' | 'autoHide' | 'alwaysOnTop', label: string, detail?: string) => (
    <label key={key} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-border/70 px-3 py-2.5">
      <input type="checkbox" role="switch" data-testid={`toggle-system-bar-${key}`}
        checked={settings[key]} onChange={(event) => update({ [key]: event.target.checked })}
        className="mt-1 size-4 accent-[hsl(var(--petrol))]" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        {detail && <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{detail}</span>}
      </span>
    </label>
  );

  return (
    <section data-testid="system-control-bar-settings" data-setting-id="system-control-bar-settings" className="space-y-3 rounded-xl border border-border/70 bg-background/50 p-4">
      <div>
        <h3 className="text-sm font-semibold">{t('إعدادات System Control Bar', 'System Control Bar settings')}</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t('افتحه من السهم العائم في Windows. اسحب مقبض التحريك الظاهر حتى وهو مطوي لوضعه في أي مكان، واختر الحافة لبدء التشغيل عليها.', 'Open it from its floating arrow in Windows. Drag the always-visible handle, even while collapsed, to place it anywhere; choose an edge for its startup position.')}
        </p>
      </div>
      {!supported && (
        <p data-testid="system-bar-windows-only" role="note" className="rounded-lg bg-secondary/70 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          {t('شريط النافذة المستقلة يعمل في نسخة Windows المثبتة. يمكنك تجهيز الأزرار والمظهر هنا؛ تُحفظ الإعدادات محليًا لتُستخدم عند تشغيله في Windows.', 'The separate native bar runs in the installed Windows app. Configure its buttons and appearance here; preferences are saved locally for Windows.')}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {toggle('enabled', t('إظهار السهم العائم', 'Show the floating arrow'), t('يبدأ الشريط مطويًا؛ إيقافه يغلق نافذته.', 'The bar starts collapsed; turning this off closes its window.'))}
        {toggle('draggable', t('السماح بالسحب والتحريك', 'Allow dragging'), t('اسحب مقبض الشريط لتغيير مكانه.', 'Drag the bar handle to reposition it.'))}
        {toggle('autoHide', t('الطي التلقائي', 'Auto hide'), t('يطوي قائمة الأدوات بعد 6.5 ثوانٍ من فتحها.', 'Collapses the tools after 6.5 seconds.'))}
        {toggle('alwaysOnTop', t('البقاء فوق النوافذ', 'Always on top'), t('يضبط نافذة الشريط الأصلية فوق نوافذ Windows.', 'Keeps the native control window above other Windows.'))}
      </div>
      <label className="flex items-start gap-3 rounded-xl border border-border/70 p-3 text-xs">
        <input type="checkbox" data-testid="toggle-overlay-floating-toolbar" className="mt-0.5 size-4"
          checked={overlayToolbar.enabled}
          onChange={(event) => {
            const next = writeOverlayFloatingToolbarSettings({ ...overlayToolbar, enabled: event.target.checked });
            setOverlayToolbar(next);
            try { window.dispatchEvent(new StorageEvent('storage', { key: OVERLAY_FLOATING_TOOLBAR_KEY })); } catch { /* other windows read it on their next storage event */ }
          }} />
        <span>
          <span className="block text-sm font-semibold">{t('شريط أدوات عائم داخل طبقة الرسم (تجريبي)', 'Floating toolbar inside the drawing overlay (experimental)')}</span>
          <span className="mt-1 block leading-relaxed text-muted-foreground">
            {t('إيقاف افتراضيًا. يظهر فقط في وضع الرسم على الشاشة الأولى، ويبتعد عن شريط النظام، ويخفت أثناء الكتابة. لم يُختبر على Windows بعد. في وضع التفاعل استخدم شريط النظام للعودة للرسم.', 'Off by default. Shows only in drawing mode on the first display, keeps clear of the System Bar and fades while you write. Not yet tested on Windows. In interaction mode use the System Bar to return to drawing.')}
          </span>
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs font-medium">
          {t('موضع البدء', 'Starting side')}
          <select data-testid="select-system-bar-edge" value={settings.edge}
            onChange={(event) => update({ edge: event.target.value as SystemControlBarSettings['edge'], x: null, y: null })}
            className={fieldClass}>
            <option value="left">{t('الجانب الأيسر', 'Left side')}</option>
            <option value="right">{t('الجانب الأيمن', 'Right side')}</option>
            <option value="top">{t('أعلى الشاشة', 'Top edge')}</option>
            <option value="bottom">{t('أسفل الشاشة', 'Bottom edge')}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium">
          {t('حجم الشريط', 'Bar size')} · {settings.size} px
          <input data-testid="range-system-bar-size" type="range" min="42" max="72" step="2" value={settings.size}
            onChange={(event) => update({ size: Number(event.target.value) })}
            className="h-11 accent-[hsl(var(--petrol))]" />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium">
          {t('شفافية الخلفية', 'Background opacity')} · {settings.opacity}%
          <input data-testid="range-system-bar-opacity" type="range" min="25" max="100" step="5" value={settings.opacity}
            onChange={(event) => update({ opacity: Number(event.target.value) })}
            className="h-11 accent-[hsl(var(--petrol))]" />
        </label>
      </div>
      <div className="space-y-2 rounded-xl border border-border/70 p-3">
        <div>
          <h4 className="text-sm font-semibold">{t('الأزرار الظاهرة على الشريط', 'Buttons on the bar')}</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t('فعّل الأوامر التي تحتاجها وأخفِ الباقي. يبقى مقبض السحب والسهم ظاهرين للوصول السريع.', 'Enable the commands you need and hide the rest. The drag handle and arrow stay available.')}
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {SYSTEM_CONTROL_BAR_ACTIONS.map(({ id, labelAr, labelEn }) => (
            <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border/70 px-3 py-2">
              <input type="checkbox" data-testid={`toggle-system-bar-action-${id}`}
                checked={settings.actions.includes(id)}
                onChange={(event) => setActionEnabled(id, event.target.checked)}
                className="size-4 accent-[hsl(var(--petrol))]" />
              <span className="text-sm">{t(labelAr, labelEn)}</span>
            </label>
          ))}
        </div>
      </div>
      <button type="button" data-testid="button-system-bar-reset-position"
        onClick={() => update({ x: DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS.x, y: DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS.y })}
        className="min-h-10 rounded-lg border border-border px-3 text-xs font-medium hover:bg-secondary">
        {t('إعادة الشريط إلى موضع البداية', 'Reset to starting position')}
      </button>
      <button type="button" data-testid="button-system-bar-reset-settings"
        onClick={() => update(DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS)}
        className="min-h-10 rounded-lg border border-border px-3 text-xs font-medium hover:bg-secondary">
        {t('إعادة إعدادات الشريط الافتراضية', 'Reset bar settings')}
      </button>
    </section>
  );
}
