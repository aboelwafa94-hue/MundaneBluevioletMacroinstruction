export type AstronomyLanguage = 'ar' | 'en';
export type PlanetId =
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune';
export type SolarScaleMode = 'simplified' | 'relative';
export type Hemisphere = 'north' | 'south';

export type LocalizedAstronomyText = { ar: string; en: string };

export type PlanetFact = {
  id: PlanetId;
  order: number;
  name: LocalizedAstronomyText;
  diameterKm: number;
  distanceAu: number;
  orbitalPeriodDays: number;
  rotationPeriodHours: number;
  axialTiltDegrees: number;
  color: string;
  fact: LocalizedAstronomyText;
};

export const ASTRONOMY_SOURCES = [
  {
    title: 'NASA Planetary Fact Sheet',
    url: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/',
  },
  {
    title: 'NASA Planet Sizes and Locations',
    url: 'https://science.nasa.gov/solar-system/planets/planet-sizes-and-locations-in-our-solar-system',
  },
  {
    title: 'NASA: Seasons on Earth',
    url: 'https://science.nasa.gov/helio-and-you-seasons-on-earth-mars-and-beyond',
  },
  {
    title: 'NASA: Moon Phases',
    url: 'https://science.nasa.gov/moon/moon-phases',
  },
  {
    title: 'NASA: Eclipses and the Moon',
    url: 'https://science.nasa.gov/moon/eclipses',
  },
] as const;

// Diameter, orbital distance, periods, and obliquity use NASA's current
// Planetary Fact Sheet. Orbital starting angles are illustrative, not ephemerides.
export const PLANETS: readonly PlanetFact[] = [
  {
    id: 'mercury', order: 1, name: { ar: 'عطارد', en: 'Mercury' },
    diameterKm: 4879, distanceAu: 0.387, orbitalPeriodDays: 88, rotationPeriodHours: 1407.6,
    axialTiltDegrees: 0.034, color: '#9c8979',
    fact: { ar: 'أقرب الكواكب إلى الشمس وأصغر كواكب المجموعة الشمسية.', en: 'The closest planet to the Sun and the smallest planet in the solar system.' },
  },
  {
    id: 'venus', order: 2, name: { ar: 'الزهرة', en: 'Venus' },
    diameterKm: 12104, distanceAu: 0.723, orbitalPeriodDays: 224.7, rotationPeriodHours: -5832.5,
    axialTiltDegrees: 177.4, color: '#d6a65e',
    fact: { ar: 'أشد كواكب المجموعة حرارة في المتوسط؛ دورانه المحوري تراجعي مقارنة بمعظم الكواكب.', en: 'The hottest planet on average; its axial rotation is retrograde compared with most planets.' },
  },
  {
    id: 'earth', order: 3, name: { ar: 'الأرض', en: 'Earth' },
    diameterKm: 12756, distanceAu: 1, orbitalPeriodDays: 365.2, rotationPeriodHours: 23.9,
    axialTiltDegrees: 23.4, color: '#4b91cb',
    fact: { ar: 'الموطن الوحيد المعروف للحياة، ويمتلك قمراً طبيعياً واحداً.', en: 'The only known world with life and has one natural moon.' },
  },
  {
    id: 'mars', order: 4, name: { ar: 'المريخ', en: 'Mars' },
    diameterKm: 6792, distanceAu: 1.524, orbitalPeriodDays: 687, rotationPeriodHours: 24.6,
    axialTiltDegrees: 25.2, color: '#c65c44',
    fact: { ar: 'الكوكب الأحمر، وله قمران طبيعيان صغيران.', en: 'The Red Planet, with two small natural moons.' },
  },
  {
    id: 'jupiter', order: 5, name: { ar: 'المشتري', en: 'Jupiter' },
    diameterKm: 142984, distanceAu: 5.204, orbitalPeriodDays: 4331, rotationPeriodHours: 9.9,
    axialTiltDegrees: 3.1, color: '#d5a277',
    fact: { ar: 'أكبر كواكب المجموعة الشمسية، وتظهر فيه العاصفة المعروفة بالبقعة الحمراء العظيمة.', en: 'The largest planet in the solar system, home to the storm called the Great Red Spot.' },
  },
  {
    id: 'saturn', order: 6, name: { ar: 'زحل', en: 'Saturn' },
    diameterKm: 120536, distanceAu: 9.572, orbitalPeriodDays: 10747, rotationPeriodHours: 10.7,
    axialTiltDegrees: 26.7, color: '#d8c27b',
    fact: { ar: 'عملاق غازي تحيط به حلقات واسعة من الجليد والصخور والغبار.', en: 'A gas giant surrounded by broad rings of ice, rock, and dust.' },
  },
  {
    id: 'uranus', order: 7, name: { ar: 'أورانوس', en: 'Uranus' },
    diameterKm: 51118, distanceAu: 19.165, orbitalPeriodDays: 30589, rotationPeriodHours: -17.2,
    axialTiltDegrees: 97.8, color: '#75c6c5',
    fact: { ar: 'يميل محوره بنحو 98 درجة، فيدور كأنه على جانبه.', en: 'Its axis tilts by about 98 degrees, so it rotates almost on its side.' },
  },
  {
    id: 'neptune', order: 8, name: { ar: 'نبتون', en: 'Neptune' },
    diameterKm: 49528, distanceAu: 30.178, orbitalPeriodDays: 59800, rotationPeriodHours: 16.1,
    axialTiltDegrees: 28.3, color: '#496dde',
    fact: { ar: 'أبعد الكواكب الثمانية عن الشمس، ويستغرق نحو 164 سنة أرضية لإكمال مداره.', en: 'The farthest of the eight planets from the Sun; one orbit takes about 164 Earth years.' },
  },
] as const;

export const PLANET_BY_ID = Object.fromEntries(PLANETS.map((planet) => [planet.id, planet])) as Record<PlanetId, PlanetFact>;

export const SEASONAL_FACT: LocalizedAstronomyText = {
  ar: 'الفصول تنتج من ميل محور الأرض بنحو 23.4° أثناء دورانها حول الشمس، وليس من تغيّر بعدها عنها. يميل النصف الشمالي نحو الشمس في صيفه، والجنوب نحوها في شتائه.',
  en: 'Seasons result from Earth’s 23.4° axial tilt as it orbits the Sun, not from changing distance. When the Northern Hemisphere tilts toward the Sun, it is summer there and winter in the south.',
};

export const ECLIPSE_FACTS = {
  solar: {
    title: { ar: 'كسوف الشمس', en: 'Solar eclipse' },
    alignment: { ar: 'الشمس — القمر — الأرض', en: 'Sun — Moon — Earth' },
    explanation: {
      ar: 'يقع القمر بين الشمس والأرض، فيلقي ظله على جزء من الأرض. المحاذاة الدقيقة لا تحدث كل شهر لأن مدار القمر مائل عن مستوى مدار الأرض.',
      en: 'The Moon passes between the Sun and Earth and casts its shadow on part of Earth. Exact alignment does not happen every month because the Moon’s orbit is tilted relative to Earth’s orbital plane.',
    },
  },
  lunar: {
    title: { ar: 'خسوف القمر', en: 'Lunar eclipse' },
    alignment: { ar: 'الشمس — الأرض — القمر', en: 'Sun — Earth — Moon' },
    explanation: {
      ar: 'تقع الأرض بين الشمس والقمر، فيمر القمر بظل الأرض. يحدث الخسوف عند اكتمال القمر إذا تحققت المحاذاة.',
      en: 'Earth passes between the Sun and Moon, and the Moon moves through Earth’s shadow. A lunar eclipse can occur at full Moon when the alignment is right.',
    },
  },
} as const;

export function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function orbitRadius(
  planet: PlanetFact,
  mode: SolarScaleMode,
  zoom = 1,
  pixelsPerAu = 13,
  diagramScale = 1,
) {
  const radius = mode === 'relative'
    ? planet.distanceAu * pixelsPerAu
    : 38 + (planet.order - 1) * 31;
  return radius * clamp(zoom, 0.5, 2.5) * clamp(diagramScale, 0.01, 1);
}

export function planetDisplayDiameter(
  planet: PlanetFact,
  mode: SolarScaleMode,
  earthPixelSize = 4,
  diagramScale = 1,
) {
  if (mode === 'relative') return Math.max(2.5, earthPixelSize * planet.diameterKm / PLANET_BY_ID.earth.diameterKm);
  return Math.max(2.5, (7 + Math.log2(planet.diameterKm / PLANET_BY_ID.mercury.diameterKm) * 2.2) * diagramScale);
}

export function planetPosition(
  planet: PlanetFact,
  elapsedEarthDays: number,
  centerX: number,
  centerY: number,
  mode: SolarScaleMode,
  zoom = 1,
  pixelsPerAu = 13,
  diagramScale = 1,
) {
  const phase = (planet.order * 0.71) + (elapsedEarthDays / planet.orbitalPeriodDays) * Math.PI * 2;
  const radius = orbitRadius(planet, mode, zoom, pixelsPerAu, diagramScale);
  return { x: centerX + Math.cos(phase) * radius, y: centerY + Math.sin(phase) * radius };
}

export function moonIllumination(phaseDegrees: number) {
  const radians = (clamp(phaseDegrees, 0, 360) * Math.PI) / 180;
  return (1 - Math.cos(radians)) / 2;
}

export function moonPhaseName(phaseDegrees: number, language: AstronomyLanguage): string {
  const phase = ((phaseDegrees % 360) + 360) % 360;
  const index = Math.round(phase / 45) % 8;
  const names = language === 'ar'
    ? ['المحاق', 'هلال متزايد', 'التربيع الأول', 'أحدب متزايد', 'البدر', 'أحدب متناقص', 'التربيع الأخير', 'هلال متناقص']
    : ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'];
  return names[index];
}

// Angle convention for the Earth orbit demo: 0° is March equinox,
// 90° June solstice, 180° September equinox, and 270° December solstice.
export function seasonForOrbitAngle(angleDegrees: number, hemisphere: Hemisphere, language: AstronomyLanguage) {
  const normalized = ((angleDegrees % 360) + 360) % 360;
  const northIndex = Math.floor(normalized / 90) % 4;
  const order = language === 'ar' ? ['الربيع', 'الصيف', 'الخريف', 'الشتاء'] : ['Spring', 'Summer', 'Autumn', 'Winter'];
  const southIndex = (northIndex + 2) % 4;
  return order[hemisphere === 'north' ? northIndex : southIndex];
}
