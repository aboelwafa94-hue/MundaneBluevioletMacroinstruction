import React, { type ReactNode } from 'react';

const MAX_DISPLAY_LENGTH = 500;
const MAX_DISPLAY_DEPTH = 48;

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

function renderFractionPart(raw: string, depth: number): ReactNode {
  let source = raw.trim();
  let end = outerGroupEnd(source);
  let unwrapCount = 0;
  while (end === source.length - 1 && unwrapCount++ < MAX_DISPLAY_DEPTH) {
    source = source.slice(1, -1).trim();
    end = outerGroupEnd(source);
  }
  return renderExpression(source, depth + 1);
}

function renderExpression(source: string, depth: number): ReactNode {
  if (!source) return <span className="calc-expression-empty">&nbsp;</span>;
  // Keep malformed/very complex input visible as text instead of letting a
  // deeply nested or long expression monopolize the UI thread.
  if (depth >= MAX_DISPLAY_DEPTH || source.length > MAX_DISPLAY_LENGTH) return source;

  const groupEnd = outerGroupEnd(source);
  if (groupEnd === source.length - 1) {
    return <span className="calc-expression-group">(<span>{renderExpression(source.slice(1, -1), depth + 1)}</span>)</span>;
  }

  const addIndex = lastTopLevelOperator(source, '+-');
  if (addIndex > 0) {
    return (
      <span className="calc-expression-term">
        {renderExpression(source.slice(0, addIndex), depth + 1)}
        <span className="calc-expression-operator">{source[addIndex]}</span>
        {renderExpression(source.slice(addIndex + 1), depth + 1)}
      </span>
    );
  }

  const multiplyIndex = lastTopLevelOperator(source, '*/÷');
  if (multiplyIndex > 0) {
    const operator = source[multiplyIndex];
    if (operator === '/' || operator === '÷') {
      return (
        <span className="calc-expression-fraction" role="presentation">
          <span className="calc-fraction-numerator">{renderFractionPart(source.slice(0, multiplyIndex), depth)}</span>
          <span className="calc-fraction-rule" />
          <span className="calc-fraction-denominator">{renderFractionPart(source.slice(multiplyIndex + 1), depth)}</span>
        </span>
      );
    }
    return (
      <span className="calc-expression-term">
        {renderExpression(source.slice(0, multiplyIndex), depth + 1)}
        <span className="calc-expression-operator">×</span>
        {renderExpression(source.slice(multiplyIndex + 1), depth + 1)}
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
        (<span>{renderExpression(source.slice(i + 1, end - 1), depth + 1)}</span>)
      </span>,
    );
    i = end - 1;
    plainStart = end;
  }
  if (plainStart === 0) return source;
  if (plainStart < source.length) pieces.push(<span key={`text-${plainStart}`}>{source.slice(plainStart)}</span>);
  return <>{pieces}</>;
}

export function renderMathExpression(raw: string): ReactNode {
  const source = raw.trim();
  if (!source) return <span className="calc-expression-empty">&nbsp;</span>;
  return renderExpression(source, 0);
}
