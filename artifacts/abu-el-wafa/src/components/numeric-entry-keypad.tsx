import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { CornerDownLeft, X } from 'lucide-react';
import { useSettings } from '@/lib/settings';
import { toolbarPopoverPosition } from '@/lib/toolbar-scroll';
import { isCompleteNumericValue, numericEntryMode, updateNumericDraft, type NumericEntryKey, type NumericEntryMode } from '@/lib/numeric-keypad';

const PANEL_WIDTH = 232;
const PANEL_HEIGHT = 352;

type NumericInput = HTMLInputElement & { dataset: DOMStringMap };

function findNumericInput(target: EventTarget | null): NumericInput | null {
  if (!(target instanceof HTMLInputElement) || target.disabled || target.readOnly) return null;
  if (target.getAttribute('aria-haspopup') === 'dialog') return null;
  return numericEntryMode({
    type: target.type,
    inputMode: target.dataset.numericKeypadOriginalMode ?? target.inputMode,
    pageList: target.dataset.numericKeypadMode === 'page-list',
  }) ? target as NumericInput : null;
}

function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) setter.call(input, value);
  else input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export function NumericEntryKeypad() {
  const { t } = useSettings();
  const activeInputRef = useRef<NumericInput | null>(null);
  const draftRef = useRef('');
  const replaceNumberRef = useRef(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const [activeInput, setActiveInput] = useState<NumericInput | null>(null);
  const [draft, setDraft] = useState('');
  const [mode, setMode] = useState<NumericEntryMode>('digits');
  const [position, setPosition] = useState({ top: -1000, left: 8 });
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);

  const syncDraft = useCallback((value: string) => {
    draftRef.current = value;
    setDraft(value);
  }, []);

  const updatePosition = useCallback(() => {
    const input = activeInputRef.current;
    if (!input?.isConnected) return;
    const rect = input.getBoundingClientRect();
    const panel = panelRef.current;
    setPosition(toolbarPopoverPosition({
      anchor: rect,
      panelWidth: panel?.offsetWidth ?? PANEL_WIDTH,
      panelHeight: panel?.offsetHeight ?? PANEL_HEIGHT,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      preferredSide: rect.top > window.innerHeight / 2 ? 'top' : 'bottom',
      gap: 8,
      margin: 8,
    }));
  }, []);

  const close = useCallback(() => {
    activeInputRef.current = null;
    setActiveInput(null);
  }, []);

  const activate = useCallback((input: NumericInput) => {
    const originalMode = input.dataset.numericKeypadOriginalMode ?? input.inputMode;
    if (input.dataset.numericKeypadOriginalMode === undefined) {
      input.dataset.numericKeypadOriginalMode = originalMode;
    }
    input.inputMode = 'none';
    if (activeInputRef.current === input) return;
    const nextMode = numericEntryMode({
      type: input.type,
      inputMode: originalMode,
      pageList: input.dataset.numericKeypadMode === 'page-list',
    });
    if (!nextMode) return;
    activeInputRef.current = input;
    replaceNumberRef.current = input.type === 'number';
    syncDraft(input.value);
    setMode(nextMode);
    setActiveInput(input);
    setPortalHost(document.fullscreenElement instanceof HTMLElement ? document.fullscreenElement : document.body);
  }, [syncDraft]);

  const applyDraft = useCallback((next: string) => {
    const input = activeInputRef.current;
    if (!input?.isConnected) {
      close();
      return;
    }
    syncDraft(next);
    if (input.type === 'number' && !isCompleteNumericValue(next)) return;
    setNativeValue(input, next);
    if (input.type !== 'number') {
      const caret = input.selectionStart ?? next.length;
      requestAnimationFrame(() => {
        if (document.activeElement === input) {
          input.setSelectionRange(caret, caret);
        }
      });
    }
  }, [close, syncDraft]);

  const press = useCallback((key: NumericEntryKey) => {
    const input = activeInputRef.current;
    if (!input) return;
    if (input.type === 'number') {
      const replace = replaceNumberRef.current && key !== 'backspace' && key !== 'clear';
      replaceNumberRef.current = false;
      applyDraft(updateNumericDraft(draftRef.current, key, mode, replace));
      return;
    }

    const current = draftRef.current;
    const start = input.selectionStart ?? current.length;
    const end = input.selectionEnd ?? start;
    let next: string;
    if (key === 'clear') next = '';
    else if (key === 'backspace') {
      next = start !== end
        ? current.slice(0, start) + current.slice(end)
        : start > 0 ? current.slice(0, start - 1) + current.slice(end) : current;
    } else if (key === 'toggle-sign') {
      if (mode !== 'decimal') return;
      next = current.startsWith('-') ? current.slice(1) : `-${current}`;
    } else if (key === '.' && mode === 'decimal') {
      if (current.includes('.')) return;
      next = current.slice(0, start) + '.' + current.slice(end);
    } else if ((key === ',' || key === '-') && mode === 'page-list') {
      if (/[,-]$/.test(current)) return;
      next = current.slice(0, start) + key + current.slice(end);
    } else if (/^\d$/.test(key)) {
      next = current.slice(0, start) + key + current.slice(end);
    } else return;

    const maxLength = input.maxLength;
    if (maxLength >= 0 && next.length > maxLength) return;
    const caret = key === 'clear' ? 0 : key === 'backspace' ? start - (start === end && start > 0 ? 1 : 0) : start + key.length;
    applyDraft(next);
    requestAnimationFrame(() => {
      if (document.activeElement === input) input.setSelectionRange(Math.max(0, caret), Math.max(0, caret));
    });
  }, [applyDraft, mode]);

  useEffect(() => {
    const silenceNativeKeypad = (input: NumericInput | null) => {
      if (!input || input.getAttribute('aria-haspopup') === 'dialog') return;
      const originalMode = input.dataset.numericKeypadOriginalMode ?? input.inputMode;
      if (input.dataset.numericKeypadOriginalMode === undefined) {
        input.dataset.numericKeypadOriginalMode = originalMode;
      }
      if (numericEntryMode({
        type: input.type,
        inputMode: originalMode,
        pageList: input.dataset.numericKeypadMode === 'page-list',
      })) input.inputMode = 'none';
    };
    const scan = (root: ParentNode) => {
      root.querySelectorAll?.('input[type="number"], input[inputmode="numeric"], input[inputmode="decimal"]')
        .forEach((element) => silenceNativeKeypad(element as NumericInput));
    };
    scan(document);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof HTMLInputElement) silenceNativeKeypad(node as NumericInput);
          else if (node instanceof HTMLElement) scan(node);
        }
      }
      if (activeInputRef.current && !activeInputRef.current.isConnected) close();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    const onPointerDown = (event: PointerEvent) => {
      const input = findNumericInput(event.target);
      if (input) silenceNativeKeypad(input);
      if (!activeInputRef.current) return;
      const target = event.target;
      if (target instanceof Node && (activeInputRef.current.contains(target) || panelRef.current?.contains(target))) return;
      close();
    };
    const onFocusIn = (event: FocusEvent) => {
      const input = findNumericInput(event.target);
      if (input) activate(input);
      else if (activeInputRef.current && event.target instanceof Node && !panelRef.current?.contains(event.target)) close();
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (next instanceof Node && panelRef.current?.contains(next)) return;
      if (next instanceof Node && activeInputRef.current?.contains(next)) return;
      if (next == null) window.setTimeout(() => {
        const focused = document.activeElement;
        if (focused !== activeInputRef.current && !(focused instanceof Node && panelRef.current?.contains(focused))) close();
      }, 0);
    };
    const onInput = (event: Event) => {
      if (!event.isTrusted || event.target !== activeInputRef.current) return;
      const input = activeInputRef.current;
      if (input) syncDraft(input.value);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('input', onInput, true);
    return () => {
      observer.disconnect();
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('input', onInput, true);
    };
  }, [activate, close, syncDraft]);

  useLayoutEffect(() => {
    if (!activeInput || !portalHost) return;
    updatePosition();
    const resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(updatePosition);
    resizeObserver?.observe(activeInput);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [activeInput, portalHost, updatePosition]);

  useEffect(() => {
    if (!activeInput) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const input = activeInputRef.current;
        close();
        input?.blur();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [activeInput, close]);

  const keepMouseFocus = (event: ReactPointerEvent) => {
    if (event.pointerType === 'mouse') event.preventDefault();
  };
  const keyButton = (key: string, label: string, value: NumericEntryKey, extraClass = '') => (
    <button key={key} type="button" data-testid={`numeric-key-${key}`}
      aria-label={label} onPointerDown={keepMouseFocus}
      onClick={() => {
        press(value);
        activeInputRef.current?.focus({ preventScroll: true });
      }}
      className={`grid h-10 min-w-0 place-items-center rounded-lg border border-border/80 bg-background text-base font-semibold text-foreground shadow-sm active:scale-[.98] hover:bg-secondary ${extraClass}`}>
      {key}
    </button>
  );

  if (!activeInput || !portalHost) return null;
  const originalMode = activeInput.dataset.numericKeypadOriginalMode ?? '';
  const canUseDecimal = mode === 'decimal';
  const canUseSign = canUseDecimal && (activeInput.min === '' || Number(activeInput.min) < 0);
  const keypadKeys: Array<[string, string, NumericEntryKey]> = [
    ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => [digit, digit, digit] as [string, string, string]),
    ...(canUseSign ? [['−', t('إشارة سالب', 'Toggle minus sign'), 'toggle-sign'] as [string, string, NumericEntryKey]] : []),
    ['0', '0', '0'],
    ...(canUseDecimal ? [['.', t('فاصلة عشرية', 'Decimal point'), '.'] as [string, string, NumericEntryKey]] : []),
    ...(mode === 'page-list' ? [
      [',', t('فاصلة بين الصفحات', 'Separate page numbers'), ','] as [string, string, NumericEntryKey],
      ['-', t('نطاق صفحات', 'Page range'), '-'] as [string, string, NumericEntryKey],
    ] : []),
    [t('مسح', 'Clear'), t('مسح الرقم', 'Clear number'), 'clear'],
    [t('حذف', 'Backspace'), t('حذف آخر خانة', 'Delete last digit'), 'backspace'],
  ];

  return createPortal(
    <div ref={panelRef} data-testid="numeric-entry-keypad" role="dialog"
      aria-label={originalMode === 'numeric' ? t('لوحة أرقام', 'Number keypad') : t('لوحة إدخال الأرقام', 'Numeric entry keypad')}
      dir="rtl"
      className="fixed z-[130] w-[232px] rounded-xl border border-border bg-card p-2.5 text-card-foreground shadow-xl"
      style={{ top: position.top, left: position.left }}>
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-border/70 pb-2">
        <div className="min-w-0">
          <span className="text-xs font-semibold">{t('إدخال رقم', 'Enter a number')}</span>
          <p data-testid="numeric-keypad-value" dir="ltr" className="mt-0.5 truncate font-mono-num text-sm text-muted-foreground">{draft || '—'}</p>
        </div>
        <button type="button" data-testid="button-close-numeric-keypad" aria-label={t('إغلاق لوحة الأرقام', 'Close number keypad')}
          onPointerDown={keepMouseFocus} onClick={() => {
            const input = activeInputRef.current;
            close();
            input?.blur();
          }}
          className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-secondary">
          <X className="size-4" />
        </button>
      </div>
      <div dir="ltr" className="grid grid-cols-3 gap-1.5">
        {keypadKeys.map(([key, label, value]) => keyButton(key, label, value, key === t('مسح', 'Clear') ? 'text-xs' : ''))}
      </div>
      <button type="button" data-testid="button-done-numeric-keypad"
        onPointerDown={keepMouseFocus} onClick={() => {
          const input = activeInputRef.current;
          if (input && isCompleteNumericValue(draftRef.current)) setNativeValue(input, draftRef.current);
          close();
          input?.blur();
        }}
        className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:brightness-110">
        {t('تم', 'Done')} <CornerDownLeft className="size-4" />
      </button>
    </div>,
    portalHost,
  );
}
