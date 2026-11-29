/**
 * Local security audit log.
 *
 * Stored in its own IndexedDB database so it never changes the app's existing
 * schema, never gets wiped by "erase library", and never rides along in a
 * backup file. Everything here is best-effort: a logging failure must never
 * break the action the user asked for.
 */

export type AuditEventType =
  | 'backup.export'
  | 'backup.export.encrypted'
  | 'backup.import'
  | 'backup.import.failed'
  | 'library.erase'
  | 'document.delete'
  | 'document.restore'
  | 'trash.purge'
  | 'trash.empty'
  | 'sync.pairing.approved'
  | 'sync.peer.removed';

export interface AuditEvent {
  id: string;
  at: number;
  type: AuditEventType;
  detail?: Record<string, string | number | boolean>;
}

const AUDIT_DB_NAME = 'abu-el-wafa-audit';
const AUDIT_STORE = 'events';
export const AUDIT_LOG_LIMIT = 500;

let auditDbPromise: Promise<IDBDatabase | null> | null = null;
/** Strictly increasing timestamps so entries logged in the same millisecond keep their order. */
let lastEventAt = 0;

function openAuditDb(): Promise<IDBDatabase | null> {
  if (!auditDbPromise) {
    auditDbPromise = new Promise<IDBDatabase | null>((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const request = indexedDB.open(AUDIT_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(AUDIT_STORE)) {
          const store = db.createObjectStore(AUDIT_STORE, { keyPath: 'id' });
          store.createIndex('at', 'at');
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    });
  }
  return auditDbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function newEventId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function prune(db: IDBDatabase) {
  const tx = db.transaction(AUDIT_STORE, 'readwrite', { durability: 'relaxed' });
  const store = tx.objectStore(AUDIT_STORE);
  const count = await requestToPromise(store.count());
  if (count <= AUDIT_LOG_LIMIT) return;
  const excess = count - AUDIT_LOG_LIMIT;
  const cursorRequest = store.index('at').openCursor();
  await new Promise<void>((resolve, reject) => {
    let removed = 0;
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor || removed >= excess) {
        resolve();
        return;
      }
      cursor.delete();
      removed += 1;
      cursor.continue();
    };
    cursorRequest.onerror = () => reject(cursorRequest.error);
  });
}

/** Records one security-relevant action. Never throws. */
export async function logAuditEvent(type: AuditEventType, detail?: AuditEvent['detail']): Promise<void> {
  try {
    const db = await openAuditDb();
    if (!db) return;
    lastEventAt = Math.max(Date.now(), lastEventAt + 1);
    const event: AuditEvent = { id: newEventId(), at: lastEventAt, type, ...(detail ? { detail } : {}) };
    const tx = db.transaction(AUDIT_STORE, 'readwrite', { durability: 'relaxed' });
    tx.objectStore(AUDIT_STORE).put(event);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
    await prune(db).catch(() => {});
  } catch {
    /* The audit log must never block or fail the action it records. */
  }
}

/** Newest first. */
export async function listAuditEvents(limit = 50): Promise<AuditEvent[]> {
  const db = await openAuditDb();
  if (!db) return [];
  const tx = db.transaction(AUDIT_STORE, 'readonly');
  const index = tx.objectStore(AUDIT_STORE).index('at');
  const events: AuditEvent[] = [];
  await new Promise<void>((resolve, reject) => {
    const cursorRequest = index.openCursor(null, 'prev');
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor || events.length >= limit) {
        resolve();
        return;
      }
      events.push(cursor.value as AuditEvent);
      cursor.continue();
    };
    cursorRequest.onerror = () => reject(cursorRequest.error);
  });
  return events;
}

export async function clearAuditLog(): Promise<void> {
  const db = await openAuditDb();
  if (!db) return;
  const tx = db.transaction(AUDIT_STORE, 'readwrite');
  tx.objectStore(AUDIT_STORE).clear();
  await new Promise<void>((resolve) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}
