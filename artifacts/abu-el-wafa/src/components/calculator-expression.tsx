import React, { type ReactNode } from 'react';

const MAX_DISPLAY_LENGTH = 500;
const MAX_DISPLAY_DEPTH = 48;
export type FractionPart = 'numerator' | 'denominator';
export type ActiveFractionPart = { slashIndex: number; part: FractionPart } | null;
export type ExpressionRenderOptions = {
  offset?: number;
  activeFraction?: ActiveFractionPart;
  onFractionPartSelect?: (position: number, slashIndex: number, part: FractionPart) => void;
};

function outerGroupEnd(source: string) {
  if (source[0] !== '(') return -1;
  let depth = 0;
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '(') depth++;
    else if (source[i] === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function lastTopLevelOperator(source: string, operators: string) {
  let depth = 0;
  let found = -1;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '(') { depth++; continue; }
    if (char === ')') { depth--; continue; }
    if (depth !== 0 || !operators.includes(char) || i === 0) continue;
    const previous = source[i - 1];
    if ('+-'.includes(char) && /[+\-*/^(,eE]/.test(previous)) continue;
    found = i;
  }
  return found;
}

function renderFractionPart(raw: string, depth: number, offset: number): { source: string; sourceOffset: number; depth: number } {
  let source = raw.trim();
  let end = outerGroupEnd(source);
  let unwrapCount = 0;
  let sourceOffset = offset + raw.indexOf(source);
  while (source.length >= 2 && end > 0 && end === source.length - 1 && unwrapCount++ < MAX_DISPLAY_DEPTH) {
    const inner = source.slice(1, -1);
    sourceOffset += 1 + inner.length - inner.trimStart().length;
    source = inner.trim();
    end = outerGroupEnd(source);
  }
  return { source, sourceOffset, depth: depth + 1 };
}

export function fractionPartCursor(raw: string, offset: number, part: FractionPart) {
  let source = raw.trim();
  let start = offset + raw.indexOf(source);
  let end = outerGroupEnd(source);
  let unwrapCount = 0;
  while (source.length >= 2 && end > 0 && end === source.length - 1 && unwrapCount++ < MAX_DISPLAY_DEPTH) {
    const inner = source.slice(1, -1);
    start += 1 + inner.length - inner.trimStart().length;
    source = inner.trim();
    end = outerGroupEnd(source);
  }
  return part === 'numerator' ? start + source.length : start;
}

export function fractionNavigationCursor(expression: string, slashIndex: number, part: FractionPart) {
  if (!Number.isInteger(slashIndex) || slashIndex < 0 || slashIndex >= expression.length || expression[slashIndex] !== '/') {
    return null;
  }
  if (part === 'numerator') {
    return fractionPartCursor(expression.slice(0, slashIndex), 0, 'numerator');
  }
  return fractionPartCursor(expression.slice(slashIndex + 1), slashIndex + 1, 'denominator');
}

function renderExpression(source: string, depth: number, offset: number, options: ExpressionRenderOptions): ReactNode {
  if (!source) return <span className="calc-expression-empty">&nbsp;</span>;
  // Keep malformed/very complex input visible as text instead of letting a
  // deeply nested or long expression monopolize the UI thread.
  if (depth >= MAX_DISPLAY_DEPTH || source.length > MAX_DISPLAY_LENGTH) return source;

  const groupEnd = outerGroupEnd(source);
  if (groupEnd === source.length - 1) {
    return <span className="calc-expression-group">(<span>{renderExpression(source.slice(1, -1), depth + 1, offset + 1, options)}</span>)</span>;
  }

  const addIndex = lastTopLevelOperator(source, '+-');
  if (addIndex > 0) {
    return (
      <span className="calc-expression-term">
        {renderExpression(source.slice(0, addIndex), depth + 1, offset, options)}
        <span className="calc-expression-operator">{source[addIndex]}</span>
        {renderExpression(source.slice(addIndex + 1), depth + 1, offset + addIndex + 1, options)}
      </span>
    );
  }

  const multiplyIndex = lastTopLevelOperator(source, '*/÷');
  if (multiplyIndex > 0) {
    const operator = source[multiplyIndex];
    if (operator === '/' || operator === '÷') {
      const slashIndex = offset + multiplyIndex;
      const numeratorRaw = source.slice(0, multiplyIndex);
      const denominatorRaw = source.slice(multiplyIndex + 1);
      const numerator = renderFractionPart(numeratorRaw, depth, offset);
      const denominator = renderFractionPart(denominatorRaw, depth, slashIndex + 1);
      const numeratorCursor = fractionPartCursor(numeratorRaw, offset, 'numerator');
      const denominatorCursor = fractionPartCursor(denominatorRaw, slashIndex + 1, 'denominator');
      const selectPart = (part: FractionPart, position: number) => (event: React.MouseEvent | React.KeyboardEvent) => {
        event.preventDefault();
        event.stopPropagation();
        options.onFractionPartSelect?.(position, slashIndex, part);
      };
      return (
        <span className="calc-expression-fraction" role="presentation">
          <span
            className={`calc-fraction-numerator calc-fraction-part${options.activeFraction?.slashIndex === slashIndex && options.activeFraction.part === 'numerator' ? ' is-active' : ''}`}
            role={options.onFractionPartSelect ? 'button' : undefined}
            tabIndex={options.onFractionPartSelect ? 0 : undefined}
            aria-label={options.onFractionPartSelect ? 'البسط / Numerator' : undefined}
            onMouseDown={options.onFractionPartSelect ? (event) => event.preventDefault() : undefined}
            onClick={options.onFractionPartSelect ? selectPart('numerator', numeratorCursor) : undefined}
            onKeyDown={options.onFractionPartSelect ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') selectPart('numerator', numeratorCursor)(event);
            } : undefined}
          >{renderExpression(numerator.source, numerator.depth, numerator.sourceOffset, options)}</span>
          <span className="calc-fraction-rule" />
          <span
            className={`calc-fraction-denominator calc-fraction-part${options.activeFraction?.slashIndex === slashIndex && options.activeFraction.part === 'denominator' ? ' is-active' : ''}`}
            role={options.onFractionPartSelect ? 'button' : undefined}
            tabIndex={options.onFractionPartSelect ? 0 : undefined}
            aria-label={options.onFractionPartSelect ? 'المقام / Denominator' : undefined}
            onMouseDown={options.onFractionPartSelect ? (event) => event.preventDefault() : undefined}
            onClick={options.onFractionPartSelect ? selectPart('denominator', denominatorCursor) : undefined}
            onKeyDown={options.onFractionPartSelect ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') selectPart('denominator', denominatorCursor)(event);
            } : undefined}
          >{renderExpression(denominator.source, denominator.depth, denominator.sourceOffset, options)}</span>
        </span>
      );
    }
    return (
      <span className="calc-expression-term">
        {renderExpression(source.slice(0, multiplyIndex), depth + 1, offset, options)}
        <span className="calc-expression-operator">×</span>
        {renderExpression(source.slice(multiplyIndex + 1), depth + 1, offset + multiplyIndex + 1, options)}
      </span>
    );
  }

  const pieces: ReactNode[] = [];
  let plainStart = 0;
  for (let i = 0; i < source.length; i++) {
    if (source[i] !== '(') continue;
    let nestedDepth = 1;
    let end = i + 1;
    for (; end < source.length && nestedDepth > 0; end++) {
      if (source[end] === '(') nestedDepth++;
      else if (source[end] === ')') nestedDepth--;
    }
    if (nestedDepth !== 0) return source;
    if (i > plainStart) pieces.push(<span key={`text-${plainStart}`}>{source.slice(plainStart, i)}</span>);
    pieces.push(
      <span key={`group-${i}`} className="calc-expression-group">
        (<span>{renderExpression(source.slice(i + 1, end - 1), depth + 1, offset + i + 1, options)}</span>)
      </span>,
    );
    i = end - 1;
    plainStart = end;
  }
  if (plainStart === 0) return source;
  if (plainStart < source.length) pieces.push(<span key={`text-${plainStart}`}>{source.slice(plainStart)}</span>);
  return <>{pieces}</>;
}

export function renderMathExpression(raw: string, options: ExpressionRenderOptions = {}): ReactNode {
  const source = raw.trim();
  if (!source) return <span className="calc-expression-empty">&nbsp;</span>;
  return renderExpression(source, 0, (options.offset ?? 0) + raw.indexOf(source), options);
}

export function moveAcrossFractionBoundary(
  expression: string,
  position: number,
  direction: -1 | 1,
): { position: number; slashIndex: number; part: FractionPart } | null {
  if (direction > 0) {
    let slash = position;
    while (expression[slash] === ')') slash++;
    if (expression[slash] !== '/') return null;
    let nextPosition = slash + 1;
    while (expression[nextPosition] === '(') nextPosition++;
    return { position: nextPosition, slashIndex: slash, part: 'denominator' };
  }

  let denominatorStart = position;
  while (expression[denominatorStart - 1] === '(') denominatorStart--;
  const slash = denominatorStart - 1;
  if (expression[slash] !== '/') return null;
  let numeratorEnd = slash - 1;
  while (expression[numeratorEnd] === ')') numeratorEnd--;
  return { position: numeratorEnd + 1, slashIndex: slash, part: 'numerator' };
}
