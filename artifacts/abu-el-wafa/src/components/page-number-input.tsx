import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { CornerDownLeft, X } from 'lucide-react';
import { useSettings } from '@/lib/settings';
import { toolbarPopoverPosition } from '@/lib/toolbar-scroll';
import { cn } from '@/lib/utils';

type PageNumberInputProps = {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  className?: string;
  testId: string;
  label: string;
  autoFocus?: boolean;
  onKeyDown?: (event: ReactKeyboardEvent<HTMLInputElement>) => void;
};

const KEYPAD_WIDTH = 224;

export function PageNumberInput({
  value, onChange, onBlur, className, testId, label, autoFocus, onKeyDown,
}: PageNumberInputProps) {
  const { t } = useSettings();
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const [position, setPosition] = useState({ top: -1000, left: 8 });

  const updatePosition = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const panel = panelRef.current;
    const next = toolbarPopoverPosition({
      anchor: rect,
      panelWidth: panel?.offsetWidth ?? KEYPAD_WIDTH,
      panelHeight: panel?.offsetHeight ?? 284,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      preferredSide: rect.top > window.innerHeight / 2 ? 'top' : 'bottom',
      gap: 8,
      margin: 8,
    });
    setPosition(next);
  }, []);

  useEffect(() => {
    if (!open) return;
    setPortalHost(document.fullscreenElement instanceof HTMLElement
      ? document.fullscreenElement
      : document.body);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !portalHost) return;
    updatePosition();
    const panel = panelRef.current;
    const resizeObserver = typeof ResizeObserver === 'undefined' || !panel
      ? null
      : new ResizeObserver(updatePosition);
    if (panel) resizeObserver?.observe(panel);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, portalHost, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node
        && (inputRef.current?.contains(target) || panelRef.current?.contains(target))) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onOutsidePointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onOutsidePointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const openKeypad = () => {
    updatePosition();
    setOpen(true);
  };

  const changeSelection = (insert: string, removeSelection = false) => {
    const input = inputRef.current;
    if (!input) return;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? start;
    let next: string;
    let caret: number;
    if (removeSelection) {
      if (start !== end) {
        next = value.slice(0, start) + value.slice(end);
        caret = start;
      } else if (start > 0) {
        next = value.slice(0, start - 1) + value.slice(end);
        caret = start - 1;
      } else return;
    } else {
      next = value.slice(0, start) + insert + value.slice(end);
      caret = start + insert.length;
    }
    onChange(next);
    requestAnimationFrame(() => {
      if (document.activeElement === input) input.setSelectionRange(caret, caret);
    });
  };

  const submitPage = () => {
    const input = inputRef.current;
    if (!input || !value.trim() || Number(value) < 1) return;
    input.form?.requestSubmit();
    setOpen(false);
  };

  const keyButton = (key: string, accessibleLabel: string, action: () => void, extraClass = '') => (
    <button key={key} type="button" aria-label={accessibleLabel}
      onPointerDown={(event) => event.preventDefault()}
      onClick={action}
      className={cn('grid h-10 min-w-0 place-items-center rounded-lg border border-border/80 bg-background text-base font-semibold text-foreground shadow-sm active:scale-[.98] hover:bg-secondary', extraClass)}>
      {key}
    </button>
  );

  return (
    <>
      <input
        ref={inputRef}
        data-testid={testId}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        inputMode="none"
        autoFocus={autoFocus}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/[^0-9]/g, ''))}
        onFocus={(event) => { event.currentTarget.select(); openKeypad(); }}
        onPointerDown={(event) => {
          if (event.pointerType === 'pen') event.currentTarget.focus({ preventScroll: true });
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          setOpen(false);
          onBlur?.();
        }}
        className={className}
      />
      {open && portalHost && createPortal(
        <div ref={panelRef} data-testid="page-number-keypad" role="dialog"
          aria-label={t('لوحة أرقام الانتقال إلى الصفحة', 'Page number keypad')}
          dir="rtl"
          className="fixed z-[120] w-[224px] rounded-xl border border-border bg-card p-2.5 text-card-foreground shadow-xl"
          style={{ top: position.top, left: position.left }}>
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-border/70 pb-2">
            <span className="text-xs font-semibold">{t('اكتب رقم الصفحة', 'Enter a page number')}</span>
            <button type="button" aria-label={t('إغلاق لوحة الأرقام', 'Close number keypad')}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => { setOpen(false); inputRef.current?.blur(); }}
              className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-secondary">
              <X className="size-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) =>
              keyButton(digit, digit, () => changeSelection(digit)))}
            {keyButton(t('مسح', 'Clear'), t('مسح الرقم', 'Clear number'), () => onChange(''), 'text-xs')}
            {keyButton('0', '0', () => changeSelection('0'))}
            {keyButton('⌫', t('حذف آخر رقم', 'Delete last digit'), () => changeSelection('', true))}
          </div>
          <button type="button" data-testid="button-page-number-keypad-submit"
            onPointerDown={(event) => event.preventDefault()}
            onClick={submitPage}
            disabled={!value.trim() || Number(value) < 1}
            className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45">
            {t('انتقال إلى الصفحة', 'Go to page')}
            <CornerDownLeft className="size-4" />
          </button>
        </div>,
        portalHost,
      )}
    </>
  );
}
