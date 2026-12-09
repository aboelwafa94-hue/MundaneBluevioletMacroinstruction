import { useEffect, useState } from 'react';
import {
  readStealthClockSettings,
  saveStealthClockSettings,
  STEALTH_CLOCK_CITIES,
  STEALTH_CLOCK_CORNERS,
  STEALTH_CLOCK_EVENT,
  STEALTH_CLOCK_KEY,
  type StealthClockCorner,
  type StealthClockSettings,
} from '@/lib/stealth-clock';

export function StealthClockSettingsCard() {
  const [settings, setSettings] = useState<StealthClockSettings>(readStealthClockSettings);
  const isEnglish = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem('aew:settings') ?? '{}');
      return saved?.english === true || saved?.language === 'en';
    } catch { return false; }
  })();
  const t = (ar: string, en: string) => isEnglish ? en : ar;
  const rtl = !isEnglish;

  useEffect(() => {
    const refresh = () => setSettings(readStealthClockSettings());
    const onStorage = (event: StorageEvent) => {
      if (event.key === STEALTH_CLOCK_KEY) refresh();
    };
    window.addEventListener(STEALTH_CLOCK_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(STEALTH_CLOCK_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = (patch: Partial<StealthClockSettings>) => {
    setSettings(saveStealthClockSettings(patch));
  };

  const cornerLabel = (corner: StealthClockCorner) => {
    const top = corner.startsWith('top');
    if (corner.endsWith('center')) return top ? t('منتصف أعلى الشاشة', 'Top center') : t('منتصف أسفل الشاشة', 'Bottom center');
    const start = corner.endsWith('start');
    const right = rtl ? start : !start;
    if (top) return right ? t('أعلى يمين الشاشة', 'Top right') : t('أعلى يسار الشاشة', 'Top left');
    return right ? t('أسفل يمين الشاشة', 'Bottom right') : t('أسفل يسار الشاشة', 'Bottom left');
  };

  const fieldClass = 'min-h-11 rounded-lg border border-border bg-background px-3 text-sm text-foreground';

  return (
    <div className="space-y-3">
      <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-border/70 px-3 py-2.5">
        <input type="checkbox" role="switch" data-testid="toggle-stealth-clock-enabled"
          checked={settings.enabled}
          onChange={(event) => update({ enabled: event.target.checked })}
          className="mt-1 size-4 accent-[hsl(var(--petrol))]" />
        <span className="space-y-0.5">
          <span className="block text-sm font-semibold">{t('تفعيل الساعة الهادئة', 'Enable the stealth clock')}</span>
          <span className="block text-xs text-muted-foreground">
            {t(
              'تظهر الساعة في ملء الشاشة عند المرور على ركن الشاشة بالماوس أو القلم أو لمسه، وتختفي بعد 3 ثوانٍ دون أن تعطل الكتابة أو الرسم.',
              'In fullscreen, the clock appears when the mouse or pen hovers the screen corner, or when you touch it, and fades after 3s without blocking writing or drawing.',
            )}
          </span>
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="block text-xs font-semibold text-muted-foreground">{t('نظام عرض الوقت', 'Time format')}</span>
          <select data-testid="select-stealth-clock-format" className={fieldClass + ' w-full'}
            value={settings.hour12 ? '12' : '24'}
            onChange={(event) => update({ hour12: event.target.value === '12' })}>
            <option value="12">{t('12 ساعة (ص/م)', '12-hour (AM/PM)')}</option>
            <option value="24">{t('24 ساعة', '24-hour')}</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-semibold text-muted-foreground">{t('المدينة (تحدد المنطقة الزمنية والتوقيت الصيفي تلقائيًا)', 'City (sets timezone and DST automatically)')}</span>
          <select data-testid="select-stealth-clock-city" className={fieldClass + ' w-full'}
            value={settings.cityId}
            onChange={(event) => {
              const city = STEALTH_CLOCK_CITIES.find((entry) => entry.id === event.target.value);
              if (city) update({ cityId: city.id, timeZone: city.timeZone });
            }}>
            {STEALTH_CLOCK_CITIES.map((city) => (
              <option key={city.id} value={city.id}>
                {isEnglish ? city.labelEn : city.labelAr} ({city.timeZone})
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-semibold text-muted-foreground">{t('ركن ظهور الساعة', 'Clock corner')}</span>
          <select data-testid="select-stealth-clock-corner" className={fieldClass + ' w-full'}
            value={settings.corner}
            onChange={(event) => update({ corner: event.target.value as StealthClockCorner })}>
            {STEALTH_CLOCK_CORNERS.map((corner) => (
              <option key={corner} value={corner}>{cornerLabel(corner)}</option>
            ))}
          </select>
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border/70 px-3">
          <input type="checkbox" role="switch" data-testid="toggle-stealth-clock-seconds"
            checked={settings.showSeconds}
            onChange={(event) => update({ showSeconds: event.target.checked })}
            className="size-4 accent-[hsl(var(--petrol))]" />
          <span className="text-sm">{t('إظهار الثواني', 'Show seconds')}</span>
        </label>
      </div>
    </div>
  );
}
