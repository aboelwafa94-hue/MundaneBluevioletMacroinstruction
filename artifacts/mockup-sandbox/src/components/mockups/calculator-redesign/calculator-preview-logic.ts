import { evaluate, type AngleMode, type CalcVars } from "../../../../../abu-el-wafa/src/lib/calc.ts";

export type PreviewKey = {
  id: string;
  label: string;
  shift?: string;
  alpha?: string;
  kind?: "num" | "op" | "fn" | "ctl" | "eq" | "mem";
};

export const CURRENT_ROWS: PreviewKey[][] = [
  [
    { id: "calc", label: "CALC", shift: "SOLVE", kind: "fn" },
    { id: "integral", label: "∫dx", shift: "d/dx", kind: "fn" },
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

/** Scientific keypad order transcribed from the user's reference image. */
export const ROWS: PreviewKey[][] = [
  [
    { id: "calc", label: "CALC", shift: "SOLVE", kind: "fn" },
    { id: "integral", label: "∫dx", shift: "d/dx", kind: "fn" },
    { id: "up", label: "↑", kind: "fn" },
    { id: "down", label: "↓", kind: "fn" },
    { id: "inv", label: "x⁻¹", shift: "x!", kind: "fn" },
    { id: "logBase", label: "Logₓy", shift: "Σ", kind: "fn" },
  ],
  [
    { id: "fraction", label: "x/y", shift: "xᶻ", kind: "fn" },
    { id: "sqrt", label: "√x", shift: "³√x", kind: "fn" },
    { id: "sq", label: "x²", shift: "x³", kind: "fn" },
    { id: "pow", label: "xʸ", shift: "ʸ√x", kind: "fn" },
    { id: "log", label: "Log", shift: "10ˣ", kind: "fn" },
    { id: "ln", label: "Ln", shift: "eˣ", kind: "fn" },
  ],
  [
    { id: "negate", label: "(−)", alpha: "a", kind: "fn" },
    { id: "dms", label: "° ′ ″", alpha: "b", kind: "fn" },
    { id: "hyp", label: "hyp", alpha: "c", kind: "fn" },
    { id: "sin", label: "Sin", shift: "Sin⁻¹", alpha: "d", kind: "fn" },
    { id: "cos", label: "Cos", shift: "Cos⁻¹", alpha: "e", kind: "fn" },
    { id: "tan", label: "Tan", shift: "Tan⁻¹", alpha: "f", kind: "fn" },
  ],
  [
    { id: "mr", label: "RCL", shift: "STO", alpha: "CLR", kind: "mem" },
    { id: "eng", label: "ENG", kind: "fn" },
    { id: "(", label: "(", kind: "fn" },
    { id: ")", label: ")", kind: "fn" },
    { id: "sd", label: "S⇔D", kind: "fn" },
    { id: "m+", label: "M+", shift: "M−", kind: "mem" },
  ],
];

export const MEM_ROW: PreviewKey[] = [
  { id: "mc", label: "MC", kind: "mem" },
  { id: "mr", label: "RCL", kind: "mem" },
  { id: "m+", label: "M+", kind: "mem" },
  { id: "m-", label: "M−", kind: "mem" },
  { id: "sto", label: "STO", kind: "mem" },
];

export const ALPHA_ROW: PreviewKey[] = [
  { id: "A", label: "A", kind: "mem" },
  { id: "B", label: "B", kind: "mem" },
  { id: "C", label: "C", kind: "mem" },
  { id: "D", label: "D", kind: "mem" },
  { id: "sto", label: "STO", kind: "mem" },
  { id: "preAns", label: "PreAns", kind: "mem" },
];

export const PAD: PreviewKey[][] = [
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

export const REFERENCE_PAD: PreviewKey[][] = [
  [
    { id: "7", label: "7", shift: "CONST", kind: "num" },
    { id: "8", label: "8", shift: "CONV", kind: "num" },
    { id: "9", label: "9", shift: "SI", kind: "num" },
    { id: "del", label: "DEL", shift: "Limit", kind: "ctl" },
    { id: "ac", label: "AC", shift: "∞", kind: "ctl" },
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
    { id: "+", label: "+", shift: "Pol", alpha: "Ceil", kind: "op" },
    { id: "-", label: "−", shift: "Rec", alpha: "Floor", kind: "op" },
  ],
  [
    { id: "0", label: "0", shift: "COPY", kind: "num" },
    { id: ".", label: ".", shift: "PASTE", kind: "num" },
    { id: "exp", label: "Exp", shift: "π", alpha: "RanInt", kind: "op" },
    { id: "ans", label: "Ans", shift: "PreAns", alpha: "e", kind: "op" },
    { id: "=", label: "=", shift: "History", kind: "eq" },
  ],
];

export const CURRENT_SHIFT_MAP: Record<string, string> = {
  sin: "asin", cos: "acos", tan: "atan", sinh: "asinh", cosh: "acosh", tanh: "atanh",
  calc: "solve", integral: "derivative", log: "10x", ln: "ex", pow: "root", sqrt: "cbrt",
  sq: "cube", fact: "abs", npr: "gcd", ncr: "lcm", pi: "constants",
  "7": "constants", "8": "conversion", "9": "si", "4": "matrix", "5": "vector",
  "6": "functions", "1": "statistics", "2": "complex", "3": "distribution",
  "*": "npr", "/": "ncr", exp: "pi", ans: "preAns", "0": "copy", ".": "paste", "=": "history",
};

export const CURRENT_ALPHA_MAP: Record<string, string> = {
  "7": "matrix", "8": "vector", "9": "functions", "6": "help", "*": "gcd",
  "/": "lcm", "1": "statistics", "2": "complex", "3": "distribution",
};

export const SHIFT_MAP: Record<string, string> = {
  sin: "asin", cos: "acos", tan: "atan", sinh: "asinh", cosh: "acosh", tanh: "atanh",
  calc: "solve", integral: "derivative", log: "10x", ln: "ex", pow: "root", sqrt: "cbrt",
  sq: "cube", inv: "fact", logBase: "statistics", fact: "abs", npr: "gcd", ncr: "lcm", pi: "constants",
  "7": "constants", "8": "conversion", "9": "si", "4": "matrix", "5": "vector",
  del: "unsupported-limit", ac: "unsupported-infinity",
  "6": "functions", "1": "statistics", "2": "complex", "3": "distribution",
  "*": "npr", "/": "ncr", exp: "pi", ans: "preAns", "0": "copy", ".": "paste", "=": "history",
  mr: "sto", "m+": "m-", "+": "unsupported-polar", "-": "unsupported-rectangular",
  fraction: "unsupported-xz",
};

export const ALPHA_MAP: Record<string, string> = {
  "6": "help", "*": "gcd",
  "/": "lcm", "1": "statistics", "2": "complex", "3": "distribution",
  negate: "A", dms: "B", hyp: "C", sin: "D", cos: "unsupported-variable-e", tan: "unsupported-variable-f",
  mr: "mc", exp: "unsupported-random-int", ans: "e", "+": "unsupported-ceil", "-": "unsupported-floor",
};

export const INSERT: Record<string, string> = {
  sin: "sin(", cos: "cos(", tan: "tan(", asin: "asin(", acos: "acos(", atan: "atan(",
  sinh: "sinh(", cosh: "cosh(", tanh: "tanh(", asinh: "asinh(", acosh: "acosh(", atanh: "atanh(",
  log: "log(", ln: "ln(", "10x": "10^", ex: "e^", pow: "^", root: "root(", sqrt: "sqrt(",
  cbrt: "cbrt(", sq: "^2", cube: "^3", fact: "!", abs: "abs(", npr: "nPr(", ncr: "nCr(",
  gcd: "gcd(", lcm: "lcm(", pi: "pi", e: "e", inv: "^(-1)", "(": "(", ")": ")",
  ".": ".", exp: "*10^", ans: "Ans", preAns: "Ans", mr: "M", "/": "/", "*": "*",
  "-": "-", "+": "+", negate: "-",
};

export const MODE_MENU: Record<string, string[]> = {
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

export const MODE_NAMES: Record<string, string> = {
  matrix: "المصفوفات", vector: "المتجهات", statistics: "الإحصاء", complex: "الأعداد المركبة",
  distribution: "التوزيعات", conversion: "التحويلات", constants: "الثوابت",
  functions: "الدوال", si: "ترميز SI", help: "المساعدة",
};

export const MODE_AUDIT: Record<string, string> = {
  matrix: "المثالان المحددان يعملان بالمحرك الحالي؛ القائمة لا توفر محررًا عامًا للمصفوفات.",
  vector: "مثالا الضرب النقطي والطول يعملان؛ القائمة الحالية لا تستقبل متجهات مخصصة.",
  statistics: "المتوسط والوسيط والانحراف تعمل على أمثلة ثابتة؛ لا توجد شاشة لإدخال مجموعة بيانات.",
  complex: "المقدار والجزآن الحقيقي والتخيلي تعمل عندما يكون الناتج رقمًا؛ عرض عدد مركب عام غير مدعوم.",
  distribution: "توزيعا Normal CDF وBinomial PDF يعملان بالمدخلات المعروضة فقط.",
  conversion: "التحويلات الأربع المعروضة تعمل؛ القائمة ليست محول وحدات شاملًا.",
  constants: "π وe مدعومان. في ترتيب المرجع تظهر CONST على SHIFT+7، ويُدخل π عبر SHIFT+Exp؛ لا يوجد زر π أساسي مستقل.",
  functions: "GCD وLCM وnPr وnCr تعمل على أمثلة ثابتة؛ هذه قائمة أمثلة وليست واجهة إدخال.",
  si: "هذه قائمة توضيحية فقط؛ المحرك لا يوفر تحويلات بادئات SI من هذه الشاشة.",
  help: "هذه أمثلة جاهزة فقط، وليست محتوى مساعدة تفاعليًا.",
};

export type KeyMode = "primary" | "shift" | "alpha";
export function resolveKeyAction(
  id: string,
  mode: KeyMode,
  hyperbolic = false,
  maps: { shift?: Record<string, string>; alpha?: Record<string, string> } = {},
) {
  const baseId = hyperbolic && id === "sin" ? "sinh"
    : hyperbolic && id === "cos" ? "cosh"
      : hyperbolic && id === "tan" ? "tanh" : id;
  const map = mode === "shift"
    ? maps.shift ?? SHIFT_MAP
    : mode === "alpha" ? maps.alpha ?? ALPHA_MAP : null;
  return map?.[baseId] ?? map?.[id] ?? baseId;
}

export function consumeOneShotModifiers(shift: boolean, alpha: boolean) {
  return {
    mode: shift ? "shift" as const : alpha ? "alpha" as const : "primary" as const,
    shift: false,
    alpha: false,
  };
}

export function evaluatePreviewExpression(source: string, mode: AngleMode, vars: CalcVars) {
  const trimmed = source.trim();
  if (!trimmed.startsWith("d/dx(")) return { value: evaluate(trimmed, mode, vars), derivative: false as const };

  const inner = trimmed.slice("d/dx(".length, trimmed.endsWith(")") ? -1 : undefined);
  if (!trimmed.endsWith(")")) throw new Error("أكمل صيغة d/dx(الدالة، قيمة x).");
  let depth = 0;
  let comma = -1;
  for (let index = 0; index < inner.length; index++) {
    const char = inner[index];
    if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (char === "," && depth === 0) {
      if (comma !== -1) throw new Error("استخدم d/dx(الدالة، قيمة x) بمدخلين فقط.");
      comma = index;
    }
    if (depth < 0) throw new Error("صيغة مشتقة غير مكتملة.");
  }
  const expression = comma < 0 ? "" : inner.slice(0, comma).trim();
  const pointSource = comma < 0 ? "" : inner.slice(comma + 1).trim().replace(/^x\s*=\s*/i, "");
  if (!expression || !pointSource || depth !== 0) {
    throw new Error("أدخل الدالة وقيمة x بهذا الشكل: d/dx(x^2, 3).");
  }
  const point = evaluate(pointSource, mode, vars);
  const value = numericDerivative(expression, point, mode, vars);
  return { value, derivative: true as const, at: point, expression };
}

export function numericDerivative(expression: string, x: number, mode: AngleMode, vars: CalcVars) {
  if (!Number.isFinite(x)) throw new Error("قيمة x يجب أن تكون رقمًا منتهيًا.");
  const h = Math.cbrt(Number.EPSILON) * Math.max(1, Math.abs(x));
  const derivativeAtStep = (step: number) => {
    const f = (at: number) => evaluate(expression, mode, { ...vars, x: at });
    return (-f(x + 2 * step) + 8 * f(x + step) - 8 * f(x - step) + f(x - 2 * step)) / (12 * step);
  };
  const coarse = derivativeAtStep(h);
  const fine = derivativeAtStep(h / 2);
  const result = fine + (fine - coarse) / 15;
  if (!Number.isFinite(result)) throw new Error("تعذر حساب المشتقة عند هذه النقطة.");
  return result;
}

export interface PreviewClipboard {
  writeText(value: string): Promise<void>;
  readText(): Promise<string>;
}

export async function copyPreviewExpression(expression: string, clipboard?: PreviewClipboard) {
  if (!clipboard) throw new Error("الحافظة غير متاحة في هذه المعاينة.");
  await clipboard.writeText(expression);
}

export async function pastePreviewExpression(clipboard?: PreviewClipboard) {
  if (!clipboard) throw new Error("الحافظة غير متاحة في هذه المعاينة.");
  return clipboard.readText();
}
