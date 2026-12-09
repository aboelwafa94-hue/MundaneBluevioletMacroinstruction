import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useLocation } from 'wouter';
import { FullscreenToggleButton } from '@/components/fullscreen-toggle-button';
import { useFullscreenContainer } from '@/hooks/use-fullscreen-container';
import {
  ArrowLeft, BookOpen, ChevronDown, CircleHelp, Gauge, Globe2, Minus, Pause,
  Play, RotateCcw, Sun, Telescope, ZoomIn, ZoomOut,
} from 'lucide-react';
import { useSettings } from '@/lib/settings';
import {
  ASTRONOMY_SOURCES, ECLIPSE_FACTS, PLANETS, PLANET_BY_ID, SEASONAL_FACT,
  clamp, moonIllumination, moonPhaseName, orbitRadius, planetDisplayDiameter,
  planetPosition, seasonForOrbitAngle,
  type Hemisphere, type PlanetFact, type PlanetId, type SolarScaleMode,
} from '@/lib/astronomy-model';

type Lesson = 'system' | 'rotation' | 'seasons' | 'moon' | 'solar' | 'lunar';

const LESSONS: { id: Lesson; ar: string; en: string; number: string }[] = [
  { id: 'system', ar: 'النظام الشمسي', en: 'Solar system', number: '01' },
  { id: 'rotation', ar: 'ليل ونهار', en: 'Day & night', number: '02' },
  { id: 'seasons', ar: 'الفصول', en: 'Seasons', number: '03' },
  { id: 'moon', ar: 'أطوار القمر', en: 'Moon phases', number: '04' },
  { id: 'solar', ar: 'كسوف الشمس', en: 'Solar eclipse', number: '05' },
  { id: 'lunar', ar: 'خسوف القمر', en: 'Lunar eclipse', number: '06' },
];

function PlanetGlyph({ planet, size, selected, onClick, label, testId }: {
  planet: PlanetFact; size: number; selected: boolean; onClick: () => void; label: string; testId: string;
}) {
  return <button type="button" data-testid={testId} aria-label={label} aria-pressed={selected}
    title={label} onClick={onClick}
    className={`absolute z-[2] grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))] focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(var(--background))]`}
    style={{ left: 'var(--x)', top: 'var(--y)', width: Math.max(size + 18, 36), height: Math.max(size + 18, 36) }}>
    <span className={`block rounded-full transition-transform duration-200 ${selected ? 'scale-125 ring-2 ring-[hsl(var(--gold))] ring-offset-2 ring-offset-[hsl(var(--background))]' : 'group-hover:scale-110'}`}
      style={{ width: size, height: size, background: planet.color, boxShadow: `inset -${Math.max(1, size * .18)}px -${Math.max(1, size * .18)}px ${Math.max(2, size * .4)}px rgba(0,0,0,.38), 0 0 14px ${planet.color}50` }} />
  </button>;
}

function Sphere({ color, size, className = '' }: { color: string; size: number; className?: string }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 rounded-full ${className}`}
    style={{ width: size, height: size, background: color, boxShadow: `inset -${Math.max(2, size * .14)}px -${Math.max(2, size * .14)}px ${Math.max(4, size * .28)}px rgba(0,0,0,.42), 0 0 ${Math.max(4, size * .18)}px ${color}45` }} />;
}

export default function AstronomySimulator() {
  const { language, t } = useSettings();
  const [location, navigate] = useLocation();
  const { containerRef, isFullscreen, cssFullscreen, toggleFullscreen } = useFullscreenContainer<HTMLElement>();
  const [lesson, setLesson] = useState<Lesson>('system');
  const [selectedId, setSelectedId] = useState<PlanetId>('earth');
  const [mode, setMode] = useState<SolarScaleMode>('simplified');
  const [showNames, setShowNames] = useState(true);
  const [showOrbits, setShowOrbits] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [compareIds, setCompareIds] = useState<PlanetId[]>(['earth', 'jupiter']);
  const [orbitAngle, setOrbitAngle] = useState(0);
  const [hemisphere, setHemisphere] = useState<Hemisphere>('north');
  const [moonPhase, setMoonPhase] = useState(135);
  const [rotationAngle, setRotationAngle] = useState(0);
  const [sceneSize, setSceneSize] = useState({ width: 900, height: 564 });
  const sceneRef = useRef<HTMLDivElement>(null);
  const lastFrame = useRef<number | null>(null);
  const languageIsArabic = language === 'ar';
  const direction = languageIsArabic ? 'rtl' : 'ltr';
  const returnTo = useMemo(() => {
    const from = new URLSearchParams(location.split('?')[1] ?? '').get('from');
    return from === '/' || from === '/scientific-library' || /^\/document\/[^/?]+$/.test(from ?? '')
      ? from!
      : '/scientific-library';
  }, [location]);
  const selected = PLANET_BY_ID[selectedId];
  const text = (ar: string, en: string) => t(ar, en);
  const planetName = (planet: PlanetFact) => planet.name[language];
  const formatNumber = (value: number, maximumFractionDigits = 1) => new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-US', { maximumFractionDigits }).format(value);
  const displayRotation = selected.rotationPeriodHours < 0
    ? text(`${formatNumber(Math.abs(selected.rotationPeriodHours))} ساعة (تراجعي)`, `${formatNumber(Math.abs(selected.rotationPeriodHours))} h (retrograde)`)
    : text(`${formatNumber(selected.rotationPeriodHours)} ساعة`, `${formatNumber(selected.rotationPeriodHours)} h`);
  const center = { x: sceneSize.width / 2, y: sceneSize.height / 2 };
  const maximumBaseRadius = mode === 'relative' ? PLANETS[7].distanceAu * 7.1 : 38 + (PLANETS.length - 1) * 31;
  const sceneScale = Math.max(0.01, Math.min(
    1,
    (sceneSize.width / 2 - 42) / maximumBaseRadius,
    (sceneSize.height / 2 - 36) / maximumBaseRadius,
  ));
  const pixelsPerAu = 7.1;
  const solarPositions = useMemo(() => PLANETS.map((planet) => {
    const position = planetPosition(planet, elapsed, center.x, center.y, mode, zoom, pixelsPerAu, sceneScale);
    return {
      planet,
      ...position,
      radius: orbitRadius(planet, mode, zoom, pixelsPerAu, sceneScale),
      size: planetDisplayDiameter(planet, mode, 6 * sceneScale, sceneScale),
    };
  }), [elapsed, mode, zoom, sceneSize.width, sceneSize.height, sceneScale]);
  const moonLight = moonIllumination(moonPhase);
  const moonPhaseLabel = moonPhaseName(moonPhase, language);
  const currentSeason = seasonForOrbitAngle(orbitAngle, hemisphere, language);

  useEffect(() => {
    const node = sceneRef.current;
    if (!node) return;
    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSceneSize((current) => current.width === rect.width && current.height === rect.height
          ? current
          : { width: rect.width, height: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }
    const observer = new ResizeObserver(updateSize);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return;
    const stopForReducedMotion = (event: MediaQueryListEvent) => {
      if (event.matches) setPlaying(false);
    };
    query.addEventListener?.('change', stopForReducedMotion);
    return () => query.removeEventListener?.('change', stopForReducedMotion);
  }, []);

  useEffect(() => {
    if (!playing || lesson !== 'system') { lastFrame.current = null; return; }
    let raf = 0;
    const animate = (now: number) => {
      if (lastFrame.current !== null) {
        const delta = Math.min(now - lastFrame.current, 80);
        setElapsed((value) => value + (delta / 1000) * speed * 5);
      }
      lastFrame.current = now;
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => { cancelAnimationFrame(raf); lastFrame.current = null; };
  }, [playing, speed, lesson]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, button, [role="button"], [contenteditable="true"]')) return;
      if (event.code === 'Space' && lesson === 'system') {
        event.preventDefault();
        setPlaying((value) => !value);
      }
      if (event.key === '+' || event.key === '=') setZoom((value) => clamp(value + .1, .5, 2.5));
      if (event.key === '-') setZoom((value) => clamp(value - .1, .5, 2.5));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lesson]);

  const reset = () => {
    setElapsed(0); setZoom(1); setSpeed(1); setPlaying(false);
    setSelectedId('earth'); setMode('simplified'); setShowNames(true); setShowOrbits(true);
    setCompareIds(['earth', 'jupiter']); setOrbitAngle(0); setHemisphere('north'); setMoonPhase(0); setRotationAngle(0);
  };
  const toggleCompare = (id: PlanetId) => setCompareIds((items) => {
    if (items.includes(id)) return items.filter((item) => item !== id);
    return items.length >= 4 ? items : [...items, id];
  });
  const backToLibrary = () => navigate(returnTo);
  const sharedButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-sm transition-colors hover:border-primary/60 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40';

  return <main
    ref={containerRef}
    dir={direction}
    className={`aew-app-wallpaper-surface bg-background text-foreground ${cssFullscreen ? 'fixed inset-0 z-[100] h-[100dvh] overflow-y-auto' : 'min-h-[100dvh]'}`}
  >
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-md">
      <div className={`mx-auto flex items-center gap-3 px-3 py-2.5 sm:px-5 lg:px-8 ${isFullscreen ? 'w-full max-w-none' : 'max-w-[1500px]'}`}>
        <button type="button" data-testid="button-back-library" aria-label={text('العودة إلى المكتبة', 'Back to library')}
          onClick={backToLibrary} className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-card transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ArrowLeft className="size-4 rtl:rotate-180" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.2em] text-[hsl(var(--gold))]"><Telescope className="size-3.5" /> Abu El Wafa Studio</div>
          <h1 data-testid="text-astronomy-title" className="truncate font-display text-lg leading-tight sm:text-xl">{text('مختبر الفلك', 'Astronomy lab')}</h1>
        </div>
        <div className="flex items-center gap-2">
          <FullscreenToggleButton
            isFullscreen={isFullscreen}
            onToggle={toggleFullscreen}
            enterLabel={text('ملء الشاشة', 'Fullscreen')}
            exitLabel={text('إنهاء ملء الشاشة', 'Exit fullscreen')}
            testId="button-toggle-astronomy-fullscreen"
          />
          <div className="hidden items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-2 text-xs text-primary-foreground/80 sm:flex">
            <span className="size-1.5 rounded-full bg-[hsl(var(--gold))]" />
            {text('يعمل دون اتصال', 'Works offline')}
          </div>
        </div>
      </div>
    </header>

    <div className={`mx-auto px-3 pb-14 pt-5 sm:px-5 sm:pt-7 lg:px-8 ${isFullscreen ? 'w-full max-w-none' : 'max-w-[1500px]'}`}>
      <section className="mb-5 grid gap-4 border-b border-border pb-5 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[.17em] text-muted-foreground"><span className="font-mono-num text-[hsl(var(--gold))]">AEW / 07</span><span className="h-px w-8 bg-border" />{text('استكشف بالحركة والقياس', 'Explore through motion & measurement')}</div>
          <h2 className="max-w-3xl font-display text-3xl leading-[1.1] sm:text-4xl lg:text-5xl">{text('سماءٌ أقرب إلى الفهم.', 'Bring the sky within reach.')}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{text('مختبر تفاعلي للشرح الصفي: حرّك الكواكب، قارن أحجامها، واكتشف ما الذي يصنع الليل والفصول والكسوف.', 'An interactive classroom lab: move the planets, compare their sizes, and discover what makes day, seasons, and eclipses.')}</p>
        </div>
        <div className="flex items-center gap-3 self-start rounded-xl border border-border bg-card/60 px-3 py-2 md:self-end">
          <div className="grid size-9 place-items-center rounded-lg bg-primary/15 text-[hsl(var(--gold))]"><Globe2 className="size-4" /></div>
          <div><div className="text-xs font-medium">{text('لوحة تعليمية', 'Teaching board')}</div><div className="text-[11px] text-muted-foreground">{text('بيانات موثقة · رسوم توضيحية', 'Sourced facts · explanatory visuals')}</div></div>
        </div>
      </section>

      <nav aria-label={text('موضوعات المختبر', 'Lab topics')} className="mb-5 flex gap-2 overflow-x-auto pb-2">
        {LESSONS.map((item) => <button type="button" key={item.id} data-testid={`button-lesson-${item.id}`} aria-pressed={lesson === item.id}
          onClick={() => setLesson(item.id)} className={`min-h-11 shrink-0 rounded-xl border px-3.5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${lesson === item.id ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-card hover:bg-secondary'}`}>
          <span className={`me-2 font-mono-num text-[10px] ${lesson === item.id ? 'text-primary-foreground/70' : 'text-[hsl(var(--gold))]'}`}>{item.number}</span>{text(item.ar, item.en)}
        </button>)}
      </nav>

      {lesson === 'system' ? <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_350px]">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
            <div><h3 className="font-display text-lg">{text('مدارات الكواكب', 'Planetary paths')}</h3><p data-testid="text-model-note" className="text-xs text-muted-foreground">{text('مواضع البداية توضيحية وليست مواقع فلكية آنية.', 'Starting positions are illustrative, not live ephemerides.')}</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <button data-testid="button-toggle-orbits" type="button" aria-pressed={showOrbits} onClick={() => setShowOrbits((value) => !value)}
                className={`${sharedButton} ${showOrbits ? 'border-primary/50 text-foreground' : 'text-muted-foreground'}`}>
                <span className={`size-2 rounded-full border ${showOrbits ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold))]' : 'border-muted-foreground'}`} />{text('المدارات', 'Orbits')}
              </button>
              <button data-testid="button-toggle-names" type="button" aria-pressed={showNames} onClick={() => setShowNames((value) => !value)}
                title={text('على الهاتف يظهر اسم الكوكب المحدد فقط لتجنب تداخل الأسماء', 'On phones, only the selected planet name is shown to avoid overlap')}
                className={`${sharedButton} ${showNames ? 'border-primary/50 text-foreground' : 'text-muted-foreground'}`}>
                <span className="font-mono-num text-xs">Aa</span>{text('الأسماء', 'Names')}
              </button>
            </div>
          </div>
          <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div ref={sceneRef} className="relative min-h-[310px] overflow-hidden bg-[radial-gradient(ellipse_at_50%_50%,hsl(var(--primary)/.12),transparent_48%)] sm:min-h-[440px]" data-testid="visual-solar-system">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 13% 18%, hsl(var(--foreground) / .8) 0 1px, transparent 1.5px), radial-gradient(circle at 70% 24%, hsl(var(--foreground) / .65) 0 1px, transparent 1.5px), radial-gradient(circle at 32% 77%, hsl(var(--foreground) / .6) 0 1px, transparent 1.5px), radial-gradient(circle at 90% 69%, hsl(var(--foreground) / .7) 0 1px, transparent 1.5px)' }} />
              <svg aria-hidden="true" viewBox={`0 0 ${sceneSize.width} ${sceneSize.height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
                {showOrbits && solarPositions.map(({ planet, radius }) => <circle key={planet.id} cx={center.x} cy={center.y} r={radius}
                  fill="none" stroke="hsl(var(--foreground) / .15)" strokeWidth="1" strokeDasharray={mode === 'relative' ? 'none' : '2 4'} />)}
                <circle cx={center.x} cy={center.y} r={30 * sceneScale} fill="hsl(var(--gold) / .09)" />
                <circle cx={center.x} cy={center.y} r={13 * sceneScale} fill="hsl(var(--gold))" />
                <circle cx={center.x} cy={center.y} r={20 * sceneScale} fill="none" stroke="hsl(var(--gold) / .35)" />
              </svg>
              <div data-testid="label-sun" aria-label={text('الشمس في مركز النظام الشمسي', 'Sun at the center of the solar system')}
                className="pointer-events-none absolute z-[1] -translate-x-1/2 -translate-y-1/2 rounded-full bg-background/85 px-1.5 py-0.5 text-[10px] text-foreground shadow"
                style={{ left: `${center.x / sceneSize.width * 100}%`, top: `calc(${center.y / sceneSize.height * 100}% - ${18 * sceneScale}px)` }}>
                {text('الشمس', 'Sun')}
              </div>
              {solarPositions.map(({ planet, x, y, size }) => <div key={planet.id} className="group absolute" style={{ left: `${x / sceneSize.width * 100}%`, top: `${y / sceneSize.height * 100}%`, '--x': '0px', '--y': '0px' } as CSSProperties}>
                <PlanetGlyph planet={planet} size={size} selected={planet.id === selectedId} label={text(`اختيار ${planet.name.ar}`, `Select ${planet.name.en}`)}
                  testId={`button-select-planet-${planet.id}`} onClick={() => setSelectedId(planet.id)} />
                {showNames && <button type="button" onClick={() => setSelectedId(planet.id)} data-testid={`button-label-planet-${planet.id}`}
                  aria-label={text(`اختيار ${planet.name.ar}`, `Select ${planet.name.en}`)}
                   className={`absolute start-1/2 top-[calc(50%+22px)] z-[3] -translate-x-1/2 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedId === planet.id ? 'border-[hsl(var(--gold)/.55)] bg-background text-foreground' : 'max-sm:hidden border-border/70 bg-background/90 text-muted-foreground'}`}>
                  {planetName(planet)}
                </button>}
              </div>)}
              <div className="absolute start-3 top-3 rounded-lg border border-border/70 bg-background/80 px-2.5 py-1.5 text-[10px] text-muted-foreground backdrop-blur-sm">{mode === 'relative' ? text('المسافة المدارية: مقياس خطي', 'Orbital distance: linear scale') : text('المسافة المدارية: تخطيط توضيحي', 'Orbital distance: illustrative spacing')}</div>
              <div className="absolute bottom-3 end-3 rounded-lg bg-background/80 px-2 py-1 text-[10px] text-muted-foreground">{formatNumber(elapsed, 0)} {text('يوم أرضي', 'Earth days')}</div>
            </div>
            <aside className="border-t border-border bg-background/40 p-4 lg:border-s lg:border-t-0">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div><div className="text-[10px] uppercase tracking-[.16em] text-[hsl(var(--gold))]">{text('بطاقة الكوكب', 'Planet card')}</div><h3 data-testid="text-selected-planet" className="mt-1 font-display text-2xl">{planetName(selected)}</h3></div>
                <Sphere color={selected.color} size={28} className="mt-1" />
              </div>
              <p data-testid="text-planet-fact" className="mb-4 text-sm leading-6 text-muted-foreground">{selected.fact[language]}</p>
              <a data-testid="link-planet-source" href={ASTRONOMY_SOURCES[0].url} target="_blank" rel="noreferrer"
                className="mb-3 inline-flex min-h-9 items-center text-[11px] text-muted-foreground underline decoration-border underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {text('مصدر بيانات الكوكب: NASA', 'Planet data source: NASA')}
              </a>
              <dl className="space-y-0 border-y border-border">
                {[
                  ['diameter', text('القطر', 'Diameter'), `${formatNumber(selected.diameterKm, 0)} ${text('كم', 'km')}`],
                  ['distance', text('البعد عن الشمس', 'Distance from Sun'), `${formatNumber(selected.distanceAu, 3)} AU`],
                  ['orbit-period', text('مدة المدار', 'Orbital period'), `${formatNumber(selected.orbitalPeriodDays)} ${text('يوم', 'days')}`],
                  ['rotation', text('الدوران المحوري', 'Rotation'), displayRotation],
                  ['axial-tilt', text('ميل المحور', 'Axial tilt'), `${formatNumber(selected.axialTiltDegrees)}°`],
                ].map(([id, label, value]) => <div key={id} className="flex items-center justify-between gap-2 border-b border-border/70 py-2.5 last:border-b-0"><dt className="text-[11px] text-muted-foreground">{label}</dt><dd data-testid={`readout-planet-${id}`} className="text-end font-mono-num text-xs">{value}</dd></div>)}
              </dl>
              <button data-testid="button-compare-selected" type="button" onClick={() => toggleCompare(selectedId)}
                aria-pressed={compareIds.includes(selectedId)} disabled={!compareIds.includes(selectedId) && compareIds.length >= 4}
                className={`mt-3 w-full ${sharedButton} ${compareIds.includes(selectedId) ? 'border-[hsl(var(--gold)/.6)] bg-[hsl(var(--gold)/.10)]' : ''}`}>
                {compareIds.includes(selectedId) ? text('إزالة من المقارنة', 'Remove from comparison') : text('أضف للمقارنة', 'Add to comparison')}
              </button>
            </aside>
          </div>
          <div className="border-t border-border p-3 lg:hidden">
            <label htmlFor="solar-planet-select" className="mb-1 block text-xs text-muted-foreground">{text('اختر كوكبًا لعرض بياناته', 'Choose a planet to view its facts')}</label>
            <select id="solar-planet-select" data-testid="select-planet-mobile" value={selectedId}
              onChange={(event) => setSelectedId(event.target.value as PlanetId)}
              className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {PLANETS.map((planet) => <option key={planet.id} value={planet.id}>{planetName(planet)}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-3 border-t border-border p-3 sm:flex-row sm:flex-wrap sm:items-center sm:px-4">
            <div className="flex flex-wrap items-center gap-2">
              <button data-testid="button-play-pause" type="button" onClick={() => setPlaying((value) => !value)} aria-pressed={playing} aria-label={playing ? text('إيقاف الحركة', 'Pause motion') : text('استئناف الحركة', 'Resume motion')}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {playing ? <Pause className="size-4" /> : <Play className="size-4" />}{playing ? text('إيقاف', 'Pause') : text('تحريك', 'Play')}
              </button>
              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-3 text-xs">
                <Gauge className="size-4 text-[hsl(var(--gold))]" /><span>{text('السرعة', 'Speed')}</span>
                <select data-testid="select-animation-speed" aria-label={text('سرعة الحركة', 'Animation speed')} value={speed} onChange={(event) => setSpeed(Number(event.target.value))}
                  className="max-w-24 bg-transparent py-2 font-mono-num text-xs focus-visible:outline-none">
                  {[0.5, 1, 2, 4].map((value) => <option key={value} value={value}>{value}×</option>)}
                </select>
              </label>
              <button data-testid="button-reset-simulation" type="button" onClick={reset} aria-label={text('إعادة ضبط المحاكاة', 'Reset simulation')} className={sharedButton}><RotateCcw className="size-4" /><span className="hidden sm:inline">{text('إعادة ضبط', 'Reset')}</span></button>
            </div>
            <div className="flex flex-1 items-center gap-2 sm:justify-end">
              <span className="text-xs text-muted-foreground">{text('تكبير', 'Zoom')}</span>
              <button data-testid="button-zoom-out" type="button" aria-label={text('تصغير', 'Zoom out')} onClick={() => setZoom((value) => clamp(value - .1, .5, 2.5))} disabled={zoom <= .5} className="grid size-11 place-items-center rounded-xl border border-border bg-background hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ZoomOut className="size-4" /></button>
              <input data-testid="input-zoom" aria-label={text('مستوى التكبير', 'Zoom level')} type="range" min=".5" max="2.5" step=".1" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} className="h-11 min-w-20 flex-1 accent-[hsl(var(--gold))] sm:max-w-36" />
              <button data-testid="button-zoom-in" type="button" aria-label={text('تكبير', 'Zoom in')} onClick={() => setZoom((value) => clamp(value + .1, .5, 2.5))} disabled={zoom >= 2.5} className="grid size-11 place-items-center rounded-xl border border-border bg-background hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ZoomIn className="size-4" /></button>
              <span data-testid="readout-zoom" className="w-10 text-end font-mono-num text-xs">{formatNumber(zoom, 1)}×</span>
            </div>
          </div>
        </section>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between"><div><div className="text-[10px] uppercase tracking-[.16em] text-[hsl(var(--gold))]">{text('مقياس الرسم', 'Diagram scale')}</div><h3 className="mt-1 font-display text-lg">{text('اختر طريقة العرض', 'Choose a view')}</h3></div><CircleHelp className="size-4 text-muted-foreground" /></div>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label={text('مقياس النظام الشمسي', 'Solar system scale')}>
              {(['simplified', 'relative'] as const).map((value) => <button key={value} data-testid={`button-scale-${value}`} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}
                className={`min-h-11 rounded-xl border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${mode === value ? 'border-primary bg-primary/15 text-foreground' : 'border-border bg-background hover:bg-secondary'}`}>{value === 'simplified' ? text('مبسّط', 'Simplified') : text('نسبي', 'Relative')}</button>)}
            </div>
            <p data-testid="text-scale-explanation" className="mt-3 text-xs leading-5 text-muted-foreground">
              {mode === 'simplified'
                ? text('في الوضع المبسّط لا يحافظ الرسم على المسافات أو الأقطار بمقياس واحد؛ إنه يوزّع المدارات لتسهيل المقارنة والرؤية.', 'Simplified mode preserves neither distances nor diameters to one common scale; orbital spacing is adjusted for legibility.')
                : text('في الوضع النسبي، المسافات المدارية خطية بحسب البعد عن الشمس، وأقطار الكواكب تتبع نسبها الحقيقية. نُظهر الكواكب الصغيرة بحد أدنى للحجم، والشمس بعلامة أصغر من قطرها الحقيقي؛ لذلك لا تشترك جميع الأجسام في مقياس قطري واحد.', 'Relative mode uses linear orbital distances and true diameter ratios between planets. Small planets have a minimum visible marker, and the Sun is reduced from its true diameter; therefore, not all bodies share one diameter scale.')}
            </p>
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-secondary/70 p-2.5 text-[11px] leading-5 text-muted-foreground"><Sun className="mt-0.5 size-3.5 shrink-0 text-[hsl(var(--gold))]" />{text('المسافة بين المدار والقطر خاصيتان مستقلتان: تكبير العرض يغيّر المسافات المرئية ولا يغيّر الحقائق.', 'Orbital distance and diameter are independent: zoom changes displayed spacing, not the underlying facts.')}</div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between gap-3"><div><div className="text-[10px] uppercase tracking-[.16em] text-[hsl(var(--gold))]">{text('مقارنة الأقطار', 'Diameter comparison')}</div><h3 className="mt-1 font-display text-lg">{text('فرق الحجم واضح', 'See the size difference')}</h3></div><span data-testid="readout-comparison-count" className="font-mono-num text-xs text-muted-foreground">{compareIds.length}/4</span></div>
            <div className="space-y-3">
              {compareIds.map((id) => {
                const planet = PLANET_BY_ID[id];
                return <div key={id} data-testid={`comparison-planet-${id}`} className="flex items-center gap-3">
                  <Sphere color={planet.color} size={Math.max(8, Math.min(54, planet.diameterKm / 2800))} />
                  <div className="min-w-0 flex-1"><div className="flex justify-between gap-2 text-xs"><span>{planetName(planet)}</span><span className="font-mono-num text-muted-foreground">{formatNumber(planet.diameterKm, 0)} km</span></div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-[hsl(var(--gold))]" style={{ width: `${Math.max(3.4, planet.diameterKm / 142984 * 100)}%` }} /></div></div>
                  <button data-testid={`button-remove-comparison-${id}`} type="button" aria-label={text(`إزالة ${planet.name.ar} من المقارنة`, `Remove ${planet.name.en} from comparison`)} onClick={() => toggleCompare(id)} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Minus className="size-4" /></button>
                </div>;
              })}
            </div>
            {compareIds.length < 4 && <div className="relative mt-3">
              <label className="sr-only" htmlFor="comparison-add">{text('إضافة كوكب للمقارنة', 'Add a planet to compare')}</label>
              <select id="comparison-add" data-testid="select-compare-planet" value="" onChange={(event) => { if (event.target.value) toggleCompare(event.target.value as PlanetId); }}
                className="min-h-11 w-full appearance-none rounded-xl border border-dashed border-border bg-background px-3 pe-9 text-xs text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">{text('أضف كوكبًا للمقارنة…', 'Add a planet to compare…')}</option>
                {PLANETS.filter((planet) => !compareIds.includes(planet.id)).map((planet) => <option key={planet.id} value={planet.id}>{planetName(planet)}</option>)}
              </select><ChevronDown aria-hidden="true" className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>}
            <p className="mt-3 text-[11px] leading-5 text-muted-foreground">{text('الأشرطة تتبع نسب أقطار الكواكب؛ الأجسام الصغيرة مكبّرة قليلًا لتظل مرئية، وهذا الرسم منفصل عن مقياس المدارات.', 'Bars follow planet diameter ratios; the smallest spheres are enlarged slightly for visibility. This comparison is separate from the orbit scale.')}</p>
          </section>
        </aside>
      </div> : <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="relative grid min-h-[330px] place-items-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_50%,hsl(var(--primary)/.13),transparent_58%)] p-5 sm:min-h-[430px]">
            {lesson === 'rotation' && <div className="relative grid size-64 place-items-center sm:size-80">
              <div className="absolute inset-0 rounded-full border border-dashed border-border" />
              <div className="absolute -start-1 top-1/2 z-10 h-px w-[calc(100%+8px)] -translate-y-1/2 bg-[hsl(var(--gold)/.75)]" />
              <div className="absolute start-1/2 top-0 z-10 h-full w-px -translate-x-1/2 bg-foreground/25" />
              <div dir="ltr" className="relative size-[78%] overflow-hidden rounded-full border border-sky-200/20 bg-[radial-gradient(circle_at_34%_32%,#83c5dd,#317a9e_42%,#18425e_75%)] shadow-[inset_-18px_-8px_26px_rgba(0,0,0,.5)]">
                <div className="absolute inset-y-0 right-0 w-1/2 bg-[linear-gradient(90deg,transparent,rgba(9,16,30,.88))]" />
                <span className="absolute left-1/4 top-1/3 text-[10px] text-white/90">{text('نهار', 'Day')}</span>
                <span className="absolute right-1/4 top-1/3 text-[10px] text-white/75">{text('ليل', 'Night')}</span>
                <span data-testid="marker-earth-rotation" aria-label={text('موضع نقطة على الأرض', 'Surface marker on Earth')}
                  className="absolute z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[hsl(var(--gold))] shadow"
                  style={{
                    left: `${50 + 34 * Math.cos(rotationAngle * Math.PI / 180)}%`,
                    top: `${50 + 25 * Math.sin(rotationAngle * Math.PI / 180)}%`,
                  }} />
              </div>
              <div className="absolute left-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-[hsl(var(--gold))] text-[hsl(var(--ink))] shadow"><Sun className="size-5" /></div>
              <div className="absolute start-1/2 top-[12%] z-20 size-3 -translate-x-1/2 rounded-full bg-foreground shadow" />
              <div className="absolute bottom-1 text-[10px] text-muted-foreground">{text('ضوء الشمس يسقط على نصف الأرض في كل لحظة', 'Sunlight reaches one half of Earth at a time')}</div>
            </div>}
            {lesson === 'seasons' && <div className="relative grid size-[min(82vw,380px)] place-items-center">
              <div className="absolute inset-3 rounded-full border border-dashed border-border" />
              <div className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[hsl(var(--gold))] text-[hsl(var(--ink))] shadow"><Sun className="size-6" /></div>
              <div className="absolute left-1/2 top-[5%] grid -translate-x-1/2 justify-items-center gap-1"><span className="size-2 rounded-full border border-[hsl(var(--gold))] bg-background" /><span className="text-[10px] text-muted-foreground">{text('مارس', 'March')}</span></div>
              <div className="absolute left-[5%] top-1/2 grid -translate-y-1/2 justify-items-center gap-1"><span className="size-2 rounded-full border border-[hsl(var(--gold))] bg-background" /><span className="text-[10px] text-muted-foreground">{text('يونيو', 'June')}</span></div>
              <div className="absolute bottom-[5%] left-1/2 grid -translate-x-1/2 justify-items-center gap-1"><span className="size-2 rounded-full border border-[hsl(var(--gold))] bg-background" /><span className="text-[10px] text-muted-foreground">{text('سبتمبر', 'September')}</span></div>
              <div className="absolute right-[5%] top-1/2 grid -translate-y-1/2 justify-items-center gap-1"><span className="size-2 rounded-full border border-[hsl(var(--gold))] bg-background" /><span className="text-[10px] text-muted-foreground">{text('ديسمبر', 'December')}</span></div>
              <div data-testid="marker-earth-orbit" aria-label={text('موضع الأرض في المدار', 'Earth position in orbit')}
                className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${50 + 31 * Math.cos((-orbitAngle - 90) * Math.PI / 180)}%`,
                  top: `${50 + 31 * Math.sin((-orbitAngle - 90) * Math.PI / 180)}%`,
                }}>
                <Sphere color="#4b91cb" size={30} />
                <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-12 w-0.5 -translate-x-1/2 -translate-y-1/2 rotate-[23.4deg] bg-foreground shadow-[0_0_2px_hsl(var(--background))]" />
              </div>
              <div data-testid="readout-current-season" className="absolute start-3 top-3 z-20 rounded-xl border border-[hsl(var(--gold)/.5)] bg-background/90 px-3 py-2 text-center shadow"><div className="text-[10px] text-muted-foreground">{text('الفصل في النصف', 'Season in the')}</div><div className="text-[10px] text-muted-foreground">{hemisphere === 'north' ? text('الشمالي', 'Northern hemisphere') : text('الجنوبي', 'Southern hemisphere')}</div><div className="font-display text-xl">{currentSeason}</div></div>
              <span className="absolute bottom-0 rounded-full bg-background/80 px-2 py-1 text-[10px] text-muted-foreground">{text('الرسم توضيحي وغير مرسوم بمقياس', 'Diagram is illustrative and not to scale')}</span>
            </div>}
            {lesson === 'moon' && <div className="grid justify-items-center gap-6">
              <div className="relative grid size-40 place-items-center rounded-full bg-[#a9b8b8] shadow-[inset_-18px_-12px_24px_rgba(0,0,0,.5)] sm:size-52">
                <div className="absolute inset-0 overflow-hidden rounded-full">
                  <div className="absolute inset-y-0 start-0 rounded-s-full bg-[#e6dfc6] shadow-[inset_4px_0_12px_rgba(255,255,255,.25)]" style={{ width: `${Math.max(0, Math.min(100, moonLight * 100))}%` }} />
                  <div className={`absolute inset-y-0 rounded-full bg-[#a9b8b8] transition-[inset-inline-start,width] duration-300 ${moonPhase < 180 ? 'end-0' : 'start-0'}`} style={{ width: `${Math.max(0, Math.min(100, (1 - moonLight) * 100))}%` }} />
                </div>
                <span className="absolute inset-0 rounded-full opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 34% 36%, #536266 0 5px, transparent 6px), radial-gradient(circle at 68% 63%, #536266 0 8px, transparent 9px), radial-gradient(circle at 45% 72%, #536266 0 3px, transparent 4px)' }} />
              </div>
              <div className="text-center"><div data-testid="readout-moon-phase" className="font-display text-2xl">{moonPhaseLabel}</div><div data-testid="readout-moon-illumination" className="mt-1 font-mono-num text-xs text-muted-foreground">{formatNumber(moonLight * 100)}% {text('مضاء', 'illuminated')}</div></div>
              <label className="w-full max-w-sm text-center text-xs text-muted-foreground">{text('حرّك طور القمر', 'Adjust Moon phase')}<input data-testid="input-moon-phase" type="range" aria-label={text('طور القمر', 'Moon phase')} min="0" max="360" step="1" value={moonPhase} onChange={(event) => setMoonPhase(Number(event.target.value))} className="mt-2 block h-11 w-full accent-[hsl(var(--gold))]" /></label>
            </div>}
            {(lesson === 'solar' || lesson === 'lunar') && <div className="w-full max-w-2xl">
              <div className="mb-5 text-center text-[10px] uppercase tracking-[.18em] text-muted-foreground">{text('مخطط المحاذاة — غير مرسوم بمقياس', 'Alignment diagram — not to scale')}</div>
              <div className="relative flex items-center justify-between gap-2 px-2 sm:px-8">
                <div className="absolute start-10 end-10 top-1/2 h-px bg-[hsl(var(--gold)/.5)] sm:start-16 sm:end-16" />
                <div className="relative z-10 grid justify-items-center gap-2"><Sphere color="#e9b94f" size={45} /><span className="text-xs">{text('الشمس', 'Sun')}</span></div>
                {lesson === 'solar' ? <>
                  <div className="relative z-10 grid justify-items-center gap-2"><Sphere color="#b7c2c3" size={17} /><span className="text-xs">{text('القمر', 'Moon')}</span></div>
                  <div className="relative z-10 grid justify-items-center gap-2"><Sphere color="#4b91cb" size={33} /><span className="text-xs">{text('الأرض', 'Earth')}</span></div>
                </> : <>
                  <div className="relative z-10 grid justify-items-center gap-2"><Sphere color="#4b91cb" size={33} /><span className="text-xs">{text('الأرض', 'Earth')}</span></div>
                  <div className="relative z-10 grid justify-items-center gap-2"><Sphere color="#b7c2c3" size={17} /><span className="text-xs">{text('القمر', 'Moon')}</span></div>
                </>}
              </div>
              <div className="mt-5 text-center font-mono-num text-sm text-[hsl(var(--gold))]">{ECLIPSE_FACTS[lesson].alignment[language]}</div>
              <div className="mx-auto mt-5 flex max-w-md items-center justify-center gap-2 rounded-xl border border-border bg-background/70 px-3 py-2 text-[11px] leading-5 text-muted-foreground"><span className="size-2 shrink-0 rounded-full bg-[hsl(var(--gold))]" />{text('المسافات والأحجام غير مرسومة بمقياس؛ الشعاع يوضح مسار الاصطفاف فقط.', 'Distances and sizes are not to scale; the line only indicates alignment.')}</div>
            </div>}
          </div>

          <aside className="border-t border-border p-5 lg:border-s lg:border-t-0 lg:p-6">
            <div className="mb-2 text-[10px] uppercase tracking-[.17em] text-[hsl(var(--gold))]">{text('شرح تفاعلي', 'Interactive explanation')}</div>
            {lesson === 'rotation' && <>
              <h2 className="font-display text-2xl">{text('دوران واحد، نهار وليل', 'One rotation, day and night')}</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{text('تدور الأرض حول محورها. النصف المواجه للشمس يعيش النهار، والنصف الآخر في الظل يعيش الليل. مدة دوران الأرض نحو 23.9 ساعة وفق بيانات النموذج.', 'Earth spins on its axis. The hemisphere facing the Sun has day; the other is in shadow and has night. The model lists Earth’s rotation period as about 23.9 hours.')}</p>
              <button data-testid="button-step-earth-rotation" type="button" onClick={() => setRotationAngle((value) => (value + 45) % 360)}
                className={`mt-4 ${sharedButton}`}><RotateCcw className="size-4" />{text('أدر الأرض 45°', 'Rotate Earth 45°')}</button>
              <label className="mt-3 block text-xs text-muted-foreground">
                <span className="flex justify-between gap-2"><span>{text('موضع النقطة على الأرض', 'Surface marker position')}</span><span data-testid="readout-earth-rotation">{formatNumber(rotationAngle, 0)}°</span></span>
                <input data-testid="input-earth-rotation" type="range" min="0" max="359" value={rotationAngle} aria-label={text('زاوية دوران الأرض', 'Earth rotation angle')}
                  onChange={(event) => setRotationAngle(Number(event.target.value))} className="mt-1 block h-11 w-full accent-[hsl(var(--gold))]" />
              </label>
            </>}
            {lesson === 'seasons' && <>
              <h2 className="font-display text-2xl">{text('الميل يصنع الفصول', 'Tilt makes the seasons')}</h2>
              <p data-testid="text-season-fact" className="mt-3 text-sm leading-6 text-muted-foreground">{SEASONAL_FACT[language]}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {(['north', 'south'] as const).map((side) => <button key={side} data-testid={`button-hemisphere-${side}`} type="button" aria-pressed={hemisphere === side} onClick={() => setHemisphere(side)}
                  className={`min-h-11 rounded-xl border px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${hemisphere === side ? 'border-primary bg-primary/15' : 'border-border bg-background hover:bg-secondary'}`}>{side === 'north' ? text('النصف الشمالي', 'Northern hemisphere') : text('النصف الجنوبي', 'Southern hemisphere')}</button>)}
              </div>
              <label className="mt-4 block text-xs text-muted-foreground">{text('موضع الأرض في المدار', 'Earth’s orbital position')}<input data-testid="input-orbit-angle" type="range" aria-label={text('زاوية المدار', 'Orbit angle')} min="0" max="359" value={orbitAngle} onChange={(event) => setOrbitAngle(Number(event.target.value))} className="mt-1 block h-11 w-full accent-[hsl(var(--gold))]" /></label>
              <div className="mt-3 flex justify-between font-mono-num text-[10px] text-muted-foreground"><span>0° · {text('مارس', 'March')}</span><span>90° · {text('يونيو', 'June')}</span><span>180° · {text('سبتمبر', 'September')}</span><span>270° · {text('ديسمبر', 'December')}</span></div>
            </>}
            {lesson === 'moon' && <>
              <h2 className="font-display text-2xl">{text('ضوء الشمس يتغيّر لنا', 'Sunlight changes our view')}</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{text('القمر لا يصنع ضوءه؛ نرى أجزاء مختلفة من نصفه المضاء بالشمس أثناء دورانه حول الأرض. اسحب المؤشر لملاحظة تغيّر الجزء المضاء.', 'The Moon does not make its own light. As it orbits Earth, we see different portions of its sunlit half. Drag the slider to observe the illuminated portion change.')}</p>
            </>}
            {(lesson === 'solar' || lesson === 'lunar') && <>
              <h2 className="font-display text-2xl">{ECLIPSE_FACTS[lesson].title[language]}</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{ECLIPSE_FACTS[lesson].explanation[language]}</p>
              <div className="mt-4 rounded-xl border border-[hsl(var(--gold)/.35)] bg-[hsl(var(--gold)/.08)] p-3 text-xs leading-5">{text('تنبيه علمي: مدار القمر مائل بالنسبة إلى مستوى مدار الأرض؛ لذلك لا يتكرر الكسوف أو الخسوف كل شهر.', 'Science note: the Moon’s orbit is inclined to Earth’s orbital plane, so an eclipse does not happen every month.')}</div>
            </>}
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="mb-2 flex items-center gap-2 text-xs font-medium"><BookOpen className="size-3.5 text-[hsl(var(--gold))]" />{text('مصادر للمتابعة', 'Sources for further reading')}</h3>
              <ul className="space-y-1.5">
                {ASTRONOMY_SOURCES.map((source) => <li key={source.url}><a data-testid={`link-source-${ASTRONOMY_SOURCES.indexOf(source)}`} href={source.url} target="_blank" rel="noreferrer"
                  className="text-[11px] text-muted-foreground underline decoration-border underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{source.title}</a></li>)}
              </ul>
            </div>
          </aside>
        </div>
      </section>}

      <footer className="mt-5 flex flex-col gap-2 border-t border-border pt-4 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>{text('المعلومات والرسوم محفوظة محليًا؛ لا يلزم اتصال بالإنترنت لعرض المختبر.', 'Facts and diagrams are stored locally; the lab needs no internet connection to run.')}</p>
        <p>{text('المصدر العلمي: بيانات NASA المشار إليها أعلاه.', 'Scientific sources: NASA references listed above.')}</p>
      </footer>
    </div>
  </main>;
}
