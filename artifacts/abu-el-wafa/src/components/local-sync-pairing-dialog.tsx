import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import type { IScannerControls } from '@zxing/browser';
import {
  ArrowLeft, ArrowLeftRight, Camera, Check, Clipboard, Computer, LoaderCircle,
  Network, QrCode, Search, ShieldCheck, Smartphone, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { createLocalSyncQrText, parseLocalSyncQrText, type LocalSyncQrPayload } from '@/lib/local-sync-pairing';

export interface PairingPeerPreview {
  address: string;
  deviceId: string;
  deviceName: string;
  deviceType: string;
  fingerprint: string;
}

export interface DiscoveredLocalPeer {
  deviceId: string;
  deviceName: string;
  deviceType: string;
  addresses: string[];
}

export interface HostPairingInfo {
  deviceId: string;
  deviceName: string;
  addresses: string[];
  pairingCode: string;
  fingerprint: string;
  expiresAtMs: number;
  discoveryError?: string;
}

type PairingMode = 'choose' | 'show-qr' | 'scan-qr' | 'nearby' | 'manual';

interface Props {
  open: boolean;
  initialMode?: 'choose' | 'show-qr';
  host?: HostPairingInfo;
  discoveredPeers: DiscoveredLocalPeer[];
  discoveryError?: string;
  discovering?: boolean;
  busy?: boolean;
  connectionAvailable: boolean;
  errorMessage?: string;
  onClose: () => void;
  onRefreshPairingCode?: () => void;
  onEnsureHostForQr?: () => Promise<boolean>;
  onDiscoverPeers: () => void;
  onPreviewPeer: (address: string) => Promise<PairingPeerPreview | undefined>;
  onConnectPeer: (address: string, code: string, fingerprint: string) => Promise<boolean>;
}

const buttonClass = 'min-h-10 rounded-xl';

function isCameraMissing(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError');
}

export function LocalSyncPairingDialog({
  open,
  initialMode = 'choose',
  host,
  discoveredPeers,
  discoveryError,
  discovering = false,
  busy = false,
  connectionAvailable,
  errorMessage,
  onClose,
  onRefreshPairingCode,
  onEnsureHostForQr,
  onDiscoverPeers,
  onPreviewPeer,
  onConnectPeer,
}: Props) {
  const [mode, setMode] = useState<PairingMode>(initialMode);
  const [cameraAvailable, setCameraAvailable] = useState(false);
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerError, setScannerError] = useState<string>();
  const [manualAddress, setManualAddress] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [manualPreview, setManualPreview] = useState<PairingPeerPreview>();
  const [fingerprintConfirmed, setFingerprintConfirmed] = useState(false);
  const [qrPayload, setQrPayload] = useState<LocalSyncQrPayload>();
  const [qrAddress, setQrAddress] = useState('');
  const [qrPreview, setQrPreview] = useState<PairingPeerPreview>();
  const [qrResolving, setQrResolving] = useState(false);
  const [qrImage, setQrImage] = useState('');
  const [qrError, setQrError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState<string>();
  const [clockMs, setClockMs] = useState(() => Date.now());
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerControls = useRef<IScannerControls | undefined>(undefined);
  const processedResult = useRef(false);
  const qrText = useMemo(() => {
    if (!host || !host.addresses.length || !host.pairingCode || !host.fingerprint) return '';
    return createLocalSyncQrText({
      type: 'aew-local-sync-pairing',
      version: 1,
      deviceId: host.deviceId,
      deviceName: host.deviceName,
      addresses: host.addresses,
      pairingCode: host.pairingCode,
      fingerprint: host.fingerprint,
      expiresAtMs: host.expiresAtMs,
    });
  }, [host]);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setManualAddress('');
    setManualCode('');
    setManualPreview(undefined);
    setFingerprintConfirmed(false);
    setQrPayload(undefined);
    setQrAddress('');
    setQrPreview(undefined);
    setQrResolving(false);
    setQrError(undefined);
    setLocalError(undefined);
    setScannerError(undefined);
  }, [open, initialMode]);

  useEffect(() => {
    if (!open || mode !== 'show-qr') return;
    const timer = window.setInterval(() => setClockMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [mode, open]);

  useEffect(() => {
    if (!open || !navigator.mediaDevices?.enumerateDevices) {
      setCameraAvailable(false);
      return;
    }
    let disposed = false;
    void navigator.mediaDevices.enumerateDevices()
      .then((devices) => {
        if (!disposed) setCameraAvailable(devices.some((device) => device.kind === 'videoinput'));
      })
      .catch(() => {
        if (!disposed) setCameraAvailable(false);
      });
    return () => { disposed = true; };
  }, [open]);

  useEffect(() => {
    if (!qrText || mode !== 'show-qr' || !open) {
      setQrImage('');
      return;
    }
    let disposed = false;
    setQrError(undefined);
    void QRCode.toDataURL(qrText, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 280,
      color: { dark: '#132d2b', light: '#ffffff' },
    }).then((image) => {
      if (!disposed) setQrImage(image);
    }).catch(() => {
      if (!disposed) setQrError('تعذر إنشاء رمز الربط. استخدم الربط اليدوي.');
    });
    return () => { disposed = true; };
  }, [mode, open, qrText]);

  useEffect(() => {
    if (!scannerActive || mode !== 'scan-qr' || !videoRef.current) return;
    let disposed = false;
    processedResult.current = false;
    setScannerError(undefined);
    void (async () => {
      try {
        const { BrowserQRCodeReader } = await import('@zxing/browser');
        if (disposed || !videoRef.current) return;
        const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 250 });
        const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current, (result, _error, currentControls) => {
          scannerControls.current = currentControls;
          if (!result || processedResult.current) return;
          processedResult.current = true;
          setScannerActive(false);
          currentControls.stop();
          try {
            const payload = parseLocalSyncQrText(result.getText());
            setQrPayload(payload);
            setQrAddress('');
            setQrPreview(undefined);
            setQrResolving(true);
            setScannerError(undefined);
            void (async () => {
              for (const address of payload.addresses) {
                const preview = await onPreviewPeer(address);
                if (
                  preview
                  && preview.deviceId === payload.deviceId
                  && preview.fingerprint.toLowerCase() === payload.fingerprint.toLowerCase()
                ) {
                  setQrAddress(preview.address);
                  setQrPreview(preview);
                  setQrResolving(false);
                  return;
                }
              }
              setQrResolving(false);
              setScannerError('قُرئ الرمز، لكن لم يمكن تأكيد الجهاز على الشبكة. تحقق من اتصال Wi‑Fi أو استخدم العنوان يدوياً.');
            })();
          } catch (error) {
            setQrResolving(false);
            setScannerError(error instanceof Error ? error.message : 'رمز الربط غير صالح.');
          }
        });
        scannerControls.current = controls;
        if (disposed) controls.stop();
      } catch (error) {
        if (disposed) return;
        setScannerActive(false);
        setCameraAvailable(!isCameraMissing(error));
        setScannerError(isCameraMissing(error)
          ? 'لا توجد كاميرا متاحة. استخدم عرض QR على الجهاز الآخر أو الربط اليدوي.'
          : 'لم يُسمح باستخدام الكاميرا. يمكنك تجربة QR مرة أخرى أو الربط اليدوي.');
      }
    })();
    return () => {
      disposed = true;
      scannerControls.current?.stop();
      scannerControls.current = undefined;
    };
  }, [mode, onPreviewPeer, scannerActive]);

  if (!open) return null;

  const goBack = () => {
    setScannerActive(false);
    scannerControls.current?.stop();
    setMode('choose');
    setLocalError(undefined);
  };

  const verifyManualAddress = async (address = manualAddress, expectedDeviceId?: string) => {
    if (!address.trim()) {
      setLocalError('أدخل عنوان الجهاز أولاً.');
      return;
    }
    setLocalError(undefined);
    setManualPreview(undefined);
    setFingerprintConfirmed(false);
    const preview = await onPreviewPeer(address.trim());
    if (!preview) return;
    if (expectedDeviceId && preview.deviceId !== expectedDeviceId) {
      setLocalError('هوية الجهاز على الشبكة لا تطابق الجهاز الذي ظهر في البحث. أعد البحث قبل المتابعة.');
      return;
    }
    setManualAddress(preview.address);
    setManualPreview(preview);
  };

  const useDiscoveredPeer = (peer: DiscoveredLocalPeer) => {
    const [firstAddress] = peer.addresses;
    if (!firstAddress) return;
    setManualAddress(firstAddress);
    setManualCode('');
    setManualPreview(undefined);
    setFingerprintConfirmed(false);
    setLocalError(undefined);
    setMode('manual');
    void (async () => {
      for (const address of peer.addresses) {
        const preview = await onPreviewPeer(address);
        if (preview?.deviceId !== peer.deviceId) continue;
        setManualAddress(preview.address);
        setManualPreview(preview);
        setLocalError(undefined);
        return;
      }
      setLocalError('لم نتمكن من الوصول إلى أي عنوان لهذا الجهاز. تأكد من الشبكة نفسها وعزل الأجهزة، واسمح للتطبيق في Windows Firewall على شبكة خاصة إذا كان Windows هو المضيف. لا يلزم Hotspot عند استخدام الراوتر نفسه.');
    })();
  };

  const connectScannedPeer = async () => {
    if (!qrPayload || !qrAddress || busy) return;
    const connected = await onConnectPeer(qrAddress, qrPayload.pairingCode, qrPayload.fingerprint);
    if (connected) onClose();
  };

  const connectManualPeer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!manualPreview || !manualCode.trim() || !fingerprintConfirmed || busy) return;
    const connected = await onConnectPeer(manualPreview.address, manualCode.trim(), manualPreview.fingerprint);
    if (connected) onClose();
  };

  const showPairingQr = async () => {
    setLocalError(undefined);
    if (!host) {
      if (!onEnsureHostForQr) {
        setLocalError('إتاحة الجهاز وعرض رمز الربط متاحان في تطبيق سطح المكتب أو أندرويد فقط.');
        return;
      }
      if (!await onEnsureHostForQr()) {
        setLocalError('تعذر إتاحة هذا الجهاز على الشبكة. راجع رسالة الخطأ ثم أعد المحاولة.');
        return;
      }
    }
    setMode('show-qr');
  };

  const copyConnectionInfo = async () => {
    if (!host) return;
    try {
      await navigator.clipboard.writeText([
        `Abu El Wafa Studio · ${host.deviceName}`,
        `Addresses: ${host.addresses.join(', ')}`,
        `Pairing code: ${host.pairingCode}`,
        `Certificate fingerprint: ${host.fingerprint}`,
      ].join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setQrError('تعذر النسخ هنا؛ يمكنك إظهار العنوان والرمز على الشاشة.');
    }
  };

  const detectDevices = () => {
    setLocalError(undefined);
    onDiscoverPeers();
  };

  const pairRequestError = localError ?? scannerError ?? qrError ?? errorMessage;
  const qrCodeExpired = !!host && host.expiresAtMs <= clockMs;

  return (
    <div data-testid="overlay-peer-pairing" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-background/75 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="dialog-peer-pairing-title" data-testid="dialog-peer-pairing" className="w-full max-w-2xl rounded-2xl border border-border bg-card p-5 shadow-xl sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 grid size-10 place-items-center rounded-xl bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]">
              {mode === 'show-qr' ? <QrCode aria-hidden="true" className="size-5" /> : mode === 'scan-qr' ? <Camera aria-hidden="true" className="size-5" /> : <Network aria-hidden="true" className="size-5" />}
            </div>
            <h2 id="dialog-peer-pairing-title" className="font-display text-xl">{mode === 'show-qr' ? 'اعرض رمز الربط' : mode === 'scan-qr' ? 'امسح رمز جهاز آخر' : mode === 'nearby' ? 'أجهزة قريبة' : mode === 'manual' ? 'الربط اليدوي' : 'ربط جهاز جديد'}</h2>
            <p dir="ltr" className="mt-0.5 text-[10px] text-muted-foreground">LOCAL WI-FI · NO CLOUD REQUIRED</p>
          </div>
          <div className="flex items-center gap-2">
            {mode !== 'choose' && <Button type="button" variant="ghost" size="icon" aria-label="رجوع · Back" onClick={goBack} className="rounded-xl"><ArrowLeft aria-hidden="true" className="size-4" /></Button>}
            <Button type="button" variant="ghost" size="icon" data-testid="button-close-peer-pairing" aria-label="إغلاق نافذة الربط · Close pairing dialog" onClick={onClose} className="rounded-xl"><X aria-hidden="true" className="size-4" /></Button>
          </div>
        </div>

        {mode === 'choose' && <>
          <p className="mb-5 text-sm leading-6 text-muted-foreground">اختر طريقة الربط المناسبة. الكاميرا مطلوبة للمسح فقط، ولا يبدأ الاتصال قبل موافقة الجهاز المضيف.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" data-testid="button-pair-show-qr" onClick={() => void showPairingQr()} disabled={busy} className="rounded-xl border border-border bg-secondary/40 p-4 text-start transition-colors hover:border-[hsl(var(--petrol)/.45)] disabled:cursor-wait disabled:opacity-60">
              <QrCode className="mb-3 size-5 text-[hsl(var(--petrol))]" aria-hidden="true" /><span className="block font-medium">اعرض رمز الربط</span><span className="mt-1 block text-xs text-muted-foreground">{host ? 'هذا الجهاز يستقبل اتصالاً الآن' : 'سيتم إتاحة الجهاز أولاً لعرض الرمز'}</span>
            </button>
            {cameraAvailable && <button type="button" data-testid="button-pair-scan-qr" onClick={() => setMode('scan-qr')} className="rounded-xl border border-border bg-secondary/40 p-4 text-start transition-colors hover:border-[hsl(var(--petrol)/.45)]">
              <Camera className="mb-3 size-5 text-[hsl(var(--petrol))]" aria-hidden="true" /><span className="block font-medium">امسح رمز جهاز آخر</span><span className="mt-1 block text-xs text-muted-foreground">سيُطلب إذن الكاميرا عند بدء المسح فقط</span>
            </button>}
            <button type="button" data-testid="button-pair-discover-nearby" onClick={() => { setMode('nearby'); detectDevices(); }} disabled={!connectionAvailable} className="rounded-xl border border-border bg-secondary/40 p-4 text-start transition-colors hover:border-[hsl(var(--petrol)/.45)] disabled:cursor-not-allowed disabled:opacity-55">
              <Search className="mb-3 size-5 text-[hsl(var(--gold))]" aria-hidden="true" /><span className="block font-medium">ابحث عن أجهزة قريبة</span><span className="mt-1 block text-xs text-muted-foreground">على شبكة Wi‑Fi أو نقطة الاتصال نفسها</span>
            </button>
            <button type="button" data-testid="button-pair-manual" onClick={() => setMode('manual')} className="rounded-xl border border-border bg-secondary/40 p-4 text-start transition-colors hover:border-[hsl(var(--petrol)/.45)]">
              <Computer className="mb-3 size-5 text-muted-foreground" aria-hidden="true" /><span className="block font-medium">الربط اليدوي</span><span className="mt-1 block text-xs text-muted-foreground">عنوان IP ورمز الربط؛ بلا كاميرا</span>
            </button>
          </div>
          {!cameraAvailable && <p data-testid="notice-camera-unavailable" className="mt-3 rounded-lg bg-secondary/45 p-3 text-xs leading-5 text-muted-foreground">لا تظهر الكاميرا كخيار متاح على هذا الجهاز. يمكنك عرض QR على الجهاز الآخر، أو البحث عن الأجهزة، أو الربط يدوياً.</p>}
        </>}

        {mode === 'show-qr' && <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(16rem,.8fr)]">
          <div className="flex min-h-64 items-center justify-center rounded-xl border border-border bg-white p-4">
              {!host
              ? <div data-testid="state-local-qr-host-unavailable" className="max-w-56 text-center text-sm leading-6 text-muted-foreground"><Network className="mx-auto mb-2 size-7" />{localError || 'جارٍ إتاحة هذا الجهاز على الشبكة لعرض الرمز…'}</div>
              : qrCodeExpired
                ? <div className="max-w-52 text-center text-sm text-muted-foreground"><QrCode className="mx-auto mb-2 size-7" />انتهت صلاحية الرمز. حدّثه لإنشاء رمز جديد.</div>
                : qrError
                  ? <div data-testid="state-local-qr-error" className="max-w-56 text-center text-sm leading-6 text-destructive">{qrError}</div>
                  : qrImage
                    ? <img data-testid="image-local-pairing-qr" src={qrImage} alt={`رمز ربط ${host.deviceName}`} className="size-64 max-w-full object-contain" />
                    : <div className="text-center text-sm text-muted-foreground"><LoaderCircle className="mx-auto mb-2 size-5 animate-spin" />جارٍ إنشاء الرمز…</div>}
          </div>
          <div className="space-y-3">
            <div className="rounded-xl border border-[hsl(var(--petrol)/.24)] bg-[hsl(var(--petrol)/.06)] p-4">
              <p className="font-medium">{host?.deviceName ?? 'هذا الجهاز'}</p>
              <p className="mt-1 text-xs text-muted-foreground">امسح الرمز من الجهاز الآخر، ثم وافق على طلب الربط هنا.</p>
              <p className="mt-4 text-xs text-muted-foreground">العنوان المحلي</p>
              <div dir="ltr" className="mt-1 space-y-1 font-mono-num text-xs">{host?.addresses.map((address) => <p key={address} className="break-all">{address}</p>)}</div>
              <p className="mt-4 text-xs text-muted-foreground">{qrCodeExpired ? 'انتهت صلاحية رمز الربط' : `رمز مؤقت · ينتهي ${host ? new Intl.DateTimeFormat('ar', { timeStyle: 'short' }).format(new Date(host.expiresAtMs)) : ''}`}</p>
              <p dir="ltr" className="mt-1 font-mono-num text-xl tracking-[.2em]">{qrCodeExpired ? '—' : host?.pairingCode}</p>
            </div>
            {host?.discoveryError && <p className="rounded-lg border border-[hsl(var(--gold)/.25)] p-3 text-xs leading-5 text-muted-foreground">{host.discoveryError} يظل QR والربط اليدوي متاحين.</p>}
            {qrCodeExpired && onRefreshPairingCode && <Button type="button" onClick={onRefreshPairingCode} disabled={busy} className={cn(buttonClass, 'w-full')}><QrCode className="size-4" />تحديث رمز الربط</Button>}
            <Button type="button" variant="outline" onClick={() => void copyConnectionInfo()} disabled={busy || qrCodeExpired} className={cn(buttonClass, 'w-full')}><Clipboard aria-hidden="true" className="size-4" />{copied ? 'تم نسخ بيانات الربط' : 'نسخ بيانات الربط'}</Button>
            <p className="text-xs leading-5 text-muted-foreground">الرمز يحتوي على عنوان الجهاز ورمز مؤقت وبصمة الشهادة فقط. لا يتضمن ملفاتك أو كلمات مرور.</p>
          </div>
        </div>}

        {mode === 'scan-qr' && <div className="space-y-4">
          {!scannerActive && !qrPayload && <div className="rounded-xl border border-dashed border-border bg-secondary/30 p-5 text-center">
            <Camera className="mx-auto mb-3 size-8 text-[hsl(var(--petrol))]" aria-hidden="true" />
            <p className="font-medium">الكاميرا لا تعمل إلا بعد بدء المسح</p>
            <p className="mt-1 text-sm text-muted-foreground">وجّهها إلى رمز الربط الذي يظهر على الجهاز المضيف. إذا لم توجد كاميرا أو منع النظام الإذن، استخدم الربط اليدوي.</p>
            <Button type="button" onClick={() => setScannerActive(true)} disabled={!cameraAvailable} className={cn(buttonClass, 'mt-4')}><Camera aria-hidden="true" className="size-4" />بدء المسح</Button>
          </div>}
          {scannerActive && <video ref={videoRef} data-testid="video-pairing-qr" className="max-h-[55vh] w-full rounded-xl bg-black object-contain" muted playsInline />}
          {qrPayload && <div className="rounded-xl border border-[hsl(var(--petrol)/.26)] bg-[hsl(var(--petrol)/.06)] p-4">
            <p className="flex items-center gap-2 font-medium"><Check className="size-4 text-[hsl(var(--petrol))]" />تمت قراءة رمز الربط</p>
            <p className="mt-2">{qrPreview?.deviceName ?? qrPayload.deviceName}</p>
            <p dir="ltr" className="mt-1 font-mono-num text-xs text-muted-foreground">{qrAddress || qrPayload.addresses.join(' · ')}</p>
            {qrAddress ? <Button type="button" data-testid="button-connect-scanned-peer" onClick={() => void connectScannedPeer()} disabled={!connectionAvailable || busy} className={cn(buttonClass, 'mt-4 w-full')}><ArrowLeftRight className="size-4" aria-hidden="true" />طلب الربط بهذا الجهاز</Button> : qrResolving ? <p className="mt-3 text-xs text-muted-foreground">جارٍ التحقق من هوية الجهاز على الشبكة…</p> : <p className="mt-3 text-xs text-muted-foreground">تعذر التحقق حالياً؛ أعد المسح أو استخدم الربط اليدوي.</p>}
            {cameraAvailable && <Button type="button" variant="outline" onClick={() => { setQrPayload(undefined); setQrAddress(''); setQrPreview(undefined); setQrResolving(false); setScannerError(undefined); setScannerActive(true); }} disabled={busy} className={cn(buttonClass, 'mt-2 w-full')}><Camera className="size-4" aria-hidden="true" />مسح رمز آخر</Button>}
          </div>}
          <Button type="button" variant="outline" onClick={() => setMode('manual')} className={cn(buttonClass, 'w-full')}>الانتقال إلى الربط اليدوي</Button>
        </div>}

        {mode === 'nearby' && <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm leading-6 text-muted-foreground">يظهر هنا الجهاز الذي يتيح الاتصال المحلي الآن. ظهور الجهاز لا يعني الوثوق به؛ سيُتحقق من الشهادة ويحتاج المضيف إلى الموافقة.</p>
            <Button type="button" variant="outline" onClick={detectDevices} disabled={!connectionAvailable || discovering || busy} className={buttonClass}>{discovering ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}بحث مرة أخرى</Button>
          </div>
          {discoveredPeers.length ? <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {discoveredPeers.map((peer) => <div key={peer.deviceId} className="flex flex-wrap items-center gap-3 p-3.5">
              <span className="grid size-10 place-items-center rounded-xl bg-secondary text-[hsl(var(--petrol))]"><DeviceTypeIcon type={peer.deviceType} /></span>
              <div className="min-w-0 flex-1"><p className="font-medium">{peer.deviceName}</p><p dir="ltr" className="mt-1 break-all font-mono-num text-xs text-muted-foreground">{peer.addresses.join(' · ')}</p></div>
              <Button type="button" data-testid={`button-use-discovered-peer-${peer.deviceId}`} onClick={() => useDiscoveredPeer(peer)} disabled={busy} className={buttonClass}>اختيار الجهاز</Button>
            </div>)}
          </div> : <div data-testid="state-nearby-peers-empty" className="rounded-xl border border-dashed border-border bg-secondary/25 p-5 text-center">
            <Network className="mx-auto mb-2 size-7 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">{discovering ? 'جارٍ البحث عن أجهزة قريبة…' : 'لم يظهر جهاز قريب'}</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{discoveryError || 'تأكد أن الجهاز الآخر أتاح الاتصال وأن الجهازين على الشبكة نفسها. إذا كان Windows هو المضيف، اسمح للتطبيق عبر جدار الحماية على شبكة خاصة. لا تحتاج إلى Hotspot عند استخدام الراوتر نفسه؛ ويمكنك الربط عبر QR أو عنوان IP.'}</p>
          </div>}
        </div>}

        {mode === 'manual' && <form data-testid="form-peer-pairing" onSubmit={connectManualPeer} className="space-y-4">
          <p className="text-sm leading-6 text-muted-foreground">أدخل عنوان الجهاز ورمز الربط الظاهر على المضيف. تحقّق من بصمة الشهادة في قسم الأمان قبل إرسال الرمز.</p>
          <div>
            <label htmlFor="peer-address" className="mb-1.5 block text-sm font-medium">عنوان IP أو اسم الجهاز والمنفذ <span dir="ltr" className="ms-1 text-[10px] font-normal text-muted-foreground">Local IP or host and port</span></label>
            <div className="flex gap-2">
              <input id="peer-address" data-testid="input-peer-address" aria-label="عنوان IP أو اسم الجهاز والمنفذ · Local IP or host and port" autoComplete="off" dir="ltr" value={manualAddress} onChange={(event) => { setManualAddress(event.target.value); setManualPreview(undefined); setFingerprintConfirmed(false); }} placeholder="192.168.1.15:43872 or laptop.local" className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-[hsl(var(--ring)/.18)]" />
              <Button type="button" variant="outline" onClick={() => void verifyManualAddress()} disabled={!connectionAvailable || !manualAddress.trim() || busy} className={cn(buttonClass, 'shrink-0')}><ShieldCheck className="size-4" />تحقق</Button>
            </div>
          </div>
          <div>
            <label htmlFor="peer-pairing-code" className="mb-1.5 block text-sm font-medium">رمز الربط المؤقت <span dir="ltr" className="ms-1 text-[10px] font-normal text-muted-foreground">Temporary pairing code</span></label>
            <input id="peer-pairing-code" data-testid="input-peer-pairing-code" aria-label="رمز الربط · Pairing code" autoComplete="off" inputMode="numeric" maxLength={8} dir="ltr" value={manualCode} onChange={(event) => setManualCode(event.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="12345678" className="h-11 w-full rounded-xl border border-input bg-background px-3 font-mono-num text-lg tracking-[.2em] outline-none focus:border-ring" />
          </div>
          <details data-testid="details-pairing-security" className="rounded-xl border border-border bg-secondary/25 p-3.5">
            <summary className="cursor-pointer text-sm font-medium">إعدادات الأمان المتقدمة</summary>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">يتحقق التطبيق من الشهادة عبر اتصال TLS قبل إرسال رمز الربط. قارن البصمة الظاهرة هنا بما يعرضه المضيف؛ لا يلزم نسخها أو كتابتها.</p>
            {manualPreview ? <div className="mt-3 rounded-lg border border-border bg-background/60 p-3">
              <p className="text-sm font-medium">{manualPreview.deviceName}</p>
              <p dir="ltr" data-testid="text-peer-preview-fingerprint" className="mt-2 break-all font-mono-num text-xs leading-5">{manualPreview.fingerprint}</p>
              <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs leading-5">
                <input data-testid="checkbox-fingerprint-confirmed" type="checkbox" checked={fingerprintConfirmed} onChange={(event) => setFingerprintConfirmed(event.target.checked)} disabled={busy} className="mt-1 size-4 shrink-0 accent-[hsl(var(--petrol))]" />
                <span>قارنت البصمة بشاشة المضيف وهي متطابقة.</span>
              </label>
            </div> : <Button type="button" variant="outline" onClick={() => void verifyManualAddress()} disabled={!connectionAvailable || !manualAddress.trim() || busy} className={cn(buttonClass, 'mt-3 w-full')}><ShieldCheck className="size-4" />تحقق من بصمة المضيف</Button>}
          </details>
          {pairRequestError && <p role="alert" data-testid="text-pairing-error" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs leading-5 text-destructive">{pairRequestError}</p>}
          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Button type="button" variant="outline" onClick={onClose} className={buttonClass}>إغلاق</Button>
            <Button type="submit" data-testid="button-connect-peer" disabled={!connectionAvailable || !manualPreview || !manualCode.trim() || !fingerprintConfirmed || busy} className={buttonClass}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowLeftRight className="size-4" />}طلب الاتصال</Button>
          </div>
        </form>}

        {mode !== 'manual' && pairRequestError && <p role="alert" data-testid="text-pairing-error" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs leading-5 text-destructive">{pairRequestError}</p>}
        {mode !== 'choose' && mode !== 'manual' && <div className="mt-4 flex justify-start border-t border-border pt-4"><Button type="button" variant="outline" onClick={goBack} className={buttonClass}>عودة لطرق الربط <ArrowLeft aria-hidden="true" className="size-4" /></Button></div>}
      </section>
    </div>
  );
}

function DeviceTypeIcon({ type }: { type: string }) {
  if (/android|tablet|ipad|phone|iphone/i.test(type)) return <Smartphone className="size-5" aria-hidden="true" />;
  if (/windows|desktop|computer|linux|mac/i.test(type)) return <Computer className="size-5" aria-hidden="true" />;
  return <Network className="size-5" aria-hidden="true" />;
}
