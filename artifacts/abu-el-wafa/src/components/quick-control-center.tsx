import { Calculator, EyeOff, ZoomIn, Keyboard, MousePointer2, PenLine, Settings2, SlidersHorizontal } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { type ScrollPreset } from '@/lib/scroll-settings';
import { cn } from '@/lib/utils';
import { useMagnifier } from '@/lib/magnifier';

export interface QuickControlCenterProps {
  triggerTestId?: string;
  inputMode: 'scroll' | 'write';
  onInputMode: (mode: 'scroll' | 'write') => void;
  scrollPreset: ScrollPreset;
  onScrollPreset: (preset: ScrollPreset) => void;
  penSize: number;
  onPenSize: (size: number) => void;
  toolbarOpacity: number;
  onToolbarOpacity: (opacity: number) => void;
  calculatorVisible: boolean;
  onToggleCalculator: () => void;
  laserVisible: boolean;
  onToggleLaser: () => void;
  onOpenSettings: (section: string) => void;
  showInputMode?: boolean;
  showCalculator?: boolean;
  studentMode?: boolean;
  onToggleStudentMode?: () => void;
}

const buttonClass = 'min-h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors';

export function QuickControlCenter({
  triggerTestId = 'button-quick-control-center',
  inputMode, onInputMode, scrollPreset, onScrollPreset, penSize, onPenSize,
  toolbarOpacity, onToolbarOpacity, calculatorVisible, onToggleCalculator,
  laserVisible, onToggleLaser, onOpenSettings, showInputMode = true, showCalculator = true,
  studentMode = false, onToggleStudentMode,
}: QuickControlCenterProps) {
  const [magnifier, toggleMagnifier] = useMagnifier();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" data-testid={triggerTestId} aria-label="مركز التحكم السريع" title="مركز التحكم السريع"
          className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-background/70 text-muted-foreground backdrop-blur-md hover:bg-secondary hover:text-foreground">
          <SlidersHorizontal className="size-4" />
        </button>
      </PopoverTrigger>
      <ToolSettingsPanel asChild variant="popover">
      <PopoverContent data-testid="quick-control-center" dir="rtl" align="end" sideOffset={8}
        className="z-[80] w-[min(22rem,calc(100vw-24px))] border-border bg-popover shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">مركز التحكم السريع</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">تغييرات مباشرة أثناء الشرح</p>
          </div>
          <SlidersHorizontal className="size-4 text-[hsl(var(--gold))]" />
        </div>

        {showInputMode && (
          <section className="space-y-2 border-t border-border py-3">
            <h3 className="text-xs font-medium">وضع الإدخال</h3>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'scroll', label: 'SCROLL · تمرير' },
                { id: 'write', label: 'WRITE · كتابة' },
              ] as const).map((item) => (
                <button type="button" key={item.id} data-testid={`quick-input-mode-${item.id}`} aria-pressed={inputMode === item.id}
                  onClick={() => onInputMode(item.id)}
                  className={cn(buttonClass, inputMode === item.id ? 'border-[hsl(var(--gold))] bg-[hsl(var(--petrol)/.18)] text-foreground' : 'border-border text-muted-foreground hover:bg-secondary')}>
                  {item.label}
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-2 border-t border-border py-3">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="quick-scroll-preset" className="text-xs font-medium">سرعة التمرير</label>
            <select id="quick-scroll-preset" data-testid="quick-scroll-preset" value={scrollPreset} onChange={(event) => onScrollPreset(event.target.value as ScrollPreset)}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs">
              <option value="slow">بطيء</option><option value="normal">عادي</option><option value="fast">سريع</option><option value="turbo">توربو</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="quick-pen-size" className="text-xs font-medium">سماكة القلم</label>
            <input id="quick-pen-size" data-testid="quick-pen-size" type="range" min="0" max="3" step="1" value={penSize} onChange={(event) => onPenSize(Number(event.target.value))} className="w-28 accent-[hsl(var(--petrol))]" />
            <span className="font-mono-num text-[10px] text-muted-foreground">{penSize + 1}/4</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="quick-toolbar-opacity" className="text-xs font-medium">شفافية الشريط</label>
            <input id="quick-toolbar-opacity" data-testid="quick-toolbar-opacity" type="range" min="10" max="100" step="5" value={toolbarOpacity} onChange={(event) => onToolbarOpacity(Number(event.target.value))} className="w-28 accent-[hsl(var(--petrol))]" />
            <span className="font-mono-num text-[10px] text-muted-foreground">{toolbarOpacity}%</span>
          </div>
        </section>

        <section className={cn('grid gap-2 border-t border-border py-3', showCalculator ? 'grid-cols-2' : 'grid-cols-1')}>
          {showCalculator && (
            <button type="button" data-testid="quick-toggle-calculator" aria-pressed={calculatorVisible} onClick={onToggleCalculator}
              className={cn(buttonClass, calculatorVisible ? 'border-[hsl(var(--gold))] text-[hsl(var(--gold))]' : 'border-border text-muted-foreground hover:bg-secondary')}>
              <Calculator className="me-1.5 inline size-3.5" />{calculatorVisible ? 'إخفاء الحاسبة' : 'إظهار الحاسبة'}
            </button>
          )}
          {onToggleStudentMode && (
            <button type="button" data-testid="quick-toggle-student-mode" aria-pressed={studentMode} onClick={onToggleStudentMode}
              className={cn(buttonClass, studentMode ? 'border-[hsl(var(--gold))] text-[hsl(var(--gold))]' : 'border-border text-muted-foreground hover:bg-secondary')}>
              <EyeOff className="me-1.5 inline size-3.5" />{studentMode ? 'إنهاء وضع الطالب' : 'وضع الطالب'}
            </button>
          )}
          <button type="button" data-testid="quick-toggle-magnifier" aria-pressed={magnifier.enabled} onClick={toggleMagnifier}
            className={cn(buttonClass, magnifier.enabled ? 'border-[hsl(var(--gold))] text-[hsl(var(--gold))]' : 'border-border text-muted-foreground hover:bg-secondary')}>
            <ZoomIn className="me-1.5 inline size-3.5" />{magnifier.enabled ? 'إيقاف العدسة' : 'عدسة مكبّرة'}
          </button>
          <button type="button" data-testid="quick-toggle-laser" aria-pressed={laserVisible} onClick={onToggleLaser}
            className={cn(buttonClass, laserVisible ? 'border-[hsl(var(--gold))] text-[hsl(var(--gold))]' : 'border-border text-muted-foreground hover:bg-secondary')}>
            <MousePointer2 className="me-1.5 inline size-3.5" />{laserVisible ? 'إخفاء الليزر' : 'إظهار الليزر'}
          </button>
        </section>

        <section className="grid grid-cols-2 gap-2 border-t border-border pt-3">
          <button type="button" onClick={() => onOpenSettings('tact')} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-secondary px-2 text-xs hover:bg-secondary/75">
            <PenLine className="size-3.5" />إعدادات القلم
          </button>
          <button type="button" onClick={() => onOpenSettings('shortcuts')} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-secondary px-2 text-xs hover:bg-secondary/75">
            <Keyboard className="size-3.5" />الاختصارات
          </button>
          <button type="button" data-testid="quick-open-settings-center" onClick={() => onOpenSettings('general')} className="col-span-2 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-border px-2 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">
            <Settings2 className="size-3.5" />كل إعدادات التطبيق
          </button>
        </section>
      </PopoverContent>
      </ToolSettingsPanel>
    </Popover>
  );
}
