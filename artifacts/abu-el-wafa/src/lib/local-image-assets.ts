import type { AnnObj } from './annotations';
import { getBlob } from './db';

export function localImageBlobAsDataUrl(blob: Blob): Promise<string> {
  if (typeof FileReader === 'undefined') {
    return blob.arrayBuffer().then((buffer) => {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      }
      return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`;
    });
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('تعذر تجهيز الصورة للتصدير'));
    reader.readAsDataURL(blob);
  });
}

/** Resolve local-only image blobs before rendering annotations in a static export. */
export async function resolveLocalImageAssets(objects: AnnObj[], missingMessage: string): Promise<AnnObj[]> {
  return Promise.all(objects.map(async (object) => {
    if (object.type !== 'image' || !object.assetId || object.src) return object;
    const blob = await getBlob(object.assetId);
    if (!blob) throw new Error(missingMessage);
    return { ...object, src: await localImageBlobAsDataUrl(blob), assetId: undefined };
  }));
}
