import { FileCog, FileText, PanelTop, Settings2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export interface WorkspaceSettingsMenuProps {
  triggerTestId: string;
  pageSettingsTestId: string;
  triggerLabel: string;
  pageSettingsLabel: string;
  appSettingsLabel: string;
  toolbarSettingsLabel: string;
  onPageSettings: () => void;
  onAppSettings: () => void;
  onToolbarSettings: () => void;
}

export function WorkspaceSettingsMenu({
  triggerTestId,
  pageSettingsTestId,
  triggerLabel,
  pageSettingsLabel,
  appSettingsLabel,
  toolbarSettingsLabel,
  onPageSettings,
  onAppSettings,
  onToolbarSettings,
}: WorkspaceSettingsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid={triggerTestId}
          aria-label={triggerLabel}
          title={triggerLabel}
          className="grid size-9 shrink-0 place-items-center rounded-lg border border-[hsl(var(--gold)/0.35)] bg-[hsl(var(--gold)/0.08)] text-[hsl(var(--gold))] transition-colors hover:bg-[hsl(var(--gold)/0.15)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <FileCog className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className="theme-chrome w-64 border-border bg-[hsl(220_38%_10%)] text-foreground"
      >
        <DropdownMenuItem
          data-testid={pageSettingsTestId}
          onSelect={onPageSettings}
          className="min-h-10 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground"
        >
          <FileText aria-hidden="true" className="size-4 text-[hsl(var(--petrol))]" />
          <span>{pageSettingsLabel}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          data-testid="button-open-unified-settings"
          onSelect={onAppSettings}
          className="min-h-10 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground"
        >
          <Settings2 aria-hidden="true" className="size-4 text-[hsl(var(--gold))]" />
          <span>{appSettingsLabel}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          data-testid="button-customize-main-toolbar"
          onSelect={onToolbarSettings}
          className="min-h-10 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground"
        >
          <PanelTop aria-hidden="true" className="size-4 text-primary" />
          <span>{toolbarSettingsLabel}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
