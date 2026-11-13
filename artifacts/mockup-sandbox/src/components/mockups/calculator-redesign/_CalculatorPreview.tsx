import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Calculator, GripHorizontal, GripVertical,
  History, Maximize2, Menu, Minus, MoreHorizontal, Pin, PinOff, ScanLine,
  Settings2, Sigma, X,
} from "lucide-react";
import "./_group.css";
import "./_calculator-preview.css";
import { formatDms, formatResult } from "../../../../../abu-el-wafa/src/lib/calc.ts";
import {
  ALPHA_MAP, ALPHA_ROW, CURRENT_ALPHA_MAP, CURRENT_ROWS, CURRENT_SHIFT_MAP, INSERT, MEM_ROW,
  MODE_AUDIT, MODE_MENU, MODE_NAMES, PAD, ROWS,
  REFERENCE_PAD, SHIFT_MAP, consumeOneShotModifiers, evaluatePreviewExpression, pastePreviewExpression,
  copyPreviewExpression, resolveKeyAction, type PreviewKey,
} from "./calculator-preview-logic";

type Variant = "current" | "proposed";
type KeyDef = PreviewKey;
type HistoryEntry = { expression: string; result: string };
const INITIAL_HISTORY: HistoryEntry[] = [
  { expression: "1.013 × 10^23", result: "1.013 × 10^23" },
  { expression: "33233", result: "3.3233 × 10^4" },
  { expression: "56262", result: "5.6262 × 10^4" },
  { expression: "2 × 10^5 ÷ 2", result: "1 × 10^5" },
];

function renderMathDisplay(source: string) {
  const match = source.match(/^(.*?)\s*(?:×\s*10\^|e)([+-]?\d+)$/i);
  if (!match) return source;
  return <>{match[1]} × 10<sup>{match[2]}</sup></>;
}

function keyIsActive(id: string, hyp: boolean, dms: boolean) {
  return (id === "hyp" && hyp) || (id === "dms" && dms);
}

export function CalculatorPreview({ variant }: { variant: Variant }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [viewport, setViewport] = useState({
    w: typeof window === "undefined" ? 500 : window.innerWidth,
    h: typeof window === "undefined" ? 900 : window.innerHeight,
  });
  const [shift, setShift] = useState(false);
  const [alpha, setAlpha] = useState(false);
  const [hyp, setHyp] = useState(false);
  const [dms, setDms] = useState(false);
  const [fraction, setFraction] = useState(false);
  const [engineering, setEngineering] = useState(false);
  const [engineeringStep, setEngineeringStep] = useState(0);
  const [angle, setAngle] = useState<"DEG" | "RAD">("DEG");
  const [expression, setExpression] = useState("2×10^5 ÷ 2×10^0");
  const [result, setResult] = useState<number | null>(100000);
  const [resultApproximate, setResultApproximate] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(INITIAL_HISTORY);
  const [calcVars, setCalcVars] = useState({ Ans: 100000, M: 0, A: 0, B: 0, C: 0, D: 0 });
  const [storeArmed, setStoreArmed] = useState(false);
  const [notice, setNotice] = useState("واجهة المعاينة فقط؛ محرك الحسابات الأصلي لم يتغير.");
  const [warning, setWarning] = useState(false);
  const [category, setCategory] = useState("");
  const [showHistory, setShowHistory] = useState(true);
  const [showMenu, setShowMenu] = useState(false);
  const [showQuickSettings, setShowQuickSettings] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [size, setSize] = useState({ w: variant === "proposed" ? 448 : 414, h: 848 });
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [caretSide, setCaretSide] = useState<"left" | "right" | "numerator" | "denominator">("right");

  useEffect(() => {
    const updateViewport = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);
  const panelWidth = Math.min(size.w, Math.max(290, viewport.w - 28));
  const panelHeight = Math.min(size.h, Math.max(560, viewport.h - 52));

  const insert = (value: string, caretOffsetFromEnd = 0) => {
    const input = inputRef.current;
    const current = expression;
    const start = input?.selectionStart ?? current.length;
    const end = input?.selectionEnd ?? start;
    const next = `${current.slice(0, start)}${value}${current.slice(end)}`;
    const caret = start + value.length - caretOffsetFromEnd;
    setExpression(next);
    setResult(null);
    setResultApproximate(false);
    setWarning(false);
    setCategory("");
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(caret, caret);
    });
  };
  const showCategory = (name: string) => {
    setCategory(name);
    setShowMenu(true);
    setNotice(`${MODE_NAMES[name] ?? name}: ${MODE_AUDIT[name] ?? ""}`);
    setWarning(false);
  };
  const executeCalculation = () => {
    try {
      const angleMode = angle === "DEG" ? "deg" : "rad";
      const evaluated = evaluatePreviewExpression(expression, angleMode, calcVars);
      const value = evaluated.value;
      setResult(value);
      setResultApproximate(evaluated.derivative);
      setCalcVars((current) => ({ ...current, Ans: value }));
      const formatted = dms
        ? formatDms(value, angleMode)
        : formatResult(value, fraction, engineering, engineeringStep);
      setHistory((current) => [{ expression, result: `${evaluated.derivative ? "≈ " : ""}${formatted}` }, ...current].slice(0, 80));
      setShowHistory(true);
      setNotice(evaluated.derivative
        ? `مشتقة عددية عند x=${evaluated.at}: ${evaluated.expression}`
        : "تم الحساب باستخدام محرك الحسابات الحالي في المعاينة.");
      setWarning(false);
    } catch (error) {
      setResult(null);
      setResultApproximate(false);
      setNotice(error instanceof Error ? error.message : "تعذر حساب التعبير.");
      setWarning(true);
    }
  };
  const applyId = (id: string) => {
    if (id === "mode") { setAngle((value) => value === "DEG" ? "RAD" : "DEG"); setNotice("تم تبديل وحدة الزوايا في المعاينة."); return; }
    if (id === "sd") { setFraction((value) => !value); setNotice("تبديل عرض النتيجة: كسر / عدد عشري."); return; }
    if (id === "eng") {
      if (engineering) {
        setEngineeringStep((value) => value >= 200 ? -200 : value + 1);
        setNotice(`ENG: تحريك الأس خطوة واحدة (${engineeringStep + 1}).`);
      } else {
        setEngineering(true);
        setEngineeringStep(0);
        setNotice("تم تفعيل نمط ENG في المعاينة.");
      }
      return;
    }
    if (id === "hyp") { setHyp((value) => !value); setNotice("تبديل الدوال المثلثية / الزائدية."); return; }
    if (id === "dms") { setDms((value) => !value); setNotice(dms ? "عرض النتيجة العادي." : "عرض النتائج بصيغة درجات/دقائق/ثوانٍ."); return; }
    if (id === "up" || id === "down") { moveCaret(id); return; }
    if (id.startsWith("unsupported-")) {
      setNotice("هذا الاختصار ظاهر في المرجع، لكن وظيفته غير مؤكدة أو غير مدعومة بالمحرك الحالي؛ لم أغيّر المحرك.");
      setWarning(true);
      return;
    }
    if (id === "ac") { setExpression(""); setResult(null); setNotice("تم مسح الإدخال الحالي في المعاينة."); setWarning(false); return; }
    if (id === "del") { setExpression((value) => value.slice(0, -1)); setResult(null); setNotice("حذف آخر رمز."); setWarning(false); return; }
    if (id === "calc" || id === "=") { executeCalculation(); return; }
    if (id === "integral") { insert("integral(,0,1)", 5); setNotice("أُدرج قالب التكامل؛ اكتب الدالة ثم حدي التكامل."); return; }
    if (id === "derivative") {
      const template = "d/dx(, 0)";
      insert(template, template.length - "d/dx(".length);
      setCaretSide("right");
      setNotice("اكتب الدالة بعد d/dx( ثم قيمة x بعد الفاصلة؛ المشتقة تقريب عددي.");
      return;
    }
    if (id === "fraction") { const template = "()/()"; insert(template, template.length - 1); setCaretSide("numerator"); setNotice("قالب الكسر: اكتب البسط ثم استخدم السهم لأسفل للمقام."); return; }
    if (id === "logBase") { const template = "log(,)"; insert(template, template.length - 4); setNotice("أُدرج قالب اللوغاريتم؛ اكتب العدد ثم الأساس."); return; }
    if (id === "root") { const template = "root(,)"; insert(template, template.length - 5); setNotice("قالب الجذر النوني: اكتب العدد ثم رتبة الجذر."); return; }
    if (id === "solve") { const template = "solve(,2)"; insert(template, template.length - 6); setNotice("أُدرج قالب SOLVE الحالي."); return; }
    if (id === "preAns") { setNotice("PreAns ظاهر في المرجع، لكن المحرك الحالي لا يوفّر متغيرًا مستقلًا له."); setWarning(true); return; }
    if (id === "history") { setShowHistory(true); setShowMenu(false); setNotice("سجل الحسابات مفتوح؛ اختر عملية لاستعادتها."); setWarning(false); return; }
    if (id === "sto") { setStoreArmed(true); setNotice("التخزين جاهز؛ اختر A أو B أو C أو D لحفظ آخر نتيجة."); setWarning(false); return; }
    if (id === "mc") { setCalcVars((current) => ({ ...current, M: 0 })); setNotice("تم تصفير الذاكرة M في المعاينة."); setWarning(false); return; }
    if (id === "mr") { insert("M"); setNotice("أُدرجت قيمة الذاكرة M."); return; }
    if (id === "m+" || id === "m-") {
      if (result === null) { setNotice("احسب قيمة أولًا قبل تحديث الذاكرة M."); setWarning(true); return; }
      setCalcVars((current) => ({ ...current, M: current.M + (id === "m+" ? result : -result) }));
      setNotice(`${id === "m+" ? "M+" : "M−"} حدّثت الذاكرة من آخر نتيجة.`);
      setWarning(false);
      return;
    }
    if (id === "copy" || id === "paste") {
      const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
      if (id === "copy") {
        void copyPreviewExpression(expression, clipboard).then(() => {
          setNotice("تم نسخ التعبير الحالي إلى الحافظة.");
          setWarning(false);
        }).catch((error) => {
          setNotice(error instanceof Error ? error.message : "تعذر النسخ من المعاينة.");
          setWarning(true);
        });
      } else {
        void pastePreviewExpression(clipboard).then((text) => {
          if (!text) { setNotice("الحافظة فارغة."); setWarning(true); return; }
          insert(text);
          setNotice("تم لصق النص من الحافظة.");
        }).catch((error) => {
          setNotice(error instanceof Error ? error.message : "تعذر اللصق؛ راجع إذن الحافظة.");
          setWarning(true);
        });
      }
      return;
    }
    if (MODE_MENU[id]) { showCategory(id); return; }
    if (/^[A-D]$/.test(id)) {
      if (storeArmed) {
        if (result === null) { setNotice("احسب قيمة أولًا قبل تخزينها."); setWarning(true); return; }
        setCalcVars((current) => ({ ...current, [id]: result }));
        setStoreArmed(false);
        setNotice(`حُفظت آخر نتيجة في المتغير ${id}.`);
        setWarning(false);
        return;
      }
      insert(id);
      setNotice(`أُدرج المتغير ${id} في التعبير.`);
      return;
    }
    const token = INSERT[id];
    if (token) { insert(token); setNotice(`أُدرج ${id} في سطر الإدخال.`); return; }
    if (/^[0-9]$/.test(id)) { insert(id); setNotice(`أُدرج الرقم ${id}.`); return; }
    setNotice(`الزر ${id} محفوظ كما هو في المصدر الحالي.`);
  };
  const pressKey = (id: string, shiftLabel?: string, alphaLabel?: string) => {
    if (id === "shift") { setShift((value) => !value); setAlpha(false); setNotice("SHIFT مفعّل: اضغط زرًا يحمل وظيفة ثانوية."); setWarning(false); return; }
    if (id === "alpha") { setAlpha((value) => !value); setShift(false); setNotice("ALPHA مفعّل: اضغط زرًا يحمل وظيفة ALPHA."); setWarning(false); return; }
    const modifiers = consumeOneShotModifiers(shift, alpha);
    const activeLabel = modifiers.mode === "shift" ? shiftLabel : modifiers.mode === "alpha" ? alphaLabel : undefined;
    const shiftMap = variant === "proposed" ? SHIFT_MAP : CURRENT_SHIFT_MAP;
    const alphaMap = variant === "proposed" ? ALPHA_MAP : CURRENT_ALPHA_MAP;
    const activeMap = modifiers.mode === "shift" ? shiftMap : modifiers.mode === "alpha" ? alphaMap : undefined;
    const hasAction = Boolean(activeMap?.[id] || (hyp && activeMap?.[id === "sin" ? "sinh" : id === "cos" ? "cosh" : id === "tan" ? "tanh" : id]));
    setShift(modifiers.shift);
    setAlpha(modifiers.alpha);
    if (activeLabel && !hasAction) {
      setNotice(`${activeLabel} لا يملك تنفيذًا في المعاينة بعد.`);
      setWarning(true);
      return;
    }
    const action = resolveKeyAction(id, modifiers.mode, hyp, { shift: shiftMap, alpha: alphaMap });
    if (MODE_MENU[action]) {
      if (action === "si" || action === "help") setNotice(MODE_AUDIT[action]);
      showCategory(action);
      return;
    }
    applyId(action);
  };
  const moveCaret = (direction: "left" | "right" | "up" | "down") => {
    if (direction === "left" || direction === "right") {
      const input = inputRef.current;
      const cursor = input?.selectionStart ?? expression.length;
      const next = direction === "left" ? Math.max(0, cursor - 1) : Math.min(expression.length, cursor + 1);
      setCaretSide(direction);
      requestAnimationFrame(() => inputRef.current?.setSelectionRange(next, next));
      setNotice(direction === "left" ? "تحريك المؤشر لليسار." : "تحريك المؤشر لليمين.");
    } else {
      const part = direction === "up" ? "numerator" : "denominator";
      setCaretSide(part);
      setNotice(direction === "up" ? "الانتقال إلى البسط." : "الانتقال إلى المقام.");
    }
  };
  const startResize = (event: ReactPointerEvent<HTMLButtonElement>, axis: "width" | "height" | "both") => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const startSize = size;
    const onMove = (move: PointerEvent) => {
      const stage = stageRef.current;
      const maxW = Math.max(290, (stage?.clientWidth ?? 500) - 24);
      const maxH = Math.max(560, (stage?.clientHeight ?? 900) - 52);
      const dx = move.clientX - startX;
      const dy = move.clientY - startY;
      setSize({
        w: axis === "height" ? startSize.w : Math.max(290, Math.min(maxW, startSize.w + dx)),
        h: axis === "width" ? startSize.h : Math.max(560, Math.min(maxH, startSize.h + dy)),
      });
    };
    const finish = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  };
  const startDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const startOffset = offset;
    const onMove = (move: PointerEvent) => {
      const stage = stageRef.current;
      const maxX = Math.max(0, ((stage?.clientWidth ?? 500) - size.w) / 2 - 8);
      const maxY = Math.max(0, ((stage?.clientHeight ?? 900) - size.h) / 2 - 8);
      setOffset({
        x: Math.max(-maxX, Math.min(maxX, startOffset.x + move.clientX - startX)),
        y: Math.max(-maxY, Math.min(maxY, startOffset.y + move.clientY - startY)),
      });
    };
    const finish = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  };
  const renderKey = (key: KeyDef) => {
    const shiftLabel = hyp && key.id === "sin" ? "sinh⁻¹"
        : hyp && key.id === "cos" ? "cosh⁻¹"
          : hyp && key.id === "tan" ? "tanh⁻¹"
            : key.shift;
    return (
      <button
        key={key.id}
        type="button"
        aria-label={`${key.label}${shiftLabel ? `, SHIFT ${shiftLabel}` : ""}${key.alpha ? `, ALPHA ${key.alpha}` : ""}`}
        className={`calc-preview-key calc-preview-key--${key.kind ?? "fn"}${variant === "proposed" ? " calc-preview-key--proposed" : ""}${keyIsActive(key.id, hyp, dms) ? " is-active" : ""}`}
        onClick={() => pressKey(key.id, shiftLabel, key.alpha)}
      >
        {shiftLabel && <span className={`calc-preview-secondary calc-preview-secondary--shift${shift ? " is-selected" : ""}`}>{shiftLabel}</span>}
        {key.alpha && <span className={`calc-preview-secondary calc-preview-secondary--alpha${alpha ? " is-selected" : ""}`}>{key.alpha}</span>}
        <span>{hyp && key.id === "sin" ? "sinh" : hyp && key.id === "cos" ? "cosh" : hyp && key.id === "tan" ? "tanh" : key.label}</span>
      </button>
    );
  };
  const currentControls = [
    { id: "shift", label: "SHIFT", cls: "calc-preview-shift", action: () => pressKey("shift") },
    { id: "alpha", label: "ALPHA", cls: "calc-preview-alpha", action: () => pressKey("alpha") },
    { id: "left", label: <ArrowLeft />, aria: "تحريك المؤشر لليسار", action: () => moveCaret("left") },
    { id: "right", label: <ArrowRight />, aria: "تحريك المؤشر لليمين", action: () => moveCaret("right") },
    { id: "up", label: <ArrowUp />, aria: "الانتقال إلى البسط", action: () => moveCaret("up") },
    { id: "down", label: <ArrowDown />, aria: "الانتقال إلى المقام", action: () => moveCaret("down") },
    { id: "sd", label: "S⇔D", action: () => applyId("sd") },
    { id: "eng", label: "ENG", action: () => applyId("eng") },
  ];
  const referenceControls = [
    { id: "shift", label: "SHIFT", cls: "calc-preview-shift", action: () => pressKey("shift") },
    { id: "alpha", label: "ALPHA", cls: "calc-preview-alpha", action: () => pressKey("alpha") },
    { id: "left", label: <ArrowLeft />, aria: "تحريك المؤشر لليسار", action: () => moveCaret("left") },
    { id: "right", label: <ArrowRight />, aria: "تحريك المؤشر لليمين", action: () => moveCaret("right") },
    { id: "mode", label: "MODE", aria: "وظيفة MODE غير محسومة في المرجع", action: () => { setNotice("وظيفة MODE غير محسومة من الصورة؛ استخدم DEG أعلى الشاشة لتبديل الزوايا."); setWarning(true); } },
    { id: "second", label: "2nd", aria: "وظيفة 2nd غير محسومة في المرجع", action: () => { setNotice("وظيفة 2nd غير محسومة من الصورة؛ لم أخصص لها اختصارًا تخمينيًا."); setWarning(true); } },
  ];
  const controls = variant === "proposed" ? referenceControls : currentControls;
  const scientificRows = variant === "proposed" ? ROWS : CURRENT_ROWS;
  const numberPad = variant === "proposed" ? REFERENCE_PAD : PAD;

  if (collapsed) {
    return (
      <div ref={stageRef} className={`calc-preview-stage calc-preview-stage--${variant}`} data-testid="calculator-preview">
        <div className="calc-preview-caption">{variant === "current" ? "الوضع الحالي المستخرج من التطبيق" : "معاينة شكل لوحة المفاتيح المقترح"}</div>
        <button type="button" className="calc-preview-collapsed" aria-label="فتح الآلة الحاسبة" onClick={() => setCollapsed(false)}>
          <Calculator size={22} /><span />
        </button>
      </div>
    );
  }

  return (
    <div ref={stageRef} className={`calc-preview-stage calc-preview-stage--${variant}`} data-testid="calculator-preview">
      <div className="calc-preview-caption">{variant === "current" ? "الوضع الحالي المستخرج من التطبيق" : "معاينة تفاعلية · دون تغيير محرك الحسابات"}</div>
      <section
        className="calc-preview-window"
        data-variant={variant}
        style={{ width: `${panelWidth}px`, height: `${panelHeight}px`, transform: `translate(${offset.x}px, ${offset.y}px)` }}
        aria-label="معاينة الآلة الحاسبة"
      >
        <header className="calc-preview-header" onPointerDown={startDrag}>
          <div className="calc-preview-header__title">
            <span className="calc-preview-grip" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
            <span>الآلة الحاسبة</span>
            <button type="button" title="عرض سجل الحسابات" aria-label="عرض سجل الحسابات" onClick={() => setShowHistory((value) => !value)}>
              <History size={14} />
            </button>
          </div>
          <div className="calc-preview-header__actions">
            <button type="button" title={pinned ? "إلغاء التثبيت" : "تثبيت"} aria-label={pinned ? "إلغاء التثبيت" : "تثبيت"} onClick={() => setPinned((value) => !value)}>{pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>
            <button type="button" title="تكبير/استعادة" aria-label="تكبير أو استعادة حجم النافذة" onClick={() => setSize((value) => value.w < 440 ? { w: 456, h: Math.min(870, value.h + 20) } : { w: 414, h: 848 })}><Maximize2 size={14} /></button>
            <button type="button" title="طي" aria-label="طي الآلة الحاسبة" onClick={() => setCollapsed(true)}><Minus size={15} /></button>
            <button type="button" title="إغلاق المعاينة" aria-label="إغلاق المعاينة" onClick={() => setCollapsed(true)}><X size={15} /></button>
          </div>
        </header>
        <div className="calc-preview-body">
          <div className="calc-preview-screen">
            <div className="calc-preview-screen__status">
              <span className="calc-preview-chip">{variant === "proposed" ? "SCI" : "NORM"}</span>
              <span className="calc-preview-chip">MATH</span>
              <span className={`calc-preview-chip${fraction ? " is-active" : ""}`}>FRAC</span>
              {variant === "current" && <span className={`calc-preview-chip${engineering ? " is-active" : ""}`}>ENG</span>}
              <span style={{ marginInlineStart: "auto" }}>{angle}</span>
            </div>
            {showHistory && (
              <div className="calc-preview-history" aria-label="سجل حسابات قابل للتمرير">
                {history.map((item, index) => (
                  <button
                    type="button"
                    className="calc-preview-history-item"
                    key={`${item.expression}-${index}`}
                    onClick={() => { setExpression(item.expression); setResult(null); setResultApproximate(false); setNotice("تم استرجاع العملية من السجل."); }}
                  >
                    <span className="calc-preview-history-item__expr">{renderMathDisplay(item.expression)}</span>
                    <span className="calc-preview-history-item__result">{renderMathDisplay(item.result)}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="calc-preview-current">
              <input
                ref={inputRef}
                className="calc-preview-expression"
                aria-label="التعبير الحالي"
                value={expression}
                onChange={(event) => setExpression(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft") { event.preventDefault(); moveCaret("left"); }
                  if (event.key === "ArrowRight") { event.preventDefault(); moveCaret("right"); }
                  if (event.key === "Enter") { event.preventDefault(); executeCalculation(); }
                }}
              />
              <div className="calc-preview-result" aria-label="نتيجة العملية">
                {result === null ? "—" : <>{resultApproximate ? "≈ " : ""}{renderMathDisplay(dms ? formatDms(result, angle === "DEG" ? "deg" : "rad") : formatResult(result, fraction, engineering, engineeringStep))}</>}
              </div>
            </div>
          </div>
          <div className="calc-preview-top-tools" role="toolbar" aria-label="أدوات الآلة الحاسبة">
            <button type="button" aria-label="القائمة السريعة" title="القائمة السريعة" onClick={() => { setShowMenu((value) => !value); setCategory(""); }}><Menu size={14} /></button>
            <button type="button" aria-label="الإحصاء" title="الإحصاء" onClick={() => showCategory("statistics")}><Sigma size={14} /></button>
            <button type="button" aria-label="إعدادات العرض" title="إعدادات العرض" className={showQuickSettings ? "is-active" : ""} onClick={() => setShowQuickSettings((value) => !value)}><Settings2 size={14} /></button>
            <button type="button" aria-label="تبديل الإشارة" title="تبديل الإشارة" onClick={() => { setExpression((value) => value.startsWith("-") ? value.slice(1) : `-${value}`); setNotice("تم تبديل إشارة الإدخال."); }}>±</button>
            <button type="button" aria-label="تغيير وحدة الزوايا" title="تغيير وحدة الزوايا" onClick={() => applyId("mode")}>{angle}</button>
            <button type="button" aria-label="المزيد من الوظائف" title="المزيد من الوظائف" className={showMenu ? "is-active" : ""} onClick={() => { setShowMenu((value) => !value); setCategory(""); }}><MoreHorizontal size={14} /><span>MORE</span></button>
            <button type="button" aria-label="المسح البصري" title="المسح البصري" onClick={() => { setNotice("زر المسح موجود؛ لم يتغير سلوكه في هذه المعاينة."); setWarning(false); }}><ScanLine size={14} /><span>SCAN</span></button>
          </div>
          {showQuickSettings && (
            <div className="calc-preview-menu" role="group" aria-label="إعدادات العرض">
              <span className="calc-preview-menu__title">إعدادات العرض الحالية</span>
              <button type="button" onClick={() => applyId("mode")}>الوحدة: {angle}</button>
              <button type="button" onClick={() => applyId("sd")}>عرض النتيجة: {fraction ? "كسر" : "عشري"}</button>
              <button type="button" onClick={() => setShowHistory((value) => !value)}>إظهار/إخفاء سجل الشاشة</button>
            </div>
          )}
          <div className="calc-preview-controls" role="toolbar" aria-label="أزرار التحكم">
            {controls.map((control) => (
              <button
                key={control.id}
                type="button"
                className={`${control.cls ?? ""}${(control.id === "shift" && shift) || (control.id === "alpha" && alpha) || (control.id === "sd" && fraction) || (control.id === "eng" && engineering) ? " is-active" : ""}`}
                aria-label={control.aria ?? control.label}
                title={control.aria ?? control.label}
                aria-pressed={["shift", "alpha", "sd", "eng"].includes(control.id) ? (control.id === "shift" ? shift : control.id === "alpha" ? alpha : control.id === "sd" ? fraction : engineering) : undefined}
                onClick={control.action}
              >
                {control.label}
              </button>
            ))}
          </div>
          {showMenu && (
            <div className="calc-preview-menu" role="group" aria-label="قوائم الوظائف">
              <span className="calc-preview-menu__title">{category ? MODE_NAMES[category] ?? category : "وظائف علمية"}</span>
              {category
                ? (MODE_MENU[category] ?? []).map((entry) => <button type="button" key={entry} onClick={() => {
                    if (category === "si") { setNotice("ترميز SI هنا مثال شكلي فقط، ولا توجد له عملية تحويل في المحرك الحالي."); setWarning(true); return; }
                    insert(entry);
                    setShowMenu(false);
                  }}>{entry}</button>)
                : Object.entries(MODE_NAMES).map(([key, name]) => <button type="button" key={key} onClick={() => setCategory(key)}>{name}</button>)}
              {category && <p className="calc-preview-menu__note">{MODE_AUDIT[category]}</p>}
              {category && <button type="button" onClick={() => setCategory("")}>رجوع إلى القوائم</button>}
            </div>
          )}
          <div className="calc-preview-science" role="group" aria-label="لوحة الأزرار العلمية">
            {scientificRows.map((row, index) => <div className="calc-preview-science-row" key={index}>{row.map(renderKey)}</div>)}
          </div>
          {variant === "current" && (
            <div className={`calc-preview-memory-row${alpha ? " is-alpha" : ""}`} role="group" aria-label={alpha ? "متغيرات ALPHA" : "أزرار الذاكرة"}>
              {(alpha ? ALPHA_ROW : MEM_ROW).map(renderKey)}
            </div>
          )}
          <div className="calc-preview-number-pad" role="group" aria-label="لوحة الأرقام">
            {numberPad.map((row, index) => <div className="calc-preview-number-row" key={index}>{row.map(renderKey)}</div>)}
          </div>
          <div className={`calc-preview-action-note${warning ? " is-warning" : ""}`} role="status">{notice}</div>
          <div className="calc-preview-foot">
            <span>Ans={calcVars.Ans}</span><span>M={calcVars.M}</span><span>المؤشر: {caretSide}</span>
          </div>
        </div>
        <button type="button" className="calc-preview-resize calc-preview-resize--width" aria-label="اسحب لتغيير العرض" title="اسحب لتغيير العرض" onPointerDown={(event) => startResize(event, "width")}><GripVertical size={12} /></button>
        <button type="button" className="calc-preview-resize calc-preview-resize--height" aria-label="اسحب لتغيير الارتفاع" title="اسحب لتغيير الارتفاع" onPointerDown={(event) => startResize(event, "height")}><GripHorizontal size={13} /></button>
        <button type="button" className="calc-preview-resize calc-preview-resize--corner" aria-label="اسحب الزاوية لتغيير العرض والارتفاع" title="اسحب الزاوية لتغيير العرض والارتفاع" onPointerDown={(event) => startResize(event, "both")}><Maximize2 size={12} /></button>
      </section>
    </div>
  );
}
