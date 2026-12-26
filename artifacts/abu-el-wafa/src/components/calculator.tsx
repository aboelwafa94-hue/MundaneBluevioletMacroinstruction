import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Calculator as CalcIcon, GripHorizontal, GripVertical, History, Maximize2, Menu, Minus, MoveDiagonal, MoreHorizontal, Pin, PinOff, Plus, ScanLine, Settings2, Sigma, Trash2, X } from 'lucide-react';
import { isTauri } from '@tauri-apps/api/core';
import { errorMessage, formatDms, formatResult, type AngleMode, type CalcVars } from '@/lib/calc';
import { readJSON, useSettings, writeJSON } from '@/lib/settings';
import { shouldStartPointerDrag } from '@/lib/toolbar-scroll';
import { useActionHandlers } from '@/lib/remote';
import { FloatingBubbleProvider, useFloatingBubble } from './floating-bubble-stack';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { cn } from '@/lib/utils';
import { fractionNavigationCursor, moveAcrossFractionBoundary, renderMathExpression, replaceExpressionSelection, type ActiveFractionPart, type FractionPart } from './calculator-expression';
import { fractionTemplateForInsertion } from '@/lib/calculator-fraction';
import { nextEngineeringExponentShift, normalizeEngineeringExponentShift, recordCalculatorHistory, toggleEngineeringFormat, toggleExpressionSign, toggleFractionDecimalFormat, transcriptCalculatorHistory, type CalculatorResultFormat } from '@/lib/calculator-controls';
import { CALCULATOR_THEMES, normalizeCalculatorTheme, type CalculatorTheme } from '@/lib/calculator-theme';
import { resolveThemePaletteRecord, themePaletteCalculatorCssVariables } from '@/lib/theme-palette-catalog';
import {
  calculatorContentScale,
  constrainCalculatorSize,
  fittedCalculatorSize,
  maximumCalculatorSize,
  minimumCalculatorSize,
  resizeCalculatorFromDrag,
  resolveCalculatorKeypadMode,
  resolveCalculatorSizePreferences,
  type CalculatorResizeAxis,
  type CalculatorKeypadMode,
  type CalculatorSizeMode,
  type CalculatorSizePreferences,
} from '@/lib/calculator-layout';
import {
  consumeCalculatorModifier,
  evaluateCalculatorExpression,
  REFERENCE_NUMBER_ROWS as PAD,
  resolveCalculatorKeyAction,
  SCIENTIFIC_ALPHA_MAP,
  SCIENTIFIC_ROWS as ROWS,
  SCIENTIFIC_SHIFT_MAP,
  type CalculatorKeyDef as KeyDef,
} from '@/lib/calculator-keypad';
import { CalculatorScanWorkflow, requestCalculatorScreenCapture } from './calculator-scan-workflow';
import { createWorkspaceScanSource, type DocumentScanSource } from '@/lib/calculator-scan';
import './calculator.css';
import { shouldAutoCollapseFloatingWindow } from '@/lib/floating-bubble-layout.mjs';

interface CalcCtx {
  open: boolean;
  toggle: () => void;
  setOpen: (v: boolean) => void;
  pinned: boolean;
  togglePinned: () => void;
  minimizeIfUnpinned: () => void;
}
const Ctx = createContext<CalcCtx | null>(null);
const CALCULATOR_BUBBLE_PIN_KEY = 'aew:calculator-bubble-pinned';

async function getCurrentDocumentScanSource(): Promise<DocumentScanSource | null> {
  const slot = document.querySelector<HTMLElement>('[data-current-page="true"]');
  if (!slot) return null;
  const pageNumber = Number(slot.dataset.page);
  if (!Number.isInteger(pageNumber) || pageNumber < 1) return null;
  const kind = slot.dataset.documentKind;
  const pageLayer = slot.dataset.pageLayer;

  if (pageLayer === 'board') {
    const background = slot.querySelector<HTMLElement>('[data-testid="whiteboard-canvas-background"]');
    if (!background) return null;
    const annotationSvg = slot.querySelector<SVGSVGElement>('[data-testid="annotation-surface"]');
    const overlayCanvas = slot.querySelector<HTMLCanvasElement>('[data-testid="board-source-page-overlay"] canvas');
    return createWorkspaceScanSource({
      kind: 'whiteboard',
      pageNumber,
      background,
      annotationSvg,
      overlayCanvas,
    });
  }

  if (kind === 'note' && slot.dataset.imageNote === 'true') {
    const image = slot.querySelector<HTMLImageElement>('img');
    const annotationSvg = slot.querySelector<SVGSVGElement>('[data-testid="annotation-surface"]');
    return createWorkspaceScanSource({
      kind: 'image-note',
      pageNumber,
      rotation: Number(slot.dataset.pageRotation) || 0,
      image,
      annotationSvg,
    });
  }

  if (!['pdf', 'pptx'].includes(kind ?? '')) return null;
  const canvas = slot.querySelector<HTMLCanvasElement>(
    'canvas[data-testid^="canvas-pdf-page-"], canvas[data-testid^="pptx-slide-canvas-"]',
  );
  if (!canvas || canvas.width <= 0 || canvas.height <= 0 || !Number.isInteger(pageNumber) || pageNumber < 1) return null;
  return {
    canvas,
    pageNumber,
    kind: slot.dataset.documentKind as DocumentScanSource['kind'],
    rotation: Number(slot.dataset.pageRotation) || 0,
  };
}

export function useCalculator() {
  const c = useContext(Ctx);
  if (!c) throw new Error('CalculatorProvider missing');
  return c;
}

export function CalculatorProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [pinned, setPinned] = useState(() => readJSON<boolean>(CALCULATOR_BUBBLE_PIN_KEY, false));
  const [bubbleTheme, setBubbleTheme] = useState<CalculatorTheme>(() =>
    normalizeCalculatorTheme(readJSON<{ theme?: unknown }>(KEY, {}).theme),
  );
  const [isFullscreen, setIsFullscreen] = useState(() => !!document.fullscreenElement);
  const toggle = useCallback(() => {
    setMinimized(open);
    setOpen(!open);
  }, [open]);
  const closeCalculator = useCallback(() => { setOpen(false); setMinimized(false); }, []);
  const restore = useCallback(() => { setOpen(true); setMinimized(false); }, []);
  const togglePinned = useCallback(() => setPinned((value) => !value), []);
  const syncBubbleTheme = useCallback((theme: CalculatorTheme) => setBubbleTheme(theme), []);
  const minimizeIfUnpinned = useCallback(() => {
    if (!shouldAutoCollapseFloatingWindow({ primaryPdf: true, pinned }) || !open) return;
    setOpen(false);
    setMinimized(true);
  }, [open, pinned]);
  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);
  useEffect(() => { writeJSON(CALCULATOR_BUBBLE_PIN_KEY, pinned); }, [pinned]);
  useEffect(() => {
    if (!open || !shouldAutoCollapseFloatingWindow({ primaryPdf: true, pinned })) return;
    const minimizeFromDocumentSurface = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)
        || target.closest('[data-testid="calculator"]')
        || !target.closest('[data-testid="workspace-scroll"]')) return;
      minimizeIfUnpinned();
    };
    document.addEventListener('pointerdown', minimizeFromDocumentSurface, true);
    return () => document.removeEventListener('pointerdown', minimizeFromDocumentSurface, true);
  }, [minimizeIfUnpinned, open, pinned]);
  // Hotkey is dispatched by the unified remote/shortcut layer (default Alt+C, rebindable).
  useActionHandlers({ calculator: () => toggle() });
  return (
    <FloatingBubbleProvider>
      <Ctx.Provider value={{ open, toggle, setOpen, pinned, togglePinned, minimizeIfUnpinned }}>
        {children}
        <CalculatorRestoreBubble visible={minimized && !open} onOpen={restore} onDismiss={closeCalculator} theme={bubbleTheme} />
        <Calculator visible={open} pinned={pinned} fullscreen={isFullscreen} onTogglePinned={togglePinned} onThemeChange={syncBubbleTheme}
          onClose={closeCalculator}
          onMinimize={() => { setOpen(false); setMinimized(true); }} />
      </Ctx.Provider>
    </FloatingBubbleProvider>
  );
}

function CalculatorRestoreBubble({ visible, onOpen, onDismiss, theme }: {
  visible: boolean;
  onOpen: () => void;
  onDismiss: () => void;
  theme: CalculatorTheme;
}) {
  const bubble = useMemo(() => ({
    id: 'calculator' as const,
    kind: 'calculator' as const,
    label: 'الآلة الحاسبة',
    visible,
    onOpen,
    onDismiss,
    visualTheme: theme,
  }), [onDismiss, onOpen, theme, visible]);
  useFloatingBubble(bubble);
  return null;
}

interface HistItem { expr: string; value: number }
interface Persist {
  mode: AngleMode; fraction: boolean; vars: CalcVars; history: HistItem[];
  pos: { x: number; y: number } | null;
  expr: string; result: { value: number } | null; error: string | null;
  shift: boolean; alpha: boolean; sto: boolean; hyp: boolean; dms: boolean; engineering: boolean; engineeringExponentShift: number;
  showHist: boolean; justEvaluated: boolean;
  selection: { start: number; end: number };
  keypadMode: CalculatorKeypadMode;
  keypadModeExplicit: boolean;
  theme: CalculatorTheme;
}
const MAIN_KEY = 'aew:calculator';
const SIZE_KEY_DEFAULT = 'aew:calculator-size';
let KEY = MAIN_KEY;
let SIZE_KEY = SIZE_KEY_DEFAULT;
/**
 * The desktop overlay is a separate window with its own React tree and screen size. It keeps its own
 * calculator storage so the two windows never overwrite each other's position, size or expression.
 * On first use it copies the main calculator's settings (without the position).
 */
export function initOverlayCalculatorStorage() {
  KEY = `${MAIN_KEY}:overlay`;
  SIZE_KEY = `${SIZE_KEY_DEFAULT}:overlay`;
  try {
    if (localStorage.getItem(KEY) === null) {
      const main = readJSON<Record<string, unknown>>(MAIN_KEY, {});
      const { pos: _pos, expr: _expr, result: _result, ...settings } = main;
      void _pos; void _expr; void _result;
      localStorage.setItem(KEY, JSON.stringify(settings));
    }
  } catch { /* storage unavailable: calculator falls back to defaults */ }
}
const CALCULATOR_SETTINGS_EVENT = 'aew:calculator-settings';
const defaults: Persist = {
  mode: 'deg', fraction: false, vars: { Ans: 0, M: 0, A: 0, B: 0, C: 0, D: 0 }, history: [], pos: null,
  expr: '', result: null, error: null, shift: false, alpha: false, sto: false, hyp: false,
  dms: false, engineering: false, engineeringExponentShift: 0, showHist: false,
  justEvaluated: false, selection: { start: 0, end: 0 },
  keypadMode: 'scientific',
  keypadModeExplicit: false,
  theme: 'neutral',
};

type LegacyCalculatorSize = { size?: unknown; sizeCustomized?: unknown };

function mergePersistedCalculator(saved: Partial<Persist> & LegacyCalculatorSize, patch: Partial<Persist> = {}): Persist {
  const { size: _legacySize, sizeCustomized: _legacyCustomized, ...persisted } = saved;
  const merged = { ...defaults, ...persisted, ...patch };
  return {
    ...merged,
    keypadMode: resolveCalculatorKeypadMode(merged.keypadMode, merged.keypadModeExplicit),
    keypadModeExplicit: merged.keypadModeExplicit === true,
    theme: normalizeCalculatorTheme(merged.theme),
    engineeringExponentShift: normalizeEngineeringExponentShift(merged.engineeringExponentShift),
    vars: { ...defaults.vars, ...saved.vars, ...patch.vars },
  };
}

export function updateCalculatorPreferences(patch: Partial<Pick<Persist, 'mode' | 'fraction' | 'showHist'>>) {
  const current = readJSON<Partial<Persist>>(KEY, {});
  const next = mergePersistedCalculator(current, patch);
  writeJSON(KEY, next);
  window.dispatchEvent(new Event(CALCULATOR_SETTINGS_EVENT));
}

const INSERT: Record<string, string> = {
  sin: 'sin(', cos: 'cos(', tan: 'tan(', asin: 'asin(', acos: 'acos(', atan: 'atan(',
  sinh: 'sinh(', cosh: 'cosh(', tanh: 'tanh(', asinh: 'asinh(', acosh: 'acosh(', atanh: 'atanh(',
  log: 'log(', ln: 'ln(', '10x': '10^', ex: 'e^', pow: '^', root: 'root(', sqrt: 'sqrt(', cbrt: 'cbrt(',
  sq: '^2', cube: '^3', fact: '!', abs: 'abs(', npr: 'nPr(', ncr: 'nCr(', gcd: 'gcd(', lcm: 'lcm(', pi: 'pi', e: 'e', inv: '^(-1)',
  '(': '(', ')': ')', ',': ',', '.': '.', exp: '*10^', ans: 'Ans', mr: 'M',
  '/': '÷', '*': '*', '-': '-', '+': '+', negate: '-',
};
const MODE_KEYS: Record<string, Array<{ id: string; label: string; expr: string }>> = {
  matrix: [
    { id: 'det', label: 'det · محدد', expr: 'det([[1,2],[3,4]])' },
    { id: 'trace', label: 'trace · الأثر', expr: 'trace([[1,2],[3,4]])' },
  ],
  vector: [
    { id: 'dot', label: 'dot · ضرب نقطي', expr: 'dot([1,2],[3,4])' },
    { id: 'norm', label: 'norm · طول المتجه', expr: 'norm([3,4])' },
  ],
  statistics: [
    { id: 'mean', label: 'mean · المتوسط', expr: 'mean([1,2,3,4])' },
    { id: 'median', label: 'median · الوسيط', expr: 'median([1,2,3,4])' },
    { id: 'std', label: 'std · الانحراف', expr: 'std([1,2,3,4])' },
  ],
  complex: [
    { id: 'magnitude', label: '|z| · المقدار', expr: 'abs(complex(3,4))' },
    { id: 'real', label: 'Re · الحقيقي', expr: 're(complex(3,4))' },
    { id: 'imaginary', label: 'Im · التخيلي', expr: 'im(complex(3,4))' },
  ],
  distribution: [
    { id: 'normalcdf', label: 'Normal CDF', expr: 'normalcdf(1.96,0,1)' },
    { id: 'binompdf', label: 'Binomial PDF', expr: 'binompdf(10,5,0.5)' },
  ],
  conversion: [
    { id: 'deg-rad', label: '° → rad', expr: 'degToRad(180)' },
    { id: 'rad-deg', label: 'rad → °', expr: 'radToDeg(pi)' },
    { id: 'cm-in', label: 'cm → in', expr: 'cmToIn(2.54)' },
    { id: 'in-cm', label: 'in → cm', expr: 'inToCm(1)' },
  ],
  constants: [
    { id: 'pi-constant', label: 'π', expr: 'pi' },
    { id: 'e-constant', label: 'e', expr: 'e' },
  ],
  functions: [
    { id: 'gcd', label: 'GCD(24,18)', expr: 'gcd(24,18)' },
    { id: 'lcm', label: 'LCM(6,8)', expr: 'lcm(6,8)' },
    { id: 'factorial', label: 'nPr(5,2)', expr: 'nPr(5,2)' },
    { id: 'combination', label: 'nCr(5,2)', expr: 'nCr(5,2)' },
  ],
  si: [
    { id: 'engineering', label: 'ENG · ترميز هندسي', expr: '12345' },
  ],
  help: [
    { id: 'integral-help', label: '∫dx · مثال', expr: 'integral(x^2,0,1)' },
    { id: 'fraction-help', label: 'كسر · مثال', expr: '3/4' },
  ],
};
const MODE_LABELS: Record<string, { ar: string; en: string }> = {
  matrix: { ar: 'مصفوفات', en: 'Matrix' }, vector: { ar: 'متجهات', en: 'Vector' },
  statistics: { ar: 'إحصاء', en: 'Statistics' }, complex: { ar: 'أعداد مركبة', en: 'Complex' },
  distribution: { ar: 'توزيعات', en: 'Distribution' }, conversion: { ar: 'تحويلات', en: 'Conversions' },
  constants: { ar: 'ثوابت', en: 'Constants' }, functions: { ar: 'دوال', en: 'Functions' },
  si: { ar: 'ترميز هندسي', en: 'Engineering' }, help: { ar: 'أمثلة', en: 'Examples' },
};

function Calculator({ visible, pinned, fullscreen, onTogglePinned, onThemeChange, onClose, onMinimize }: {
  visible: boolean;
  pinned: boolean;
  fullscreen: boolean;
  onTogglePinned: () => void;
  onThemeChange: (theme: CalculatorTheme) => void;
  onClose: () => void;
  onMinimize: () => void;
}) {
  const appSettings = useSettings();
  const { t, english } = appSettings;
  const appThemePalette = useMemo(() => appSettings.calculatorFollowsThemePalette
    ? resolveThemePaletteRecord(
      appSettings.themePaletteId,
      appSettings.previewThemePaletteId,
      appSettings.customThemePalettes,
      appSettings.appliedThemePaletteSnapshot,
    )
    : undefined, [
    appSettings.calculatorFollowsThemePalette,
    appSettings.previewThemePaletteId,
    appSettings.themePaletteId,
    appSettings.customThemePalettes,
    appSettings.appliedThemePaletteSnapshot,
  ]);
  const appThemeCalculatorStyle = useMemo(
    () => appThemePalette ? themePaletteCalculatorCssVariables(appThemePalette.colors) : {},
    [appThemePalette],
  );
  const isAndroidTauri = isTauri() && /android/i.test(navigator.userAgent);
  const allowWindowsPenFallback = isTauri() && /windows/i.test(navigator.userAgent);
  // Merge the old memory/history-only record without discarding existing data.
  const [sizePreferences, setSizePreferences] = useState<CalculatorSizePreferences>(() => {
    const saved = readJSON<Partial<Persist> & LegacyCalculatorSize>(KEY, {});
    return resolveCalculatorSizePreferences(
      readJSON<unknown>(SIZE_KEY, {}),
      saved.size,
      saved.sizeCustomized,
    );
  });
  const [st, setSt] = useState<Persist>(() =>
    mergePersistedCalculator(readJSON<Partial<Persist> & LegacyCalculatorSize>(KEY, {})),
  );
  useEffect(() => onThemeChange(st.theme), [onThemeChange, st.theme]);
  const [expr, setExpr] = useState(st.expr);
  const [result, setResult] = useState<{ value: number } | null>(st.result);
  const [error, setError] = useState<string | null>(st.error);
  const [shift, setShift] = useState(st.shift);
  const [alpha, setAlpha] = useState(st.alpha);
  const [sto, setSto] = useState(st.sto);
  const [showHist, setShowHist] = useState(st.showHist);
  const [showModeMenu, setShowModeMenu] = useState(false);
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const [showQuickSettings, setShowQuickSettings] = useState(false);
  const [modeCategory, setModeCategory] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanStream, setScanStream] = useState<MediaStream | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [inputFocused, setInputFocused] = useState(false);
  const [selection, setSelection] = useState(st.selection);
  const [activeFraction, setActiveFraction] = useState<ActiveFractionPart>(null);
  const [storageError, setStorageError] = useState(false);
  const [flash, setFlash] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const inlineHistoryRef = useRef<HTMLDivElement>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const justEval = useRef(st.justEvaluated);
  const requestScreenCapture = useCallback(() => requestCalculatorScreenCapture(), []);
  const openScanner = useCallback(() => {
    setScanOpen(true);
    setScanError(null);
    setScanStream(null);
  }, []);

  useEffect(() => {
    const syncSettings = () => {
      const saved = readJSON<Partial<Persist>>(KEY, {});
      const next = mergePersistedCalculator(saved);
      setSt(next);
      setExpr(next.expr);
      setResult(next.result);
      setError(next.error);
      setShift(next.shift);
      setAlpha(next.alpha);
      setSto(next.sto);
      setShowHist(next.showHist);
      setSelection(next.selection);
      justEval.current = next.justEvaluated;
    };
    window.addEventListener(CALCULATOR_SETTINGS_EVENT, syncSettings);
    return () => window.removeEventListener(CALCULATOR_SETTINGS_EVENT, syncSettings);
  }, []);
  const [viewportSize, setViewportSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const sizeMode: CalculatorSizeMode = fullscreen ? 'fullscreen' : 'windowed';
  const activeSizePreference = sizePreferences[sizeMode];
  const defaultSize = fittedCalculatorSize(viewportSize, st.keypadMode);
  const minimumSize = minimumCalculatorSize(viewportSize, st.keypadMode);
  const maximumSize = maximumCalculatorSize(viewportSize);
  const requestedSize = activeSizePreference.size ?? defaultSize;
  const clampSize = useCallback((size: { w: number; h: number }) => (
    constrainCalculatorSize(
      { width: window.innerWidth, height: window.innerHeight },
      st.keypadMode,
      size,
    )
  ), [st.keypadMode]);
  const visibleSize = clampSize(requestedSize);
  const defaultPos = { x: 24, y: Math.max(8, window.innerHeight - visibleSize.h - 8) };
  const contentScale = calculatorContentScale(visibleSize, st.keypadMode, st.showHist);
  const saveActiveSize = (size: { w: number; h: number }) => {
    setSizePreferences((current) => ({
      ...current,
      [sizeMode]: { size, customized: true },
    }));
  };

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        ...st, expr, result, error, shift, alpha, sto, showHist, selection, justEvaluated: justEval.current,
      }));
      localStorage.setItem(SIZE_KEY, JSON.stringify(sizePreferences));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [st, expr, result, error, shift, alpha, sto, showHist, selection, sizePreferences]);
  const pos = st.pos ?? defaultPos;
  const clamp = useCallback((p: { x: number; y: number }, size?: { w: number; h: number } | null) => {
    const w = size?.w ?? boxRef.current?.offsetWidth ?? defaultSize.w;
    const h = size?.h ?? boxRef.current?.offsetHeight ?? defaultSize.h;
    return { x: Math.min(Math.max(8, p.x), Math.max(8, window.innerWidth - w - 8)), y: Math.min(Math.max(8, p.y), Math.max(8, window.innerHeight - h - 8)) };
  }, [defaultSize.w, defaultSize.h]);
  const setCalculatorDimension = (dimension: 'w' | 'h', value: number) => {
    const current = activeSizePreference.size ?? defaultSize;
    const size = clampSize({ ...current, [dimension]: value });
    saveActiveSize(size);
    setSt((s) => ({ ...s, pos: clamp(s.pos ?? pos, size) }));
  };
  const changeSize = (dw: number, dh: number) => {
    const current = activeSizePreference.size ?? defaultSize;
    const size = clampSize({ w: current.w + dw, h: current.h + dh });
    saveActiveSize(size);
    setSt((s) => ({ ...s, pos: clamp(s.pos ?? pos, size) }));
  };
  const fitToScreen = () => {
    const size = fittedCalculatorSize(viewportSize, st.keypadMode);
    saveActiveSize(size);
    setSt((s) => ({ ...s, pos: clamp(s.pos ?? pos, size) }));
  };
  const changeKeypadMode = (keypadMode: CalculatorKeypadMode) => {
    setSt((current) => ({ ...current, keypadMode, keypadModeExplicit: true }));
  };
  const startResize = (e: React.PointerEvent<HTMLButtonElement>, axis: CalculatorResizeAxis) => {
    if (!shouldStartPointerDrag({
      pointerType: e.pointerType,
      button: e.button,
      buttons: e.buttons,
      isPrimary: e.isPrimary,
      allowNonPrimaryPen: allowWindowsPenFallback,
    })) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect) return;
    resizeCleanupRef.current?.();
    const pointerId = e.pointerId;
    const target = e.currentTarget;
    try {
      target.setPointerCapture(pointerId);
    } catch {
      // The window listeners below remain the fallback for WebViews without capture support.
    }
    const startX = e.clientX, startY = e.clientY;
    const startSize = { w: rect.width, h: rect.height };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      event.preventDefault();
      const size = resizeCalculatorFromDrag({
        viewport: { width: window.innerWidth, height: window.innerHeight },
        mode: st.keypadMode,
        start: startSize,
        deltaX: event.clientX - startX,
        deltaY: event.clientY - startY,
        axis,
      });
      saveActiveSize(size);
      setSt((s) => ({ ...s, pos: clamp(s.pos ?? pos, size) }));
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      if (target.hasPointerCapture(pointerId)) target.releasePointerCapture(pointerId);
      resizeCleanupRef.current = null;
    };
    const finish = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      cleanup();
    };
    resizeCleanupRef.current = cleanup;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };
  useEffect(() => () => resizeCleanupRef.current?.(), []);
  const wasVisibleRef = useRef(false);
  useLayoutEffect(() => {
    if (!visible) {
      wasVisibleRef.current = false;
      return;
    }
    if (wasVisibleRef.current) return;
    wasVisibleRef.current = true;
    setSt((current) => {
      const size = visibleSize;
      const position = current.pos ?? { x: 24, y: Math.max(8, window.innerHeight - size.h - 8) };
      const bounded = clamp(position, size);
      if (bounded.x === current.pos?.x && bounded.y === current.pos?.y) return current;
      return {
        ...current,
        pos: bounded,
      };
    });
  }, [visible, clamp, visibleSize.w, visibleSize.h]);
  useEffect(() => {
    if (!visible) {
      setInputFocused(false);
      return;
    }
    const frame = requestAnimationFrame(() => {
      const current = st.pos ?? defaultPos;
      const bounded = clamp(current);
      if (bounded.x !== current.x || bounded.y !== current.y) setSt((s) => ({ ...s, pos: bounded }));
      inputRef.current?.setSelectionRange(selection.start, selection.end);
    });
    return () => cancelAnimationFrame(frame);
    // Restore the saved caret only when opening, not after every keystroke.
  }, [visible, clamp]);
  useEffect(() => {
    const onResize = () => setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useEffect(() => {
    setSt((current) => {
      const position = current.pos ?? { x: 24, y: Math.max(8, viewportSize.height - visibleSize.h - 8) };
      const bounded = clamp(position, visibleSize);
      if (current.pos && bounded.x === current.pos.x && bounded.y === current.pos.y) return current;
      return { ...current, pos: bounded };
    });
  }, [clamp, viewportSize.height, visibleSize.h, visibleSize.w]);

  const startDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const sx = e.clientX - pos.x, sy = e.clientY - pos.y;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => setSt((s) => ({ ...s, pos: clamp({ x: ev.clientX - sx, y: ev.clientY - sy }) }));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const insert = (s: string, cursorOffset = s.length) => {
    const el = inputRef.current;
    let base = expr;
    if (justEval.current) {
      base = /^[+\-*/÷^!]/.test(s) ? 'Ans' : '';
      justEval.current = false;
    }
    const start = justEval.current || !el || base !== expr ? base.length : el.selectionStart ?? base.length;
    const end = base !== expr || !el ? start : el.selectionEnd ?? start;
    const edit = replaceExpressionSelection(base, start, end, s);
    const next = edit.expression;
    setExpr(next);
    setError(null);
    setActiveFraction((current) => {
      if (s === '()/()') return { slashIndex: start + 2, part: 'numerator' };
      if (s === '(()/())') return { slashIndex: start + 3, part: 'numerator' };
      if (s === '/') return { slashIndex: start, part: 'denominator' };
      if (!current || base !== expr || (start <= current.slashIndex && end > current.slashIndex)) return null;
      return { ...current, slashIndex: current.slashIndex + (start <= current.slashIndex ? s.length - (end - start) : 0) };
    });
    requestAnimationFrame(() => {
      if (!el) return;
      const cursor = start + Math.max(0, Math.min(s.length, cursorOffset));
      el.setSelectionRange(cursor, cursor);
      setSelection({ start: cursor, end: cursor });
    });
  };

  const compute = (src: string): number | null => {
    try {
      const v = evaluateCalculatorExpression(src, st.mode, st.vars);
      return v;
    } catch (e) {
      const m = errorMessage(e);
      if (m) setError(m);
      else if (e instanceof Error) setError(e.message);
      return null;
    }
  };

  const equals = () => {
    if (!expr.trim()) return;
    const freshEvaluation = !justEval.current;
    const v = compute(expr);
    if (v === null) return;
    setResult({ value: v });
    setFlash((f) => f + 1);
    justEval.current = true;
    setSt((s) => ({
      ...s,
      engineeringExponentShift: freshEvaluation ? 0 : s.engineeringExponentShift,
      vars: { ...s.vars, Ans: v },
      history: recordCalculatorHistory(s.history, { expr, value: v }),
    }));
  };

  const calculateScannedExpression = (source: string) => {
    const scanned = source.trim();
    if (!scanned) return;
    setExpr(scanned);
    setActiveFraction(null);
    setError(null);
    setResult(null);
    justEval.current = false;
    requestAnimationFrame(() => {
      const cursor = scanned.length;
      inputRef.current?.setSelectionRange(cursor, cursor);
      setSelection({ start: cursor, end: cursor });
    });
    const value = compute(scanned);
    if (value === null) return;
    setResult({ value });
    setFlash((current) => current + 1);
    justEval.current = true;
    setSt((current) => ({
      ...current,
      engineeringExponentShift: 0,
      vars: { ...current.vars, Ans: value },
      history: recordCalculatorHistory(current.history, { expr: scanned, value }),
    }));
  };

  const memValue = () => (expr.trim() && !justEval.current ? compute(expr) : result?.value ?? st.vars.Ans);

  const currentResultFormat = (current: Pick<Persist, 'fraction' | 'engineering'>): CalculatorResultFormat => (
    current.engineering ? 'engineering' : current.fraction ? 'fraction' : 'decimal'
  );
  const press = (id: string, key?: KeyDef) => {
    if (id === 'shift') { setShift((v) => !v); setAlpha(false); return; }
    if (id === 'alpha') { setAlpha((v) => !v); setShift(false); setSto(false); return; }
    if (id === 'mode-menu') { setModeCategory(null); setShowModeMenu((v) => !v); return; }
    const modifier = consumeCalculatorModifier(shift, alpha);
    const activeMap = modifier.modifier === 'shift'
      ? SCIENTIFIC_SHIFT_MAP
      : modifier.modifier === 'alpha' ? SCIENTIFIC_ALPHA_MAP : undefined;
    const activeLabel = modifier.modifier === 'shift' ? key?.shift
      : modifier.modifier === 'alpha' ? key?.alpha : undefined;
    const mappedAction = activeMap?.[id];
    const realId = resolveCalculatorKeyAction(id, modifier.modifier, st.hyp);
    setShift(modifier.shift);
    setAlpha(modifier.alpha);
    if (modifier.modifier !== 'primary' && !mappedAction) {
      setError(activeLabel
        ? t(`وظيفة ${activeLabel} غير متاحة لهذا الزر.`, `${activeLabel} is not available for this key.`)
        : t('لا توجد وظيفة ثانوية مدعومة لهذا الزر.', 'This key has no supported secondary action.'));
      return;
    }
    if (realId.startsWith('unsupported-')) {
      setError(t('هذا الاختصار ظاهر على الزر، لكن وظيفته غير مدعومة هنا؛ لم يتم تغيير أي بيانات.', 'This secondary label is shown, but its operation is not supported here. No data was changed.'));
      return;
    }
    switch (realId) {
      case 'mode': setSt((s) => ({ ...s, mode: s.mode === 'deg' ? 'rad' : 'deg' })); return;
      case 'sd': setSt((s) => {
        const format = toggleFractionDecimalFormat(currentResultFormat(s));
        return { ...s, fraction: format === 'fraction', engineering: format === 'engineering', engineeringExponentShift: 0, dms: false };
      }); return;
      case 'eng': {
        if (currentResultFormat(st) === 'engineering') {
          setSt((s) => ({ ...s, engineeringExponentShift: nextEngineeringExponentShift(s.engineeringExponentShift) }));
          return;
        }
        const format = toggleEngineeringFormat(currentResultFormat(st));
        setSt((s) => ({ ...s, fraction: format === 'fraction', engineering: format === 'engineering', engineeringExponentShift: 0, dms: false }));
        return;
      }
      case 'hyp': setSt((s) => ({ ...s, hyp: !s.hyp })); return;
      case 'dms': setSt((s) => ({ ...s, dms: !s.dms, engineering: false, engineeringExponentShift: 0 })); return;
      case 'calc': case '=': equals(); return;
      case 'solve': insert('solve(,2)', 6); return;
      case 'integral': insert('integral(,0,1)', 9); return;
      case 'derivative': insert('d/dx(, 0)', 5); return;
      case 'fraction': {
        const fractionSource = justEval.current ? '' : expr;
        const input = inputRef.current;
        const cursor = justEval.current || !input ? fractionSource.length : input.selectionStart ?? fractionSource.length;
        const template = fractionTemplateForInsertion(fractionSource, cursor);
        insert(template.template, template.cursorOffset);
        return;
      }
      case 'logBase': insert('log(,)', 4); return;
      case 'preAns': insert('Ans'); return;
      case 'up': moveFractionPart('numerator'); return;
      case 'down': moveFractionPart('denominator'); return;
      case 'matrix': case 'vector': case 'statistics': case 'complex': case 'distribution':
      case 'conversion': case 'constants': case 'functions': case 'si': case 'help':
        setModeCategory(realId);
        setShowModeMenu(true);
        return;
      case 'ac':
        setExpr('');
        setResult(null);
        setError(null);
        setActiveFraction(null);
        setSt((s) => ({ ...s, engineeringExponentShift: 0 }));
        setSelection({ start: 0, end: 0 });
        justEval.current = false;
        return;
      case 'del': {
        if (justEval.current) { justEval.current = false; }
        const el = inputRef.current;
        const a = el?.selectionStart ?? expr.length, b = el?.selectionEnd ?? expr.length;
        if (a !== b) {
          const edit = replaceExpressionSelection(expr, a, b, '');
          setExpr(edit.expression);
          setSelection({ start: edit.cursor, end: edit.cursor });
          requestAnimationFrame(() => {
            el?.setSelectionRange(edit.cursor, edit.cursor);
            setSelection({ start: edit.cursor, end: edit.cursor });
          });
          return;
        }
        if (a === 0) return;
        const m = expr.slice(0, a).match(/(asin\(|acos\(|atan\(|sin\(|cos\(|tan\(|log\(|ln\(|sqrt\(|cbrt\(|root\(|abs\(|nPr\(|nCr\(|Ans|pi|.)$/);
        const n = m ? m[0].length : 1;
        setExpr(expr.slice(0, a - n) + expr.slice(a));
        requestAnimationFrame(() => {
          el?.setSelectionRange(a - n, a - n);
          setSelection({ start: a - n, end: a - n });
        });
        setError(null);
        return;
      }
      case 'mc': setSt((s) => ({ ...s, vars: { ...s.vars, M: 0 } })); return;
      case 'm+': case 'm-': {
        const v = memValue();
        if (v === null) return;
        setSt((s) => ({ ...s, vars: { ...s.vars, M: s.vars.M + (realId === 'm+' ? v : -v) } }));
        justEval.current = true;
        return;
      }
      case 'sto': setSto((v) => !v); return;
      case 'copy':
        void navigator.clipboard?.writeText(expr).catch(() => {});
        return;
      case 'paste': {
        if (!navigator.clipboard?.readText) {
          setError(t('الحافظة غير متاحة في هذا السياق.', 'Clipboard access is unavailable here.'));
          return;
        }
        void navigator.clipboard.readText().then((text) => {
          if (!text.trim()) {
            setError(t('الحافظة فارغة.', 'The clipboard is empty.'));
            return;
          }
          insert(text);
        }).catch(() => setError(t('تعذر اللصق؛ تحقق من إذن الحافظة.', 'Paste failed; check clipboard permission.')));
        return;
      }
      case 'history':
        setShowHist(true);
        setShowQuickMenu(false);
        return;
      case 'A': case 'B': case 'C': case 'D':
        if (sto) {
          const v = result?.value ?? st.vars.Ans;
          setSt((s) => ({ ...s, vars: { ...s.vars, [realId]: v } }));
          setSto(false);
          return;
        }
        insert(realId);
        return;
      default:
        if (/^[0-9]$/.test(realId)) { insert(realId); return; }
        if (INSERT[realId] !== undefined) insert(INSERT[realId]);
    }
  };

  const toggleSign = () => {
    const next = toggleExpressionSign(expr);
    setExpr(next);
    setResult(null);
    setError(null);
    setActiveFraction(null);
    justEval.current = false;
    const cursor = next.length;
    setSelection({ start: cursor, end: cursor });
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(cursor, cursor);
    });
  };

  const openModeCategory = (category: string | null) => {
    setModeCategory(category);
    setShowQuickMenu(false);
    setShowQuickSettings(false);
    setShowModeMenu(true);
  };

  const moveCaret = (direction: -1 | 1, onlyAcrossFraction = false) => {
    const el = inputRef.current;
    if (!el) return;
    const hasFocus = document.activeElement === el;
    const start = hasFocus ? el.selectionStart ?? selection.start : selection.start;
    const end = hasFocus ? el.selectionEnd ?? selection.end : selection.end;
    const collapsedAt = start === end ? start : direction < 0 ? start : end;
    const acrossFraction = moveAcrossFractionBoundary(expr, collapsedAt, direction);
    if (onlyAcrossFraction && !acrossFraction) return false;
    const caret = acrossFraction?.position ?? (start === end ? Math.max(0, Math.min(expr.length, start + direction)) : direction < 0 ? start : end);
    el.setSelectionRange(caret, caret);
    setSelection({ start: caret, end: caret });
    setActiveFraction(acrossFraction ? { slashIndex: acrossFraction.slashIndex, part: acrossFraction.part } : null);
    justEval.current = false;
    return !!acrossFraction;
  };

  const moveFractionPart = (part: FractionPart) => {
    const input = inputRef.current;
    if (!input) return;
    let slashIndex = activeFraction && expr[activeFraction.slashIndex] === '/'
      ? activeFraction.slashIndex
      : -1;
    if (slashIndex < 0) {
      let distance = Number.POSITIVE_INFINITY;
      for (let index = 0; index < expr.length; index++) {
        if (expr[index] !== '/') continue;
        const nextDistance = Math.abs(index - selection.start);
        if (nextDistance < distance) {
          distance = nextDistance;
          slashIndex = index;
        }
      }
    }
    const cursor = fractionNavigationCursor(expr, slashIndex, part);
    if (cursor === null) return;
    input.focus();
    input.setSelectionRange(cursor, cursor);
    setSelection({ start: cursor, end: cursor });
    setActiveFraction({ slashIndex, part });
    justEval.current = false;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); equals(); return; }
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    if (e.key === '/') { e.preventDefault(); insert('÷'); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const crossed = moveCaret(e.key === 'ArrowLeft' ? -1 : 1, true);
      if (crossed) e.preventDefault();
      return;
    }
    if (justEval.current && e.key.length === 1 && !e.ctrlKey) {
      e.preventDefault();
      if (e.key === '!' ) insert('!');
      else insert(e.key);
    }
  };

  const display = error ?? (result
    ? `${expr.trim().startsWith('d/dx(') ? '≈ ' : ''}${st.dms ? formatDms(result.value, st.mode) : formatResult(result.value, st.fraction, st.engineering, st.engineeringExponentShift)}`
    : '0');
  const transcriptHistory = transcriptCalculatorHistory(st.history, {
    expr,
    value: result?.value ?? null,
    evaluated: justEval.current,
  });
  useEffect(() => {
    const historyList = inlineHistoryRef.current;
    if (historyList) historyList.scrollTop = historyList.scrollHeight;
  }, [transcriptHistory.length, st.history[0]]);

  const restoreHistoryItem = (item: HistItem) => {
    setExpr(item.expr);
    setResult({ value: item.value });
    setError(null);
    setSt((current) => ({ ...current, engineeringExponentShift: 0, vars: { ...current.vars, Ans: item.value } }));
    justEval.current = true;
    setShowHist(false);
    setSelection({ start: item.expr.length, end: item.expr.length });
    requestAnimationFrame(() => inputRef.current?.setSelectionRange(item.expr.length, item.expr.length));
  };
  const resultFontSize = Math.max(16, Math.min(34,
    (visibleSize.w - 44) / (Math.max(1, display.length) * 0.62),
  ));

  const keyClass = (k: KeyDef) => cn(
    'calculator-key relative rounded-md select-none outline-none',
    `calculator-key--${k.kind}`,
  );

  const renderKey = (k: KeyDef) => (
    <button
      key={k.id}
      type="button"
      data-testid={k.id === 'up' ? 'calc-key-fraction-up' : k.id === 'down' ? 'calc-key-fraction-down' : `calc-key-${k.id}`}
      disabled={(k.id === 'up' || k.id === 'down') && !expr.includes('/')}
      className={cn(
        keyClass(k),
        k.id === 'hyp' && st.hyp && 'is-active',
        k.id === 'dms' && st.dms && 'is-active',
      )}
      aria-pressed={
        k.id === 'hyp' ? st.hyp
          : k.id === 'dms' ? st.dms
            : k.id === 'sd' ? st.fraction
              : k.id === 'eng' ? st.engineering
                : undefined
      }
      title={k.id === 'sto' ? t('اضغط STO ثم A أو B أو C أو D لحفظ النتيجة في المتغير المحدد', 'Press STO, then A, B, C, or D to store the result in that variable') : undefined}
      aria-label={k.id === 'sto' ? t('حفظ النتيجة في متغير: اضغط STO ثم اختر A أو B أو C أو D', 'Store result in a variable: press STO, then choose A, B, C, or D') : undefined}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => press(k.id, k)}
    >
      {k.shift && <span className={cn('calc-shift-label', shift ? 'is-active' : '')}>
        {st.hyp && k.id === 'sin' ? 'sinh⁻¹' : st.hyp && k.id === 'cos' ? 'cosh⁻¹' : st.hyp && k.id === 'tan' ? 'tanh⁻¹' : k.shift}
      </span>}
      {k.alpha && <span className={cn('calc-alpha-label', alpha ? 'is-active' : '')}>{k.alpha}</span>}
      <span className="calc-main-label">
        {st.hyp && k.id === 'sin' ? 'sinh' : st.hyp && k.id === 'cos' ? 'cosh' : st.hyp && k.id === 'tan' ? 'tanh' : k.label}
      </span>
    </button>
  );
  const renderNumberPad = () => (
    <div className="calculator-number-pad">
      {PAD.map((r, i) => <div key={i} className="calculator-number-row">{r.map(renderKey)}</div>)}
    </div>
  );

  return (
    <>
      <div
        ref={boxRef}
        dir="ltr"
        role="dialog"
        aria-label={t('الآلة الحاسبة العلمية', 'Scientific calculator')}
        aria-hidden={!visible}
        inert={!visible}
        data-testid="calculator"
        data-visible={visible ? 'true' : 'false'}
        data-keypad-mode={st.keypadMode}
        data-calculator-theme={st.theme}
        data-calculator-app-palette={appThemePalette?.id}
        data-android-tauri={isAndroidTauri ? 'true' : undefined}
        className="aew-motion-calculator calculator-shell fixed z-[60] rounded-xl"
        style={{ left: pos.x, top: pos.y, width: visibleSize.w, height: visibleSize.h, ...(appThemeCalculatorStyle as CSSProperties) }}
      >
      <div className="calculator-content" style={{
        width: visibleSize.w / contentScale,
        height: visibleSize.h / contentScale,
        transform: `scale(${contentScale})`,
        transformOrigin: 'top left',
      }}>
      <div onPointerDown={startDrag} className="calculator-header flex items-center gap-1 px-2 h-9 cursor-grab active:cursor-grabbing border-b border-border touch-none">
        <GripHorizontal className="size-4 text-muted-foreground" />
        <span dir="rtl" className="text-[13px] text-muted-foreground flex-1">{english ? 'الحاسبة · Calculator' : 'الآلة الحاسبة'}</span>
        <button type="button" data-testid="button-calc-history" aria-label={t(`سجل العمليات (${st.history.length})`, `Calculation history (${st.history.length})`)} aria-expanded={showHist} onClick={() => setShowHist((v) => !v)} className={cn('calculator-history-toggle p-1.5 rounded-md hover:bg-secondary', showHist && 'text-[hsl(var(--gold))]')} title={t(`سجل العمليات (${st.history.length})`, `Calculation history (${st.history.length})`)}>
          <History className="size-4" /><span className="calculator-history-label">{t('السجل', 'History')}</span><span className="calculator-history-count">{st.history.length}</span>
        </button>
        <button type="button" data-testid="button-calc-fit" aria-label={t('ملاءمة الحاسبة للشاشة', 'Fit calculator to screen')} onClick={fitToScreen} className="p-1.5 rounded-md hover:bg-secondary" title={t('ملاءمة للشاشة', 'Fit to screen')}><Maximize2 className="size-4" /></button>
        <button type="button" data-testid="button-calc-size-down" aria-label={t('تصغير حجم الحاسبة', 'Reduce calculator size')} onClick={() => changeSize(-32, -24)} className="p-1 rounded-md hover:bg-secondary" title={t('حجم أصغر', 'Smaller')}><Minus className="size-3.5" /></button>
        <button type="button" data-testid="button-calc-size-up" aria-label={t('تكبير حجم الحاسبة', 'Increase calculator size')} onClick={() => changeSize(32, 24)} className="p-1 rounded-md hover:bg-secondary" title={t('حجم أكبر', 'Larger')}><Plus className="size-3.5" /></button>
        <button type="button" data-testid="button-pin-calculator" aria-pressed={pinned}
          aria-label={pinned ? t('إلغاء تثبيت الحاسبة', 'Unpin calculator') : t('تثبيت الحاسبة', 'Pin calculator')}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onTogglePinned}
          className={cn('p-1.5 rounded-md hover:bg-secondary', pinned && 'text-[hsl(var(--gold))]')}
          title={pinned ? t('تظل مفتوحة عند لمس الصفحة أو السبورة', 'Keep open when a page or whiteboard is touched') : t('تُطوى عند لمس الصفحة أو السبورة خارج الحاسبة', 'Auto-collapse when tapping a page or whiteboard outside the calculator')}>
          {pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
        </button>
        <button type="button" data-testid="button-calc-minimize" aria-label={t('تصغير مع الاحتفاظ بالعمليات', 'Minimize and keep calculations')} onClick={onMinimize} className="p-1.5 rounded-md hover:bg-secondary" title={t('تصغير', 'Minimize')}><Minus className="size-4" /></button>
        <button type="button" data-testid="button-calc-close" aria-label={t('إغلاق الحاسبة مع الاحتفاظ بالعمليات', 'Close calculator, keep calculations')} onClick={onClose} className="p-1.5 rounded-md hover:bg-secondary" title={t('إغلاق الحاسبة', 'Close calculator')}><X className="size-4" /></button>
      </div>

      <div className={cn('calculator-body', showHist && isAndroidTauri && 'calculator-body--history')}>
        {storageError && <p role="alert" dir="rtl" className="text-xs text-amber-300">{t('تعذر الحفظ المحلي. لا تغلق التطبيق قبل إتاحة مساحة أو السماح بالتخزين.', 'Local save failed. Free storage or allow site storage before closing the app.')}</p>}
        <div className={cn('calculator-display rounded-lg px-3 py-2 shadow-inner', transcriptHistory.length > 0 && 'calculator-display--with-history')}>
          <div className="calculator-status-line" aria-label={t('حالة الآلة الحاسبة', 'Calculator status')}>
            <span className="calculator-status-chip">NORM</span>
            <span className="calculator-status-chip">MATH</span>
            <span className={cn('calculator-status-chip', st.fraction && 'is-active')}>FRAC</span>
            <span className={cn('calculator-status-chip', !st.fraction && !st.engineering && !st.dms && 'is-active')}>
              {st.dms ? 'DMS' : st.engineering ? 'ENG' : 'DEC'}
            </span>
            <span className="calculator-status-indicators">
              {shift && <span>S</span>}
              {alpha && <span>A</span>}
              {sto && <span>STO</span>}
              {st.hyp && <span>HYP</span>}
              {st.vars.M !== 0 && <span>M</span>}
            </span>
            <span className="calculator-status-angle">{st.mode === 'deg' ? 'DEG' : 'RAD'}</span>
          </div>
          {transcriptHistory.length > 0 && (
            <div
              ref={inlineHistoryRef}
              className="calculator-history-transcript"
              role="list"
              aria-label={t('الحسابات السابقة، اسحب لمراجعتها', 'Previous calculations; scroll to review')}
              data-testid="calculator-inline-history-list"
              tabIndex={0}
            >
              {transcriptHistory.map((item, index) => (
                <button
                  key={`${item.expr}:${item.value}:${index}`}
                  type="button"
                  role="listitem"
                  data-testid={`button-calc-inline-history-${index}`}
                  title={t('اضغط لإعادة هذه العملية إلى شاشة الحساب', 'Tap to return this calculation to the input')}
                  onClick={() => restoreHistoryItem(item)}
                  className="calculator-inline-history-item"
                >
                  <span className="calculator-inline-history-expression font-mono-num">{renderMathExpression(item.expr)}</span>
                  <span className="calculator-inline-history-result font-mono-num">
                    <span aria-hidden="true">= </span>
                    {renderMathExpression(st.dms
                      ? formatDms(item.value, st.mode)
                      : formatResult(item.value, st.fraction, st.engineering, st.engineeringExponentShift))}
                  </span>
                </button>
              ))}
            </div>
          )}
           <div
             dir="ltr"
             className="calculator-expression-preview"
             aria-hidden="true"
             title={t('اضغط بجانب الرقم لوضع المؤشر، ثم استخدم DEL أو أزرار الحاسبة لتعديله.', 'Click by a digit to place the caret, then use DEL or the keypad to edit it.')}
             onClick={() => {
               const input = inputRef.current;
               if (!input) return;
               input.focus();
               input.setSelectionRange(expr.length, expr.length);
               setSelection({ start: expr.length, end: expr.length });
                setActiveFraction(null);
                justEval.current = false;
             }}
           >
             {expr
                ? renderMathExpression(expr, {
                  activeFraction,
                   selection,
                   inputFocused,
                   onCharacterSelect: (cursor, fraction) => {
                     const input = inputRef.current;
                     if (!input) return;
                     input.focus();
                     input.setSelectionRange(cursor, cursor);
                     setSelection({ start: cursor, end: cursor });
                     setActiveFraction(fraction);
                     justEval.current = false;
                   },
                  onFractionPartSelect: (cursor, slashIndex, part: FractionPart) => {
                    const input = inputRef.current;
                    if (!input) return;
                    input.focus();
                    input.setSelectionRange(cursor, cursor);
                    setSelection({ start: cursor, end: cursor });
                    setActiveFraction({ slashIndex, part });
                     justEval.current = false;
                  },
                })
               : <span className="calculator-expression-placeholder">2(3+4)² · sin(30)</span>}
             {inputFocused && selection.start === expr.length && selection.end === expr.length && (
               <span className="calculator-expression-caret" />
             )}
           </div>
           <input
             ref={inputRef}
             data-testid="input-calc-expression"
             aria-label={t('التعبير الحسابي', 'Calculator expression')}
             inputMode="none"
             value={expr}
             onFocus={() => setInputFocused(true)}
             onBlur={() => setInputFocused(false)}
              onChange={(e) => {
                const next = e.target.value;
                const delta = next.length - expr.length;
                setActiveFraction((current) => {
                  if (!current) return null;
                  if (selection.start <= current.slashIndex && selection.end > current.slashIndex) return null;
                  return { ...current, slashIndex: current.slashIndex + (selection.end <= current.slashIndex ? delta : 0) };
                });
                setExpr(next);
                setError(null);
                justEval.current = false;
              }}
             onSelect={(e) => {
               const el = e.currentTarget;
               setSelection({ start: el.selectionStart ?? expr.length, end: el.selectionEnd ?? expr.length });
             }}
             onKeyDown={onKeyDown}
             spellCheck={false}
             autoComplete="off"
             className="calculator-expression-input sr-only"
           />
            <div key={flash} data-testid="text-calc-result" style={{ '--calc-result-font-size': `${resultFontSize}px` } as CSSProperties}
              className={cn('text-end font-mono-num text-[26px] leading-tight', error && 'text-[hsl(5_60%_40%)] text-xl', flash > 0 && !error && 'rise')}>
             {renderMathExpression(display)}
          </div>
        </div>

        {showHist ? (
          <div className={cn('calculator-history-panel rounded-lg border border-border', !isAndroidTauri && 'h-[296px]')}>
            <div dir="rtl" className="flex items-center justify-between px-3 py-2 text-xs text-muted-foreground border-b border-border">
              <span>{t('سجل العمليات', 'History')} ({st.history.length})</span>
              <button type="button" data-testid="button-calc-clear-history" onClick={() => setSt((s) => ({ ...s, history: [] }))} disabled={!st.history.length} className="flex items-center gap-1 hover:text-foreground disabled:opacity-40"><Trash2 className="size-3.5" />{t('مسح', 'Clear')}</button>
            </div>
            <div className="calculator-history-list" role="list" aria-label={t('قائمة الحسابات السابقة، اسحب لمراجعتها', 'Previous calculations; scroll to review')} data-testid="calculator-history-list" tabIndex={0}>
              {st.history.length === 0 && <p dir="rtl" className="p-6 text-center text-sm text-muted-foreground">{t('لا توجد عمليات بعد. اضغط = لحفظ النتيجة هنا.', 'No calculations yet.')}</p>}
               {st.history.map((h, i) => (
                 <button key={`${h.expr}:${h.value}:${i}`} type="button" role="listitem" data-testid={`button-calc-history-${i}`} title={t('متابعة من هذه النتيجة أو تعديل العملية', 'Continue from this result or edit expression')} onClick={() => restoreHistoryItem(h)} className="w-full text-start px-3 py-2 border-b border-border/60 hover:bg-secondary/60">
                   <div className="calculator-history-expression font-mono-num text-xs text-muted-foreground">{renderMathExpression(h.expr)}</div>
                    <div className="calculator-history-result font-mono-num text-sm text-[hsl(var(--gold))]"><span>= </span>{renderMathExpression(formatResult(h.value, st.fraction, st.engineering, st.engineeringExponentShift))}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className={cn('calculator-keypad', !showModeMenu && !showQuickMenu && !showQuickSettings && 'calculator-keypad--fill')}>
            <div className="calculator-top-tools" role="toolbar" aria-label={t('أدوات الآلة الحاسبة', 'Calculator tools')}>
              <button type="button" data-testid="calc-tool-menu" aria-label={t('القائمة السريعة', 'Quick menu')} aria-expanded={showQuickMenu} onMouseDown={(e) => e.preventDefault()} onClick={() => { setShowQuickMenu((value) => !value); setShowQuickSettings(false); setShowModeMenu(false); }} className={cn('calculator-top-tool', showQuickMenu && 'is-active')} title={t('السجل ومسح الإدخال الحالي', 'History and clear current input')}><Menu className="size-4" /></button>
              <button type="button" data-testid="calc-tool-sigma" aria-label={t('العمليات الإحصائية', 'Statistical functions')} onMouseDown={(e) => e.preventDefault()} onClick={() => openModeCategory('statistics')} className="calculator-top-tool" title={t('المتوسط والوسيط والانحراف المعياري', 'Mean, median, and standard deviation')}><Sigma className="size-4" /></button>
               <button type="button" data-testid="calc-tool-settings" aria-label={t('إعدادات العرض', 'Display settings')} aria-expanded={showQuickSettings} onMouseDown={(e) => e.preventDefault()} onClick={() => { setShowQuickSettings((value) => !value); setShowQuickMenu(false); setShowModeMenu(false); }} className={cn('calculator-top-tool', showQuickSettings && 'is-active')} title={t('المظهر والزوايا والنتائج', 'Theme, angle and result settings')}><Settings2 className="size-4" /></button>
              <button type="button" data-testid="calc-tool-sign" aria-label={t('تغيير إشارة التعبير', 'Toggle expression sign')} onMouseDown={(e) => e.preventDefault()} onClick={toggleSign} className="calculator-top-tool calculator-sign-tool" title={t('موجب / سالب', 'Positive / negative')}><span>±</span></button>
              <button type="button" data-testid="calc-tool-angle" aria-label={t('تغيير وحدة الزوايا', 'Toggle angle unit')} onMouseDown={(e) => e.preventDefault()} onClick={() => press('mode')} className="calculator-top-tool calculator-angle-tool" title={t('تبديل الدرجات والراديان', 'Switch degrees and radians')}>{st.mode === 'deg' ? 'DEG' : 'RAD'}</button>
              <button type="button" data-testid="calc-tool-more" aria-label={t('المزيد من الوظائف', 'More functions')} aria-expanded={showModeMenu} onMouseDown={(e) => e.preventDefault()} onClick={() => { setModeCategory(null); setShowModeMenu((value) => !value); setShowQuickMenu(false); setShowQuickSettings(false); }} className={cn('calculator-top-tool calculator-more-tool', showModeMenu && 'is-active')} title={t('وظائف ومجموعات علمية', 'Scientific functions and groups')}><MoreHorizontal className="size-4" /><span>MORE</span></button>
              <button type="button" data-testid="calc-tool-scan" aria-label={t('التعرف من الصفحة المفتوحة', 'Recognize from the open page')} onMouseDown={(e) => e.preventDefault()} onClick={openScanner} className="calculator-top-tool calculator-scan-tool" title={t('حدد منطقة من صفحة PDF أو PowerPoint أو صورة ملاحظة أو سبورة مفتوحة', 'Select an area from the open PDF, PowerPoint, image note, or whiteboard page')}><ScanLine className="size-4" /><span>SCAN</span></button>
            </div>
            {showQuickMenu && (
              <div className="calculator-utility-menu" role="menu" aria-label={t('القائمة السريعة', 'Quick menu')}>
                <button type="button" role="menuitem" data-testid="calc-quick-history" onMouseDown={(e) => e.preventDefault()} onClick={() => { setShowHist(true); setShowQuickMenu(false); }}><History className="size-4" />{t('سجل العمليات', 'Calculation history')}</button>
                <button type="button" role="menuitem" data-testid="calc-quick-clear" onMouseDown={(e) => e.preventDefault()} onClick={() => { press('ac'); setShowQuickMenu(false); }}><Trash2 className="size-4" />{t('مسح الإدخال الحالي فقط', 'Clear current input only')}</button>
              </div>
            )}
            {showQuickSettings && (
              <ToolSettingsPanel asChild variant="body">
              <div className="calculator-utility-menu calculator-settings-menu" role="group" aria-label={t('إعدادات الآلة الحاسبة', 'Calculator settings')}>
                <div className="calculator-theme-setting">
                  <span>{t('مظهر الآلة الحاسبة', 'Calculator theme')}</span>
                  <div className="calculator-theme-options" role="group" aria-label={t('اختيار مظهر الآلة الحاسبة', 'Choose calculator theme')}>
                    {CALCULATOR_THEMES.map((theme) => (
                      <button key={theme.id} type="button" data-testid={`calc-setting-theme-${theme.id}`}
                        aria-pressed={st.theme === theme.id}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setSt((current) => ({ ...current, theme: theme.id }));
                          onThemeChange(theme.id);
                        }}
                        className="calculator-theme-option">
                        <span className="calculator-theme-preview" data-theme-preview={theme.id} aria-hidden="true" />
                        <span>{t(theme.ar, theme.en)}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="calculator-keypad-mode-setting">
                  <span>{t('لوحة الأزرار', 'Keypad layout')}</span>
                  <div className="calculator-keypad-mode-options" role="group" aria-label={t('اختيار لوحة الآلة الحاسبة', 'Choose calculator keypad')}>
                    <button type="button" data-testid="calc-setting-keypad-basic" aria-pressed={st.keypadMode === 'basic'} onMouseDown={(e) => e.preventDefault()} onClick={() => changeKeypadMode('basic')}>{t('مختصرة', 'Basic')}</button>
                    <button type="button" data-testid="calc-setting-keypad-scientific" aria-pressed={st.keypadMode === 'scientific'} onMouseDown={(e) => e.preventDefault()} onClick={() => changeKeypadMode('scientific')}>{t('كاملة · علمي', 'Full · Scientific')}</button>
                  </div>
                </div>
                <div className="calculator-dimension-setting" dir="ltr">
                  <label htmlFor="calculator-width-setting" dir="rtl">
                    <span>{t('عرض الآلة', 'Calculator width')}</span>
                    <output data-testid="calculator-width-value">{visibleSize.w} px</output>
                  </label>
                  <input id="calculator-width-setting" type="range" data-testid="calculator-width-setting"
                    aria-label={t('تضييق أو توسيع الآلة الحاسبة', 'Adjust calculator width')}
                    min={minimumSize.w} max={maximumSize.w} step={2} value={visibleSize.w}
                    onChange={(event) => setCalculatorDimension('w', Number(event.currentTarget.value))} />
                </div>
                <div className="calculator-dimension-setting" dir="ltr">
                  <label htmlFor="calculator-height-setting" dir="rtl">
                    <span>{t('ارتفاع الآلة', 'Calculator height')}</span>
                    <output data-testid="calculator-height-value">{visibleSize.h} px</output>
                  </label>
                  <input id="calculator-height-setting" type="range" data-testid="calculator-height-setting"
                    aria-label={t('تعديل ارتفاع الآلة الحاسبة', 'Adjust calculator height')}
                    min={minimumSize.h} max={maximumSize.h} step={2} value={visibleSize.h}
                    onChange={(event) => setCalculatorDimension('h', Number(event.currentTarget.value))} />
                </div>
                <button type="button" data-testid="calc-setting-angle" aria-pressed={st.mode === 'rad'} onMouseDown={(e) => e.preventDefault()} onClick={() => press('mode')}>{st.mode === 'deg' ? 'DEG · ' : 'RAD · '}{t('وحدة الزوايا', 'Angle unit')}</button>
                <button type="button" data-testid="calc-setting-fraction" aria-pressed={st.fraction} onMouseDown={(e) => e.preventDefault()} onClick={() => press('sd')}>{st.fraction ? t('عرض النتيجة ككسر', 'Show result as fraction') : t('عرض النتيجة كعدد عشري', 'Show result as decimal')}</button>
                <button type="button" data-testid="calc-setting-engineering" aria-pressed={st.engineering} onMouseDown={(e) => e.preventDefault()} onClick={() => press('eng')}>{st.engineering ? t('إيقاف الترميز الهندسي', 'Turn engineering format off') : t('الترميز الهندسي', 'Engineering format')}</button>
                <button type="button" data-testid="calc-setting-dms" aria-pressed={st.dms} onMouseDown={(e) => e.preventDefault()} onClick={() => press('dms')}>{st.dms ? t('إيقاف صيغة درجات/دقائق/ثوانٍ', 'Turn DMS format off') : t('صيغة درجات/دقائق/ثوانٍ', 'Degrees/minutes/seconds format')}</button>
              </div>
              </ToolSettingsPanel>
            )}
            <div className="calculator-controls" role="toolbar" aria-label={t('أزرار التحكم', 'Calculator controls')}>
              <button type="button" data-testid="calc-key-shift" onMouseDown={(e) => e.preventDefault()} onClick={() => press('shift')} className={cn('calculator-control calculator-shift', shift && 'is-active')}>SHIFT</button>
              <button type="button" data-testid="calc-key-alpha" onMouseDown={(e) => e.preventDefault()} onClick={() => press('alpha')} className={cn('calculator-control calculator-alpha', alpha && 'is-active')}>ALPHA</button>
              <button type="button" data-testid="calc-key-left" aria-label={t('تحريك المؤشر لليسار', 'Move cursor left')} onMouseDown={(e) => e.preventDefault()} onClick={() => moveCaret(-1)} className="calculator-control calculator-caret"><ArrowLeft className="size-4 mx-auto" /></button>
              <button type="button" data-testid="calc-key-right" aria-label={t('تحريك المؤشر لليمين', 'Move cursor right')} onMouseDown={(e) => e.preventDefault()} onClick={() => moveCaret(1)} className="calculator-control calculator-caret"><ArrowRight className="size-4 mx-auto" /></button>
              <button type="button" data-testid="calc-key-mode" aria-label={t('فتح قائمة الأوضاع العلمية', 'Open scientific modes')} onMouseDown={(e) => e.preventDefault()} onClick={() => openModeCategory(null)} className="calculator-control calculator-mode-control" title={t('فتح مجموعات الأوضاع العلمية', 'Open scientific mode groups')}>MODE</button>
              <button type="button" data-testid="calc-key-second" data-unavailable="true" aria-label={t('وظيفة 2nd غير متاحة', '2nd function unavailable')} title={t('لا توجد وظيفة 2nd محددة بعد', 'No 2nd function is assigned yet')} disabled className="calculator-control calculator-second-control">2nd</button>
            </div>
            {showModeMenu ? (
              <div className="calculator-mode-menu rounded-lg border border-border p-2">
                <div dir="rtl" className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold">{modeCategory ? english ? MODE_LABELS[modeCategory]?.en ?? modeCategory : MODE_LABELS[modeCategory]?.ar ?? modeCategory : t('اختيارات الآلة', 'Calculator modes')}</span>
                  {modeCategory && <button type="button" data-testid="calc-mode-back" onClick={() => setModeCategory(null)} className="text-xs text-muted-foreground hover:text-foreground">رجوع · Back</button>}
                  <button type="button" data-testid="calc-mode-close" onClick={() => { setShowModeMenu(false); setModeCategory(null); }} className="text-xs text-muted-foreground hover:text-foreground">إغلاق · Close</button>
                </div>
                {modeCategory ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    {(MODE_KEYS[modeCategory] ?? []).map((item) => (
                      <button key={item.id} type="button" data-testid={`calc-mode-${item.id}`} onMouseDown={(e) => e.preventDefault()} onClick={() => { insert(item.expr); setShowModeMenu(false); setModeCategory(null); }} className="calculator-mode-option">
                        {item.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {Object.keys(MODE_KEYS).map((category) => (
                      <button key={category} type="button" data-testid={`calc-mode-${category}`} onClick={() => setModeCategory(category)} className="calculator-mode-option">
                        {english ? MODE_LABELS[category]?.en ?? category : MODE_LABELS[category]?.ar ?? category}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              st.keypadMode === 'basic' ? (
                <div id="calculator-basic-panel" role="group" aria-label={t('لوحة الأرقام الأساسية', 'Basic keypad')} data-testid="calculator-basic-panel">
                  {renderNumberPad()}
                </div>
              ) : (
                <div id="calculator-scientific-panel" role="group" aria-label={t('لوحة الأزرار العلمية الكاملة', 'Full scientific keypad')} data-testid="calculator-scientific-panel" className="calculator-scientific-layout">
                  <div className="calculator-science">
                    {ROWS.map((r, i) => <div key={i} className="calculator-science-row">{r.map(renderKey)}</div>)}
                  </div>
                  {renderNumberPad()}
                </div>
              )
            )}
          </div>
        )}
        <div className="flex justify-between font-mono-num text-[10px] text-muted-foreground px-0.5">
          <span>Ans={formatResult(st.vars.Ans, false)}</span>
          <span>M={formatResult(st.vars.M, false)}</span>
          {alpha && <span>A={formatResult(st.vars.A, false)} B={formatResult(st.vars.B, false)}</span>}
        </div>
      </div>
      </div>
      <button type="button" data-testid="button-calc-resize-width" aria-label={t('اسحب يمينًا أو يسارًا لتغيير عرض الحاسبة', 'Drag horizontally to resize calculator width')}
        title={t('اسحب لتغيير العرض', 'Drag to resize width')} onPointerDown={(event) => startResize(event, 'horizontal')} className="calculator-resize-edge calculator-resize-width">
        <GripVertical aria-hidden="true" className="size-3.5" />
      </button>
      <button type="button" data-testid="button-calc-resize-height" aria-label={t('اسحب لتغيير ارتفاع الحاسبة', 'Drag to resize calculator height')}
        title={t('اسحب لتغيير الارتفاع', 'Drag to resize height')} onPointerDown={(event) => startResize(event, 'vertical')} className="calculator-resize-edge calculator-resize-height">
        <GripHorizontal aria-hidden="true" className="size-3.5" />
      </button>
      <button type="button" data-testid="button-calc-resize" aria-label={t('اسحب من الزاوية لتغيير العرض والارتفاع معًا', 'Drag the corner to resize width and height together')}
        title={t('اسحب الزاوية لتغيير العرض والارتفاع معًا', 'Drag corner to resize width and height together')}
        onPointerDown={(event) => startResize(event, 'corner')} className="calculator-resize-handle">
        <MoveDiagonal className="size-3.5" />
      </button>
      </div>
      <CalculatorScanWorkflow
        open={scanOpen}
        initialStream={scanStream}
        initialError={scanError}
        getDocumentSource={getCurrentDocumentScanSource}
        requestScreenCapture={requestScreenCapture}
        onStreamChange={setScanStream}
        onClose={() => { setScanOpen(false); setScanStream(null); setScanError(null); }}
        onUseExpression={calculateScannedExpression}
      />
    </>
  );
}
