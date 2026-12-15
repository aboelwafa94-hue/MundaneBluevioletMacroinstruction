import { useEffect, useRef, useState } from 'react';
import { Check, Download, HardDrive, LoaderCircle, ShieldCheck, Square } from 'lucide-react';
import {
  ARABTERM_DATASET_REVISION,
  ARABTERM_DATASET_REVISION_URL,
  ARABTERM_LICENSE_URL,
  ARABTERM_REPOSITORY_URL,
  ARABTERM_SETTINGS_EVENT,
  ARABTERM_STATUS_EVENT,
  readArabTermSettings,
  readArabTermStatus,
  writeArabTermSettings,
  type ArabTermInstallStatus,
} from '@/lib/arabterm';

type InstallerProgress = {
  type: 'progress';
  requestId: number;
  phase: 'connecting' | 'indexing';
  progress: number;
  processedRows: number;
  totalRows: number;
  storedRows: number;
};

type InstallerMessage =
  | InstallerProgress
  | { type: 'complete'; requestId: number; storedRows: number; skippedRows: number }
  | { type: 'cancelled'; requestId: number }
  | { type: 'error'; requestId: number; message: string };

type InstallState =
  | { kind: 'idle' }
  | { kind: 'running'; progress: InstallerProgress }
  | { kind: 'complete'; storedRows: number; skippedRows: number }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string };

const MIB = 1024 * 1024;
const INITIAL_INSTALL_FREE_SPACE = 220 * MIB;
const REPLACEMENT_INSTALL_FREE_SPACE = 420 * MIB;

function formatCount(value: number) {
  return new Intl.NumberFormat('ar-EG').format(value);
}

function formatDate(value: number | null) {
  if (!value) return 'غير مثبت';
  return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium' }).format(value);
}

export function ArabTermSettingsCard() {
  const [enabled, setEnabled] = useState(() => readArabTermSettings().enabled);
  const [status, setStatus] = useState<ArabTermInstallStatus>({
    installed: false,
    recordCount: 0,
    revision: null,
    installedAt: null,
  });
  const [statusError, setStatusError] = useState<string | null>(null);
  const [availableStorage, setAvailableStorage] = useState<number | null>(null);
  const [preflightBusy, setPreflightBusy] = useState(false);
  const [installState, setInstallState] = useState<InstallState>({ kind: 'idle' });
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const preflightLockRef = useRef(false);

  const refreshStatus = async () => {
    try {
      const nextStatus = await readArabTermStatus();
      setStatus(nextStatus);
      setStatusError(null);
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : 'تعذر قراءة حالة البيانات المحلية.');
    }
    try {
      const estimate = await navigator.storage?.estimate();
      if (typeof estimate?.quota === 'number' && typeof estimate.usage === 'number') {
        setAvailableStorage(Math.max(0, estimate.quota - estimate.usage));
      } else {
        setAvailableStorage(null);
      }
    } catch {
      setAvailableStorage(null);
    }
  };

  useEffect(() => {
    void refreshStatus();
    const readSettings = () => setEnabled(readArabTermSettings().enabled);
    window.addEventListener(ARABTERM_SETTINGS_EVENT, readSettings);
    window.addEventListener('storage', readSettings);
    return () => {
      window.removeEventListener(ARABTERM_SETTINGS_EVENT, readSettings);
      window.removeEventListener('storage', readSettings);
      const worker = workerRef.current;
      if (worker) {
        worker.postMessage({ type: 'cancel', requestId: requestIdRef.current });
      }
    };
  }, []);

  const startInstall = async () => {
    if (workerRef.current || preflightLockRef.current) return;
    if (status.installed && status.revision === ARABTERM_DATASET_REVISION) {
      setInstallState({ kind: 'error', message: 'هذه النسخة مثبتة بالفعل ولا تحتاج إلى إعادة تثبيت.' });
      return;
    }
    preflightLockRef.current = true;
    setPreflightBusy(true);
    try {
      const estimate = await navigator.storage?.estimate();
      const freeBytes = typeof estimate?.quota === 'number' && typeof estimate.usage === 'number'
        ? Math.max(0, estimate.quota - estimate.usage)
        : null;
      const requiredBytes = status.installed ? REPLACEMENT_INSTALL_FREE_SPACE : INITIAL_INSTALL_FREE_SPACE;
      if (freeBytes !== null && freeBytes < requiredBytes) {
        setInstallState({
          kind: 'error',
          message: `المساحة المحلية المتاحة نحو ${Math.round(freeBytes / MIB)} MiB، والتثبيت الآمن يحتاج قرابة ${Math.round(requiredBytes / MIB)} MiB فارغة.`,
        });
        setPreflightBusy(false);
        preflightLockRef.current = false;
        return;
      }
      setAvailableStorage(freeBytes);
    } catch {
      // Some embedded browsers do not expose storage estimates. The installer still handles quota errors safely.
    }
    setPreflightBusy(false);
    preflightLockRef.current = false;
    const requestId = ++requestIdRef.current;
    const worker = new Worker(new URL('../workers/arabterm-install.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    setInstallState({
      kind: 'running',
      progress: {
        type: 'progress',
        requestId,
        phase: 'connecting',
        progress: 0,
        processedRows: 0,
        totalRows: 720_680,
        storedRows: 0,
      },
    });
    worker.addEventListener('message', (event: MessageEvent<InstallerMessage>) => {
      const message = event.data;
      if (!message || message.requestId !== requestId) return;
      if (message.type === 'progress') {
        setInstallState({ kind: 'running', progress: message });
      } else if (message.type === 'complete') {
        workerRef.current = null;
        worker.terminate();
        setInstallState({ kind: 'complete', storedRows: message.storedRows, skippedRows: message.skippedRows });
        void refreshStatus().then(() => window.dispatchEvent(new Event(ARABTERM_STATUS_EVENT)));
      } else if (message.type === 'cancelled') {
        workerRef.current = null;
        worker.terminate();
        setInstallState({ kind: 'cancelled' });
      } else if (message.type === 'error') {
        workerRef.current = null;
        worker.terminate();
        setInstallState({ kind: 'error', message: message.message });
      }
    });
    worker.addEventListener('error', (event) => {
      workerRef.current = null;
      worker.terminate();
      setInstallState({
        kind: 'error',
        message: event.message || 'تعذر تشغيل عامل تثبيت ArabTerm.',
      });
    }, { once: true });
    worker.postMessage({ type: 'install', requestId });
  };

  const cancelInstall = () => {
    workerRef.current?.postMessage({ type: 'cancel', requestId: requestIdRef.current });
  };

  return (
    <section id="arabterm-dictionary" className="rounded-xl border border-border bg-card p-4 shadow-sm" data-testid="arabterm-settings">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[hsl(var(--petrol)/.10)] text-[hsl(var(--petrol))]">
          <HardDrive className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">القاموس العلمي ArabTerm</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            مصدر إضافي مستقل للبحث من الإنجليزية إلى العربية. تُخزَّن بياناته في فهرس محلي منفصل ويعمل البحث بعد التثبيت دون إنترنت.
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border/80 bg-background/40 p-3">
          <input
            data-testid="toggle-arabterm-enabled"
            type="checkbox"
            role="switch"
            checked={enabled}
            onChange={(event) => setEnabled(writeArabTermSettings({ enabled: event.target.checked }).enabled)}
            className="mt-0.5 size-4 shrink-0 accent-[hsl(var(--petrol))]"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">استخدم ArabTerm في نتائج البحث</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
              عند تفعيله، تظهر نتائجه بعد القاموس الشخصي وFreeDict. إيقافه لا يمسح البيانات المثبتة ولا يغيّر القواميس الأخرى.
            </span>
          </span>
        </label>

        <div className="rounded-lg border border-border bg-background/50 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">حالة البيانات المحلية</span>
            <span data-testid="text-arabterm-status" className={status.installed ? 'text-[hsl(var(--petrol))]' : 'text-muted-foreground'}>
              {status.installed
                ? `مثبت: ${formatCount(status.recordCount)} مدخل`
                : 'غير مثبت'}
            </span>
          </div>
          {status.installed && (
            <p className="mt-1 text-muted-foreground">
              آخر تثبيت: {formatDate(status.installedAt)}. الإصدار المحفوظ: {status.revision?.slice(0, 8)}.
            </p>
          )}
          {!status.installed && (
            <p className="mt-1 leading-relaxed text-muted-foreground">
              ملفات المصدر نحو 37.3 MiB، والفهرس المحلي المتوقع نحو 120–180 MiB بحسب المتصفح. يتطلب التثبيت اتصالًا بالإنترنت ومساحة متاحة على الجهاز.
            </p>
          )}
          {availableStorage !== null && (
            <p data-testid="text-arabterm-storage-available" className="mt-1 text-muted-foreground">
              المساحة التقريبية المتاحة للتخزين المحلي: {Math.round(availableStorage / MIB)} MiB.
            </p>
          )}
          {statusError && <p role="alert" className="mt-2 text-destructive">{statusError}</p>}
        </div>

        {installState.kind === 'running' && (
          <div className="space-y-2 rounded-lg border border-border bg-background/50 p-3" aria-live="polite">
            <div className="flex items-center gap-2 text-xs">
              <LoaderCircle className="size-4 animate-spin text-[hsl(var(--petrol))]" />
              <span>{installState.progress.phase === 'connecting' ? 'الاتصال بالمصدر وقراءة الفهارس…' : 'إنشاء الفهرس المحلي…'}</span>
              <span className="ms-auto font-mono">{installState.progress.progress}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-[hsl(var(--petrol))] transition-[width]" style={{ width: `${installState.progress.progress}%` }} />
            </div>
            <p className="text-[11px] text-muted-foreground">
              {formatCount(installState.progress.processedRows)} من {formatCount(installState.progress.totalRows)} صفًا؛ صالح للبحث: {formatCount(installState.progress.storedRows)}.
            </p>
          </div>
        )}
        {installState.kind === 'complete' && (
          <p role="status" className="flex items-start gap-2 rounded-lg border border-[hsl(var(--petrol)/.35)] bg-[hsl(var(--petrol)/.06)] p-3 text-xs leading-relaxed">
            <Check className="mt-0.5 size-4 shrink-0 text-[hsl(var(--petrol))]" />
            اكتمل التثبيت: {formatCount(installState.storedRows)} مدخلًا عربيًا/إنجليزيًا. استُبعد {formatCount(installState.skippedRows)} سجلًا لغياب أحد طرفي اللغة.
          </p>
        )}
        {installState.kind === 'cancelled' && (
          <p role="status" className="text-xs text-muted-foreground">أُلغي التثبيت، ولم يتغير الفهرس المثبت سابقًا.</p>
        )}
        {installState.kind === 'error' && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs leading-relaxed text-destructive">
            {installState.message} لم يُستبدل الفهرس المثبت سابقًا.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="button-install-arabterm"
            onClick={startInstall}
            disabled={installState.kind === 'running' || preflightBusy || (status.installed && status.revision === ARABTERM_DATASET_REVISION)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-4" />
            {preflightBusy
              ? 'فحص المساحة…'
              : status.installed && status.revision === ARABTERM_DATASET_REVISION
                ? 'النسخة الحالية مثبتة'
                : status.installed ? 'تحديث البيانات المحلية' : 'تثبيت البيانات محليًا'}
          </button>
          {installState.kind === 'running' && (
            <button
              type="button"
              data-testid="button-cancel-arabterm"
              onClick={cancelInstall}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm hover:bg-secondary"
            >
              <Square className="size-3.5" />
              إلغاء التثبيت
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 border-t border-border pt-4">
        <h4 className="flex items-center gap-2 text-sm font-medium">
          <ShieldCheck className="size-4 text-[hsl(var(--gold))]" />
          مصادر القواميس وتراخيصها
        </h4>
        <ul className="mt-2 space-y-2 text-xs leading-relaxed text-muted-foreground">
          <li>
            <strong className="text-foreground">قاموسك الشخصي:</strong> مدخلاتك المحلية على هذا الجهاز؛ لا يقرأها ArabTerm ولا يغيّرها.
          </li>
          <li>
            <strong className="text-foreground">FreeDict:</strong> ملفات القاموس المضمّنة الحالية، بترخيص GPL-2.0-or-later؛
            <a className="ms-1 underline underline-offset-2" href={`${import.meta.env.BASE_URL}dictionaries/NOTICE.txt`} target="_blank" rel="noreferrer">بيان المصدر</a>
            {' '}و<a className="underline underline-offset-2" href={`${import.meta.env.BASE_URL}dictionaries/COPYING`} target="_blank" rel="noreferrer">نص الترخيص</a>.
          </li>
          <li>
            <strong className="text-foreground">ArabTerm:</strong> مجموعة forzagreen؛
            <a className="ms-1 underline underline-offset-2" href={ARABTERM_REPOSITORY_URL} target="_blank" rel="noreferrer">المستودع</a>
            {' '}و<a className="underline underline-offset-2" href={ARABTERM_DATASET_REVISION_URL} target="_blank" rel="noreferrer">نسخة البيانات المثبتة</a>.
            الترخيص: <a className="underline underline-offset-2" href={ARABTERM_LICENSE_URL} target="_blank" rel="noreferrer">CC BY 4.0</a>.
            نذكر القاموس والمجال، ونستبعد السجلات غير الثنائية، ونجمع التطابق النصي بعد التطبيع مع الحفاظ على التعريفات والمصادر المختلفة؛ لا يعني ذلك تأييدًا من أصحاب المصدر.
            ملفات المجموعة لا تعرض ترخيصًا منفصلًا لكل قاموس مضمّن.
          </li>
        </ul>
      </div>
    </section>
  );
}
