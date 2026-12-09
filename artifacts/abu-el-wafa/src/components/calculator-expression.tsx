import React, { type ReactNode } from 'react';

const MAX_DISPLAY_LENGTH = 500;
const MAX_DISPLAY_DEPTH = 48;
export type FractionPart = 'numerator' | 'denominator';
export type ActiveFractionPart = { slashIndex: number; part: FractionPart } | null;
export type ExpressionRenderOptions = {
  offset?: number;
  activeFraction?: ActiveFractionPart;
  selection?: { start: number; end: number };
  inputFocused?: boolean;
  characterFraction?: ActiveFractionPart;
  onCharacterSelect?: (position: number, fraction: ActiveFractionPart) => void;
  onFractionPartSelect?: (position: number, slashIndex: number, part: FractionPart) => void;
};

export function expressionCursorAtClick(index: number, length: number, clientX: number, left: number, width: number) {
  const safeIndex = Math.max(0, Math.trunc(index));
  const safeLength = Math.max(0, Math.trunc(length));
  if (![clientX, left, width].every(Number.isFinite) || width <= 0) return safeIndex;
  return safeIndex + (clientX >= left + width / 2 ? safeLength : 0);
}

export function replaceExpressionSelection(source: string, start: number, end: number, replacement: string) {
  const left = Math.max(0, Math.min(source.length, Math.trunc(start)));
  const right = Math.max(left, Math.min(source.length, Math.trunc(end)));
  return {
    expression: source.slice(0, left) + replacement + source.slice(right),
    cursor: left + replacement.length,
  };
}

function renderPlainText(source: string, offset: number, options: ExpressionRenderOptions, displayText = source, className?: string): ReactNode {
  // Keep Arabic runs together so contextual Arabic shaping stays intact, while
  // digits and math symbols remain individually clickable for precise editing.
  const tokens = source.match(/[\p{Script=Arabic}\p{M}]+|[A-Za-z]|[\t ]+|./gu) ?? [];
  let index = offset;
  const parts = tokens.map((token, tokenIndex) => {
    const start = index;
    index += token.length;
    const selected = !!options.selection && start < options.selection.end && index > options.selection.start;
    const caretBefore = !!options.inputFocused && !!options.selection
      && options.selection.start === options.selection.end && options.selection.start === start;
    const shown = displayText === source ? token : displayText;
    return (
      <React.Fragment key={`${start}-${tokenIndex}`}>
        {caretBefore && <span className="calculator-expression-caret" aria-hidden="true" />}
        <span
          data-calc-expression-index={start}
          data-calc-expression-length={token.length}
          className={[className, selected ? 'calc-expression-char-selected' : ''].filter(Boolean).join(' ') || undefined}
          onMouseDown={options.onCharacterSelect ? (event) => event.preventDefault() : undefined}
          onClick={options.onCharacterSelect ? (event) => {
            event.stopPropagation();
            const rect = event.currentTarget.getBoundingClientRect();
            const cursor = expressionCursorAtClick(start, token.length, event.clientX, rect.left, rect.width);
            options.onCharacterSelect?.(cursor, options.characterFraction ?? null);
          } : undefined}
        >{shown}</span>
      </React.Fragment>
    );
  });
  return <>{parts}</>;
}

function renderFunctionGlyph(sourceName: string, glyph: string, offset: number, options: ExpressionRenderOptions): ReactNode {
  const selected = !!options.selection
    && offset < options.selection.end
    && offset + sourceName.length > options.selection.start;
  const caretBefore = !!options.inputFocused && !!options.selection
    && options.selection.start === options.selection.end && options.selection.start === offset;
  return (
    <>
      {caretBefore && <span className="calculator-expression-caret" aria-hidden="true" />}
      <span
        data-calc-expression-index={offset}
        data-calc-expression-length={sourceName.length}
        className={`calc-expression-root-sign${selected ? ' calc-expression-char-selected' : ''}`}
        title={sourceName}
        aria-label={sourceName === 'sqrt' ? 'الجذر التربيعي / square root' : 'الجذر التكعيبي / cube root'}
        onMouseDown={options.onCharacterSelect ? (event) => event.preventDefault() : undefined}
        onClick={options.onCharacterSelect ? (event) => {
          event.stopPropagation();
          const rect = event.currentTarget.getBoundingClientRect();
          const cursor = expressionCursorAtClick(offset, sourceName.length, event.clientX, rect.left, rect.width);
          options.onCharacterSelect?.(cursor, options.characterFraction ?? null);
        } : undefined}
      >{glyph}</span>
    </>
  );
}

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

function isStandaloneFractionGroup(source: string) {
  let depth = 0;
  let slashCount = 0;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '(') depth++;
    else if (char === ')') depth--;
    else if (depth === 0 && char === '/') {
      slashCount++;
      if (slashCount > 1) return false;
    } else if (depth === 0 && '+-*÷'.includes(char)) {
      const previous = source[index - 1];
      if ('+-'.includes(char) && (index === 0 || /[+\-*/^(,eE]/.test(previous))) continue;
      return false;
    }
  }
  return slashCount === 1;
}

function hasOnlyUnclosedLeadingGroup(source: string) {
  if (!source.startsWith('(')) return false;
  const openGroups: number[] = [];
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '(') openGroups.push(i);
    else if (source[i] === ')') {
      if (!openGroups.length) return false;
      openGroups.pop();
    }
  }
  return openGroups.length === 1 && openGroups[0] === 0;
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
  if (!source) {
    const showCaret = !!options.inputFocused && !!options.selection
      && options.selection.start === options.selection.end && options.selection.start === offset;
    return (
      <span className="calc-expression-empty">
        {showCaret && <span className="calculator-expression-caret" aria-hidden="true" />}
        &nbsp;
      </span>
    );
  }
  // Keep malformed/very complex input visible as text instead of letting a
  // deeply nested or long expression monopolize the UI thread.
  if (depth >= MAX_DISPLAY_DEPTH || source.length > MAX_DISPLAY_LENGTH) return source;

  const groupEnd = outerGroupEnd(source);
  // While users are entering a fraction template, its outer group may be
  // temporarily unclosed. Keep the input editable and preserve its operators.
  if (hasOnlyUnclosedLeadingGroup(source) && /[\/÷]/.test(source.slice(1))) {
    return (
      <span className="calc-expression-group">
        {renderPlainText('(', offset, options)}
        {renderExpression(source.slice(1), depth + 1, offset + 1, options)}
      </span>
    );
  }
  if (groupEnd === source.length - 1) {
    const inner = source.slice(1, -1);
    if (isStandaloneFractionGroup(inner)) {
      // Keep parentheses for evaluation, but hide redundant grouping around a
      // single stacked fraction so products read as "1 × [fraction]".
      return renderExpression(inner, depth + 1, offset + 1, options);
    }
    return <span className="calc-expression-group">{renderPlainText('(', offset, options)}<span>{renderExpression(inner, depth + 1, offset + 1, options)}</span>{renderPlainText(')', offset + source.length - 1, options)}</span>;
  }

  const addIndex = lastTopLevelOperator(source, '+-');
  if (addIndex > 0) {
    return (
      <span className="calc-expression-term">
        {renderExpression(source.slice(0, addIndex), depth + 1, offset, options)}
        {renderPlainText(source[addIndex], offset + addIndex, options, source[addIndex], 'calc-expression-operator')}
        {renderExpression(source.slice(addIndex + 1), depth + 1, offset + addIndex + 1, options)}
      </span>
    );
  }

  const multiplyIndex = lastTopLevelOperator(source, '*/÷');
  if (multiplyIndex > 0) {
    const operator = source[multiplyIndex];
    if (operator === '/') {
      const slashIndex = offset + multiplyIndex;
      const numeratorRaw = source.slice(0, multiplyIndex);
      const denominatorRaw = source.slice(multiplyIndex + 1);
      const numerator = renderFractionPart(numeratorRaw, depth, offset);
      const denominator = renderFractionPart(denominatorRaw, depth, slashIndex + 1);
      const numeratorOptions = { ...options, characterFraction: { slashIndex, part: 'numerator' as const } };
      const denominatorOptions = { ...options, characterFraction: { slashIndex, part: 'denominator' as const } };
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
          >{renderExpression(numerator.source, numerator.depth, numerator.sourceOffset, numeratorOptions)}</span>
          <span className="calc-fraction-rule" />
          <span
            className={`calc-fraction-denominator calc-fraction-part${denominator.source.includes('^') ? ' has-exponent' : ''}${options.activeFraction?.slashIndex === slashIndex && options.activeFraction.part === 'denominator' ? ' is-active' : ''}`}
            role={options.onFractionPartSelect ? 'button' : undefined}
            tabIndex={options.onFractionPartSelect ? 0 : undefined}
            aria-label={options.onFractionPartSelect ? 'المقام / Denominator' : undefined}
            onMouseDown={options.onFractionPartSelect ? (event) => event.preventDefault() : undefined}
            onClick={options.onFractionPartSelect ? selectPart('denominator', denominatorCursor) : undefined}
            onKeyDown={options.onFractionPartSelect ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') selectPart('denominator', denominatorCursor)(event);
            } : undefined}
          >{renderExpression(denominator.source, denominator.depth, denominator.sourceOffset, denominatorOptions)}</span>
        </span>
      );
    }
    return (
      <span className="calc-expression-term">
        {renderExpression(source.slice(0, multiplyIndex), depth + 1, offset, options)}
        {renderPlainText(source[multiplyIndex], offset + multiplyIndex, options, operator === '*' ? '×' : '÷', 'calc-expression-operator')}
        {renderExpression(source.slice(multiplyIndex + 1), depth + 1, offset + multiplyIndex + 1, options)}
      </span>
    );
  }

  const powerIndex = lastTopLevelOperator(source, '^');
  if (powerIndex > 0) {
    const exponent = renderFractionPart(source.slice(powerIndex + 1), depth, offset + powerIndex + 1);
    return (
      <span className="calc-expression-power">
        {renderExpression(source.slice(0, powerIndex), depth + 1, offset, options)}
        <sup className="calc-expression-exponent">
          {renderExpression(exponent.source, exponent.depth, exponent.sourceOffset, options)}
        </sup>
      </span>
    );
  }

  const rootMatch = /^(sqrt|cbrt)\(/.exec(source);
  if (rootMatch) {
    const openIndex = rootMatch[1].length;
    const callTail = source.slice(openIndex);
    const closeInCall = outerGroupEnd(callTail);
    const isClosedRoot = closeInCall === callTail.length - 1;
    const isOpenRoot = closeInCall < 0;
    if (isClosedRoot || isOpenRoot) {
      const radicandEnd = isClosedRoot ? openIndex + closeInCall : source.length;
      return (
        <span className="calc-expression-root">
          {renderFunctionGlyph(rootMatch[1], rootMatch[1] === 'sqrt' ? '√' : '∛', offset, options)}
          <span className="calc-expression-radicand">
            {renderExpression(source.slice(openIndex + 1, radicandEnd), depth + 1, offset + openIndex + 1, options)}
          </span>
        </span>
      );
    }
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
    if (nestedDepth !== 0) return renderPlainText(source, offset, options);
    if (i > plainStart) pieces.push(<span key={`text-${plainStart}`}>{renderPlainText(source.slice(plainStart, i), offset + plainStart, options)}</span>);
    pieces.push(
      <span key={`group-${i}`} className="calc-expression-group">
        {renderPlainText('(', offset + i, options)}<span>{renderExpression(source.slice(i + 1, end - 1), depth + 1, offset + i + 1, options)}</span>{renderPlainText(')', offset + end - 1, options)}
      </span>,
    );
    i = end - 1;
    plainStart = end;
  }
  if (plainStart === 0) return renderPlainText(source, offset, options);
  if (plainStart < source.length) pieces.push(<span key={`text-${plainStart}`}>{renderPlainText(source.slice(plainStart), offset + plainStart, options)}</span>);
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
