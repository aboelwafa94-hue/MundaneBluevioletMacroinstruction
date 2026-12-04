export const STEALTH_CLOCK_KEY = 'aew:stealth-clock:v1';
export const STEALTH_CLOCK_EVENT = 'aew:stealth-clock-change';

export type StealthClockCorner = 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end' | 'top-center' | 'bottom-center';

export interface StealthClockCity {
  id: string;
  labelAr: string;
  labelEn: string;
  timeZone: string;
}

export interface StealthClockSettings {
  enabled: boolean;
  hour12: boolean;
  showSeconds: boolean;
  cityId: string;
  timeZone: string;
  corner: StealthClockCorner;
}

/** City picks resolve to an IANA zone, so daylight-saving changes apply automatically. */
export const STEALTH_CLOCK_CITIES: StealthClockCity[] = [
  { id: 'cairo', labelAr: 'القاهرة', labelEn: 'Cairo', timeZone: 'Africa/Cairo' },
  { id: 'alexandria', labelAr: 'الإسكندرية', labelEn: 'Alexandria', timeZone: 'Africa/Cairo' },
  { id: 'riyadh', labelAr: 'الرياض', labelEn: 'Riyadh', timeZone: 'Asia/Riyadh' },
  { id: 'jeddah', labelAr: 'جدة', labelEn: 'Jeddah', timeZone: 'Asia/Riyadh' },
  { id: 'mecca', labelAr: 'مكة المكرمة', labelEn: 'Mecca', timeZone: 'Asia/Riyadh' },
  { id: 'medina', labelAr: 'المدينة المنورة', labelEn: 'Medina', timeZone: 'Asia/Riyadh' },
  { id: 'dubai', labelAr: 'دبي', labelEn: 'Dubai', timeZone: 'Asia/Dubai' },
  { id: 'abu-dhabi', labelAr: 'أبوظبي', labelEn: 'Abu Dhabi', timeZone: 'Asia/Dubai' },
  { id: 'doha', labelAr: 'الدوحة', labelEn: 'Doha', timeZone: 'Asia/Qatar' },
  { id: 'kuwait', labelAr: 'مدينة الكويت', labelEn: 'Kuwait City', timeZone: 'Asia/Kuwait' },
  { id: 'manama', labelAr: 'المنامة', labelEn: 'Manama', timeZone: 'Asia/Bahrain' },
  { id: 'muscat', labelAr: 'مسقط', labelEn: 'Muscat', timeZone: 'Asia/Muscat' },
  { id: 'amman', labelAr: 'عمّان', labelEn: 'Amman', timeZone: 'Asia/Amman' },
  { id: 'beirut', labelAr: 'بيروت', labelEn: 'Beirut', timeZone: 'Asia/Beirut' },
  { id: 'baghdad', labelAr: 'بغداد', labelEn: 'Baghdad', timeZone: 'Asia/Baghdad' },
  { id: 'jerusalem', labelAr: 'القدس', labelEn: 'Jerusalem', timeZone: 'Asia/Jerusalem' },
  { id: 'istanbul', labelAr: 'إسطنبول', labelEn: 'Istanbul', timeZone: 'Europe/Istanbul' },
  { id: 'london', labelAr: 'لندن', labelEn: 'London', timeZone: 'Europe/London' },
  { id: 'paris', labelAr: 'باريس', labelEn: 'Paris', timeZone: 'Europe/Paris' },
  { id: 'berlin', labelAr: 'برلين', labelEn: 'Berlin', timeZone: 'Europe/Berlin' },
  { id: 'new-york', labelAr: 'نيويورك', labelEn: 'New York', timeZone: 'America/New_York' },
];

export const STEALTH_CLOCK_CORNERS: StealthClockCorner[] = ['top-start', 'top-end', 'bottom-start', 'bottom-end', 'top-center', 'bottom-center'];

export const DEFAULT_STEALTH_CLOCK_SETTINGS: StealthClockSettings = {
  enabled: false,
  hour12: true,
  showSeconds: false,
  cityId: 'cairo',
  timeZone: 'Africa/Cairo',
  corner: 'bottom-start',
};

export function isValidTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== 'string' || timeZone.length === 0) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

function normalizeCorner(value: unknown): StealthClockCorner {
  return STEALTH_CLOCK_CORNERS.includes(value as StealthClockCorner)
    ? (value as StealthClockCorner)
    : DEFAULT_STEALTH_CLOCK_SETTINGS.corner;
}

export function normalizeStealthClockSettings(source: unknown): StealthClockSettings {
  const raw = (source && typeof source === 'object' ? source : {}) as Partial<StealthClockSettings>;
  const city = STEALTH_CLOCK_CITIES.find((entry) => entry.id === raw.cityId)
    ?? STEALTH_CLOCK_CITIES.find((entry) => entry.id === DEFAULT_STEALTH_CLOCK_SETTINGS.cityId)
    ?? STEALTH_CLOCK_CITIES[0];
  const timeZone = isValidTimeZone(raw.timeZone) ? raw.timeZone : city.timeZone;
  return {
    enabled: raw.enabled === true,
    hour12: raw.hour12 !== false,
    showSeconds: raw.showSeconds === true,
    cityId: city.id,
    timeZone,
    corner: normalizeCorner(raw.corner),
  };
}

export function readStealthClockSettings(storage: Storage = window.localStorage): StealthClockSettings {
  try {
    const saved = storage.getItem(STEALTH_CLOCK_KEY);
    return normalizeStealthClockSettings(saved ? JSON.parse(saved) : null);
  } catch {
    return { ...DEFAULT_STEALTH_CLOCK_SETTINGS };
  }
}

export function saveStealthClockSettings(
  patch: Partial<StealthClockSettings>,
  storage: Storage = window.localStorage,
): StealthClockSettings {
  const next = normalizeStealthClockSettings({ ...readStealthClockSettings(storage), ...patch });
  try {
    storage.setItem(STEALTH_CLOCK_KEY, JSON.stringify(next));
  } catch { /* Storage may be unavailable; the in-memory value still applies. */ }
  window.dispatchEvent(new Event(STEALTH_CLOCK_EVENT));
  return next;
}
