/**
 * Toggle the sign of the whole current expression without evaluating it.
 * Wrapping compound expressions keeps operator precedence intact.
 */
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
