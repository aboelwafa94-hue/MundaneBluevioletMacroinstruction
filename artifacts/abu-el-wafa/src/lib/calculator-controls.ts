/**
 * Toggle the sign of the whole current expression without evaluating it.
 * Wrapping compound expressions keeps operator precedence intact.
 */
export type CalculatorResultFormat = 'fraction' | 'decimal' | 'engineering';
export type CalculatorHistoryRecord = { expr: string; value: number };
export const MAX_ENGINEERING_EXPONENT_SHIFT = 200;

export function recordCalculatorHistory(
  history: readonly CalculatorHistoryRecord[],
  entry: CalculatorHistoryRecord,
): CalculatorHistoryRecord[] {
  return [{ ...entry }, ...history].slice(0, 40);
}

export function transcriptCalculatorHistory(
  history: readonly CalculatorHistoryRecord[],
  current: { expr: string; value: number | null; evaluated: boolean },
): CalculatorHistoryRecord[] {
  const chronological = [...history].reverse();
  if (current.evaluated && current.value !== null) {
    for (let index = chronological.length - 1; index >= 0; index--) {
      const entry = chronological[index];
      if (entry.expr === current.expr && entry.value === current.value) {
        chronological.splice(index, 1);
        break;
      }
    }
  }
  return chronological;
}

export function toggleFractionDecimalFormat(format: CalculatorResultFormat): CalculatorResultFormat {
  return format === 'fraction' ? 'decimal' : format === 'engineering' ? 'decimal' : 'fraction';
}

export function toggleEngineeringFormat(format: CalculatorResultFormat): CalculatorResultFormat {
  return format === 'engineering' ? 'decimal' : 'engineering';
}

export function normalizeEngineeringExponentShift(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-MAX_ENGINEERING_EXPONENT_SHIFT, Math.min(MAX_ENGINEERING_EXPONENT_SHIFT, Math.trunc(value)));
}

export function nextEngineeringExponentShift(value: number): number {
  return normalizeEngineeringExponentShift(value) >= MAX_ENGINEERING_EXPONENT_SHIFT
    ? MAX_ENGINEERING_EXPONENT_SHIFT
    : normalizeEngineeringExponentShift(value) + 1;
}

export function toggleExpressionSign(expression: string): string {
  const value = expression.trim();
  if (!value) return '-';

  if (value.startsWith('-(') && value.endsWith(')')) {
    let depth = 0;
    let closesAtEnd = false;
    for (let index = 1; index < value.length; index++) {
      if (value[index] === '(') depth++;
      else if (value[index] === ')') {
        depth--;
        if (depth === 0) {
          closesAtEnd = index === value.length - 1;
          break;
        }
      }
    }
    if (closesAtEnd) return value.slice(2, -1);
  }

  return `-(${value})`;
}
