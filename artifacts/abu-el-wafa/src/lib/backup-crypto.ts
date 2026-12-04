/**
 * Optional passphrase encryption for local backups.
 *
 * The plain backup format (`abu-el-wafa-local-backup` v1) stays byte-for-byte
 * unchanged: encryption only wraps that same JSON text in a versioned envelope
 * that is written to the same `.json` file. Import reads a plain v1 backup
 * exactly as before and only asks for a passphrase when it sees the envelope.
 */

export const ENCRYPTED_BACKUP_FORMAT = 'abu-el-wafa-encrypted-backup';
export const ENCRYPTED_BACKUP_VERSION = 1;
export const MIN_BACKUP_PASSPHRASE_LENGTH = 8;
/** OWASP 2023 guidance for PBKDF2-HMAC-SHA256. */
const PBKDF2_ITERATIONS = 310_000;

export interface EncryptedBackupEnvelope {
  format: typeof ENCRYPTED_BACKUP_FORMAT;
  version: typeof ENCRYPTED_BACKUP_VERSION;
  /** What the payload is, so a future version can change it deliberately. */
  content: 'abu-el-wafa-local-backup';
  cipher: 'AES-256-GCM';
  kdf: {
    name: 'PBKDF2';
    hash: 'SHA-256';
    iterations: number;
    salt: string;
  };
  iv: string;
  ciphertext: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function requireCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('التشفير غير متاح في هذا الإصدار من النظام');
  return subtle;
}

export function isEncryptedBackupEnvelope(value: unknown): value is EncryptedBackupEnvelope {
  if (!value || typeof value !== 'object') return false;
  const envelope = value as Partial<EncryptedBackupEnvelope>;
  return envelope.format === ENCRYPTED_BACKUP_FORMAT
    && envelope.version === ENCRYPTED_BACKUP_VERSION
    && envelope.content === 'abu-el-wafa-local-backup'
    && envelope.cipher === 'AES-256-GCM'
    && !!envelope.kdf
    && envelope.kdf.name === 'PBKDF2'
    && envelope.kdf.hash === 'SHA-256'
    && typeof envelope.kdf.iterations === 'number'
    && envelope.kdf.iterations > 0
    && typeof envelope.kdf.salt === 'string'
    && envelope.kdf.salt.length > 0
    && typeof envelope.iv === 'string'
    && envelope.iv.length > 0
    && typeof envelope.ciphertext === 'string'
    && envelope.ciphertext.length > 0;
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const subtle = requireCrypto();
  const material = await subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function assertPassphrase(passphrase: string) {
  if (typeof passphrase !== 'string' || passphrase.length < MIN_BACKUP_PASSPHRASE_LENGTH) {
    throw new Error(`كلمة المرور قصيرة جدًا (${MIN_BACKUP_PASSPHRASE_LENGTH} أحرف على الأقل)`);
  }
}

/** Wraps plain backup JSON text in an encrypted, versioned envelope. */
export async function encryptBackupText(plainText: string, passphrase: string): Promise<string> {
  assertPassphrase(passphrase);
  const subtle = requireCrypto();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS);
  const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plainText));
  const envelope: EncryptedBackupEnvelope = {
    format: ENCRYPTED_BACKUP_FORMAT,
    version: ENCRYPTED_BACKUP_VERSION,
    content: 'abu-el-wafa-local-backup',
    cipher: 'AES-256-GCM',
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: PBKDF2_ITERATIONS, salt: bytesToBase64(salt) },
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };
  return JSON.stringify(envelope);
}

/** Returns the plain backup JSON text stored inside an encrypted envelope. */
export async function decryptBackupText(envelope: EncryptedBackupEnvelope, passphrase: string): Promise<string> {
  if (!isEncryptedBackupEnvelope(envelope)) throw new Error('ملف النسخة المشفرة غير صالح أو غير مدعوم');
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    throw new Error('هذه النسخة مشفرة؛ أدخل كلمة المرور للمتابعة');
  }
  const subtle = requireCrypto();
  let plain: ArrayBuffer;
  try {
    const key = await deriveKey(passphrase, base64ToBytes(envelope.kdf.salt), envelope.kdf.iterations);
    plain = await subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(envelope.iv) },
      key,
      base64ToBytes(envelope.ciphertext),
    );
  } catch {
    throw new Error('كلمة المرور غير صحيحة أو الملف تالف');
  }
  return new TextDecoder().decode(plain);
}
