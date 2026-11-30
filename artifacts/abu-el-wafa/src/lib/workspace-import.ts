import { createDoc, uid, type DocMeta, type PaperStyle } from '@/lib/db';
import { friendlyPdfError, inspectPdf, isPdfFile } from '@/lib/pdf';
import { friendlyPptxError, inspectPptx, isPptxFilename } from '@/lib/pptx';

type Translate = (ar: string, en: string) => string;

/** Imports a PDF or PPTX from device storage into the library and returns its metadata. Throws a readable Error. */
export async function importDocumentFromDevice(file: File, t: Translate): Promise<DocMeta> {
  const now = Date.now();
  const id = uid();
  try {
    if (await isPdfFile(file)) {
      const { pageCount, thumbnail } = await inspectPdf(file);
      const doc: DocMeta = {
        id, kind: 'pdf', title: file.name.replace(/\.(pdf|pptx)$/i, ''), createdAt: now, updatedAt: now, openedAt: null,
        favorite: false, folderId: null, pageCount, size: file.size, thumbnail, lastPage: 1,
      };
      await createDoc(doc, file);
      return doc;
    }
    if (isPptxFilename(file.name)) {
      const { pageCount, thumbnail, pageWidth, pageHeight } = await inspectPptx(file);
      const doc: DocMeta = {
        id, kind: 'pptx', title: file.name.replace(/\.(pdf|pptx)$/i, ''), createdAt: now, updatedAt: now, openedAt: null,
        favorite: false, folderId: null, pageCount, size: file.size, thumbnail, lastPage: 1, pageWidth, pageHeight,
      };
      await createDoc(doc, file);
      return doc;
    }
  } catch (error) {
    const friendly = isPptxFilename(file.name) ? friendlyPptxError(error) : friendlyPdfError(error);
    throw new Error(/quota/i.test(friendly) ? t('مساحة التخزين ممتلئة', 'Storage is full') : friendly);
  }
  throw new Error(t('اختر ملف PDF أو PowerPoint بصيغة PPTX', 'Choose a PDF or PowerPoint PPTX file'));
}

/** Imports an image as an independent single-page annotation notebook (same shape the library creates). */
export async function importImageFromDevice(file: File, t: Translate): Promise<DocMeta> {
  if (!file.type.startsWith('image/')) throw new Error(t('اختر صورة بصيغة مدعومة', 'Choose a supported image file'));
  if (file.size > 40 * 1024 * 1024) throw new Error(t('حجم الصورة أكبر من الحد الآمن (40 ميجابايت)', 'Image exceeds the safe 40 MB limit'));
  const bitmap = await createImageBitmap(file);
  try {
    if (!bitmap.width || !bitmap.height) throw new Error(t('تعذر قراءة أبعاد الصورة', 'Could not read image dimensions'));
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const pageWidth = Math.max(1, Math.round(bitmap.width * scale));
    const pageHeight = Math.max(1, Math.round(bitmap.height * scale));
    const thumbScale = Math.min(1, 360 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * thumbScale));
    canvas.height = Math.max(1, Math.round(bitmap.height * thumbScale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error(t('تعذر تجهيز معاينة الصورة', 'Could not prepare an image preview'));
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const thumbnail = canvas.toDataURL('image/jpeg', 0.78);
    const now = Date.now();
    const doc: DocMeta = {
      id: uid(), kind: 'note', title: file.name.replace(/\.[^.]+$/, '') || t('صورة', 'Image'), createdAt: now, updatedAt: now, openedAt: null,
      favorite: false, folderId: null, pageCount: 1, size: file.size, thumbnail, lastPage: 1, paper: 'plain', imageNote: true, pageWidth, pageHeight,
    };
    await createDoc(doc, file);
    return doc;
  } finally {
    bitmap.close();
  }
}

export async function createNoteDocument(title: string, paper: PaperStyle): Promise<DocMeta> {
  const now = Date.now();
  const doc: DocMeta = {
    id: uid(), kind: 'note', title, createdAt: now, updatedAt: now, openedAt: null, favorite: false, folderId: null,
    pageCount: 1, size: 0, thumbnail: null, lastPage: 1, paper,
  };
  await createDoc(doc);
  return doc;
}
