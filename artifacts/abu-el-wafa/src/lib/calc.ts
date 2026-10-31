/**
 * Scientific calculator engine built on mathjs' expression parser.
 * Expressions are parsed, never passed to eval/Function.
 */
import { create, all } from 'mathjs';

const math = create(all, { number: 'number', precision: 14 });

export type AngleMode = 'deg' | 'rad';
export interface CalcVars { Ans: number; M: number; A: number; B: number; C: number; D: number }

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
    nPr: (n: number, r: number) => { domain(isInt(n) && isInt(r) && r <= n); return clean(fact(n) / fact(n - r)); },
    nCr: (n: number, r: number) => {
      domain(isInt(n) && isInt(r) && r <= n);
      let res = 1;
      for (let i = 1; i <= r; i++) res = (res * (n - r + i)) / i;
      return Math.round(res);
    },
    abs: (x: number) => Math.abs(num(x)),
  };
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
  const src = balance(normalize(expr.trim()));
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

export function formatResult(x: number, asFraction: boolean): string {
  if (asFraction && !Number.isInteger(x) && Math.abs(x) < 1e9) {
    try {
      const f = math.fraction(x);
      const s = math.format(f, { fraction: 'ratio' }) as string;
      const [, den] = s.split('/');
      if (den && Number(den) <= 100000) return s;
    } catch { /* fall through to decimal */ }
  }
  if (Math.abs(x) >= 1e12 || (x !== 0 && Math.abs(x) < 1e-9)) return x.toExponential(9).replace(/\.?0+e/, 'e');
  return String(Number(x.toPrecision(12)));
}

export function errorMessage(e: unknown) {
  return e instanceof CalcError ? e.message || '' : 'Math ERROR';
}
