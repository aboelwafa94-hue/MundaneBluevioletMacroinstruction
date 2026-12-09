import { Maximize2, Minimize2 } from 'lucide-react';

interface FullscreenToggleButtonProps {
  isFullscreen: boolean;
  onToggle: () => void | Promise<void>;
  enterLabel: string;
  exitLabel: string;
  testId: string;
}

export function FullscreenToggleButton({
  isFullscreen,
  onToggle,
  enterLabel,
  exitLabel,
  testId,
}: FullscreenToggleButtonProps) {
  const label = isFullscreen ? exitLabel : enterLabel;
  const Icon = isFullscreen ? Minimize2 : Maximize2;
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      aria-pressed={isFullscreen}
      title={label}
      onClick={() => void onToggle()}
      className="flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon aria-hidden="true" className="size-4" />
      <span>{label}</span>
    </button>
  );
}
