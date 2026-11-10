/**
 * Scientific calculator engine built on mathjs' expression parser.
 * Expressions are parsed, never passed to eval/Function.
 */
import { create, all } from 'mathjs';

const math = create(all, { number: 'number', precision: 14 });

export type AngleMode = 'deg' | 'rad';
export interface CalcVars { Ans: number; M: number; A: number; B: number; C: number; D: number; x?: number }

class CalcError extends Error {}

const clean = (x: number) => (Math.abs(x) < 1e-12 ? 0 : Math.abs(x - Math.round(x)) < 1e-11 ? Math.round(x) : x);
const num = (x: unknown) => {
  if (typeof x !== 'number' || Number.isNaN(x)) throw new CalcError('Math ERROR');
  return x;
};
const isInt = (x: number) => Number.isInteger(x) && x >= 0;
function fact(n: number) {
  if (!isInt(n)) throw new CalcError('Math ERROR');
  if (n > 170) throw new CalcError('Overflow');
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function functions(mode: AngleMode) {
  const toRad = (x: number) => (mode === 'deg' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (mode === 'deg' ? (x * 180) / Math.PI : x);
  const domain = (ok: boolean) => { if (!ok) throw new CalcError('Math ERROR'); };
  return {
    sin: (x: number) => clean(Math.sin(toRad(num(x)))),
    cos: (x: number) => clean(Math.cos(toRad(num(x)))),
    tan: (x: number) => {
      const c = Math.cos(toRad(num(x)));
      domain(Math.abs(c) > 1e-12);
      return clean(Math.tan(toRad(x)));
    },
    asin: (x: number) => { domain(x >= -1 && x <= 1); return clean(fromRad(Math.asin(x))); },
    acos: (x: number) => { domain(x >= -1 && x <= 1); return clean(fromRad(Math.acos(x))); },
    atan: (x: number) => clean(fromRad(Math.atan(num(x)))),
    log: (x: number, b?: number) => {
      domain(num(x) > 0);
      if (b !== undefined) { domain(b > 0 && b !== 1); return clean(Math.log(x) / Math.log(b)); }
      return clean(Math.log10(x));
    },
    ln: (x: number) => { domain(num(x) > 0); return Math.log(x); },
    sqrt: (x: number) => { domain(num(x) >= 0); return Math.sqrt(x); },
    cbrt: (x: number) => Math.cbrt(num(x)),
    root: (x: number, n: number) => {
      num(x); num(n);
      domain(n !== 0);
      if (x < 0) { domain(Number.isInteger(n) && Math.abs(n) % 2 === 1); return -Math.pow(-x, 1 / n); }
      return Math.pow(x, 1 / n);
    },
    factorial: fact,
    sinh: (x: number) => Math.sinh(num(x)),
    cosh: (x: number) => Math.cosh(num(x)),
    tanh: (x: number) => Math.tanh(num(x)),
    asinh: (x: number) => Math.asinh(num(x)),
    acosh: (x: number) => { domain(num(x) >= 1); return Math.acosh(x); },
    atanh: (x: number) => { domain(Math.abs(num(x)) < 1); return Math.atanh(x); },
    nPr: (n: number, r: number) => { domain(isInt(n) && isInt(r) && r <= n); return clean(fact(n) / fact(n - r)); },
    nCr: (n: number, r: number) => {
      domain(isInt(n) && isInt(r) && r <= n);
      let res = 1;
      for (let i = 1; i <= r; i++) res = (res * (n - r + i)) / i;
      return Math.round(res);
    },
    abs: (x: unknown) => {
      if (typeof x === 'number') return Math.abs(num(x));
      if (x && typeof x === 'object' && 're' in x && 'im' in x) {
        const value = x as { re: number; im: number };
        return Math.hypot(value.re, value.im);
      }
      throw new CalcError('Math ERROR');
    },
    gcd: (a: number, b: number) => {
      domain(Number.isInteger(a) && Number.isInteger(b));
      let x = Math.abs(a), y = Math.abs(b);
      while (y) [x, y] = [y, x % y];
      return x;
    },
    lcm: (a: number, b: number) => {
      domain(Number.isInteger(a) && Number.isInteger(b));
      let x = Math.abs(a), y = Math.abs(b), left = x, right = y;
      while (right) [left, right] = [right, left % right];
      return x === 0 || y === 0 ? 0 : (x / left) * y;
    },
    normalcdf: (x: number, mean = 0, sd = 1) => {
      domain(Number.isFinite(sd) && sd > 0);
      const z = (num(x) - num(mean)) / (sd * Math.SQRT2);
      const t = 1 / (1 + 0.3275911 * Math.abs(z));
      const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
      return clean(0.5 * (1 + (z < 0 ? -erf : erf)));
    },
    binompdf: (n: number, k: number, p: number) => {
      domain(isInt(n) && isInt(k) && k <= n && p >= 0 && p <= 1);
      return clean((fact(n) / (fact(k) * fact(n - k))) * p ** k * (1 - p) ** (n - k));
    },
    degToRad: (x: number) => (num(x) * Math.PI) / 180,
    radToDeg: (x: number) => (num(x) * 180) / Math.PI,
    cmToIn: (x: number) => num(x) / 2.54,
    inToCm: (x: number) => num(x) * 2.54,
  };
}

function splitArguments(src: string): string[] {
  const args: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '(' || src[i] === '[') depth++;
    else if (src[i] === ')' || src[i] === ']') depth--;
    else if (src[i] === ',' && depth === 0) { args.push(src.slice(start, i).trim()); start = i + 1; }
  }
  args.push(src.slice(start).trim());
  return args;
}

function expandIntegrals(src: string, mode: AngleMode, vars: CalcVars, level = 0): string {
  if (level > 4) throw new CalcError('Math ERROR');
  const start = src.indexOf('integral(');
  if (start < 0) return src;
  const bodyStart = start + 'integral('.length;
  let depth = 1, end = bodyStart;
  for (; end < src.length && depth > 0; end++) {
    if (src[end] === '(') depth++;
    else if (src[end] === ')') depth--;
  }
  if (depth !== 0) throw new CalcError('Syntax ERROR');
  const args = splitArguments(src.slice(bodyStart, end - 1));
  if (args.length !== 3 || !args[0] || !args[1] || !args[2]) throw new CalcError('Syntax ERROR');
  const lower = evaluate(args[1], mode, vars), upper = evaluate(args[2], mode, vars);
  if (!Number.isFinite(lower) || !Number.isFinite(upper)) throw new CalcError('Math ERROR');
  const steps = 64;
  const h = (upper - lower) / steps;
  let sum = 0;
  for (let i = 0; i <= steps; i++) {
    const y = evaluate(args[0], mode, { ...vars, x: lower + h * i });
    sum += (i === 0 || i === steps ? 1 : i % 2 === 0 ? 2 : 4) * y;
  }
  const value = clean((h / 3) * sum);
  const expanded = `${src.slice(0, start)}(${value})${src.slice(end)}`;
  return expandIntegrals(expanded, mode, vars, level + 1);
}

function expandSolves(src: string, mode: AngleMode, vars: CalcVars, level = 0): string {
  if (level > 4) throw new CalcError('Math ERROR');
  const start = src.indexOf('solve(');
  if (start < 0) return src;
  const bodyStart = start + 'solve('.length;
  let depth = 1, end = bodyStart;
  for (; end < src.length && depth > 0; end++) {
    if (src[end] === '(') depth++;
    else if (src[end] === ')') depth--;
  }
  if (depth !== 0) throw new CalcError('Syntax ERROR');
  const args = splitArguments(src.slice(bodyStart, end - 1));
  if (args.length !== 2 || !args[0] || !args[1]) throw new CalcError('Syntax ERROR');
  let x = evaluate(args[1], mode, vars);
  for (let i = 0; i < 32; i++) {
    const y = evaluate(args[0], mode, { ...vars, x });
    if (Math.abs(y) < 1e-11) break;
    const step = 1e-5 * Math.max(1, Math.abs(x));
    const slope = (evaluate(args[0], mode, { ...vars, x: x + step }) - evaluate(args[0], mode, { ...vars, x: x - step })) / (2 * step);
    if (!Number.isFinite(slope) || Math.abs(slope) < 1e-12) throw new CalcError('Math ERROR');
    const next = x - y / slope;
    if (!Number.isFinite(next)) throw new CalcError('Math ERROR');
    if (Math.abs(next - x) < 1e-12) { x = next; break; }
    x = next;
  }
  if (Math.abs(evaluate(args[0], mode, { ...vars, x })) > 1e-7) throw new CalcError('Math ERROR');
  const expanded = `${src.slice(0, start)}(${clean(x)})${src.slice(end)}`;
  return expandSolves(expanded, mode, vars, level + 1);
}

/** Normalise display glyphs and friendly aliases into parser syntax. */
export function normalize(expr: string): string {
  return expr
    .replace(/sin⁻¹/g, 'asin')
    .replace(/cos⁻¹/g, 'acos')
    .replace(/tan⁻¹/g, 'atan')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√\(/g, 'sqrt(')
    .replace(/∛\(/g, 'cbrt(')
    .replace(/√/g, 'sqrt')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁻¹/g, '^(-1)')
    .replace(/(\d)\s*P\s*(\d)/g, 'nPr($1,$2)')
    .replace(/(\d)\s*C\s*(\d)/g, 'nCr($1,$2)');
}

function balance(expr: string) {
  let open = 0;
  for (const ch of expr) { if (ch === '(') open++; else if (ch === ')') open--; }
  return open > 0 ? expr + ')'.repeat(open) : expr;
}

export function evaluate(expr: string, mode: AngleMode, vars: CalcVars): number {
  const src = expandSolves(expandIntegrals(balance(normalize(expr.trim())), mode, vars), mode, vars);
  if (!src) throw new CalcError('');
  if (src.length > 500) throw new CalcError('Syntax ERROR');
  const scope = new Map<string, unknown>(Object.entries({ ...functions(mode), ...vars }));
  let value: unknown;
  try {
    value = math.evaluate(src, scope);
  } catch (e) {
    if (e instanceof CalcError) throw e;
    const msg = (e as Error).message || '';
    if (/Undefined symbol|Unexpected|Parenthesis|Value expected|end of expression|Syntax/i.test(msg)) throw new CalcError('Syntax ERROR');
    throw new CalcError('Math ERROR');
  }
  if (typeof value !== 'number') throw new CalcError('Math ERROR');
  if (!Number.isFinite(value)) throw new CalcError(Number.isNaN(value) ? 'Math ERROR' : 'Overflow');
  return clean(value);
}

function shiftMantissaDecimal(mantissa: string, exponentDelta: number) {
  const negative = mantissa.startsWith('-');
  const unsigned = negative ? mantissa.slice(1) : mantissa;
  const [integer, fraction = ''] = unsigned.split('.');
  const digits = integer + fraction;
  const decimalPosition = integer.length - exponentDelta;
  let shifted: string;
  if (decimalPosition <= 0) shifted = `0.${'0'.repeat(-decimalPosition)}${digits}`;
  else if (decimalPosition >= digits.length) shifted = digits + '0'.repeat(decimalPosition - digits.length);
  else shifted = `${digits.slice(0, decimalPosition)}.${digits.slice(decimalPosition)}`;
  shifted = shifted.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  return `${negative ? '-' : ''}${shifted}`;
}

export function formatResult(x: number, asFraction: boolean, engineering = false, engineeringExponentShift = 0): string {
  if (asFraction && !Number.isInteger(x) && Math.abs(x) <= Number.MAX_SAFE_INTEGER) {
    try {
      const f = math.fraction(x);
      const s = math.format(f, { fraction: 'ratio' }) as string;
      const [num, den] = s.split('/');
      if (den && Number(den) <= 100000 && Number.isSafeInteger(Number(num))) return s;
    } catch { /* fall through to decimal */ }
  }
  if (engineering && x !== 0) {
    const [mantissa, baseExponentText] = x.toExponential(10).split('e');
    const baseExponent = Number(baseExponentText);
    const safeShift = Number.isFinite(engineeringExponentShift)
      ? Math.max(-200, Math.min(200, Math.trunc(engineeringExponentShift)))
      : 0;
    const exponent = baseExponent + safeShift;
    return `${shiftMantissaDecimal(mantissa, exponent - baseExponent)} × 10^${exponent}`;
  }
  if (Math.abs(x) >= 1e12 || (x !== 0 && Math.abs(x) < 1e-9)) return x.toExponential(9).replace(/\.?0+e/, 'e');
  return String(Number(x.toPrecision(12)));
}

export function formatDms(value: number, mode: AngleMode): string {
  const degrees = Math.abs(mode === 'deg' ? value : (value * 180) / Math.PI);
  let whole = Math.floor(degrees);
  let minutes = Math.floor((degrees - whole) * 60);
  let seconds = Math.round((((degrees - whole) * 60) - minutes) * 60 * 10) / 10;
  if (seconds >= 60) { seconds = 0; minutes++; }
  if (minutes >= 60) { minutes = 0; whole++; }
  const sign = value < 0 ? '−' : '';
  return `${sign}${whole}°${String(minutes).padStart(2, '0')}′${seconds.toFixed(1).padStart(4, '0')}″`;
}

export function errorMessage(e: unknown) {
  return e instanceof CalcError ? e.message || '' : 'Math ERROR';
}
