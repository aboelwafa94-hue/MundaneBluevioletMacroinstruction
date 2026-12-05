import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useLocation } from 'wouter';
import { logAuditEvent } from '@/lib/audit-log';
import { disconnectLocalSyncBridge, hasLocalSyncBridgeSession, invokeLocalSyncBridge } from '@/lib/local-sync-browser-bridge';
import { LocalSyncBrowserConnect } from '@/components/local-sync-browser-connect';
import { LocalSyncScreen, type LocalSyncChange, type LocalSyncConflict, type LocalSyncHistoryEntry, type LocalSyncRemoteEntry, type LocalSyncShare, type LocalSyncTransfer, type RemoteShare } from '@/components/local-sync-screen';

interface NativeDevice {
  id: string;
  name: string;
  deviceType: string;
  status: string;
  trusted: boolean;
  address: string;
  fingerprint: string;
  lastSeenMs?: number;
}
interface NativePairingRequest {
  id: string;
  deviceName: string;
  deviceType: string;
  createdAtMs: number;
}
interface NativeShare {
  id: string;
  name: string;
  pathLabel: string;
}
interface NativeSnapshot {
  hostActive: boolean;
  hostAddressLabel?: string;
  hostAddresses: string[];
  hostDeviceId?: string;
  hostDeviceName?: string;
  discoveryError?: string;
  hostPairingCode?: string;
  hostPairingCodeExpiresAtMs?: number;
  hostFingerprintLabel?: string;
  devices: NativeDevice[];
  pairingRequests: NativePairingRequest[];
  shares: NativeShare[];
  selectedDestinationLabel?: string;
  errorMessage?: string;
}
interface NativePeerPreview {
  address: string;
  deviceId: string;
  deviceName: string;
  deviceType: string;
  fingerprint: string;
}
interface NativeDiscoveredPeer {
  deviceId: string;
  deviceName: string;
  deviceType: string;
  addresses: string[];
}
interface NativeEntry {
  id: string;
  name: string;
  kind: 'file' | 'folder';
  relativePath: string;
  size?: number;
  modifiedAtMs?: number;
}
interface NativeBrowseResult {
  shareId: string;
  shareName: string;
  path: string;
  entries: NativeEntry[];
}
interface TransferProgress {
  transferId: string;
  transferredBytes: number;
  totalBytes: number;
  state: string;
}
interface TransferJob {
  id: string;
  name: string;
  direction: 'send' | 'receive';
  kind: 'download' | 'upload' | 'shared-upload';
  peerId: string;
  remoteShareId: string;
  path: string;
  localShareId?: string;
  destinationShareId?: string;
  overwrite: boolean;
}
interface SyncDirection {
  direction: 'download' | 'upload';
  path: string;
  change: LocalSyncChange;
}

const HISTORY_KEY = 'aew:local-sync-history:v1';
const HISTORY_JOBS_KEY = 'aew:local-sync-history-jobs:v1';

function isTransferJob(value: unknown): value is TransferJob {
  if (!value || typeof value !== 'object') return false;
  const job = value as Partial<TransferJob>;
  return typeof job.id === 'string'
    && typeof job.name === 'string'
    && (job.direction === 'send' || job.direction === 'receive')
    && (job.kind === 'download' || job.kind === 'upload' || job.kind === 'shared-upload')
    && typeof job.peerId === 'string'
    && typeof job.remoteShareId === 'string'
    && typeof job.path === 'string'
    && typeof job.overwrite === 'boolean';
}

function readTransferJobs(): Map<string, TransferJob> {
  try {
    const items = JSON.parse(localStorage.getItem(HISTORY_JOBS_KEY) ?? '[]');
    return Array.isArray(items)
      ? new Map((items as unknown[]).filter(isTransferJob).slice(-100).map((job) => [job.id, job]))
      : new Map();
  } catch {
    return new Map();
  }
}

function persistTransferJob(jobs: Map<string, TransferJob>, job: TransferJob): void {
  jobs.set(job.id, job);
  try { localStorage.setItem(HISTORY_JOBS_KEY, JSON.stringify([...jobs.values()].slice(-100))); } catch { /* best-effort local retry metadata */ }
}

function readHistory(): LocalSyncHistoryEntry[] {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(value) ? value.slice(0, 100) : [];
  } catch {
    return [];
  }
}

function friendlyError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  return 'حدث خطأ غير متوقع في المزامنة المحلية.';
}

function displayDeviceType(type: string): 'computer' | 'tablet' | 'phone' | 'unknown' {
  if (/windows|desktop|computer|linux|mac/i.test(type)) return 'computer';
  if (/android|tablet|ipad/i.test(type)) return 'tablet';
  if (/phone|iphone|ios/i.test(type)) return 'phone';
  return 'unknown';
}

function displayFileSize(bytes?: number): string {
  if (bytes === undefined) return 'الحجم غير متاح';
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} كيلوبايت`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} ميجابايت`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} جيجابايت`;
}

function displayModified(dateMs?: number): string {
  if (!dateMs) return 'تاريخ التعديل غير متاح';
  return new Intl.DateTimeFormat('ar', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(dateMs));
}

function deviceLabel(type: string): string {
  const mapped = displayDeviceType(type);
  return mapped === 'computer' ? 'computer' : mapped === 'tablet' ? 'tablet' : mapped === 'phone' ? 'phone' : 'unknown';
}

function prettyTime(ms?: number): string | undefined {
  if (!ms) return undefined;
  return new Intl.DateTimeFormat('ar', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ms));
}

function normalizeRemoteEntry(entry: NativeEntry): LocalSyncRemoteEntry {
  const detailLabel = entry.kind === 'file'
    ? `${displayFileSize(entry.size)} · ${displayModified(entry.modifiedAtMs)}`
    : 'مجلد · Folder';
  return { id: entry.relativePath, name: entry.name, kind: entry.kind, detailLabel };
}

// The host publishes its pairing code before its own readiness probe finishes, so the screen
// surfaces the code while the start call is still pending instead of waiting for it.
const START_CODE_POLL_MS = 400;
// Never leave the screen at starting: after this the snapshot decides, not the pending call.
const START_SETTLE_MS = 8000;

function invokeLocalRuntime<T>(nativeApp: boolean, command: string, args?: Record<string, unknown>): Promise<T> {
  return nativeApp ? invoke<T>(command, args) : invokeLocalSyncBridge<T>(command, args);
}

export default function LocalSyncPage() {
  const [, navigate] = useLocation();
  const nativeApp = useMemo(() => isTauri(), []);
  const [bridgeConnected, setBridgeConnected] = useState(() => !nativeApp && hasLocalSyncBridgeSession());
  const native = nativeApp || bridgeConnected;
  const [snapshot, setSnapshot] = useState<NativeSnapshot>();
  const [connectionState, setConnectionState] = useState<'offline' | 'permission-required' | 'starting' | 'host' | 'connecting' | 'connected' | 'disconnected' | 'error'>(native ? 'offline' : 'offline');
  const [selectedPeerId, setSelectedPeerId] = useState(() => {
    try { return sessionStorage.getItem('aew:local-sync-peer') ?? ''; } catch { return ''; }
  });
  const [selectedBrowserShareId, setSelectedBrowserShareId] = useState('');
  const [selectedLocalSyncShareId, setSelectedLocalSyncShareId] = useState('');
  const [selectedRemoteSyncShareId, setSelectedRemoteSyncShareId] = useState('');
  const [remoteShares, setRemoteShares] = useState<RemoteShare[]>([]);
  const [remotePath, setRemotePath] = useState('');
  const [remoteEntries, setRemoteEntries] = useState<NativeEntry[]>([]);
  const [transfers, setTransfers] = useState<LocalSyncTransfer[]>([]);
  const [discoveredPeers, setDiscoveredPeers] = useState<NativeDiscoveredPeer[]>([]);
  const [discoveryError, setDiscoveryError] = useState<string>();
  const [discoveringPeers, setDiscoveringPeers] = useState(false);
  const [history, setHistory] = useState<LocalSyncHistoryEntry[]>(readHistory);
  const [syncPreview, setSyncPreview] = useState<{ id: string; changes: LocalSyncChange[]; conflicts: LocalSyncConflict[]; summaryLabel?: string }>();
  const [syncDirections, setSyncDirections] = useState<Record<string, SyncDirection>>({});
  const [conflictChoices, setConflictChoices] = useState<Record<string, 'keep-local' | 'keep-remote'>>({});
  const [busy, setBusy] = useState(false);
  const [syncApplying, setSyncApplying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const transferJobs = useRef(readTransferJobs());
  const syncApplyRef = useRef(false);
  const remoteSharesRequest = useRef(0);
  const busyRef = useRef(false);

  const ensureLocalNetworkPermission = useCallback(async () => {
    if (!native) return false;
    const granted = nativeApp
      ? await invoke<boolean>('local_sync_request_network_permission')
      : await invokeLocalSyncBridge<boolean>('local_sync_request_network_permission');
    if (!granted) {
      setConnectionState('permission-required');
      setErrorMessage(undefined);
      return false;
    }
    return true;
  }, [native, nativeApp]);

  const refreshSnapshot = useCallback(async () => {
    if (!native) return;
    const result = await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_get_snapshot');
    setSnapshot(result);
    if (!selectedPeerId) setConnectionState(result.hostActive ? 'host' : 'offline');
  }, [native, nativeApp, selectedPeerId]);

  const loadRemoteShares = useCallback(async (peerId: string) => {
    if (!await ensureLocalNetworkPermission()) return;
    const requestId = ++remoteSharesRequest.current;
    const result = await invokeLocalRuntime<Array<{ id: string; name: string }>>(nativeApp, 'local_sync_remote_shares', { peerId });
    if (requestId !== remoteSharesRequest.current) return;
    setRemoteShares(result.map((share) => ({ ...share })));
    setConnectionState('connected');
    setErrorMessage(undefined);
  }, [ensureLocalNetworkPermission, nativeApp]);

  useEffect(() => {
    if (!native) return;
    let disposed = false;
    void invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_get_snapshot')
      .then((result) => {
        if (disposed) return;
        setSnapshot(result);
        if (!selectedPeerId) setConnectionState(result.hostActive ? 'host' : 'offline');
      })
      .catch((error) => {
        if (!disposed) {
          setErrorMessage(friendlyError(error));
          setConnectionState('error');
        }
      });
    return () => { disposed = true; };
  }, [native, nativeApp, selectedPeerId]);

  useEffect(() => {
    if (!nativeApp) return;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void listen<TransferProgress>('local-sync-transfer-progress', (event) => {
      const progress = event.payload;
      setTransfers((current) => current.map((transfer) => transfer.id === progress.transferId
        ? {
          ...transfer,
          progressPercent: progress.totalBytes ? Math.min(100, Math.round(progress.transferredBytes * 100 / progress.totalBytes)) : 0,
          state: progress.state === 'complete' ? 'complete' : progress.state === 'cancelled' ? 'cancelled' : progress.state === 'failed' ? 'failed' : 'transferring',
          detailLabel: `${displayFileSize(progress.transferredBytes)} من ${displayFileSize(progress.totalBytes)}`,
        }
        : transfer));
    }).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    }).catch((error) => console.error('Could not listen for local sync transfer progress', error));
    return () => { disposed = true; unlisten?.(); };
  }, [nativeApp]);

  useEffect(() => {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 100))); } catch { /* history is best-effort local metadata */ }
  }, [history]);

  useEffect(() => {
    if (!native || !selectedPeerId) return;
    void loadRemoteShares(selectedPeerId).catch((error) => {
      setRemoteShares([]);
      setConnectionState('disconnected');
      setErrorMessage(friendlyError(error));
    });
  }, [native, selectedPeerId, loadRemoteShares]);

  useEffect(() => {
    if (!native || !snapshot?.hostActive) return;
    let disposed = false;
    const refresh = async () => {
      try {
        const result = await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_get_snapshot');
        if (!disposed) setSnapshot(result);
      } catch (error) {
        if (!disposed) setErrorMessage(friendlyError(error));
      }
    };
    const timer = window.setInterval(() => void refresh(), 1500);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [native, nativeApp, snapshot?.hostActive]);

  const runAction = useCallback(async (action: () => Promise<void>) => {
    if (!native || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setErrorMessage(undefined);
    try {
      await action();
    } catch (error) {
      setErrorMessage(friendlyError(error));
      setConnectionState((current) => current === 'starting' || current === 'connecting'
        ? 'error'
        : current === 'connected' ? 'disconnected' : current);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [native]);

  const previewPeer = useCallback(async (address: string): Promise<NativePeerPreview | undefined> => {
    if (!native || busyRef.current) return undefined;
    busyRef.current = true;
    setBusy(true);
    setErrorMessage(undefined);
    try {
      if (!await ensureLocalNetworkPermission()) return undefined;
      return await invokeLocalRuntime<NativePeerPreview>(nativeApp, 'local_sync_preview_peer', { address });
    } catch (error) {
      setErrorMessage(friendlyError(error));
      return undefined;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [ensureLocalNetworkPermission, native, nativeApp]);

  const connectPeerForPairing = useCallback(async (address: string, code: string, fingerprint: string): Promise<boolean> => {
    if (!native || busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setErrorMessage(undefined);
    setConnectionState('connecting');
    try {
      if (!await ensureLocalNetworkPermission()) {
        setConnectionState('permission-required');
        return false;
      }
      const device = await invokeLocalRuntime<NativeDevice>(nativeApp, 'local_sync_connect_peer', { address, code, fingerprint });
      setSnapshot((current) => current
        ? { ...current, devices: [...current.devices.filter((item) => item.id !== device.id), device] }
        : current);
      remoteSharesRequest.current += 1;
      setRemoteShares([]);
      setSelectedPeerId(device.id);
      try { sessionStorage.setItem('aew:local-sync-peer', device.id); } catch { /* optional session preference */ }
      setSelectedBrowserShareId('');
      setSelectedRemoteSyncShareId('');
      setRemotePath('');
      setRemoteEntries([]);
      setSyncPreview(undefined);
      setConnectionState('connected');
      try {
        await loadRemoteShares(device.id);
      } catch (error) {
        setErrorMessage(friendlyError(error));
      }
      return true;
    } catch (error) {
      setErrorMessage(friendlyError(error));
      setConnectionState('error');
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [ensureLocalNetworkPermission, loadRemoteShares, native, nativeApp]);

  const discoverNearbyPeers = useCallback(() => {
    if (!native || busyRef.current) return;
    setDiscoveredPeers([]);
    setDiscoveryError(undefined);
    setDiscoveringPeers(true);
    void runAction(async () => {
      try {
        if (!await ensureLocalNetworkPermission()) return;
        const result = await invokeLocalRuntime<NativeDiscoveredPeer[]>(nativeApp, 'local_sync_discover_peers');
        setDiscoveredPeers(result);
        if (!result.length) {
          setDiscoveryError('لم يصل رد من جهاز آخر على الشبكة المحلية. تأكد أن الجهاز الآخر أتاح الاتصال وأنهما على شبكة Wi‑Fi نفسها. إذا كان Windows هو المضيف، اسمح للتطبيق عبر Windows Defender Firewall على شبكة خاصة فقط. قد يمنع عزل الأجهزة في الراوتر الاتصال. لا تحتاج إلى Hotspot إذا كان الجهازان على الراوتر نفسه.');
        }
      } catch (error) {
        setDiscoveryError(friendlyError(error));
        throw error;
      } finally {
        setDiscoveringPeers(false);
      }
    });
  }, [ensureLocalNetworkPermission, native, nativeApp, runAction]);

  const addHistory = useCallback((job: TransferJob, state: LocalSyncHistoryEntry['state'], detailLabel: string) => {
    setHistory((current) => [{
      id: job.id,
      title: job.name,
      state,
      detailLabel,
      timestampLabel: prettyTime(Date.now()),
    }, ...current].slice(0, 100));
  }, []);

  const executeJob = useCallback(async (job: TransferJob) => {
    const runAttempt = async (currentJob: TransferJob): Promise<void> => {
      setTransfers((current) => {
        const next: LocalSyncTransfer = { id: currentJob.id, name: currentJob.name, direction: currentJob.direction, state: 'transferring', progressPercent: 0 };
        return [next, ...current.filter((item) => item.id !== currentJob.id)];
      });
      try {
        if (!await ensureLocalNetworkPermission()) {
          throw new Error('اسمح للتطبيق بالوصول إلى الشبكة المحلية لإكمال نقل الملفات.');
        }
        if (currentJob.kind === 'download') {
          await invokeLocalRuntime(nativeApp, 'local_sync_download_remote_file', {
            transferId: currentJob.id,
            peerId: currentJob.peerId,
            shareId: currentJob.remoteShareId,
            path: currentJob.path,
            overwrite: currentJob.overwrite,
            destinationShareId: currentJob.destinationShareId ?? null,
          });
        } else if (currentJob.kind === 'shared-upload') {
          await invokeLocalRuntime(nativeApp, 'local_sync_upload_shared_file', {
            transferId: currentJob.id,
            peerId: currentJob.peerId,
            localShareId: currentJob.localShareId,
            remoteShareId: currentJob.remoteShareId,
            path: currentJob.path,
            overwrite: currentJob.overwrite,
          });
        } else {
          await invokeLocalRuntime(nativeApp, 'local_sync_pick_file_upload', {
            transferId: currentJob.id,
            peerId: currentJob.peerId,
            shareId: currentJob.remoteShareId,
            remoteDirectory: currentJob.path,
            overwrite: currentJob.overwrite,
          });
        }
        setTransfers((current) => current.map((item) => item.id === currentJob.id ? { ...item, state: 'complete', progressPercent: 100 } : item));
        addHistory(currentJob, 'complete', currentJob.direction === 'receive' ? 'اكتمل التنزيل مع التحقق من البصمة' : 'اكتمل الإرسال مع التحقق من البصمة');
      } catch (error) {
        const message = friendlyError(error);
        if (/يوجد ملف بهذا الاسم/.test(message) && !currentJob.overwrite && window.confirm('يوجد ملف بالاسم نفسه. هل تريد استبداله؟ إذا وافقت، سيُطلب منك اختيار الملف مرة أخرى عند الإرسال.')) {
          const retry = { ...currentJob, overwrite: true };
          persistTransferJob(transferJobs.current, retry);
          await runAttempt(retry);
          return;
        }
        const cancelled = /أُلغيت|الغيت|cancel/i.test(message);
        setTransfers((current) => current.map((item) => item.id === currentJob.id ? { ...item, state: cancelled ? 'cancelled' : 'failed', detailLabel: message } : item));
        addHistory(currentJob, cancelled ? 'cancelled' : 'failed', message);
        throw error;
      }
    };
    persistTransferJob(transferJobs.current, job);
    await runAttempt(job);
  }, [addHistory, ensureLocalNetworkPermission, nativeApp]);

  const makeJob = useCallback((
    kind: TransferJob['kind'],
    direction: TransferJob['direction'],
    name: string,
    remoteShareId: string,
    path: string,
    overwrite = false,
    localShareId?: string,
    destinationShareId?: string,
  ): TransferJob => {
    const job = {
      id: crypto.randomUUID(),
      name,
      direction,
      kind,
      peerId: selectedPeerId,
      remoteShareId,
      path,
      localShareId,
      destinationShareId,
      overwrite,
    };
    persistTransferJob(transferJobs.current, job);
    return job;
  }, [selectedPeerId]);

  const selectPeer = useCallback((peerId: string) => runAction(async () => {
    const peer = snapshot?.devices.find((device) => device.id === peerId);
    if (!peer?.trusted) throw new Error('لا يمكن الاتصال بجهاز غير موثوق.');
    remoteSharesRequest.current += 1;
    setRemoteShares([]);
    setConnectionState('connecting');
    setSelectedPeerId(peerId);
    try { sessionStorage.setItem('aew:local-sync-peer', peerId); } catch { /* optional session preference */ }
    setSelectedBrowserShareId('');
    setSelectedRemoteSyncShareId('');
    setRemotePath('');
    setRemoteEntries([]);
    setSyncPreview(undefined);
  }), [runAction, snapshot?.devices]);

  const browseRemote = useCallback((path: string) => runAction(async () => {
    if (!selectedPeerId || !selectedBrowserShareId) throw new Error('اختر جهازاً ومجلداً مشتركاً أولاً.');
    const result = await invokeLocalRuntime<NativeBrowseResult>(nativeApp, 'local_sync_remote_browse', {
      peerId: selectedPeerId,
      shareId: selectedBrowserShareId,
      path,
    });
    setRemotePath(result.path);
    setRemoteEntries(result.entries);
    setConnectionState('connected');
  }), [nativeApp, runAction, selectedBrowserShareId, selectedPeerId]);

  const selectRemoteShare = useCallback((shareId: string) => {
    setSelectedBrowserShareId(shareId);
    setRemotePath('');
    setRemoteEntries([]);
    if (!shareId || !selectedPeerId) return;
    void runAction(async () => {
      const result = await invokeLocalRuntime<NativeBrowseResult>(nativeApp, 'local_sync_remote_browse', {
        peerId: selectedPeerId,
        shareId,
        path: '',
      });
      setRemotePath(result.path);
      setRemoteEntries(result.entries);
      setConnectionState('connected');
    });
  }, [nativeApp, runAction, selectedPeerId]);

  const startTransfer = useCallback((entryId: string, direction: 'send' | 'receive') => {
    if (!native || busyRef.current) return;
    if (direction !== 'receive' || !selectedBrowserShareId) {
      setErrorMessage('اختر ملفاً من مجلد مشترك للمتابعة.');
      return;
    }
    const entry = remoteEntries.find((candidate) => candidate.relativePath === entryId);
    if (!entry || entry.kind !== 'file') {
      setErrorMessage('الملف المحدد لم يعد ظاهراً في القائمة.');
      return;
    }
    const job = makeJob('download', 'receive', entry.name, selectedBrowserShareId, entry.relativePath);
    setErrorMessage(undefined);
    void executeJob(job).catch((error) => setErrorMessage(friendlyError(error)));
  }, [executeJob, makeJob, native, remoteEntries, selectedBrowserShareId]);

  const selectLocalUpload = useCallback(() => {
    if (!native || busyRef.current) return;
    if (!selectedPeerId || !selectedBrowserShareId) {
      setErrorMessage('اختر جهازاً ومجلداً مشتركاً على الجهاز الآخر أولاً.');
      return;
    }
    const job = makeJob('upload', 'send', 'ملف من هذا الجهاز', selectedBrowserShareId, remotePath);
    setErrorMessage(undefined);
    void executeJob(job).catch((error) => setErrorMessage(friendlyError(error)));
  }, [executeJob, makeJob, native, remotePath, selectedBrowserShareId, selectedPeerId]);

  const createSyncPreview = useCallback(() => runAction(async () => {
    if (!selectedPeerId || !selectedLocalSyncShareId || !selectedRemoteSyncShareId) throw new Error('اختر مجلداً محلياً ومجلداً على الجهاز الآخر.');
    const [localManifest, remoteManifest] = await Promise.all([
      invokeLocalRuntime<NativeEntry[]>(nativeApp, 'local_sync_local_manifest', { shareId: selectedLocalSyncShareId }),
      invokeLocalRuntime<NativeEntry[]>(nativeApp, 'local_sync_remote_manifest', { peerId: selectedPeerId, shareId: selectedRemoteSyncShareId }),
    ]);
    const localFiles = new Map(localManifest.filter((item) => item.kind === 'file').map((item) => [item.relativePath, item]));
    const remoteFiles = new Map(remoteManifest.filter((item) => item.kind === 'file').map((item) => [item.relativePath, item]));
    const paths = [...new Set([...localFiles.keys(), ...remoteFiles.keys()])].sort((a, b) => a.localeCompare(b, 'ar'));
    const changes: LocalSyncChange[] = [];
    const conflicts: LocalSyncConflict[] = [];
    const directions: Record<string, SyncDirection> = {};
    for (const path of paths) {
      const local = localFiles.get(path);
      const remote = remoteFiles.get(path);
      if (!local && remote) {
        const change: LocalSyncChange = {
          id: `remote-${path}`,
          path,
          kind: 'add',
          detailLabel: `تنزيل من الجهاز الآخر · ${displayFileSize(remote.size)} · ${displayModified(remote.modifiedAtMs)}`,
          selected: false,
        };
        changes.push(change);
        directions[change.id] = { direction: 'download', path, change };
      } else if (local && !remote) {
        const change: LocalSyncChange = {
          id: `local-${path}`,
          path,
          kind: 'add',
          detailLabel: `إرسال من هذا الجهاز · ${displayFileSize(local.size)} · ${displayModified(local.modifiedAtMs)}`,
          selected: false,
        };
        changes.push(change);
        directions[change.id] = { direction: 'upload', path, change };
      } else if (local && remote && (
        local.size === undefined
        || remote.size === undefined
        || local.modifiedAtMs === undefined
        || remote.modifiedAtMs === undefined
        || local.size !== remote.size
        || local.modifiedAtMs !== remote.modifiedAtMs
      )) {
        const change: LocalSyncChange = {
          id: `conflict-${path}`,
          path,
          kind: 'conflict',
          detailLabel: 'الملف موجود على الجهازين مع اختلاف الحجم أو وقت التعديل. اختر النسخة التي تريد الإبقاء عليها.',
          selected: false,
        };
        changes.push(change);
        directions[change.id] = { direction: 'download', path, change };
        conflicts.push({
          id: change.id,
          path,
          localLabel: `${displayFileSize(local.size)} · ${displayModified(local.modifiedAtMs)}`,
          remoteLabel: `${displayFileSize(remote.size)} · ${displayModified(remote.modifiedAtMs)}`,
        });
      }
    }
    const id = crypto.randomUUID();
    setSyncDirections(directions);
    setConflictChoices({});
    setSyncPreview({
      id,
      changes,
      conflicts,
      summaryLabel: `فُحص ${localFiles.size} ملفاً محلياً و${remoteFiles.size} ملفاً بعيداً. لم تُطبّق تغييرات بعد؛ لا تُحذف الملفات تلقائياً.`,
    });
  }), [nativeApp, runAction, selectedLocalSyncShareId, selectedPeerId, selectedRemoteSyncShareId]);

  const applySyncChanges = useCallback(async (previewId: string, changeIds: string[]) => {
    if (!native || busyRef.current || syncApplyRef.current) return;
    if (!syncPreview || previewId !== syncPreview.id || !selectedPeerId || !selectedLocalSyncShareId || !selectedRemoteSyncShareId) {
      setErrorMessage('انتهت صلاحية المعاينة؛ أنشئ معاينة جديدة قبل التطبيق.');
      return;
    }
    const selected = syncPreview.changes.filter((change) => changeIds.includes(change.id));
    const unresolved = selected.find((change) => change.kind === 'conflict' && !conflictChoices[change.id]);
    if (unresolved) {
      setErrorMessage(`اختر النسخة التي تريد الإبقاء عليها للملف: ${unresolved.path}`);
      return;
    }
    syncApplyRef.current = true;
    setSyncApplying(true);
    setErrorMessage(undefined);
    try {
      for (const change of selected) {
        const direction = syncDirections[change.id];
        if (!direction) continue;
        const resolvedDirection = change.kind === 'conflict'
          ? conflictChoices[change.id] === 'keep-remote' ? 'download' : 'upload'
          : direction.direction;
        const job = makeJob(
          resolvedDirection === 'download' ? 'download' : 'shared-upload',
          resolvedDirection === 'download' ? 'receive' : 'send',
          change.path.split('/').at(-1) ?? change.path,
          selectedRemoteSyncShareId,
          change.path,
          change.kind === 'conflict',
          selectedLocalSyncShareId,
          resolvedDirection === 'download' ? selectedLocalSyncShareId : undefined,
        );
        await executeJob(job);
      }
      await createSyncPreview();
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      syncApplyRef.current = false;
      setSyncApplying(false);
    }
  }, [conflictChoices, createSyncPreview, executeJob, makeJob, native, selectedLocalSyncShareId, selectedPeerId, selectedRemoteSyncShareId, syncDirections, syncPreview]);

  const resolveConflict = useCallback((conflictId: string, resolution: 'keep-local' | 'keep-remote') => {
    setConflictChoices((current) => ({ ...current, [conflictId]: resolution }));
  }, []);

  const cancelTransfer = useCallback((transferId: string) => runAction(async () => {
    await invokeLocalRuntime(nativeApp, 'local_sync_cancel_transfer', { transferId });
    setTransfers((current) => current.map((transfer) => transfer.id === transferId ? { ...transfer, state: 'cancelled' } : transfer));
  }), [nativeApp, runAction]);

  const retryTransfer = useCallback((transferId: string) => {
    const job = transferJobs.current.get(transferId);
    if (job) void executeJob({ ...job, id: crypto.randomUUID(), overwrite: false }).catch((error) => setErrorMessage(friendlyError(error)));
  }, [executeJob]);

  const retryHistory = useCallback((historyId: string) => {
    const job = transferJobs.current.get(historyId);
    if (job) void executeJob({ ...job, id: crypto.randomUUID(), overwrite: false }).catch((error) => setErrorMessage(friendlyError(error)));
  }, [executeJob]);

  const mappedDevices = (snapshot?.devices ?? []).map((device) => ({
    id: device.id,
    name: device.name,
    deviceType: displayDeviceType(device.deviceType),
    trusted: device.trusted,
    status: device.id === selectedPeerId && connectionState === 'connected' ? 'online' as const : 'offline' as const,
    lastSeenLabel: prettyTime(device.lastSeenMs),
    addressLabel: device.address,
  }));
  const mappedShares: LocalSyncShare[] = (snapshot?.shares ?? []).map((share) => ({
    id: share.id,
    name: share.name,
    pathLabel: share.pathLabel,
  }));
  const mappedRequests = (snapshot?.pairingRequests ?? []).map((request) => ({
    id: request.id,
    deviceName: request.deviceName,
    deviceType: displayDeviceType(request.deviceType),
    createdAtLabel: prettyTime(request.createdAtMs),
  }));
  const hostExpiryLabel = snapshot?.hostPairingCodeExpiresAtMs
    ? `ينتهي ${prettyTime(snapshot.hostPairingCodeExpiresAtMs)}`
    : undefined;

  const nativeActions = native ? {
    onBeginPairing: async () => {
      if (busyRef.current) return false;
      busyRef.current = true;
      setBusy(true);
      setErrorMessage(undefined);
      try {
        return await ensureLocalNetworkPermission();
      } catch (error) {
        setConnectionState('error');
        setErrorMessage(friendlyError(error));
        return false;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    onEnsureHostForQr: async () => {
      if (snapshot?.hostActive) return true;
      let hostReady = false;
      await runAction(async () => {
        if (!await ensureLocalNetworkPermission()) {
          setConnectionState('permission-required');
          return;
        }
        setConnectionState('starting');
        const result = await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_start_host');
        setSnapshot(result);
        hostReady = result.hostActive;
        setConnectionState(hostReady ? 'host' : 'error');
      });
      return hostReady;
    },
    onRefresh: () => runAction(async () => {
      await refreshSnapshot();
      if (selectedPeerId) await loadRemoteShares(selectedPeerId);
    }),
    onStartLocalHost: nativeApp ? () => runAction(async () => {
      if (!await ensureLocalNetworkPermission()) {
        setConnectionState('permission-required');
        return;
      }
      setConnectionState('starting');
      const started = invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_start_host');
      let startTimedOut = false;
      let settleTimer: number | undefined;
      // A native start can finish after the UI fallback. Preserve its actual result or
      // error so Windows bind failures do not remain hidden behind the generic timeout.
      void started.then((result) => {
        if (!startTimedOut) return;
        setSnapshot(result);
        setConnectionState(result.hostActive ? 'host' : 'offline');
        if (result.hostActive) setErrorMessage(undefined);
      }, (error) => {
        if (!startTimedOut) return;
        setConnectionState('error');
        setErrorMessage(friendlyError(error));
      });
      const poll = window.setInterval(() => {
        void invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_get_snapshot').then((current) => {
          if (!current.hostActive) return;
          setSnapshot(current);
          setConnectionState((state) => (state === 'starting' || state === 'error' ? 'host' : state));
          setErrorMessage(undefined);
        }).catch(() => undefined);
      }, START_CODE_POLL_MS);
      try {
        const result = await Promise.race([
          started,
          new Promise<NativeSnapshot>((resolve, reject) => {
            settleTimer = window.setTimeout(() => {
              void invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_get_snapshot')
                .then((current) => {
                  if (current.hostActive) resolve(current);
                  else {
                    startTimedOut = true;
                    reject(new Error('تأخر رد Windows على بدء المضيف المحلي. سيعرض التطبيق سبب الفشل فور وصول نتيجة النظام.'));
                  }
                })
                .catch((error) => {
                  startTimedOut = true;
                  reject(error);
                });
            }, START_SETTLE_MS);
          }),
        ]);
        setSnapshot(result);
        setConnectionState('host');
      } finally {
        if (settleTimer !== undefined) window.clearTimeout(settleTimer);
        window.clearInterval(poll);
      }
    }) : undefined,
    onStopLocalHost: () => runAction(async () => {
      const result = await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_stop_host');
      setSnapshot(result);
      setConnectionState(selectedPeerId ? 'connected' : 'offline');
    }),
    onConnectPeer: connectPeerForPairing,
    onPreviewPeer: previewPeer,
    onDiscoverPeers: discoverNearbyPeers,
    onRefreshPairingCode: () => runAction(async () => setSnapshot(await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_refresh_pairing_code'))),
    onApprovePairing: (requestId: string) => runAction(async () => {
      const request = snapshot?.pairingRequests.find((item) => item.id === requestId);
      const result = await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_approve_pairing', { requestId });
      setSnapshot(result);
      await logAuditEvent('sync.pairing.approved', { device: request?.deviceName ?? requestId });
    }),
    onRejectPairing: (requestId: string) => runAction(async () => setSnapshot(await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_reject_pairing', { requestId }))),
    onCancelPairing: (requestId: string) => runAction(async () => setSnapshot(await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_reject_pairing', { requestId }))),
    onRevokeDevice: nativeApp ? (deviceId: string) => runAction(async () => {
      const device = snapshot?.devices.find((item) => item.id === deviceId);
      if (!device || !window.confirm(`إلغاء ثقة الجهاز «${device.name}»؟ لن يتمكن من الوصول إلى المجلدات المشتركة بعد ذلك.`)) return;
      const result = await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_revoke_device', { deviceId });
      setSnapshot(result);
      await logAuditEvent('sync.peer.removed', { device: device.name });
      if (deviceId === selectedPeerId) {
        setSelectedPeerId('');
        setRemoteShares([]);
        setRemoteEntries([]);
        setConnectionState(result.hostActive ? 'host' : 'offline');
        try { sessionStorage.removeItem('aew:local-sync-peer'); } catch { /* optional session preference */ }
      }
    }) : undefined,
    onRenameDevice: nativeApp ? (deviceId: string, name: string) => runAction(async () => setSnapshot(await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_rename_device', { deviceId, name }))) : undefined,
    onAddShare: nativeApp ? () => runAction(async () => setSnapshot(await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_pick_share'))) : undefined,
    onRemoveShare: nativeApp ? (shareId: string) => runAction(async () => setSnapshot(await invokeLocalRuntime<NativeSnapshot>(nativeApp, 'local_sync_remove_share', { shareId }))) : undefined,
    onSelectRemoteShare: selectRemoteShare,
    onSelectSyncShares: (localShareId: string, remoteShareId: string) => {
      setSelectedLocalSyncShareId(localShareId);
      setSelectedRemoteSyncShareId(remoteShareId);
      setSyncPreview(undefined);
      setSyncDirections({});
      setConflictChoices({});
    },
    onBrowseRemotePath: browseRemote,
    onSelectLocalDestination: nativeApp ? () => runAction(async () => {
      await invokeLocalRuntime(nativeApp, 'local_sync_pick_destination');
      await refreshSnapshot();
    }) : undefined,
    onSelectLocalFileForUpload: nativeApp ? selectLocalUpload : undefined,
    onStartTransfer: startTransfer,
    onCancelTransfer: cancelTransfer,
    onRetryTransfer: retryTransfer,
    onCreateSyncPreview: createSyncPreview,
    onRefreshSyncPreview: createSyncPreview,
    onApplySelectedChanges: applySyncChanges,
    onResolveConflict: resolveConflict,
    onClearHistory: () => {
      setHistory([]);
      transferJobs.current.clear();
      try { localStorage.removeItem(HISTORY_JOBS_KEY); } catch { /* best-effort local retry metadata */ }
    },
    onRetryHistory: retryHistory,
  } : {};

  if (!native) {
    return <LocalSyncBrowserConnect onConnected={() => setBridgeConnected(true)} />;
  }

  return (
    <LocalSyncScreen
      connectionState={connectionState}
      devices={mappedDevices}
      pairingRequests={mappedRequests}
      shares={mappedShares}
      remoteShares={remoteShares}
      remoteDeviceId={selectedPeerId || undefined}
      selectedRemoteDeviceId={selectedPeerId || undefined}
      selectedRemoteShareId={selectedBrowserShareId || undefined}
      selectedLocalSyncShareId={selectedLocalSyncShareId || undefined}
      selectedRemoteSyncShareId={selectedRemoteSyncShareId || undefined}
      remotePath={remotePath}
      remoteEntries={remoteEntries.map(normalizeRemoteEntry)}
      transfers={transfers}
      syncApplying={syncApplying}
      localDestinationLabel={snapshot?.selectedDestinationLabel}
      syncPreview={syncPreview}
      history={history}
      busy={busy}
      onDisconnectBrowser={nativeApp ? undefined : () => {
        disconnectLocalSyncBridge();
        setBridgeConnected(false);
        setSnapshot(undefined);
        setConnectionState('offline');
      }}
      hostActive={snapshot?.hostActive}
      hostAddressLabel={snapshot?.hostAddressLabel}
      hostAddresses={snapshot?.hostAddresses ?? []}
      hostDeviceId={snapshot?.hostDeviceId}
      hostDeviceName={snapshot?.hostDeviceName}
      hostPairingCode={snapshot?.hostPairingCode}
      hostPairingCodeExpiryLabel={hostExpiryLabel}
      hostPairingCodeExpiresAtMs={snapshot?.hostPairingCodeExpiresAtMs}
      hostFingerprintLabel={snapshot?.hostFingerprintLabel}
      hostDiscoveryError={snapshot?.discoveryError}
      discoveredPeers={discoveredPeers}
      discoveryError={discoveryError}
      discoveringPeers={discoveringPeers}
      permissionMessage={!native
        ? 'افتح التطبيق المثبت على Windows أو Android لاستخدام الاتصال المحلي واختيار المجلدات بأمان. هذه المعاينة لا تشغّل نقل الملفات.'
        : connectionState === 'permission-required'
          ? 'اسمح للتطبيق بالوصول إلى الشبكة المحلية من نافذة Android، ثم أعد محاولة إتاحة الجهاز أو الاتصال.'
          : undefined}
      errorMessage={errorMessage ?? snapshot?.errorMessage}
      onSelectRemoteDevice={native ? selectPeer : () => undefined}
      {...nativeActions}
    />
  );
}

