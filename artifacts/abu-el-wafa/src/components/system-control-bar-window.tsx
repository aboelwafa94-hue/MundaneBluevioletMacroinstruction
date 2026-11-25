import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import {
  ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock3, Eraser, Eye, EyeOff, FileDown, Grip,
  Highlighter, Home, MousePointer2, Minimize2, Monitor, PanelsTopLeft, Pen, Pencil,
  Redo2, Repeat2, Save, Undo2, X,
} from 'lucide-react';
import {
  constrainSystemControlBarWindowSize, readSystemControlBarSettings, saveSystemControlBarSettings,
  systemControlBarStartingPosition, systemControlBarWindowSize, SYSTEM_CONTROL_BAR_ACTIONS, SYSTEM_CONTROL_BAR_KEY,
  type SystemControlBarAction, type SystemControlBarSettings,
} from '@/lib/system-control-bar';
import {
  desktopOverlaySettingsForBrush, desktopOverlaySettingsForTool,
  readDesktopOverlayStatus, readDesktopOverlayToolSettings, writeDesktopOverlayToolSettings,
  DESKTOP_OVERLAY_TOOL_KEY, type DesktopOverlayStatus, type DesktopOverlayToolSettings,
} from '@/lib/desktop-drawing-overlay';

type DragStart = { pointerX: number; pointerY: number; windowX: number; windowY: number };

export function SystemControlBarWindow() {
  const [settings, setSettings] = useState(readSystemControlBarSettings);
  const [expanded, setExpanded] = useState(false);
  const [overlayControlsExpanded, setOverlayControlsExpanded] = useState(false);
  const [overlayStatus, setOverlayStatus] = useState<DesktopOverlayStatus>(() => readDesktopOverlayStatus());
  const [overlayTool, setOverlayTool] = useState<DesktopOverlayToolSettings>(() => readDesktopOverlayToolSettings());
  const [overlayFeedback, setOverlayFeedback] = useState('');
  const [screenPosition, setScreenPosition] = useState({ x: 8, y: 220 });
  const dragStart = useRef<DragStart | null>(null);
  const latestPosition = useRef(screenPosition);
  const hideTimer = useRef<number | null>(null);
  const isEnglish = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem('aew:settings') ?? '{}');
      return saved?.english === true || saved?.language === 'en';
    } catch { return false; }
  })();
  const text = (ar: string, en: string) => isEnglish ? en : ar;

  const layoutFor = useCallback((next: SystemControlBarSettings, open: boolean, position = latestPosition.current) => {
    const bounds = {
      width: Math.max(1, window.screen.availWidth),
      height: Math.max(1, window.screen.availHeight),
    };
    const dimensions = constrainSystemControlBarWindowSize(
      systemControlBarWindowSize(next, open, overlayControlsExpanded), bounds.width, bounds.height,
    );
    const startingPosition = systemControlBarStartingPosition(next, bounds.width, bounds.height, dimensions);
    let x = position.x;
    let y = position.y;
    if (next.x === null || next.y === null) {
      x = startingPosition.x;
      y = startingPosition.y;
    }
    x = Math.max(0, Math.min(Math.max(0, bounds.width - dimensions.width), x));
    y = Math.max(0, Math.min(Math.max(0, bounds.height - dimensions.height), y));
    latestPosition.current = { x, y };
    setScreenPosition({ x, y });
    return invoke('system_bar_set_layout', {
      x, y, ...dimensions, alwaysOnTop: next.alwaysOnTop,
    });
  }, [overlayControlsExpanded]);

  useEffect(() => {
    document.documentElement.dataset.systemControlBar = 'true';
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.body.style.margin = '0';
    const next = readSystemControlBarSettings();
    setSettings(next);
    const initial = systemControlBarStartingPosition(next, window.screen.availWidth, window.screen.availHeight);
    latestPosition.current = initial;
    setScreenPosition(initial);
    void layoutFor(next, false, initial).catch((error) => console.error('Could not configure System Control Bar', error));

    const onStorage = (event: StorageEvent) => {
      if (event.key === SYSTEM_CONTROL_BAR_KEY) {
        const updated = readSystemControlBarSettings();
        setSettings(updated);
        void layoutFor(updated, expanded).catch((error) => console.error('Could not update System Control Bar', error));
      }
      if (event.key === DESKTOP_OVERLAY_TOOL_KEY) setOverlayTool(readDesktopOverlayToolSettings());
    };
    window.addEventListener('storage', onStorage);
    let cancelled = false;
    let unlistenState: (() => void) | null = null;
    let unlistenFeedback: (() => void) | null = null;
    void invoke<DesktopOverlayStatus>('desktop_overlay_get_status').then(setOverlayStatus).catch(() => undefined);
    void listen<DesktopOverlayStatus>('desktop-overlay-state', (event) => setOverlayStatus(event.payload))
      .then((unlisten) => { if (cancelled) unlisten(); else unlistenState = unlisten; })
      .catch(() => undefined);
    void listen<{ message?: string }>('desktop-overlay-feedback', (event) => {
      setOverlayFeedback(event.payload.message ?? 'تعذر تنفيذ العملية.');
      window.setTimeout(() => setOverlayFeedback(''), 4500);
    }).then((unlisten) => { if (cancelled) unlisten(); else unlistenFeedback = unlisten; })
      .catch(() => undefined);
    return () => {
      window.removeEventListener('storage', onStorage);
      cancelled = true;
      unlistenState?.();
      unlistenFeedback?.();
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
      delete document.documentElement.dataset.systemControlBar;
      document.documentElement.style.background = '';
      document.body.style.background = '';
      document.body.style.margin = '';
    };
  }, [expanded, layoutFor]);

  useEffect(() => {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    if (expanded && settings.autoHide) {
      hideTimer.current = window.setTimeout(() => setExpanded(false), 6500);
    }
    return () => {
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    };
  }, [expanded, settings.autoHide]);

  useEffect(() => {
    void layoutFor(settings, expanded).catch((error) => console.error('Could not resize System Control Bar', error));
  }, [expanded, layoutFor, settings.size, settings.alwaysOnTop, settings.edge]);

  const action = (value: SystemControlBarAction) => {
    if (value === 'desktop-overlay') {
      if (overlayStatus.open) {
        setOverlayControlsExpanded(false);
        void overlayAction('overlay-close');
      } else {
        setOverlayControlsExpanded(true);
        void overlayAction('overlay-open');
      }
    } else {
      void invoke('system_bar_action', { action: value }).catch((error) => console.error(`System action failed: ${value}`, error));
    }
    if (settings.autoHide) setExpanded(false);
  };

  const overlayAction = async (value: string) => {
    try {
      await invoke('system_bar_action', { action: value });
      setOverlayStatus(await invoke<DesktopOverlayStatus>('desktop_overlay_get_status'));
    } catch (error) {
      setOverlayFeedback(error instanceof Error ? error.message : String(error));
    }
  };

  const updateOverlayTool = (patch: Partial<DesktopOverlayToolSettings>) => {
    const next = writeDesktopOverlayToolSettings({ ...overlayTool, ...patch });
    setOverlayTool(next);
    void emit('desktop-overlay-tool-settings', next).catch((error) => console.error('Could not update overlay tools', error));
  };
  const selectOverlayToolSettings = (next: DesktopOverlayToolSettings) => {
    const saved = writeDesktopOverlayToolSettings(next);
    setOverlayTool(saved);
    void emit('desktop-overlay-tool-settings', saved).catch((error) => console.error('Could not update overlay tools', error));
  };

  const beginDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!settings.draggable || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = {
      pointerX: event.screenX,
      pointerY: event.screenY,
      windowX: latestPosition.current.x,
      windowY: latestPosition.current.y,
    };
  };

  const moveDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = dragStart.current;
    if (!start) return;
    const dimensions = constrainSystemControlBarWindowSize(
      systemControlBarWindowSize(settings, expanded, overlayControlsExpanded),
      window.screen.availWidth, window.screen.availHeight,
    );
    const x = Math.max(0, Math.min(window.screen.availWidth - dimensions.width, start.windowX + event.screenX - start.pointerX));
    const y = Math.max(0, Math.min(window.screen.availHeight - dimensions.height, start.windowY + event.screenY - start.pointerY));
    latestPosition.current = { x, y };
    setScreenPosition({ x, y });
    void invoke('system_bar_move', { x, y }).catch((error) => console.error('Could not move System Control Bar', error));
  };

  const finishDrag = () => {
    dragStart.current = null;
    setSettings(saveSystemControlBarSettings({ ...readSystemControlBarSettings(), ...latestPosition.current }));
  };

  const toggleExpanded = () => {
    setExpanded((value) => !value);
  };

  const actionIcons: Record<SystemControlBarAction, typeof Monitor> = {
    desktop: Monitor,
    'start-menu': Home,
    'recent-apps': Clock3,
    'switch-app': Repeat2,
    minimize: Minimize2,
    restore: PanelsTopLeft,
    'desktop-overlay': Monitor,
  };
  const buttons = settings.actions.flatMap((actionId) => {
    const actionInfo = SYSTEM_CONTROL_BAR_ACTIONS.find(({ id }) => id === actionId);
    return actionInfo ? [{
      action: actionId,
      label: actionId === 'desktop-overlay'
        ? overlayStatus.open ? text('إيقاف طبقة الرسم', 'Stop desktop overlay') : text('تشغيل طبقة الرسم', 'Start desktop overlay')
        : text(actionInfo.labelAr, actionInfo.labelEn),
      Icon: actionIcons[actionId],
    }] : [];
  });
  const overlayTools = [
    { tool: 'pen' as const, label: text('قلم حبر', 'Ink pen'), Icon: Pen },
    { tool: 'pencil' as const, label: text('قلم رصاص', 'Pencil'), Icon: Pencil },
    { tool: 'highlight' as const, label: text('هايلايتر', 'Highlighter'), Icon: Highlighter },
    { tool: 'eraser' as const, label: text('ممحاة', 'Eraser'), Icon: Eraser },
    { tool: 'select' as const, label: text('تحديد', 'Select'), Icon: MousePointer2 },
  ];
  const horizontal = settings.edge === 'top' || settings.edge === 'bottom';
  const ToggleIcon = horizontal
    ? expanded
      ? settings.edge === 'top' ? ChevronUp : ChevronDown
      : settings.edge === 'top' ? ChevronDown : ChevronUp
    : expanded
      ? settings.edge === 'left' ? ChevronLeft : ChevronRight
      : settings.edge === 'left' ? ChevronRight : ChevronLeft;
  const dimensions = constrainSystemControlBarWindowSize(
    systemControlBarWindowSize(settings, expanded, overlayControlsExpanded),
    window.screen.availWidth, window.screen.availHeight,
  );

  return (
    <main data-testid="system-control-bar-window" data-screen-x={screenPosition.x} data-screen-y={screenPosition.y}
      dir={isEnglish ? 'ltr' : 'rtl'}
      className={`flex h-full w-full items-stretch justify-start gap-1 bg-transparent p-2 ${horizontal ? 'flex-row' : 'flex-col'}`}
      style={{ width: dimensions.width, height: dimensions.height }}>
      <button type="button" data-testid="button-system-bar-drag-handle"
        aria-label={text('اسحب لتحريك شريط النظام', 'Drag to move system bar')}
        title={settings.draggable ? text('اسحب لتحريك الشريط بحرية', 'Drag to move the bar freely') : text('السحب معطل من الإعدادات', 'Dragging is disabled in settings')}
        onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag}
        className={`flex shrink-0 touch-none items-center justify-center rounded-lg text-white/70 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${settings.draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-not-allowed'} ${horizontal ? 'h-full w-11' : 'h-11 w-full'}`}>
        <Grip size={18} aria-hidden="true" />
        <span className="sr-only">{text('مقبض تحريك شريط النظام', 'System bar drag handle')}</span>
      </button>
      <section className={`min-h-0 overflow-hidden rounded-2xl border border-white/20 shadow-xl backdrop-blur-md ${horizontal ? 'flex min-w-0 flex-1 flex-row items-start' : 'flex w-full flex-1 flex-col'}`}
        style={{ backgroundColor: `rgba(18, 29, 40, ${settings.opacity / 100})` }}>
        <button type="button" data-testid="button-system-bar-toggle" aria-expanded={expanded}
          aria-label={expanded ? text('طي شريط النظام', 'Collapse system controls') : text('فتح شريط النظام', 'Open system controls')}
          title={expanded ? text('طي', 'Collapse') : text('فتح', 'Open')}
          onClick={toggleExpanded}
          className="grid place-items-center text-white transition-colors hover:bg-white/10"
          style={{ width: horizontal ? settings.size : '100%', height: settings.size }}>
          <ToggleIcon size={settings.size * 0.42} />
        </button>
        {expanded && <div className={`min-h-0 overflow-y-auto px-1.5 pb-1.5 ${horizontal ? 'min-w-0 flex-1 max-h-[calc(100vh-64px)]' : 'flex-1 max-h-[calc(100vh-64px)]'}`}>
          <div className={horizontal ? 'grid grid-cols-6 gap-1' : 'space-y-1'}>
          {buttons.map(({ action: actionId, label, Icon }) => (
            <button key={actionId} type="button" data-testid={`button-system-bar-${actionId}`}
              aria-label={label} title={label}
              aria-pressed={actionId === 'desktop-overlay' ? overlayStatus.open : undefined}
              onClick={() => action(actionId)}
              className={`flex min-h-11 rounded-lg text-[11px] font-medium text-white/95 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${horizontal ? 'min-w-0 flex-col items-center justify-center gap-1 px-1 text-center' : 'w-full items-center gap-2 px-2 text-start'}`}>
              <Icon aria-hidden="true" size={Math.max(16, settings.size * 0.32)} className="shrink-0" />
              <span className={`min-w-0 ${horizontal ? 'max-w-full truncate' : 'truncate'}`}>{label}</span>
            </button>
          ))}
          </div>
          <div className="mt-2 border-t border-white/15 pt-2">
            {!settings.actions.includes('desktop-overlay') && <button type="button" data-testid="button-system-bar-overlay-toggle"
              aria-pressed={overlayStatus.open}
              onClick={() => {
                if (overlayStatus.open) {
                  setOverlayControlsExpanded(false);
                  void overlayAction('overlay-close');
                } else {
                  setOverlayControlsExpanded(true);
                  void overlayAction('overlay-open');
                }
              }}
              className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-start text-[11px] font-semibold text-white transition-colors hover:bg-white/10">
              <Monitor className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{overlayStatus.open
                ? text('إيقاف طبقة الرسم', 'Stop desktop overlay')
                : text('تشغيل طبقة الرسم', 'Start desktop overlay')}</span>
              <span className={`size-2 rounded-full ${overlayStatus.open ? 'bg-emerald-400' : 'bg-white/40'}`} />
            </button>}
            {overlayStatus.open && !overlayStatus.ready && <p role="status" data-testid="overlay-starting"
              className="px-2 py-2 text-[10px] leading-relaxed text-white/65">
              {text('جارٍ تجهيز سطح الرسم…', 'Preparing drawing surfaces…')}
            </p>}
            {overlayStatus.open && overlayStatus.ready && <>
              <button type="button" data-testid="button-system-bar-overlay-controls"
                aria-expanded={overlayControlsExpanded}
                onClick={() => setOverlayControlsExpanded((value) => !value)}
                className="flex min-h-9 w-full items-center justify-between rounded-lg px-2 text-[10px] text-white/70 hover:bg-white/10">
                {text('أدوات الطبقة', 'Overlay tools')}
                <ChevronDown className={`size-3.5 transition-transform ${overlayControlsExpanded ? 'rotate-180' : ''}`} />
              </button>
              {overlayControlsExpanded && <div className="space-y-1 border-t border-white/10 px-1 pt-1">
                <button type="button" data-testid="button-system-bar-overlay-mode"
                  aria-pressed={overlayStatus.mode === 'drawing'}
                  onClick={() => void overlayAction(overlayStatus.mode === 'drawing' ? 'overlay-interact' : 'overlay-draw')}
                  className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-start text-[10px] font-medium text-white hover:bg-white/10">
                  <MousePointer2 className="size-4 shrink-0" />
                  {overlayStatus.mode === 'drawing'
                    ? text('وضع الرسم — اضغط للتفاعل', 'Drawing mode — switch to interaction')
                    : text('وضع التفاعل — اضغط للرسم', 'Interaction mode — switch to drawing')}
                </button>
                <button type="button" data-testid="button-system-bar-overlay-visibility"
                  aria-pressed={overlayStatus.visible}
                  onClick={() => void overlayAction('overlay-hide-show')}
                  className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-start text-[10px] font-medium text-white hover:bg-white/10">
                  {overlayStatus.visible ? <EyeOff className="size-4 shrink-0" /> : <Eye className="size-4 shrink-0" />}
                  {overlayStatus.visible ? text('إخفاء الكتابة مؤقتًا', 'Hide writing temporarily') : text('إظهار الكتابة', 'Show writing')}
                </button>
                <div className="grid grid-cols-5 gap-1" role="group" aria-label={text('أدوات الرسم', 'Drawing tools')}>
                  {overlayTools.map(({ tool, label, Icon }) => (
                    <button key={tool} type="button" data-testid={`button-overlay-tool-${tool}`}
                      aria-label={label} title={label} aria-pressed={overlayTool.tool === tool}
                      onClick={() => selectOverlayToolSettings(desktopOverlaySettingsForTool(overlayTool, tool))}
                      className={`grid min-h-8 place-items-center rounded-md text-white transition-colors hover:bg-white/10 ${overlayTool.tool === tool ? 'bg-white/20 ring-1 ring-white/50' : ''}`}>
                      <Icon className="size-4" aria-hidden="true" />
                    </button>
                  ))}
                </div>
                <label className="flex min-h-9 items-center justify-between gap-2 rounded-lg px-2 text-[10px] text-white/80">
                  {text('رأس القلم', 'Pen type')}
                  <select data-testid="select-overlay-brush" value={overlayTool.brush}
                    onChange={(event) => selectOverlayToolSettings(
                      desktopOverlaySettingsForBrush(overlayTool, event.target.value as DesktopOverlayToolSettings['brush']),
                    )}
                    className="max-w-[95px] rounded border border-white/20 bg-slate-900 px-1.5 py-1 text-[10px] text-white">
                    <option value="pen">{text('قلم حبر', 'Ink')}</option>
                    <option value="fountain">{text('ريشة', 'Fountain')}</option>
                    <option value="felt-tip">{text('رأس لباد', 'Felt tip')}</option>
                    <option value="brush">{text('فرشاة', 'Brush')}</option>
                    <option value="pencil">{text('رصاص HB', 'Pencil HB')}</option>
                    <option value="pencil-2b">{text('رصاص 2B', 'Pencil 2B')}</option>
                    <option value="marker">{text('ماركر', 'Marker')}</option>
                  </select>
                </label>
                <label className="flex min-h-9 items-center justify-between gap-2 rounded-lg px-2 text-[10px] text-white/80">
                  {text('اللون', 'Color')}
                  <input data-testid="input-overlay-color" type="color" value={overlayTool.color}
                    onChange={(event) => updateOverlayTool({ color: event.currentTarget.value })}
                    className="h-7 w-12 cursor-pointer rounded border border-white/20 bg-transparent p-0.5" />
                </label>
                <label className="flex min-h-9 items-center gap-2 rounded-lg px-2 text-[10px] text-white/80">
                  <span className="shrink-0">{text('السمك', 'Size')} · {overlayTool.width}px</span>
                  <input data-testid="range-overlay-width" type="range" min="0.5"
                    max={overlayTool.tool === 'highlight' ? 80 : overlayTool.brush === 'marker' ? 48 : 24}
                    step="0.5" value={overlayTool.width}
                    onChange={(event) => updateOverlayTool({ width: Number(event.target.value) })}
                    className="min-w-0 flex-1 accent-white" />
                </label>
                <div className="grid grid-cols-2 gap-1">
                  <button type="button" data-testid="button-overlay-undo" onClick={() => void overlayAction('overlay-undo')}
                    className="flex min-h-8 items-center justify-center gap-1 rounded-md text-[10px] text-white hover:bg-white/10">
                    <Undo2 className="size-3.5" />{text('تراجع', 'Undo')}
                  </button>
                  <button type="button" data-testid="button-overlay-redo" onClick={() => void overlayAction('overlay-redo')}
                    className="flex min-h-8 items-center justify-center gap-1 rounded-md text-[10px] text-white hover:bg-white/10">
                    <Redo2 className="size-3.5" />{text('إعادة', 'Redo')}
                  </button>
                  <button type="button" data-testid="button-overlay-clear"
                    onClick={() => {
                      if (window.confirm(text('مسح الكتابات على هذه الشاشة؟ يمكن التراجع عن المسح.', 'Clear writing on this display? You can undo the clear.'))) {
                        void overlayAction('overlay-clear');
                      }
                    }}
                    className="flex min-h-8 items-center justify-center gap-1 rounded-md text-[10px] text-red-200 hover:bg-red-500/20">
                    <X className="size-3.5" />{text('مسح الشاشة', 'Clear display')}
                  </button>
                  <button type="button" data-testid="button-overlay-save" onClick={() => void overlayAction('overlay-save')}
                    className="flex min-h-8 items-center justify-center gap-1 rounded-md text-[10px] text-white hover:bg-white/10">
                    <Save className="size-3.5" />{text('حفظ البيانات', 'Save JSON')}
                  </button>
                  <button type="button" data-testid="button-overlay-export" onClick={() => void overlayAction('overlay-export')}
                    className="col-span-2 flex min-h-8 items-center justify-center gap-1 rounded-md text-[10px] text-white hover:bg-white/10">
                    <FileDown className="size-3.5" />{text('تصدير شاشة PNG شفاف', 'Export display PNG')}
                  </button>
                </div>
                {overlayFeedback && <p role="status" data-testid="desktop-overlay-feedback" className="rounded bg-red-500/20 px-2 py-1 text-[10px] leading-relaxed text-red-100">{overlayFeedback}</p>}
              </div>}
            </>}
          </div>
        </div>}
      </section>
    </main>
  );
}
