import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { availableMonitors, currentMonitor, getCurrentWindow } from '@tauri-apps/api/window';
import {
  ChevronLeft, ChevronRight, Clock3, Eraser, Eye, EyeOff, FileDown, ImageDown, MoreHorizontal, Save, Monitor, Minimize2, MousePointer2, PanelsTopLeft, PencilLine,
  Power, Redo2, Repeat2, Undo2,
} from 'lucide-react';
import {
  readSystemControlBarSettings, saveSystemControlBarSettings, SYSTEM_CONTROL_BAR_KEY,
  type SystemControlBarAction, type SystemControlBarSettings,
} from '@/lib/system-control-bar';
import {
  clampSystemBarPosition, constrainSystemBarSize, resolveSystemBarScreenBounds, snapSystemBarToEdge,
  systemBarCompactSize, systemBarMonitorAtPoint, systemBarMonitorBounds,
  type SystemBarDockSide, type SystemBarScreenBounds,
} from '@/lib/system-bar-compact';
import { APP_SETTINGS_KEY, readSystemBarTheme, type SystemBarTheme } from '@/lib/system-bar-theme';
import { readDesktopOverlayStatus, type DesktopOverlayStatus } from '@/lib/desktop-drawing-overlay';

const TUCK_DELAY_MS = 3500;
const BAR_IDLE_COLLAPSE_MS = 8000;
const DRAG_THRESHOLD = 5;

function WindowsLogo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M2 4.4 10.2 3.3v8.1H2zM11.2 3.2 22 1.7v9.7H11.2zM2 12.4h8.2v8.1L2 19.4zM11.2 12.4H22v9.9l-10.8-1.5z" />
    </svg>
  );
}

type BarButton = {
  id: string; label: string; icon: React.ReactNode; onClick: () => void; pressed?: boolean; tone?: 'danger' | 'accent';
};

export function SystemControlBarWindow() {
  const [settings, setSettings] = useState(readSystemControlBarSettings);
  const [expanded, setExpanded] = useState(false);
  const [tucked, setTucked] = useState(false);
  const [dockSide, setDockSide] = useState<SystemBarDockSide>('right');
  const [workspaceMinimized, setWorkspaceMinimized] = useState(false);
  const [overlayStatus, setOverlayStatus] = useState<DesktopOverlayStatus>(() => readDesktopOverlayStatus());
  const [overlayFeedback, setOverlayFeedback] = useState('');
  const [theme, setTheme] = useState<SystemBarTheme>(() => readSystemBarTheme());
  const [menuOpen, setMenuOpen] = useState(false);
  const light = theme === 'light';
  const [screenPosition, setScreenPosition] = useState(() => ({ x: settings.x ?? 8, y: settings.y ?? 220 }));
  const screenPositionRef = useRef(screenPosition);
  screenPositionRef.current = screenPosition;
  const [screenBounds, setScreenBounds] = useState<SystemBarScreenBounds | null>(null);
  const [monitorBoundsList, setMonitorBoundsList] = useState<SystemBarScreenBounds[]>([]);
  const latestY = useRef(screenPosition.y);
  const drag = useRef<{ pointerX: number; pointerY: number; windowX: number; windowY: number; moved: boolean } | null>(null);
  const tuckTimer = useRef<number | null>(null);
  const isEnglish = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem('aew:settings') ?? '{}');
      return saved?.english === true || saved?.language === 'en';
    } catch { return false; }
  })();
  const text = (ar: string, en: string) => isEnglish ? en : ar;
  const overlayActive = overlayStatus.open && overlayStatus.ready;
  const mode: 'bar' | 'logo' | 'tab' = expanded ? 'bar' : tucked ? 'tab' : 'logo';

  const overlayAction = async (value: string) => {
    try {
      await invoke('system_bar_action', { action: value });
      setOverlayStatus(await invoke<DesktopOverlayStatus>('desktop_overlay_get_status'));
    } catch (error) {
      setOverlayFeedback(error instanceof Error ? error.message : String(error));
      window.setTimeout(() => setOverlayFeedback(''), 4500);
    }
  };
  const windowsAction = (id: SystemControlBarAction | string) => {
    void invoke('system_bar_action', { action: id }).catch((error) => {
      console.error(`System action failed: ${id}`, error);
      setOverlayFeedback(error instanceof Error ? error.message : String(error));
      window.setTimeout(() => setOverlayFeedback(''), 4500);
    });
  };

  const buttons: BarButton[] = [];
  const has = (id: SystemControlBarAction) => settings.actions.includes(id);
  if (has('start-menu')) buttons.push({ id: 'start-menu', label: text('قائمة ابدأ', 'Start menu'), icon: <WindowsLogo size={18} />, onClick: () => windowsAction('start-menu') });
  if (has('desktop')) buttons.push({ id: 'desktop', label: text('سطح المكتب', 'Show desktop'), icon: <Monitor size={18} />, onClick: () => windowsAction('desktop') });
  if (has('recent-apps')) buttons.push({ id: 'recent-apps', label: text('التطبيقات الأخيرة', 'Recent apps'), icon: <Clock3 size={18} />, onClick: () => windowsAction('recent-apps') });
  if (has('switch-app')) buttons.push({ id: 'switch-app', label: text('تبديل التطبيق', 'Switch app'), icon: <Repeat2 size={18} />, onClick: () => windowsAction('switch-app') });
  if (!overlayStatus.open) {
    buttons.push({ id: 'desktop-overlay', label: text('تشغيل طبقة الرسم', 'Start drawing overlay'), icon: <PencilLine size={18} />, tone: 'accent', onClick: () => void overlayAction('overlay-open') });
  } else if (overlayActive) {
    buttons.push({
      id: 'overlay-mode', pressed: overlayStatus.mode === 'drawing', tone: 'accent',
      label: overlayStatus.mode === 'drawing' ? text('وضع الرسم: اضغط للتفاعل مع الشاشة', 'Drawing: tap to interact with the desktop') : text('وضع التفاعل: اضغط للرسم', 'Interacting: tap to draw'),
      icon: overlayStatus.mode === 'drawing' ? <PencilLine size={18} /> : <MousePointer2 size={18} />,
      onClick: () => void overlayAction(overlayStatus.mode === 'drawing' ? 'overlay-interact' : 'overlay-draw'),
    });
    buttons.push({
      id: 'overlay-visibility', label: overlayStatus.visible ? text('إخفاء الكتابة مؤقتًا', 'Hide writing temporarily') : text('إظهار الكتابة', 'Show writing'),
      icon: overlayStatus.visible ? <EyeOff size={18} /> : <Eye size={18} />, onClick: () => void overlayAction('overlay-hide-show'),
    });
    buttons.push({ id: 'overlay-undo', label: text('تراجع', 'Undo'), icon: <Undo2 size={18} />, onClick: () => void overlayAction('overlay-undo') });
    buttons.push({ id: 'overlay-redo', label: text('إعادة', 'Redo'), icon: <Redo2 size={18} />, onClick: () => void overlayAction('overlay-redo') });
    buttons.push({
      id: 'overlay-more', label: text('المزيد: حفظ وتصدير', 'More: save and export'), icon: <MoreHorizontal size={18} />, pressed: menuOpen,
      onClick: () => setMenuOpen((value) => !value),
    });
    buttons.push({
      id: 'overlay-clear', label: text('مسح الشاشة', 'Clear display'), icon: <Eraser size={18} />,
      onClick: () => { if (window.confirm(text('مسح الكتابات على هذه الشاشة؟ يمكن التراجع عن المسح.', 'Clear writing on this display? You can undo the clear.'))) void overlayAction('overlay-clear'); },
    });
  }
  if (has('minimize') || has('restore')) {
    buttons.push({
      id: 'workspace-toggle', label: workspaceMinimized ? text('استعادة مساحة العمل', 'Restore workspace') : text('تصغير مساحة العمل', 'Minimize workspace'),
      icon: workspaceMinimized ? <PanelsTopLeft size={18} /> : <Minimize2 size={18} />,
      onClick: () => {
        windowsAction(workspaceMinimized ? 'restore' : 'minimize');
        setWorkspaceMinimized((value) => !value);
      },
    });
  }
  const showStop = overlayStatus.open;
  const showMenu = menuOpen && mode === 'bar' && overlayActive;
  const size = systemBarCompactSize(mode, buttons.length, showStop, showMenu);
  const windowSize = screenBounds ? constrainSystemBarSize(size, screenBounds) : size;

  const layout = useCallback(async (
    side: SystemBarDockSide,
    y: number,
    dims: { width: number; height: number },
    alwaysOnTop: boolean,
    preferredPosition?: { x: number; y: number },
  ) => {
    const [monitors, activeMonitor] = await Promise.all([availableMonitors(), currentMonitor()]);
    const bounds = resolveSystemBarScreenBounds(monitors, activeMonitor, preferredPosition);
    if (!bounds) throw new Error('تعذر تحديد حدود شاشة شريط النظام.');
    const allBounds = monitors.map(systemBarMonitorBounds);
    if (activeMonitor) {
      const activeBounds = systemBarMonitorBounds(activeMonitor);
      if (!allBounds.some((item) => item.x === activeBounds.x && item.y === activeBounds.y
        && item.width === activeBounds.width && item.height === activeBounds.height)) allBounds.push(activeBounds);
    }
    const safeSize = constrainSystemBarSize(dims, bounds);
    const pos = snapSystemBarToEdge(side, y, safeSize, bounds);
    setMonitorBoundsList(allBounds);
    setScreenBounds(bounds);
    latestY.current = pos.y;
    screenPositionRef.current = pos;
    setScreenPosition(pos);
    saveSystemControlBarSettings({ ...readSystemControlBarSettings(), x: pos.x, y: pos.y, edge: side });
    return invoke('system_bar_set_layout', {
      x: pos.x, y: pos.y, width: safeSize.width, height: safeSize.height, alwaysOnTop,
      scaleFactor: bounds.scaleFactor,
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.systemControlBar = 'true';
    document.documentElement.style.background = 'transparent';
    // The bar is a fixed-size native window: content must never scroll or show a scrollbar.
    document.documentElement.style.overflow = 'hidden';
    document.body.style.background = 'transparent';
    document.body.style.margin = '0';
    document.body.style.overflow = 'hidden';
    const saved = readSystemControlBarSettings();
    setSettings(saved);
    const side: SystemBarDockSide = saved.edge === 'left' ? 'left' : 'right';
    setDockSide(side);
    latestY.current = saved.y ?? 220;
    const savedPosition = { x: saved.x ?? 8, y: saved.y ?? 220 };
    screenPositionRef.current = savedPosition;
    setScreenPosition(savedPosition);
    const onStorage = (event: StorageEvent) => {
      if (event.key === SYSTEM_CONTROL_BAR_KEY) setSettings(readSystemControlBarSettings());
      if (event.key === APP_SETTINGS_KEY) setTheme(readSystemBarTheme());
    };
    window.addEventListener('storage', onStorage);
    const media = window.matchMedia?.('(prefers-color-scheme: light)');
    const onMedia = () => setTheme(readSystemBarTheme());
    media?.addEventListener?.('change', onMedia);
    let cancelled = false;
    const unlisteners: Array<() => void> = [];
    void invoke<DesktopOverlayStatus>('desktop_overlay_get_status').then(setOverlayStatus).catch(() => undefined);
    void listen<DesktopOverlayStatus>('desktop-overlay-state', (event) => setOverlayStatus(event.payload))
      .then((unlisten) => { if (cancelled) unlisten(); else unlisteners.push(unlisten); }).catch(() => undefined);
    void listen<{ message?: string }>('desktop-overlay-feedback', (event) => {
      setOverlayFeedback(event.payload.message ?? 'تعذر تنفيذ العملية.');
      window.setTimeout(() => setOverlayFeedback(''), 4500);
    }).then((unlisten) => { if (cancelled) unlisten(); else unlisteners.push(unlisten); }).catch(() => undefined);
    // Touching the main app window (away from the bar) folds an open bar back into the edge.
    void listen('system-bar-collapse', () => { setExpanded(false); setTucked(false); setMenuOpen(false); })
      .then((unlisten) => { if (cancelled) unlisten(); else unlisteners.push(unlisten); }).catch(() => undefined);
    const onBlur = () => { setExpanded(false); setTucked(false); setMenuOpen(false); };
    window.addEventListener('blur', onBlur);
    return () => {
      cancelled = true;
      unlisteners.forEach((unlisten) => unlisten());
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('blur', onBlur);
      media?.removeEventListener?.('change', onMedia);
      if (tuckTimer.current !== null) window.clearTimeout(tuckTimer.current);
      delete document.documentElement.dataset.systemControlBar;
      document.documentElement.style.background = '';
      document.documentElement.style.overflow = '';
      document.body.style.background = '';
      document.body.style.margin = '';
      document.body.style.overflow = '';
    };
  }, []);

  // Re-lay the native window whenever its size or docked side changes.
  useEffect(() => {
    void layout(dockSide, latestY.current, size, settings.alwaysOnTop, screenPositionRef.current)
      .catch((error) => console.error('Could not lay out System Control Bar', error));
  }, [dockSide, size.width, size.height, settings.alwaysOnTop, layout]);

  // Tauri reports display DPI/resolution changes; focus and visibility cover monitor topology changes.
  useEffect(() => {
    let cancelled = false;
    let unlistenScale: (() => void) | null = null;
    const relayoutForDisplay = () => {
      void layout(dockSide, latestY.current, size, settings.alwaysOnTop)
        .catch((error) => console.error('Could not update System Control Bar display bounds', error));
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') relayoutForDisplay(); };
    window.addEventListener('focus', relayoutForDisplay);
    document.addEventListener('visibilitychange', onVisibility);
    void getCurrentWindow().onScaleChanged(relayoutForDisplay).then((unlisten) => {
      if (cancelled) unlisten();
      else unlistenScale = unlisten;
    }).catch((error) => console.error('Could not watch System Control Bar display changes', error));
    return () => {
      cancelled = true;
      window.removeEventListener('focus', relayoutForDisplay);
      document.removeEventListener('visibilitychange', onVisibility);
      unlistenScale?.();
    };
  }, [layout, dockSide, size.width, size.height, settings.alwaysOnTop]);

  // The round Windows button folds into a compact edge tab after idle time.
  useEffect(() => {
    if (tuckTimer.current !== null) window.clearTimeout(tuckTimer.current);
    if (!expanded && !tucked) tuckTimer.current = window.setTimeout(() => setTucked(true), TUCK_DELAY_MS);
    return () => { if (tuckTimer.current !== null) window.clearTimeout(tuckTimer.current); };
  }, [expanded, tucked]);

  // The open bar folds back by itself after a few idle seconds (it used to stay open for good). Any pointer
  // activity over it, or an open overflow menu, keeps it open.
  const [barActivity, setBarActivity] = useState(0);
  useEffect(() => {
    if (!expanded || menuOpen) return;
    const timer = window.setTimeout(() => { setExpanded(false); setTucked(false); }, BAR_IDLE_COLLAPSE_MS);
    return () => window.clearTimeout(timer);
  }, [expanded, menuOpen, barActivity]);

  const beginDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerX: event.screenX, pointerY: event.screenY, windowX: screenPosition.x, windowY: screenPosition.y, moved: false };
  };
  const moveDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const start = drag.current;
    if (!start) return;
    const dx = event.screenX - start.pointerX;
    const dy = event.screenY - start.pointerY;
    if (!start.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    start.moved = true;
    if (!settings.draggable) return;
    const pointerMonitor = mode === 'bar' ? null : systemBarMonitorAtPoint(monitorBoundsList, { x: event.screenX, y: event.screenY });
    const bounds = pointerMonitor ?? screenBounds;
    if (!bounds) return;
    if (pointerMonitor) setScreenBounds(pointerMonitor);
    const dragSize = constrainSystemBarSize(size, bounds);
    // The open bar moves vertically only; the round button / tab may cross displays and either edge.
    const position = clampSystemBarPosition({
      x: mode === 'bar' ? start.windowX : start.windowX + dx,
      y: start.windowY + dy,
    }, dragSize, bounds);
    latestY.current = position.y;
    screenPositionRef.current = position;
    setScreenPosition(position);
    void invoke('system_bar_move', { ...position, scaleFactor: bounds.scaleFactor })
      .catch((error) => console.error('Could not move System Control Bar', error));
  };
  const endDrag = (event: ReactPointerEvent<HTMLElement>, onTap?: () => void) => {
    const start = drag.current;
    drag.current = null;
    if (!start) return;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* already released */ }
    if (!start.moved) { onTap?.(); return; }
    if (!settings.draggable) return;
    if (!screenBounds) return;
    // Snap to the nearest left/right edge.
    const side: SystemBarDockSide = screenPositionRef.current.x + windowSize.width / 2 < screenBounds.x + screenBounds.width / 2 ? 'left' : 'right';
    setDockSide(side);
    void layout(side, latestY.current, size, settings.alwaysOnTop, screenPositionRef.current)
      .catch((error) => console.error('Could not dock System Control Bar', error));
  };
  const open = () => { setTucked(false); setExpanded(true); };
  const close = () => { setExpanded(false); setTucked(false); setMenuOpen(false); };
  const menuAction = (id: string) => { setMenuOpen(false); void overlayAction(id); };

  const TabArrow = dockSide === 'left' ? ChevronRight : ChevronLeft;
  const tipSide = dockSide === 'left' ? 'right' : 'left';

  const panelTone = light
    ? 'border-slate-300/80 bg-white/95 shadow-xl'
    : 'border-white/15 bg-slate-900/90 shadow-2xl';
  const iconTone = light ? 'text-slate-800 hover:bg-slate-900/10' : 'text-white/95 hover:bg-white/15';
  const pressedTone = light ? 'bg-slate-900/10 ring-1 ring-slate-400' : 'bg-white/20 ring-1 ring-white/40';
  const accentTone = light ? 'text-emerald-600' : 'text-emerald-300';
  const menuItems = [
    { id: 'overlay-save-screen', label: text('حفظ الشاشة مع الرسم (PNG)', 'Save screen with drawing (PNG)'), icon: <ImageDown size={16} /> },
    { id: 'overlay-export', label: text('تصدير الرسم فقط (PNG شفاف)', 'Export drawing only (transparent PNG)'), icon: <FileDown size={16} /> },
    { id: 'overlay-save', label: text('حفظ الرسم (JSON)', 'Save drawing (JSON)'), icon: <Save size={16} /> },
  ];

  return (
    <main data-testid="system-control-bar-window" data-mode={mode} onPointerMove={() => { if (expanded) setBarActivity((n) => (n + 1) % 1000000); }} onPointerDown={() => { if (expanded) setBarActivity((n) => (n + 1) % 1000000); }} data-dock={dockSide} data-bar-theme={theme}
      data-screen-x={screenPosition.x} data-screen-y={screenPosition.y} dir="ltr"
      className={`flex h-full w-full items-start gap-1 bg-transparent ${dockSide === 'left' ? 'flex-row justify-start' : 'flex-row-reverse justify-start'}`}
      style={{ width: windowSize.width, height: windowSize.height }}>
      {mode === 'logo' && (
        <button type="button" data-testid="button-system-bar-logo" title={text('اختصارات ويندوز', 'Windows shortcuts')}
          aria-label={text('اختصارات ويندوز', 'Windows shortcuts')}
          onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={(event) => endDrag(event, open)} onPointerCancel={(event) => endDrag(event)}
          className="grid size-12 touch-none place-items-center rounded-xl bg-slate-950/90 text-white transition-colors duration-150 animate-in fade-in zoom-in-90 hover:bg-slate-900">
          <WindowsLogo size={24} />
        </button>
      )}
      {mode === 'tab' && (
        <button type="button" data-testid="button-system-bar-tab" title={text('فتح اختصارات ويندوز', 'Open Windows shortcuts')}
          aria-label={text('فتح اختصارات ويندوز', 'Open Windows shortcuts')}
          onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={(event) => endDrag(event, open)} onPointerCancel={(event) => endDrag(event)}
          className={`grid h-12 w-[18px] touch-none place-items-center bg-gradient-to-b from-sky-500 to-indigo-600 text-white shadow-lg ring-1 ${light ? 'ring-slate-300' : 'ring-white/25'} transition-all duration-200 animate-in fade-in hover:w-[20px] ${dockSide === 'left' ? 'rounded-e-xl' : 'rounded-s-xl'}`}>
          <TabArrow size={14} />
        </button>
      )}
      {mode === 'bar' && (
        <section data-testid="system-control-bar-panel"
          onPointerDown={(event) => { if (event.target === event.currentTarget) beginDrag(event); }}
          onPointerMove={(event) => { if (event.target === event.currentTarget || drag.current) moveDrag(event); }}
          onPointerUp={(event) => endDrag(event)} onPointerCancel={(event) => endDrag(event)}
          className={`flex h-full w-[52px] shrink-0 cursor-grab touch-none flex-col items-center gap-1 rounded-2xl border p-1.5 backdrop-blur-md animate-in fade-in zoom-in-95 duration-200 ${panelTone}`}>
          {buttons.map((button) => (
            <button key={button.id} type="button" data-testid={`button-system-bar-${button.id}`}
              title={button.label} aria-label={button.label} aria-pressed={button.pressed} onClick={button.onClick}
              className={`grid size-10 shrink-0 place-items-center rounded-xl transition-all duration-150 hover:scale-105 active:scale-95 ${iconTone} ${button.pressed ? pressedTone : ''} ${button.tone === 'accent' ? accentTone : ''}`}>
              {button.icon}
            </button>
          ))}
          {showStop && (
            <button type="button" data-testid="button-system-bar-overlay-stop" onClick={() => void overlayAction('overlay-close')}
              title={text('إيقاف طبقة الرسم', 'Stop drawing overlay')} aria-label={text('إيقاف طبقة الرسم', 'Stop drawing overlay')}
              className={`mt-4 grid size-7 shrink-0 place-items-center rounded-full transition-colors hover:bg-red-500/25 ${light ? 'text-red-600' : 'text-red-300'}`}>
              <Power size={14} />
            </button>
          )}
          {overlayFeedback && <p role="status" data-testid="desktop-overlay-feedback" className="sr-only">{overlayFeedback}</p>}
        </section>
      )}
      {showMenu && (
        <div role="menu" data-testid="system-bar-overflow-menu" dir={isEnglish ? 'ltr' : 'rtl'}
          className={`mt-6 flex w-[180px] shrink-0 flex-col gap-0.5 rounded-2xl border p-1.5 backdrop-blur-md animate-in fade-in zoom-in-95 duration-150 ${panelTone}`}>
          {menuItems.map((item) => (
            <button key={item.id} type="button" role="menuitem" data-testid={`menu-system-bar-${item.id}`} onClick={() => menuAction(item.id)}
              className={`flex min-h-10 items-center gap-2 rounded-xl px-2 text-start text-[11px] font-medium ${iconTone}`}>
              <span className="shrink-0">{item.icon}</span>
              <span className="min-w-0 flex-1">{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
