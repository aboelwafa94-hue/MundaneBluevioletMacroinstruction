import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Loader2, Maximize2, Minimize2, Pause, Play, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModelViewerEngine, ViewerUnavailableError, type ViewerPart } from '@/lib/model-library/viewer-engine';
import { getModelBytes, setModelThumbnail } from '@/lib/model-library/model-store';
import type { ModelRecord } from '@/lib/model-library/model-types';

const DRACO_PATH = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}draco/`;

/**
 * Full-screen local viewer. The model is read from the local store only when this opens and the engine is
 * disposed (GPU and CPU memory freed) when it closes. Nothing here uses the network.
 */
export function ModelViewer({ model, onClose, onThumbnail }: { model: ModelRecord; onClose: () => void; onThumbnail?: (record: ModelRecord) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ModelViewerEngine | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const [partsOpen, setPartsOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 640);
  const [parts, setParts] = useState<ViewerPart[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [light, setLight] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let engine: ModelViewerEngine | null = null;
    void (async () => {
      try {
        if (!hostRef.current) return;
        engine = new ModelViewerEngine({ container: hostRef.current, dracoPath: DRACO_PATH });
        engineRef.current = engine;
        let bytes = await getModelBytes(model.id);
        if (!bytes) throw new Error('ملف المجسم مش موجود على الجهاز');
        await engine.load(bytes);
        bytes = null;
        if (cancelled) return;
        setParts(engine.parts());
        setState('ready');
        if (!model.thumbnail) {
          const thumb = engine.thumbnail();
          if (thumb) {
            const updated = await setModelThumbnail(model.id, thumb);
            if (updated && !cancelled) onThumbnail?.(updated);
          }
        }
      } catch (failure) {
        if (cancelled) return;
        setMessage(failure instanceof ViewerUnavailableError ? failure.message : failure instanceof Error && failure.message ? 'تعذر عرض المجسم: ' + failure.message : 'تعذر عرض المجسم');
        setState('error');
      }
    })();
    return () => {
      cancelled = true;
      engineRef.current = null;
      engine?.dispose();
    };
    // The viewer is keyed by model id: a different model mounts a new viewer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.id]);

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === wrapRef.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.fullscreenElement) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await wrapRef.current?.requestFullscreen();
    } catch {
      // Fullscreen can be refused by the platform; the viewer already fills the window.
    }
  };

  const button = 'h-9 shrink-0 gap-1 px-2 text-xs sm:px-3';
  return (
    <div ref={wrapRef} dir="rtl" className="fixed inset-0 z-50 flex flex-col bg-background text-foreground" data-testid="model-viewer">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{model.name}</h2>
        <Button variant="outline" className={button} aria-label="إعادة الضبط" title="إعادة الضبط" onClick={() => engineRef.current?.resetCamera()} disabled={state !== 'ready'}><RotateCcw className="size-4" /><span className="hidden sm:inline">إعادة الضبط</span></Button>
        <Button variant="outline" className={button} aria-label={spinning ? 'إيقاف الدوران' : 'دوران تلقائي'} title={spinning ? 'إيقاف الدوران' : 'دوران تلقائي'} disabled={state !== 'ready'} onClick={() => { const next = !spinning; setSpinning(next); engineRef.current?.setAutoRotate(next); }}>
          {spinning ? <Pause className="size-4" /> : <Play className="size-4" />}<span className="hidden sm:inline">{spinning ? 'إيقاف الدوران' : 'دوران تلقائي'}</span>
        </Button>
        <label className="hidden items-center gap-1 text-xs sm:flex">إضاءة
          <input type="range" min={0.2} max={3} step={0.1} value={light} aria-label="الإضاءة" disabled={state !== 'ready'} onChange={(e) => { const v = Number(e.target.value); setLight(v); engineRef.current?.setLightLevel(v); }} />
        </label>
        <Button variant="outline" className={button} onClick={() => void toggleFullscreen()} aria-label="ملء الشاشة">{fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}</Button>
        <Button variant="ghost" className="h-9 w-9 p-0" onClick={onClose} aria-label="إغلاق" data-testid="button-close-model-viewer"><X className="size-4" /></Button>
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={hostRef} className="absolute inset-0" />
        {state === 'loading' && <div className="absolute inset-0 grid place-items-center text-sm"><span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />جارٍ تحميل المجسم</span></div>}
        {state === 'error' && <div role="alert" className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-destructive">{message}</div>}
        {state === 'ready' && model.heavy && <div className="pointer-events-none absolute bottom-2 start-2 rounded bg-background/80 px-2 py-1 text-xs text-amber-500">مجسم ثقيل: لو الحركة بطيئة قلل التكبير أو أغلق باقي البرامج.</div>}
        {state === 'ready' && parts.length > 1 && (
          <button type="button" className="absolute end-2 top-2 z-10 rounded-md border border-border bg-background/90 px-2 py-1 text-xs" aria-expanded={partsOpen} data-testid="button-toggle-parts" onClick={() => setPartsOpen((open) => !open)}>الأجزاء ({parts.length})</button>
        )}
        {state === 'ready' && parts.length > 1 && partsOpen && (
          <aside className="absolute end-2 top-10 max-h-[55%] w-52 max-w-[55%] overflow-y-auto rounded-md border border-border bg-background/90 p-2 text-xs" aria-label="أجزاء المجسم">
            <div className="mb-1 flex items-center justify-between font-semibold">الأجزاء ({parts.length})
              <button type="button" className="text-primary" onClick={() => { engineRef.current?.showAllParts(); setParts(engineRef.current?.parts() ?? []); }}>إظهار الكل</button>
            </div>
            <ul className="space-y-0.5">
              {parts.slice(0, 300).map((part) => (
                <li key={part.id}>
                  <button type="button" className="flex w-full items-center gap-1 rounded px-1 py-0.5 text-start hover:bg-muted" onClick={() => { engineRef.current?.setPartVisible(part.id, !part.visible); setParts(engineRef.current?.parts() ?? []); }}>
                    {part.visible ? <Eye className="size-3 shrink-0" /> : <EyeOff className="size-3 shrink-0 text-muted-foreground" />}
                    <span dir="ltr" className={`truncate ${part.visible ? '' : 'text-muted-foreground line-through'}`}>{part.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </div>
  );
}
