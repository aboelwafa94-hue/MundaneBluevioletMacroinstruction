import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { TextLayer } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfOcrWord } from '@/lib/pdf-page-ocr';
import { cn } from '@/lib/utils';

type TextPoint = { node: Node; offset: number };
type SelectionDrag = {
  kind: 'pdf-text' | 'ocr';
  pointerId: number;
  startX: number;
  startY: number;
  startPoint?: TextPoint | null;
  startWordIndex?: number;
};

interface PdfTextSelectionLayerProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  pageHeight: number;
  active: boolean;
  ocrWords: PdfOcrWord[];
  onTextSelected: (text: string, source: 'pdf-text' | 'ocr') => void;
}

function pointAt(clientX: number, clientY: number): TextPoint | null {
  const documentWithCaret = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  const range = documentWithCaret.caretRangeFromPoint?.(clientX, clientY);
  if (range) return { node: range.startContainer, offset: range.startOffset };
  const position = documentWithCaret.caretPositionFromPoint?.(clientX, clientY);
  return position ? { node: position.offsetNode, offset: position.offset } : null;
}

function pointIsInside(root: HTMLElement, point: TextPoint | null): point is TextPoint {
  return !!point && root.contains(point.node);
}

function pointBefore(a: TextPoint, b: TextPoint): boolean {
  if (a.node === b.node) return a.offset <= b.offset;
  return !!(a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING);
}

function rangeBetween(a: TextPoint, b: TextPoint): Range {
  const range = document.createRange();
  const first = pointBefore(a, b) ? a : b;
  const last = first === a ? b : a;
  range.setStart(first.node, first.offset);
  range.setEnd(last.node, last.offset);
  return range;
}

function wordRangeAt(point: TextPoint): Range | null {
  if (point.node.nodeType !== Node.TEXT_NODE) return null;
  const text = point.node.textContent ?? '';
  if (!text) return null;
  const Segmenter = Intl.Segmenter;
  const segments = typeof Segmenter === 'function'
    ? [...new Segmenter(undefined, { granularity: 'word' }).segment(text)]
    : [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((match) => ({
      segment: match[0],
      index: match.index ?? 0,
      isWordLike: true,
    }));
  const segment = segments.find((item) => item.isWordLike
    && point.offset >= item.index
    && point.offset <= item.index + item.segment.length);
  if (!segment) return null;
  const range = document.createRange();
  range.setStart(point.node, segment.index);
  range.setEnd(point.node, segment.index + segment.segment.length);
  return range;
}

function updateDocumentSelection(range: Range | null) {
  const selection = window.getSelection();
  if (!selection) return;
  selection.removeAllRanges();
  if (range) selection.addRange(range);
}

function intersects(a: DOMRect, b: { left: number; top: number; right: number; bottom: number }) {
  return a.right >= b.left && a.left <= b.right && a.bottom >= b.top && a.top <= b.bottom;
}

export function PdfTextSelectionLayer({
  pdf,
  pageNumber,
  scale,
  pageHeight,
  active,
  ocrWords,
  onTextSelected,
}: PdfTextSelectionLayerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<SelectionDrag | null>(null);
  const ocrWordElements = useRef(new Map<number, HTMLSpanElement>());
  const [selectedOcrWordIndices, setSelectedOcrWordIndices] = useState<number[]>([]);

  useEffect(() => {
    const container = textLayerRef.current;
    if (!active || !container) return;
    let cancelled = false;
    let layer: TextLayer | null = null;
    container.replaceChildren();
    setSelectedOcrWordIndices([]);

    void (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        if (cancelled || !textLayerRef.current) return;
        layer = new TextLayer({
          textContentSource: content,
          container: textLayerRef.current,
          viewport: page.getViewport({ scale }),
        });
        await layer.render();
      } catch {
        // Scanned PDFs often have no text layer; their user-requested OCR words
        // remain selectable in the overlay below.
      }
    })();

    return () => {
      cancelled = true;
      layer?.cancel();
      if (rootRef.current?.contains(window.getSelection()?.anchorNode ?? null)) updateDocumentSelection(null);
      container.replaceChildren();
      ocrWordElements.current.clear();
    };
  }, [active, pageNumber, pdf, scale]);

  useEffect(() => {
    setSelectedOcrWordIndices([]);
  }, [ocrWords]);

  const notifyTextSelection = useCallback((text: string, source: 'pdf-text' | 'ocr') => {
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (cleaned) onTextSelected(cleaned, source);
  }, [onTextSelected]);

  const beginPdfTextSelection = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('.textLayer span')) return;
    const point = pointAt(event.clientX, event.clientY);
    if (!pointIsInside(event.currentTarget, point)) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      kind: 'pdf-text',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPoint: point,
    };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Selection still works without capture. */ }
  };

  const movePdfTextSelection = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.kind !== 'pdf-text' || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const currentPoint = pointAt(event.clientX, event.clientY);
    if (!drag.startPoint || !pointIsInside(event.currentTarget, currentPoint)) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5) return;
    updateDocumentSelection(rangeBetween(drag.startPoint, currentPoint));
  };

  const finishPdfTextSelection = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.kind !== 'pdf-text' || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = null;
    const currentPoint = pointAt(event.clientX, event.clientY);
    const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
    const range = distance >= 5 && drag.startPoint && pointIsInside(event.currentTarget, currentPoint)
      ? rangeBetween(drag.startPoint, currentPoint)
      : pointIsInside(event.currentTarget, currentPoint)
        ? wordRangeAt(currentPoint)
        : null;
    updateDocumentSelection(range);
    if (range) notifyTextSelection(range.toString(), 'pdf-text');
  };

  const beginOcrSelection = (event: ReactPointerEvent<HTMLSpanElement>, wordIndex: number) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      kind: 'ocr',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startWordIndex: wordIndex,
    };
    setSelectedOcrWordIndices([wordIndex]);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Word taps still work without capture. */ }
  };

  const moveOcrSelection = (event: ReactPointerEvent<HTMLSpanElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.kind !== 'ocr' || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5) return;
    const rect = {
      left: Math.min(drag.startX, event.clientX),
      top: Math.min(drag.startY, event.clientY),
      right: Math.max(drag.startX, event.clientX),
      bottom: Math.max(drag.startY, event.clientY),
    };
    const selected = [...ocrWordElements.current.entries()]
      .filter(([, element]) => intersects(element.getBoundingClientRect(), rect))
      .map(([index]) => index);
    setSelectedOcrWordIndices(selected);
  };

  const finishOcrSelection = (event: ReactPointerEvent<HTMLSpanElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.kind !== 'ocr' || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = null;
    const moved = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 5;
    const rect = {
      left: Math.min(drag.startX, event.clientX),
      top: Math.min(drag.startY, event.clientY),
      right: Math.max(drag.startX, event.clientX),
      bottom: Math.max(drag.startY, event.clientY),
    };
    const draggedIndices = moved
      ? [...ocrWordElements.current.entries()]
        .filter(([, element]) => intersects(element.getBoundingClientRect(), rect))
        .map(([index]) => index)
      : [];
    const indices = moved
      ? draggedIndices
      : [drag.startWordIndex ?? Number(event.currentTarget.dataset.ocrWordIndex)];
    const selectedWords = indices
      .map((index) => ocrWords[index])
      .filter((word): word is PdfOcrWord => !!word)
      .sort((a, b) => a.lineIndex - b.lineIndex || a.wordIndex - b.wordIndex);
    setSelectedOcrWordIndices(indices);
    const byLine = new Map<number, string[]>();
    for (const word of selectedWords) {
      const line = byLine.get(word.lineIndex) ?? [];
      line.push(word.text);
      byLine.set(word.lineIndex, line);
    }
    notifyTextSelection([...byLine.values()].map((line) => line.join(' ')).join('\n'), 'ocr');
  };

  if (!active) return null;
  const hasOcrWords = ocrWords.length > 0;

  return (
    <div
      ref={rootRef}
      data-testid={`pdf-text-selection-layer-${pageNumber}`}
      data-pdf-text-selection
      aria-label="PDF text selection"
      className="absolute inset-0 z-[12] pointer-events-none"
      onPointerDown={beginPdfTextSelection}
      onPointerMove={movePdfTextSelection}
      onPointerUp={finishPdfTextSelection}
      onPointerCancel={() => { dragRef.current = null; }}
      onLostPointerCapture={() => { dragRef.current = null; }}
    >
      <div
        ref={textLayerRef}
        className={cn('pdf-translation-text-layer textLayer absolute inset-0', hasOcrWords && 'invisible')}
        style={{
          pointerEvents: 'none',
          ['--scale-factor' as string]: scale,
          ['--total-scale-factor' as string]: scale,
          ['--user-unit' as string]: 1,
          ['--scale-round-x' as string]: '1px',
          ['--scale-round-y' as string]: '1px',
        }}
      />
      {hasOcrWords && ocrWords.map((word, index) => (
        <span
          key={`${word.lineIndex}-${word.wordIndex}-${index}`}
          ref={(element) => {
            if (element) ocrWordElements.current.set(index, element);
            else ocrWordElements.current.delete(index);
          }}
          data-testid={`pdf-ocr-word-${pageNumber}-${index}`}
          data-pdf-ocr-selection
          data-ocr-word-index={index}
          dir="auto"
          aria-label={word.text}
          onPointerDown={(event) => beginOcrSelection(event, index)}
          onPointerMove={moveOcrSelection}
          onPointerUp={finishOcrSelection}
          onPointerCancel={() => { dragRef.current = null; }}
          onLostPointerCapture={() => { dragRef.current = null; }}
          className={cn(
            'pdf-translation-ocr-word absolute select-none overflow-hidden text-transparent',
            selectedOcrWordIndices.includes(index) && 'is-selected',
          )}
          style={{
            left: `${word.x0 * 100}%`,
            top: `${word.y0 * 100}%`,
            width: `${Math.max(0.4, (word.x1 - word.x0) * 100)}%`,
            height: `${Math.max(0.45, (word.y1 - word.y0) * 100)}%`,
            fontSize: `${Math.max(8, Math.min(64, (word.y1 - word.y0) * pageHeight * 0.9))}px`,
            lineHeight: 1,
            pointerEvents: 'auto',
          }}
        >
          {word.text}
        </span>
      ))}
    </div>
  );
}

export default PdfTextSelectionLayer;
