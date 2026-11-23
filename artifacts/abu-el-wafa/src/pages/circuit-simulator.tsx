import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Activity, ArrowLeft, Battery, Cable, CircleDot, Eye, EyeOff, Gauge, Lightbulb, Minus, Plus,
  RotateCw, RotateCcw, RotateCcw as Reset, Trash2, Zap,
} from 'lucide-react';
import { useLocation } from 'wouter';
import { FullscreenToggleButton } from '@/components/fullscreen-toggle-button';
import { useFullscreenContainer } from '@/hooks/use-fullscreen-container';
import { L, useSettings } from '@/lib/settings';
import {
  calculateCircuit, CIRCUIT_PRESETS, createCircuitPreset,
  getCircuitPortIds, getCircuitPortPosition, MAX_CIRCUIT_PARTS, MAX_CIRCUIT_WIRES,
  type CircuitModel, type CircuitPart, type CircuitPartKind, type CircuitPresetId,
} from '@/lib/circuit-simulator';

const kindLabels: Record<CircuitPartKind, { ar: string; en: string }> = {
  cell: { ar: 'خلية كهربائية', en: 'Cell' },
  bulb: { ar: 'مصباح', en: 'Bulb' },
  switch: { ar: 'مفتاح', en: 'Switch' },
  resistor: { ar: 'مقاومة', en: 'Resistor' },
  ammeter: { ar: 'أميتر', en: 'Ammeter' },
  voltmeter: { ar: 'فولتميتر', en: 'Voltmeter' },
  terminal: { ar: 'نقطة توصيل', en: 'Terminal' },
};

const kindIcons: Record<CircuitPartKind, typeof Battery> = {
  cell: Battery, bulb: Lightbulb, switch: Activity, resistor: Minus,
  ammeter: Gauge, voltmeter: Zap, terminal: CircleDot,
};

const kinds: CircuitPartKind[] = ['cell', 'bulb', 'switch', 'resistor', 'ammeter', 'voltmeter', 'terminal'];
const colors: Record<CircuitPartKind, string> = {
  cell: '#c99f4b', bulb: '#d8b35f', switch: '#58b9b1', resistor: '#58b9b1',
  ammeter: '#75b7be', voltmeter: '#75b7be', terminal: '#d8b35f',
};
const boardWidth = 1000;
const boardHeight = 600;
const initialModel = (): CircuitModel => createCircuitPreset('closed');
const makeId = () => `part-${Math.random().toString(36).slice(2, 9)}`;
const formatReading = (value: number) => Number.isFinite(value) ? value.toFixed(2) : '∞';

function PartGlyph({ part, selected, showLabels, language, lit, onSelect, onStartDrag, onPort }: {
  part: CircuitPart;
  selected: boolean;
  showLabels: boolean;
  language: 'ar' | 'en';
  lit: boolean;
  onSelect: () => void;
  onStartDrag: (event: ReactPointerEvent<SVGGElement>) => void;
  onPort: (port: string) => void;
}) {
  const stroke = selected ? '#d8b35f' : '#d1d8d4';
  const accent = colors[part.kind];
  const text = kindLabels[part.kind];
  const symbol = part.kind === 'cell'
    ? <g stroke={accent} strokeWidth="3" strokeLinecap="round"><path d="M-18 0h13M5 0h13M-5-13v26M5-7v14" /></g>
    : part.kind === 'bulb'
      ? <g stroke={lit ? '#e4c16b' : accent} strokeWidth="2.5">
          <circle r="21" fill="#d8b35f" opacity={lit ? '.14' : '0'} style={{ transition: 'opacity 220ms ease' }} />
          <circle r="13" fill={lit ? 'hsl(41 55% 57% / .28)' : 'hsl(var(--card))'} stroke={lit ? '#e4c16b' : accent} style={{ transition: 'fill 220ms ease, stroke 220ms ease' }} />
          <path d="M-7-7L7 7M7-7L-7 7" /><path d="M-6 15h12M-4 19h8" />
        </g>
      : part.kind === 'switch'
        ? <g stroke={accent} strokeWidth="2.5" strokeLinecap="round"><circle cx="-16" r="3" fill={accent} /><circle cx="16" r="3" fill={accent} /><path d={part.closed ? 'M-16 0H16' : 'M-16 0L12-12'} /></g>
        : part.kind === 'resistor'
          ? <g stroke={accent} strokeWidth="2.5" fill="hsl(var(--card))"><path d="M-20 0h7l5-8 7 16 7-16 7 16 5-8h7" /></g>
          : part.kind === 'ammeter' || part.kind === 'voltmeter'
            ? <g><circle r="15" fill="hsl(var(--card))" stroke={accent} strokeWidth="2.5" /><text textAnchor="middle" dominantBaseline="central" fill={accent} fontSize="15" fontWeight="700">{part.kind === 'ammeter' ? 'A' : 'V'}</text></g>
            : <circle r="7" fill={accent} stroke="hsl(var(--card))" strokeWidth="3" />;

  return (
    <g
      transform={`translate(${part.x} ${part.y}) rotate(${part.rotation})`}
      onPointerDown={onStartDrag}
      onClick={(event) => { event.stopPropagation(); onSelect(); }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          onSelect();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`${text.en} / ${text.ar}`}
      data-testid={`canvas-part-${part.id}`}
      className="cursor-grab active:cursor-grabbing"
    >
      {selected && <rect x="-39" y="-31" width="78" height="62" rx="12" fill="none" stroke="#d8b35f" strokeDasharray="4 4" opacity=".72" />}
      {part.kind !== 'terminal' && <path d="M-34 0H-20M20 0H34" stroke={stroke} strokeWidth="2" />}
      <rect x="-28" y="-23" width="56" height="46" rx="12" fill="hsl(var(--card))" stroke={selected ? '#d8b35f' : 'hsl(var(--border))'} strokeWidth={selected ? 2 : 1.5} />
      {symbol}
      {showLabels && part.kind !== 'terminal' && (
        <text y="42" textAnchor="middle" fill="hsl(var(--foreground))" fontSize="12">{text[language]}</text>
      )}
      {getCircuitPortIds(part).map((portId) => {
        const end = portId.endsWith(':b') ? 'b' : 'a';
        const portX = part.kind === 'terminal' ? 0 : end === 'a' ? -34 : 34;
        return (
          <g key={end} transform={`translate(${portX} 0)`} onPointerDown={(event) => event.stopPropagation()}>
            <circle r="10" fill="transparent" />
            <circle
              r="5.5" fill="hsl(var(--card))" stroke={selected ? '#d8b35f' : 'hsl(var(--muted-foreground))'}
              strokeWidth="2" role="button" tabIndex={0}
              aria-label={part.kind === 'terminal' ? `${text.en} connection port` : `${text.en} ${end === 'a' ? 'left' : 'right'} port`}
              data-testid={`port-${part.id}-${end}`}
              onClick={(event) => { event.stopPropagation(); onPort(portId); }}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPort(portId); } }}
            />
          </g>
        );
      })}
    </g>
  );
}

export default function CircuitSimulator() {
  const { language, t } = useSettings();
  const [location, navigate] = useLocation();
  const { containerRef, isFullscreen, cssFullscreen, toggleFullscreen } = useFullscreenContainer<HTMLElement>();
  const isEnglish = language === 'en';
  const direction = isEnglish ? 'ltr' : 'rtl';
  const returnTo = useMemo(() => {
    const from = new URLSearchParams(location.split('?')[1] ?? '').get('from');
    return from === '/' || from === '/scientific-library' || /^\/document\/[^/?]+$/.test(from ?? '') ? from! : '/';
  }, [location]);
  const [model, setModel] = useState<CircuitModel>(initialModel);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [activePreset, setActivePreset] = useState<CircuitPresetId | null>('closed');
  const [pendingPort, setPendingPort] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);
  const boardRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ id: string; pointerId: number; dx: number; dy: number } | null>(null);
  const result = useMemo(() => calculateCircuit(model, language === 'en' ? 'en' : 'ar'), [model, language]);
  const selectedPart = model.parts.find((part) => part.id === selectedId) ?? null;

  const updatePart = (id: string, patch: Partial<CircuitPart>) => setModel((current) => ({
    ...current, parts: current.parts.map((part) => part.id === id ? { ...part, ...patch } : part),
  }));
  const addPart = (kind: CircuitPartKind) => {
    if (model.parts.length >= MAX_CIRCUIT_PARTS) {
      setLimitNotice(t('وصلت إلى الحد الأقصى وهو 32 مكوّناً.', 'The simulator limit of 32 components has been reached.'));
      return;
    }
    const part: CircuitPart = {
      id: makeId(), kind, x: 390 + (model.parts.length % 4) * 50, y: 190 + (model.parts.length % 3) * 62,
      rotation: 0, voltage: kind === 'cell' ? 1.5 : 0,
      resistance: kind === 'bulb' ? 10 : kind === 'resistor' ? 20 : 0, closed: false,
    };
    setModel((current) => ({ ...current, parts: [...current.parts, part] }));
    setSelectedId(part.id);
    setActivePreset(null);
    setLimitNotice(null);
  };
  const loadPreset = (id: CircuitPresetId) => {
    setModel(createCircuitPreset(id));
    setActivePreset(id);
    setSelectedId(null);
    setSelectedWireId(null);
    setPendingPort(null);
    setLimitNotice(null);
  };
  const removeSelected = () => {
    if (selectedWireId) {
      setModel((current) => ({ ...current, wires: current.wires.filter((wire) => wire.id !== selectedWireId) }));
      setSelectedWireId(null);
      return;
    }
    if (!selectedId) return;
    setModel((current) => ({
      parts: current.parts.filter((part) => part.id !== selectedId),
      wires: current.wires.filter((wire) => !wire.fromPort.startsWith(`${selectedId}:`) && !wire.toPort.startsWith(`${selectedId}:`)),
    }));
    setPendingPort((pending) => pending?.startsWith(`${selectedId}:`) ? null : pending);
    setSelectedId(null);
  };
  const connectPort = (port: string) => {
    setSelectedWireId(null);
    if (!pendingPort) { setPendingPort(port); return; }
    if (pendingPort === port) { setPendingPort(null); return; }
    const exists = model.wires.some((wire) =>
      (wire.fromPort === pendingPort && wire.toPort === port) || (wire.fromPort === port && wire.toPort === pendingPort));
    if (!exists && model.wires.length >= MAX_CIRCUIT_WIRES) {
      setLimitNotice(t('وصلت إلى الحد الأقصى وهو 64 سلكاً.', 'The simulator limit of 64 wires has been reached.'));
      setPendingPort(null);
      return;
    }
    if (!exists) setModel((current) => ({
      ...current, wires: [...current.wires, { id: `wire-${Date.now()}-${current.wires.length}`, fromPort: pendingPort, toPort: port }],
    }));
    setLimitNotice(null);
    setPendingPort(null);
  };
  const startDrag = (part: CircuitPart, event: ReactPointerEvent<SVGGElement>) => {
    if ((event.target as Element).closest('[role="button"]') && (event.target as Element).tagName.toLowerCase() === 'circle') return;
    event.stopPropagation();
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = (event.clientX - rect.left) * boardWidth / rect.width;
    const py = (event.clientY - rect.top) * boardHeight / rect.height;
    dragRef.current = { id: part.id, pointerId: event.pointerId, dx: px - part.x, dy: py - part.y };
    boardRef.current?.setPointerCapture(event.pointerId);
    setSelectedId(part.id);
    setSelectedWireId(null);
  };
  const onBoardMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(42, Math.min(boardWidth - 42, (event.clientX - rect.left) * boardWidth / rect.width - drag.dx));
    const y = Math.max(35, Math.min(boardHeight - 35, (event.clientY - rect.top) * boardHeight / rect.height - drag.dy));
    updatePart(drag.id, { x, y });
  };
  const portPosition = (port: string) => {
    const [id] = port.split(':');
    const part = model.parts.find((item) => item.id === id);
    if (!part) return null;
    return getCircuitPortPosition(part, port);
  };

  return (
    <main
      ref={containerRef}
      className={`aew-app-wallpaper-surface text-foreground ${cssFullscreen
        ? 'fixed inset-0 z-[100] h-[100dvh] overflow-y-auto bg-background px-4 pb-6 pt-4'
        : 'min-h-[100dvh] px-4 pb-10 pt-5 md:px-7 md:pt-7'}`}
      dir={direction}
    >
      <div className={`mx-auto ${isFullscreen ? 'w-full max-w-none' : 'max-w-[1500px]'}`}>
        <header className="mb-6 flex flex-col justify-between gap-4 border-b border-border/80 pb-5 md:flex-row md:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[.17em] text-[hsl(var(--gold))]">
              <span className="size-2 rounded-full bg-[hsl(var(--gold))]" />
              <L ar="مختبر الكهرباء" en="ELECTRICITY LAB" inline />
              <span className="text-muted-foreground">/</span>
              <L ar="محاكاة مباشرة" en="LIVE SIMULATION" inline />
            </div>
            <h1 className="font-display text-3xl leading-tight md:text-[42px]"><L ar="منضدة الدوائر" en="Circuit bench" inline /></h1>
            <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground"><L ar="ابنِ دائرة، بدّل المفتاح، وشاهد أثر كل تغيير فوراً." en="Build a circuit, flip the switch, and see every change immediately." inline /></p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button data-testid="button-back-circuit-simulator" onClick={() => navigate(returnTo)} className="flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-secondary">
              <ArrowLeft className="size-4 rtl:rotate-180" /><L ar="رجوع" en="Back" inline />
            </button>
            <button data-testid="button-toggle-labels" aria-pressed={showLabels} onClick={() => setShowLabels((value) => !value)} className="flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-secondary">
              {showLabels ? <Eye className="size-4" /> : <EyeOff className="size-4" />}<L ar={showLabels ? 'إخفاء المسميات' : 'إظهار المسميات'} en={showLabels ? 'Hide labels' : 'Show labels'} inline />
            </button>
            <button data-testid="button-reset-circuit" onClick={() => loadPreset('closed')} className="flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-secondary">
              <Reset className="size-4" /><L ar="إعادة الضبط" en="Reset" inline />
            </button>
            <FullscreenToggleButton
              isFullscreen={isFullscreen}
              onToggle={toggleFullscreen}
              enterLabel={t('ملء الشاشة', 'Fullscreen')}
              exitLabel={t('إنهاء ملء الشاشة', 'Exit fullscreen')}
              testId="button-toggle-circuit-fullscreen"
            />
          </div>
        </header>

        <div className="mb-5 grid gap-5 xl:grid-cols-[220px_minmax(0,1fr)_290px]">
          <aside className="order-2 rounded-xl border border-border bg-card p-4 xl:order-1">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold"><L ar="أضف مكوّناً" en="Add a component" inline /></h2>
              <span className="font-mono-num text-xs text-muted-foreground">{model.parts.length.toString().padStart(2, '0')}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 xl:grid-cols-1">
              {kinds.map((kind) => {
                const Icon = kindIcons[kind];
                return <button key={kind} data-testid={`button-add-${kind}`} disabled={model.parts.length >= MAX_CIRCUIT_PARTS} onClick={() => addPart(kind)} className="group flex min-h-11 items-center gap-2.5 rounded-lg border border-border/80 bg-background/40 px-3 text-start text-sm hover:border-primary/60 hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-45">
                  <Icon className="size-4 shrink-0 text-[hsl(var(--gold))]" /><span><L {...kindLabels[kind]} inline /></span><Plus className="ms-auto size-3.5 text-muted-foreground opacity-60 group-hover:opacity-100" />
                </button>;
              })}
            </div>
            <p className="mt-2 text-[10px] text-muted-foreground">
              <L ar={`حد المحاكاة: ${MAX_CIRCUIT_PARTS} مكوّناً و${MAX_CIRCUIT_WIRES} سلكاً.`} en={`Simulation limit: ${MAX_CIRCUIT_PARTS} components and ${MAX_CIRCUIT_WIRES} wires.`} inline />
            </p>
            <div className="mt-5 border-t border-border pt-4">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><L ar="تجارب جاهزة" en="STARTING POINTS" inline /></h2>
              <div className="space-y-1">
                {CIRCUIT_PRESETS.map((preset, index) => (
                  <button key={preset.id} data-testid={`button-preset-${preset.id}`} aria-pressed={activePreset === preset.id} onClick={() => loadPreset(preset.id)} className={`w-full rounded-lg px-2.5 py-2 text-start transition-colors ${activePreset === preset.id ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}>
                    <span className="flex items-center gap-2 text-sm"><span className="font-mono-num text-[10px] opacity-60">0{index + 1}</span><span className="font-medium"><L {...preset.title} inline /></span></span>
                    <span className="ms-6 block text-[11px] opacity-75"><L {...preset.description} inline /></span>
                  </button>
                ))}
              </div>
            </div>
          </aside>

          <section className="order-1 min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-sm xl:order-2" aria-label={t('لوحة الدائرة', 'Circuit canvas')}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <span className={`size-2 rounded-full ${result.isClosed ? 'bg-[hsl(160_44%_47%)]' : 'bg-[hsl(var(--gold))]'}`} />
                <span data-testid="status-circuit" className="text-sm font-medium"><L ar={result.isClosed ? 'مسار مغلق' : 'المسار مفتوح'} en={result.isClosed ? 'Closed path' : 'Open path'} inline /></span>
              <span className="text-xs text-muted-foreground">· {model.wires.length} <L ar="أسلاك" en="wires" inline /></span>
              </div>
              {limitNotice && <p role="status" aria-live="polite" className="basis-full rounded-md bg-[hsl(var(--gold)/.12)] px-3 py-2 text-xs text-[hsl(var(--gold))]">{limitNotice}</p>}
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Cable className="size-3.5" />
                <span data-testid="text-connect-instruction"><L ar={pendingPort ? 'اختر منفذاً ثانياً لإكمال السلك' : 'اختر نقطتي توصيل لرسم سلك'} en={pendingPort ? 'Choose another port to finish the wire' : 'Choose two ports to draw a wire'} inline /></span>
              </div>
            </div>
            <div className={`relative min-h-[310px] touch-none bg-[hsl(var(--background)/.45)] sm:min-h-[390px] ${isFullscreen ? 'min-h-[calc(100dvh-20rem)] sm:min-h-[calc(100dvh-17rem)]' : ''}`}>
              <svg
                ref={boardRef} viewBox={`0 0 ${boardWidth} ${boardHeight}`} preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full touch-none"
                onPointerMove={onBoardMove}
                onPointerUp={() => { dragRef.current = null; }}
                onPointerCancel={() => { dragRef.current = null; }}
                onClick={() => { setSelectedId(null); setSelectedWireId(null); }}
                aria-label={t('مساحة رسم الدائرة الكهربائية', 'Electrical circuit drawing area')}
                data-testid="canvas-circuit"
              >
                <defs>
                  <pattern id="circuit-grid" width="28" height="28" patternUnits="userSpaceOnUse">
                    <circle cx="1" cy="1" r="1" fill="hsl(var(--muted-foreground) / .22)" />
                  </pattern>
                </defs>
                <rect width={boardWidth} height={boardHeight} fill="url(#circuit-grid)" />
                {model.wires.map((wire) => {
                  const from = portPosition(wire.fromPort);
                  const to = portPosition(wire.toPort);
                  if (!from || !to) return null;
                  const active = result.isClosed;
                  return <g key={wire.id} onClick={(event) => { event.stopPropagation(); setSelectedWireId(wire.id); setSelectedId(null); }} onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      event.stopPropagation();
                      setSelectedWireId(wire.id);
                      setSelectedId(null);
                    }
                  }} data-testid={`wire-${wire.id}`} role="button" tabIndex={0} aria-label={t('سلك، اضغط للتحديد ثم احذف', 'Wire, select then delete')}>
                    <path d={`M${from.x} ${from.y} L${to.x} ${to.y}`} fill="none" stroke="transparent" strokeWidth="18" />
                    <path d={`M${from.x} ${from.y} L${to.x} ${to.y}`} fill="none" stroke={selectedWireId === wire.id ? '#d8b35f' : active ? '#61b9ab' : '#95a2a0'} strokeWidth={selectedWireId === wire.id ? 4 : 2.5} strokeLinecap="round" />
                  </g>;
                })}
                {model.parts.map((part) => <PartGlyph key={part.id} part={part} selected={part.id === selectedId} showLabels={showLabels} language={language} lit={part.kind === 'bulb' && Math.abs(result.componentResults[part.id]?.current ?? 0) > 0.01} onSelect={() => { setSelectedId(part.id); setSelectedWireId(null); }} onStartDrag={(event) => startDrag(part, event)} onPort={connectPort} />)}
                {pendingPort && (() => {
                  const position = portPosition(pendingPort);
                  return position ? <circle cx={position.x} cy={position.y} r="12" fill="none" stroke="#d8b35f" strokeWidth="2" strokeDasharray="3 3" /> : null;
                })()}
              </svg>
              {model.parts.length === 0 && <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <div className="max-w-xs text-center">
                  <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl border border-primary/25 bg-primary/10 text-primary"><Zap className="size-5" /></div>
                  <p className="font-medium"><L ar="ابدأ بإضافة مكوّن" en="Start with a component" inline /></p>
                  <p className="mt-1 text-sm text-muted-foreground"><L ar="اختر عنصراً من القائمة أو حمّل تجربة جاهزة." en="Choose a component from the list or load a starting point." inline /></p>
                </div>
              </div>}
              <div className="pointer-events-none absolute bottom-3 start-3 rounded-md border border-border/80 bg-card/90 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                <L ar="اسحب لتحريك · تدوير من لوحة الخصائص" en="Drag to move · rotate from properties" inline />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
              <div className="flex gap-2">
                <button data-testid="button-rotate-left" disabled={!selectedPart} onClick={() => selectedPart && updatePart(selectedPart.id, { rotation: ((selectedPart.rotation + 270) % 360) as CircuitPart['rotation'] })} className="flex h-9 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs disabled:opacity-40 hover:bg-secondary"><RotateCcw className="size-3.5" /><L ar="تدوير" en="Rotate" inline /></button>
                <button data-testid="button-rotate-right" disabled={!selectedPart} onClick={() => selectedPart && updatePart(selectedPart.id, { rotation: ((selectedPart.rotation + 90) % 360) as CircuitPart['rotation'] })} className="grid size-9 place-items-center rounded-lg border border-border disabled:opacity-40 hover:bg-secondary" aria-label={t('تدوير لليمين', 'Rotate clockwise')}><RotateCw className="size-4" /></button>
              </div>
              <button data-testid="button-delete-selection" disabled={!selectedPart && !selectedWireId} onClick={removeSelected} className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs text-destructive disabled:opacity-40 hover:bg-destructive/10"><Trash2 className="size-3.5" /><L ar={selectedWireId ? 'حذف السلك' : 'حذف العنصر'} en={selectedWireId ? 'Remove wire' : 'Remove part'} inline /></button>
            </div>
          </section>

          <aside className="order-3 space-y-4">
            <section className="rounded-xl border border-border bg-card p-4">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold"><L ar="قراءة الدائرة" en="Circuit readout" inline /></h2>
                <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-widest text-primary"><span className="size-1.5 rounded-full bg-primary" /><L ar="مباشر" en="LIVE" inline /></span>
              </div>
              <div className="mb-3 rounded-lg border border-primary/25 bg-primary/10 p-3">
                <p className="text-xs text-muted-foreground"><L ar="شدة التيار" en="Current" inline /></p>
                <p data-testid="value-current" className="mt-1 font-mono-num text-3xl font-medium text-primary">{formatReading(result.current)}<span className="ms-1 text-sm">A</span></p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-secondary/70 p-3"><p className="text-[11px] text-muted-foreground"><L ar="الجهد" en="Voltage" inline /></p><p data-testid="value-voltage" className="mt-1 font-mono-num text-lg">{formatReading(result.voltage)} <span className="text-xs">V</span></p></div>
                <div className="rounded-lg bg-secondary/70 p-3"><p className="text-[11px] text-muted-foreground"><L ar="المقاومة المكافئة" en="Equivalent resistance" inline /></p><p data-testid="value-resistance" className="mt-1 font-mono-num text-lg">{formatReading(result.equivalentResistance)} <span className="text-xs">Ω</span></p></div>
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="mb-3 text-sm font-semibold"><L ar="شرح النتيجة" en="What the circuit shows" inline /></h2>
              {result.explanation.length ? <ul data-testid="list-explanations" className="space-y-2">
                {result.explanation.map((item, index) => <li key={`${index}-${item}`} className="flex gap-2 text-xs leading-relaxed text-muted-foreground"><span className="mt-1 size-1.5 shrink-0 rounded-full bg-[hsl(var(--gold))]" /><span>{item}</span></li>)}
              </ul> : <p className="text-xs text-muted-foreground"><L ar="أضف عناصر وأسلاكاً لبدء التحليل." en="Add parts and wires to begin the analysis." inline /></p>}
              {result.warnings.length > 0 && <div data-testid="list-warnings" className="mt-3 space-y-2 border-t border-border pt-3">
                {result.warnings.map((warning, index) => <p key={`${index}-${warning}`} className="rounded-md border border-[hsl(var(--gold)/.28)] bg-[hsl(var(--gold)/.08)] px-2.5 py-2 text-xs leading-relaxed text-[hsl(var(--gold))]">{warning}</p>)}
              </div>}
            </section>
          </aside>
        </div>

        <section className="rounded-xl border border-border bg-card p-4 md:p-5">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-[10px] font-semibold tracking-[.16em] text-muted-foreground"><L ar="تحديد المكوّن" en="SELECTED COMPONENT" inline /></p>
              <h2 className="mt-1 font-display text-xl">{selectedPart ? <L {...kindLabels[selectedPart.kind]} inline /> : selectedWireId ? <L ar="سلك توصيل" en="Connecting wire" inline /> : <L ar="اختر عنصراً من اللوحة" en="Select a part on the canvas" inline />}</h2></div>
            {selectedPart && <span data-testid="text-selected-part" className="rounded-md bg-secondary px-2.5 py-1 font-mono-num text-xs text-muted-foreground">{selectedPart.id}</span>}
          </div>
          {selectedPart ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(selectedPart.kind === 'cell') && <label className="block"><span className="mb-1.5 block text-xs text-muted-foreground"><L ar="جهد الخلية (فولت)" en="Cell voltage (V)" inline /></span><input data-testid="input-cell-voltage" type="number" min="0" step="0.1" value={selectedPart.voltage} onChange={(event) => updatePart(selectedPart.id, { voltage: Number(event.target.value) || 0 })} className="h-11 w-full rounded-lg border border-input bg-background px-3 font-mono-num text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></label>}
              {(selectedPart.kind === 'bulb' || selectedPart.kind === 'resistor') && <label className="block"><span className="mb-1.5 block text-xs text-muted-foreground"><L ar="المقاومة (أوم)" en="Resistance (Ω)" inline /></span><input data-testid="input-part-resistance" type="number" min="0" step="0.5" value={selectedPart.resistance} onChange={(event) => updatePart(selectedPart.id, { resistance: Number(event.target.value) || 0 })} className="h-11 w-full rounded-lg border border-input bg-background px-3 font-mono-num text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></label>}
              {selectedPart.kind === 'switch' && <div className="flex items-end"><button data-testid="button-toggle-switch" aria-pressed={selectedPart.closed} onClick={() => updatePart(selectedPart.id, { closed: !selectedPart.closed })} className={`flex h-11 w-full items-center justify-between rounded-lg border px-3 text-sm ${selectedPart.closed ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border hover:bg-secondary'}`}><span><L ar="حالة المفتاح" en="Switch state" inline /></span><span className="font-medium"><L ar={selectedPart.closed ? 'مغلق' : 'مفتوح'} en={selectedPart.closed ? 'Closed' : 'Open'} inline /></span></button></div>}
              <div className="flex items-end">
                <div className="flex h-11 w-full items-center justify-between rounded-lg border border-border px-3 text-sm">
                  <span className="text-xs text-muted-foreground"><L ar="القدرة" en="Power" inline /></span>
                  <span data-testid="value-part-power" className="font-mono-num">{(result.componentResults[selectedPart.id]?.power ?? 0).toFixed(2)} W</span>
                </div>
              </div>
              <div className="flex items-end gap-2">
                <button data-testid="button-inspector-rotate" onClick={() => updatePart(selectedPart.id, { rotation: ((selectedPart.rotation + 90) % 360) as CircuitPart['rotation'] })} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-border text-sm hover:bg-secondary"><RotateCw className="size-4" /><L ar="تدوير ٩٠°" en="Rotate 90°" inline /></button>
                <button data-testid="button-inspector-delete" onClick={removeSelected} className="grid size-11 place-items-center rounded-lg border border-destructive/35 text-destructive hover:bg-destructive/10" aria-label={t('حذف المكوّن', 'Delete component')}><Trash2 className="size-4" /></button>
              </div>
            </div>
          ) : selectedWireId ? <p className="text-sm text-muted-foreground"><L ar="تم تحديد السلك. احذفه من زر الحذف أسفل اللوحة." en="Wire selected. Remove it with the delete control beneath the canvas." inline /></p>
            : <p className="text-sm text-muted-foreground"><L ar="حرّك المؤشر أو المس عنصراً على اللوحة لتحرير خصائصه." en="Select a component on the board to edit its properties." inline /></p>}
        </section>

        {model.parts.length > 0 && <section className="mt-5 overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold"><L ar="قراءات المكوّنات" en="Component readings" inline /></h2>
            <span className="text-xs text-muted-foreground"><L ar="تتحدّث تلقائياً" en="Updates automatically" inline /></span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-start text-xs">
              <thead className="bg-secondary/45 text-muted-foreground"><tr>
                <th className="px-4 py-2.5 text-start font-medium"><L ar="العنصر" en="Component" inline /></th>
                <th className="px-4 py-2.5 text-start font-medium"><L ar="التيار (A)" en="Current (A)" inline /></th>
                <th className="px-4 py-2.5 text-start font-medium"><L ar="الجهد (V)" en="Voltage (V)" inline /></th>
                <th className="px-4 py-2.5 text-start font-medium"><L ar="المقاومة (Ω)" en="Resistance (Ω)" inline /></th>
                <th className="px-4 py-2.5 text-start font-medium"><L ar="القدرة (W)" en="Power (W)" inline /></th>
              </tr></thead>
              <tbody>{model.parts.map((part) => {
                const reading = result.componentResults[part.id];
                return <tr key={part.id} data-testid={`row-reading-${part.id}`} className="border-t border-border/70">
                  <td className="px-4 py-3"><button onClick={() => setSelectedId(part.id)} className="flex items-center gap-2 text-start hover:text-primary"><span className="size-2 rounded-full" style={{ backgroundColor: colors[part.kind] }} /><L {...kindLabels[part.kind]} inline /></button></td>
                  <td className="px-4 py-3 font-mono-num">{reading ? formatReading(reading.current) : '—'}</td>
                  <td className="px-4 py-3 font-mono-num">{reading ? formatReading(reading.voltage) : '—'}</td>
                  <td className="px-4 py-3 font-mono-num">{reading ? formatReading(reading.resistance) : '—'}</td>
                  <td className="px-4 py-3 font-mono-num">{reading ? formatReading(reading.power) : '—'}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        </section>}
        <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
          <span><L ar="مصمّم للشرح: تحكم مباشر بلا قوائم معقدة." en="Built for teaching: direct controls, no setup." inline /></span>
          <span className="font-mono-num">V = I × R</span>
        </footer>
      </div>
    </main>
  );
}
