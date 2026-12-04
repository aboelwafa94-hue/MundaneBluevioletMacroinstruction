const BRIDGE_BASE = 'http://127.0.0.1:43874/bridge/v1';
const SESSION_KEY = 'aew:local-sync-browser-bridge';

interface BridgeSession {
  token: string;
  expiresAtMs: number;
}

interface BridgeStatus {
  available: boolean;
  hostActive: boolean;
}

function readSession(): BridgeSession | undefined {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as Partial<BridgeSession> | null;
    if (typeof parsed?.token !== 'string' || typeof parsed.expiresAtMs !== 'number' || parsed.expiresAtMs <= Date.now()) {
      sessionStorage.removeItem(SESSION_KEY);
      return undefined;
    }
    return { token: parsed.token, expiresAtMs: parsed.expiresAtMs };
  } catch {
    return undefined;
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  let payload: { result?: T; error?: string };
  try {
    payload = await response.json() as typeof payload;
  } catch {
    throw new Error('تعذر قراءة رد التطبيق المثبّت. تأكد أن تطبيق المزامنة مفتوح على هذا الجهاز.');
  }
  if (!response.ok) throw new Error(payload.error || 'تعذر الاتصال بالتطبيق المثبّت.');
  return payload.result as T;
}

export async function checkLocalSyncBridge(): Promise<BridgeStatus> {
  let response: Response;
  try {
    response = await fetch(`${BRIDGE_BASE}/status`, {
      method: 'GET',
      mode: 'cors',
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch {
    throw new Error('لم يصل Chrome إلى التطبيق المثبّت. افتح التطبيق أولاً وابدأ إتاحة هذا الجهاز.');
  }
  const payload = await readResponse<BridgeStatus>(response);
  return payload;
}

export async function connectLocalSyncBridge(code: string): Promise<void> {
  const status = await checkLocalSyncBridge();
  if (!status.hostActive) {
    throw new Error('ابدأ إتاحة الجهاز من التطبيق المثبّت أولاً حتى يظهر رمز الربط.');
  }
  let response: Response;
  try {
    response = await fetch(`${BRIDGE_BASE}/session`, {
      method: 'POST',
      mode: 'cors',
      cache: 'no-store',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.trim() }),
    });
  } catch {
    throw new Error('منع Chrome الاتصال المحلي. اسمح لهذا الموقع بالوصول إلى الأجهزة على الشبكة المحلية ثم أعد المحاولة.');
  }
  const payload = await readResponse<BridgeSession>(response);
  if (!payload.token || !payload.expiresAtMs) throw new Error('لم يُرجع التطبيق جلسة ربط صالحة.');
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload)); } catch { /* session remains usable in memory only */ }
}

export function hasLocalSyncBridgeSession(): boolean {
  return !!readSession();
}

export function disconnectLocalSyncBridge(): void {
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* optional session preference */ }
}

export async function invokeLocalSyncBridge<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  const session = readSession();
  if (!session) throw new Error('انتهت جلسة Chrome. أعد ربطه بالتطبيق المثبّت.');
  let response: Response;
  try {
    response = await fetch(`${BRIDGE_BASE}/invoke`, {
      method: 'POST',
      mode: 'cors',
      cache: 'no-store',
      credentials: 'omit',
      headers: {
        'Authorization': `Bearer ${session.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ command, args }),
    });
  } catch {
    throw new Error('انقطع اتصال Chrome بالتطبيق المثبّت. تأكد من بقائه مفتوحاً ثم أعد المحاولة.');
  }
  return readResponse<T>(response);
}
