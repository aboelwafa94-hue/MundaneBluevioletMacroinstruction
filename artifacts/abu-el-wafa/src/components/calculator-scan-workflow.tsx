import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Camera, Check, History, LoaderCircle, RefreshCw, ScanLine, X } from 'lucide-react';
import { useSettings } from '@/lib/settings';
import {
  cropVideoSelection,
  cropCanvasSelection,
  fitVideoRect,
  normalizeOcrMathText,
  pointInCaptureRect,
  preprocessScanCanvas,
  readScanHistory,
  rotateDocumentCanvas,
  rectFromPoints,
  resizeNormalizedRect,
  saveScanHistory,
  toCaptureCrop,
  moveNormalizedRect,
  type NormalizedRect,
  type ResizeHandle,
  type ScanHistoryEntry,
  type DocumentScanSource,
} from '@/lib/calculator-scan';
import { renderMathExpression } from './calculator-expression';

type OcrWorker = {
  setParameters: (parameters: Record<string, string>) => Promise<unknown>;
  recognize: (image: HTMLCanvasElement) => Promise<{ data: { text: string; confidence: number } }>;
  terminate: () => Promise<unknown>;
};

interface CalculatorScanWorkflowProps {
  open: boolean;
  initialStream: MediaStream | null;
  initialError: string | null;
  getDocumentSource: () => DocumentScanSource | null | Promise<DocumentScanSource | null>;
  requestScreenCapture: () => Promise<MediaStream>;
  onStreamChange: (stream: MediaStream | null) => void;
  onClose: () => void;
  onUseExpression: (expression: string) => void;
}

type Stage = 'select' | 'review';
type DragMode = 'create' | 'move' | 'resize';
type RecognitionMode = 'equation' | 'question';
interface DragState {
  mode: DragMode;
  pointerId: number;
  start: { x: number; y: number };
  initialRect: NormalizedRect | null;
  handle?: ResizeHandle;
}

const WORKER_BASE = `${import.meta.env.BASE_URL}ocr/`;
const MIN_SELECTION_PX = 24;

export function screenCaptureError(error: unknown, english: boolean) {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'AbortError') {
    return english ? 'Screen sharing was canceled or not allowed. Nothing was captured.' : 'تم إلغاء مشاركة الشاشة أو رفضها. لم يتم التقاط أي صورة.';
  }
  if (name === 'NotFoundError') {
    return english ? 'No screen or window is available to capture.' : 'لا توجد شاشة أو نافذة متاحة للتصوير.';
  }
  if (name === 'NotReadableError') {
    return english ? 'The selected screen could not be read. Close other screen-capture sessions and retry.' : 'تعذرت قراءة الشاشة المحددة. أغلق جلسات تصوير الشاشة الأخرى ثم أعد المحاولة.';
  }
  return english ? 'Screen capture is unavailable in this runtime. Try the installed Windows app or a supported browser.' : 'التقاط الشاشة غير متاح في بيئة التشغيل الحالية. جرّب تطبيق Windows أو متصفحًا مدعومًا.';
}

function waitForPaint() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

function waitForVideoFrame(video: HTMLVideoElement) {
  return new Promise<void>((resolve) => {
    if (typeof video.requestVideoFrameCallback === 'function') {
      let done = false;
      const timer = window.setTimeout(() => { if (!done) { done = true; resolve(); } }, 350);
      video.requestVideoFrameCallback(() => {
        if (!done) { done = true; window.clearTimeout(timer); resolve(); }
      });
      return;
    }
    window.setTimeout(resolve, 160);
  });
}

function documentScanSourceLabel(kind: DocumentScanSource['kind'], english: boolean) {
  if (kind === 'pptx') return 'PowerPoint';
  if (kind === 'pdf') return 'PDF';
  if (kind === 'image-note') return english ? 'Image note' : 'صورة ملاحظة';
  return english ? 'Whiteboard' : 'السبورة';
}

export function CalculatorScanWorkflow({
  open,
  initialStream,
  initialError,
  getDocumentSource,
  requestScreenCapture,
  onStreamChange,
  onClose,
  onUseExpression,
}: CalculatorScanWorkflowProps) {
  const { t, english } = useSettings();
  const [stage, setStage] = useState<Stage>('select');
  const [stream, setStream] = useState<MediaStream | null>(initialStream);
  const [error, setError] = useState<string | null>(initialError);
  const [documentSource, setDocumentSource] = useState<DocumentScanSource | null>(null);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [sourceMode, setSourceMode] = useState<'document' | 'screen'>('document');
  const [screenSize, setScreenSize] = useState({ width: 0, height: 0 });
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [selection, setSelection] = useState<NormalizedRect | null>(null);
  const [capturedCanvas, setCapturedCanvas] = useState<HTMLCanvasElement | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [expression, setExpression] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState('');
  const [recognizing, setRecognizing] = useState(false);
  const [recognitionMode, setRecognitionMode] = useState<RecognitionMode>('equation');
  const [capturePreparing, setCapturePreparing] = useState(false);
  const [history, setHistory] = useState<ScanHistoryEntry[]>(() => readScanHistory());
  const videoRef = useRef<HTMLVideoElement>(null);
  const documentPreviewRef = useRef<HTMLCanvasElement>(null);
  const documentScanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const captureContainerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const workerRef = useRef<OcrWorker | null>(null);
  const workerPromiseRef = useRef<Promise<OcrWorker> | null>(null);
  const streamRef = useRef<MediaStream | null>(stream);
  const capturedUrlRef = useRef<string | null>(capturedUrl);
  const captureGenerationRef = useRef(0);
  const documentSourceRef = useRef<DocumentScanSource | null>(documentSource);
  const documentSourceGenerationRef = useRef(0);
  const contentRect = useMemo(
    () => fitVideoRect(containerSize.width, containerSize.height, screenSize.width, screenSize.height),
    [containerSize, screenSize],
  );

  useEffect(() => {
    if (initialStream && initialStream !== streamRef.current) {
      setStream(initialStream);
      streamRef.current = initialStream;
    }
  }, [initialStream]);

  useEffect(() => {
    streamRef.current = stream;
    const video = videoRef.current;
    if (!stream || !video) return;
    video.srcObject = stream;
    const updateSize = () => setScreenSize({ width: video.videoWidth, height: video.videoHeight });
    video.addEventListener('loadedmetadata', updateSize);
    if (video.readyState >= 1) updateSize();
    void video.play().catch(() => setError(screenCaptureError(new Error('video playback failed'), english)));
    const ended = () => setError(english ? 'Screen sharing ended. Start it again to select another region.' : 'انتهت مشاركة الشاشة. ابدأها مجددًا لتحديد منطقة أخرى.');
    stream.getVideoTracks().forEach((track) => track.addEventListener('ended', ended));
    return () => {
      video.removeEventListener('loadedmetadata', updateSize);
      stream.getVideoTracks().forEach((track) => track.removeEventListener('ended', ended));
    };
  }, [stream, english]);

  useEffect(() => { capturedUrlRef.current = capturedUrl; }, [capturedUrl]);

  useEffect(() => {
    const container = captureContainerRef.current;
    if (!open || !container) return;
    const observer = new ResizeObserver(([entry]) => {
      setContainerSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [open, stage]);

  const terminateWorker = useCallback(() => {
    captureGenerationRef.current++;
    const worker = workerRef.current;
    workerRef.current = null;
    workerPromiseRef.current = null;
    if (worker) void worker.terminate().catch(() => {});
  }, []);

  const stopStream = useCallback((value: MediaStream | null) => {
    value?.getTracks().forEach((track) => track.stop());
    if (streamRef.current === value) {
      streamRef.current = null;
      setStream(null);
    }
    onStreamChange(null);
  }, [onStreamChange]);

  const releaseDocumentSource = useCallback(() => {
    const current = documentSourceRef.current;
    documentSourceRef.current = null;
    current?.dispose?.();
    setDocumentSource(null);
  }, []);

  const loadOpenDocumentSource = useCallback(async () => {
    const generation = ++documentSourceGenerationRef.current;
    const previous = documentSourceRef.current;
    documentSourceRef.current = null;
    if (previous) previous.dispose?.();
    setDocumentSource(null);
    setDocumentLoading(true);
    setSourceMode('document');
    setSelection(null);
    setError(null);
    setStage('select');
    stopStream(streamRef.current);
    try {
      const next = await getDocumentSource();
      if (generation !== documentSourceGenerationRef.current) {
        next?.dispose?.();
        return;
      }
      const previous = documentSourceRef.current as DocumentScanSource | null;
      if (previous !== next) previous?.dispose?.();
      documentSourceRef.current = next;
      setDocumentSource(next);
      if (!next) setError(t(
        'لا توجد صفحة PDF أو PowerPoint أو صورة ملاحظة أو سبورة جاهزة للمسح.',
        'No PDF, PowerPoint, image note, or whiteboard page is ready to scan.',
      ));
    } catch (reason) {
      if (generation !== documentSourceGenerationRef.current) return;
      setError(reason instanceof Error ? reason.message : t(
        'تعذر تجهيز الصفحة المفتوحة للمسح. يمكنك اختيار التقاط الشاشة يدويًا.',
        'Could not prepare the open page for scanning. You can choose screen capture manually.',
      ));
    } finally {
      if (generation === documentSourceGenerationRef.current) setDocumentLoading(false);
    }
  }, [getDocumentSource, stopStream, t]);

  const closeWorkflow = useCallback(() => {
    terminateWorker();
    stopStream(streamRef.current);
    documentSourceGenerationRef.current++;
    releaseDocumentSource();
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedUrl(null);
    setCapturedCanvas(null);
    setCapturePreparing(false);
    onClose();
  }, [capturedUrl, onClose, releaseDocumentSource, stopStream, terminateWorker]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeWorkflow();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [closeWorkflow, open]);

  useEffect(() => {
    if (!open) {
      terminateWorker();
      return;
    }
    setStage('select');
    setSelection(null);
    setExpression('');
    setConfidence(null);
    setRecognitionMode('equation');
    setError(initialError);
    void loadOpenDocumentSource();
    return () => {
      documentSourceGenerationRef.current++;
      const current = documentSourceRef.current;
      documentSourceRef.current = null;
      current?.dispose?.();
    };
  }, [initialError, loadOpenDocumentSource, open, terminateWorker]);

  useEffect(() => {
    const source = documentSource?.canvas;
    if (!open || sourceMode !== 'document' || !source?.width || !source.height) {
      documentScanCanvasRef.current = null;
      if (sourceMode === 'document') setScreenSize({ width: 0, height: 0 });
      return;
    }
    let orientedSource: HTMLCanvasElement;
    try {
      orientedSource = rotateDocumentCanvas(source, documentSource?.rotation ?? 0);
    } catch {
      orientedSource = source;
    }
    documentScanCanvasRef.current = orientedSource;
    setScreenSize({ width: orientedSource.width, height: orientedSource.height });
    const preview = documentPreviewRef.current;
    if (!preview) return;
    const pixelLimit = 2_500_000;
    const scale = Math.min(1, 1800 / Math.max(orientedSource.width, orientedSource.height), Math.sqrt(pixelLimit / (orientedSource.width * orientedSource.height)));
    preview.width = Math.max(1, Math.round(orientedSource.width * scale));
    preview.height = Math.max(1, Math.round(orientedSource.height * scale));
    const context = preview.getContext('2d');
    if (!context) return;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, preview.width, preview.height);
    context.drawImage(orientedSource, 0, 0, preview.width, preview.height);
  }, [documentSource, open, sourceMode]);

  useEffect(() => () => {
    terminateWorker();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (capturedUrlRef.current) URL.revokeObjectURL(capturedUrlRef.current);
  }, [terminateWorker]);

  const requestCapture = useCallback(async () => {
    documentSourceGenerationRef.current++;
    setDocumentLoading(false);
    terminateWorker();
    setSourceMode('screen');
    setRecognizing(false);
    setOcrProgress(0);
    setOcrStatus('');
    setError(null);
    setSelection(null);
    setStage('select');
    setScreenSize({ width: 0, height: 0 });
    stopStream(streamRef.current);
    try {
      const next = await requestScreenCapture();
      setStream(next);
      streamRef.current = next;
      onStreamChange(next);
    } catch (reason) {
      setError(screenCaptureError(reason, english));
    }
  }, [english, onStreamChange, requestScreenCapture, stopStream, terminateWorker]);

  const selectOpenDocument = () => { void loadOpenDocumentSource(); };

  const getWorker = useCallback(async () => {
    if (workerRef.current) return workerRef.current;
    if (workerPromiseRef.current) return workerPromiseRef.current;
    const promise = (async () => {
      const tesseract = await import('tesseract.js');
      const base = WORKER_BASE;
      const worker = await tesseract.createWorker('eng+ara', tesseract.OEM.LSTM_ONLY, {
        workerPath: `${base}worker.min.js`,
        corePath: `${base}core/`,
        langPath: `${base}lang/4.0.0_best_int`,
        cachePath: 'aew-calculator-scan-v1',
        cacheMethod: 'write',
        gzip: true,
        workerBlobURL: false,
        logger: (message: { status?: string; progress?: number }) => {
          setOcrStatus(message.status ?? (english ? 'Recognizing' : 'جارٍ التعرّف'));
          setOcrProgress(Math.max(0, Math.min(1, message.progress ?? 0)));
        },
        errorHandler: () => setError(english ? 'The local OCR worker stopped unexpectedly.' : 'توقف محرك OCR المحلي بصورة غير متوقعة.'),
      });
      await worker.setParameters({
        tessedit_pageseg_mode: tesseract.PSM.AUTO,
        preserve_interword_spaces: '1',
        user_defined_dpi: '300',
      });
      workerRef.current = worker;
      return worker as OcrWorker;
    })();
    workerPromiseRef.current = promise;
    try { return await promise; } catch (reason) {
      workerPromiseRef.current = null;
      throw reason;
    }
  }, [english]);

  const recognize = useCallback(async (canvas: HTMLCanvasElement, mode: RecognitionMode = recognitionMode) => {
    const generation = captureGenerationRef.current;
    setRecognizing(true);
    setOcrProgress(0);
    setOcrStatus(english ? 'Loading bundled English and Arabic OCR models' : 'تحميل نموذجي التعرّف العربي والإنجليزي المضمّنين');
    setError(null);
    try {
      const tesseract = await import('tesseract.js');
      const worker = await getWorker();
      if (generation !== captureGenerationRef.current) {
        await worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
        return;
      }
      await worker.setParameters({
        tessedit_pageseg_mode: String(mode === 'equation' ? tesseract.PSM.SINGLE_LINE : tesseract.PSM.AUTO),
        preserve_interword_spaces: '1',
        user_defined_dpi: '300',
      });
      const result = await worker.recognize(canvas);
      if (generation !== captureGenerationRef.current) return;
      const cleaned = normalizeOcrMathText(result.data.text);
      const measuredConfidence = Number.isFinite(result.data.confidence) ? result.data.confidence : null;
      setExpression(cleaned);
      setConfidence(measuredConfidence);
      setOcrProgress(1);
      setOcrStatus(cleaned
        ? measuredConfidence !== null && measuredConfidence < 45
          ? english ? 'Low OCR confidence. Correct the expression before confirming.' : 'ثقة التعرف منخفضة؛ صحح التعبير قبل التأكيد.'
          : english ? 'Review and correct before sending to the calculator.' : 'راجع النص وصححه قبل إرساله إلى الحاسبة.'
        : english ? 'No text was recognized. Type or paste the expression manually.' : 'لم يُتعرّف على نص. اكتب التعبير يدويًا أو الصقه.');
      if (cleaned) setHistory(saveScanHistory(cleaned));
    } catch (reason) {
      if (generation !== captureGenerationRef.current) return;
      setError(english
        ? `Offline OCR failed to start or recognize this crop. ${reason instanceof Error ? reason.message : 'Retry or enter the expression manually.'}`
        : `تعذر تشغيل OCR المحلي أو قراءة المنطقة. ${reason instanceof Error ? reason.message : 'أعد المحاولة أو اكتب التعبير يدويًا.'}`);
      setOcrStatus(english ? 'Recognition failed; you can still edit the expression.' : 'فشل التعرّف؛ ما زال بإمكانك كتابة التعبير يدويًا.');
    } finally {
      if (generation === captureGenerationRef.current) setRecognizing(false);
    }
  }, [english, getWorker, recognitionMode]);

  const handleCapture = async () => {
    const video = videoRef.current;
    const pageCanvas = sourceMode === 'document' ? documentScanCanvasRef.current : null;
    const sourceWidth = pageCanvas?.width ?? video?.videoWidth ?? 0;
    const sourceHeight = pageCanvas?.height ?? video?.videoHeight ?? 0;
    if ((!pageCanvas && (!video || !stream)) || !selection || !sourceWidth || !sourceHeight) return;
    const crop = toCaptureCrop(selection, sourceWidth, sourceHeight);
    if (!crop || crop.width < MIN_SELECTION_PX || crop.height < MIN_SELECTION_PX) {
      setError(english ? 'Select a larger region before capture.' : 'حدد مساحة أكبر قبل الالتقاط.');
      return;
    }
    setCapturePreparing(true);
    setError(null);
    try {
      let raw: HTMLCanvasElement | null;
      if (pageCanvas) {
        raw = cropCanvasSelection(pageCanvas, selection);
      } else {
        // The selection frame and controls are DOM overlays, not part of the
        // screen-share source; crop only the raw stream when explicitly chosen.
        await waitForPaint();
        await waitForVideoFrame(video!);
        raw = cropVideoSelection(video!, selection);
      }
      if (!raw) throw new Error(english ? 'Could not crop the selected area.' : 'تعذر قص المنطقة المحددة.');
      const prepared = preprocessScanCanvas(raw);
      const blob = await new Promise<Blob>((resolve, reject) => prepared.toBlob(
        (value) => value ? resolve(value) : reject(new Error(english ? 'Could not prepare the crop preview.' : 'تعذر تجهيز معاينة الصورة.')),
        'image/png',
      ));
      if (capturedUrl) URL.revokeObjectURL(capturedUrl);
      setCapturedUrl(URL.createObjectURL(blob));
      setCapturedCanvas(prepared);
      setStage('review');
      if (sourceMode === 'screen') stopStream(streamRef.current);
      void recognize(prepared, recognitionMode);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : (english ? 'Could not capture this screen region.' : 'تعذر التقاط منطقة الشاشة.'));
    } finally {
      setCapturePreparing(false);
    }
  };

  const startDrag = (event: React.PointerEvent<HTMLDivElement>, mode: DragMode, handle?: ResizeHandle) => {
    if (capturePreparing || !contentRect.width || !contentRect.height) return;
    const stageElement = stageRef.current;
    if (!stageElement) return;
    const point = pointInCaptureRect(event.clientX, event.clientY, stageElement.getBoundingClientRect());
    if (!point) return;
    event.preventDefault();
    event.stopPropagation();
    stageElement.setPointerCapture(event.pointerId);
    const existing = selection;
    dragRef.current = { mode, pointerId: event.pointerId, start: point, initialRect: existing, handle };
    if (mode === 'create') setSelection({ x: point.x, y: point.y, width: 0, height: 0 });
  };

  const onStagePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('[data-scan-handle]')) return;
    startDrag(event, target.closest('[data-scan-selection-body]') && selection ? 'move' : 'create');
  };

  const onHandlePointerDown = (event: React.PointerEvent<HTMLButtonElement>, handle: ResizeHandle) => {
    if (!selection) return;
    startDrag(event as unknown as React.PointerEvent<HTMLDivElement>, 'resize', handle);
  };

  const onStagePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = pointInCaptureRect(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
    if (!point) return;
    const dx = point.x - drag.start.x;
    const dy = point.y - drag.start.y;
    if (drag.mode === 'create') {
      setSelection(rectFromPoints(drag.start, point));
    } else if (drag.mode === 'move' && drag.initialRect) {
      setSelection(moveNormalizedRect(drag.initialRect, dx, dy));
    } else if (drag.mode === 'resize' && drag.initialRect && drag.handle) {
      setSelection(resizeNormalizedRect(drag.initialRect, drag.handle, dx, dy, MIN_SELECTION_PX / screenSize.width, MIN_SELECTION_PX / screenSize.height));
    }
  };

  const endStagePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.mode === 'create') {
      setSelection((current) => {
        if (!current || current.width * screenSize.width < MIN_SELECTION_PX || current.height * screenSize.height < MIN_SELECTION_PX) return null;
        return current;
      });
    }
  };

  const commitExpression = () => {
    const cleaned = normalizeOcrMathText(expression);
    if (!cleaned) return;
    setHistory(saveScanHistory(cleaned));
    onUseExpression(cleaned);
    closeWorkflow();
  };

  if (!open) return null;

  const handles: Array<{ id: ResizeHandle; className: string; label: string }> = [
    { id: 'nw', className: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2', label: t('تغيير أعلى اليسار', 'Resize top left') },
    { id: 'ne', className: 'right-0 top-0 translate-x-1/2 -translate-y-1/2', label: t('تغيير أعلى اليمين', 'Resize top right') },
    { id: 'sw', className: 'left-0 bottom-0 -translate-x-1/2 translate-y-1/2', label: t('تغيير أسفل اليسار', 'Resize bottom left') },
    { id: 'se', className: 'right-0 bottom-0 translate-x-1/2 translate-y-1/2', label: t('تغيير أسفل اليمين', 'Resize bottom right') },
  ];

  return createPortal(
    <div
      className={`calculator-scan-overlay fixed inset-0 z-[100] ${capturePreparing ? 'calculator-scan-capture-pass' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={t('استخراج تعبير من الملف أو الشاشة', 'Extract expression from document or screen')}
      data-testid="calculator-scan-workflow"
      dir="rtl"
    >
      <div className="calculator-scan-shell">
        <header className="calculator-scan-header">
          <div className="flex min-w-0 items-center gap-3">
            <span className="calculator-scan-icon"><ScanLine className="size-5" /></span>
            <div className="min-w-0">
              <h2>{stage === 'select' ? t('حدد السؤال أو المسألة', 'Select a question or equation') : t('راجع النص قبل إرساله', 'Review before sending')}</h2>
              <p>{stage === 'select'
                ? sourceMode === 'document'
                  ? t('حدد جزءًا من الصفحة المفتوحة مباشرةً. لن نصور الشاشة إلا إذا اخترت ذلك.', 'Select an area directly from the open page. The screen is not captured unless you choose it.')
                  : t('اختر الشاشة أو النافذة، ثم ارسم مستطيلاً حول المنطقة المطلوبة.', 'Choose a screen or window, then draw a rectangle around the region.')
                : t('التعرّف محلي. صحح التعبير يدويًا؛ لن ينتقل إلى الحاسبة حتى تؤكد.', 'Recognition is local. Correct the expression; it will not enter the calculator until you confirm.')}</p>
            </div>
          </div>
          <button type="button" data-testid="scan-close" className="calculator-scan-icon-button" aria-label={t('إلغاء وإغلاق', 'Cancel and close')} onClick={closeWorkflow}><X /></button>
        </header>

        {stage === 'select' ? (
          <>
            <main ref={captureContainerRef} className="calculator-scan-selection-area">
              {sourceMode === 'screen' && stream && (
                <video ref={videoRef} className="calculator-scan-source-video" muted playsInline aria-label={t('معاينة الشاشة المحددة', 'Selected screen preview')} />
              )}
              {sourceMode === 'document' && documentSource && (
                <canvas
                  ref={documentPreviewRef}
                  className="calculator-scan-document-preview"
                  style={{ left: contentRect.x, top: contentRect.y, width: contentRect.width, height: contentRect.height }}
                  aria-label={t(
                    `${documentScanSourceLabel(documentSource.kind, false)} · صفحة ${documentSource.pageNumber}`,
                    `${documentScanSourceLabel(documentSource.kind, true)} · page ${documentSource.pageNumber}`,
                  )}
                />
              )}
              {(sourceMode === 'document' ? !!documentSource : !!stream) && screenSize.width > 0 ? (
                <>
                  <div className="calculator-scan-capture-info">
                    {sourceMode === 'document'
                      ? t(
                        `${documentSource ? documentScanSourceLabel(documentSource.kind, false) : ''} · صفحة ${documentSource?.pageNumber}`,
                        `${documentSource ? documentScanSourceLabel(documentSource.kind, true) : ''} · page ${documentSource?.pageNumber}`,
                      )
                      : `${screenSize.width}×${screenSize.height} px`}
                    <span>{sourceMode === 'document'
                      ? t(`· قص مباشر من الصفحة (${screenSize.width}×${screenSize.height} px)`, `· direct page crop (${screenSize.width}×${screenSize.height} px)`)
                      : t('· إحداثيات الالتقاط من دقة الشاشة الفعلية', '· crop uses the captured display resolution')}</span>
                  </div>
                  <div
                    className="calculator-scan-stage"
                    data-testid="scan-selection-stage"
                    ref={stageRef}
                    style={{ left: contentRect.x, top: contentRect.y, width: contentRect.width, height: contentRect.height }}
                    onPointerDown={onStagePointerDown}
                    onPointerMove={onStagePointerMove}
                    onPointerUp={endStagePointer}
                    onPointerCancel={endStagePointer}
                  >
                    {selection && selection.width > 0 && selection.height > 0 && (
                      <div
                        data-scan-selection-body
                        data-testid="scan-selection-frame"
                        className="calculator-scan-selection-frame"
                        style={{ left: `${selection.x * 100}%`, top: `${selection.y * 100}%`, width: `${selection.width * 100}%`, height: `${selection.height * 100}%` }}
                        onPointerDown={(event) => {
                          if ((event.target as HTMLElement).closest('[data-scan-handle]')) return;
                          startDrag(event as unknown as React.PointerEvent<HTMLDivElement>, 'move');
                        }}
                      >
                        <span className="calculator-scan-selection-size">{Math.round(selection.width * screenSize.width)} × {Math.round(selection.height * screenSize.height)} px</span>
                        {handles.map((handle) => (
                          <button
                            key={handle.id}
                            type="button"
                            data-scan-handle={handle.id}
                            aria-label={handle.label}
                            className={`calculator-scan-handle ${handle.className}`}
                            onPointerDown={(event) => onHandlePointerDown(event, handle.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  {!selection && <div className="calculator-scan-select-hint">{t('اسحب بالقلم أو الماوس لتحديد المنطقة', 'Drag with a stylus or mouse to select a region')}</div>}
                </>
              ) : (
                <div className="calculator-scan-empty">
                  <div className="calculator-scan-empty-icon"><Camera className="size-7" /></div>
                  <p className="font-semibold">{documentLoading
                    ? t('جارٍ تجهيز الصفحة المفتوحة…', 'Preparing the open page…')
                    : error ?? (sourceMode === 'document'
                    ? t('لا توجد صفحة ملف أو صورة ملاحظة أو سبورة مفتوحة وجاهزة.', 'No open document, image note, or whiteboard page is ready.')
                    : stream ? t('جارٍ تجهيز معاينة الشاشة…', 'Preparing screen preview…') : t('لم تختر التقاط الشاشة.', 'Screen capture has not been selected.'))}</p>
                  <p>{sourceMode === 'document'
                    ? t('افتح صفحة PDF أو PowerPoint أو صورة ملاحظة أو سبورة، ثم حدّث المصدر. ويمكنك اختيار التقاط الشاشة يدويًا.', 'Open a PDF, PowerPoint, image note, or whiteboard page, then refresh the source. Screen capture is also available.')
                    : t('اختر نافذة أو شاشة من نافذة النظام. لن تُحفَظ صورة الشاشة.', 'Choose a window or display in the system picker. The screenshot is not saved.')}</p>
                  {sourceMode === 'document'
                    ? !documentLoading && <button type="button" className="calculator-scan-secondary-button" onClick={selectOpenDocument}><RefreshCw className="size-4" />{t('تحديث الصفحة', 'Refresh page')}</button>
                    : !stream && <button type="button" className="calculator-scan-secondary-button" onClick={() => void requestCapture()}><RefreshCw className="size-4" />{t('اختيار الشاشة', 'Choose screen')}</button>}
                </div>
              )}
            </main>
            <footer className="calculator-scan-footer">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <span className="calculator-scan-limit">{sourceMode === 'document'
                  ? t('قص مباشر من ملفك المحلي؛ لا يتم تصوير واجهة التطبيق.', 'Direct crop from your local file; the app screen is not captured.')
                  : t('التقاط شاشة اختياري · بالقلم ذي المؤشر الواحد · دون إطار التحديد.', 'Optional screen capture · single-pointer stylus supported · selection frame excluded.')}</span>
                <button type="button" data-testid="scan-source-document" aria-pressed={sourceMode === 'document'} disabled={!documentSource || documentLoading} onClick={selectOpenDocument} className="calculator-scan-secondary-button">{t('الصفحة المفتوحة', 'Open page')}</button>
                <button type="button" data-testid="scan-source-screen" aria-pressed={sourceMode === 'screen'} onClick={() => void requestCapture()} className="calculator-scan-secondary-button">{t('التقاط الشاشة', 'Capture screen')}</button>
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" data-testid="scan-reselect" className="calculator-scan-secondary-button" disabled={!(sourceMode === 'document' ? documentSource : stream)} onClick={() => setSelection(null)}><RefreshCw className="size-4" />{t('إعادة التحديد', 'Reselect')}</button>
                <button type="button" data-testid="scan-capture" className="calculator-scan-primary-button" disabled={!selection || !(sourceMode === 'document' ? documentSource : stream) || capturePreparing} onClick={() => void handleCapture()}>
                  {capturePreparing ? <LoaderCircle className="size-4 animate-spin" /> : <Camera className="size-4" />}
                  {capturePreparing ? t('التقاط…', 'Capturing…') : t('التقاط ومتابعة', 'Capture')}
                </button>
                <button type="button" data-testid="scan-cancel" className="calculator-scan-secondary-button" onClick={closeWorkflow}>{t('إلغاء', 'Cancel')}</button>
              </div>
            </footer>
          </>
        ) : (
          <>
            <main className="calculator-scan-review-area">
              <section className="calculator-scan-review-image" aria-label={t('صورة المنطقة المقصوصة', 'Cropped region image')}>
                {capturedUrl && <img src={capturedUrl} alt={t('المنطقة المحددة من الشاشة', 'Selected screen region')} />}
              </section>
              <section className="calculator-scan-review-editor">
                <div className="calculator-scan-engine-note">
                  <strong>{t('محرك محلي: Tesseract 7 · عربي + English', 'Local engine: Tesseract 7 · Arabic + English')}</strong>
                  <span>{t('اختر «معادلة» للسطر الرياضي أو «نص السؤال» لعدة أسطر. الخط اليدوي وترتيب الكسور المركبة غير موثوقين؛ راجع الناتج وصححه.', 'Choose Equation for one math line or Question text for multiple lines. Handwriting and stacked fractions remain unreliable; review and correct the result.')}</span>
                </div>
                <div className="calculator-scan-recognition-modes" role="group" aria-label={t('نوع المحتوى للتعرف', 'Recognition content type')}>
                  <span>{t('نوع التحديد:', 'Selected region:')}</span>
                  <button
                    type="button"
                    data-testid="scan-mode-equation"
                    aria-pressed={recognitionMode === 'equation'}
                    disabled={!capturedCanvas || recognizing}
                    onClick={() => {
                      setRecognitionMode('equation');
                      if (capturedCanvas) void recognize(capturedCanvas, 'equation');
                    }}
                  >{t('معادلة بسطر واحد', 'One-line equation')}</button>
                  <button
                    type="button"
                    data-testid="scan-mode-question"
                    aria-pressed={recognitionMode === 'question'}
                    disabled={!capturedCanvas || recognizing}
                    onClick={() => {
                      setRecognitionMode('question');
                      if (capturedCanvas) void recognize(capturedCanvas, 'question');
                    }}
                  >{t('نص السؤال', 'Question text')}</button>
                </div>
                {(recognizing || ocrStatus) && (
                  <div className="calculator-scan-progress" aria-live="polite">
                    <div className="flex items-center gap-2 text-xs"><LoaderCircle className={`size-4 ${recognizing ? 'animate-spin' : ''}`} />{ocrStatus || t('جارٍ التعرف…', 'Recognizing…')}</div>
                    {recognizing && <progress max="1" value={ocrProgress} aria-label={t('تقدم التعرف', 'Recognition progress')} />}
                    {!recognizing && confidence !== null && (
                      <span className={`text-xs ${confidence < 45 ? 'text-amber-600' : 'text-muted-foreground'}`}>
                        {t('ثقة Tesseract:', 'Tesseract confidence:')} {Math.round(confidence)}%
                      </span>
                    )}
                  </div>
                )}
                {error && <div className="calculator-scan-error" role="alert"><AlertTriangle className="size-4 shrink-0" />{error}</div>}
                <label className="calculator-scan-expression-label" htmlFor="scan-expression">{t('التعبير القابل للتحرير', 'Editable expression')}</label>
                <textarea
                  id="scan-expression"
                  data-testid="scan-expression-input"
                  dir="ltr"
                  spellCheck={false}
                  autoCapitalize="off"
                  value={expression}
                  onChange={(event) => setExpression(event.currentTarget.value)}
                  placeholder={t('اكتب التعبير الرياضي هنا إذا لم ينجح التعرّف…', 'Type the expression here if recognition was unsuccessful…')}
                />
                <div className="calculator-scan-math-preview" dir="ltr" aria-label={t('معاينة الصيغة', 'Expression preview')}>
                  {expression.trim() ? renderMathExpression(expression) : <span className="text-muted-foreground">{t('ستظهر معاينة التعبير هنا', 'The expression preview appears here')}</span>}
                </div>
                <button type="button" data-testid="scan-recognize-again" className="calculator-scan-secondary-button self-start" disabled={!capturedCanvas || recognizing} onClick={() => capturedCanvas && void recognize(capturedCanvas)}>
                  <RefreshCw className="size-4" />{t('إعادة التعرّف على الصورة', 'Recognize image again')}
                </button>
              </section>
            </main>
            <footer className="calculator-scan-footer">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <span className="calculator-scan-limit">{t('الصورة مؤقتة في الذاكرة فقط؛ السجل يحفظ النص والتعبير دون الصورة.', 'The image exists only in memory; history stores text only, never the screenshot.')}</span>
                <button type="button" data-testid="scan-recapture" className="calculator-scan-secondary-button" onClick={() => void requestCapture()}><Camera className="size-4" />{t('التقاط منطقة أخرى', 'Recapture')}</button>
                {history.length > 0 && (
                  <details className="calculator-scan-history">
                    <summary><History className="size-4" />{t('السجل المحلي', 'Local history')} ({history.length})</summary>
                    <div className="calculator-scan-history-list">
                      {history.slice(0, 8).map((item) => (
                        <button type="button" key={item.id} onClick={() => { setExpression(item.expression); setError(null); }}>
                          <span dir="ltr">{item.expression}</span>
                          <time>{new Date(item.createdAt).toLocaleString(english ? 'en' : 'ar')}</time>
                        </button>
                      ))}
                    </div>
                  </details>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" data-testid="scan-review-cancel" className="calculator-scan-secondary-button" onClick={closeWorkflow}>{t('إلغاء', 'Cancel')}</button>
                <button type="button" data-testid="scan-use-expression" className="calculator-scan-primary-button" disabled={!expression.trim()} onClick={commitExpression}><Check className="size-4" />{t('تأكيد وإدخال للحاسبة', 'Confirm and send to calculator')}</button>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function requestCalculatorScreenCapture() {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    return Promise.reject(new Error('getDisplayMedia is not available'));
  }
  return navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
}
