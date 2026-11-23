export interface LocalSyncQrPayload {
  type: 'aew-local-sync-pairing';
  version: 1;
  deviceId: string;
  deviceName: string;
  addresses: string[];
  pairingCode: string;
  fingerprint: string;
  expiresAtMs: number;
}

const PREFIX = 'AEW-LOCAL-SYNC:';

function isPrivateIpv4Address(value: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{1,5})$/.exec(value);
  if (!match) return false;
  const [a, b, c, d, port] = match.slice(1).map(Number);
  if ([a, b, c, d].some((octet) => octet < 0 || octet > 255) || port < 1024 || port > 65534) return false;
  const address = `${a}.${b}.${c}.${d}`;
  const local = a === 10
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 169 && b === 254);
  return local && address !== '0.0.0.0';
}

export function createLocalSyncQrText(payload: LocalSyncQrPayload): string {
  return `${PREFIX}${JSON.stringify(payload)}`;
}

export function parseLocalSyncQrText(value: string, nowMs = Date.now()): LocalSyncQrPayload {
  const text = value.trim();
  if (!text.startsWith(PREFIX)) throw new Error('رمز QR ليس رمز ربط من Abu El Wafa Studio.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(PREFIX.length));
  } catch {
    throw new Error('تعذر قراءة بيانات رمز الربط.');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('بيانات رمز الربط غير صالحة.');

  const payload = parsed as Partial<LocalSyncQrPayload>;
  if (
    payload.type !== 'aew-local-sync-pairing'
    || payload.version !== 1
    || typeof payload.deviceId !== 'string'
    || !payload.deviceId.trim()
    || payload.deviceId.length > 64
    || typeof payload.deviceName !== 'string'
    || !payload.deviceName.trim()
    || payload.deviceName.length > 96
    || !Array.isArray(payload.addresses)
    || payload.addresses.length < 1
    || payload.addresses.length > 8
    || !payload.addresses.every((address) => typeof address === 'string' && isPrivateIpv4Address(address))
    || typeof payload.pairingCode !== 'string'
    || !/^\d{8}$/.test(payload.pairingCode)
    || typeof payload.fingerprint !== 'string'
    || !/^(?:[a-fA-F0-9]{2}:?){32}$/.test(payload.fingerprint)
    || typeof payload.expiresAtMs !== 'number'
    || !Number.isSafeInteger(payload.expiresAtMs)
  ) {
    throw new Error('حقول رمز الربط ناقصة أو غير صالحة.');
  }
  if (payload.expiresAtMs <= nowMs) throw new Error('انتهت صلاحية رمز الربط. اطلب رمزاً جديداً من الجهاز المضيف.');
  return {
    type: 'aew-local-sync-pairing',
    version: 1,
    deviceId: payload.deviceId,
    deviceName: payload.deviceName,
    addresses: payload.addresses,
    pairingCode: payload.pairingCode,
    fingerprint: payload.fingerprint.replaceAll(':', '').toLowerCase(),
    expiresAtMs: payload.expiresAtMs,
  };
}
