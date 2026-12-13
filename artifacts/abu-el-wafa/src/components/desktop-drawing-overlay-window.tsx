import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MousePointer2 } from 'lucide-react';
import { OverlayAppToolbar } from '@/components/overlay-app-toolbar';
import { IconTooltipButton } from '@/components/icon-tooltip-button';
import type { OverlayAppSync } from '@/lib/overlay-app-toolbar';
import type { EraserMode } from '@/lib/annotations';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { renderToStaticMarkup } from 'react-dom/server';
import { AnnShape, AnnotationLayer, type TemporarySelectionReturnStyle } from '@/components/annotation-layer';
import {
  desktopOverlaySettingsForTool,
  desktopOverlayAnnotationKey, loadDesktopOverlayAnnotations, readDesktopOverlayStatus,
  normalizeDesktopOverlayToolSettings, readDesktopOverlayToolSettings, saveDesktopOverlayAnnotations, writeDesktopOverlayToolSettings,
  DESKTOP_OVERLAY_STATUS_KEY, DESKTOP_OVERLAY_TOOL_KEY, type DesktopOverlayStatus, type DesktopOverlayToolSettings,
} from '@/lib/desktop-drawing-overlay';
import { normalizePenSettings, DEFAULT_PEN_SETTINGS, PEN_SETTINGS_KEY, type PressureCapability } from '@/lib/pen-settings';
import { defaultDrawingToolSettings, DRAWING_TOOL_SETTINGS_KEY, normalizeDrawingToolSettings } from '@/lib/drawing-tool-settings';
import { defaultShapeToolSettings, normalizeShapeToolSettings, SHAPE_TOOL_SETTINGS_KEY } from '@/lib/shape-tool-settings';
import { DEFAULT_SMART_SHAPE_SETTINGS, normalizeSmartShapeSettings, SMART_SHAPE_SETTINGS_KEY } from '@/lib/smart-shape-settings';
import { orderAnnotationsByInkLayer, type AnnObj, type Brush, type Tool } from '@/lib/annotations';
import { downloadLocalFile } from '@/lib/local-file-download';
import { DesktopOverlayFloatingToolbar } from '@/components/desktop-overlay-floating-toolbar';
import {
  OVERLAY_FLOATING_TOOLBAR_KEY, readOverlayFloatingToolbarSettings,
  writeOverlayFloatingToolbarSettings, type OverlayFloatingToolbarSettings,
} from '@/lib/desktop-overlay-floating-toolbar';

type OverlayCommand = 'undo' | 'redo' | 'clear' | 'save-json' | 'export-png' | 'export-screen-png';

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function svgForObjects(objects: AnnObj[], width: number, height: number, highlightBehindInk: boolean) {
  const contents = orderAnnotationsByInkLayer(objects, highlightBehindInk).filter((object) => !object.hidden)
    .map((object) => renderToStaticMarkup(<AnnShape key={object.id} o={object} />)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${contents}</svg>`;
}

async function exportOverlayPng(objects: AnnObj[], width: number, height: number, name: string, highlightBehindInk: boolean) {
  if (!objects.length) throw new Error('لا توجد كتابات لتصديرها.');
  const maxDimension = 8192;
  const scale = Math.min(1, maxDimension / width, maxDimension / height, Math.sqrt(32_000_000 / (width * height)));
  const outWidth = Math.max(1, Math.round(width * scale));
  const outHeight = Math.max(1, Math.round(height * scale));
  const svg = new Blob([svgForObjects(objects, width, height, highlightBehindInk)], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svg);
  try {
    const image = new Image();
    const loaded = new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('تعذر تجهيز صورة التعليقات.'));
    });
    image.src = url;
    await loaded;
    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = outHeight;
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) throw new Error('تعذر إنشاء صورة التصدير.');
    context.drawImage(image, 0, 0, outWidth, outHeight);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error('تعذر إنشاء ملف PNG.')), 'image/png');
    });
    downloadLocalFile(await blob.arrayBuffer(), 'image/png', `${name}-overlay.png`);
    canvas.width = 0;
    canvas.height = 0;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Reply of desktop_overlay_capture_screen: [flag][width u32][height u32][BGRA top-down]. */
export function parseScreenCapture(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  if (buffer.byteLength < 9) throw new Error('تعذر التقاط الشاشة.');
  const drawingExcluded = view.getUint8(0) === 1;
  const width = view.getUint32(1, true);
  const height = view.getUint32(5, true);
  if (!width || !height || buffer.byteLength < 9 + width * height * 4) throw new Error('تعذر التقاط الشاشة.');
  const bgra = new Uint8Array(buffer, 9, width * height * 4);
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = bgra[i + 2]!; rgba[i + 1] = bgra[i + 1]!; rgba[i + 2] = bgra[i]!; rgba[i + 3] = 255;
  }
  return { drawingExcluded, width, height, rgba };
}

async function exportScreenWithDrawingPng(
  label: string, objects: AnnObj[], cssWidth: number, cssHeight: number, drawingVisible: boolean, highlightBehindInk: boolean,
) {
  const reply = await invoke<ArrayBuffer>('desktop_overlay_capture_screen', { label });
  const shot = parseScreenCapture(reply);
  const canvas = document.createElement('canvas');
  canvas.width = shot.width;
  canvas.height = shot.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('تعذر إنشاء صورة التصدير.');
  context.putImageData(new ImageData(shot.rgba, shot.width, shot.height), 0, 0);
  // When Windows could not hide the overlay from the capture, the drawing is already in the pixels.
  if (shot.drawingExcluded && drawingVisible && objects.length) {
    const svg = new Blob([svgForObjects(objects, cssWidth, cssHeight, highlightBehindInk)], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svg);
    try {
      const image = new Image();
      const loaded = new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('تعذر تجهيز صورة التعليقات.'));
      });
      image.src = url;
      await loaded;
      context.drawImage(image, 0, 0, shot.width, shot.height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error('تعذر إنشاء ملف PNG.')), 'image/png');
  });
  downloadLocalFile(await blob.arrayBuffer(), 'image/png', `${label}-screen.png`);
  canvas.width = 0;
  canvas.height = 0;
}

export function DesktopDrawingOverlayWindow() {
  const label = useMemo(() => getCurrentWindow().label, []);
  const annotationKey = desktopOverlayAnnotationKey(label);
  const [objects, setObjects] = useState<AnnObj[]>(() => loadDesktopOverlayAnnotations(label));
  const objectsRef = useRef(objects);
  const statusRef = useRef<DesktopOverlayStatus>({ open: false, ready: false, mode: 'interaction', visible: true });
  objectsRef.current = objects;
  const undoStack = useRef<AnnObj[][]>([]);
  const redoStack = useRef<AnnObj[][]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [persistentSelectionMode, setPersistentSelectionMode] = useState(false);
  const [temporarySelectionReturnStyle, setTemporarySelectionReturnStyle] = useState<TemporarySelectionReturnStyle | null>(null);
  const [status, setStatus] = useState<DesktopOverlayStatus>(() => readDesktopOverlayStatus());
  statusRef.current = status;
  const [drawing, setDrawing] = useState<DesktopOverlayToolSettings>(() => readDesktopOverlayToolSettings());
  const [toolbarSettings, setToolbarSettings] = useState<OverlayFloatingToolbarSettings>(() => readOverlayFloatingToolbarSettings());
  const [penDown, setPenDown] = useState(false);
  const [pressureCapability, setPressureCapability] = useState<PressureCapability>('undetected');
  const [screenSize, setScreenSize] = useState({ width: window.innerWidth, height: window.innerHeight });

  const [drawingSettings, setDrawingSettings] = useState(() => normalizeDrawingToolSettings(
    readStored(DRAWING_TOOL_SETTINGS_KEY, null), defaultDrawingToolSettings(),
  ));
  const [appExtras, setAppExtras] = useState<{
    eraserMode: EraserMode; eraserOnlyHighlighter: boolean; eraserSensitivity: number; shapeOpacity: number; textOpacity: number; textSize: number;
  }>({ eraserMode: 'stroke', eraserOnlyHighlighter: false, eraserSensitivity: 100, shapeOpacity: 100, textOpacity: 100, textSize: 16 });
  const drawingProfile = drawing.tool === 'highlight'
    ? drawingSettings.profiles.highlight
    : drawingSettings.profiles[drawing.brush];
  const penSettings = useMemo(() => normalizePenSettings(readStored(PEN_SETTINGS_KEY, DEFAULT_PEN_SETTINGS)), []);
  const [shapeToolSettings, setShapeToolSettings] = useState(() => normalizeShapeToolSettings(
    readStored(SHAPE_TOOL_SETTINGS_KEY, null), defaultShapeToolSettings(),
  ));
  const smartShapeSettings = useMemo(() => normalizeSmartShapeSettings(
    readStored(SMART_SHAPE_SETTINGS_KEY, DEFAULT_SMART_SHAPE_SETTINGS),
  ), []);

  const reportError = (message: string) => {
    void emit('desktop-overlay-feedback', { message })
      .catch((error) => console.error('Could not report overlay status', error));
  };

  const replaceObjects = (next: AnnObj[], recordHistory = true) => {
    if (recordHistory) {
      undoStack.current.push(objectsRef.current);
      if (undoStack.current.length > 100) undoStack.current.shift();
      redoStack.current = [];
    }
    objectsRef.current = next;
    setObjects(next);
    if (!saveDesktopOverlayAnnotations(label, next)) {
      reportError('تعذر الحفظ المحلي؛ قد تكون مساحة التخزين ممتلئة.');
    }
  };

  useEffect(() => {
    document.documentElement.dataset.desktopDrawingOverlay = 'true';
    void invoke<DesktopOverlayStatus>('desktop_overlay_get_status').then(setStatus)
      .catch((error) => console.error('Could not read overlay status', error));
    const updateScreenSize = () => setScreenSize({ width: window.innerWidth, height: window.innerHeight });
    const refreshDisplays = () => {
      updateScreenSize();
      if (label.endsWith('-0')) {
        void invoke('desktop_overlay_refresh').catch((error) => console.error('Could not refresh overlay displays', error));
      }
    };
    window.addEventListener('resize', refreshDisplays);
    window.screen.orientation?.addEventListener('change', refreshDisplays);
    const interval = label.endsWith('-0') ? window.setInterval(refreshDisplays, 3000) : null;
    const unlisteners: Array<() => void> = [];
    let cancelled = false;
    void listen<DesktopOverlayStatus>('desktop-overlay-state', (event) => setStatus(event.payload))
      .then((unlisten) => { if (cancelled) unlisten(); else unlisteners.push(unlisten); })
      .catch((error) => console.error('Could not listen for overlay state', error));
    void listen<DesktopOverlayToolSettings>('desktop-overlay-tool-settings', (event) => {
      setDrawing(normalizeDesktopOverlayToolSettings(event.payload));
    }).then((unlisten) => { if (cancelled) unlisten(); else unlisteners.push(unlisten); })
      .catch((error) => console.error('Could not listen for overlay tool settings', error));
    void listen<OverlayCommand>('desktop-overlay-command', (event) => {
      const command = event.payload;
      if (command === 'undo') {
        const previous = undoStack.current.pop();
        if (!previous) return;
        redoStack.current.push(objectsRef.current);
        replaceObjects(previous, false);
      } else if (command === 'redo') {
        const next = redoStack.current.pop();
        if (!next) return;
        undoStack.current.push(objectsRef.current);
        replaceObjects(next, false);
      } else if (command === 'clear') {
        if (objectsRef.current.length) replaceObjects([]);
        setSelected([]);
      } else if (command === 'save-json') {
        const payload = {
          format: 'abu-el-wafa-desktop-overlay-v1',
          display: label,
          width: screenSize.width,
          height: screenSize.height,
          objects: objectsRef.current,
        };
        downloadLocalFile(new TextEncoder().encode(JSON.stringify(payload, null, 2)).buffer as ArrayBuffer,
          'application/json', `desktop-overlay-${label}.json`);
      } else if (command === 'export-screen-png') {
        void exportScreenWithDrawingPng(label, objectsRef.current, screenSize.width, screenSize.height,
          statusRef.current.visible, drawingProfile.highlightBehindInk)
          .catch((error) => reportError(error instanceof Error ? error.message : String(error)));
      } else if (command === 'export-png') {
        void exportOverlayPng(objectsRef.current, screenSize.width, screenSize.height, `desktop-overlay-${label}`, drawingProfile.highlightBehindInk)
          .catch((error) => reportError(error instanceof Error ? error.message : String(error)));
      }
    }).then((unlisten) => { if (cancelled) unlisten(); else unlisteners.push(unlisten); })
      .catch((error) => console.error('Could not listen for overlay commands', error));
    const onStorage = (event: StorageEvent) => {
      if (event.key === DESKTOP_OVERLAY_STATUS_KEY) setStatus(readDesktopOverlayStatus());
      if (event.key === DESKTOP_OVERLAY_TOOL_KEY) setDrawing(readDesktopOverlayToolSettings());
      if (event.key === OVERLAY_FLOATING_TOOLBAR_KEY) setToolbarSettings(readOverlayFloatingToolbarSettings());
      if (event.key === annotationKey) {
        const updated = loadDesktopOverlayAnnotations(label);
        objectsRef.current = updated;
        setObjects(updated);
      }
    };
    window.addEventListener('storage', onStorage);
    void invoke('desktop_overlay_set_active', { label }).catch(() => undefined);
    return () => {
      cancelled = true;
      unlisteners.forEach((unlisten) => unlisten());
      window.removeEventListener('resize', refreshDisplays);
      window.screen.orientation?.removeEventListener('change', refreshDisplays);
      if (interval !== null) window.clearInterval(interval);
      window.removeEventListener('storage', onStorage);
      delete document.documentElement.dataset.desktopDrawingOverlay;
    };
  }, [annotationKey, label, screenSize.height, screenSize.width]);

  const updateDrawing = (patch: Partial<DesktopOverlayToolSettings>) => {
    const next = writeDesktopOverlayToolSettings({ ...drawing, ...patch });
    setDrawing(next);
    void emit('desktop-overlay-tool-settings', next).catch((error) => console.error('Could not update overlay tools', error));
  };
  const updateTool = (tool: Tool, temporarySelection = false) => {
    setPersistentSelectionMode(tool === 'select' && !temporarySelection);
    if (tool !== 'select' || !temporarySelection) setTemporarySelectionReturnStyle(null);
    const next = writeDesktopOverlayToolSettings(desktopOverlaySettingsForTool(drawing, tool));
    setDrawing(next);
    void emit('desktop-overlay-tool-settings', next).catch((error) => console.error('Could not update overlay tools', error));
  };
  const onAppSync = useCallback((sync: OverlayAppSync) => {
    setDrawing(writeDesktopOverlayToolSettings(sync.tool));
    setPersistentSelectionMode(sync.tool.tool === 'select');
    setTemporarySelectionReturnStyle(null);
    setDrawingSettings(sync.drawingToolSettings);
    setShapeToolSettings(sync.shapeToolSettings);
    setAppExtras({
      eraserMode: sync.eraserMode, eraserOnlyHighlighter: sync.eraserOnlyHighlighter, eraserSensitivity: sync.eraserSensitivity,
      shapeOpacity: sync.shapeOpacity, textOpacity: sync.textOpacity, textSize: sync.textSize,
    });
    void emit('desktop-overlay-tool-settings', sync.tool).catch(() => undefined);
  }, []);
  const goInteract = () => { void invoke('desktop_overlay_set_mode', { mode: 'interaction' }).catch((error) => reportError(String(error))); };
  const onCommit = (next: AnnObj[]) => replaceObjects(next);
  const undoNow = () => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current.push(objectsRef.current);
    replaceObjects(previous, false);
  };
  const redoNow = () => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(objectsRef.current);
    replaceObjects(next, false);
  };
  // Opt-in toolbar: only on the first display, only while drawing (interaction mode is click-through).
  const showToolbar = toolbarSettings.enabled && status.open && status.visible && status.mode === 'drawing' && label.endsWith('-0');
  // The real app toolbar is the default; the old experimental bar replaces it only when its toggle is on.
  const showAppToolbar = !toolbarSettings.enabled && status.open && status.visible && status.mode === 'drawing' && label.endsWith('-0');
  const currentBrush = drawing.brush as Brush;

  return (
    <main data-testid="desktop-drawing-overlay" data-overlay-mode={status.mode} data-overlay-visible={status.visible}
      className="relative h-screen w-screen overflow-hidden bg-transparent"
      onPointerDownCapture={(event) => {
        void invoke('desktop_overlay_set_active', { label }).catch(() => undefined);
        if (toolbarSettings.enabled && !(event.target instanceof Element && event.target.closest('[data-testid="desktop-overlay-floating-toolbar"]'))) setPenDown(true);
      }}
      onPointerUpCapture={() => setPenDown(false)} onPointerCancelCapture={() => setPenDown(false)}>
      <div className="absolute inset-0"
        style={{
          visibility: status.visible ? 'visible' : 'hidden',
          pointerEvents: status.mode === 'drawing' && status.visible ? 'auto' : 'none',
        }}>
        <AnnotationLayer
          annotationKey={annotationKey}
          objects={objects}
          pageW={screenSize.width}
          pageH={screenSize.height}
          scale={1}
          scaleX={1}
          scaleY={1}
          tool={drawing.tool}
          eraserMode={appExtras.eraserMode}
          eraserOnlyHighlighter={appExtras.eraserOnlyHighlighter}
          eraserSensitivity={appExtras.eraserSensitivity}
          eraserPressureEnabled={false}
          pressureCapability={pressureCapability}
          color={drawing.color}
          width={drawing.width}
          shapeOpacity={appExtras.shapeOpacity}
          shapeToolSettings={shapeToolSettings}
          onSetShapeDefault={() => undefined}
          textOpacity={appExtras.textOpacity}
          highlightOpacity={drawing.highlightOpacity}
          textSize={appExtras.textSize}
          brush={currentBrush}
          brushPresetId={drawing.brushPresetId}
          selected={selected}
          persistentSelectionMode={persistentSelectionMode}
          temporarySelectionReturnStyle={temporarySelectionReturnStyle}
          onTemporarySelectionReturnStyleChange={setTemporarySelectionReturnStyle}
          interactive={status.mode === 'drawing' && status.visible}
          moveSelectedObjectInScroll={false}
          androidAutoInputRouting={false}
          androidFingerWritingEnabled={false}
          androidFingerOnlyEnabled={false}
          windowsDesktopInput={true}
          onSelect={setSelected}
          onToolChange={(tool) => updateTool(tool, tool === 'select')}
          onCommit={onCommit}
          penSettings={penSettings}
          drawingProfile={drawingProfile}
          highlightBehindInk={drawingProfile.highlightBehindInk}
          onPressureCapability={setPressureCapability}
          onPressureReport={() => undefined}
          smartShapeSettings={smartShapeSettings}
          pageNumber={1}
          isCurrentPage={true}
          canPasteSelection={false}
          onCopySelection={() => undefined}
          onPasteSelection={() => undefined}
        />
      </div>
      {showToolbar && <DesktopOverlayFloatingToolbar
        tool={drawing} screen={screenSize} settings={toolbarSettings} penDown={penDown}
        onTool={updateTool} onColor={(color) => updateDrawing({ color })} onWidth={(width) => updateDrawing({ width })}
        onUndo={undoNow} onRedo={redoNow}
        onInteract={() => { void invoke('desktop_overlay_set_mode', { mode: 'interaction' }).catch((error) => reportError(String(error))); }}
        onMoved={(position) => setToolbarSettings(writeOverlayFloatingToolbarSettings({ ...toolbarSettings, ...position }))} />}
      {showAppToolbar && (
        <>
          <OverlayAppToolbar
            pressureCapability={pressureCapability} onSync={onAppSync} initial={drawing}
            onUndo={undoNow} onRedo={redoNow}
            onClear={() => { if (objectsRef.current.length) replaceObjects([]); setSelected([]); }}
            canUndo={undoStack.current.length > 0} canRedo={redoStack.current.length > 0} canClear={objects.length > 0} />
          <div className="absolute bottom-4 left-4 z-[55]">
            <IconTooltipButton label="وضع التفاعل مع سطح المكتب" side="top" data-testid="overlay-app-interact"
              onClick={goInteract}
              className="grid size-10 place-items-center rounded-full border border-white/20 bg-slate-900/90 text-emerald-300 shadow-lg backdrop-blur transition hover:scale-105 hover:bg-slate-800">
              <MousePointer2 className="size-5" />
            </IconTooltipButton>
          </div>
        </>
      )}
      <output aria-live="polite" data-testid="desktop-overlay-hidden-indicator"
        className="pointer-events-none absolute left-2 top-2 rounded bg-black/50 px-2 py-1 text-[10px] text-white"
        style={{ opacity: status.visible ? 0 : 1 }}>
        الكتابة مخفية مؤقتًا
      </output>
    </main>
  );
}
