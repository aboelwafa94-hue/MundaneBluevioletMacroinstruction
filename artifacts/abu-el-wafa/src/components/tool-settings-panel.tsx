import { forwardRef, type ComponentPropsWithoutRef, type ElementType, type WheelEvent, type TouchEvent, type PointerEvent } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/lib/utils';

export type ToolSettingsPanelVariant = 'dialog' | 'popover' | 'floating' | 'body';

type Props = ComponentPropsWithoutRef<'div'> & {
  asChild?: boolean;
  variant?: ToolSettingsPanelVariant;
};

function stopScrollEscape<T extends WheelEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>>(event: T, handler?: (event: T) => void) {
  handler?.(event);
  if (!event.defaultPrevented) event.stopPropagation();
}

function stopPointerEscape(event: PointerEvent<HTMLDivElement>, handler?: (event: PointerEvent<HTMLDivElement>) => void) {
  handler?.(event);
  if (!event.defaultPrevented) event.stopPropagation();
}

export const ToolSettingsPanel = forwardRef<HTMLDivElement, Props>(function ToolSettingsPanel({
  asChild = false,
  variant = 'body',
  className,
  style,
  onWheel,
  onTouchMove,
  onPointerDown,
  ...props
}, ref) {
  const Component: ElementType = asChild ? Slot : 'div';
  return (
    <Component
      {...props}
      ref={ref}
      data-universal-settings-panel={variant}
      className={cn('tool-settings-panel', className)}
      style={{
        ...style,
        boxSizing: 'border-box',
        minWidth: 0,
        maxWidth: 'min(100%, calc(100vw - 16px))',
        overflowX: 'hidden',
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        touchAction: 'pan-y',
      }}
      onWheel={(event: WheelEvent<HTMLDivElement>) => stopScrollEscape(event, onWheel)}
      onTouchMove={(event: TouchEvent<HTMLDivElement>) => stopScrollEscape(event, onTouchMove)}
      onPointerDown={(event: PointerEvent<HTMLDivElement>) => stopPointerEscape(event, onPointerDown)}
    />
  );
});

ToolSettingsPanel.displayName = 'ToolSettingsPanel';
