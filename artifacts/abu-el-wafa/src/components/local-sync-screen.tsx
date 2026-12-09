import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import {
  AlertCircle, ArrowDownUp, ArrowLeft, ArrowLeftRight, Check, ChevronLeft, CircleHelp,
  Clock3, CloudOff, Computer, Download, Folder, FolderPlus, History, Laptop, LoaderCircle, LockKeyhole,
  Network, RefreshCw, Router, ScanLine, Search, Send, Settings2, ShieldCheck, Smartphone, Square,
  X, Wifi, WifiOff,
  QrCode,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LocalSyncPairingDialog, type DiscoveredLocalPeer, type PairingPeerPreview } from '@/components/local-sync-pairing-dialog';
import { cn } from '@/lib/utils';

export type LocalSyncConnectionState = 'offline' | 'permission-required' | 'starting' | 'host' | 'connecting' | 'connected' | 'disconnected' | 'error';
export type LocalSyncTransferState = 'queued' | 'transferring' | 'paused' | 'complete' | 'failed' | 'cancelled';
export type LocalSyncChangeKind = 'add' | 'update' | 'delete' | 'conflict';
export type LocalSyncHistoryState = 'complete' | 'failed' | 'cancelled' | 'interrupted';

export interface LocalSyncDevice {
  id: string;
  name: string;
  deviceType: 'computer' | 'tablet' | 'phone' | 'unknown';
  trusted: boolean;
  status: 'online' | 'offline' | 'pending';
  lastSeenLabel?: string;
  addressLabel?: string;
}
export interface LocalSyncPairRequest {
  id: string;
  deviceName: string;
  deviceType: LocalSyncDevice['deviceType'];
  verificationCode?: string;
  createdAtLabel?: string;
}
export interface LocalSyncShare {
  id: string;
  name: string;
  pathLabel: string;
  itemCount?: number;
}
export interface RemoteShare {
  id: string;
  name: string;
  pathLabel?: string;
  itemCount?: number;
}
export interface LocalSyncRemoteEntry {
  id: string;
  name: string;
  kind: 'folder' | 'file';
  detailLabel?: string;
}
export interface LocalSyncTransfer {
  id: string;
  name: string;
  direction: 'send' | 'receive';
  state: LocalSyncTransferState;
  progressPercent?: number;
  detailLabel?: string;
}
export interface LocalSyncChange {
  id: string;
  path: string;
  kind: LocalSyncChangeKind;
  detailLabel?: string;
  selected: boolean;
}
export interface LocalSyncConflict {
  id: string;
  path: string;
  localLabel: string;
  remoteLabel: string;
}
export interface LocalSyncHistoryEntry {
  id: string;
  title: string;
  state: LocalSyncHistoryState;
  detailLabel?: string;
  timestampLabel?: string;
}

export interface LocalSyncScreenProps {
  connectionState: LocalSyncConnectionState;
  devices: LocalSyncDevice[];
  pairingRequests: LocalSyncPairRequest[];
  shares: LocalSyncShare[];
  remoteShares: RemoteShare[];
  remoteDeviceId?: string;
  selectedRemoteDeviceId?: string;
  selectedRemoteShareId?: string;
  selectedLocalSyncShareId?: string;
  selectedRemoteSyncShareId?: string;
  remotePath: string;
  remoteEntries: LocalSyncRemoteEntry[];
  transfers: LocalSyncTransfer[];
  localDestinationLabel?: string;
  syncPreview?: { id: string; changes: LocalSyncChange[]; conflicts: LocalSyncConflict[]; summaryLabel?: string };
  history: LocalSyncHistoryEntry[];
  permissionMessage?: string;
  errorMessage?: string;
  busy?: boolean;
  syncApplying?: boolean;
  hostAddressLabel?: string;
  hostAddresses?: string[];
  hostActive?: boolean;
  hostDeviceId?: string;
  hostDeviceName?: string;
  hostPairingCode?: string;
  hostPairingCodeExpiryLabel?: string;
  hostPairingCodeExpiresAtMs?: number;
  hostFingerprintLabel?: string;
  hostDiscoveryError?: string;
  discoveredPeers?: DiscoveredLocalPeer[];
  discoveryError?: string;
  discoveringPeers?: boolean;
  onRefresh?: () => void;
  onDisconnectBrowser?: () => void;
  onStartLocalHost?: () => void;
  onStopLocalHost?: () => void;
  onBeginPairing?: () => Promise<boolean>;
  onEnsureHostForQr?: () => Promise<boolean>;
  onConnectPeer?: (address: string, code: string, fingerprint: string) => Promise<boolean>;
  onPreviewPeer?: (address: string) => Promise<PairingPeerPreview | undefined>;
  onDiscoverPeers?: () => void;
  onRefreshPairingCode?: () => void;
  onCancelPairing?: (requestId: string) => void;
  onApprovePairing?: (requestId: string) => void;
  onRejectPairing?: (requestId: string) => void;
  onRevokeDevice?: (deviceId: string) => void;
  onRenameDevice?: (deviceId: string, name: string) => void;
  onAddShare?: () => void;
  onRemoveShare?: (shareId: string) => void;
  onSelectRemoteShare?: (shareId: string) => void;
  onSelectRemoteDevice: (deviceId: string) => void;
  onSelectSyncShares?: (localShareId: string, remoteShareId: string) => void;
  onBrowseRemotePath?: (path: string) => void;
  onSelectLocalDestination?: () => void;
  onSelectLocalFileForUpload?: () => void;
  onStartTransfer?: (entryId: string, direction: 'send' | 'receive') => void;
  onCancelTransfer?: (transferId: string) => void;
  onRetryTransfer?: (transferId: string) => void;
  onCreateSyncPreview?: () => void;
  onRefreshSyncPreview?: () => void;
  onApplySelectedChanges?: (previewId: string, changeIds: string[]) => void;
  onResolveConflict?: (conflictId: string, resolution: 'keep-local' | 'keep-remote') => void;
  onClearHistory?: () => void;
  onRetryHistory?: (historyId: string) => void;
}

const actionClass = 'min-h-9 rounded-xl font-medium';
const sublabel = 'block text-[10px] font-normal tracking-wide text-muted-foreground';

function SectionTitle({ icon: Icon, title, en, count }: { icon: typeof Wifi; title: string; en: string; count?: number }) {
  return <div className="mb-4 flex items-center justify-between gap-3">
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]"><Icon aria-hidden="true" className="size-[18px]" /></span>
      <div><h2 className="font-display text-lg leading-tight">{title}</h2><span dir="ltr" className={sublabel}>{en}</span></div>
    </div>
    {count !== undefined && <span className="rounded-full bg-secondary px-2.5 py-1 font-mono-num text-xs text-muted-foreground">{count}</span>}
  </div>;
}

function DeviceIcon({ type, className }: { type: LocalSyncDevice['deviceType']; className?: string }) {
  const Icon = type === 'computer' ? Computer : type === 'tablet' ? Laptop : type === 'phone' ? Smartphone : Network;
  return <Icon aria-hidden="true" className={className ?? 'size-5'} />;
}

export function LocalSyncScreen(props: LocalSyncScreenProps) {
  const [, navigate] = useLocation();
  const {
    connectionState, devices, pairingRequests, shares, remoteShares, remoteDeviceId, selectedRemoteShareId, remotePath, remoteEntries, transfers,
    localDestinationLabel, syncPreview, history, permissionMessage, errorMessage, busy = false, hostAddressLabel,
  } = props;
  const [activeTab, setActiveTab] = useState<'devices' | 'browse' | 'transfers' | 'sync' | 'history' | 'settings'>('devices');
  const [selectedChanges, setSelectedChanges] = useState<string[]>([]);
  const [renameValues, setRenameValues] = useState<Record<string, string>>({});
  const [browsePath, setBrowsePath] = useState(remotePath);
  const [pairDialogOpen, setPairDialogOpen] = useState(false);
  const [pairDialogInitialMode, setPairDialogInitialMode] = useState<'choose' | 'show-qr'>('choose');
  const connected = connectionState === 'connected';
  const hostActive = props.hostActive ?? connectionState === 'host';
  const isBusy = busy || connectionState === 'starting' || connectionState === 'connecting';
  const selectedBrowserShare = remoteShares.find((share) => share.id === selectedRemoteShareId);
  const selectedLocalSyncShare = shares.find((share) => share.id === props.selectedLocalSyncShareId);
  const selectedRemoteSyncShare = remoteShares.find((share) => share.id === props.selectedRemoteSyncShareId);
  const syncRootsSelected = !!selectedLocalSyncShare && !!selectedRemoteSyncShare;
  const stateLabel: Record<LocalSyncConnectionState, [string, string]> = {
    offline: ['غير متصل', 'Offline'], 'permission-required': ['الإذن مطلوب', 'Permission required'], starting: ['جارٍ تجهيز استقبال الاتصال', 'Starting local receiver'],
    host: ['هذا الجهاز يشارك على الشبكة المحلية', 'Hosting on local network'], connecting: ['جارٍ طلب الاتصال', 'Connecting'], connected: ['متصل بالجهاز المحدد', 'Connected to selected device'],
    disconnected: ['انقطع الاتصال', 'Disconnected'], error: ['تعذر الاتصال', 'Connection issue'],
  };
  useEffect(() => {
    setSelectedChanges(syncPreview?.changes.filter((change) => change.selected && change.kind !== 'delete').map((change) => change.id) ?? []);
  }, [syncPreview?.id]);
  const selectedCount = selectedChanges.length;
  const selectedAvailable = useMemo(() => (syncPreview?.changes ?? []).filter((change) => selectedChanges.includes(change.id)).map((change) => change.id), [syncPreview, selectedChanges]);
  const canBrowse = connected && !!selectedBrowserShare && !!props.onBrowseRemotePath;
  const canSync = connected && syncRootsSelected && !!props.onSelectSyncShares;
  const statusTone = connectionState === 'connected' || connectionState === 'host' ? 'border-[hsl(var(--petrol)/.32)] bg-[hsl(var(--petrol)/.10)]' :
    connectionState === 'error' || connectionState === 'permission-required' ? 'border-destructive/30 bg-destructive/10' :
      'border-border bg-secondary/65';
  const hostPairingInfo = hostActive
    && props.hostDeviceId
    && props.hostDeviceName
    && props.hostAddresses?.length
    && props.hostPairingCode
    && props.hostPairingCodeExpiresAtMs
    && props.hostFingerprintLabel
    ? {
      deviceId: props.hostDeviceId,
      deviceName: props.hostDeviceName,
      addresses: props.hostAddresses,
      pairingCode: props.hostPairingCode,
      fingerprint: props.hostFingerprintLabel,
      expiresAtMs: props.hostPairingCodeExpiresAtMs,
      discoveryError: props.hostDiscoveryError,
    }
    : undefined;

  const jumpToPath = (path: string) => {
    if (!canBrowse) return;
    setBrowsePath(path);
    props.onBrowseRemotePath?.(path);
  };
  const openPairing = async (mode: 'choose' | 'show-qr' = 'choose') => {
    if (props.onBeginPairing && !await props.onBeginPairing()) return;
    if (mode === 'show-qr' && !hostActive && props.onEnsureHostForQr) {
      if (!await props.onEnsureHostForQr()) return;
    }
    setPairDialogInitialMode(mode);
    setPairDialogOpen(true);
  };
  const retryHistoryState = (state: LocalSyncHistoryState) => state === 'failed' || state === 'interrupted';
  const toggleChange = (id: string) => setSelectedChanges((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  return (
    <div dir="rtl" data-testid="local-sync-screen" className="grain aew-app-wallpaper-surface min-h-[100dvh] bg-background text-foreground">
      <header className="border-b border-border bg-sidebar/90">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-7">
          <div className="flex items-center gap-3">
            <Button type="button" variant="outline" size="icon" data-testid="button-back-to-main"
              aria-label="العودة إلى القائمة الرئيسية · Back to main library"
              title="العودة إلى القائمة الرئيسية · Back to main library"
              onClick={() => navigate('/')} className="size-10 shrink-0 rounded-xl">
              <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
            </Button>
            <span className="grid size-11 place-items-center rounded-2xl border border-[hsl(var(--gold)/.28)] bg-[hsl(var(--gold)/.10)] text-gold-contrast"><ArrowLeftRight aria-hidden="true" className="size-5" /></span>
            <div><h1 className="font-display text-2xl leading-tight sm:text-[1.7rem]">المزامنة المحلية</h1><p dir="ltr" className="text-[10px] tracking-[.14em] text-muted-foreground">LOCAL SYNC · ABU EL WAFA STUDIO</p></div>
          </div>
          <div className="flex items-center gap-2">
            <div data-testid="status-local-connection" role="status" aria-live="polite" className={cn('flex min-h-10 items-center gap-2 rounded-full border px-3 text-xs', statusTone)}>
              {isBusy ? <LoaderCircle className="size-4 animate-spin text-[hsl(var(--gold))]" aria-hidden="true" /> : connected || hostActive ? <span className="size-2 rounded-full bg-[hsl(var(--petrol))]" /> : <WifiOff className="size-4 text-muted-foreground" aria-hidden="true" />}
              <span>{stateLabel[connectionState][0]}<span dir="ltr" className="ms-1 text-muted-foreground">· {stateLabel[connectionState][1]}</span></span>
            </div>
            {props.onDisconnectBrowser && <Button type="button" variant="outline" size="sm" data-testid="button-disconnect-local-browser" onClick={props.onDisconnectBrowser} className="min-h-9 rounded-lg text-xs">فصل Chrome</Button>}
            <Button variant="outline" size="icon" data-testid="button-refresh-local-sync" aria-label="تحديث الحالة · Refresh status" title="تحديث الحالة · Refresh status" onClick={props.onRefresh} disabled={!props.onRefresh || isBusy} className={actionClass}><RefreshCw aria-hidden="true" className="size-4" /></Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-7 sm:py-8">
        <section className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-card px-5 py-5 sm:px-7 sm:py-6">
            <div className="pointer-events-none absolute -left-12 -top-16 size-56 rounded-full border border-[hsl(var(--petrol)/.14)]" />
            <div className="pointer-events-none absolute -left-4 -top-8 size-40 rounded-full border border-[hsl(var(--gold)/.16)]" />
            <div className="relative max-w-3xl">
              <p className="mb-2 text-xs font-semibold tracking-wide text-[hsl(var(--gold))]">بين أجهزتك فقط <span dir="ltr" className="ms-1 font-normal opacity-80">· Your devices only</span></p>
              <h2 className="font-display text-2xl leading-snug sm:text-3xl">ملفاتك تنتقل مباشرة،<br className="hidden sm:block" /> من جهاز إلى جهاز.</h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">يتصل الجهازان مباشرة عبر Wi‑Fi المشترك أو الراوتر؛ التطبيق لا ينشئ Hotspot. إذا لم توجد شبكة مشتركة، يمكن تشغيل Hotspot يدوياً كخيار بديل. لا حساب سحابياً ولا خادماً وسيطاً، ولا يبدأ نقل ملف أو تطبيق مزامنة قبل اختيارك.</p>
              <div className="mt-5 flex flex-wrap gap-2.5">
                {hostActive ? <Button data-testid="button-stop-local-host" variant="outline" onClick={props.onStopLocalHost} disabled={!props.onStopLocalHost || isBusy} className={actionClass}><WifiOff className="size-4" aria-hidden="true" /> إيقاف المشاركة <span dir="ltr" className="text-[10px] opacity-70">Stop host</span></Button> :
                  <Button data-testid="button-start-local-host" onClick={props.onStartLocalHost} disabled={!props.onStartLocalHost || isBusy} className={actionClass}><Wifi className="size-4" aria-hidden="true" /> إتاحة هذا الجهاز <span dir="ltr" className="text-[10px] opacity-80">Make available</span></Button>}
                <Button data-testid="button-begin-pairing" variant="secondary" onClick={() => void openPairing()} disabled={isBusy} className={actionClass}><ScanLine className="size-4" aria-hidden="true" /> ربط جهاز <span dir="ltr" className="text-[10px] opacity-75">Pair device</span></Button>
              </div>
              {hostActive && <div data-testid="panel-host-pairing-info" className="mt-3 flex flex-wrap items-center gap-2">
                {hostAddressLabel && <p data-testid="text-local-host-address" dir="ltr" className="inline-flex rounded-md bg-secondary/80 px-2.5 py-1 font-mono-num text-xs text-muted-foreground">{hostAddressLabel}</p>}
                {props.hostPairingCode && <p data-testid="text-host-pairing-code" className="inline-flex items-center gap-2 rounded-md bg-[hsl(var(--gold)/.10)] px-2.5 py-1 text-xs text-foreground"><span>رمز الربط</span><span dir="ltr" className="font-mono-num tracking-[.15em]">{props.hostPairingCode}</span>{props.hostPairingCodeExpiryLabel && <span data-testid="text-host-pairing-code-expiry" className="text-muted-foreground">{props.hostPairingCodeExpiryLabel}</span>}</p>}
                {props.hostFingerprintLabel && <p data-testid="text-host-fingerprint" className="inline-flex min-w-0 items-center gap-2 rounded-md bg-secondary/80 px-2.5 py-1 text-xs"><span className="shrink-0 text-muted-foreground">بصمة شهادة المضيف</span><span dir="ltr" className="break-all font-mono-num text-foreground">{props.hostFingerprintLabel}</span></p>}
                <Button variant="outline" size="sm" data-testid="button-show-host-pairing-qr" onClick={() => void openPairing('show-qr')} disabled={isBusy} className="min-h-8 rounded-lg text-xs"><QrCode className="size-3.5" aria-hidden="true" /> عرض QR</Button>
                {props.onRefreshPairingCode && <Button variant="outline" size="sm" data-testid="button-refresh-pairing-code" onClick={props.onRefreshPairingCode} disabled={isBusy} className="min-h-8 rounded-lg text-xs"><RefreshCw className="size-3.5" aria-hidden="true" /> تحديث الرمز</Button>}
                {!props.hostPairingCode && props.hostPairingCodeExpiryLabel && <span data-testid="text-host-pairing-code-expiry" className="text-xs text-muted-foreground">{props.hostPairingCodeExpiryLabel}</span>}
              </div>}
            </div>
          </div>

          <div data-testid="panel-local-safety" className="rounded-2xl border border-[hsl(var(--gold)/.25)] bg-[hsl(var(--gold)/.06)] p-5">
            <div className="mb-3 flex items-center gap-2 text-[hsl(var(--gold))]"><ShieldCheck aria-hidden="true" className="size-5" /><h2 className="font-semibold">اتصال واضح الحدود</h2></div>
            <p className="text-sm leading-6 text-muted-foreground">للربط يدوياً، أدخل عنوان IP للمضيف وقارن بصمة الشهادة الظاهرة على شاشته. لا تُرسل رمز الربط إلا بعد تطابق البصمة. عند استخدام الراوتر نفسه لا تشغّل Hotspot. عزل الأجهزة في الراوتر قد يمنع الاتصال؛ وإذا كان Windows هو المضيف، اسمح للتطبيق عبر Windows Defender Firewall على شبكة خاصة فقط، ولا توقف الجدار الناري أو تفتح منفذاً عاماً.</p>
            <div className="mt-4 flex items-start gap-2 border-t border-[hsl(var(--gold)/.18)] pt-3 text-xs leading-5 text-muted-foreground"><LockKeyhole aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[hsl(var(--gold))]" /><span>تظهر هنا الأجهزة والملفات فقط عندما يوفّر التطبيق حالتها الفعلية.</span></div>
          </div>
        </section>

        {(connectionState === 'permission-required' || permissionMessage) && <div data-testid="state-local-permission" role="status" className="mb-4 flex items-start gap-3 rounded-xl border border-[hsl(var(--gold)/.35)] bg-[hsl(var(--gold)/.08)] p-4 text-sm"><CircleHelp aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[hsl(var(--gold))]" /><div><p className="font-semibold">يلزم إذن من النظام قبل المتابعة</p><p className="mt-1 text-muted-foreground">{permissionMessage ?? 'لم يمنح النظام الإذن اللازم للاتصال المحلي بعد.'}</p></div></div>}
        {(connectionState === 'error' || errorMessage) && <div data-testid="state-local-error" role="alert" className="mb-4 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm"><AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" /><div><p className="font-semibold">تعذّر إكمال الاتصال</p><p className="mt-1 text-muted-foreground">{errorMessage ?? 'لم يكتمل الاتصال. تحقق من الشبكة ثم أعد المحاولة.'}</p></div></div>}

        <nav aria-label="أقسام المزامنة المحلية · Local sync sections" className="mb-5 flex gap-1 overflow-x-auto border-b border-border pb-2">
          {([
            ['devices', 'أجهزتي', 'My devices', Smartphone],
            ['browse', 'تصفح جهاز', 'Browse device', Folder],
            ['transfers', 'نقل الملفات', 'File transfers', ArrowDownUp],
            ['sync', 'مزامنة يدوية', 'Manual sync', RefreshCw],
            ['history', 'سجل النقل', 'Transfer history', History],
            ['settings', 'إعدادات الاتصال', 'Connection settings', Settings2],
          ] as const).map(([id, ar, en, Icon]) => <button key={id} type="button" data-testid={`tab-local-sync-${id}`} aria-current={activeTab === id ? 'page' : undefined} onClick={() => setActiveTab(id)} className={cn('flex min-h-11 shrink-0 items-center gap-2 rounded-t-xl border-b-2 px-3 text-start text-sm transition-colors', activeTab === id ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.08)] text-foreground' : 'border-transparent text-muted-foreground hover:bg-secondary/70 hover:text-foreground')}><Icon aria-hidden="true" className="size-4" /><span>{ar}<span dir="ltr" className="ms-1.5 hidden text-[10px] opacity-65 sm:inline">{en}</span></span></button>)}
        </nav>

        {activeTab === 'devices' && <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,.75fr)]">
          <Card className="border-card-border bg-card p-5 sm:p-6">
            <SectionTitle icon={Smartphone} title="أجهزتي الموثوقة" en="MY DEVICES" count={devices.length} />
            {!devices.length ? <div data-testid="state-devices-empty" className="rounded-xl border border-dashed border-border bg-secondary/30 px-5 py-9 text-center"><Network aria-hidden="true" className="mx-auto mb-3 size-7 text-muted-foreground" /><p className="font-medium">لا توجد أجهزة مضافة بعد</p><p className="mt-1 text-sm text-muted-foreground">ابدأ بإتاحة جهاز على الشبكة المحلية، ثم اطلب ربط جهاز آخر.</p><p dir="ltr" className="mt-1 text-xs text-muted-foreground/75">No paired devices yet</p></div> :
              <div className="divide-y divide-border">{devices.map((device) => <div key={device.id} data-testid={`row-sync-device-${device.id}`} className="flex flex-wrap items-center gap-3 py-4 first:pt-1">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-[hsl(var(--petrol))]"><DeviceIcon type={device.deviceType} /></span>
                <div className="min-w-[9rem] flex-1"><div className="flex items-center gap-2"><p className="font-medium">{device.name}</p><span className={cn('rounded-full px-2 py-0.5 text-[10px]', device.status === 'online' ? 'bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]' : device.status === 'pending' ? 'bg-[hsl(var(--gold)/.14)] text-gold-contrast' : 'bg-secondary text-muted-foreground')}>{device.status === 'online' ? 'متاح · Available' : device.status === 'pending' ? 'بانتظار الربط · Pending' : 'غير متصل · Offline'}</span></div><p className="mt-1 text-xs text-muted-foreground">{device.trusted ? 'جهاز موثوق' : 'لم يُعتمد بعد'}{device.lastSeenLabel ? ` · ${device.lastSeenLabel}` : ''}{device.addressLabel ? ` · ${device.addressLabel}` : ''}</p></div>
                <div className="flex items-center gap-2">
                  <Button variant={props.selectedRemoteDeviceId === device.id ? 'default' : 'outline'} size="sm" data-testid={`button-select-device-${device.id}`} aria-pressed={props.selectedRemoteDeviceId === device.id} aria-label={`${props.selectedRemoteDeviceId === device.id ? 'الجهاز المحدد' : 'اختيار هذا الجهاز'}: ${device.name} · ${props.selectedRemoteDeviceId === device.id ? 'Selected peer' : 'Select/connect to peer'}`} onClick={() => props.onSelectRemoteDevice(device.id)} disabled={isBusy || !device.trusted} className={cn(actionClass, 'min-w-28')}>
                    {props.selectedRemoteDeviceId === device.id ? <><Check className="size-4" aria-hidden="true" /> الجهاز المحدد <span dir="ltr" className="text-[10px] opacity-75">Selected</span></> : <>اختيار الجهاز <span dir="ltr" className="text-[10px] opacity-75">Select peer</span></>}
                  </Button>
                  <input aria-label={`اسم الجهاز ${device.name} · Device name`} data-testid={`input-rename-device-${device.id}`} value={renameValues[device.id] ?? device.name} onChange={(event) => setRenameValues((prev) => ({ ...prev, [device.id]: event.target.value }))} className="h-9 w-32 rounded-lg border border-input bg-background px-2 text-xs outline-none focus:border-ring sm:w-40" />
                  <Button variant="outline" size="sm" data-testid={`button-rename-device-${device.id}`} onClick={() => props.onRenameDevice?.(device.id, (renameValues[device.id] ?? device.name).trim())} disabled={!props.onRenameDevice || !((renameValues[device.id] ?? device.name).trim()) || (renameValues[device.id] ?? device.name) === device.name} className={actionClass}>تسمية</Button>
                  {device.trusted && <Button variant="ghost" size="sm" data-testid={`button-revoke-device-${device.id}`} onClick={() => props.onRevokeDevice?.(device.id)} disabled={!props.onRevokeDevice || busy} className="min-h-9 rounded-xl text-destructive">إلغاء الثقة</Button>}
                </div>
              </div>)}</div>}
          </Card>
          <div className="space-y-5">
            <Card className="border-card-border bg-card p-5">
              <SectionTitle icon={ScanLine} title="طلبات الربط" en="PAIRING REQUESTS" count={pairingRequests.length} />
              {!pairingRequests.length ? <div data-testid="state-pairing-empty" className="rounded-xl bg-secondary/45 px-4 py-5 text-sm text-muted-foreground">لا توجد طلبات معلّقة.<span dir="ltr" className="ms-1 text-xs">No pending requests.</span></div> :
                <div className="space-y-3">{pairingRequests.map((request) => <div data-testid={`card-pairing-request-${request.id}`} key={request.id} className="rounded-xl border border-[hsl(var(--gold)/.25)] bg-[hsl(var(--gold)/.05)] p-3.5"><div className="flex items-center gap-2"><DeviceIcon type={request.deviceType} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{request.deviceName}</p><p className="text-xs text-muted-foreground">{request.createdAtLabel ?? 'طلب ربط وارد · Incoming request'}</p></div></div>{request.verificationCode && <p data-testid={`text-pairing-code-${request.id}`} dir="ltr" className="my-3 rounded-md bg-background/70 px-3 py-2 text-center font-mono-num text-lg tracking-[.25em]">{request.verificationCode}</p>}<div className="flex gap-2"><Button size="sm" data-testid={`button-approve-pairing-${request.id}`} onClick={() => props.onApprovePairing?.(request.id)} disabled={!props.onApprovePairing || busy} className="min-h-9 flex-1 rounded-lg"><Check className="size-4" aria-hidden="true" /> موافقة</Button><Button size="sm" variant="outline" data-testid={`button-reject-pairing-${request.id}`} onClick={() => props.onRejectPairing?.(request.id)} disabled={!props.onRejectPairing || busy} className="min-h-9 rounded-lg">رفض</Button><Button size="sm" variant="ghost" data-testid={`button-cancel-pairing-${request.id}`} onClick={() => props.onCancelPairing?.(request.id)} disabled={!props.onCancelPairing || busy} className="min-h-9 rounded-lg"><X className="size-4" aria-hidden="true" /><span className="sr-only">إلغاء الطلب</span></Button></div></div>)}</div>}
            </Card>
            <Card className="border-card-border bg-card p-5">
              <SectionTitle icon={Folder} title="المجلدات المشتركة" en="SHARED FOLDERS" count={shares.length} />
              {!shares.length ? <div data-testid="state-shares-empty" className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">لم تختر مجلدات للمشاركة.<span dir="ltr" className="ms-1 text-xs">No selected shares.</span></div> :
                <div className="mb-3 space-y-2">{shares.map((share) => <div key={share.id} data-testid={`row-shared-folder-${share.id}`} className="flex items-center gap-2 rounded-lg bg-secondary/55 px-3 py-2.5"><Folder className="size-4 shrink-0 text-[hsl(var(--gold))]" aria-hidden="true" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{share.name}</p><p dir="ltr" className="truncate text-[10px] text-muted-foreground">{share.pathLabel}{share.itemCount !== undefined ? ` · ${share.itemCount} items` : ''}</p></div><Button variant="ghost" size="icon" data-testid={`button-remove-share-${share.id}`} aria-label={`إزالة المشاركة ${share.name} · Remove share`} onClick={() => props.onRemoveShare?.(share.id)} disabled={!props.onRemoveShare || busy} className="size-8 rounded-lg text-muted-foreground hover:text-destructive"><X className="size-4" aria-hidden="true" /></Button></div>)}</div>}
              <Button variant="outline" data-testid="button-add-share" onClick={props.onAddShare} disabled={!props.onAddShare || busy} className={cn(actionClass, 'w-full')}><FolderPlus className="size-4" aria-hidden="true" /> اختيار مجلد للمشاركة <span dir="ltr" className="text-[10px] opacity-65">Select folder</span></Button>
              <p className="mt-2 text-[11px] leading-5 text-muted-foreground">المشاركة تقتصر على المجلدات التي تختارها صراحةً.</p>
            </Card>
          </div>
        </div>}

        {activeTab === 'browse' && <Card className="border-card-border bg-card p-5 sm:p-6">
          <SectionTitle icon={Folder} title="تصفح جهاز آخر" en="BROWSE DEVICE" />
          {!connected ? <div data-testid="state-browse-disconnected" className="grid min-h-52 place-items-center rounded-xl border border-dashed border-border bg-secondary/25 px-5 text-center"><div><WifiOff aria-hidden="true" className="mx-auto mb-3 size-7 text-muted-foreground" /><p className="font-medium">لا يوجد جهاز متصل للتصفح</p><p className="mt-1 text-sm text-muted-foreground">اربط جهازاً أولاً؛ ستظهر محتويات المجلدات المشتركة التي اختارها ذلك الجهاز فقط.</p></div></div> :
            <><div className="mb-4 grid gap-3 rounded-xl bg-secondary/45 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
               <label className="min-w-0"><span className="mb-1.5 block text-xs font-medium">المجلد المشترك على الجهاز الآخر <span dir="ltr" className="ms-1 text-[10px] text-muted-foreground">Remote shared root</span></span><select data-testid="select-remote-share" aria-label="اختر مجلداً مشتركاً على الجهاز الآخر · Select a remote shared folder" value={selectedRemoteShareId ?? ''} onChange={(event) => props.onSelectRemoteShare?.(event.target.value)} disabled={!props.onSelectRemoteShare || isBusy} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-ring"><option value="">اختر مجلداً مشتركاً</option>{remoteShares.map((share) => <option key={share.id} value={share.id}>{share.name}</option>)}</select></label>
                <div className="flex min-w-0 flex-wrap items-end gap-2"><label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-input bg-background px-3"><Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /><input data-testid="input-remote-path" aria-label="مسار المجلد البعيد · Remote folder path" value={browsePath} onChange={(event) => setBrowsePath(event.target.value)} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="المسار الحالي" dir="auto" /></label><Button variant="outline" data-testid="button-browse-remote-path" onClick={() => jumpToPath(browsePath)} disabled={!canBrowse || isBusy} className={cn(actionClass, 'shrink-0')}>فتح المسار <ChevronLeft className="size-4" aria-hidden="true" /></Button><Button variant="outline" data-testid="button-select-local-destination" onClick={props.onSelectLocalDestination} disabled={!props.onSelectLocalDestination || !selectedBrowserShare || isBusy} className="min-h-9 shrink-0 rounded-xl"><Download className="size-4" aria-hidden="true" /> اختيار وجهة محلية</Button></div>
              </div>
              {!selectedBrowserShare ? <div data-testid="state-remote-share-unselected" className="grid min-h-44 place-items-center rounded-xl border border-dashed border-border text-center"><div><Folder className="mx-auto mb-2 size-7 text-muted-foreground" /><p className="font-medium">{remoteShares.length ? 'اختر مجلداً مشتركاً لعرض محتواه' : 'لا توجد مجلدات مشتركة متاحة من هذا الجهاز'}</p><p dir="ltr" className="mt-1 text-xs text-muted-foreground">{remoteShares.length ? 'Select one shared root to browse' : 'No shared roots available'}</p></div></div> :
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[hsl(var(--petrol)/.22)] bg-[hsl(var(--petrol)/.06)] px-3.5 py-3">
                  <div><p className="text-sm font-medium">إرسال ملف من هذا الجهاز</p><p dir="ltr" className="text-[10px] text-muted-foreground">Send a local file</p></div>
                  <Button variant="outline" data-testid="button-select-local-file-for-upload" aria-label="اختيار ملف للإرسال إلى الجهاز المتصل · Select a local file to send" onClick={props.onSelectLocalFileForUpload} disabled={!connected || !props.onSelectLocalFileForUpload || isBusy} className={actionClass}><Send className="size-4" aria-hidden="true" /> إرسال ملف محلي</Button>
                </div>
                {localDestinationLabel && <p data-testid="text-local-destination" className="mb-3 text-xs text-muted-foreground">الوجهة المحلية المحددة: <span dir="auto" className="font-medium text-foreground">{localDestinationLabel}</span></p>}
                {remoteEntries.length ? <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">{remoteEntries.map((entry) => <div key={entry.id} data-testid={`row-remote-entry-${entry.id}`} className="flex items-center gap-3 px-4 py-3"><span className="grid size-9 place-items-center rounded-lg bg-secondary text-[hsl(var(--gold))]"><Folder className="size-4" aria-hidden="true" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium" dir="auto">{entry.name}</p>{entry.detailLabel && <p className="text-xs text-muted-foreground">{entry.detailLabel}</p>}</div>{entry.kind === 'folder' && <Button variant="ghost" size="sm" data-testid={`button-open-remote-${entry.id}`} onClick={() => jumpToPath(`${browsePath.replace(/\/$/, '')}/${entry.name}`)} disabled={!canBrowse || isBusy} className="rounded-lg">فتح <ChevronLeft className="size-4" aria-hidden="true" /></Button>}{entry.kind === 'file' && <Button size="sm" data-testid={`button-receive-remote-${entry.id}`} onClick={() => props.onStartTransfer?.(entry.id, 'receive')} disabled={!props.onStartTransfer || !localDestinationLabel || isBusy} className="rounded-lg"><Download className="size-4" aria-hidden="true" /> استلام</Button>}</div>)}</div> :
                  <div data-testid="state-remote-empty" className="grid min-h-44 place-items-center rounded-xl border border-dashed border-border text-center text-sm text-muted-foreground"><div><Folder className="mx-auto mb-2 size-7 opacity-50" /><p>هذا المسار لا يحتوي على عناصر ظاهرة.</p><p dir="ltr" className="mt-1 text-xs">No visible items in this path.</p></div></div>}
              </>}
            </>}
        </Card>}

        {activeTab === 'transfers' && <Card className="border-card-border bg-card p-5 sm:p-6">
          <SectionTitle icon={ArrowDownUp} title="نقل الملفات" en="FILE TRANSFERS" count={transfers.length} />
          {!transfers.length ? <div data-testid="state-transfers-empty" className="grid min-h-48 place-items-center rounded-xl border border-dashed border-border text-center"><div><Send aria-hidden="true" className="mx-auto mb-3 size-7 text-muted-foreground" /><p className="font-medium">لا توجد عمليات نقل</p><p className="mt-1 text-sm text-muted-foreground">ابدأ النقل من الملفات التي تظهر عند تصفح جهاز متصل.</p></div></div> :
            <div className="divide-y divide-border">{transfers.map((transfer) => <div key={transfer.id} data-testid={`row-transfer-${transfer.id}`} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-center"><div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-[hsl(var(--petrol))]">{transfer.direction === 'send' ? <Send aria-hidden="true" className="size-4" /> : <Download aria-hidden="true" className="size-4" />}</span><div className="min-w-0"><p className="truncate text-sm font-medium">{transfer.name}</p><p className="text-xs text-muted-foreground">{transfer.direction === 'send' ? 'إرسال · Sending' : 'استلام · Receiving'}{transfer.detailLabel ? ` · ${transfer.detailLabel}` : ''}</p></div></div><div>{transfer.progressPercent !== undefined && (transfer.state === 'transferring' || transfer.state === 'paused') && <><div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>{transfer.state === 'paused' ? 'متوقف مؤقتاً' : 'جارٍ النقل'}</span><span dir="ltr" className="font-mono-num">{Math.min(100, Math.max(0, transfer.progressPercent))}%</span></div><div className="h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-[hsl(var(--petrol))] transition-[width]" style={{ width: `${Math.min(100, Math.max(0, transfer.progressPercent))}%` }} /></div></>}</div><div className="flex items-center justify-between gap-3 sm:justify-end"><span data-testid={`status-transfer-${transfer.id}`} className={cn('rounded-full px-2.5 py-1 text-[10px]', transfer.state === 'complete' ? 'bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]' : transfer.state === 'failed' ? 'bg-destructive/10 text-destructive' : 'bg-secondary text-muted-foreground')}>{({ queued: 'في الانتظار', transferring: 'جارٍ النقل', paused: 'متوقف مؤقتاً', complete: 'مكتمل', failed: 'فشل', cancelled: 'أُلغي' })[transfer.state]}</span>{transfer.state === 'failed' ? <Button size="sm" variant="outline" data-testid={`button-retry-transfer-${transfer.id}`} onClick={() => props.onRetryTransfer?.(transfer.id)} disabled={!props.onRetryTransfer || isBusy} className="rounded-lg">إعادة المحاولة</Button> : (transfer.state === 'queued' || transfer.state === 'transferring' || transfer.state === 'paused') && <Button size="sm" variant="ghost" data-testid={`button-cancel-transfer-${transfer.id}`} onClick={() => props.onCancelTransfer?.(transfer.id)} disabled={!props.onCancelTransfer || isBusy} className="rounded-lg text-muted-foreground">إلغاء</Button>}</div></div>)}</div>}
        </Card>}

        {activeTab === 'sync' && <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,.65fr)]">
          <Card className="border-card-border bg-card p-5 sm:p-6"><SectionTitle icon={RefreshCw} title="معاينة المزامنة" en="MANUAL SYNCHRONIZATION" />
            <div className="mb-5 grid gap-3 rounded-xl border border-border bg-secondary/30 p-3 sm:grid-cols-2">
               <label className="min-w-0"><span className="mb-1.5 block text-xs font-medium">المجلد المحلي <span dir="ltr" className="ms-1 text-[10px] text-muted-foreground">Local shared root</span></span><select data-testid="select-sync-local-share" aria-label="اختر مجلداً محلياً للمزامنة · Select a local share for sync" value={props.selectedLocalSyncShareId ?? ''} onChange={(event) => props.onSelectSyncShares?.(event.target.value, props.selectedRemoteSyncShareId ?? '')} disabled={!props.onSelectSyncShares || isBusy} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-ring"><option value="">اختر مجلداً محلياً</option>{shares.map((share) => <option key={share.id} value={share.id}>{share.name} · {share.pathLabel}</option>)}</select></label>
               <label className="min-w-0"><span className="mb-1.5 block text-xs font-medium">المجلد المشترك على الجهاز الآخر <span dir="ltr" className="ms-1 text-[10px] text-muted-foreground">Remote shared root</span></span><select data-testid="select-sync-remote-share" aria-label="اختر مجلداً مشتركاً للمزامنة · Select a remote share for sync" value={props.selectedRemoteSyncShareId ?? ''} onChange={(event) => props.onSelectSyncShares?.(props.selectedLocalSyncShareId ?? '', event.target.value)} disabled={!props.onSelectSyncShares || isBusy} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-ring"><option value="">اختر مجلداً مشتركاً</option>{remoteShares.map((share) => <option key={share.id} value={share.id}>{share.name}</option>)}</select></label>
            </div>
            <p className="mb-5 max-w-2xl text-sm leading-6 text-muted-foreground">راجع التغييرات أولاً، ثم حدّد ما تريد تطبيقه. لا تُطبّق أي تغييرات تلقائياً.</p>
            {!connected ? <div data-testid="state-sync-disconnected" className="rounded-xl border border-dashed border-border bg-secondary/30 px-4 py-6 text-center"><WifiOff className="mx-auto mb-2 size-6 text-muted-foreground" aria-hidden="true" /><p className="font-medium">المزامنة غير متاحة دون اتصال</p><p className="mt-1 text-xs text-muted-foreground">Connect a device to prepare a preview.</p></div> :
              <div className="flex flex-wrap gap-2"><Button data-testid="button-create-sync-preview" onClick={props.onCreateSyncPreview} disabled={!props.onCreateSyncPreview || !canSync || isBusy} className={actionClass}><Search className="size-4" aria-hidden="true" /> إنشاء معاينة</Button>{syncPreview && <Button variant="outline" data-testid="button-refresh-sync-preview" onClick={props.onRefreshSyncPreview} disabled={!props.onRefreshSyncPreview || !canSync || isBusy} className={actionClass}><RefreshCw className="size-4" aria-hidden="true" /> تحديث المعاينة</Button>}</div>}
            {syncPreview && <div data-testid="panel-sync-preview" className="mt-5">
              {syncPreview.summaryLabel && <p data-testid="text-sync-summary" className="mb-3 rounded-lg bg-secondary/50 px-3 py-2 text-sm">{syncPreview.summaryLabel}</p>}
              {!syncPreview.changes.length && <div data-testid="state-sync-no-changes" className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">لا توجد تغييرات في هذه المعاينة.</div>}
              <div className="space-y-2">{syncPreview.changes.map((change) => <label key={change.id} data-testid={`row-sync-change-${change.id}`} className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background/45 p-3"><input type="checkbox" data-testid={`checkbox-sync-change-${change.id}`} checked={selectedChanges.includes(change.id)} onChange={() => toggleChange(change.id)} className="mt-1 size-4 accent-[hsl(var(--petrol))]" /><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><span dir="auto" className="break-all text-sm font-medium">{change.path}</span><span className={cn('rounded-full px-2 py-0.5 text-[10px]', change.kind === 'conflict' ? 'bg-destructive/10 text-destructive' : 'bg-secondary text-muted-foreground')}>{({ add: 'إضافة', update: 'تحديث', delete: 'حذف', conflict: 'تعارض' })[change.kind]}</span></span>{change.detailLabel && <span className="mt-1 block text-xs text-muted-foreground">{change.detailLabel}</span>}</span></label>)}</div>
              {!!syncPreview.changes.length && <Button data-testid="button-apply-selected-sync" onClick={() => props.onApplySelectedChanges?.(syncPreview.id, selectedAvailable)} disabled={!props.onApplySelectedChanges || !canSync || !selectedCount || isBusy || props.syncApplying} className={cn(actionClass, 'mt-4 w-full sm:w-auto')}>{props.syncApplying ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />} {props.syncApplying ? 'جارٍ تطبيق المحدد' : 'تطبيق المحدد فقط'} <span className="font-mono-num text-xs opacity-80">({selectedCount})</span></Button>}
            </div>}
          </Card>
          <Card className="border-card-border bg-card p-5"><SectionTitle icon={AlertCircle} title="تعارضات تحتاج قرارك" en="CONFLICTS" count={syncPreview?.conflicts.length ?? 0} />
            {!syncPreview?.conflicts.length ? <div data-testid="state-conflicts-empty" className="rounded-xl bg-secondary/40 px-4 py-5 text-sm text-muted-foreground">لا توجد تعارضات معروضة حالياً.</div> :
              <div className="space-y-3">{syncPreview.conflicts.map((conflict) => <div key={conflict.id} data-testid={`card-sync-conflict-${conflict.id}`} className="rounded-xl border border-[hsl(var(--gold)/.28)] p-3.5"><p dir="auto" className="break-all text-sm font-medium">{conflict.path}</p><div className="my-3 space-y-1.5 text-xs text-muted-foreground"><p><span className="text-foreground">على هذا الجهاز:</span> {conflict.localLabel}</p><p><span className="text-foreground">على الجهاز الآخر:</span> {conflict.remoteLabel}</p></div><div className="flex gap-2"><Button variant="outline" size="sm" data-testid={`button-keep-local-${conflict.id}`} onClick={() => props.onResolveConflict?.(conflict.id, 'keep-local')} disabled={!props.onResolveConflict || isBusy} className="min-h-9 flex-1 rounded-lg">الإبقاء على المحلي</Button><Button variant="outline" size="sm" data-testid={`button-keep-remote-${conflict.id}`} onClick={() => props.onResolveConflict?.(conflict.id, 'keep-remote')} disabled={!props.onResolveConflict || isBusy} className="min-h-9 flex-1 rounded-lg">الإبقاء على البعيد</Button></div></div>)}</div>}
          </Card>
        </div>}

        {activeTab === 'history' && <Card className="border-card-border bg-card p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><SectionTitle icon={History} title="سجل النقل" en="TRANSFER HISTORY" count={history.length} /><Button variant="outline" data-testid="button-clear-transfer-history" onClick={props.onClearHistory} disabled={!props.onClearHistory || !history.length || busy} className={actionClass}><X className="size-4" aria-hidden="true" /> مسح السجل</Button></div>
          {!history.length ? <div data-testid="state-history-empty" className="grid min-h-48 place-items-center rounded-xl border border-dashed border-border text-center"><div><Clock3 aria-hidden="true" className="mx-auto mb-3 size-7 text-muted-foreground" /><p className="font-medium">السجل فارغ</p><p className="mt-1 text-sm text-muted-foreground">ستظهر هنا نتيجة عمليات النقل بعد أن يزوّد التطبيق حالتها.</p></div></div> :
            <div className="divide-y divide-border">{history.map((entry) => <div key={entry.id} data-testid={`row-history-${entry.id}`} className="flex flex-wrap items-center gap-3 py-4"><span className={cn('grid size-9 place-items-center rounded-lg', entry.state === 'complete' ? 'bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]' : entry.state === 'failed' || entry.state === 'interrupted' ? 'bg-destructive/10 text-destructive' : 'bg-secondary text-muted-foreground')}>{entry.state === 'complete' ? <Check aria-hidden="true" className="size-4" /> : entry.state === 'failed' || entry.state === 'interrupted' ? <AlertCircle aria-hidden="true" className="size-4" /> : <Square aria-hidden="true" className="size-3" />}</span><div className="min-w-[10rem] flex-1"><p className="text-sm font-medium">{entry.title}</p><p className="mt-1 text-xs text-muted-foreground">{entry.detailLabel}{entry.timestampLabel ? ` · ${entry.timestampLabel}` : ''}</p></div><span data-testid={`status-history-${entry.id}`} className="text-xs text-muted-foreground">{({ complete: 'مكتمل', failed: 'فشل', cancelled: 'أُلغي', interrupted: 'انقطع' })[entry.state]}</span>{retryHistoryState(entry.state) && <Button variant="outline" size="sm" data-testid={`button-retry-history-${entry.id}`} onClick={() => props.onRetryHistory?.(entry.id)} disabled={!props.onRetryHistory || busy} className="rounded-lg">إعادة المحاولة</Button>}</div>)}</div>}
        </Card>}

        {activeTab === 'settings' && <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,.72fr)]">
          <Card className="border-card-border bg-card p-5 sm:p-6"><SectionTitle icon={Settings2} title="إعدادات الاتصال" en="CONNECTION SETTINGS" />
            <div className="divide-y divide-border">
              <div className="flex items-center gap-3 py-4 first:pt-0"><span className="grid size-10 place-items-center rounded-xl bg-secondary text-[hsl(var(--petrol))]"><Router className="size-5" aria-hidden="true" /></span><div className="min-w-0 flex-1"><p className="text-sm font-medium">المضيف المحلي</p><p className="mt-1 text-xs text-muted-foreground">اتصال مباشر عبر الشبكة المحلية، دون وسيط بعيد.</p></div>{hostActive ? <Button variant="outline" data-testid="button-settings-stop-host" onClick={props.onStopLocalHost} disabled={!props.onStopLocalHost || isBusy} className={actionClass}>إيقاف</Button> : <Button data-testid="button-settings-start-host" onClick={props.onStartLocalHost} disabled={!props.onStartLocalHost || isBusy} className={actionClass}>إتاحة الجهاز</Button>}</div>
              <div className="flex items-center gap-3 py-4"><span className="grid size-10 place-items-center rounded-xl bg-secondary text-[hsl(var(--gold))]"><CloudOff className="size-5" aria-hidden="true" /></span><div><p className="text-sm font-medium">حساب سحابي</p><p className="mt-1 text-xs text-muted-foreground">غير مستخدم لهذا الاتصال.</p></div><span data-testid="status-no-cloud" className="ms-auto rounded-full bg-secondary px-2.5 py-1 text-[10px] text-muted-foreground">محلي فقط · Local only</span></div>
              <div className="flex items-center gap-3 py-4"><span className="grid size-10 place-items-center rounded-xl bg-secondary text-muted-foreground"><Wifi className="size-5" aria-hidden="true" /></span><div><p className="text-sm font-medium">الشبكة الحالية</p><p className="mt-1 text-xs leading-5 text-muted-foreground">الأفضل اتصال الجهازين بالراوتر نفسه؛ لا يلزم Hotspot حينها. يُستخدم Hotspot يدوياً فقط عند غياب شبكة مشتركة. قد يمنع عزل الأجهزة الاتصال المباشر.</p></div></div>
            </div>
            <div data-testid="notice-manual-pairing" className="mt-4 flex items-start gap-3 rounded-xl border border-[hsl(var(--gold)/.25)] bg-[hsl(var(--gold)/.06)] p-3.5 text-xs leading-5 text-muted-foreground"><CircleHelp aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[hsl(var(--gold))]" /><p>استخدم عنوان IP للمضيف، وقارن بصمة الشهادة مع شاشة المضيف، ثم أدخل رمز الربط يدوياً بعد التطابق. يجب أن تسمح الشبكة بالاتصال المباشر؛ لا يتجاوز ذلك عزل العملاء.</p></div>
          </Card>
          <div className="rounded-2xl border border-border bg-secondary/35 p-5"><div className="mb-3 flex items-center gap-2"><ShieldCheck aria-hidden="true" className="size-5 text-[hsl(var(--petrol))]" /><h2 className="font-semibold">قبل مشاركة أي مجلد</h2></div><ul className="space-y-3 text-sm leading-6 text-muted-foreground"><li className="flex gap-2"><Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-[hsl(var(--petrol))]" />اختر المجلدات التي تريد إتاحتها بنفسك.</li><li className="flex gap-2"><Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-[hsl(var(--petrol))]" />تحقق من الجهاز والطلب قبل الموافقة على الربط.</li><li className="flex gap-2"><Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-[hsl(var(--petrol))]" />في المزامنة اليدوية، راجع المعاينة وحدد التغييرات التي تريد تطبيقها.</li></ul></div>
        </div>}
      </main>
      <LocalSyncPairingDialog
        open={pairDialogOpen}
        initialMode={pairDialogInitialMode}
        host={hostPairingInfo}
        discoveredPeers={props.discoveredPeers ?? []}
        discoveryError={props.discoveryError}
        discovering={props.discoveringPeers}
        busy={isBusy}
        connectionAvailable={Boolean(props.onConnectPeer)}
        errorMessage={props.errorMessage}
        onClose={() => setPairDialogOpen(false)}
        onRefreshPairingCode={props.onRefreshPairingCode}
        onEnsureHostForQr={props.onEnsureHostForQr}
        onDiscoverPeers={props.onDiscoverPeers ?? (() => undefined)}
        onPreviewPeer={props.onPreviewPeer ?? (async () => undefined)}
        onConnectPeer={props.onConnectPeer ?? (async () => false)}
      />
    </div>
  );
}

export default LocalSyncScreen;
