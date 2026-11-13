import { evaluate, type AngleMode, type CalcVars } from './calc';

export type CalculatorKeyDef = {
  id: string;
  label: string;
  shift?: string;
  alpha?: string;
  kind?: 'num' | 'op' | 'fn' | 'ctl' | 'eq' | 'mem';
};

/** Full scientific keypad, kept in the approved preview's exact row order. */
export const SCIENTIFIC_ROWS: CalculatorKeyDef[][] = [
  [
    { id: 'calc', label: 'CALC', shift: 'SOLVE', kind: 'fn' },
    { id: 'integral', label: '∫dx', shift: 'd/dx', kind: 'fn' },
    { id: 'up', label: '↑', kind: 'fn' },
    { id: 'down', label: '↓', kind: 'fn' },
    { id: 'inv', label: 'x⁻¹', shift: 'x!', kind: 'fn' },
    { id: 'logBase', label: 'Logₓy', shift: 'Σ', kind: 'fn' },
  ],
  [
    { id: 'fraction', label: 'x/y', shift: 'xᶻ', kind: 'fn' },
    { id: 'sqrt', label: '√x', shift: '³√x', kind: 'fn' },
    { id: 'sq', label: 'x²', shift: 'x³', kind: 'fn' },
    { id: 'pow', label: 'xʸ', shift: 'ʸ√x', kind: 'fn' },
    { id: 'log', label: 'Log', shift: '10ˣ', kind: 'fn' },
    { id: 'ln', label: 'Ln', shift: 'eˣ', kind: 'fn' },
  ],
  [
    { id: 'negate', label: '(−)', alpha: 'a', kind: 'fn' },
    { id: 'dms', label: '° ′ ″', alpha: 'b', kind: 'fn' },
    { id: 'hyp', label: 'hyp', alpha: 'c', kind: 'fn' },
    { id: 'sin', label: 'Sin', shift: 'Sin⁻¹', alpha: 'd', kind: 'fn' },
    { id: 'cos', label: 'Cos', shift: 'Cos⁻¹', alpha: 'e', kind: 'fn' },
    { id: 'tan', label: 'Tan', shift: 'Tan⁻¹', alpha: 'f', kind: 'fn' },
  ],
  [
    { id: 'mr', label: 'RCL', shift: 'STO', alpha: 'CLR', kind: 'mem' },
    { id: 'eng', label: 'ENG', kind: 'fn' },
    { id: '(', label: '(', kind: 'fn' },
    { id: ')', label: ')', kind: 'fn' },
    { id: 'sd', label: 'S⇔D', kind: 'fn' },
    { id: 'm+', label: 'M+', shift: 'M−', kind: 'mem' },
  ],
];

export const REFERENCE_NUMBER_ROWS: CalculatorKeyDef[][] = [
  [
    { id: '7', label: '7', shift: 'CONST', kind: 'num' },
    { id: '8', label: '8', shift: 'CONV', kind: 'num' },
    { id: '9', label: '9', shift: 'SI', kind: 'num' },
    { id: 'del', label: 'DEL', shift: 'Limit', kind: 'ctl' },
    { id: 'ac', label: 'AC', shift: '∞', kind: 'ctl' },
  ],
  [
    { id: '4', label: '4', shift: 'MATRIX', kind: 'num' },
    { id: '5', label: '5', shift: 'VECTOR', kind: 'num' },
    { id: '6', label: '6', shift: 'FUNC', alpha: 'HELP', kind: 'num' },
    { id: '*', label: '×', shift: 'nPr', alpha: 'GCD', kind: 'op' },
    { id: '/', label: '÷', shift: 'nCr', alpha: 'LCM', kind: 'op' },
  ],
  [
    { id: '1', label: '1', shift: 'STAT', alpha: 'STAT', kind: 'num' },
    { id: '2', label: '2', shift: 'CMPLX', alpha: 'CMPLX', kind: 'num' },
    { id: '3', label: '3', shift: 'DISTR', alpha: 'DISTR', kind: 'num' },
    { id: '+', label: '+', shift: 'Pol', alpha: 'Ceil', kind: 'op' },
    { id: '-', label: '−', shift: 'Rec', alpha: 'Floor', kind: 'op' },
  ],
  [
    { id: '0', label: '0', shift: 'COPY', kind: 'num' },
    { id: '.', label: '.', shift: 'PASTE', kind: 'num' },
    { id: 'exp', label: 'Exp', shift: 'π', kind: 'op' },
    { id: 'ans', label: 'Ans', shift: 'PreAns', alpha: 'e', kind: 'op' },
    { id: '=', label: '=', shift: 'History', kind: 'eq' },
  ],
];

export const SCIENTIFIC_SHIFT_MAP: Record<string, string> = {
  sin: 'asin', cos: 'acos', tan: 'atan', sinh: 'asinh', cosh: 'acosh', tanh: 'atanh',
  calc: 'solve', integral: 'derivative', log: '10x', ln: 'ex', pow: 'root', sqrt: 'cbrt',
  sq: 'cube', inv: 'fact', logBase: 'statistics',
  '7': 'constants', '8': 'conversion', '9': 'si', '4': 'matrix', '5': 'vector',
  '6': 'functions', '1': 'statistics', '2': 'complex', '3': 'distribution',
  del: 'unsupported-limit', ac: 'unsupported-infinity',
  '*': 'npr', '/': 'ncr', exp: 'pi', ans: 'preAns',
  '0': 'copy', '.': 'paste', '=': 'history',
  mr: 'sto', 'm+': 'm-', '+': 'unsupported-polar', '-': 'unsupported-rectangular',
  fraction: 'unsupported-xz',
};

export const SCIENTIFIC_ALPHA_MAP: Record<string, string> = {
  '6': 'help', '*': 'gcd', '/': 'lcm',
  '1': 'statistics', '2': 'complex', '3': 'distribution',
  negate: 'A', dms: 'B', hyp: 'C', sin: 'D',
  cos: 'unsupported-variable-e', tan: 'unsupported-variable-f',
  mr: 'mc', exp: 'unsupported-random-int', ans: 'e',
  '+': 'unsupported-ceil', '-': 'unsupported-floor',
};

export type CalculatorModifier = 'primary' | 'shift' | 'alpha';

export function resolveCalculatorKeyAction(
  id: string,
  modifier: CalculatorModifier,
  hyperbolic = false,
) {
  const baseId = hyperbolic && id === 'sin' ? 'sinh'
    : hyperbolic && id === 'cos' ? 'cosh'
      : hyperbolic && id === 'tan' ? 'tanh' : id;
  const map = modifier === 'shift'
    ? SCIENTIFIC_SHIFT_MAP
    : modifier === 'alpha' ? SCIENTIFIC_ALPHA_MAP : null;
  return map?.[baseId] ?? map?.[id] ?? baseId;
}

export function consumeCalculatorModifier(shift: boolean, alpha: boolean) {
  return {
    modifier: shift ? 'shift' as const : alpha ? 'alpha' as const : 'primary' as const,
    shift: false,
    alpha: false,
  };
}

export function evaluateCalculatorExpression(source: string, mode: AngleMode, vars: CalcVars) {
  const trimmed = source.trim();
  if (trimmed.length > 2000) throw new Error('التعبير أطول من الحد المسموح.');
  if (!trimmed.startsWith('d/dx(')) return evaluate(trimmed, mode, vars);
  if (!trimmed.endsWith(')')) throw new Error('أكمل صيغة المشتقة: d/dx(الدالة, قيمة x).');

  const inner = trimmed.slice(5, -1);
  let depth = 0;
  let comma = -1;
  for (let index = 0; index < inner.length; index++) {
    const char = inner[index];
    if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (char === ',' && depth === 0) {
      if (comma !== -1) throw new Error('استخدم فاصلة واحدة بين الدالة وقيمة x.');
      comma = index;
    }
    if (depth < 0 || depth > 64) throw new Error('صيغة مشتقة غير مكتملة أو متداخلة بعمق زائد.');
  }
  if (depth !== 0 || comma < 0) throw new Error('أدخل الدالة وقيمة x بهذا الشكل: d/dx(x^2, 3).');

  const expression = inner.slice(0, comma).trim();
  const pointSource = inner.slice(comma + 1).trim().replace(/^x\s*=\s*/i, '');
  if (!expression || !pointSource) throw new Error('أدخل الدالة وقيمة x بهذا الشكل: d/dx(x^2, 3).');
  const point = evaluate(pointSource, mode, vars);
  const h = Math.cbrt(Number.EPSILON) * Math.max(1, Math.abs(point));
  if (!Number.isFinite(point) || !Number.isFinite(h) || h === 0) {
    throw new Error('قيمة x يجب أن تكون رقمًا منتهيًا.');
  }
  const f = (x: number) => evaluate(expression, mode, { ...vars, x });
  const derivativeAtStep = (step: number) =>
    (-f(point + 2 * step) + 8 * f(point + step) - 8 * f(point - step) + f(point - 2 * step)) / (12 * step);
  const coarse = derivativeAtStep(h);
  const fine = derivativeAtStep(h / 2);
  const result = fine + (fine - coarse) / 15;
  if (!Number.isFinite(result)) throw new Error('تعذر حساب المشتقة عند هذه النقطة.');
  return result;
}
