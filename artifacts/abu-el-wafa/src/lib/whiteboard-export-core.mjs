const encoder = new TextEncoder();

function concatBytes(chunks) {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

function pdfObject(number, content) {
  return concatBytes([encoder.encode(`${number} 0 obj\n`), content, encoder.encode('\nendobj\n')]);
}

function imagePdfPageObjects(index, page, baseObject) {
  const pageObjectNumber = baseObject;
  const contentObjectNumber = baseObject + 1;
  const imageObjectNumber = baseObject + 2;
  const content = encoder.encode(`q ${page.pageWidth} 0 0 ${page.pageHeight} 0 0 cm /Im0 Do Q`);
  const pageObject = pdfObject(pageObjectNumber, encoder.encode(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.pageWidth} ${page.pageHeight}] /Resources << /XObject << /Im0 ${imageObjectNumber} 0 R >> >> /Contents ${contentObjectNumber} 0 R >>`,
  ));
  const contentObject = pdfObject(contentObjectNumber, concatBytes([
    encoder.encode(`<< /Length ${content.byteLength} >>\nstream\n`),
    content,
    encoder.encode('\nendstream'),
  ]));
  const imageData = page.jpeg instanceof Uint8Array ? page.jpeg : new Uint8Array(page.jpeg);
  const imageObject = pdfObject(imageObjectNumber, concatBytes([
    encoder.encode(`<< /Type /XObject /Subtype /Image /Width ${page.pixelWidth} /Height ${page.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageData.byteLength} >>\nstream\n`),
    imageData,
    encoder.encode('\nendstream'),
  ]));
  return [pageObject, contentObject, imageObject];
}

/** Creates an image-backed PDF from already-rendered local JPEG pages. */
export function makeImagePdf(pages) {
  if (!Array.isArray(pages) || pages.length === 0) throw new Error('Select at least one whiteboard page.');
  const objects = [
    pdfObject(1, encoder.encode('<< /Type /Catalog /Pages 2 0 R >>')),
    pdfObject(2, encoder.encode(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`)),
  ];
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    if (!page || !Number.isInteger(page.pageWidth) || !Number.isInteger(page.pageHeight)
      || page.pageWidth < 1 || page.pageHeight < 1 || !Number.isInteger(page.pixelWidth)
      || !Number.isInteger(page.pixelHeight) || page.pixelWidth < 1 || page.pixelHeight < 1
      || !(page.jpeg instanceof Uint8Array) || page.jpeg.length < 4
      || page.jpeg[0] !== 0xff || page.jpeg[1] !== 0xd8) {
      throw new Error(`Invalid rendered whiteboard page at index ${i}.`);
    }
    objects.push(...imagePdfPageObjects(i, page, 3 + i * 3));
  }

  const chunks = [encoder.encode('%PDF-1.4\n')];
  const offsets = [0];
  let byteOffset = chunks[0].byteLength;
  for (const object of objects) {
    offsets.push(byteOffset);
    chunks.push(object);
    byteOffset += object.byteLength;
  }
  const xrefOffset = byteOffset;
  const xref = [
    `xref\n0 ${objects.length + 1}\n`,
    '0000000000 65535 f \n',
    ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`),
  ].join('');
  chunks.push(encoder.encode(`${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`));
  return concatBytes(chunks);
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zipHeader(length, signature) {
  const bytes = new Uint8Array(length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, signature, true);
  return { bytes, view };
}

/** Stores already-compressed PNG/JPEG entries in a lightweight offline ZIP. */
export function makeZip(entries) {
  if (!Array.isArray(entries) || entries.length === 0) throw new Error('Select at least one image.');
  if (entries.length > 0xffff) throw new Error('Too many images to export at once.');
  const localChunks = [];
  const centralChunks = [];
  let localOffset = 0;

  for (const entry of entries) {
    const name = encoder.encode(String(entry.name));
    const data = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
    if (name.length > 0xffff || data.length > 0xffffffff || localOffset > 0xffffffff) {
      throw new Error('Image export is larger than this ZIP format supports.');
    }
    const checksum = crc32(data);
    const local = zipHeader(30 + name.length, 0x04034b50);
    local.view.setUint16(4, 20, true);
    local.view.setUint16(6, 0x0800, true);
    local.view.setUint16(8, 0, true);
    local.view.setUint16(10, 0, true);
    local.view.setUint16(12, 33, true);
    local.view.setUint32(14, checksum, true);
    local.view.setUint32(18, data.length, true);
    local.view.setUint32(22, data.length, true);
    local.view.setUint16(26, name.length, true);
    localChunks.push(local.bytes, name, data);

    const central = zipHeader(46 + name.length, 0x02014b50);
    central.view.setUint16(4, 20, true);
    central.view.setUint16(6, 20, true);
    central.view.setUint16(8, 0x0800, true);
    central.view.setUint16(10, 0, true);
    central.view.setUint16(12, 0, true);
    central.view.setUint16(14, 33, true);
    central.view.setUint32(16, checksum, true);
    central.view.setUint32(20, data.length, true);
    central.view.setUint32(24, data.length, true);
    central.view.setUint16(28, name.length, true);
    central.view.setUint32(42, localOffset, true);
    centralChunks.push(central.bytes, name);
    localOffset += local.bytes.length + name.length + data.length;
  }

  const centralDirectory = concatBytes(centralChunks);
  const end = zipHeader(22, 0x06054b50);
  end.view.setUint16(8, entries.length, true);
  end.view.setUint16(10, entries.length, true);
  end.view.setUint32(12, centralDirectory.length, true);
  end.view.setUint32(16, localOffset, true);
  return concatBytes([...localChunks, centralDirectory, end.bytes]);
}
