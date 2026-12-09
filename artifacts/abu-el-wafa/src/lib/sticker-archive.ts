export type StickerArchiveEntry = { name: string; data: Uint8Array };

export const MAX_STICKER_ARCHIVE_BYTES = 200 * 1024 * 1024;
export const MAX_STICKER_ARCHIVE_ENTRIES = 12_000;

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let value = i;
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[i] = value >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let value = 0xffffffff;
  for (const byte of data) value = CRC_TABLE[(value ^ byte) & 0xff]! ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function validateArchivePath(name: string): Uint8Array {
  if (!name || name.length > 512 || name.startsWith('/') || name.includes('\\') || name.includes('\0')
    || /^[A-Za-z]:/.test(name) || name.split('/').some((part) => part === '..' || part === '.' || part === '')) {
    throw new Error('يحتوي ملف ZIP على مسار غير آمن.');
  }
  return encoder.encode(name);
}

function write16(view: DataView, offset: number, value: number) {
  view.setUint16(offset, value, true);
}

function write32(view: DataView, offset: number, value: number) {
  view.setUint32(offset, value >>> 0, true);
}

export function createStoredZip(entries: StickerArchiveEntry[]): Uint8Array {
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > MAX_STICKER_ARCHIVE_ENTRIES) {
    throw new Error('عدد ملفات ZIP غير صالح.');
  }
  const names = new Set<string>();
  const normalized = entries.map((entry) => {
    const name = validateArchivePath(entry.name);
    if (names.has(entry.name)) throw new Error('يوجد اسم ملف مكرر في حزمة ZIP.');
    names.add(entry.name);
    if (!(entry.data instanceof Uint8Array)) throw new Error('بيانات ملف ZIP غير صالحة.');
    return { name, data: entry.data, crc: crc32(entry.data) };
  });
  const uncompressedSize = normalized.reduce((sum, entry) => sum + entry.data.byteLength, 0);
  if (uncompressedSize > MAX_STICKER_ARCHIVE_BYTES) throw new Error('حجم مكتبة الملصقات أكبر من الحد المسموح.');

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;
  for (const entry of normalized) {
    const localHeader = new Uint8Array(30 + entry.name.byteLength);
    const localView = new DataView(localHeader.buffer);
    write32(localView, 0, 0x04034b50);
    write16(localView, 4, 20);
    write16(localView, 6, 0x0800);
    write16(localView, 8, 0);
    write16(localView, 10, 0);
    write16(localView, 12, 0);
    write32(localView, 14, entry.crc);
    write32(localView, 18, entry.data.byteLength);
    write32(localView, 22, entry.data.byteLength);
    write16(localView, 26, entry.name.byteLength);
    write16(localView, 28, 0);
    localHeader.set(entry.name, 30);
    localParts.push(localHeader, entry.data);

    const centralHeader = new Uint8Array(46 + entry.name.byteLength);
    const centralView = new DataView(centralHeader.buffer);
    write32(centralView, 0, 0x02014b50);
    write16(centralView, 4, 20);
    write16(centralView, 6, 20);
    write16(centralView, 8, 0x0800);
    write16(centralView, 10, 0);
    write16(centralView, 12, 0);
    write16(centralView, 14, 0);
    write32(centralView, 16, entry.crc);
    write32(centralView, 20, entry.data.byteLength);
    write32(centralView, 24, entry.data.byteLength);
    write16(centralView, 28, entry.name.byteLength);
    write16(centralView, 30, 0);
    write16(centralView, 32, 0);
    write16(centralView, 34, 0);
    write16(centralView, 36, 0);
    write32(centralView, 38, 0);
    write32(centralView, 42, localOffset);
    centralHeader.set(entry.name, 46);
    centralParts.push(centralHeader);
    localOffset += localHeader.byteLength + entry.data.byteLength;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.byteLength, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  write32(endView, 0, 0x06054b50);
  write16(endView, 4, 0);
  write16(endView, 6, 0);
  write16(endView, 8, normalized.length);
  write16(endView, 10, normalized.length);
  write32(endView, 12, centralSize);
  write32(endView, 16, localOffset);
  write16(endView, 20, 0);
  const totalSize = localOffset + centralSize + end.byteLength;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, end]) {
    output.set(part, cursor);
    cursor += part.byteLength;
  }
  return output;
}

export function readStoredZip(bytes: Uint8Array): Map<string, Uint8Array> {
  if (bytes.byteLength < 22 || bytes.byteLength > MAX_STICKER_ARCHIVE_BYTES + 20 * 1024 * 1024) {
    throw new Error('حجم ملف ZIP غير صالح.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const searchStart = Math.max(0, bytes.byteLength - 65_557);
  let endOffset = -1;
  for (let offset = bytes.byteLength - 22; offset >= searchStart; offset--) {
    if (view.getUint32(offset, true) === 0x06054b50) { endOffset = offset; break; }
  }
  if (endOffset < 0) throw new Error('ملف ZIP لا يحتوي على فهرس صالح.');
  const disk = view.getUint16(endOffset + 4, true);
  const centralDisk = view.getUint16(endOffset + 6, true);
  const diskEntries = view.getUint16(endOffset + 8, true);
  const count = view.getUint16(endOffset + 10, true);
  const centralSize = view.getUint32(endOffset + 12, true);
  const centralOffset = view.getUint32(endOffset + 16, true);
  const commentLength = view.getUint16(endOffset + 20, true);
  if (disk !== 0 || centralDisk !== 0 || diskEntries !== count || count === 0 || count > MAX_STICKER_ARCHIVE_ENTRIES
    || centralOffset + centralSize > endOffset || endOffset + 22 + commentLength !== bytes.byteLength) {
    throw new Error('بنية ملف ZIP غير مدعومة أو غير صالحة.');
  }

  const files = new Map<string, Uint8Array>();
  let offset = centralOffset;
  let totalSize = 0;
  for (let entryIndex = 0; entryIndex < count; entryIndex++) {
    if (offset + 46 > bytes.byteLength || view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error('فهرس ملف ZIP غير مكتمل.');
    }
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const expectedCrc = view.getUint32(offset + 16, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const entryCommentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const recordEnd = offset + 46 + nameLength + extraLength + entryCommentLength;
    if (recordEnd > centralOffset + centralSize || flags & 1 || method !== 0 || compressedSize !== uncompressedSize) {
      throw new Error('تدعم المكتبة ملفات ZIP غير المضغوطة فقط؛ أعد تصدير الحزمة من أبو الوفا.');
    }
    let name: string;
    try { name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength)); }
    catch { throw new Error('اسم ملف غير صالح داخل ZIP.'); }
    validateArchivePath(name);
    if (files.has(name)) throw new Error('يوجد اسم ملف مكرر داخل ZIP.');
    totalSize += uncompressedSize;
    if (totalSize > MAX_STICKER_ARCHIVE_BYTES) throw new Error('محتوى ملف ZIP أكبر من الحد المسموح.');
    if (localOffset + 30 > centralOffset || view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error('بيانات ملف ZIP غير مكتملة.');
    }
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataOffset + compressedSize;
    if (dataEnd > centralOffset) throw new Error('بيانات ملف ZIP تتجاوز حدود الأرشيف.');
    const data = bytes.slice(dataOffset, dataEnd);
    if (crc32(data) !== expectedCrc) throw new Error('تعذر التحقق من سلامة أحد ملفات ZIP.');
    files.set(name, data);
    offset = recordEnd;
  }
  if (offset !== centralOffset + centralSize) throw new Error('فهرس ZIP يحتوي على بيانات غير متوقعة.');
  return files;
}
