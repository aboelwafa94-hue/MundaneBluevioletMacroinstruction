import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Calculator as CalcIcon, GripHorizontal, History, Minus, Trash2, X } from 'lucide-react';
import { evaluate, errorMessage, formatResult, type AngleMode, type CalcVars } from '@/lib/calc';
import { readJSON, useSettings } from '@/lib/settings';
import { useActionHandlers } from '@/lib/remote';
import { cn } from '@/lib/utils';

interface CalcCtx { open: boolean; toggle: () => void; setOpen: (v: boolean) => void }
const Ctx = createContext<CalcCtx | null>(null);
export function useCalculator() {
  const c = useContext(Ctx);
  if (!c) throw new Error('CalculatorProvider missing');
  return c;
}

export function CalculatorProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const toggle = useCallback(() => { setMinimized(false); setOpen((v) => !v); }, []);
  // Hotkey is dispatched by the unified remote/shortcut layer (default Alt+C, rebindable).
  useActionHandlers({ calculator: () => toggle() });
  return (
    <Ctx.Provider value={{ open, toggle, setOpen }}>
      {children}
      <Calculator visible={open} onClose={() => { setOpen(false); setMinimized(false); }} onMinimize={() => { setOpen(false); setMinimized(true); }} />
      {minimized && !open && (
        <button type="button" data-testid="button-calc-restore" onClick={() => { setOpen(true); setMinimized(false); }} className="fixed bottom-5 left-5 z-[60] flex items-center gap-2 rounded-xl border border-border bg-secondary px-4 py-3 text-sm shadow-xl" title="استعادة الحاسبة · Restore calculator">
          <CalcIcon className="size-4 text-primary" /> الحاسبة — متابعة
        </button>
      )}
    </Ctx.Provider>
  );
}

interface HistItem { expr: string; value: number }
interface Persist {
  mode: AngleMode; fraction: boolean; vars: CalcVars; history: HistItem[]; pos: { x: number; y: number } | null;
  expr: string; result: { value: number } | null; error: string | null;
  shift: boolean; alpha: boolean; sto: boolean; showHist: boolean; justEvaluated: boolean;
  selection: { start: number; end: number };
}
const KEY = 'aew:calculator';
const defaults: Persist = {
  mode: 'deg', fraction: false, vars: { Ans: 0, M: 0, A: 0, B: 0, C: 0, D: 0 }, history: [], pos: null,
  expr: '', result: null, error: null, shift: false, alpha: false, sto: false, showHist: false,
  justEvaluated: false, selection: { start: 0, end: 0 },
};

type KeyDef = { id: string; label: string; shift?: string; kind?: 'num' | 'op' | 'fn' | 'ctl' | 'eq' | 'mem' };

const ROWS: KeyDef[][] = [
  [{ id: 'sin', label: 'sin', shift: 'sin⁻¹', kind: 'fn' }, { id: 'cos', label: 'cos', shift: 'cos⁻¹', kind: 'fn' }, { id: 'tan', label: 'tan', shift: 'tan⁻¹', kind: 'fn' }, { id: '(', label: '(', kind: 'fn' }, { id: ')', label: ')', kind: 'fn' }],
  [{ id: 'log', label: 'log', shift: '10ˣ', kind: 'fn' }, { id: 'ln', label: 'ln', shift: 'eˣ', kind: 'fn' }, { id: 'pow', label: 'xʸ', shift: 'ʸ√x', kind: 'fn' }, { id: 'sqrt', label: '√', shift: '∛', kind: 'fn' }, { id: 'sq', label: 'x²', shift: 'x³', kind: 'fn' }],
  [{ id: 'fact', label: 'x!', shift: '|x|', kind: 'fn' }, { id: 'npr', label: 'nPr', kind: 'fn' }, { id: 'ncr', label: 'nCr', kind: 'fn' }, { id: 'pi', label: 'π', kind: 'fn' }, { id: 'e', label: 'e', kind: 'fn' }],
];
const MEM_ROW: KeyDef[] = [{ id: 'mc', label: 'MC', kind: 'mem' }, { id: 'mr', label: 'MR', kind: 'mem' }, { id: 'm+', label: 'M+', kind: 'mem' }, { id: 'm-', label: 'M−', kind: 'mem' }, { id: 'inv', label: 'x⁻¹', kind: 'fn' }];
const ALPHA_ROW: KeyDef[] = [{ id: 'A', label: 'A', kind: 'mem' }, { id: 'B', label: 'B', kind: 'mem' }, { id: 'C', label: 'C', kind: 'mem' }, { id: 'D', label: 'D', kind: 'mem' }, { id: 'sto', label: 'STO', kind: 'mem' }];
const PAD: KeyDef[][] = [
  [{ id: '7', label: '7', kind: 'num' }, { id: '8', label: '8', kind: 'num' }, { id: '9', label: '9', kind: 'num' }, { id: 'del', label: 'DEL', kind: 'ctl' }, { id: '/', label: '÷', kind: 'op' }],
  [{ id: '4', label: '4', kind: 'num' }, { id: '5', label: '5', kind: 'num' }, { id: '6', label: '6', kind: 'num' }, { id: '*', label: '×', kind: 'op' }, { id: '-', label: '−', kind: 'op' }],
  [{ id: '1', label: '1', kind: 'num' }, { id: '2', label: '2', kind: 'num' }, { id: '3', label: '3', kind: 'num' }, { id: '+', label: '+', kind: 'op' }, { id: 'ans', label: 'Ans', kind: 'op' }],
  [{ id: '0', label: '0', kind: 'num' }, { id: '.', label: '.', kind: 'num' }, { id: ',', label: ',', kind: 'num' }, { id: 'exp', label: '×10ˣ', kind: 'op' }, { id: '=', label: '=', kind: 'eq' }],
];

const INSERT: Record<string, string> = {
  sin: 'sin(', cos: 'cos(', tan: 'tan(', asin: 'asin(', acos: 'acos(', atan: 'atan(',
  log: 'log(', ln: 'ln(', '10x': '10^(', ex: 'e^(', pow: '^(', root: 'root(', sqrt: 'sqrt(', cbrt: 'cbrt(',
  sq: '^2', cube: '^3', fact: '!', abs: 'abs(', npr: 'nPr(', ncr: 'nCr(', pi: 'pi', e: 'e', inv: '^(-1)',
  '(': '(', ')': ')', ',': ',', '.': '.', exp: '*10^(', ans: 'Ans', mr: 'M',
  '/': '/', '*': '*', '-': '-', '+': '+',
};
const SHIFT_MAP: Record<string, string> = { sin: 'asin', cos: 'acos', tan: 'atan', log: '10x', ln: 'ex', pow: 'root', sqrt: 'cbrt', sq: 'cube', fact: 'abs' };

function Calculator({ visible, onClose, onMinimize }: { visible: boolean; onClose: () => void; onMinimize: () => void }) {
  const { t, english } = useSettings();
  // Merge the old memory/history-only record without discarding existing data.
  const [st, setSt] = useState<Persist>(() => {
    const saved = readJSON<Partial<Persist>>(KEY, {});
    return { ...defaults, ...saved, vars: { ...defaults.vars, ...saved.vars } };
  });
  const [expr, setExpr] = useState(st.expr);
  const [result, setResult] = useState<{ value: number } | null>(st.result);
  const [error, setError] = useState<string | null>(st.error);
  const [shift, setShift] = useState(st.shift);
  const [alpha, setAlpha] = useState(st.alpha);
  const [sto, setSto] = useState(st.sto);
  const [showHist, setShowHist] = useState(st.showHist);
  const [selection, setSelection] = useState(st.selection);
  const [storageError, setStorageError] = useState(false);
  const [flash, setFlash] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const justEval = useRef(st.justEvaluated);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        ...st, expr, result, error, shift, alpha, sto, showHist, selection, justEvaluated: justEval.current,
      }));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [st, expr, result, error, shift, alpha, sto, showHist, selection]);
  useEffect(() => {
    if (!visible) return;
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(selection.start, selection.end);
    });
    return () => cancelAnimationFrame(frame);
    // Restore the saved caret only when opening, not after every keystroke.
  }, [visible]);

  const pos = st.pos ?? { x: 24, y: Math.max(16, window.innerHeight - 640) };
  const clamp = useCallback((p: { x: number; y: number }) => {
    const w = boxRef.current?.offsetWidth ?? 340, h = boxRef.current?.offsetHeight ?? 560;
    return { x: Math.min(Math.max(8, p.x), Math.max(8, window.innerWidth - w - 8)), y: Math.min(Math.max(8, p.y), Math.max(8, window.innerHeight - h - 8)) };
  }, []);
  useEffect(() => {
    const onResize = () => setSt((s) => (s.pos ? { ...s, pos: clamp(s.pos) } : s));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clamp]);

  const startDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const sx = e.clientX - pos.x, sy = e.clientY - pos.y;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => setSt((s) => ({ ...s, pos: clamp({ x: ev.clientX - sx, y: ev.clientY - sy }) }));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const insert = (s: string) => {
    const el = inputRef.current;
    let base = expr;
    if (justEval.current) {
      base = /^[+\-*/^!]/.test(s) ? 'Ans' : '';
      justEval.current = false;
    }
    const start = justEval.current || !el || base !== expr ? base.length : el.selectionStart ?? base.length;
    const end = base !== expr || !el ? start : el.selectionEnd ?? start;
    const next = base.slice(0, start) + s + base.slice(end);
    setExpr(next);
    setError(null);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + s.length, start + s.length);
    });
  };

  const compute = (src: string): number | null => {
    try {
      const v = evaluate(src, st.mode, st.vars);
      return v;
    } catch (e) {
      const m = errorMessage(e);
      if (m) setError(m);
      return null;
    }
  };

  const equals = () => {
    if (!expr.trim()) return;
    const v = compute(expr);
    if (v === null) return;
    setResult({ value: v });
    setFlash((f) => f + 1);
    justEval.current = true;
    setSt((s) => ({ ...s, vars: { ...s.vars, Ans: v }, history: [{ expr, value: v }, ...s.history.filter((h) => h.expr !== expr)].slice(0, 40) }));
  };

  const memValue = () => (expr.trim() && !justEval.current ? compute(expr) : result?.value ?? st.vars.Ans);

  const press = (id: string) => {
    if (id === 'shift') { setShift((v) => !v); setAlpha(false); return; }
    if (id === 'alpha') { setAlpha((v) => !v); setShift(false); setSto(false); return; }
    const realId = shift && SHIFT_MAP[id] ? SHIFT_MAP[id] : id;
    setShift(false);
    switch (realId) {
      case 'mode': setSt((s) => ({ ...s, mode: s.mode === 'deg' ? 'rad' : 'deg' })); return;
      case 'sd': setSt((s) => ({ ...s, fraction: !s.fraction })); return;
      case 'ac': setExpr(''); setResult(null); setError(null); justEval.current = false; return;
      case 'del': {
        if (justEval.current) { justEval.current = false; }
        const el = inputRef.current;
        const a = el?.selectionStart ?? expr.length, b = el?.selectionEnd ?? expr.length;
        if (a !== b) { setExpr(expr.slice(0, a) + expr.slice(b)); return; }
        if (a === 0) return;
        const m = expr.slice(0, a).match(/(asin\(|acos\(|atan\(|sin\(|cos\(|tan\(|log\(|ln\(|sqrt\(|cbrt\(|root\(|abs\(|nPr\(|nCr\(|Ans|pi|.)$/);
        const n = m ? m[0].length : 1;
        setExpr(expr.slice(0, a - n) + expr.slice(a));
        requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a - n, a - n); });
        setError(null);
        return;
      }
      case '=': equals(); return;
      case 'mc': setSt((s) => ({ ...s, vars: { ...s.vars, M: 0 } })); return;
      case 'm+': case 'm-': {
        const v = memValue();
        if (v === null) return;
        setSt((s) => ({ ...s, vars: { ...s.vars, M: s.vars.M + (realId === 'm+' ? v : -v) } }));
        justEval.current = true;
        return;
      }
      case 'sto': setSto((v) => !v); return;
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

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); equals(); return; }
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    if (justEval.current && e.key.length === 1 && !e.ctrlKey) {
      e.preventDefault();
      if (e.key === '!' ) insert('!');
      else insert(e.key);
    }
  };

  const display = error ?? (result ? formatResult(result.value, st.fraction) : '0');

  const keyClass = (k: KeyDef) => cn(
    'relative h-10 rounded-md text-[13px] font-medium select-none transition-[transform,background-color] duration-100 active:scale-[0.96] outline-none focus-visible:ring-2 focus-visible:ring-ring',
    k.kind === 'num' && 'bg-[hsl(218_30%_20%)] hover:bg-[hsl(218_30%_24%)] text-foreground text-[15px] font-mono-num',
    k.kind === 'op' && 'bg-[hsl(218_34%_16%)] hover:bg-[hsl(218_34%_20%)] text-[hsl(var(--gold))] text-[15px]',
    k.kind === 'fn' && 'bg-[hsl(220_38%_13%)] hover:bg-[hsl(220_38%_17%)] text-foreground/90',
    k.kind === 'mem' && 'bg-[hsl(220_38%_13%)] hover:bg-[hsl(220_38%_17%)] text-[hsl(184_50%_62%)] text-[12px]',
    k.kind === 'ctl' && 'bg-[hsl(5_45%_32%)] hover:bg-[hsl(5_45%_37%)] text-[hsl(40_40%_95%)] text-[12px]',
    k.kind === 'eq' && 'bg-primary hover:bg-[hsl(184_64%_38%)] text-primary-foreground text-lg',
  );

  const renderKey = (k: KeyDef) => (
    <button
      key={k.id}
      type="button"
      data-testid={`calc-key-${k.id}`}
      className={keyClass(k)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => press(k.id)}
    >
      {k.shift && <span className={cn('absolute top-0.5 inset-x-0 text-[9px] leading-none transition-opacity', shift ? 'text-[hsl(var(--gold))] opacity-100' : 'opacity-40')}>{k.shift}</span>}
      <span className={cn(k.shift && 'relative top-1', shift && k.shift && 'opacity-50')}>{k.label}</span>
    </button>
  );

  return (
    <div
      ref={boxRef}
      hidden={!visible}
      dir="ltr"
      role="dialog"
      aria-label={t('الآلة الحاسبة العلمية', 'Scientific calculator')}
      data-testid="calculator"
      className="fixed z-[60] w-[332px] max-w-[calc(100vw-16px)] rounded-xl border border-[hsl(218_30%_24%)] bg-[hsl(221_44%_9%/0.97)] shadow-2xl rise"
      style={{ left: pos.x, top: pos.y }}
    >
      <div onPointerDown={startDrag} className="flex items-center gap-2 px-3 h-10 cursor-grab active:cursor-grabbing border-b border-border touch-none">
        <GripHorizontal className="size-4 text-muted-foreground" />
        <span dir="rtl" className="text-[13px] text-muted-foreground flex-1">{english ? 'الحاسبة · Calculator' : 'الآلة الحاسبة'}</span>
        <button type="button" data-testid="button-calc-history" onClick={() => setShowHist((v) => !v)} className={cn('p-1.5 rounded-md hover:bg-secondary', showHist && 'text-[hsl(var(--gold))]')} title={t('السجل', 'History')}><History className="size-4" /></button>
        <button type="button" data-testid="button-calc-minimize" aria-label={t('تصغير مع الاحتفاظ بالعمليات', 'Minimize and keep calculations')} onClick={onMinimize} className="p-1.5 rounded-md hover:bg-secondary" title={t('تصغير', 'Minimize')}><Minus className="size-4" /></button>
        <button type="button" data-testid="button-calc-close" aria-label={t('إخفاء الحاسبة دون مسح', 'Hide calculator without clearing')} onClick={onClose} className="p-1.5 rounded-md hover:bg-secondary" title={t('إخفاء دون مسح', 'Hide without clearing')}><X className="size-4" /></button>
      </div>

      <div className="p-3 space-y-2.5">
        {storageError && <p role="alert" dir="rtl" className="text-xs text-amber-300">{t('تعذر الحفظ المحلي. لا تغلق التطبيق قبل إتاحة مساحة أو السماح بالتخزين.', 'Local save failed. Free storage or allow site storage before closing the app.')}</p>}
        <div className="rounded-lg bg-[hsl(184_30%_88%)] text-[hsl(220_40%_14%)] px-3 py-2 shadow-inner">
          <div className="flex gap-1.5 text-[10px] font-semibold tracking-wider h-3.5">
            <span className={cn(!shift && 'opacity-0')}>S</span>
            <span className={cn(!alpha && 'opacity-0')}>A</span>
            <span className={cn(!sto && 'opacity-0')}>STO</span>
            <span className={cn(st.vars.M === 0 && 'opacity-0')}>M</span>
            <span className="ms-auto">{st.mode === 'deg' ? 'DEG' : 'RAD'}</span>
            <span>{st.fraction ? 'a/b' : 'd'}</span>
          </div>
          <input
            ref={inputRef}
            data-testid="input-calc-expression"
            value={expr}
            onChange={(e) => { setExpr(e.target.value); setError(null); justEval.current = false; }}
            onSelect={(e) => {
              const el = e.currentTarget;
              setSelection({ start: el.selectionStart ?? expr.length, end: el.selectionEnd ?? expr.length });
            }}
            onKeyDown={onKeyDown}
            spellCheck={false}
            autoComplete="off"
            placeholder="2(3+4)^2 / sin(30)"
            className="w-full bg-transparent font-mono-num text-[15px] outline-none placeholder:text-[hsl(220_20%_50%)] mt-0.5"
          />
          <div key={flash} data-testid="text-calc-result" className={cn('text-end font-mono-num text-[26px] leading-tight truncate', error && 'text-[hsl(5_60%_40%)] text-xl', flash > 0 && !error && 'rise')}>
            {display}
          </div>
        </div>

        {showHist ? (
          <div className="h-[296px] flex flex-col rounded-lg border border-border">
            <div dir="rtl" className="flex items-center justify-between px-3 py-2 text-xs text-muted-foreground border-b border-border">
              <span>{t('سجل العمليات', 'History')} ({st.history.length})</span>
              <button type="button" data-testid="button-calc-clear-history" onClick={() => setSt((s) => ({ ...s, history: [] }))} disabled={!st.history.length} className="flex items-center gap-1 hover:text-foreground disabled:opacity-40"><Trash2 className="size-3.5" />{t('مسح', 'Clear')}</button>
            </div>
            <div className="flex-1 overflow-auto">
              {st.history.length === 0 && <p dir="rtl" className="p-6 text-center text-sm text-muted-foreground">{t('لا توجد عمليات بعد. اضغط = لحفظ النتيجة هنا.', 'No calculations yet.')}</p>}
              {st.history.map((h, i) => (
                <button key={i} type="button" data-testid={`button-calc-history-${i}`} title={t('متابعة من هذه النتيجة أو تعديل العملية', 'Continue from this result or edit expression')} onClick={() => {
                  setExpr(h.expr); setResult({ value: h.value }); setError(null);
                  setSt((s) => ({ ...s, vars: { ...s.vars, Ans: h.value } }));
                  justEval.current = true; setShowHist(false);
                  setSelection({ start: h.expr.length, end: h.expr.length });
                  requestAnimationFrame(() => { inputRef.current?.focus(); inputRef.current?.setSelectionRange(h.expr.length, h.expr.length); });
                }} className="w-full text-start px-3 py-2 border-b border-border/60 hover:bg-secondary/60">
                  <div className="font-mono-num text-xs text-muted-foreground truncate">{h.expr}</div>
                  <div className="font-mono-num text-sm text-[hsl(var(--gold))]">= {formatResult(h.value, st.fraction)}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="grid grid-cols-5 gap-1.5">
              <button type="button" data-testid="calc-key-shift" onMouseDown={(e) => e.preventDefault()} onClick={() => press('shift')} className={cn('h-8 rounded-md text-[11px] font-semibold transition-colors', shift ? 'bg-[hsl(var(--gold))] text-[hsl(220_45%_10%)]' : 'bg-secondary text-[hsl(var(--gold))] hover:bg-[hsl(218_32%_21%)]')}>SHIFT</button>
              <button type="button" data-testid="calc-key-alpha" onMouseDown={(e) => e.preventDefault()} onClick={() => press('alpha')} className={cn('h-8 rounded-md text-[11px] font-semibold transition-colors', alpha ? 'bg-[hsl(184_50%_55%)] text-[hsl(220_45%_10%)]' : 'bg-secondary text-[hsl(184_50%_62%)] hover:bg-[hsl(218_32%_21%)]')}>ALPHA</button>
              <button type="button" data-testid="calc-key-mode" onMouseDown={(e) => e.preventDefault()} onClick={() => press('mode')} className="h-8 rounded-md text-[11px] font-semibold bg-secondary hover:bg-[hsl(218_32%_21%)]">{st.mode === 'deg' ? 'DEG' : 'RAD'}</button>
              <button type="button" data-testid="calc-key-sd" onMouseDown={(e) => e.preventDefault()} onClick={() => press('sd')} className="h-8 rounded-md text-[11px] font-semibold bg-secondary hover:bg-[hsl(218_32%_21%)]" title={t('كسر / عشري', 'Fraction / decimal')}>S⇔D</button>
              <button type="button" data-testid="calc-key-ac" onMouseDown={(e) => e.preventDefault()} onClick={() => press('ac')} className="h-8 rounded-md text-[11px] font-semibold bg-[hsl(5_45%_32%)] hover:bg-[hsl(5_45%_37%)]">AC</button>
            </div>
            {ROWS.map((r, i) => <div key={i} className="grid grid-cols-5 gap-1.5">{r.map(renderKey)}</div>)}
            <div className="grid grid-cols-5 gap-1.5">{(alpha ? ALPHA_ROW : MEM_ROW).map(renderKey)}</div>
            <div className="h-px bg-border my-1" />
            {PAD.map((r, i) => <div key={i} className="grid grid-cols-5 gap-1.5">{r.map(renderKey)}</div>)}
          </div>
        )}
        <div className="flex justify-between font-mono-num text-[10px] text-muted-foreground px-0.5">
          <span>Ans={formatResult(st.vars.Ans, false)}</span>
          <span>M={formatResult(st.vars.M, false)}</span>
          {alpha && <span>A={formatResult(st.vars.A, false)} B={formatResult(st.vars.B, false)}</span>}
        </div>
      </div>
    </div>
  );
}
