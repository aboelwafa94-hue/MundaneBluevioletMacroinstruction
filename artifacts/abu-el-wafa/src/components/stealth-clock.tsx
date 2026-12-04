import { useEffect, useRef, useState } from 'react';
import {
  readStealthClockSettings,
  STEALTH_CLOCK_CITIES,
  STEALTH_CLOCK_EVENT,
  STEALTH_CLOCK_KEY,
  type StealthClockSettings,
} from '@/lib/stealth-clock';

const ZONE_SIZE_PX = 56;
const CENTER_ZONE_HALF_WIDTH_PX = 80;
const HIDE_AFTER_MS = 3000;

/**
 * A quiet fullscreen clock. The corner hot zone is tracked through passive
 * window listeners, so touch, pen and mouse input keep flowing to the page:
 * writing, drawing and navigation are never intercepted. The clock itself is
 * pointer-events:none and fades away after 3s without interaction.
 */
export function StealthClock({ active }: { active: boolean }) {
  const [settings, setSettings] = useState<StealthClockSettings>(readStealthClockSettings);
  const [visible, setVisible] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const hideTimer = useRef<number | null>(null);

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

  useEffect(() => {
    if (!visible) return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [visible]);

  useEffect(() => () => {
    if (hideTimer.current != null) window.clearTimeout(hideTimer.current);
  }, []);

  useEffect(() => {
    if (!active || !settings.enabled) return;
    const scheduleHide = () => {
      if (hideTimer.current != null) window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => setVisible(false), HIDE_AFTER_MS);
    };
    const inZone = (x: number, y: number) => {
      const corner = settingsRef.current.corner;
      const rtl = document.documentElement.dir === 'rtl';
      const nearTop = corner.startsWith('top');
      const nearStart = corner.endsWith('start');
      const nearLeft = rtl ? !nearStart : nearStart;
      const inX = corner.endsWith('center')
        ? Math.abs(x - window.innerWidth / 2) <= CENTER_ZONE_HALF_WIDTH_PX
        : nearLeft ? x <= ZONE_SIZE_PX : x >= window.innerWidth - ZONE_SIZE_PX;
      const inY = nearTop ? y <= ZONE_SIZE_PX : y >= window.innerHeight - ZONE_SIZE_PX;
      return inX && inY;
    };
    const reveal = () => {
      setNow(new Date());
      setVisible(true);
      scheduleHide();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      if (event.pointerType === 'pen' && (event.buttons & 1) !== 0) return;
      if (inZone(event.clientX, event.clientY)) reveal();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      if (inZone(event.clientX, event.clientY)) reveal();
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      if (hideTimer.current != null) window.clearTimeout(hideTimer.current);
    };
  }, [active, settings.enabled]);

  if (!active || !settings.enabled || !visible) return null;

  const isArabic = document.documentElement.lang?.startsWith('ar') ?? true;
  const locale = isArabic ? 'ar-EG' : 'en-GB';
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    ...(settings.showSeconds ? { second: '2-digit' as const } : {}),
    hour12: settings.hour12,
    timeZone: settings.timeZone,
  }).format(now);
  const date = new Intl.DateTimeFormat(locale, {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: settings.timeZone,
  }).format(now);
  const city = STEALTH_CLOCK_CITIES.find((entry) => entry.id === settings.cityId);

  const corner = settings.corner;
  const rtl = document.documentElement.dir === 'rtl';
  const nearTop = corner.startsWith('top');
  const nearStart = corner.endsWith('start');
  const nearLeft = rtl ? !nearStart : nearStart;
  const centered = corner.endsWith('center');
  const position: Record<string, number | string> = nearTop ? { top: 12 } : { bottom: 12 };
  if (centered) { position.left = '50%'; position.transform = 'translateX(-50%)'; }
  else position[nearLeft ? 'left' : 'right'] = 12;

  return (
    <div
      data-testid="stealth-clock"
      data-corner={corner}
      data-timezone={settings.timeZone}
      className="pointer-events-none fixed z-[80] select-none rounded-xl border border-border/30 bg-background/45 px-3 py-1.5 text-center shadow-sm backdrop-blur-sm"
      style={position}
      aria-hidden="true"
    >
      <div data-testid="stealth-clock-time" className="font-mono-num text-lg font-semibold leading-tight text-foreground/85">{time}</div>
      <div className="text-[10px] leading-tight text-muted-foreground/80">
        {date}{city ? ` · ${isArabic ? city.labelAr : city.labelEn}` : ''}
      </div>
    </div>
  );
}
