import { isAndroidTauriRuntime } from '@/lib/pdf-runtime-diagnostics';
import type { PenSpeedPreset, PenStabilizer } from './pen-settings';
import type { SmartShapeSensitivity } from './smart-shape-settings';
import {
  annKey,
  applyNativeAnnotationOperations,
  getAnnotations,
  getBlob,
  listAnnotationPageNumbers,
  type NativeAnnotationOperation,
} from '@/lib/db';
import type { AnnObj, Brush } from '@/lib/annotations';
import { localImageBlobAsDataUrl } from '@/lib/local-image-assets';
import { miniWhiteboardInkStorageKey } from '@/lib/mini-whiteboard-storage';
import type { MiniWhiteboardExtension } from '@/lib/mini-whiteboard';

const TRANSFER_CHUNK_BYTES = 256 * 1024;
const MAX_ANNOTATION_OBJECT_JSON_BYTES = 8 * 1024 * 1024;
const MAX_ANNOTATION_SNAPSHOT_BYTES_PER_PAGE = 8 * 1024 * 1024;
const MAX_NATIVE_ANNOTATION_IMAGE_BYTES = 30 * 1024 * 1024;
const nativeImageTransfers = new Map<string, Promise<void>>();
const nativeImageTransferKeys = new Set<string>();
const nativeViewportGenerations = new Map<string, number>();
const nativeViewportPageAssets = new Map<string, Map<number, Set<string>>>();
const nativeViewportMiniAssets = new Map<string, Map<string, Set<string>>>();
const nativeAssetTransferGenerations = new Map<string, number>();
const nativeImageActiveTransfers = new Map<string, { bridge: AndroidNativePdfBridge; transferId: string }>();

export type AndroidNativePdfFitMode = 'width' | 'page' | 'fill' | 'stretch' | 'custom';

export function resolveAndroidNativePdfFitMode(
  mode: 'width' | 'page' | 'fill' | 'stretch' | null,
): AndroidNativePdfFitMode {
  return mode ?? 'custom';
}

export type NativePdfPenStyle = {
  annotationLayer?: 'page' | 'board';
  annotationDocId?: string;
  tool?: 'pen' | 'pencil' | 'highlight';
  color: string;
  width: number;
  opacity: number;
  eraserMode?: 'stroke' | 'area' | 'object';
  eraserSensitivity?: number;
  eraserOnlyHighlighter?: boolean;
  eraserPressureEnabled?: boolean;
  pressureModeEnabled?: boolean;
  pressureSensitivity?: number;
  brush: Brush;
  brushPresetId?: string | null;
  smoothing?: number;
  stabilizer?: PenStabilizer;
  speedPreset?: PenSpeedPreset;
  lowLatency?: boolean;
  handwritingEnhancement?: boolean;
  smartShapesEnabled?: boolean;
  smartShapeHoldDelayMs?: number;
  smartShapeSensitivity?: SmartShapeSensitivity;
  fitMode?: AndroidNativePdfFitMode;
  fitPageNumber?: number;
  bookMode?: boolean;
  pageRotation?: number;
  rotationByPage?: Record<string, number>;
  highlightBehindInk?: boolean;
  anchorPage?: number;
  anchorOffset?: number;
  zoom?: number;
  sourcePageOverlay?: boolean;
  sourcePageReferences?: Record<string, number>;
  shapeStyle?: {
    opacity: number;
    color: string;
    width: number;
    lineStyle: 'solid' | 'dashed' | 'dotted';
    strokeOpacity: number;
    filled: boolean;
    fillColor: string;
    fillOpacity: number;
  } | null;
  miniWhiteboards?: MiniWhiteboardExtension[];
};

export type AndroidNativePdfBridge = {
  setWorkspaceFullscreen?(fullscreen: boolean): void;
  isHandwritingModelInstalled?(language: string): boolean;
  beginHandwritingModelTransfer?(language: string, byteCount: number): string;
  appendHandwritingModelTransferChunk?(transferId: string, base64Chunk: string): boolean;
  finishHandwritingModelTransfer?(transferId: string): boolean;
  cancelHandwritingModelTransfer?(transferId: string): void;
  recognizeHandwriting?(requestId: string, base64Jpeg: string): boolean;
  cancelHandwritingRecognition?(requestId: string): void;
  showNativeHandwritingReview?(
    requestId: string,
    annotationKey: string,
    objectIdsJson: string,
    recognizedText: string,
  ): boolean;
  beginTransfer(fileName: string, pageNumber: number, byteCount: number, docId: string, penStyleJson: string): string;
  appendTransferChunk(transferId: string, base64Chunk: string): boolean;
  beginAnnotationSnapshot(transferId: string): boolean;
  appendAnnotationSnapshotChunk(transferId: string, base64Chunk: string): boolean;
  finishAnnotationSnapshot(transferId: string): boolean;
  finishTransfer(transferId: string): string;
  cancelTransfer(transferId: string): void;
  getPendingAnnotationJournal(): string;
  acknowledgeAnnotationJournal(idsJson: string): boolean;
  finishWorkspaceTransfer?(
    transferId: string,
    viewportId: string,
    zIndex: number,
    leftCssPx: number,
    topCssPx: number,
    widthCssPx: number,
    heightCssPx: number,
    devicePixelRatio: number,
    sourceReferencePdfTransferId: string,
  ): string;
  updateWorkspaceBounds?(
    viewportId: string,
    zIndex: number,
    leftCssPx: number,
    topCssPx: number,
    widthCssPx: number,
    heightCssPx: number,
    devicePixelRatio: number,
    visible: boolean,
  ): boolean;
  setWorkspaceTool?(
    viewportId: string,
    tool: string,
    temporarySelection: boolean,
    color: string,
    width: number,
    brush: string,
    eraserMode: string,
    eraserSensitivity: number,
    eraserOnlyHighlighter: boolean,
    eraserPressureEnabled: boolean,
    opacity: number,
    pressureModeEnabled: boolean,
    pressureSensitivity: number,
    shapeStyleJson: string,
    highlightBehindInk: boolean,
    zoomEnabled: boolean,
    brushPresetId: string,
    smoothing: number,
    stabilizer: PenStabilizer,
    speedPreset: PenSpeedPreset,
    lowLatency: boolean,
    handwritingEnhancement: boolean,
    smartShapesEnabled: boolean,
    smartShapeHoldDelayMs: number,
    smartShapeSensitivity: SmartShapeSensitivity,
  ): boolean;
  setWorkspaceGeometryGuide?(
    viewportId: string,
    guideJson: string,
    inputMode: 'write' | 'scroll',
    allowTouch: boolean,
  ): boolean;
  setWorkspacePageSelection?(
    viewportId: string,
    mode: 'none' | 'teacher-crop' | 'teacher-cover' | 'translator-text' | 'translator-ocr',
    shape: 'rectangle' | 'freehand',
    allowTouch: boolean,
  ): boolean;
  extractWorkspaceTextRegion?(
    viewportId: string,
    requestId: number,
    pageNumber: number,
    pointsJson: string,
    pageWidth: number,
    pageHeight: number,
  ): boolean;
  renderWorkspaceTextRegionForOcr?(
    viewportId: string,
    requestId: number,
    pageNumber: number,
    pointsJson: string,
    pageWidth: number,
    pageHeight: number,
  ): boolean;
  renderWorkspaceTeacherCrop?(
    viewportId: string,
    requestId: number,
    pageNumber: number,
    pointsJson: string,
    pageWidth: number,
    pageHeight: number,
  ): boolean;
  goToWorkspacePage?(viewportId: string, pageNumber: number): boolean;
  zoomWorkspace?(viewportId: string, factor: number): boolean;
  setWorkspaceFitMode?(viewportId: string, mode: AndroidNativePdfFitMode, referencePage: number): boolean;
  setWorkspaceBookMode?(viewportId: string, enabled: boolean): boolean;
  setWorkspacePageRotations?(viewportId: string, rotationJson: string): boolean;
  scrollWorkspaceToAnchor?(viewportId: string, pageNumber: number, offset: number): boolean;
  undoWorkspace?(viewportId: string): boolean;
  redoWorkspace?(viewportId: string): boolean;
  updateWorkspacePageAnnotations?(viewportId: string, pageNumber: number, annotationsJson: string): boolean;
  setWorkspaceMiniWhiteboards?(viewportId: string, serialized: string): boolean;
  setWorkspaceMiniWhiteboardPlacementMode?(viewportId: string, active: boolean): boolean;
  updateWorkspaceMiniWhiteboardAnnotations?(
    viewportId: string,
    extensionId: string,
    annotationsJson: string,
  ): boolean;
  beginWorkspaceImageTransfer?(viewportId: string, assetId: string, byteCount: number): string;
  appendWorkspaceImageChunk?(transferId: string, base64Chunk: string): boolean;
  finishWorkspaceImageTransfer?(transferId: string, viewportId: string, assetId: string): boolean;
  cancelWorkspaceImageTransfer?(transferId: string): void;
  beginWorkspaceReferencePdfTransfer?(viewportId: string, byteCount: number): string;
  appendWorkspaceReferencePdfChunk?(transferId: string, base64Chunk: string): boolean;
  finishWorkspaceReferencePdfTransfer?(transferId: string): string;
  cancelWorkspaceReferencePdfTransfer?(transferId: string): void;
  deleteWorkspaceReferencePdf?(transferId: string): void;
  showWorkspacePdfExportDialog?(
    viewportId: string,
    currentPage: number,
    pageCount: number,
    title: string,
    highlightBehindInk: boolean,
  ): boolean;
  closeWorkspaceViewport?(viewportId: string): void;
};

export type AndroidNativePdfViewportBounds = {
  zIndex: number;
  left: number;
  top: number;
  width: number;
  height: number;
  devicePixelRatio: number;
};

type WindowWithNativePdfBridge = Window & {
  AewNativePdfReader?: AndroidNativePdfBridge;
};

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  const conversionChunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += conversionChunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + conversionChunk));
  }
  return btoa(binary);
}

function yieldToWebView(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

export function androidNativePdfBridge(): AndroidNativePdfBridge | null {
  if (typeof window === 'undefined' || !isAndroidTauriRuntime()) return null;
  const bridge = (window as WindowWithNativePdfBridge).AewNativePdfReader;
  return bridge
    && typeof bridge.beginTransfer === 'function'
    && typeof bridge.appendTransferChunk === 'function'
    && typeof bridge.beginAnnotationSnapshot === 'function'
    && typeof bridge.appendAnnotationSnapshotChunk === 'function'
    && typeof bridge.finishAnnotationSnapshot === 'function'
    && typeof bridge.finishTransfer === 'function'
    && typeof bridge.cancelTransfer === 'function'
    && typeof bridge.getPendingAnnotationJournal === 'function'
    && typeof bridge.acknowledgeAnnotationJournal === 'function'
    ? bridge
    : null;
}

export function showAndroidNativePdfExportDialog(input: {
  viewportId: string;
  currentPage: number;
  pageCount: number;
  title: string;
  highlightBehindInk: boolean;
}): boolean {
  if (!isAndroidTauriRuntime() || !input.viewportId) return false;
  return androidNativePdfBridge()?.showWorkspacePdfExportDialog?.(
    input.viewportId,
    input.currentPage,
    input.pageCount,
    input.title,
    input.highlightBehindInk,
  ) ?? false;
}

/** Copy a local IndexedDB PDF to Android's private cache without one large IPC/base64 allocation. */
export async function openAndroidNativePdfPreview(input: {
  blob: Blob;
  fileName: string;
  pageNumber: number;
  docId: string;
  annotationLayer?: 'page' | 'board';
  annotationDocId?: string;
  penStyle: NativePdfPenStyle;
  viewportId?: string;
  viewportBounds?: AndroidNativePdfViewportBounds;
  referencePdfBlob?: Blob;
}): Promise<void> {
  const bridge = androidNativePdfBridge();
  if (!bridge) throw new Error('عارض PDF الأصلي غير متاح في هذا الإصدار.');
  installAndroidNativePdfAnnotationJournalSync();
  await syncAndroidNativePdfAnnotationJournal();
  const annotationLayer = input.annotationLayer ?? 'page';
  const annotationDocId = input.annotationDocId ?? input.docId;
  return streamAndroidNativePdf({
    ...input,
    penStyle: { ...input.penStyle, annotationLayer, annotationDocId },
    annotationPages: readAnnotationPages(annotationDocId, annotationLayer),
  }, bridge);
}

export function updateAndroidNativePdfViewport(
  viewportId: string,
  bounds: AndroidNativePdfViewportBounds,
  visible: boolean,
): boolean {
  const bridge = androidNativePdfBridge();
  if (!bridge?.updateWorkspaceBounds) return false;
  return bridge.updateWorkspaceBounds(
    viewportId,
    bounds.zIndex,
    bounds.left,
    bounds.top,
    bounds.width,
    bounds.height,
    bounds.devicePixelRatio,
    visible,
  );
}

export function setAndroidNativePdfViewportTool(input: {
  viewportId: string;
  tool: string;
  temporarySelection: boolean;
  color: string;
  width: number;
  brush: string;
  eraserMode: string;
  eraserSensitivity: number;
  eraserOnlyHighlighter: boolean;
  eraserPressureEnabled: boolean;
  opacity: number;
  pressureModeEnabled: boolean;
  pressureSensitivity: number;
  brushPresetId: string | null;
  smoothing: number;
  stabilizer: PenStabilizer;
  speedPreset: PenSpeedPreset;
  lowLatency: boolean;
  handwritingEnhancement: boolean;
  smartShapesEnabled: boolean;
  smartShapeHoldDelayMs: number;
  smartShapeSensitivity: SmartShapeSensitivity;
  shapeStyle?: NativePdfPenStyle['shapeStyle'];
  highlightBehindInk: boolean;
  zoomEnabled: boolean;
}): boolean {
  const bridge = androidNativePdfBridge();
  if (!bridge?.setWorkspaceTool) return false;
  return bridge.setWorkspaceTool(
    input.viewportId,
    input.tool,
    input.temporarySelection,
    input.color,
    input.width,
    input.brush,
    input.eraserMode,
    input.eraserSensitivity,
    input.eraserOnlyHighlighter,
    input.eraserPressureEnabled,
    input.opacity,
    input.pressureModeEnabled,
    input.pressureSensitivity,
    JSON.stringify(input.shapeStyle ?? {}),
    input.highlightBehindInk,
    input.zoomEnabled,
    input.brushPresetId ?? '',
    input.smoothing,
    input.stabilizer,
    input.speedPreset,
    input.lowLatency,
    input.handwritingEnhancement,
    input.smartShapesEnabled,
    input.smartShapeHoldDelayMs,
    input.smartShapeSensitivity,
  );
}

export function setAndroidNativePdfGeometryGuide(input: {
  viewportId: string;
  guide: unknown;
  inputMode: 'write' | 'scroll';
  allowTouch: boolean;
}): boolean {
  const bridge = androidNativePdfBridge();
  if (!bridge?.setWorkspaceGeometryGuide) return false;
  const guideJson = JSON.stringify(input.guide ?? null);
  if (guideJson.length > 8_192) return false;
  return bridge.setWorkspaceGeometryGuide(
    input.viewportId,
    guideJson,
    input.inputMode,
    input.allowTouch,
  );
}

export function setAndroidNativePdfPageSelection(input: {
  viewportId: string;
  mode: 'none' | 'teacher-crop' | 'teacher-cover' | 'translator-text' | 'translator-ocr';
  shape: 'rectangle' | 'freehand';
  allowTouch: boolean;
}): boolean {
  const bridge = androidNativePdfBridge();
  if (!bridge?.setWorkspacePageSelection) return false;
  return bridge.setWorkspacePageSelection(
    input.viewportId,
    input.mode,
    input.shape,
    input.allowTouch,
  );
}

export function extractAndroidNativePdfTextRegion(input: {
  viewportId: string;
  requestId: number;
  pageNumber: number;
  points: number[];
  pageWidth: number;
  pageHeight: number;
}): boolean {
  if (!input.viewportId || !Number.isInteger(input.requestId) || input.requestId <= 0
    || !Number.isInteger(input.pageNumber) || input.pageNumber < 1
    || !Number.isFinite(input.pageWidth) || input.pageWidth <= 0
    || !Number.isFinite(input.pageHeight) || input.pageHeight <= 0
    || input.points.length < 6 || input.points.length > 2_400 || input.points.length % 2 !== 0
    || !input.points.every(Number.isFinite)
  ) return false;
  return androidNativePdfBridge()?.extractWorkspaceTextRegion?.(
    input.viewportId,
    input.requestId,
    input.pageNumber,
    JSON.stringify(input.points),
    Math.round(input.pageWidth),
    Math.round(input.pageHeight),
  ) ?? false;
}

export function renderAndroidNativePdfTextRegionForOcr(input: {
  viewportId: string;
  requestId: number;
  pageNumber: number;
  points: number[];
  pageWidth: number;
  pageHeight: number;
}): boolean {
  if (!input.viewportId || !Number.isInteger(input.requestId) || input.requestId <= 0
    || !Number.isInteger(input.pageNumber) || input.pageNumber < 1
    || !Number.isFinite(input.pageWidth) || input.pageWidth <= 0
    || !Number.isFinite(input.pageHeight) || input.pageHeight <= 0
    || input.points.length < 6 || input.points.length > 2_400 || input.points.length % 2 !== 0
    || !input.points.every(Number.isFinite)
  ) return false;
  return androidNativePdfBridge()?.renderWorkspaceTextRegionForOcr?.(
    input.viewportId,
    input.requestId,
    input.pageNumber,
    JSON.stringify(input.points),
    Math.round(input.pageWidth),
    Math.round(input.pageHeight),
  ) ?? false;
}

export function renderAndroidNativePdfTeacherCrop(input: {
  viewportId: string;
  requestId: number;
  pageNumber: number;
  points: number[];
  pageWidth: number;
  pageHeight: number;
}): boolean {
  if (!input.viewportId || !Number.isInteger(input.requestId) || input.requestId <= 0
    || !Number.isInteger(input.pageNumber) || input.pageNumber < 1
    || !Number.isFinite(input.pageWidth) || input.pageWidth <= 0
    || !Number.isFinite(input.pageHeight) || input.pageHeight <= 0
    || input.points.length < 6 || input.points.length > 2_400 || input.points.length % 2 !== 0
    || !input.points.every(Number.isFinite)
  ) return false;
  return androidNativePdfBridge()?.renderWorkspaceTeacherCrop?.(
    input.viewportId,
    input.requestId,
    input.pageNumber,
    JSON.stringify(input.points),
    Math.round(input.pageWidth),
    Math.round(input.pageHeight),
  ) ?? false;
}

export function goToAndroidNativePdfViewportPage(viewportId: string, pageNumber: number): boolean {
  return androidNativePdfBridge()?.goToWorkspacePage?.(viewportId, pageNumber) ?? false;
}

export function zoomAndroidNativePdfViewport(viewportId: string, factor: number): boolean {
  return androidNativePdfBridge()?.zoomWorkspace?.(viewportId, factor) ?? false;
}

export function setAndroidNativePdfViewportFitMode(
  viewportId: string,
  mode: AndroidNativePdfFitMode,
  referencePage: number,
): boolean {
  return androidNativePdfBridge()?.setWorkspaceFitMode?.(viewportId, mode, referencePage) ?? false;
}

export function setAndroidNativePdfBookMode(
  viewportId: string,
  enabled: boolean,
  bridge: AndroidNativePdfBridge | null = androidNativePdfBridge(),
): boolean {
  return bridge?.setWorkspaceBookMode?.(viewportId, enabled) ?? false;
}

export function setAndroidNativePdfViewportPageRotations(
  viewportId: string,
  rotation: number,
  rotationByPage: Record<string, number>,
): boolean {
  const normalizedRotation = Number.isFinite(rotation) ? ((rotation % 360) + 360) % 360 : 0;
  return androidNativePdfBridge()?.setWorkspacePageRotations?.(
    viewportId,
    JSON.stringify({ default: normalizedRotation, byPage: rotationByPage }),
  ) ?? false;
}

export function scrollAndroidNativePdfViewportToAnchor(
  viewportId: string,
  pageNumber: number,
  offset: number,
): boolean {
  return androidNativePdfBridge()?.scrollWorkspaceToAnchor?.(viewportId, pageNumber, offset) ?? false;
}

export function undoAndroidNativePdfViewport(viewportId: string): boolean {
  return androidNativePdfBridge()?.undoWorkspace?.(viewportId) ?? false;
}

export function redoAndroidNativePdfViewport(viewportId: string): boolean {
  return androidNativePdfBridge()?.redoWorkspace?.(viewportId) ?? false;
}

export function updateAndroidNativePdfViewportPageAnnotations(
  viewportId: string,
  pageNumber: number,
  annotations: AnnObj[],
): boolean {
  const bridge = androidNativePdfBridge();
  if (!bridge?.updateWorkspacePageAnnotations || !Number.isInteger(pageNumber) || pageNumber < 1) return false;
  const serialized = JSON.stringify(annotations);
  if (new TextEncoder().encode(serialized).byteLength > MAX_ANNOTATION_SNAPSHOT_BYTES_PER_PAGE) return false;
  const accepted = bridge.updateWorkspacePageAnnotations(viewportId, pageNumber, serialized);
  if (accepted) {
    const pages = nativeViewportPageAssets.get(viewportId) ?? new Map<number, Set<string>>();
    pages.set(pageNumber, new Set(annotations.flatMap((annotation) =>
      annotation.type === 'image' && annotation.assetId && !annotation.src.startsWith('data:image/')
        ? [annotation.assetId]
        : [],
    )));
    nativeViewportPageAssets.set(viewportId, pages);
    const activeAssets = new Set([...pages.values()].flatMap((assets) => [...assets]));
    for (const assets of nativeViewportMiniAssets.get(viewportId)?.values() ?? []) {
      assets.forEach((assetId) => activeAssets.add(assetId));
    }
    const prefix = `${viewportId}\u0000`;
    for (const key of nativeImageTransferKeys) {
      if (!key.startsWith(prefix) || activeAssets.has(key.slice(prefix.length))) continue;
      nativeAssetTransferGenerations.set(key, (nativeAssetTransferGenerations.get(key) ?? 0) + 1);
      const active = nativeImageActiveTransfers.get(key);
      active?.bridge.cancelWorkspaceImageTransfer?.(active.transferId);
      nativeImageActiveTransfers.delete(key);
      nativeImageTransferKeys.delete(key);
    }
    annotations.forEach((annotation) => {
      if (annotation.type === 'image' && annotation.assetId && !annotation.src.startsWith('data:image/')) {
        queueNativeAnnotationImage(viewportId, annotation.assetId, bridge);
      }
    });
  }
  return accepted;
}

export function setAndroidNativePdfMiniWhiteboards(
  viewportId: string,
  extensions: MiniWhiteboardExtension[],
): boolean {
  const bridge = androidNativePdfBridge();
  if (!bridge?.setWorkspaceMiniWhiteboards) return false;
  const serialized = JSON.stringify(extensions);
  if (new TextEncoder().encode(serialized).byteLength > MAX_ANNOTATION_SNAPSHOT_BYTES_PER_PAGE) return false;
  return bridge.setWorkspaceMiniWhiteboards(viewportId, serialized);
}

export function setAndroidNativePdfMiniWhiteboardPlacementMode(
  viewportId: string,
  active: boolean,
): boolean {
  return androidNativePdfBridge()?.setWorkspaceMiniWhiteboardPlacementMode?.(viewportId, active) ?? false;
}

export function updateAndroidNativePdfMiniWhiteboardAnnotations(
  viewportId: string,
  extensionId: string,
  annotations: AnnObj[],
): boolean {
  const bridge = androidNativePdfBridge();
  if (!bridge?.updateWorkspaceMiniWhiteboardAnnotations || !extensionId) return false;
  const serialized = JSON.stringify(annotations);
  if (new TextEncoder().encode(serialized).byteLength > MAX_ANNOTATION_SNAPSHOT_BYTES_PER_PAGE) return false;
  if (!bridge.updateWorkspaceMiniWhiteboardAnnotations(viewportId, extensionId, serialized)) return false;
  const byExtension = nativeViewportMiniAssets.get(viewportId) ?? new Map<string, Set<string>>();
  const assets = new Set(annotations.flatMap((annotation) =>
    annotation.type === 'image' && annotation.assetId && !annotation.src.startsWith('data:image/')
      ? [annotation.assetId]
      : [],
  ));
  byExtension.set(extensionId, assets);
  nativeViewportMiniAssets.set(viewportId, byExtension);
  const activeAssets = new Set([...byExtension.values()].flatMap((set) => [...set]));
  for (const pageAssets of nativeViewportPageAssets.get(viewportId)?.values() ?? []) {
    pageAssets.forEach((assetId) => activeAssets.add(assetId));
  }
  const prefix = `${viewportId}\u0000`;
  for (const key of nativeImageTransferKeys) {
    if (!key.startsWith(prefix) || activeAssets.has(key.slice(prefix.length))) continue;
    nativeAssetTransferGenerations.set(key, (nativeAssetTransferGenerations.get(key) ?? 0) + 1);
    const active = nativeImageActiveTransfers.get(key);
    active?.bridge.cancelWorkspaceImageTransfer?.(active.transferId);
    nativeImageActiveTransfers.delete(key);
    nativeImageTransferKeys.delete(key);
  }
  annotations.forEach((annotation) => {
    if (annotation.type === 'image' && annotation.assetId && !annotation.src.startsWith('data:image/')) {
      queueNativeAnnotationImage(viewportId, annotation.assetId, bridge);
    }
  });
  return true;
}

export function closeAndroidNativePdfViewport(viewportId: string): void {
  androidNativePdfBridge()?.closeWorkspaceViewport?.(viewportId);
  const prefix = `${viewportId}\u0000`;
  nativeViewportGenerations.set(viewportId, (nativeViewportGenerations.get(viewportId) ?? 0) + 1);
  nativeViewportPageAssets.delete(viewportId);
  nativeViewportMiniAssets.delete(viewportId);
  for (const key of nativeImageTransferKeys) {
    if (!key.startsWith(prefix)) continue;
    nativeAssetTransferGenerations.set(key, (nativeAssetTransferGenerations.get(key) ?? 0) + 1);
    const active = nativeImageActiveTransfers.get(key);
    active?.bridge.cancelWorkspaceImageTransfer?.(active.transferId);
    nativeImageActiveTransfers.delete(key);
    nativeImageTransferKeys.delete(key);
  }
}

function queueNativeAnnotationImage(viewportId: string, assetId: string, bridge: AndroidNativePdfBridge): void {
  const transferKey = `${viewportId}\u0000${assetId}`;
  if (nativeImageTransferKeys.has(transferKey) || !bridge.beginWorkspaceImageTransfer ||
    !bridge.appendWorkspaceImageChunk || !bridge.finishWorkspaceImageTransfer
  ) return;
  const previous = nativeImageTransfers.get(viewportId) ?? Promise.resolve();
  const generation = nativeViewportGenerations.get(viewportId) ?? 0;
  const assetGeneration = nativeAssetTransferGenerations.get(transferKey) ?? 0;
  nativeImageTransferKeys.add(transferKey);
  const transfer = previous.catch(() => undefined).then(async () => {
    if ((nativeViewportGenerations.get(viewportId) ?? 0) !== generation ||
      (nativeAssetTransferGenerations.get(transferKey) ?? 0) !== assetGeneration
    ) return;
    const imageBlob = await getBlob(assetId);
    if (!imageBlob) throw new Error('الصورة المحلية المرتبطة بالتعليق غير موجودة.');
    if (imageBlob.size < 1 || imageBlob.size > MAX_NATIVE_ANNOTATION_IMAGE_BYTES) {
      throw new Error('حجم صورة التعليق يتجاوز حد نقل Android البالغ 30 ميجابايت.');
    }
    if ((nativeViewportGenerations.get(viewportId) ?? 0) !== generation ||
      (nativeAssetTransferGenerations.get(transferKey) ?? 0) !== assetGeneration
    ) return;
    const transferId = bridge.beginWorkspaceImageTransfer!(viewportId, assetId, imageBlob.size);
    if (!transferId || transferId.startsWith('ERROR:')) {
      throw new Error(transferId?.slice('ERROR:'.length) || 'تعذر بدء نقل صورة التعليق إلى Android.');
    }
    nativeImageActiveTransfers.set(transferKey, { bridge, transferId });
    try {
      for (let offset = 0; offset < imageBlob.size; offset += TRANSFER_CHUNK_BYTES) {
        if ((nativeViewportGenerations.get(viewportId) ?? 0) !== generation ||
          (nativeAssetTransferGenerations.get(transferKey) ?? 0) !== assetGeneration
        ) {
          bridge.cancelWorkspaceImageTransfer?.(transferId);
          return;
        }
        const buffer = await imageBlob.slice(offset, offset + TRANSFER_CHUNK_BYTES).arrayBuffer();
        if ((nativeViewportGenerations.get(viewportId) ?? 0) !== generation ||
          (nativeAssetTransferGenerations.get(transferKey) ?? 0) !== assetGeneration
        ) {
          bridge.cancelWorkspaceImageTransfer?.(transferId);
          return;
        }
        if (!bridge.appendWorkspaceImageChunk!(transferId, encodeBase64(new Uint8Array(buffer)))) {
          throw new Error('توقف نقل صورة التعليق إلى Android.');
        }
        if ((offset / TRANSFER_CHUNK_BYTES) % 8 === 7) await yieldToWebView();
      }
      if ((nativeViewportGenerations.get(viewportId) ?? 0) !== generation ||
        (nativeAssetTransferGenerations.get(transferKey) ?? 0) !== assetGeneration
      ) {
        bridge.cancelWorkspaceImageTransfer?.(transferId);
        return;
      }
      if (!bridge.finishWorkspaceImageTransfer!(transferId, viewportId, assetId)) {
        throw new Error('لم تكتمل إضافة صورة التعليق إلى العارض الأصلي.');
      }
    } catch (error) {
      bridge.cancelWorkspaceImageTransfer?.(transferId);
      throw error;
    } finally {
      if (nativeImageActiveTransfers.get(transferKey)?.transferId === transferId) {
        nativeImageActiveTransfers.delete(transferKey);
      }
    }
  }).catch((error: unknown) => {
    console.error('Native PDF annotation image transfer failed', error);
    nativeImageTransferKeys.delete(transferKey);
  });
  const tracked = transfer.finally(() => {
    if (nativeImageTransfers.get(viewportId) === tracked) nativeImageTransfers.delete(viewportId);
  });
  nativeImageTransfers.set(viewportId, tracked);
}

type AnnotationPageSnapshot = { pageNumber: number; objects: AnnObj[] };
type StreamInput = {
  blob: Blob;
  fileName: string;
  pageNumber: number;
  docId?: string;
  annotationLayer?: 'page' | 'board';
  penStyle?: NativePdfPenStyle;
  viewportId?: string;
  viewportBounds?: AndroidNativePdfViewportBounds;
  referencePdfBlob?: Blob;
  annotationPages?: AsyncIterable<AnnotationPageSnapshot>;
};

async function* readAnnotationPages(
  docId: string,
  layer: 'page' | 'board',
): AsyncGenerator<AnnotationPageSnapshot> {
  const pageNumbers = await listAnnotationPageNumbers(docId, layer);
  for (const pageNumber of pageNumbers) {
    const objects = await getAnnotations(annKey(docId, layer, pageNumber));
    if (!objects.length) continue;
    const displayObjects = await Promise.all(objects.map(async (object): Promise<AnnObj> => {
      if (object.type !== 'image' || !object.assetId || object.src) return object;
      const imageBlob = await getBlob(object.assetId);
      if (!imageBlob) throw new Error('إحدى الصور المحفوظة غير موجودة في التخزين المحلي.');
      return { ...object, src: await localImageBlobAsDataUrl(imageBlob) };
    }));
    yield { pageNumber, objects: displayObjects };
  }
}

export async function streamAndroidNativePdf(
  input: StreamInput,
  bridge: AndroidNativePdfBridge,
): Promise<void> {
  if (!Number.isInteger(input.pageNumber) || input.pageNumber < 1) {
    throw new Error('رقم الصفحة غير صالح.');
  }
  if (!input.blob.size) throw new Error('ملف PDF فارغ.');
  if (input.referencePdfBlob && !input.viewportId) {
    throw new Error('مرجع الصفحة الأصلي متاح داخل مساحة العمل فقط.');
  }

  const penStyle = input.penStyle ?? {
    color: '#176d70',
    width: 2,
    opacity: 1,
    brush: 'pen' as const,
  };
  let transferId: string | null = null;
  let sourceReferenceTransferId: string | null = null;
  let sourceReferenceTransferFinished = false;
  try {
    if (input.referencePdfBlob) {
      const viewportId = input.viewportId!;
      if (!bridge.beginWorkspaceReferencePdfTransfer
        || !bridge.appendWorkspaceReferencePdfChunk
        || !bridge.finishWorkspaceReferencePdfTransfer
        || !bridge.cancelWorkspaceReferencePdfTransfer
        || !bridge.deleteWorkspaceReferencePdf
      ) {
        throw new Error('نقل مراجع صفحات اللوحة غير متاح في هذا الإصدار.');
      }
      const started = bridge.beginWorkspaceReferencePdfTransfer(viewportId, input.referencePdfBlob.size);
      if (!started || started.startsWith('ERROR:')) {
        throw new Error(started?.slice('ERROR:'.length) || 'تعذر بدء نقل ملف صفحات المصدر.');
      }
      sourceReferenceTransferId = started;
      for (let offset = 0; offset < input.referencePdfBlob.size; offset += TRANSFER_CHUNK_BYTES) {
        const buffer = await input.referencePdfBlob.slice(offset, offset + TRANSFER_CHUNK_BYTES).arrayBuffer();
        if (!bridge.appendWorkspaceReferencePdfChunk(
          started,
          encodeBase64(new Uint8Array(buffer)),
        )) {
          throw new Error('توقف نقل ملف صفحات المصدر.');
        }
        if ((offset / TRANSFER_CHUNK_BYTES) % 4 === 3) await yieldToWebView();
      }
      const finished = bridge.finishWorkspaceReferencePdfTransfer(started);
      if (!finished || finished.startsWith('ERROR:')) {
        throw new Error(finished?.slice('ERROR:'.length) || 'تعذر إنهاء نقل ملف صفحات المصدر.');
      }
      sourceReferenceTransferId = finished;
      sourceReferenceTransferFinished = true;
    }

    const started = bridge.beginTransfer(
      input.fileName,
      input.pageNumber,
      input.blob.size,
      input.docId ?? '',
      JSON.stringify(penStyle),
    );
    if (!started || started.startsWith('ERROR:')) {
      throw new Error(started?.slice('ERROR:'.length) || 'تعذر بدء نقل PDF إلى العارض الأصلي.');
    }
    transferId = started;
    for (let offset = 0; offset < input.blob.size; offset += TRANSFER_CHUNK_BYTES) {
      const buffer = await input.blob.slice(offset, offset + TRANSFER_CHUNK_BYTES).arrayBuffer();
      if (!bridge.appendTransferChunk(started, encodeBase64(new Uint8Array(buffer)))) {
        throw new Error('توقف نقل PDF إلى العارض الأصلي.');
      }
      if ((offset / TRANSFER_CHUNK_BYTES) % 4 === 3) await yieldToWebView();
    }

    if (input.annotationPages) {
      if (!bridge.beginAnnotationSnapshot(started)) {
        throw new Error('تعذر تجهيز نقل التعليقات إلى العارض الأصلي.');
      }
      for await (const page of input.annotationPages) {
        await appendAnnotationPageSnapshot(page, started, bridge.appendAnnotationSnapshotChunk.bind(bridge));
      }
      if (!bridge.finishAnnotationSnapshot(started)) {
        throw new Error('لم يكتمل نقل التعليقات إلى العارض الأصلي.');
      }
    }

    let result: string;
    if (input.viewportId) {
      const bounds = input.viewportBounds;
      if (!bounds || !bridge.finishWorkspaceTransfer) {
        throw new Error('العارض الأصلي داخل مساحة العمل غير متاح في هذا الإصدار.');
      }
      result = bridge.finishWorkspaceTransfer(
        started,
        input.viewportId,
        bounds.zIndex,
        bounds.left,
        bounds.top,
        bounds.width,
        bounds.height,
        bounds.devicePixelRatio,
        sourceReferenceTransferId ?? '',
      );
    } else {
      result = bridge.finishTransfer(started);
    }
    if (result !== 'OK') {
      throw new Error(result.startsWith('ERROR:') ? result.slice('ERROR:'.length) : 'تعذر فتح PDF في العارض الأصلي.');
    }
    sourceReferenceTransferId = null;
  } catch (error) {
    if (transferId) bridge.cancelTransfer(transferId);
    if (sourceReferenceTransferId) {
      if (sourceReferenceTransferFinished) bridge.deleteWorkspaceReferencePdf?.(sourceReferenceTransferId);
      else bridge.cancelWorkspaceReferencePdfTransfer?.(sourceReferenceTransferId);
    }
    throw error;
  }
}

async function appendUtf8TextInChunks(
  text: string,
  transferId: string,
  append: (transferId: string, base64Chunk: string) => boolean,
): Promise<void> {
  const bytes = new TextEncoder().encode(text);
  for (let offset = 0; offset < bytes.length; offset += TRANSFER_CHUNK_BYTES) {
    if (!append(transferId, encodeBase64(bytes.subarray(offset, offset + TRANSFER_CHUNK_BYTES)))) {
      throw new Error('توقف نقل التعليقات إلى العارض الأصلي.');
    }
    if ((offset / TRANSFER_CHUNK_BYTES) % 4 === 3) await yieldToWebView();
  }
}

async function appendAnnotationPageSnapshot(
  page: AnnotationPageSnapshot,
  transferId: string,
  append: (transferId: string, base64Chunk: string) => boolean,
): Promise<void> {
  await appendUtf8TextInChunks(`{"page":${page.pageNumber},"objects":[`, transferId, append);
  for (let index = 0; index < page.objects.length; index++) {
    if (index > 0) await appendUtf8TextInChunks(',', transferId, append);
    const serializedObject = JSON.stringify(page.objects[index]);
    if (new TextEncoder().encode(serializedObject).byteLength > MAX_ANNOTATION_OBJECT_JSON_BYTES) {
      throw new Error('أحد التعليقات كبير جدًا لنقله إلى العارض الأصلي بأمان.');
    }
    await appendUtf8TextInChunks(serializedObject, transferId, append);
  }
  await appendUtf8TextInChunks(']}\n', transferId, append);
}

type NativeAnnotationJournalEntry = {
  id: string;
  docId: string;
  page: number;
  layer?: 'page' | 'board' | 'mini-whiteboard';
  extensionId?: string;
  operation?: 'upsert' | 'delete';
  objectId?: string;
  object?: AnnObj;
};

let annotationJournalSync: Promise<number> | null = null;
let annotationJournalListenersInstalled = false;

/** Apply journaled native edits to the existing IndexedDB page records, then acknowledge them. */
export function syncAndroidNativePdfAnnotationJournal(): Promise<number> {
  if (annotationJournalSync) return annotationJournalSync;
  const bridge = androidNativePdfBridge();
  if (!bridge) return Promise.resolve(0);
  annotationJournalSync = (async () => {
    const serialized = bridge.getPendingAnnotationJournal();
    if (serialized.startsWith('ERROR:')) throw new Error(serialized.slice('ERROR:'.length));
    const parsed: unknown = JSON.parse(serialized);
    if (!Array.isArray(parsed) || parsed.length === 0) return 0;
    const entries = parsed.filter(isNativeAnnotationJournalEntry);
    if (entries.length !== parsed.length) throw new Error('سجل الكتابة الأصلي يحتوي بيانات غير صالحة.');

    const grouped = new Map<string, Map<string, NativeAnnotationOperation[]>>();
    for (const entry of entries) {
      const pages = grouped.get(entry.docId) ?? new Map<string, NativeAnnotationOperation[]>();
      const layer = entry.layer ?? 'page';
      const key = layer === 'mini-whiteboard'
        ? miniWhiteboardInkStorageKey(entry.docId, entry.extensionId!)
        : annKey(entry.docId, layer, entry.page);
      const operations = pages.get(key) ?? [];
      if (!entry.operation) {
        const object = entry.object!;
        operations.push({ operationId: entry.id, kind: 'upsert', objectId: object.id, object });
      } else if (entry.operation === 'delete') {
        operations.push({ operationId: entry.id, kind: 'delete', objectId: entry.objectId! });
      } else {
        const object = entry.object!;
        operations.push({ operationId: entry.id, kind: 'upsert', objectId: object.id, object });
      }
      pages.set(key, operations);
      grouped.set(entry.docId, pages);
    }

    const acknowledgedIds: string[] = [];
    for (const [docId, pages] of grouped) {
      for (const [key, operations] of pages) {
        const batch = [{ key, operations }];
        const saved = await applyNativeAnnotationOperations(docId, batch);
        for (const [key, objects] of saved) {
          window.dispatchEvent(new CustomEvent('aew:workspace-annotations-updated', {
            detail: { docId, key, objects, origin: 'native' },
          }));
        }
      }
      for (const entry of entries) if (entry.docId === docId) acknowledgedIds.push(entry.id);
    }
    if (!bridge.acknowledgeAnnotationJournal(JSON.stringify(acknowledgedIds))) {
      throw new Error('حُفظت الكتابة لكن تعذر تأكيد سجلها المحلي؛ ستُراجع المحاولة عند العودة.');
    }
    return acknowledgedIds.length;
  })().finally(() => {
    annotationJournalSync = null;
  });
  return annotationJournalSync;
}

function isNativeAnnotationJournalEntry(value: unknown): value is NativeAnnotationJournalEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<NativeAnnotationJournalEntry>;
  if (!(typeof entry.id === 'string' && entry.id.length > 0
    && typeof entry.docId === 'string' && entry.docId.length > 0
    && Number.isInteger(entry.page) && (entry.page ?? 0) > 0)) return false;
   if (entry.layer !== undefined
     && entry.layer !== 'page' && entry.layer !== 'board' && entry.layer !== 'mini-whiteboard') return false;
   if (entry.layer === 'mini-whiteboard'
     && !(typeof entry.extensionId === 'string' && entry.extensionId.length > 0 && entry.extensionId.length <= 120)) return false;
   if (entry.layer !== 'mini-whiteboard' && entry.extensionId !== undefined) return false;
  // Accept Stage-2 stroke entries already waiting in the durable journal.
  if (!entry.operation) {
    const stroke = entry.object as (AnnObj & { points?: unknown }) | undefined;
    return !!stroke && typeof stroke === 'object'
      && stroke.id === entry.id
      && (stroke.type === 'pen' || stroke.type === 'highlight')
      && Array.isArray(stroke.points) && stroke.points.length >= 2 && stroke.points.length % 2 === 0
      && stroke.points.every((point) => typeof point === 'number' && Number.isFinite(point));
  }
  if (entry.operation === 'delete') {
    return typeof entry.objectId === 'string' && entry.objectId.length > 0;
  }
  const object = entry.object as AnnObj | undefined;
  return entry.operation === 'upsert'
    && !!object && typeof object === 'object'
    && typeof object.id === 'string' && object.id.length > 0
    && object.id === entry.objectId
    && ['pen', 'highlight', 'line', 'arrow', 'rect', 'ellipse', 'triangle', 'polyline', 'angle', 'curve', 'text', 'image', 'solution-cover', 'exam-question'].includes(object.type);
}

export function installAndroidNativePdfAnnotationJournalSync(): void {
  if (annotationJournalListenersInstalled || typeof window === 'undefined' || !isAndroidTauriRuntime()) return;
  annotationJournalListenersInstalled = true;
  const sync = () => {
    if (document.visibilityState !== 'visible') return;
    void syncAndroidNativePdfAnnotationJournal().catch((error: unknown) => {
      console.error('Could not merge native PDF annotations:', error);
    });
  };
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('focus', sync);
  window.addEventListener('aew:native-pdf-annotation-journal-updated', sync);
  window.setTimeout(sync, 0);
}
