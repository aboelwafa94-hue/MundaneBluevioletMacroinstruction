export interface CalculatorFractionTemplate {
  template: '()/()' | '(()/())';
  cursorOffset: 1 | 2;
}

/** Group a fraction inserted after another multiplicative operator. */
export function fractionTemplateForInsertion(expression: string, cursor: number): CalculatorFractionTemplate {
  const position = Math.max(0, Math.min(expression.length, Math.trunc(cursor)));
  let previousIndex = position - 1;
  while (previousIndex >= 0 && /\s/.test(expression[previousIndex])) previousIndex -= 1;
  const previous = expression[previousIndex];
  return previous === '*' || previous === '/' || previous === '÷' || previous === '^'
    ? { template: '(()/())', cursorOffset: 2 }
    : { template: '()/()', cursorOffset: 1 };
}
