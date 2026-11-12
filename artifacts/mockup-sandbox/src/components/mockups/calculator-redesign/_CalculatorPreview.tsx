import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Calculator, GripHorizontal, GripVertical,
  History, Maximize2, Menu, Minus, MoreHorizontal, Pin, PinOff, Plus, ScanLine,
  Settings2, Sigma, Trash2, X,
} from "lucide-react";
import "./_group.css";
import "./_calculator-preview.css";

type Variant = "current" | "proposed";
type KeyDef = {
  id: string;
  label: string;
  shift?: string;
  alpha?: string;
  kind?: "num" | "op" | "fn" | "ctl" | "eq" | "mem";
};
const ROWS: KeyDef[][] = [
  [
    { id: "calc", label: "CALC", shift: "SOLVE", kind: "fn" },
    { id: "integral", label: "∫dx", kind: "fn" },
    { id: "inv", label: "x⁻¹", kind: "fn" },
    { id: "logBase", label: "logᵧ", kind: "fn" },
    { id: "fraction", label: "x/y", kind: "fn" },
    { id: "sqrt", label: "√x", shift: "∛x", kind: "fn" },
  ],
  [
    { id: "sq", label: "x²", shift: "x³", kind: "fn" },
    { id: "pow", label: "xʸ", shift: "ʸ√x", kind: "fn" },
    { id: "log", label: "log", shift: "10ˣ", kind: "fn" },
    { id: "ln", label: "ln", shift: "eˣ", kind: "fn" },
    { id: "fact", label: "x!", shift: "|x|", kind: "fn" },
    { id: "dms", label: "DMS", kind: "fn" },
  ],
  [
    { id: "hyp", label: "HYP", kind: "fn" },
    { id: "sin", label: "sin", shift: "sin⁻¹", kind: "fn" },
    { id: "cos", label: "cos", shift: "cos⁻¹", kind: "fn" },
    { id: "tan", label: "tan", shift: "tan⁻¹", kind: "fn" },
    { id: "npr", label: "nPr", shift: "GCD", kind: "fn" },
    { id: "ncr", label: "nCr", shift: "LCM", kind: "fn" },
  ],
  [
    { id: "pi", label: "π", shift: "CONST", kind: "fn" },
    { id: "e", label: "e", kind: "fn" },
    { id: "(", label: "(", kind: "fn" },
    { id: ")", label: ")", kind: "fn" },
    { id: "x", label: "x", kind: "fn" },
    { id: "ans", label: "Ans", shift: "PreAns", kind: "fn" },
  ],
];
const MEM_ROW: KeyDef[] = [
  { id: "mc", label: "MC", kind: "mem" },
  { id: "mr", label: "RCL", kind: "mem" },
  { id: "m+", label: "M+", kind: "mem" },
  { id: "m-", label: "M−", kind: "mem" },
  { id: "sto", label: "STO", kind: "mem" },
];
const ALPHA_ROW: KeyDef[] = [
  { id: "A", label: "A", kind: "mem" },
  { id: "B", label: "B", kind: "mem" },
  { id: "C", label: "C", kind: "mem" },
  { id: "D", label: "D", kind: "mem" },
  { id: "sto", label: "STO", kind: "mem" },
  { id: "preAns", label: "PreAns", kind: "mem" },
];
const PAD: KeyDef[][] = [
  [
    { id: "7", label: "7", shift: "CONST", alpha: "MATRIX", kind: "num" },
    { id: "8", label: "8", shift: "CONV", alpha: "VECTOR", kind: "num" },
    { id: "9", label: "9", shift: "SI", alpha: "FUNC", kind: "num" },
    { id: "del", label: "DEL", kind: "ctl" },
    { id: "ac", label: "AC", kind: "ctl" },
  ],
  [
    { id: "4", label: "4", shift: "MATRIX", kind: "num" },
    { id: "5", label: "5", shift: "VECTOR", kind: "num" },
    { id: "6", label: "6", shift: "FUNC", alpha: "HELP", kind: "num" },
    { id: "*", label: "×", shift: "nPr", alpha: "GCD", kind: "op" },
    { id: "/", label: "÷", shift: "nCr", alpha: "LCM", kind: "op" },
  ],
  [
    { id: "1", label: "1", shift: "STAT", alpha: "STAT", kind: "num" },
    { id: "2", label: "2", shift: "CMPLX", alpha: "CMPLX", kind: "num" },
    { id: "3", label: "3", shift: "DISTR", alpha: "DISTR", kind: "num" },
    { id: "+", label: "+", kind: "op" },
    { id: "-", label: "−", kind: "op" },
  ],
  [
    { id: "0", label: "0", shift: "COPY", kind: "num" },
    { id: ".", label: ".", shift: "PASTE", kind: "num" },
    { id: "exp", label: "Exp", shift: "π", kind: "op" },
    { id: "ans", label: "Ans", kind: "op" },
    { id: "=", label: "=", shift: "History", kind: "eq" },
  ],
];
const SHIFT_MAP: Record<string, string> = {
  sin: "asin", cos: "acos", tan: "atan", sinh: "asinh", cosh: "acosh", tanh: "atanh",
  calc: "solve", log: "10x", ln: "ex", pow: "root", sqrt: "cbrt", sq: "cube",
  fact: "abs", npr: "gcd", ncr: "lcm", "7": "constants", "8": "conversion",
  "9": "si", "4": "matrix", "5": "vector", "6": "functions", "1": "statistics",
  "2": "complex", "3": "distribution", "*": "npr", "/": "ncr", exp: "pi", ans: "preAns",
};
const ALPHA_MAP: Record<string, string> = {
  "7": "matrix", "8": "vector", "9": "functions", "6": "help", "*": "gcd",
  "/": "lcm", "1": "statistics", "2": "complex", "3": "distribution",
};
const INSERT: Record<string, string> = {
  sin: "sin(", cos: "cos(", tan: "tan(", asin: "asin(", acos: "acos(", atan: "atan(",
  sinh: "sinh(", cosh: "cosh(", tanh: "tanh(", asinh: "asinh(", acosh: "acosh(", atanh: "atanh(",
  log: "log(", ln: "ln(", "10x": "10^", ex: "e^", pow: "^", root: "root(", sqrt: "sqrt(",
  cbrt: "cbrt(", sq: "^2", cube: "^3", fact: "!", abs: "abs(", npr: "nPr(", ncr: "nCr(",
  gcd: "gcd(", lcm: "lcm(", pi: "pi", e: "e", inv: "^(-1)", "(": "(", ")": ")", ".": ".",
  exp: "*10^", ans: "Ans", mr: "M", "/": "/", "*": "*", "-": "-", "+": "+",
};
const MODE_MENU: Record<string, string[]> = {
  matrix: ["det([[1,2],[3,4]])", "trace([[1,2],[3,4]])"],
  vector: ["dot([1,2],[3,4])", "norm([3,4])"],
  statistics: ["mean([1,2,3,4])", "median([1,2,3,4])", "std([1,2,3,4])"],
  complex: ["abs(complex(3,4))", "re(complex(3,4))", "im(complex(3,4))"],
  distribution: ["normalcdf(1.96,0,1)", "binompdf(10,5,0.5)"],
  conversion: ["degToRad(180)", "radToDeg(pi)", "cmToIn(2.54)", "inToCm(1)"],
  constants: ["pi", "e"],
  functions: ["gcd(24,18)", "lcm(6,8)", "nPr(5,2)", "nCr(5,2)"],
  si: ["ENG · 12345"],
  help: ["integral(x^2,0,1)", "3/4"],
};
const MODE_NAMES: Record<string, string> = {
  matrix: "المصفوفات", vector: "المتجهات", statistics: "الإحصاء", complex: "الأعداد المركبة",
  distribution: "التوزيعات", conversion: "التحويلات", constants: "الثوابت",
  functions: "الدوال", si: "ترميز SI", help: "المساعدة",
};
const UNWIRED_SHIFT_LABELS: Record<string, string> = {
  integral: "d/dx", pi: "CONST", "0": "COPY", ".": "PASTE", "=": "History",
};
const HISTORY = [
  { expression: <>1.013 × 10<sup>23</sup></>, result: <>1.013 × 10<sup>23</sup></> },
  { expression: "33 233", result: <>3.3233 × 10<sup>4</sup></> },
  { expression: "56 262", result: <>5.6262 × 10<sup>4</sup></> },
  { expression: <>2 × 10<sup>5</sup> ÷ 2</>, result: <>1 × 10<sup>5</sup></> },
];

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
  const [notice, setNotice] = useState("واجهة المعاينة فقط؛ محرك الحسابات الأصلي لم يتغير.");
  const [warning, setWarning] = useState(false);
  const [category, setCategory] = useState("");
  const [showHistory, setShowHistory] = useState(true);
  const [showMenu, setShowMenu] = useState(false);
  const [showQuickSettings, setShowQuickSettings] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [size, setSize] = useState({ w: 414, h: 848 });
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [caretSide, setCaretSide] = useState<"left" | "right" | "numerator" | "denominator">("right");

  useEffect(() => {
    const updateViewport = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);
  const panelWidth = Math.min(size.w, Math.max(290, viewport.w - 28));
  const panelHeight = Math.min(size.h, Math.max(560, viewport.h - 52));

  const insert = (value: string) => {
    setExpression((current) => `${current}${value}`);
    setWarning(false);
    setCategory("");
  };
  const showCategory = (name: string) => {
    setCategory(name);
    setShowMenu(true);
    setNotice(`القائمة الحالية: ${MODE_NAMES[name] ?? name}`);
    setWarning(false);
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
    if (id === "dms") { setDms((value) => !value); setNotice("تبديل صيغة درجات/دقائق/ثوانٍ."); return; }
    if (id === "ac") { setExpression(""); setNotice("تم مسح الإدخال الحالي في المعاينة."); setWarning(false); return; }
    if (id === "del") { setExpression((value) => value.slice(0, -1)); setNotice("حذف آخر رمز."); setWarning(false); return; }
    if (id === "calc" || id === "=") {
      setNotice("زر الحساب ظاهر؛ تنفيذ الناتج يظل على المحرك الحالي بعد الموافقة.");
      setWarning(false);
      return;
    }
    if (id === "integral") { insert("integral(,0,1)"); setNotice("أُدرج قالب التكامل الحالي."); return; }
    if (id === "fraction") { insert("()/()"); setCaretSide("numerator"); setNotice("قالب الكسر الحالي: البسط ثم المقام."); return; }
    if (id === "logBase") { insert("log(,)"); setNotice("أُدرج قالب اللوغاريتم ذي الأساس."); return; }
    if (id === "solve") { insert("solve(,2)"); setNotice("أُدرج قالب SOLVE الحالي."); return; }
    if (id === "preAns") { insert("Ans"); setNotice("أُدرجت الإجابة السابقة."); return; }
    if (id === "sto") { setNotice("وضع التخزين: اختر A أو B أو C أو D."); setWarning(false); return; }
    if (id === "mc") { setNotice("المسح يخص الذاكرة M فقط."); setWarning(false); return; }
    if (id === "m+" || id === "m-") { setNotice(`${id === "m+" ? "M+" : "M−"} يضيف أو يطرح القيمة الحالية من الذاكرة.`); setWarning(false); return; }
    if (id === "copy" || id === "paste") {
      setNotice(`${id === "copy" ? "COPY" : "PASTE"} يظهر في المرجع لكنه غير مربوط حاليًا.`);
      setWarning(true);
      return;
    }
    if (MODE_MENU[id]) { showCategory(id); return; }
    if (/^[A-D]$/.test(id)) { setNotice(`اختير المتغير ${id}؛ التخزين الفعلي يبقى في الآلة الحالية.`); insert(id); return; }
    const token = INSERT[id];
    if (token) { insert(token); setNotice(`أُدرج ${id} في سطر الإدخال.`); return; }
    if (/^[0-9]$/.test(id)) { insert(id); setNotice(`أُدرج الرقم ${id}.`); return; }
    setNotice(`الزر ${id} محفوظ كما هو في المصدر الحالي.`);
  };
  const pressKey = (id: string, shiftLabel?: string, alphaLabel?: string) => {
    if (id === "shift") { setShift((value) => !value); setAlpha(false); setNotice("SHIFT مفعّل: اضغط زرًا يحمل وظيفة ثانوية."); setWarning(false); return; }
    if (id === "alpha") { setAlpha((value) => !value); setShift(false); setNotice("ALPHA مفعّل: اضغط زرًا يحمل وظيفة ALPHA."); setWarning(false); return; }
    const wasShift = shift;
    const wasAlpha = alpha;
    const hyperbolicId = hyp && id === "sin" ? "sinh" : hyp && id === "cos" ? "cosh" : hyp && id === "tan" ? "tanh" : id;
    const activeMap = wasShift ? SHIFT_MAP : wasAlpha ? ALPHA_MAP : null;
    const label = wasShift ? shiftLabel : wasAlpha ? alphaLabel : undefined;
    const mapped = activeMap?.[hyperbolicId] ?? activeMap?.[id];
    if (activeMap && label && !mapped) {
      const missing = wasShift && UNWIRED_SHIFT_LABELS[id] ? UNWIRED_SHIFT_LABELS[id] : label;
      setShift(false);
      if (wasAlpha && ALPHA_MAP[id]) setAlpha(false);
      setNotice(`${missing} ظاهر في المرجع لكنه غير مربوط في المصدر الحالي.`);
      setWarning(true);
      return;
    }
    setShift(false);
    if (wasAlpha && (ALPHA_MAP[id] || ALPHA_MAP[hyperbolicId])) setAlpha(false);
    if (mapped) {
      if (MODE_MENU[mapped]) { showCategory(mapped); return; }
      applyId(mapped);
      return;
    }
    applyId(hyperbolicId);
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
    const shiftLabel = variant === "proposed" && key.id === "integral"
      ? "d/dx"
      : hyp && key.id === "sin" ? "sinh⁻¹"
        : hyp && key.id === "cos" ? "cosh⁻¹"
          : hyp && key.id === "tan" ? "tanh⁻¹"
            : key.shift;
    const missingShift = Boolean(shiftLabel && UNWIRED_SHIFT_LABELS[key.id]);
    return (
      <button
        key={key.id}
        type="button"
        aria-label={`${key.label}${shiftLabel ? `, SHIFT ${shiftLabel}` : ""}${key.alpha ? `, ALPHA ${key.alpha}` : ""}`}
        className={`calc-preview-key calc-preview-key--${key.kind ?? "fn"}${variant === "proposed" ? " calc-preview-key--proposed" : ""}${keyIsActive(key.id, hyp, dms) ? " is-active" : ""}`}
        onClick={() => pressKey(key.id, shiftLabel, key.alpha)}
      >
        {shiftLabel && <span className={`calc-preview-secondary calc-preview-secondary--shift${shift ? " is-selected" : ""}${missingShift ? " is-unwired" : ""}`}>{shiftLabel}</span>}
        {key.alpha && <span className={`calc-preview-secondary calc-preview-secondary--alpha${alpha ? " is-selected" : ""}`}>{key.alpha}</span>}
        <span>{hyp && key.id === "sin" ? "sinh" : hyp && key.id === "cos" ? "cosh" : hyp && key.id === "tan" ? "tanh" : key.label}</span>
      </button>
    );
  };
  const controls = [
    { id: "shift", label: "SHIFT", cls: "calc-preview-shift", action: () => pressKey("shift") },
    { id: "alpha", label: "ALPHA", cls: "calc-preview-alpha", action: () => pressKey("alpha") },
    { id: "left", label: <ArrowLeft />, aria: "تحريك المؤشر لليسار", action: () => moveCaret("left") },
    { id: "right", label: <ArrowRight />, aria: "تحريك المؤشر لليمين", action: () => moveCaret("right") },
    { id: "up", label: <ArrowUp />, aria: "الانتقال إلى البسط", action: () => moveCaret("up") },
    { id: "down", label: <ArrowDown />, aria: "الانتقال إلى المقام", action: () => moveCaret("down") },
    { id: "sd", label: "S⇔D", action: () => applyId("sd") },
    { id: "eng", label: "ENG", action: () => applyId("eng") },
  ];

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
              <span className="calc-preview-chip">NORM</span>
              <span className="calc-preview-chip">MATH</span>
              <span className={`calc-preview-chip${fraction ? " is-active" : ""}`}>FRAC</span>
              <span className={`calc-preview-chip${engineering ? " is-active" : ""}`}>ENG</span>
              <span style={{ marginInlineStart: "auto" }}>{angle}</span>
            </div>
            {showHistory && (
              <div className="calc-preview-history" aria-label="سجل حسابات قابل للتمرير">
                {HISTORY.map((item, index) => (
                  <button
                    type="button"
                    className="calc-preview-history-item"
                    key={index}
                    onClick={() => { setExpression(typeof item.expression === "string" ? item.expression : "1.013×10^23"); setNotice("تم استرجاع العملية من السجل."); }}
                  >
                    <span className="calc-preview-history-item__expr">{item.expression}</span>
                    <span className="calc-preview-history-item__result">{item.result}</span>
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
                }}
              />
              <div className="calc-preview-result" aria-label="ناتج نموذجي من سجل الحسابات">1 × 10<sup>{engineering ? 5 + engineeringStep : 5}</sup></div>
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
                ? (MODE_MENU[category] ?? []).map((entry) => <button type="button" key={entry} onClick={() => { insert(entry); setShowMenu(false); }}>{entry}</button>)
                : Object.entries(MODE_NAMES).map(([key, name]) => <button type="button" key={key} onClick={() => setCategory(key)}>{name}</button>)}
              {category && <button type="button" onClick={() => setCategory("")}>رجوع إلى القوائم</button>}
            </div>
          )}
          <div className="calc-preview-science" role="group" aria-label="لوحة الأزرار العلمية">
            {ROWS.map((row, index) => <div className="calc-preview-science-row" key={index}>{row.map(renderKey)}</div>)}
          </div>
          <div className={`calc-preview-memory-row${alpha ? " is-alpha" : ""}`} role="group" aria-label={alpha ? "متغيرات ALPHA" : "أزرار الذاكرة"}>
            {(alpha ? ALPHA_ROW : MEM_ROW).map(renderKey)}
          </div>
          <div className="calc-preview-number-pad" role="group" aria-label="لوحة الأرقام">
            {PAD.map((row, index) => <div className="calc-preview-number-row" key={index}>{row.map(renderKey)}</div>)}
          </div>
          <div className={`calc-preview-action-note${warning ? " is-warning" : ""}`} role="status">{notice}</div>
          <div className="calc-preview-foot">
            <span>Ans=0</span><span>M=0</span><span>المؤشر: {caretSide}</span>
          </div>
        </div>
        <button type="button" className="calc-preview-resize calc-preview-resize--width" aria-label="اسحب لتغيير العرض" title="اسحب لتغيير العرض" onPointerDown={(event) => startResize(event, "width")}><GripVertical size={12} /></button>
        <button type="button" className="calc-preview-resize calc-preview-resize--height" aria-label="اسحب لتغيير الارتفاع" title="اسحب لتغيير الارتفاع" onPointerDown={(event) => startResize(event, "height")}><GripHorizontal size={13} /></button>
        <button type="button" className="calc-preview-resize calc-preview-resize--corner" aria-label="اسحب الزاوية لتغيير العرض والارتفاع" title="اسحب الزاوية لتغيير العرض والارتفاع" onPointerDown={(event) => startResize(event, "both")}><Maximize2 size={12} /></button>
      </section>
    </div>
  );
}
