import type { PptxRenderer } from 'pptx-browser';
import {
  isPptxFilename,
  MAX_PPTX_FILE_BYTES,
  pptxFileSizeError,
  pptxPageDimensions,
} from './pptx-file-policy.mjs';

export { isPptxFilename, MAX_PPTX_FILE_BYTES, pptxPageDimensions };

export interface PptxInspection {
  pageCount: number;
  thumbnail: string | null;
  pageWidth: number;
  pageHeight: number;
}

export function validatePptxFile(file: Pick<File, 'name' | 'size'>) {
  if (!isPptxFilename(file.name)) throw new Error('ليس ملف PowerPoint بصيغة PPTX');
  const sizeError = pptxFileSizeError(file.size);
  if (sizeError) throw new Error(sizeError === 'PPTX_TOO_LARGE'
    ? 'حجم العرض أكبر من الحد الآمن للاستيراد (100 ميجابايت)'
    : 'حجم ملف PPTX غير صالح');
}

export async function hasPptxZipSignature(file: Blob): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return bytes[0] === 0x50 && bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[2] === 0x05 && bytes[3] === 0x06) ||
      (bytes[2] === 0x07 && bytes[3] === 0x08));
}

export async function inspectPptx(file: File): Promise<PptxInspection> {
  validatePptxFile(file);
  if (!(await hasPptxZipSignature(file))) throw new Error('الملف لا يحتوي على بنية PPTX/ZIP صالحة');

  const { PptxRenderer } = await import('pptx-browser');
  const renderer = new PptxRenderer();
  try {
    await renderer.load(file);
    const info = renderer.getInfo();
    if (!Number.isInteger(info.slideCount) || info.slideCount < 1) {
      throw new Error('عرض PowerPoint لا يحتوي على شرائح قابلة للعرض');
    }
    const dimensions = pptxPageDimensions(info.widthEmu, info.heightEmu);
    let thumbnail: string | null = null;
    try {
      const canvas = document.createElement('canvas');
      await renderer.renderSlide(0, canvas, 320);
      thumbnail = canvas.toDataURL('image/jpeg', 0.76);
      canvas.width = 0;
      canvas.height = 0;
    } catch {
      // The deck remains importable if a thumbnail-only visual feature is unsupported.
    }
    return {
      pageCount: info.slideCount,
      thumbnail,
      pageWidth: dimensions.width,
      pageHeight: dimensions.height,
    };
  } finally {
    renderer.destroy();
  }
}

export async function openPptxRenderer(blob: Blob, onProgress?: (progress: number, message: string) => void) {
  if (blob.size > MAX_PPTX_FILE_BYTES) {
    throw new Error('حجم عرض PPTX أكبر من الحد الآمن للاستيراد (100 ميجابايت)');
  }
  if (!(await hasPptxZipSignature(blob))) throw new Error('الملف المحلي لا يحتوي على بنية PPTX صالحة');
  const { PptxRenderer } = await import('pptx-browser');
  const renderer = new PptxRenderer();
  try {
    await renderer.load(blob, onProgress);
    if (renderer.slideCount < 1) throw new Error('عرض PowerPoint لا يحتوي على شرائح قابلة للعرض');
    return renderer;
  } catch (error) {
    renderer.destroy();
    throw error;
  }
}

export function friendlyPptxError(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (/Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(message)) {
    return 'تعذر تحميل محرّك PowerPoint مؤقتًا. حدّثي الصفحة ثم أعيدي استيراد الملف.';
  }
  if (message.includes('PPTX_TOO_LARGE') || message.includes('100 ميجابايت')) return 'حجم العرض أكبر من الحد الآمن للاستيراد (100 ميجابايت)';
  if (/Deflate|DecompressionStream|ZIP|PPTX|presentation\.xml/i.test(message)) {
    return `تعذر قراءة العرض. تأكد من أنه ملف PPTX غير تالف. (${message || 'بنية غير مدعومة'})`;
  }
  return message || 'تعذر فتح عرض PowerPoint محلياً';
}
