import type { AnnObj } from '@/lib/annotations';
import {
  createDoc,
  deleteDoc,
  getDoc,
  getWhiteboardAnnotations,
  getWhiteboardAsset,
  getWhiteboardPages,
  getWhiteboardProject,
  saveWhiteboardAnnotations,
  saveWhiteboardAsset,
  saveWhiteboardProject,
  uid,
  type DocMeta,
} from '@/lib/db';
import { resolveWhiteboardOrientation, resolveWhiteboardViewMode, type BoardImage, type WhiteboardPage, type WhiteboardProject } from '@/lib/whiteboard-model';
import { calculateWhiteboardViewFrame } from '@/lib/whiteboard-view';

export type WhiteboardOutputFormat = 'pdf' | 'png' | 'jpg';
export type WhiteboardOutputQuality = 'standard' | 'high' | 'print';
export interface WhiteboardOutputOptions {
  pageIds: string[];
  format: WhiteboardOutputFormat;
  quality: WhiteboardOutputQuality;
  lessonTitle: string;
  teacherName: string;
  pageNumbers: boolean;
  includeSourceReferences: boolean;
}

interface BoardArchiveV1 {
  format: 'abu-el-wafa-whiteboard';
  version: 1;
  project: WhiteboardProject;
  pages: WhiteboardPage[];
  annotations: Record<string, AnnObj[]>;
  assetTypes?: Record<string, string>;
}

const archiveLimitBytes = 200 * 1024 * 1024;

function asBytes(data: Uint8Array) {
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return copy.buffer;
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function safeFilename(title: string) {
  return (title || 'whiteboard').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-').slice(0, 80) || 'whiteboard';
}

function qualityScale(quality: WhiteboardOutputQuality) {
  return quality === 'print' ? 3 : quality === 'high' ? 1.65 : 1;
}

function colorWithAlpha(color: string, alpha: number): string {
  if (/^#[0-9a-f]{6}$/i.test(color)) {
    const value = Number.parseInt(color.slice(1), 16);
    return `rgba(${value >> 16},${(value >> 8) & 255},${value & 255},${alpha})`;
  }
  return color;
}

function drawPaper(ctx: CanvasRenderingContext2D, page: WhiteboardPage, scale: number) {
  const width = page.width * scale;
  const height = page.height * scale;
  ctx.fillStyle = page.paperColor;
  ctx.fillRect(0, 0, width, height);
  const step = Math.max(12, page.spacing) * scale;
  ctx.strokeStyle = colorWithAlpha(page.lineColor, 0.7);
  ctx.fillStyle = colorWithAlpha(page.lineColor, 0.7);
  ctx.lineWidth = Math.max(1, scale * 0.55);

  if (page.pattern === 'lined' || ['line', 'cornell', 'science-explanation', 'comparison-interview'].includes(page.layout)) {
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (page.pattern === 'grid' || page.layout === 'grid') {
    for (let x = step; x < width; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
    for (let y = step; y < height; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
  } else if (page.pattern === 'dotted' || page.layout === 'dotted') {
    for (let y = step; y < height; y += step) for (let x = step; x < width; x += step) {
      ctx.beginPath(); ctx.arc(x, y, Math.max(0.8, scale * 0.6), 0, Math.PI * 2); ctx.fill();
    }
  }

  const margin = page.margin * scale;
  ctx.beginPath();
  ctx.moveTo(margin, 0);
  ctx.lineTo(margin, height);
  ctx.stroke();
  if (page.layout === 'two-column') {
    ctx.beginPath(); ctx.moveTo(width / 2, 0); ctx.lineTo(width / 2, height); ctx.stroke();
  } else if (page.layout === 'cornell') {
    ctx.beginPath(); ctx.moveTo(width * 0.28, 0); ctx.lineTo(width * 0.28, height); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, height * 0.78); ctx.lineTo(width, height * 0.78); ctx.stroke();
  } else if (page.layout === 'science-explanation') {
    for (const ratio of [0.31, 0.66]) { ctx.beginPath(); ctx.moveTo(0, height * ratio); ctx.lineTo(width, height * ratio); ctx.stroke(); }
  } else if (page.layout === 'comparison-interview') {
    for (const ratio of [0.22, 0.55]) { ctx.beginPath(); ctx.moveTo(0, height * ratio); ctx.lineTo(width, height * ratio); ctx.stroke(); }
  }
  if (page.layout === 'cover') {
    ctx.strokeStyle = page.lineColor;
    ctx.strokeRect(width * 0.1, height * 0.18, width * 0.8, 1);
    ctx.font = `${18 * scale}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#243b47';
    ctx.fillText(page.title, width / 2, height * 0.23);
    ctx.strokeRect(width * 0.1, height * 0.31, width * 0.8, 1);
  }
}

function drawArrowHead(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, size: number) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - size * Math.cos(angle - Math.PI / 6), y2 - size * Math.sin(angle - Math.PI / 6));
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - size * Math.cos(angle + Math.PI / 6), y2 - size * Math.sin(angle + Math.PI / 6));
  ctx.stroke();
}

function drawAnnotations(ctx: CanvasRenderingContext2D, objects: AnnObj[], scale: number) {
  for (const object of objects) {
    ctx.save();
    ctx.strokeStyle = object.color;
    ctx.fillStyle = object.color;
    ctx.lineWidth = Math.max(0.5, (object.type === 'text' ? object.width : object.width) * scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (object.type === 'pen' || object.type === 'highlight') {
      const points = object.points;
      if (points.length >= 4) {
        ctx.globalAlpha = object.opacity !== undefined
          ? Math.max(0, Math.min(1, object.opacity > 1 ? object.opacity / 100 : object.opacity))
          : object.type === 'highlight' ? 0.42 : 1;
        for (let index = 0; index < points.length - 2; index += 2) {
          if (object.breaks?.includes(index / 2)) continue;
          ctx.lineWidth = Math.max(0.5, (object.widths?.[index / 2] ?? object.width) * scale);
          ctx.beginPath();
          ctx.moveTo(points[index] * scale, points[index + 1] * scale);
          ctx.lineTo(points[index + 2] * scale, points[index + 3] * scale);
          ctx.stroke();
        }
      }
    } else if (object.type === 'line' || object.type === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(object.x1 * scale, object.y1 * scale);
      ctx.lineTo(object.x2 * scale, object.y2 * scale);
      ctx.stroke();
      if (object.type === 'arrow') drawArrowHead(ctx, object.x1 * scale, object.y1 * scale, object.x2 * scale, object.y2 * scale, Math.max(8, object.width * scale * 4));
    } else if (object.type === 'rect') {
      ctx.strokeRect(object.x1 * scale, object.y1 * scale, (object.x2 - object.x1) * scale, (object.y2 - object.y1) * scale);
    } else if (object.type === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse((object.x1 + object.x2) * scale / 2, (object.y1 + object.y2) * scale / 2, Math.abs(object.x2 - object.x1) * scale / 2, Math.abs(object.y2 - object.y1) * scale / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (object.type === 'triangle' || object.type === 'polyline') {
      if (object.points.length >= 4) {
        ctx.beginPath();
        ctx.moveTo(object.points[0] * scale, object.points[1] * scale);
        for (let index = 2; index < object.points.length; index += 2) ctx.lineTo(object.points[index] * scale, object.points[index + 1] * scale);
        if (object.type === 'triangle') ctx.closePath();
        ctx.stroke();
      }
    } else if (object.type === 'text') {
      ctx.font = `${Math.max(8, object.size) * scale}px sans-serif`;
      ctx.textBaseline = 'top';
      ctx.direction = 'rtl';
      const lines = object.text.split('\n');
      lines.forEach((line, index) => ctx.fillText(line, object.x * scale, (object.y + index * object.size * 1.25) * scale, object.width * scale));
    }
    ctx.restore();
  }
}

function drawSolutionCovers(ctx: CanvasRenderingContext2D, page: WhiteboardPage, scale: number) {
  for (const cover of page.solutionCovers ?? []) {
    if (cover.revealed) continue;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    if (cover.kind === 'freeform' && cover.points && cover.points.length >= 6) {
      ctx.beginPath();
      ctx.moveTo(cover.points[0]! * scale, cover.points[1]! * scale);
      for (let index = 2; index < cover.points.length; index += 2) ctx.lineTo(cover.points[index]! * scale, cover.points[index + 1]! * scale);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(cover.x * scale, cover.y * scale, cover.width * scale, cover.height * scale);
    }
    ctx.restore();
  }
}

function drawExamCard(ctx: CanvasRenderingContext2D, page: WhiteboardPage, scale: number) {
  const card = page.examCard;
  if (!card?.question.trim()) return;
  const pad = 12 * scale;
  const boxWidth = Math.min(page.width * 0.52, 340) * scale;
  const lineHeight = 20 * scale;
  const rows = [card.question, ...card.choices.map((choice, index) => `${String.fromCharCode(65 + index)}. ${choice}`)];
  if (card.revealed && card.correctIndex !== null) rows.push(`الإجابة الصحيحة: ${String.fromCharCode(65 + card.correctIndex)}`);
  const boxHeight = rows.length * lineHeight + pad * 2;
  const x = page.width * scale - boxWidth - pad;
  const y = pad;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,.96)';
  ctx.strokeStyle = '#b99b53';
  ctx.lineWidth = Math.max(1, scale);
  ctx.beginPath();
  ctx.roundRect(x, y, boxWidth, boxHeight, 10 * scale);
  ctx.fill();
  ctx.stroke();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#12243a';
  rows.forEach((row, index) => {
    ctx.font = `${(index === 0 ? 13 : 11) * scale}px sans-serif`;
    ctx.fillText(row, x + boxWidth - pad, y + pad + index * lineHeight, boxWidth - 2 * pad);
  });
  ctx.restore();
}

async function imageBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') return createImageBitmap(blob);
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(blob);
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('تعذر تحميل صورة من السبورة للتصدير')); };
    image.src = url;
  });
}

async function renderPageCanvas(
  projectId: string,
  page: WhiteboardPage,
  objects: AnnObj[],
  images: BoardImage[],
  options: WhiteboardOutputOptions,
  pageIndex: number,
  totalPages: number,
): Promise<HTMLCanvasElement> {
  const scale = qualityScale(options.quality);
  const hasFooter = Boolean(options.lessonTitle || options.teacherName || options.pageNumbers || (options.includeSourceReferences && page.sourceDocId && page.sourcePage));
  const footer = hasFooter ? 38 : 0;
  const orientation = resolveWhiteboardOrientation(page);
  const pageWidth = orientation === 'landscape' ? Math.max(page.width, page.height) : Math.min(page.width, page.height);
  const pageHeight = orientation === 'landscape' ? Math.min(page.width, page.height) : Math.max(page.width, page.height);
  const viewMode = resolveWhiteboardViewMode(page);
  const pageFrame = calculateWhiteboardViewFrame(pageWidth, pageHeight, page.width, page.height, orientation, viewMode);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(pageWidth * scale));
  canvas.height = Math.max(1, Math.round((pageHeight + footer) * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('المتصفح لا يدعم تجهيز لوحة التصدير');
  drawPaper(ctx, { ...page, width: pageWidth, height: pageHeight }, scale);

  ctx.save();
  ctx.translate(pageFrame.contentLeft * scale, pageFrame.contentTop * scale);
  ctx.scale(pageFrame.contentScaleX, pageFrame.contentScaleY);
  for (const image of images) {
    const blob = await getWhiteboardAsset(projectId, image.assetId);
    if (!blob) continue;
    const bitmap = await imageBitmap(blob);
    ctx.drawImage(bitmap, image.x * scale, image.y * scale, image.width * scale, image.height * scale);
    if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close();
  }
  drawSolutionCovers(ctx, page, scale);
  drawAnnotations(ctx, objects, scale);
  drawExamCard(ctx, page, scale);
  ctx.restore();
  if (footer) {
    const y = pageHeight * scale;
    ctx.fillStyle = '#f7f8f8';
    ctx.fillRect(0, y, canvas.width, footer * scale);
    ctx.fillStyle = '#263943';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.font = `${10 * scale}px sans-serif`;
    const labels = [
      options.lessonTitle,
      options.teacherName,
      options.pageNumbers ? `${pageIndex + 1} / ${totalPages}` : '',
      options.includeSourceReferences && page.sourceDocId && page.sourcePage ? `PDF · ${page.sourcePage}` : '',
    ].filter(Boolean);
    labels.forEach((label, index) => ctx.fillText(label, canvas.width - 16 * scale, y + ((index + 1) * footer * scale) / (labels.length + 1)));
  }
  return canvas;
}

function canvasBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('تعذر تحويل صفحة السبورة إلى صورة')), mimeType, quality));
}

export async function exportWhiteboard(project: WhiteboardProject, pages: WhiteboardPage[], options: WhiteboardOutputOptions) {
  const selectedPages = options.pageIds.map((id) => pages.find((page) => page.id === id)).filter((page): page is WhiteboardPage => Boolean(page));
  if (!selectedPages.length) throw new Error('اختر صفحة واحدة على الأقل للتصدير');
  const filename = safeFilename(options.lessonTitle || project.title);
  if (options.format === 'pdf') {
    const { PDFDocument } = await import('pdf-lib');
    const pdf = await PDFDocument.create();
    for (const [index, pageData] of selectedPages.entries()) {
      const canvas = await renderPageCanvas(project.id, pageData, await getWhiteboardAnnotations(project.id, pageData.id), pageData.images ?? [], options, index, selectedPages.length);
      const png = await canvasBlob(canvas, 'image/png');
      const embedded = await pdf.embedPng(asBytes(new Uint8Array(await png.arrayBuffer())));
      const page = pdf.addPage([pageData.width, pageData.height + (canvas.height / qualityScale(options.quality) - pageData.height)]);
      page.drawImage(embedded, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
      canvas.width = 1;
      canvas.height = 1;
    }
    const bytes = await pdf.save();
    download(new Blob([toArrayBuffer(bytes)], { type: 'application/pdf' }), `${filename}.pdf`);
    return;
  }

  const { zipSync } = await import('fflate');
  const files: Record<string, Uint8Array> = {};
  for (const [index, page] of selectedPages.entries()) {
    const canvas = await renderPageCanvas(project.id, page, await getWhiteboardAnnotations(project.id, page.id), page.images ?? [], options, index, selectedPages.length);
    const blob = await canvasBlob(canvas, options.format === 'png' ? 'image/png' : 'image/jpeg', options.format === 'jpg' ? 0.92 : undefined);
    files[`${filename}-${String(index + 1).padStart(2, '0')}.${options.format}`] = new Uint8Array(await blob.arrayBuffer());
    canvas.width = 1;
    canvas.height = 1;
  }
  const zip = zipSync(files, { level: 1 });
  download(new Blob([toArrayBuffer(zip)], { type: 'application/zip' }), `${filename}-pages.zip`);
}

export async function exportEditableWhiteboard(projectId: string) {
  const project = await getWhiteboardProject(projectId);
  if (!project) throw new Error('السبورة غير موجودة');
  const allPages = await getWhiteboardPages(projectId);
  const pages = project.pageIds.map((id) => allPages.find((page) => page.id === id)).filter((page): page is WhiteboardPage => Boolean(page));
  const annotations: Record<string, AnnObj[]> = {};
  const files: Record<string, Uint8Array> = {};
  const assetTypes: Record<string, string> = {};
  for (const page of pages) {
    annotations[page.id] = await getWhiteboardAnnotations(projectId, page.id);
    for (const image of page.images ?? []) {
      const asset = await getWhiteboardAsset(projectId, image.assetId);
      if (!asset) throw new Error('أحد ملفات الصور المرتبطة بالسبورة غير موجود في التخزين المحلي');
      if (!files[`assets/${image.assetId}`]) {
        files[`assets/${image.assetId}`] = new Uint8Array(await asset.arrayBuffer());
        assetTypes[image.assetId] = asset.type || 'application/octet-stream';
      }
    }
  }
  const manifest: BoardArchiveV1 = { format: 'abu-el-wafa-whiteboard', version: 1, project, pages, annotations, assetTypes };
  files['manifest.json'] = new TextEncoder().encode(JSON.stringify(manifest));
  const { zipSync } = await import('fflate');
  const zipped = zipSync(files, { level: 1 });
  download(new Blob([toArrayBuffer(zipped)], { type: 'application/zip' }), `${safeFilename(project.title)}.aewboard`);
}

export async function importEditableWhiteboard(file: File): Promise<DocMeta> {
  if (file.size > archiveLimitBytes) throw new Error('ملف المشروع أكبر من الحد الآمن للاستيراد (200 ميجابايت)');
  const { unzipSync } = await import('fflate');
  const contents = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const totalSize = Object.values(contents).reduce((total, value) => total + value.byteLength, 0);
  if (totalSize > archiveLimitBytes) throw new Error('محتوى ملف المشروع أكبر من الحد الآمن للاستيراد');
  const manifestBytes = contents['manifest.json'];
  if (!manifestBytes) throw new Error('ملف المشروع لا يحتوي على بيانات السبورة');
  let parsed: unknown;
  try { parsed = JSON.parse(new TextDecoder().decode(manifestBytes)); }
  catch { throw new Error('بيانات ملف المشروع غير صالحة'); }
  if (!parsed || typeof parsed !== 'object') throw new Error('بيانات ملف المشروع غير صالحة');
  const archive = parsed as Partial<BoardArchiveV1>;
  if (archive.format !== 'abu-el-wafa-whiteboard' || archive.version !== 1 || !archive.project || !Array.isArray(archive.pages) || !archive.annotations) {
    throw new Error('إصدار ملف المشروع غير مدعوم');
  }
  const validArchive = archive as BoardArchiveV1;
  const sourceProject = validArchive.project;
  if (typeof sourceProject.title !== 'string' || !sourceProject.title || !Array.isArray(sourceProject.pageIds) || !sourceProject.pageIds.length) {
    throw new Error('بيانات مشروع السبورة غير مكتملة');
  }
  if (!sourceProject.id || typeof sourceProject.id !== 'string' || !Array.isArray(validArchive.pages) ||
      !validArchive.annotations || typeof validArchive.annotations !== 'object') {
    throw new Error('بيانات مشروع السبورة غير صالحة');
  }
  if (archive.pages.length !== sourceProject.pageIds.length || new Set(sourceProject.pageIds).size !== sourceProject.pageIds.length) {
    throw new Error('ترتيب الصفحات في ملف المشروع غير متسق');
  }
  const oldProjectId = sourceProject.id;
  const newProjectId = uid();
  const pageIds = new Map<string, string>();
  const validLayouts = new Set(['blank', 'cover', 'line', 'grid', 'dotted', 'two-column', 'cornell', 'mind-map', 'science-explanation', 'comparison-interview']);
  for (const page of validArchive.pages) {
    if (!page || typeof page.id !== 'string' || page.projectId !== oldProjectId ||
        !Number.isFinite(page.width) || page.width <= 0 || page.width > 20_000 ||
        !Number.isFinite(page.height) || page.height <= 0 || page.height > 20_000 ||
        !validLayouts.has(page.layout) || !/^#[0-9a-f]{6}$/i.test(page.paperColor) ||
        !/^#[0-9a-f]{6}$/i.test(page.lineColor) || !Array.isArray(page.images ?? [])) {
      throw new Error('بيانات صفحة غير صالحة في ملف المشروع');
    }
    pageIds.set(page.id, uid());
    const pageAnnotations = validArchive.annotations[page.id];
    if (pageAnnotations !== undefined && !Array.isArray(pageAnnotations)) throw new Error('بيانات التعليقات غير صالحة في ملف المشروع');
    for (const image of page.images ?? []) {
      if (!image || typeof image.assetId !== 'string' || !image.assetId ||
          ![image.x, image.y, image.width, image.height].every(Number.isFinite) || image.width <= 0 || image.height <= 0 ||
          !contents[`assets/${image.assetId}`] || !(validArchive.assetTypes?.[image.assetId] ?? '').startsWith('image/')) {
        throw new Error('صورة غير صالحة أو مفقودة في ملف السبورة');
      }
    }
  }
  if (sourceProject.pageIds.some((id) => !pageIds.has(id))) throw new Error('ترتيب صفحات ملف المشروع غير مكتمل');
  const assetIds = new Map<string, string>();
  for (const page of validArchive.pages) {
    for (const image of page.images ?? []) if (!assetIds.has(image.assetId)) assetIds.set(image.assetId, uid());
  }
  const newPages = validArchive.pages.map((page) => ({
    ...page,
    id: pageIds.get(page.id)!,
    projectId: newProjectId,
    images: (page.images ?? []).map((image) => ({ ...image, assetId: assetIds.get(image.assetId)! })),
  }));
  const newProject: WhiteboardProject = {
    ...sourceProject,
    id: newProjectId,
    pageIds: sourceProject.pageIds.map((id) => pageIds.get(id)!),
    activePageId: pageIds.get(sourceProject.activePageId) ?? pageIds.get(sourceProject.pageIds[0])!,
    scrollTop: 0,
    scrollLeft: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const now = Date.now();
  const meta: DocMeta = {
    id: newProjectId, kind: 'note', title: newProject.title, createdAt: now, updatedAt: now, openedAt: now,
    favorite: false, folderId: null, pageCount: newPages.length, size: 0, thumbnail: null,
    lastPage: Math.max(1, newProject.pageIds.indexOf(newProject.activePageId) + 1), whiteboard: true, whiteboardSourceDocId: newProject.sourceDocId,
  };
  const annotationEntries = newPages.map((page) => [page.id, validArchive.annotations[validArchive.pages.find((oldPage) => pageIds.get(oldPage.id) === page.id)?.id ?? ''] ?? []] as [string, AnnObj[]]);
  await createDoc(meta);
  try {
    await saveWhiteboardProject(newProject, newPages, annotationEntries);
    for (const [oldId, newId] of assetIds) {
      const data = contents[`assets/${oldId}`];
      if (data) await saveWhiteboardAsset(newProjectId, newId, new Blob([toArrayBuffer(data)], { type: validArchive.assetTypes?.[oldId] ?? 'application/octet-stream' }));
    }
  } catch (error) {
    await deleteDoc(newProjectId);
    throw error;
  }
  return meta;
}
