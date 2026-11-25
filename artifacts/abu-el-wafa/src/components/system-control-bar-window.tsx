import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { ChevronLeft, ChevronRight, Clock3, Home, Minimize2, Monitor, PanelsTopLeft, Repeat2 } from 'lucide-react';
import {
  readSystemControlBarSettings, saveSystemControlBarSettings, systemControlBarWindowSize,
  SYSTEM_CONTROL_BAR_KEY, type SystemControlBarSettings,
} from '@/lib/system-control-bar';

type DragStart = { pointerX: number; pointerY: number; windowX: number; windowY: number };

export function SystemControlBarWindow() {
  const [settings, setSettings] = useState(readSystemControlBarSettings);
  const [expanded, setExpanded] = useState(false);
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
    const dimensions = systemControlBarWindowSize(next, open);
    const bounds = {
      width: Math.max(1, window.screen.availWidth),
      height: Math.max(1, window.screen.availHeight),
    };
    let x = position.x;
    let y = position.y;
    if (next.x === null || next.y === null) {
      x = next.edge === 'left' ? 8 : Math.max(0, bounds.width - dimensions.width - 8);
      y = Math.max(8, Math.round((bounds.height - dimensions.height) / 2));
    }
    x = Math.max(0, Math.min(Math.max(0, bounds.width - dimensions.width), x));
    y = Math.max(0, Math.min(Math.max(0, bounds.height - dimensions.height), y));
    latestPosition.current = { x, y };
    setScreenPosition({ x, y });
    return invoke('system_bar_set_layout', {
      x, y, ...dimensions, alwaysOnTop: next.alwaysOnTop,
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.systemControlBar = 'true';
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.body.style.margin = '0';
    const next = readSystemControlBarSettings();
    setSettings(next);
    const initial = {
      x: next.x ?? (next.edge === 'left' ? 8 : Math.max(0, window.screen.availWidth - systemControlBarWindowSize(next, false).width - 8)),
      y: next.y ?? Math.max(8, Math.round((window.screen.availHeight - systemControlBarWindowSize(next, false).height) / 2)),
    };
    latestPosition.current = initial;
    setScreenPosition(initial);
    void layoutFor(next, false, initial).catch((error) => console.error('Could not configure System Control Bar', error));

    const onStorage = (event: StorageEvent) => {
      if (event.key !== SYSTEM_CONTROL_BAR_KEY) return;
      const updated = readSystemControlBarSettings();
      setSettings(updated);
      void layoutFor(updated, expanded).catch((error) => console.error('Could not update System Control Bar', error));
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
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

  const action = (value: string) => {
    void invoke('system_bar_action', { action: value }).catch((error) => console.error(`System action failed: ${value}`, error));
    if (settings.autoHide) setExpanded(false);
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
    const dimensions = systemControlBarWindowSize(settings, expanded);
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

  const buttons = [
    { action: 'desktop', label: text('سطح المكتب', 'Desktop'), Icon: Monitor },
    { action: 'start-menu', label: text('قائمة ابدأ', 'Start Menu'), Icon: Home },
    { action: 'recent-apps', label: text('التطبيقات الأخيرة', 'Recent Apps'), Icon: Clock3 },
    { action: 'switch-app', label: text('تبديل التطبيق', 'Switch App'), Icon: Repeat2 },
    { action: 'minimize', label: text('تصغير مساحة العمل', 'Minimize workspace'), Icon: Minimize2 },
    { action: 'restore', label: text('استعادة مساحة العمل', 'Restore workspace'), Icon: PanelsTopLeft },
  ];
  const dimensions = systemControlBarWindowSize(settings, expanded);

  return (
    <main data-testid="system-control-bar-window" data-screen-x={screenPosition.x} data-screen-y={screenPosition.y}
      dir={isEnglish ? 'ltr' : 'rtl'}
      className="flex h-full w-full items-start justify-start bg-transparent p-2"
      style={{ width: dimensions.width, height: dimensions.height }}>
      <section className="w-full overflow-hidden rounded-2xl border border-white/20 shadow-xl backdrop-blur-md"
        style={{ backgroundColor: `rgba(18, 29, 40, ${settings.opacity / 100})` }}>
        {expanded && (
          <button type="button" aria-label={text('اسحب لتحريك شريط النظام', 'Drag to move system bar')}
            title={settings.draggable ? text('اسحب لتحريك الشريط', 'Drag to move the bar') : text('السحب معطل من الإعدادات', 'Dragging is disabled in settings')}
            onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag}
            className="flex h-9 w-full touch-none items-center justify-center border-b border-white/10 text-[10px] font-medium text-white/70">
            <span className="me-2 h-1 w-8 rounded-full bg-white/45" />
            {text('شريط النظام', 'System controls')}
          </button>
        )}
        <button type="button" data-testid="button-system-bar-toggle" aria-expanded={expanded}
          aria-label={expanded ? text('طي شريط النظام', 'Collapse system controls') : text('فتح شريط النظام', 'Open system controls')}
          title={expanded ? text('طي', 'Collapse') : text('فتح', 'Open')}
          onClick={toggleExpanded}
          className="grid w-full place-items-center text-white transition-colors hover:bg-white/10"
          style={{ height: settings.size }}>
          {expanded
            ? settings.edge === 'left' ? <ChevronLeft size={settings.size * 0.42} /> : <ChevronRight size={settings.size * 0.42} />
            : settings.edge === 'left' ? <ChevronRight size={settings.size * 0.42} /> : <ChevronLeft size={settings.size * 0.42} />}
        </button>
        {expanded && <div className="space-y-1 px-1.5 pb-1.5">
          {buttons.map(({ action: actionId, label, Icon }) => (
            <button key={actionId} type="button" data-testid={`button-system-bar-${actionId}`}
              aria-label={label} title={label} onClick={() => action(actionId)}
              className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-start text-[11px] font-medium text-white/95 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
              <Icon aria-hidden="true" size={Math.max(16, settings.size * 0.32)} className="shrink-0" />
              <span className="min-w-0 truncate">{label}</span>
            </button>
          ))}
        </div>}
      </section>
    </main>
  );
}
