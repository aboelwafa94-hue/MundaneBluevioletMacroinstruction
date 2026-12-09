import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isTypingTarget, readJSON, writeJSON } from '@/lib/settings';
import { shouldRouteRemoteArrowFromFocusedButton, type ArrowNavigationMode } from './air-keyboard-navigation.mjs';
import { DEFAULT_PRESENTER_LASER_TRAIL_DURATION_SECONDS, normalizeLaserTrailDurationSeconds } from './presenter-laser-trail.mjs';

/* ============================================================
 * Shortcut + remote bindings, presenter pointer settings and a
 * single unified keyboard dispatcher for all mapped actions.
 * ============================================================ */

export type ActionId =
  | 'toggleMode' | 'toolPen' | 'toolHighlight' | 'toolEraser' | 'toolSelect' | 'togglePreviousTool'
  | 'undo' | 'redo' | 'nextPage' | 'prevPage' | 'scrollUp' | 'scrollDown' | 'scrollLeft' | 'scrollRight'
  | 'firstPage' | 'lastPage' | 'presentationMode' | 'calculator' | 'toolbar'
  | 'toggleLaser' | 'clearLaser' | 'toggleBoard' | 'fullscreen' | 'toggleFiles'
  | 'toolText' | 'shapeLine' | 'shapeArrow' | 'shapeRect' | 'shapeEllipse'
  | 'clearPage' | 'deleteSelection' | 'openToolbarSettings' | 'openPenSettings' | 'openScrollSettings'
  | 'color1' | 'color2' | 'color3' | 'color4' | 'color5' | 'color6';

export interface Combo { code: string; key: string; ctrl: boolean; alt: boolean; shift: boolean; meta: boolean }

export const ACTIONS: Array<{ id: ActionId; ar: string; en: string; repeat?: boolean }> = [
  { id: 'toggleMode', ar: 'تبديل تمرير / كتابة', en: 'Toggle Scroll / Write' },
  { id: 'toolPen', ar: 'القلم (مرة ثانية: نوع القلم)', en: 'Pen (again: cycle type)' },
  { id: 'toolHighlight', ar: 'قلم التظليل', en: 'Highlighter' },
  { id: 'toolEraser', ar: 'الممحاة', en: 'Eraser' },
  { id: 'toolSelect', ar: 'التحديد (لاسو)', en: 'Lasso select' },
  { id: 'togglePreviousTool', ar: 'التبديل بين الأداة الحالية والسابقة', en: 'Toggle current / previous tool' },
  { id: 'undo', ar: 'تراجع', en: 'Undo', repeat: true },
  { id: 'redo', ar: 'إعادة', en: 'Redo', repeat: true },
  { id: 'nextPage', ar: 'الصفحة التالية', en: 'Next page', repeat: true },
  { id: 'prevPage', ar: 'الصفحة السابقة', en: 'Previous page', repeat: true },
  { id: 'scrollUp', ar: 'تمرير لأعلى', en: 'Scroll up', repeat: true },
  { id: 'scrollDown', ar: 'تمرير لأسفل', en: 'Scroll down', repeat: true },
  { id: 'scrollLeft', ar: 'تمرير لليسار', en: 'Scroll left', repeat: true },
  { id: 'scrollRight', ar: 'تمرير لليمين', en: 'Scroll right', repeat: true },
  { id: 'firstPage', ar: 'الصفحة الأولى', en: 'First page' },
  { id: 'lastPage', ar: 'الصفحة الأخيرة', en: 'Last page' },
  { id: 'presentationMode', ar: 'وضع العرض بالريموت', en: 'Presentation remote mode' },
  { id: 'calculator', ar: 'الآلة الحاسبة', en: 'Calculator' },
  { id: 'toolbar', ar: 'إظهار / إخفاء الشريط', en: 'Show / hide toolbar' },
  { id: 'toggleLaser', ar: 'مؤشر العرض (تشغيل / إيقاف)', en: 'Presenter pointer on / off' },
  { id: 'clearLaser', ar: 'إخفاء نقطة المؤشر فوراً', en: 'Dismiss pointer dot' },
  { id: 'toggleBoard', ar: 'تبديل PDF / السبورة', en: 'Switch PDF / whiteboard' },
  { id: 'fullscreen', ar: 'ملء الشاشة', en: 'Fullscreen' },
  { id: 'toggleFiles', ar: 'إظهار / إخفاء ملفات المكتبة', en: 'Show / hide file library' },
  { id: 'toolText', ar: 'أداة النص', en: 'Text tool' },
  { id: 'shapeLine', ar: 'أداة الخط', en: 'Line tool' },
  { id: 'shapeArrow', ar: 'أداة السهم', en: 'Arrow tool' },
  { id: 'shapeRect', ar: 'أداة المستطيل', en: 'Rectangle tool' },
  { id: 'shapeEllipse', ar: 'أداة الشكل البيضاوي', en: 'Ellipse tool' },
  { id: 'clearPage', ar: 'مسح تعليقات الصفحة', en: 'Clear page annotations' },
  { id: 'deleteSelection', ar: 'حذف التحديد', en: 'Delete selection' },
  { id: 'openToolbarSettings', ar: 'تخصيص الشريط', en: 'Customize toolbar' },
  { id: 'openPenSettings', ar: 'إعدادات القلم', en: 'Pen settings' },
  { id: 'openScrollSettings', ar: 'إعدادات التمرير', en: 'Scroll settings' },
  { id: 'color1', ar: 'لون القلم رقم 1', en: 'Pen colour 1' },
  { id: 'color2', ar: 'لون القلم رقم 2', en: 'Pen colour 2' },
  { id: 'color3', ar: 'لون القلم رقم 3', en: 'Pen colour 3' },
  { id: 'color4', ar: 'لون القلم رقم 4', en: 'Pen colour 4' },
  { id: 'color5', ar: 'لون القلم رقم 5', en: 'Pen colour 5' },
  { id: 'color6', ar: 'لون القلم رقم 6', en: 'Pen colour 6' },
];

const c = (code: string, key: string, mods: Partial<Combo> = {}): Combo => ({ code, key, ctrl: false, alt: false, shift: false, meta: false, ...mods });

export const DEFAULT_BINDINGS: Record<ActionId, Combo | null> = {
  toggleMode: c('KeyV', 'v'),
  toolPen: c('KeyP', 'p'),
  toolHighlight: c('KeyH', 'h'),
  toolEraser: c('KeyE', 'e'),
  toolSelect: c('KeyS', 's'),
  undo: c('KeyZ', 'z', { ctrl: true }),
  redo: c('KeyY', 'y', { ctrl: true }),
  nextPage: c('PageDown', 'PageDown'),
  prevPage: c('PageUp', 'PageUp'),
  scrollUp: c('ArrowUp', 'ArrowUp'),
  scrollDown: c('ArrowDown', 'ArrowDown'),
  scrollLeft: c('ArrowLeft', 'ArrowLeft'),
  scrollRight: c('ArrowRight', 'ArrowRight'),
  firstPage: c('Home', 'Home'),
  lastPage: c('End', 'End'),
  presentationMode: c('KeyM', 'm'),
  calculator: c('KeyC', 'c', { alt: true }),
  toolbar: c('Period', '.', { ctrl: true }),
  toggleLaser: c('KeyB', 'b'),
  clearLaser: c('Escape', 'Escape'),
  toggleBoard: c('KeyW', 'w'),
  fullscreen: c('KeyF', 'f'),
  toggleFiles: c('KeyO', 'o', { ctrl: true, shift: true }),
  toolText: null,
  togglePreviousTool: c('KeyX', 'x'),
  shapeLine: null,
  shapeArrow: null,
  shapeRect: null,
  shapeEllipse: null,
  clearPage: null,
  deleteSelection: null,
  openToolbarSettings: null,
  openPenSettings: null,
  openScrollSettings: null,
  color1: null,
  color2: null,
  color3: null,
  color4: null,
  color5: null,
  color6: null,
};

/** Built-in fixed shortcuts. They yield to user bindings; capture warns about them. */
export const BUILTINS: Array<{ combo: Combo; ar: string; en: string }> = [
  { combo: c('Equal', '=', { ctrl: true }), ar: 'تكبير', en: 'Zoom in' },
  { combo: c('Minus', '-', { ctrl: true }), ar: 'تصغير', en: 'Zoom out' },
  { combo: c('Digit0', '0', { ctrl: true }), ar: 'ملاءمة العرض', en: 'Fit width' },
  { combo: c('KeyS', 's', { ctrl: true }), ar: 'حفظ فوري', en: 'Save now' },
  { combo: c('KeyZ', 'z', { ctrl: true, shift: true }), ar: 'إعادة (بديل)', en: 'Redo (alias)' },
  { combo: c('Delete', 'Delete'), ar: 'حذف المحدد', en: 'Delete selection' },
  { combo: c('Backspace', 'Backspace'), ar: 'حذف المحدد', en: 'Delete selection' },
  { combo: c('KeyT', 't'), ar: 'أداة النص', en: 'Text tool' },
  { combo: c('KeyL', 'l'), ar: 'خط', en: 'Line' },
  { combo: c('KeyA', 'a'), ar: 'سهم', en: 'Arrow' },
  { combo: c('KeyR', 'r'), ar: 'مستطيل', en: 'Rectangle' },
  { combo: c('KeyO', 'o'), ar: 'شكل بيضاوي', en: 'Ellipse' },
];

const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'CapsLock', 'OS', 'Fn', 'FnLock', 'Hyper', 'Super']);
export const isModifierOnly = (e: KeyboardEvent) => MODIFIER_KEYS.has(e.key);

/** Physical code for letters/digits/numpad (language independent); normalized key where no meaningful code exists (media keys). */
export function primaryOf(k: { code: string; key: string }) {
  const code = k.code && k.code !== 'Unidentified' ? k.code : '';
  if (code) return code;
  const key = k.key && k.key !== 'Unidentified' ? k.key : '';
  return key ? `key:${key.length === 1 ? key.toLowerCase() : key}` : '';
}
export function comboId(k: Combo) {
  const p = primaryOf(k);
  if (!p) return '';
  return `${k.ctrl ? 'C' : ''}${k.alt ? 'A' : ''}${k.shift ? 'S' : ''}${k.meta ? 'M' : ''}+${p}`;
}
export function comboFromEvent(e: KeyboardEvent): Combo {
  return { code: e.code || '', key: e.key || '', ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey };
}

const CODE_LABEL: Record<string, string> = {
  Period: '.', Comma: ',', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
  Minus: '-', Equal: '=', Backquote: '`', Space: 'Space', Enter: 'Enter', NumpadEnter: 'Num Enter', Escape: 'Esc',
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', NumpadAdd: 'Num +', NumpadSubtract: 'Num -',
  NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', AudioVolumeUp: 'Vol +', AudioVolumeDown: 'Vol -',
  AudioVolumeMute: 'Mute', MediaPlayPause: 'Play/Pause', MediaTrackNext: 'Next track', MediaTrackPrevious: 'Prev track',
  MediaStop: 'Stop', BrowserBack: 'Browser Back', BrowserForward: 'Browser Fwd',
};
export function primaryLabel(k: { code: string; key: string }) {
  const p = primaryOf(k);
  if (!p) return '?';
  if (p.startsWith('key:')) return p.slice(4);
  if (/^Key[A-Z]$/.test(p)) return p.slice(3);
  if (/^Digit\d$/.test(p)) return p.slice(5);
  if (/^Numpad\d$/.test(p)) return `Num ${p.slice(6)}`;
  return CODE_LABEL[p] ?? p;
}
export function comboLabel(k: Combo | null | undefined) {
  if (!k) return '';
  const parts: string[] = [];
  if (k.ctrl) parts.push('Ctrl');
  if (k.alt) parts.push('Alt');
  if (k.shift) parts.push('Shift');
  if (k.meta) parts.push('Win');
  parts.push(primaryLabel(k));
  return parts.join('+');
}

/* ---------- presenter pointer ---------- */
export type PointerStyle = 'laser' | 'laser-line' | 'dot' | 'ring' | 'spotlight';
export interface PresenterCfg {
  style: PointerStyle;
  size: number;
  color: string;
  /** Set only when the user picks a colour while the laser is active; the laser dot stays red until then. */
  laserDotColor?: string;
  visible: boolean;
  presentationMode: boolean;
  trailDurationSeconds: number;
}
export const DEFAULT_PRESENTER: PresenterCfg = {
  style: 'laser',
  size: 18,
  color: '#e8b04a',
  visible: true,
  presentationMode: false,
  trailDurationSeconds: DEFAULT_PRESENTER_LASER_TRAIL_DURATION_SECONDS,
};
export const POINTER_COLORS = ['#ff2a2a', '#e8b04a', '#2fc6c0', '#7cf06a', '#ff5fb0', '#f4f1e8'];

/* ---------- persistence + migration ---------- */
const KEY = 'aew:remote';
const VERSION = 2;
interface Stored {
  v: number;
  bindings: Partial<Record<ActionId, Combo | null>>;
  presenter: Partial<PresenterCfg>;
  arrowNavigationMode?: ArrowNavigationMode;
}

function validCombo(x: unknown): Combo | null | undefined {
  if (x === null) return null;
  if (!x || typeof x !== 'object') return undefined;
  const o = x as Record<string, unknown>;
  if (typeof o.code !== 'string' || typeof o.key !== 'string') return undefined;
  const k: Combo = { code: o.code, key: o.key, ctrl: !!o.ctrl, alt: !!o.alt, shift: !!o.shift, meta: !!o.meta };
  return comboId(k) ? k : undefined;
}
function load(): { bindings: Record<ActionId, Combo | null>; presenter: PresenterCfg; arrowNavigationMode: ArrowNavigationMode } {
  const raw = readJSON<Partial<Stored>>(KEY, {});
  const bindings = { ...DEFAULT_BINDINGS };
  const saved = raw.bindings && typeof raw.bindings === 'object' ? raw.bindings : {};
  for (const a of ACTIONS) {
    // Unknown/corrupt entries fall back to defaults; new actions added in later versions get their default.
    const v = validCombo((saved as Record<string, unknown>)[a.id]);
    if (v !== undefined) bindings[a.id] = v;
  }
  const p = { ...DEFAULT_PRESENTER, ...(raw.presenter ?? {}) };
  if (!['laser', 'laser-line', 'dot', 'ring', 'spotlight'].includes(p.style)) p.style = DEFAULT_PRESENTER.style;
  p.size = Math.min(48, Math.max(8, Number(p.size) || DEFAULT_PRESENTER.size));
  if (typeof p.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(p.color)) p.color = DEFAULT_PRESENTER.color;
  if (p.laserDotColor !== undefined && !/^#[0-9a-f]{6}$/i.test(String(p.laserDotColor))) delete p.laserDotColor;
  p.visible = p.visible !== false;
  p.presentationMode = p.presentationMode === true;
  p.trailDurationSeconds = normalizeLaserTrailDurationSeconds(p.trailDurationSeconds);
  const arrowNavigationMode = raw.arrowNavigationMode === 'page' || raw.arrowNavigationMode === 'pan'
    ? raw.arrowNavigationMode
    : 'smart';
  return { bindings, presenter: p, arrowNavigationMode };
}

/** Map of comboId -> actions bound to it (length > 1 means conflict). */
export function bindingIndex(b: Record<ActionId, Combo | null>) {
  const m = new Map<string, ActionId[]>();
  for (const a of ACTIONS) {
    const k = b[a.id]; if (!k) continue;
    const id = comboId(k); if (!id) continue;
    m.set(id, [...(m.get(id) ?? []), a.id]);
  }
  return m;
}
export const builtinFor = (k: Combo) => BUILTINS.find((x) => comboId(x.combo) === comboId(k));

/* ---------- context ---------- */
type Handler = (e: KeyboardEvent) => void;
interface RemoteCtx {
  bindings: Record<ActionId, Combo | null>;
  arrowNavigationMode: ArrowNavigationMode;
  setBinding: (a: ActionId, k: Combo | null) => void;
  setArrowNavigationMode: (mode: ArrowNavigationMode) => void;
  resetDefaults: () => void;
  conflicts: Map<string, ActionId[]>;
  label: (a: ActionId) => string;
  presenter: PresenterCfg;
  setPresenter: (p: Partial<PresenterCfg>) => void;
  setCapturing: (v: boolean) => void;
  capturingRef: React.MutableRefObject<boolean>;
  register: (a: ActionId, h: Handler) => () => void;
  invokeAction: (action: ActionId) => boolean;
  /** Lets the workspace run built-in (non-remappable) keys only when no binding claims the combo. */
  isBound: (e: KeyboardEvent) => boolean;
}
const Ctx = createContext<RemoteCtx | null>(null);
export function useRemote() {
  const v = useContext(Ctx);
  if (!v) throw new Error('RemoteProvider missing');
  return v;
}

function modalOpen() {
  return !!document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]');
}

function interactiveTarget(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  return !!element?.closest?.('button,a,input,textarea,select,[contenteditable="true"],[role="button"],[role="menuitem"],[role="slider"],[tabindex]:not([tabindex="-1"])');
}

export function RemoteProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(load);
  useEffect(() => writeJSON(KEY, { v: VERSION, ...state }), [state]);
  const capturingRef = useRef(false);
  const handlers = useRef(new Map<ActionId, Handler[]>());
  const conflicts = useMemo(() => bindingIndex(state.bindings), [state.bindings]);
  const indexRef = useRef(conflicts);
  indexRef.current = conflicts;

  const setBinding = useCallback((a: ActionId, k: Combo | null) => setState((s) => ({ ...s, bindings: { ...s.bindings, [a]: k } })), []);
  const setArrowNavigationMode = useCallback((arrowNavigationMode: ArrowNavigationMode) => setState((s) => ({ ...s, arrowNavigationMode })), []);
  const resetDefaults = useCallback(() => setState((s) => ({ ...s, bindings: { ...DEFAULT_BINDINGS }, arrowNavigationMode: 'smart' })), []);
  const setPresenter = useCallback((p: Partial<PresenterCfg>) => setState((s) => ({
    ...s,
    presenter: {
      ...s.presenter,
      ...p,
      trailDurationSeconds: p.trailDurationSeconds === undefined
        ? s.presenter.trailDurationSeconds
        : normalizeLaserTrailDurationSeconds(p.trailDurationSeconds),
    },
  })), []);
  const setCapturing = useCallback((v: boolean) => { capturingRef.current = v; }, []);
  const label = useCallback((a: ActionId) => comboLabel(state.bindings[a]), [state.bindings]);
  const register = useCallback((a: ActionId, h: Handler) => {
    const list = handlers.current.get(a) ?? [];
    list.push(h);
    handlers.current.set(a, list);
    return () => {
      const l = handlers.current.get(a) ?? [];
      const i = l.lastIndexOf(h);
      if (i >= 0) l.splice(i, 1);
    };
  }, []);
  const isBound = useCallback((e: KeyboardEvent) => indexRef.current.has(comboId(comboFromEvent(e))), []);
  const invokeAction = useCallback((action: ActionId) => {
    if (modalOpen()) return false;
    const list = handlers.current.get(action);
    if (!list?.length) return false;
    const combo = state.bindings[action];
    const canonicalArrowKey: Partial<Record<ActionId, string>> = {
      scrollUp: 'ArrowUp',
      scrollDown: 'ArrowDown',
      scrollLeft: 'ArrowLeft',
      scrollRight: 'ArrowRight',
    };
    const event = new KeyboardEvent('keydown', {
      key: canonicalArrowKey[action] ?? combo?.key ?? action,
      code: canonicalArrowKey[action] ?? combo?.code ?? '',
      ctrlKey: combo?.ctrl ?? false,
      altKey: combo?.alt ?? false,
      shiftKey: combo?.shift ?? false,
      metaKey: combo?.meta ?? false,
      cancelable: true,
    });
    list[list.length - 1](event);
    return true;
  }, [state.bindings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (capturingRef.current || e.defaultPrevented) return;
      if (e.isComposing || e.keyCode === 229) return; // IME
      if (isModifierOnly(e)) return;
      const actions = indexRef.current.get(comboId(comboFromEvent(e)));
      if (!actions) return;
      const target = e.target as HTMLElement | null;
      const inCalculator = !!target?.closest?.('[data-testid="calculator"]');
      // A remote must be able to hide the focused calculator again. Never
      // intercept plain printable characters used to enter an expression.
      const calculatorToggle = inCalculator && actions.length === 1 && actions[0] === 'calculator'
        && (e.ctrlKey || e.altKey || e.metaKey || e.key.length > 1);
      if ((isTypingTarget(e.target) || inCalculator) && !calculatorToggle) return;
      const focusedButton = !!target?.closest?.('button');
      const arrowNavigationFromButton = actions.length === 1 && shouldRouteRemoteArrowFromFocusedButton({
        key: e.key,
        action: actions[0],
        focusedButton,
        editableTarget: isTypingTarget(e.target),
        calculatorTarget: inCalculator,
        dialogOpen: modalOpen(),
        menuItemTarget: !!target?.closest?.('[role="menuitem"],[role="option"],[role="tab"]'),
        sliderTarget: !!target?.closest?.('[role="slider"],input[type="range"]'),
      });
      if (interactiveTarget(e.target) && !state.presenter.presentationMode && !calculatorToggle && !arrowNavigationFromButton) return;
      // Ambiguous: two actions on one key -> never dispatch either.
      if (actions.length > 1) { e.preventDefault(); return; }
      const a = actions[0];
      // Escape belongs to open dialogs (they close themselves).
      if (e.key === 'Escape' && modalOpen()) return;
      if (modalOpen() && a !== 'calculator') return;
      const def = ACTIONS.find((x) => x.id === a);
      const list = handlers.current.get(a);
      if (!list || !list.length) return;
      e.preventDefault();
      if (calculatorToggle) e.stopPropagation();
      if (e.repeat && !def?.repeat) return; // held key must not flicker toggles
      list[list.length - 1](e);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [state.presenter.presentationMode]);

  const value = useMemo<RemoteCtx>(() => ({
    bindings: state.bindings, arrowNavigationMode: state.arrowNavigationMode, setBinding, setArrowNavigationMode,
    resetDefaults, conflicts, label, presenter: state.presenter, setPresenter,
    setCapturing, capturingRef, register, invokeAction, isBound,
  }), [state, setBinding, setArrowNavigationMode, resetDefaults, conflicts, label, setPresenter, setCapturing, register, invokeAction, isBound]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Register handlers for mapped actions; always calls the latest closure. */
export function useActionHandlers(map: Partial<Record<ActionId, Handler>>) {
  const { register } = useRemote();
  const ref = useRef(map);
  ref.current = map;
  const keys = Object.keys(map).sort().join(',');
  useEffect(() => {
    const offs = (keys ? keys.split(',') : []).map((a) => register(a as ActionId, (e) => ref.current[a as ActionId]?.(e)));
    return () => offs.forEach((f) => f());
  }, [keys, register]);
}
