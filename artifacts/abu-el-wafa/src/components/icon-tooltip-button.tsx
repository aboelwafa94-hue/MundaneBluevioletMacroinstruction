import type { ButtonHTMLAttributes, ReactNode } from 'react';

/** Icon-only button whose label shows as a tooltip on hover or keyboard focus. */
export function IconTooltipButton({ label, children, side = 'top', className = '', ...rest }: {
  label: string; children: ReactNode; side?: 'top' | 'bottom' | 'start' | 'end';
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'title'>) {
  const place = side === 'top' ? 'bottom-full mb-1.5 left-1/2 -translate-x-1/2'
    : side === 'bottom' ? 'top-full mt-1.5 left-1/2 -translate-x-1/2'
      : side === 'start' ? 'right-full mr-1.5 top-1/2 -translate-y-1/2'
        : 'left-full ml-1.5 top-1/2 -translate-y-1/2';
  return (
    <span className="group/tip relative inline-flex">
      <button type="button" aria-label={label} className={className} {...rest}>{children}</button>
      <span role="tooltip" data-testid="icon-tooltip"
        className={`pointer-events-none absolute z-[60] whitespace-nowrap rounded-md bg-slate-950/95 px-2 py-1 text-[11px] text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 ${place}`}>
        {label}
      </span>
    </span>
  );
}
