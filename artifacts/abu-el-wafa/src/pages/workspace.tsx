import { edgeTuckSide, tuckedLeft, EDGE_TUCK_IDLE_MS } from '@/lib/edge-tuck';
import { freeSideRoomPx } from '@/lib/free-side-room';
import { isUsablePageSize, lookaheadPages, mergeLookaheadTargets, mergeMeasuredSizes, retryDelayAfterFailure, roundPageSize, shouldApplyMeasurement, shouldPauseLookahead, type CachedPageSize } from '@/lib/page-size-cache';
import {
  ANDROID_FULL_RENDER_RESUME_IDLE_MS, nextAndroidDragRenderActive, nextFlingRenderActive,
  SCROLL_SETTLE_IDLE_MS, scrollIdleFor, shouldWaitForPageLayoutAfterMotion,
} from '@/lib/scroll-settle';
import { Fragment, lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useLocation, useParams } from 'wouter';
import { listen } from '@tauri-apps/api/event';
import { StealthClock } from '@/components/stealth-clock';
import { ExamClock } from '@/components/exam-clock';
import { WorkspaceLibraryPicker } from '@/pages/library';
import {
  AlertTriangle, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUp, ArrowUpDown, BookOpen, Calculator as CalcIcon, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ClipboardCheck, Eye, EyeOff, FilePlus2, ImagePlus, Sticker, ScanText,
  Layers, Loader2, Lock, Unlock, Maximize, Minus, Move, Crosshair, Keyboard, Maximize2, Minimize2, PenLine, Hand, Plus, RotateCcw, RotateCw, Ruler, StretchHorizontal, Presentation, FileText, PanelBottom, PanelLeft, PanelRight, PanelTop, FolderOpen, PictureInPicture2, Settings2, Scaling, Sparkles, X, MoveVertical, MoreHorizontal, MoreVertical, SlidersHorizontal, GripVertical, ZoomIn, ZoomOut, Zap, Sun,
} from 'lucide-react';
import {
  getPdfLiveCanvasBytes, getPdfRenderQueueSnapshot, isAndroidFastScrollPreviewOnlyExperimentEnabled,
  PdfCanvas, setPdfRenderHoldForSource, type PdfPageSizeOptions,
} from '@/components/pdf-canvas';
import {
  startAndroidPdfPreviewIndexing,
} from '@/lib/pdf-preview-indexer';
import { MagnifierLens } from '@/components/magnifier-lens';
import { useMagnifier } from '@/lib/magnifier';
import { PptxSlideCanvas } from '@/components/pptx-slide-canvas';
import { PptxDocumentActions } from '@/components/pptx-document-actions';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ConfirmDialog } from '@/components/dialogs';
import { syncNativeWindowFullscreen } from '@/lib/native-window-fullscreen';
import { getSoftFullscreen, isAndroidAppRuntime, setSoftFullscreen, subscribeSoftFullscreen } from '@/lib/soft-fullscreen';
import { WorkspaceAddChooser } from '@/components/workspace-add-chooser';
import { AnnShape, AnnotationLayer, StaticAnnotations, type TemporarySelectionReturnStyle } from '@/components/annotation-layer';
import { DEFAULT_TOOLBAR, DEFAULT_TOOLBAR_PRESENTATION, FloatingToolbar, normalizeToolbarPresentation, resolveToolbarPresentationTheme, type PenPreset, type ToolbarPresentation, type ToolbarState } from '@/components/floating-toolbar';
import { PresenterPointer } from '@/components/presenter-pointer';
import { AdvicePresentationDialog } from '@/components/advice-presentation-dialog';
const StickerLibraryDialog = lazy(() => import('@/components/sticker-library-dialog'));
import { InspirationFloatingButton } from '@/components/inspiration-floating-button';
import { chooseAdviceForDisplay, rememberAdviceForDisplay, type AdviceItem } from '@/lib/advice-library';
import { QuickControlCenter, type QuickControlCenterProps } from '@/components/quick-control-center';
import { WorkspaceSettingsMenu } from '@/components/workspace-settings-menu';
import { WorkspaceEdgeZones } from '@/components/workspace-edge-zones';
import { PageSettingsPanel } from '@/components/page-settings-panel';
import { isPdfBookFlipGestureEvent, PdfBookModeStage } from '@/components/pdf-book-mode-stage';
import { PageNumberInput } from '@/components/page-number-input';
import { PdfPageScrubber } from '@/components/pdf-page-scrubber';
import { PdfTextSelectionLayer } from '@/components/pdf-text-selection-layer';
import { SmartOcrTranslatorPanel, type TranslatorEntry, type TranslatorHistoryItem, type TranslatorMode } from '@/components/smart-ocr-translator-panel';
import type { FreeDictEntry } from '@/lib/dictionary-text';
import {
  ARABTERM_SETTINGS_EVENT, readArabTermSettings,
  type ArabTermSearchResult,
} from '@/lib/arabterm';
import { ZoomPill } from '@/components/zoom-pill';
import { shouldAutoLockHorizontalPan } from '@/lib/fullscreen-horizontal-pan';
import { STUDENT_MODE_ARROW_VISIBLE_MS, STUDENT_MODE_KEY, studentModeArrowState, studentModeExitOpacity } from '@/lib/student-mode';
import { shouldStartPointerDrag } from '@/lib/toolbar-scroll';
import { WhiteboardSettingsMenu } from '@/components/whiteboard-settings-menu';
import { WhiteboardPageManager } from '@/components/whiteboard-page-manager';
import { MiniWhiteboardControls, type MiniWhiteboardPresetDraft } from '@/components/mini-whiteboard-controls';
import { WhiteboardExportDialog, type WhiteboardExportFormat } from '@/components/whiteboard-export-dialog';
import { PdfAnnotationExportDialog } from '@/components/pdf-annotation-export-dialog';
import { AiAssistantPicker } from '@/components/ai-assistant-picker';
import { SitePanelBubbles } from '@/components/site-panel-bubbles';
import { GeometryToolDrawToggle, GeometryToolOverlay, GeometryToolPanel, type GeometryToolState } from '@/components/geometry-tools';
import { canLockGeometryTool, geometryLockChange } from '@/lib/geometry-tools.mjs';
import { ExamQuestionDialog, TeacherToolsMenu, type ExamQuestionDraft, type TeacherAction } from '@/components/teacher-tools';
import { TeacherSelectionOverlay } from '@/components/teacher-selection-overlay';
import { ACTIONS, useActionHandlers, useRemote, type ActionId, type PointerStyle } from '@/lib/remote';
import type { ScrollPreset } from '@/lib/scroll-settings';
import { useCalculator } from '@/components/calculator';
import { useFloatingBubbles } from '@/components/floating-bubble-stack';
import {
  annKey, clearPdfAnnotations, clearPresentationAnnotations, deleteBlob, getAnnotations, getBlob, getDoc, hasPdfAnnotationRecovery, hasPresentationAnnotationRecovery, listAnnotationPageNumbers, putBlob, restorePdfAnnotations, uid,
  addTranslatorHistory, deleteDictionaryEntry, listDictionaryEntries, listTranslatorHistory, listDocs, listFolders, onLibraryChange, putDictionaryEntry, restorePresentationAnnotations, saveAnnotationBatch, searchLocalDictionaryEntries, updateDoc, type DocMeta, type Folder, type Layer, type LocalDictionaryEntry,
} from '@/lib/db';
import { friendlyPdfError, getPdfRuntimeInfo, renderPdfFirstPageThumbnail, type PDFDocumentProxy } from '@/lib/pdf';
import { acquirePdfDocument, type PdfDocumentLease } from '@/lib/pdf-document-cache';
import { isNativePdfSelectionTilted } from '@/lib/pdf-page-ocr';
import {
  androidNativePdfBridge,
  closeAndroidNativePdfViewport,
  extractAndroidNativePdfTextRegion,
  goToAndroidNativePdfViewportPage,
  installAndroidNativePdfAnnotationJournalSync,
  openAndroidNativePdfPreview,
  redoAndroidNativePdfViewport,
  resolveAndroidNativePdfFitMode,
  renderAndroidNativePdfTeacherCrop,
  renderAndroidNativePdfTextRegionForOcr,
  scrollAndroidNativePdfViewportToAnchor,
  setAndroidNativePdfViewportFitMode,
  setAndroidNativePdfGeometryGuide,
  setAndroidNativePdfPageSelection,
  setAndroidNativePdfViewportPageRotations,
  setAndroidNativePdfViewportTool,
  setAndroidNativePdfMiniWhiteboards,
  setAndroidNativePdfMiniWhiteboardPlacementMode,
  syncAndroidNativePdfAnnotationJournal,
  undoAndroidNativePdfViewport,
  updateAndroidNativePdfViewport,
  updateAndroidNativePdfViewportPageAnnotations,
  updateAndroidNativePdfMiniWhiteboardAnnotations,
  zoomAndroidNativePdfViewport,
} from '@/lib/android-native-pdf';
import { localImageBlobAsDataUrl } from '@/lib/local-image-assets';
import { createAndroidNativeWhiteboardPdf } from '@/lib/android-native-whiteboard-pdf';
import { rasterizeHandwritingStrokes, recognizeHandwritingLocally, selectedVisibleHandwritingStrokes } from '@/lib/handwriting-recognition';
import { createNativePdfPageGeometryCollector } from '@/lib/native-pdf-page-geometry';
import {
  ANDROID_NATIVE_PDF_READER_PREFERENCE_EVENT,
  getAndroidNativePdfReaderPreference,
  installAndroidNativePdfReaderPreferenceSync,
  setAndroidNativePdfReaderPreference,
  type AndroidNativePdfReaderPreference,
} from '@/lib/android-native-pdf-preference';
import { friendlyPptxError, openPptxRenderer, pptxPageDimensions } from '@/lib/pptx';
import {
  canStartPptxSwipe,
  resolvePptxPageTurnStride,
  resolvePptxViewportFit,
  resolvePptxScrollAxis,
  resolvePptxSwipeDirection,
  resolvePptxWheelDirection,
  resolvePptxWheelPageSteps,
} from '@/lib/pptx-rendering';
import { downloadLocalFile } from '@/lib/local-file-download';
import { safePptxDownloadName } from '@/lib/pptx-file-policy.mjs';
import { openAiAssistantSite, restoreAiAssistantSite } from '@/lib/ai-assistant-launcher';
import { enabledAiAssistantSites, readAiAssistantSettings, type AiAssistantSite } from '@/lib/ai-assistant-sites';
import { openScientificBrowser, restoreScientificBrowserPanel, scientificBrowserAvailable } from '@/lib/scientific-browser-launch';
import {
  DEFAULT_TRANSLATION_SITE_URL, TRANSLATION_SITE_URL_ERROR_TEXT, TRANSLATION_SITE_URL_KEY,
  validateTranslationSiteUrl,
} from '@/lib/translation-site';
import { normalizeWhiteboardPhotoLibrary, parsePageSelection, whiteboardPhotoLibraryKey } from '@/lib/whiteboard-state';
import type { PptxRenderer } from 'pptx-browser';
import { beginPdfTiming, cancelPdfTiming, finishPdfTiming } from '@/lib/pdf-performance';
import {
  BRUSH_WIDTHS, HIGHLIGHT_COLORS, INK_COLORS, PEN_BRUSHES, PENCIL_BRUSHES, SHAPES, SIZE_LEVELS, drawingToolForBrush, mapAnnotationBetweenPages, restoreHandwritingSourcesForDeletedText, unionBox, type AnnObj, type Brush, type EraserMode, type ExamQuestionObj, type ImageCropInsets, type ImageObj, type ShapeTool, type SolutionCoverObj, type StrokeObj, type Tool,
} from '@/lib/annotations';
import { cropCanvasToPng, selectionBounds } from '@/lib/teacher-tools.mjs';
import { isTypingTarget, readJSON, useSettings, writeJSON, type BoardBackground } from '@/lib/settings';
import { colorValueType, inspectAndPreserveInvalidColors, isSupportedStoredColor, normalizeStoredColor } from '@/lib/color-safety.js';
import {
  nearestQuickSizeIndex, normalizeToolPreferences, resolveBrushForToolSelection,
  resolveBrushStudioPresetForToolSelection, type ToolPreferences,
} from '@/lib/tool-preferences';
import {
  readAndroidInputProfiles, replaceAndroidInputProfile, writeAndroidInputProfiles,
  type AndroidInputProfiles, type AndroidInputSource,
} from '@/lib/android-input-profiles';
import {
  presenterPointerTypeForSource, presenterSourceForPointerType, shouldPresenterHandlePointer,
} from '@/lib/presenter-input-scope';
import { firstStoredToolState, toolSurfaceId, toolSurfaceStorageKey } from '@/lib/surface-tool-memory';
import {
  addBrushStudioPreset, BRUSH_STUDIO_PRESETS, getBrushStudioPreset, hideBrushStudioPreset,
  moveBrushStudioPreset, normalizeBrushStudioState, readBrushStudioState, removeBrushStudioPreset,
  writeBrushStudioState, type BrushStudioFamily, type BrushStudioPreset, type BrushStudioState,
} from '@/lib/brush-studio';
import {
  defaultShapeToolSettings, normalizeShapeToolSettings, shapeToolStyle, SHAPE_TOOL_SETTINGS_KEY,
  type ShapeToolSettings, type ShapeToolStyle,
} from '@/lib/shape-tool-settings';
import {
  DEFAULT_QUICK_COLOR_OPACITIES, DEFAULT_QUICK_COLORS, normalizeQuickColorOpacities, normalizeQuickColors,
  QUICK_COLOR_OPACITIES_KEY, QUICK_COLORS_KEY, type QuickColorOpacities,
} from '@/lib/quick-colors';
import {
  ANDROID_KEEP_SCREEN_ON_CHANGED_EVENT, readAndroidKeepScreenOnPreference,
  saveAndroidKeepScreenOnPreference,
} from '@/lib/android-keep-screen-on';
import {
  closestQuickWidth, defaultDrawingToolSettings, DRAWING_TOOL_SETTINGS_KEY, normalizeDrawingToolSettings, replaceQuickWidthSlot,
  type DrawingProfileId, type DrawingToolProfile, type DrawingToolSettings,
} from '@/lib/drawing-tool-settings';
import {
  cancelAndroidPdfQualityRecoveryProbe, consumeAndroidPdfFastScrollDrawImageMetrics,
  consumeAndroidPdfFrameWork, isAndroidDeviceRuntime, isAndroidPdfMotionFrameTraceCaptureArmed,
  isAndroidTauriRuntime, recordAndroidPdfFrameWork, recordAndroidPdfMotionFrameSample,
  recordAndroidPdfPageRenderEvent, subscribeAndroidPdfMotionFrameTraceCapture,
  recordPdfImportFailure, recordPdfRuntimeEvent,
  startAndroidPdfQualityRecoveryProbe,
} from '@/lib/pdf-runtime-diagnostics';
import {
  isAppFastScrollActive, isAppScrollRenderHeld, setAppInteractionRenderHold,
  subscribeAppRenderHolds,
  setAppPinchZoomHold,
} from '@/lib/app-render-holds';
import { cn } from '@/lib/utils';
import {
  boardPageReferencesKey, DEFAULT_LAYER_VIEW, layerViewFor, normalizeBoardPageReferences,
  normalizeLayerView, normalizeWhiteboardFileSettingsOverrides, normalizeWhiteboardPageAppearance,
  normalizeWhiteboardPageState, insertSharedBoardPageReferencesAfter, patchWhiteboardFileSettingsOverrides, resolveWhiteboardDisplaySettings,
  resolveWhiteboardPageAppearance, setBoardPageReference, sourcePageForBoardPage, whiteboardPageStateKey,
  whiteboardDisplaySettingsKey, whiteboardFitForDisplayMode, whiteboardPageSize,
  type LayerFitMode, type LayerViewMap, type LayerViewState, type WhiteboardDisplayMode,
  type WhiteboardDisplaySettings, type WhiteboardFileSettingsOverrides, type WhiteboardOrientation, type WhiteboardPageAppearance,
  type WhiteboardPageInfo, type WhiteboardPageState, type WhiteboardTemplate, type WhiteboardPhotoAsset,
} from '@/lib/whiteboard-state';
import { computeWhiteboardPageFlow, WHITEBOARD_PAGE_GAP } from '@/lib/whiteboard-page-layout';
import { shouldUpdateWhiteboardFitZoom } from '@/lib/whiteboard-fit-stability.mjs';
import { fitWidthReferenceWidth } from '@/lib/fit-width-reference.mjs';
import { capturePageFlowAnchor, capturePageFlowGeometryAnchor, pageFlowGeometryScrollPosition, pageFlowScrollPosition, type PageFlowGeometryAnchor } from '@/lib/page-flow-anchor';
import { resizeFloatingWindowFromCorner, scaleFloatingWindow } from '@/lib/floating-bubble-layout.mjs';
import {
  collapseUnpinnedFloatingPdfWindows, createFloatingPdfWindow, focusFloatingPdfWindow,
  normalizeFloatingPdfWindows, removeFloatingPdfWindow, updateFloatingPdfWindow,
  type FloatingPdfWindowState,
} from '@/lib/floating-pdf-windows';
import {
  applyWorkspaceFileDrop, closeDuplicatePdfPane, DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS, normalizeWorkspaceFileDrawerSettings,
  classifyWorkspaceFileCardTouchMove, isInwardEdgeSwipe, isWithinWorkspaceEdgeSwipeZone, isWorkspaceFileDrawerDrop, resolveWorkspaceFileDropTarget, shouldCloseWorkspaceFileDrawerOnDragOut, WORKSPACE_FILE_CARD_DRAG_THRESHOLD_PX, WORKSPACE_FILE_CARD_TOUCH_HOLD_MS, WORKSPACE_FILE_DRAWER_SETTINGS_KEY, workspaceEdgeSwipeTuning, workspaceFileDrawerActionForEdge,
  swapWorkspacePanes, toggleWorkspaceSplitOrientation, workspaceViewStorageKey,
  type WorkspaceFileDrawerAction, type WorkspaceFileDrawerEdge, type WorkspaceFileDrawerSettings,
  type WorkspaceFileDropTarget, type WorkspaceFileRect, type WorkspacePaneViewScope,
} from '@/lib/workspace-file-drawer';
import {
  DEFAULT_EDGE_ZONE_SETTINGS, EDGE_ZONE_SETTINGS_KEY, normalizeEdgeZoneSettings,
  type EdgeZoneSettings,
} from '@/lib/edge-zone-settings';
import { classifyEdgeSwipeDiagnostic, writeEdgeSwipeDiagnostic } from '@/lib/edge-swipe-diagnostics';
import {
  hasReachedPageScrollTarget,
  arrowScrollStepDistance,
  shouldPreserveNativeSmoothPageNavigation,
  shouldUseSmoothPageJump,
} from '@/lib/pdf-page-navigation';
import { selectToolPair, toggleLastSelectedTool, toggleToolPair, type ToolSelectionPair } from '@/lib/previous-tool-toggle';
import { createAnnotatedImageCopy, createWhiteboardExport, type WhiteboardExportPage } from '@/lib/whiteboard-export';
import { parseScientificSvg } from '@/lib/scientific-diagram-editor';
import { rasterizePdfPage } from '@/lib/whiteboard-page-import';
import { BASE_RENDER_PADDING, MAX_RENDER_AHEAD, NO_RENDER_PADDING, androidMotionRenderPadding, fitModePageRenderPriority, isFastScrollSample, pdfPageMotionPreviewPriority, pdfPageRenderPriority, renderWindowForNeighbors, renderWindowPadding, shouldSyncVisibleRangeImmediately, smoothScrollSpeed, type RenderWindowPadding } from '@/lib/scroll-render-window';
import {
  adaptivePagePadding, pdfRasterRetentionPages, fitModeRenderPadding, nextAdaptivePrefetchAhead,
  type PdfRenderPressure,
} from '@/lib/pdf-adaptive-rendering';
import { getPdfImageCacheStats, setRecentPdfPages } from '@/lib/pdf-render-cache';
import { PERFORMANCE_SETTINGS_EVENT, readPerformanceSettings, renderMaxDprForQuality } from '@/lib/performance-settings';
import {
  ANDROID_FRAME_SAMPLE_WINDOW_MS, FRAME_TIMING_ACTIVE_WINDOW_MS, FRAME_TIMING_IDLE_MS, FRAME_TIMING_UPDATED_EVENT,
  MAX_CAPTURED_FRAME_INTERVAL_MS, frameJankThresholdMs, summarizeFrameIntervals,
  writeFrameTiming, readFrameTiming,
} from '@/lib/frame-timing';
import { getLatestAndroidPdfMemoryStatus } from '@/lib/pdf-memory-monitor';
import { recentPdfRenderP95Ms, recentPdfRenderStats } from '@/lib/pdf-render-pressure';
import { getScientificDiagramBlob, listScientificDiagramEntries } from '@/lib/scientific-library-store';
import {
  createMiniWhiteboardExtension, MINI_WHITEBOARD_DEFAULTS, MINI_WHITEBOARD_DRAG_THRESHOLD_PX,
  MINI_WHITEBOARD_COLLAPSED_HANDLE_HEIGHT_PX, MINI_WHITEBOARD_INITIAL_MIN_HEIGHT,
  MINI_WHITEBOARD_MAX_HEIGHT, MINI_WHITEBOARD_MIN_HEIGHT, miniWhiteboardPageFlow, miniWhiteboardResizeScrollTop, resizeMiniWhiteboardExtension,
  miniWhiteboardSourceYAtDisplayY, resolveMiniWhiteboardPlacement, type MiniWhiteboardExtension,
} from '@/lib/mini-whiteboard';
import {
  loadMiniWhiteboardDocument, readMiniWhiteboardGlobalPreset, readMiniWhiteboardTemplateLibrary,
  saveMiniWhiteboardDocumentState, subscribeMiniWhiteboardGlobalPreset,
  miniWhiteboardInkStorageKey,
} from '@/lib/mini-whiteboard-storage';
import { miniWhiteboardBackgroundStyle } from '@/lib/mini-whiteboard-render';
import { drawMiniWhiteboardPageRaster } from '@/lib/mini-whiteboard-raster';
import { SCIENTIFIC_DIAGRAM_INSERT_PARAM, scientificDiagramInsertRequest } from '@/lib/scientific-library-navigation';
import { useToast } from '@/hooks/use-toast';
import { useInputMode, type InputMode } from '@/hooks/use-input-mode';
import { fitImageToPage, localImageDimensionsError, localImageFileError } from '@/lib/local-image-placement';
import { isTauri } from '@tauri-apps/api/core';
import { useWorkspaceSnapshotSession } from '@/lib/workspace-snapshot-session';
import { isExternalPdfTaskWindow } from '@/lib/external-pdf-session';
import {
  captureWorkspaceSnapshot, WORKSPACE_LAYOUT_STORAGE_KEY, WORKSPACE_VIEW_PREFIX,
} from '@/lib/workspace-snapshots';
import { applyWorkspaceLibraryPickToLayout } from '@/lib/workspace-library-picker.mjs';
import handModeDarkIconUrl from '../assets/mode-switch/hand-dark.png?url';
import handModeLightIconUrl from '../assets/mode-switch/hand-light.png?url';
import penModeDarkIconUrl from '../assets/mode-switch/pen-dark.png?url';
import penModeLightIconUrl from '../assets/mode-switch/pen-light.png?url';
import { resolveArrowNavigation, shouldIgnoreGlobalDocumentKeys } from '@/lib/air-keyboard-navigation.mjs';
import { historyChanges } from '@/lib/annotation-history.mjs';
import {
  splitDividerEndAxis, splitRatioFromPointer,
} from '@/lib/split-divider-ratio.mjs';
import {
  computePdfContinuousPageLayout, computePdfDisplayGeometry, getVisiblePdfPageRange,
  pageAnchorAtViewportCenter, pageAnchorAtViewportPoint,
  scaleZoomByFactor, scrollPageAnchorToViewportPoint, scrollToPageAnchor,
  type PdfDisplayFit, type PdfPageAnchor,
} from '@/lib/pdf-display-geometry';
import { applyPdfZoomPick, consumePdfZoomPickPointer, togglePdfZoomPickMode, type PdfZoomPickMode } from '@/lib/pdf-zoom-pick';
import {
  isSecondWorkspaceTabTap, isWorkspaceTabTap, isWorkspaceTabTapContact,
} from '@/lib/workspace-tab-gestures';
import { DEFAULT_PEN_SETTINGS, PEN_SETTINGS_KEY, normalizePenSettings, type PenSettings, type PressureCapability } from '@/lib/pen-settings';
import {
  mergeDevicePressureInputReport, mergePressureInputReport, normalizeDevicePressureInputReports,
  normalizePressureInputReports, PEN_DEVICE_PRESSURE_REPORTS_KEY, PEN_PRESSURE_REPORTS_KEY,
  type PressureInputReport,
} from '@/lib/pen-pressure-diagnostics';
import { detectRuntimeInputEnvironment, INPUT_DEVICE_PROFILE_KEY, normalizeInputDeviceProfile, shouldYieldWorkspacePointerToTeacherSelection } from '@/lib/input-adapters';
import {
  LEGACY_SMART_SHAPE_SETTINGS_KEY, loadSmartShapeSettings, SMART_SHAPE_SETTINGS_KEY,
  type SmartShapeSettings,
} from '@/lib/smart-shape-settings';
import {
  gestureBoost, gestureBurst, normalizeScrollSettings, scrollGain, scrollSettingsForLayer,
  useScrollSettings, useWhiteboardScrollSettings,
} from '@/lib/scroll-settings';
import {
  clampInputModeButtonPosition, INPUT_MODE_BUTTON_POSITION_KEY, readInputModeButtonPosition,
  writeInputModeButtonPosition, type InputModeButtonPosition, type TactGestureAction,
} from '@/lib/tact-input-shortcuts';
import { useTactInputShortcutSettings } from '@/lib/tact-input-shortcuts-store';
import {
  DEFAULT_PAGE_SETTINGS, normalizePageRotation, normalizePageSettings, pageRotationForPage, PAGE_ROTATION_LONG_PRESS_MS, readDefaultPageSettings, readDocumentPageSettings, rotateAllPageRotations, rotatedPageBounds, saveDefaultPageSettings, saveDocumentPageSettings, withPageRotation,
  type PageSettings,
} from '@/lib/page-settings';
import { pdfBookPageWindow } from '@/lib/pdf-book-mode';
import { DEFAULT_SMART_DOCK, normalizeSmartDock, SMART_DOCK_KEY, type SmartDockConfig } from '@/lib/smart-dock-settings';
import { expandCompactToolbarForNormalView, normalizeToolbarPosition } from '@/lib/toolbar-position';
import { scientificLibraryHref, SCIENTIFIC_LIBRARY_SHORTCUT_KEY } from '@/lib/scientific-library-navigation';
import {
  nextFullscreenPageControlsLevel, nextReaderControlsVisibility, normalizeFullscreenPageControlsLevel,
  normalizeReaderControlsVisibility, readerDrawerLevelFromPull,
  type FullscreenPageControlsLevel, type ReaderControlsVisibility,
} from '@/lib/reader-controls-visibility';
import {
  DEFAULT_READER_DRAWER_SETTINGS,
  normalizeReaderDrawerSettings,
  setReaderDrawerItemVisible,
  visibleReaderDrawerItems,
  type ReaderDrawerItemId,
  type ReaderDrawerSectionId,
  type ReaderDrawerSettings,
} from '@/lib/reader-drawer-settings';
import {
  computeToolbarReaderInsets,
  NO_TOOLBAR_READER_INSETS,
  observeToolbarPositionTransitions,
  restoreUninsetReaderRect,
  shouldReserveToolbarReaderSpace,
  type ToolbarReaderInsets,
  type ToolbarReaderRect,
} from '@/lib/toolbar-reader-occlusion';
import { MainToolbarCustomizer, DEFAULT_MAIN_TOOLBAR_ITEMS, MAIN_TOOLBAR_CATALOG, type MainToolbarItem } from '@/components/main-toolbar-customizer';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const NOTE_SIZE = { w: 595, h: 842 };
const DEFAULT_BOARD_INFO = { width: NOTE_SIZE.w, height: NOTE_SIZE.h };
const MINI_WHITEBOARD_NATIVE_BACKGROUND_MAX_BYTES = 2 * 1024 * 1024;

async function resolveNativeMiniWhiteboardBackgrounds(
  extensions: MiniWhiteboardExtension[],
): Promise<MiniWhiteboardExtension[]> {
  return Promise.all(extensions.map(async (extension) => {
    if (extension.backgroundImageDataUrl) {
      if (extension.backgroundImageDataUrl.length > 2_800_000) {
        throw new Error('صورة خلفية السبورة المصغرة أكبر من الحد الذي يقبله العارض الأصلي.');
      }
      return extension;
    }
    if (!extension.backgroundAssetId) return extension;
    const blob = await getBlob(extension.backgroundAssetId);
    if (!blob || !blob.type.startsWith('image/')) {
      throw new Error('تعذر العثور على صورة خلفية السبورة المصغرة في التخزين المحلي.');
    }
    if (blob.size > MINI_WHITEBOARD_NATIVE_BACKGROUND_MAX_BYTES) {
      throw new Error('صورة خلفية السبورة المصغرة تتجاوز حد الذاكرة الآمن للعارض الأصلي.');
    }
    return { ...extension, backgroundImageDataUrl: await localImageBlobAsDataUrl(blob) };
  }));
}

function currentPdfRenderPressure(): PdfRenderPressure {
  const frameSample = readFrameTiming();
  const memory = getLatestAndroidPdfMemoryStatus();
  const cacheStats = getPdfImageCacheStats();
  const now = Date.now();
  const frameSampleAgeMs = frameSample ? Math.max(0, now - frameSample.at) : null;
  const storedMemoryAgeMs = frameSample?.androidMemorySampleAgeMs != null && frameSampleAgeMs != null
    ? frameSample.androidMemorySampleAgeMs + frameSampleAgeMs
    : null;
  const currentMemoryAgeMs = memory ? Math.max(0, now - memory.sampledAt) : storedMemoryAgeMs;
  return {
    frames: frameSample?.frames ?? 0,
    comparable: frameSample?.comparisonEligible === true,
    observedRefreshHz: frameSample?.observedRafHz ?? null,
    p95FrameMs: frameSample?.p95 ?? null,
    p99FrameMs: frameSample?.p99 ?? null,
    longestFrameMs: frameSample?.max ?? null,
    missedFrames: frameSample?.missed ?? 0,
    renderP95Ms: recentPdfRenderP95Ms(),
    availableBytes: memory?.availableBytes ?? frameSample?.androidAvailableBytes ?? null,
    totalBytes: memory?.totalBytes ?? frameSample?.androidTotalBytes ?? null,
    cacheHeadroomBytes: Math.max(0, cacheStats.budgetBytes - cacheStats.bytes),
    sampleAgeMs: frameSampleAgeMs == null || currentMemoryAgeMs == null
      ? null
      : Math.max(frameSampleAgeMs, currentMemoryAgeMs),
  };
}
// PageSlot is memoized, so every prop must keep a stable identity across
// scroll-driven re-renders. Board appearance objects are shared per inputs
// instead of rebuilt on every Workspace render.
const boardAppearanceCache = new WeakMap<object, WeakMap<object, WhiteboardPageAppearance>>();
function stableBoardAppearance(
  defaults: WhiteboardPageAppearance,
  info: Parameters<typeof resolveWhiteboardPageAppearance>[1],
): WhiteboardPageAppearance {
  if (!info) return resolveWhiteboardPageAppearance(defaults, info);
  let byInfo = boardAppearanceCache.get(defaults);
  if (!byInfo) {
    byInfo = new WeakMap();
    boardAppearanceCache.set(defaults, byInfo);
  }
  const hit = byInfo.get(info);
  if (hit) return hit;
  const value = resolveWhiteboardPageAppearance(defaults, info);
  byInfo.set(info, value);
  return value;
}
const GAP = 30;
const PDF_CONTINUOUS_PAGE_GAP = 2;
type AndroidPdfScrollTrace = {
  startedAt: number;
  lastAt: number;
  startPageNumber: number;
  endPageNumber: number;
  scrollStartLeft: number;
  scrollEndLeft: number;
  scrollMinLeft: number;
  scrollMaxLeft: number;
  scrollStartTop: number;
  scrollEndTop: number;
  scrollEventCount: number;
  axisPosition: number;
  totalScrollDistancePx: number;
  maxScrollSpeedPxPerMs: number;
  slowScrollEventCount: number;
  fastScrollEventCount: number;
  scrollDirection?: 'up' | 'down' | 'left' | 'right' | 'mixed';
  rangeSyncCount: number;
  rangeSyncTotalMs: number;
  rangeSyncMaxMs: number;
  frameMeasureCount: number;
  frameMeasureTotalMs: number;
  frameMeasureMaxMs: number;
  touchPointerEventCount: number;
  touchDomEventCount: number;
  penEventCount: number;
  penFrameCount: number;
  penStallCount: number;
  virtualizationCheckCount: number;
  virtualizationMissingCheckCount: number;
  virtualizationTransientMissingPages: number;
  pageLeftStart: number;
  pageLeftEnd: number;
  pageWidthStart: number;
  pageWidthEnd: number;
  pageHeightStart: number;
  pageHeightEnd: number;
  viewportWidth: number;
  viewportHeight: number;
  horizontalPanLocked: boolean;
  dragHeld: boolean;
  flingHeld: boolean;
  scrollHeld: boolean;
};
type AndroidPdfGeometryTrace = {
  pageNumber: number;
  previousPageWidth: number;
  previousPageHeight: number;
  pageWidth: number;
  pageHeight: number;
  previousPageLeft: number;
  scrollLeftBefore: number;
  scrollTopBefore: number;
};
async function imageFileDimensions(file: Blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      try { return { width: bitmap.width, height: bitmap.height }; }
      finally { bitmap.close(); }
    } catch {
      // Some WebViews cannot decode SVG and a few device image formats through
      // createImageBitmap; the HTML image fallback handles supported formats.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error('تعذر قراءة أبعاد الصورة'));
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
const mainToolbarGroupById = new Map(MAIN_TOOLBAR_CATALOG.map((entry) => [entry.id, entry.group] as const));
type Size = { w: number; h: number };
type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';
interface DocumentViewState extends LayerViewState {
  layer: Layer;
  layerViews?: LayerViewMap;
  overlay: boolean;
  prefs: ToolPrefs;
  fullscreen?: boolean;
  fullscreenAnchor?: PdfPageAnchor;
}
type ToolPrefs = ToolPreferences;
const PREFS_KEY = 'aew:tools';
const TB_KEY = 'aew:toolbar';
const TB_PRESENTATION_KEY = 'aew:toolbar-presentation';
const PEN_PRESETS_KEY = 'aew:pen-presets';
const ACTIVE_PEN_PRESET_KEY = 'aew:active-pen-preset';
const READER_CONTROLS_KEY = 'aew:reader-controls';
const autoLaunchedAndroidNativePdfDocs = new Set<string>();
const FULLSCREEN_PAGE_CONTROLS_KEY = 'aew:fullscreen-page-controls';
const FULLSCREEN_HORIZONTAL_PAN_LOCK_KEY = 'aew:fullscreen-horizontal-pan-lock';
const ZOOM_LOCK_KEY = 'aew:zoom-lock';
const BOTTOM_STATUS_KEY = 'aew:bottom-status-collapsed';
const MAIN_TOOLBAR_KEY = 'aew:main-document-toolbar';
const MAIN_TOOLBAR_ITEMS_REVISION_KEY = 'aew:main-document-toolbar-revision';
const READER_DRAWER_SETTINGS_KEY = 'aew:reader-drawer-settings';
const FLOATING_MODE_CONTROL_VISIBLE_KEY = 'aew:show-floating-input-mode-control';
const WORKSPACE_CIRCUIT_LAB_SHORTCUT_DISMISSED_KEY = 'aew:workspace-circuit-lab-shortcut-dismissed';
// Hidden by default; the user turns it on in Settings > General.
const WORKSPACE_CIRCUIT_LAB_SHORTCUT_ENABLED_KEY = 'aew:workspace-circuit-lab-shortcut-enabled';
const documentSettingKey = (key: string, docId: string) => `${key}:${docId}`;
type ReaderControlsState = { collapsed: boolean; position: 'top-right' | 'bottom-right'; direction: 'left' | 'down' } & ReaderControlsVisibility;
type BottomDrawerSide = 'left' | 'right';
type BottomDrawerPointerGesture = {
  pointerId: number;
  side: BottomDrawerSide;
  startX: number;
  startY: number;
  startLevel: 0 | 1 | 2;
  singleStage: boolean;
  moved: boolean;
};
type WorkspaceMode = 'single' | 'split' | 'floating' | 'compare';
type WorkspaceOpenMode = WorkspaceMode;
type WorkspacePane = 'primary' | 'secondary';
type WorkspacePaneInstance = WorkspacePane | `floating:${string}`;
type WorkspaceFileCardPointerDrag = {
  docId: string;
  pointerId: number;
  pointerType: string;
  x: number;
  y: number;
  lastY: number;
  moved: boolean;
  drawerClosed: boolean;
  touchArmed: boolean;
  holdTimer: number | null;
  phase: 'pending' | 'scrolling' | 'dragging' | 'cancelled';
};
type PaneZoomSyncRequest = { targetPane: WorkspacePane; targetDocId: string; zoom: number; revision: number };
type PaneScrollSyncRequest = {
  targetPane: WorkspacePane;
  targetDocId: string;
  anchorPage: number;
  anchorOffset: number;
  revision: number;
};
type NativePdfTextSelectionRequest = {
  id: number;
  docId: string;
  pageNumber: number;
  points: number[];
  pageWidth: number;
  pageHeight: number;
  forceOcr: boolean;
  ocrImageDataUrl?: string;
};
type WorkspaceLayoutState = {
  openIds: string[];
  primaryId: string;
  secondaryId: string | null;
  activePane: WorkspacePane;
  mode: WorkspaceMode;
  orientation: 'vertical' | 'horizontal';
  ratio: number;
  syncScroll: boolean;
  syncZoom: boolean;
  maximizedPane: WorkspacePane | null;
  primaryViewSource?: WorkspacePaneViewScope | null;
  floating: { x: number; y: number; width: number; height: number; opacity: number; pinned: boolean; hidden: boolean };
  floatingWindows: FloatingPdfWindowState[];
  activeFloatingWindowId: string | null;
};
const DEFAULT_WORKSPACE_LAYOUT = (id: string): WorkspaceLayoutState => ({
  openIds: id ? [id] : [], primaryId: id, secondaryId: null, activePane: 'primary',
  mode: 'single', orientation: 'vertical', ratio: 0.5, syncScroll: false, syncZoom: false, maximizedPane: null, primaryViewSource: null,
  floating: { x: 90, y: 54, width: 470, height: 510, opacity: 96, pinned: false, hidden: false },
  floatingWindows: [],
  activeFloatingWindowId: null,
});
const DEFAULT_PREFS: ToolPrefs = {
  tool: 'pen', ink: INK_COLORS[0], hl: HIGHLIGHT_COLORS[0], level: 1, brush: 'pen', lastPenBrush: 'pen', lastPencilBrush: 'pencil',
  brushPresetId: null, lastPenBrushPresetId: null, lastPencilBrushPresetId: null, lastMarkerBrushPresetId: null, shape: 'line',
  eraserMode: 'stroke', eraserOnlyHighlighter: false, eraserPressureEnabled: false, eraserSensitivity: 100, highlightOpacity: 40, shapeOpacity: 100, textOpacity: 100,
  toolSizes: { highlight: 12, eraser: 12, shape: 2.2, text: 16 },
  toolColors: { highlight: HIGHLIGHT_COLORS[0], shape: INK_COLORS[0], text: INK_COLORS[0] },
};
const DEFAULT_PEN_PRESETS: PenPreset[] = [
  { brush: 'pen', color: INK_COLORS[0], level: 1, width: BRUSH_WIDTHS.pen[1] },
  { brush: 'fountain', color: INK_COLORS[0], level: 2, width: BRUSH_WIDTHS.fountain[2] },
  { brush: 'felt-tip', color: INK_COLORS[1], level: 1, width: BRUSH_WIDTHS['felt-tip'][1] },
];
function readDocumentPenPresets(docId: string, surfaceId = docId): PenPreset[] {
  const stored = firstStoredToolState(
    readJSON<Partial<PenPreset>[] | null>(documentSettingKey(PEN_PRESETS_KEY, surfaceId), null),
    readJSON<Partial<PenPreset>[] | null>(documentSettingKey(PEN_PRESETS_KEY, docId), null),
    readJSON<Partial<PenPreset>[]>(PEN_PRESETS_KEY, []),
  ) ?? [];
  return normalizePenPresets(stored);
}
function normalizePenPresets(value: unknown, fallbackPresets = DEFAULT_PEN_PRESETS): PenPreset[] {
  const stored = Array.isArray(value) ? value as Partial<PenPreset>[] : [];
  return fallbackPresets.map((fallback, index) => {
    const candidate = stored[index];
    const brush = PEN_BRUSHES.includes(candidate?.brush as (typeof PEN_BRUSHES)[number])
      ? candidate!.brush as (typeof PEN_BRUSHES)[number]
      : fallback.brush;
    const color = normalizeStoredColor(candidate?.color, fallback.color);
    const level = Number.isInteger(candidate?.level) && candidate!.level! >= 0 && candidate!.level! < 4
      ? candidate!.level!
      : fallback.level;
    const legacyWidth = BRUSH_WIDTHS[brush][level];
    const width = typeof candidate?.width === 'number' && Number.isFinite(candidate.width)
      ? Math.max(0.3, Math.min(48, candidate.width))
      : legacyWidth;
    return { brush, color, level, width };
  });
}

function readDocumentShapeToolSettings(docId: string, surfaceId: string, prefs: ToolPrefs): ShapeToolSettings {
  const fallback = defaultShapeToolSettings({
    color: prefs.toolColors.shape,
    width: prefs.toolSizes.shape,
  });
  const stored = firstStoredToolState(
    readJSON<ShapeToolSettings | null>(documentSettingKey(SHAPE_TOOL_SETTINGS_KEY, surfaceId), null),
    readJSON<ShapeToolSettings | null>(documentSettingKey(SHAPE_TOOL_SETTINGS_KEY, docId), null),
    readJSON<ShapeToolSettings | null>(SHAPE_TOOL_SETTINGS_KEY, null),
  );
  return normalizeShapeToolSettings(stored, fallback);
}

type AndroidToolProfile = {
  prefs: ToolPrefs;
  drawingToolSettings: DrawingToolSettings;
  shapeToolSettings: ShapeToolSettings;
  penPresets: PenPreset[];
  activePenPreset: number;
  quickColors: [string, string, string];
  quickColorOpacities: QuickColorOpacities;
};

function normalizeAndroidToolProfile(value: unknown, fallback: AndroidToolProfile, source: AndroidInputSource): AndroidToolProfile {
  const candidate = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<AndroidToolProfile>
    : {};
  const prefs = normalizeToolPreferences(candidate.prefs, fallback.prefs);
  if (source === 'finger') prefs.eraserPressureEnabled = false;
  const drawingToolSettings = normalizeDrawingToolSettings(candidate.drawingToolSettings, fallback.drawingToolSettings);
  if (source === 'finger') {
    const defaultPressure = defaultDrawingToolSettings();
    for (const id of Object.keys(drawingToolSettings.profiles) as DrawingProfileId[]) {
      drawingToolSettings.profiles[id] = {
        ...drawingToolSettings.profiles[id],
        pressureSensitivity: defaultPressure.profiles[id].pressureSensitivity,
      };
    }
  }
  return {
    prefs,
    drawingToolSettings,
    shapeToolSettings: normalizeShapeToolSettings(candidate.shapeToolSettings, fallback.shapeToolSettings),
    penPresets: normalizePenPresets(candidate.penPresets, fallback.penPresets),
    activePenPreset: Number.isInteger(candidate.activePenPreset)
      ? Math.max(0, Math.min(fallback.penPresets.length - 1, candidate.activePenPreset as number))
      : fallback.activePenPreset,
    quickColors: normalizeQuickColors(candidate.quickColors ?? fallback.quickColors),
    quickColorOpacities: normalizeQuickColorOpacities(candidate.quickColorOpacities ?? fallback.quickColorOpacities),
  };
}
function readDocumentDrawingToolSettings(
  docId: string,
  prefs: ToolPrefs,
  penPresets: PenPreset[],
  activePenPreset: number,
  surfaceId = docId,
): DrawingToolSettings {
  const brushColors: Partial<Record<Brush, string>> = {};
  const brushWidths: Partial<Record<Brush, number>> = {};
  const brushLevels: Partial<Record<Brush, number>> = {};
  for (const preset of penPresets) {
    if (brushColors[preset.brush] == null) {
      brushColors[preset.brush] = preset.color;
      brushWidths[preset.brush] = preset.width ?? BRUSH_WIDTHS[preset.brush][preset.level]!;
      brushLevels[preset.brush] = preset.level;
    }
  }
  const activePreset = penPresets[activePenPreset];
  brushColors[prefs.brush] = prefs.ink;
  brushWidths[prefs.brush] = activePreset?.brush === prefs.brush
    ? activePreset.width ?? BRUSH_WIDTHS[prefs.brush][prefs.level]!
    : BRUSH_WIDTHS[prefs.brush][prefs.level]!;
  brushLevels[prefs.brush] = prefs.level;
  const fallback = defaultDrawingToolSettings({
    brushColors,
    brushWidths,
    brushLevels,
    highlightColor: prefs.toolColors.highlight || prefs.hl,
    highlightWidth: prefs.toolSizes.highlight,
    highlightOpacity: prefs.highlightOpacity,
  });
  const surfaceSettings = readJSON<DrawingToolSettings | null>(documentSettingKey(DRAWING_TOOL_SETTINGS_KEY, surfaceId), null);
  const documentSettings = surfaceSettings
    ?? readJSON<DrawingToolSettings | null>(documentSettingKey(DRAWING_TOOL_SETTINGS_KEY, docId), null);
  const existingSettings = normalizeDrawingToolSettings(
    documentSettings ?? readJSON(DRAWING_TOOL_SETTINGS_KEY, null),
    fallback,
  );
  if (documentSettings) return existingSettings;
  return normalizeDrawingToolSettings({
    ...existingSettings,
    profiles: {
      ...existingSettings.profiles,
      [prefs.brush]: { ...existingSettings.profiles[prefs.brush], color: prefs.ink },
      highlight: {
        ...existingSettings.profiles.highlight,
        color: prefs.toolColors.highlight || prefs.hl,
        opacity: prefs.highlightOpacity,
      },
    },
  }, fallback);
}
const sizeKey = (docId: string) => `aew:psz:${docId}`;
const viewKey = (docId: string) => `${WORKSPACE_VIEW_PREFIX}${docId}`;
const SHAPE_TOOLS: Tool[] = [...SHAPES];
const normalizeMainToolbarItems = (value: unknown): MainToolbarItem[] => {
  if (!Array.isArray(value)) return [...DEFAULT_MAIN_TOOLBAR_ITEMS];
  const allowed = new Set<string>(MAIN_TOOLBAR_CATALOG.map((entry) => entry.id));
  return value.filter((item, index): item is MainToolbarItem =>
    typeof item === 'string' && allowed.has(item) && value.indexOf(item) === index,
  );
};

function WorkspaceToolbarPortal({ host, enabled, renderInline = true, children }: {
  host: HTMLElement | null;
  enabled: boolean;
  renderInline?: boolean;
  children: ReactNode;
}) {
  if (!enabled) return renderInline ? <>{children}</> : null;
  return host ? createPortal(children, host) : null;
}

type StableEventHandler = (...args: any[]) => any;

function useStableEventHandlers<T extends Record<string, StableEventHandler>>(handlers: T): T {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const stableHandlersRef = useRef<Partial<T>>({});
  for (const key of Object.keys(handlers) as Array<keyof T>) {
    if (!stableHandlersRef.current[key]) {
      stableHandlersRef.current[key] = ((...args: Parameters<T[typeof key]>) => {
        const currentHandler = handlersRef.current[key] as StableEventHandler;
        return currentHandler(...args);
      }) as T[typeof key];
    }
  }
  return stableHandlersRef.current as T;
}

interface Layout {
  tops: number[]; lefts: number[]; hs: number[]; ws: number[];
  scaleXs: number[]; scaleYs: number[]; renderScales: number[];
  total: number; totalWidth: number; maxW: number; maxPtW: number; averagePageHeight: number; horizontal: boolean;
}
interface HistChange { key: string; before: AnnObj[]; after: AnnObj[] }
interface HistEntry extends HistChange { grouped?: HistChange[] }
interface AnnotationClipboard {
  documentId: string;
  sourcePageWidth: number;
  sourcePageHeight: number;
  anchor: { x: number; y: number };
  objects: AnnObj[];
}

function viewAnchor(layout: Layout, scrollTop: number, scrollLeft = 0) {
  return capturePageFlowAnchor(layout, scrollTop, scrollLeft);
}
const FIT_SETTLE_WINDOW_MS = 2000;

export default function WorkspaceRoute() {
  const params = useParams<{ id: string }>();
  const id = params.id ?? '';
  const [currentLocation, navigate] = useLocation();
  const { t } = useSettings();
  const snapshotSession = useWorkspaceSnapshotSession();
  const workspaceLayoutStorageKey = isExternalPdfTaskWindow()
    ? `${WORKSPACE_LAYOUT_STORAGE_KEY}:external-pdf`
    : WORKSPACE_LAYOUT_STORAGE_KEY;
  const { toast } = useToast();
  const remote = useRemote();
  const routeInputEnvironment = useMemo(() => detectRuntimeInputEnvironment(undefined, isTauri()), []);
  const androidEdgeGestures = routeInputEnvironment.platform === 'android' && routeInputEnvironment.runtime === 'tauri';
  const [androidNativeReaderPreference, setAndroidNativeReaderPreferenceState] = useState<AndroidNativePdfReaderPreference>('native');
  const [androidNativeReaderSwitchBusy, setAndroidNativeReaderSwitchBusy] = useState(false);
  const calculator = useCalculator();
  const [domFullscreen, setIsFullscreen] = useState(() => !!document.fullscreenElement);
  const softFullscreen = useSyncExternalStore(subscribeSoftFullscreen, getSoftFullscreen, getSoftFullscreen);
  const isFullscreen = domFullscreen || softFullscreen;
  const [fullscreenFloatingId, setFullscreenFloatingId] = useState<string | null>(null);
  useEffect(() => {
    installAndroidNativePdfAnnotationJournalSync();
  }, []);
  useEffect(() => {
    if (!androidEdgeGestures) return;
    const syncPreference = () => setAndroidNativeReaderPreferenceState(getAndroidNativePdfReaderPreference());
    syncPreference();
    window.addEventListener(ANDROID_NATIVE_PDF_READER_PREFERENCE_EVENT, syncPreference);
    return () => window.removeEventListener(ANDROID_NATIVE_PDF_READER_PREFERENCE_EVENT, syncPreference);
  }, [androidEdgeGestures]);
  useEffect(() => {
    const onFullscreenChange = () => {
      const on = !!document.fullscreenElement;
      setIsFullscreen(on);
      syncNativeWindowFullscreen(on);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);
  useEffect(() => {
    const onFullscreenEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !(document.fullscreenElement || getSoftFullscreen())) return;
      if (document.querySelector(
        '[role="dialog"][data-state="open"], [role="menu"][data-state="open"], [data-testid="workspace-scroll"][data-zoom-pick-mode]',
      )) return;
      event.preventDefault();
      setSoftFullscreen(false);
      syncNativeWindowFullscreen(false);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    };
    document.addEventListener('keydown', onFullscreenEscape, true);
    return () => document.removeEventListener('keydown', onFullscreenEscape, true);
  }, []);
  const [layout, setLayout] = useState<WorkspaceLayoutState>(() => {
    const saved = readJSON<Partial<WorkspaceLayoutState>>(workspaceLayoutStorageKey, {});
    const ids = Array.isArray(saved.openIds) ? saved.openIds.filter((value): value is string => typeof value === 'string') : [];
    if (id && !ids.includes(id)) ids.unshift(id);
    const floatingWindows = normalizeFloatingPdfWindows(saved.floatingWindows, saved.mode === 'floating' && saved.secondaryId
      ? { docId: saved.secondaryId, defaults: saved.floating }
      : undefined);
    const activeFloating = floatingWindows.find((item) => item.id === saved.activeFloatingWindowId)
      ?? [...floatingWindows].sort((a, b) => b.zIndex - a.zIndex)[0];
    const floating = activeFloating
      ? {
        x: activeFloating.x, y: activeFloating.y, width: activeFloating.width, height: activeFloating.height,
        opacity: activeFloating.opacity, pinned: activeFloating.pinned, hidden: activeFloating.hidden,
      }
      : { ...DEFAULT_WORKSPACE_LAYOUT(id).floating, ...saved.floating };
    return {
      ...DEFAULT_WORKSPACE_LAYOUT(id || saved.primaryId || ids[0] || ''),
      ...saved,
      openIds: ids.length ? ids : (id ? [id] : []),
      primaryId: id || saved.primaryId || ids[0] || '',
      secondaryId: saved.mode === 'floating' ? activeFloating?.docId ?? null : saved.secondaryId ?? null,
      activePane: saved.activePane === 'secondary' ? 'secondary' : 'primary',
      mode: saved.mode === 'split' || saved.mode === 'floating' || saved.mode === 'compare' ? saved.mode : 'single',
      orientation: saved.orientation === 'horizontal' ? 'horizontal' : 'vertical',
      ratio: typeof saved.ratio === 'number' && Number.isFinite(saved.ratio) ? Math.max(0, Math.min(1, saved.ratio)) : 0.5,
      syncZoom: saved.syncZoom === true,
      primaryViewSource: saved.primaryViewSource === 'primary' || saved.primaryViewSource === 'secondary'
        ? saved.primaryViewSource
        : null,
      floating,
      floatingWindows,
      activeFloatingWindowId: activeFloating?.id ?? null,
    };
  });
  const [splitResizeRevision, setSplitResizeRevision] = useState(0);
  const [showCircuitLabShortcut, setShowCircuitLabShortcut] = useState(() => {
    try {
      return localStorage.getItem(WORKSPACE_CIRCUIT_LAB_SHORTCUT_ENABLED_KEY) === '1'
        && localStorage.getItem(WORKSPACE_CIRCUIT_LAB_SHORTCUT_DISMISSED_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const dismissCircuitLabShortcut = () => {
    try {
      localStorage.setItem(WORKSPACE_CIRCUIT_LAB_SHORTCUT_DISMISSED_KEY, '1');
    } catch {
      // Keep the shortcut hidden for this workspace mount if local storage is unavailable.
    }
    setShowCircuitLabShortcut(false);
  };
  const [floatingToolbarHost, setFloatingToolbarHost] = useState<HTMLDivElement | null>(null);
  const [sharedFloatingMainToolbarHost, setSharedFloatingMainToolbarHost] = useState<HTMLDivElement | null>(null);
  const [sharedWhiteboardPane, setSharedWhiteboardPane] = useState<WorkspacePane | null>(null);
  const [fileDrawerSettings, setFileDrawerSettings] = useState<WorkspaceFileDrawerSettings>(() =>
    normalizeWorkspaceFileDrawerSettings(readJSON(WORKSPACE_FILE_DRAWER_SETTINGS_KEY, DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS)));
  const [edgeZoneSettings] = useState<EdgeZoneSettings>(() =>
    normalizeEdgeZoneSettings(readJSON(EDGE_ZONE_SETTINGS_KEY, DEFAULT_EDGE_ZONE_SETTINGS)));
  const [openDocumentsDrawer, setOpenDocumentsDrawer] = useState(false);
  const [openDocumentsDrawerEdge, setOpenDocumentsDrawerEdge] = useState<WorkspaceFileDrawerEdge>('left');
  const [libraryFileDrag, setLibraryFileDrag] = useState<{ id: string; x: number; y: number; target: WorkspaceFileDropTarget } | null>(null);
  const openDocumentPointerDrag = useRef<WorkspaceFileCardPointerDrag | null>(null);
  const suppressOpenDocumentClick = useRef(false);
  const workspaceTabPointer = useRef<{ docId: string; pointerId: number; x: number; y: number; startedAt: number; moved: boolean } | null>(null);
  const lastWorkspaceTabTap = useRef<{ docId: string; at: number } | null>(null);
  const [tabManagementMenuDocId, setTabManagementMenuDocId] = useState<string | null>(null);
  const [tabDocumentChooser, setTabDocumentChooser] = useState<{ action: 'split' | 'float'; activeDocId: string } | null>(null);
  const [workspacePickerMode, setWorkspacePickerMode] = useState<WorkspaceOpenMode | null>(null);
  const [addChooserOpen, setAddChooserOpen] = useState(false);
  const [workspacePickerAnchorDocId, setWorkspacePickerAnchorDocId] = useState('');
  useEffect(() => {
    if (!openDocumentsDrawer) return;
    const closeDrawerFromDocumentSurface = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-testid="workspace-open-documents-drawer"]')) return;
      if (target.closest('[data-testid="workspace-scroll"], [data-testid^="page-slot-"]')) {
        setOpenDocumentsDrawer(false);
      }
    };
    document.addEventListener('pointerdown', closeDrawerFromDocumentSurface, true);
    return () => document.removeEventListener('pointerdown', closeDrawerFromDocumentSurface, true);
  }, [openDocumentsDrawer]);
  useEffect(() => {
    if (layout.mode !== 'floating' || !layout.floatingWindows.some((item) => item.id === fullscreenFloatingId)) {
      setFullscreenFloatingId(null);
    }
  }, [fullscreenFloatingId, layout.floatingWindows, layout.mode]);
  useEffect(() => { setSharedWhiteboardPane(null); }, [layout.mode]);
  const syncFloatingWindowState = (
    current: WorkspaceLayoutState,
    floatingWindows: FloatingPdfWindowState[],
    activeId: string | null,
  ): WorkspaceLayoutState => {
    const active = floatingWindows.find((item) => item.id === activeId) ?? floatingWindows[0];
    if (!active) {
      return {
        ...current,
        floatingWindows: [],
        activeFloatingWindowId: null,
        ...(current.mode === 'floating'
          ? { mode: 'single' as const, secondaryId: null, activePane: 'primary' as const }
          : {}),
      };
    }
    return {
      ...current,
      mode: 'floating',
      floatingWindows,
      activeFloatingWindowId: active.id,
      secondaryId: active.docId,
      activePane: 'secondary',
      floating: {
        x: active.x, y: active.y, width: active.width, height: active.height,
        opacity: active.opacity, pinned: active.pinned, hidden: active.hidden,
      },
    };
  };
  const focusFloatingWindow = (windowId: string) => setLayout((current) => {
    const floatingWindows = focusFloatingPdfWindow(current.floatingWindows, windowId);
    const focused = floatingWindows.find((item) => item.id === windowId);
    if (!focused) return current;
    return syncFloatingWindowState(current, floatingWindows, windowId);
  });
  const patchFloatingWindow = (windowId: string, patch: Partial<FloatingPdfWindowState>) => setLayout((current) => (
    syncFloatingWindowState(
      current,
      updateFloatingPdfWindow(current.floatingWindows, windowId, patch),
      windowId,
    )
  ));
  const openFloatingWindow = async (docId: string) => {
    const doc = docsById.get(docId);
    if (!doc || doc.kind !== 'pdf') {
      toast({ title: t('النوافذ العائمة تدعم ملفات PDF فقط.', 'Floating windows support PDF files only.') });
      return;
    }
    try {
      await flushWorkspacePanes();
    } catch (error) {
      toast({
        title: t('تعذر حفظ التعليقات قبل فتح النافذة العائمة', 'Could not save annotations before opening the floating window'),
        description: (error as Error).message,
        variant: 'destructive',
      });
      return;
    }
    const windowId = `floating-${uid()}`;
    const viewport = bodyRef.current?.getBoundingClientRect();
    setLayout((current) => {
      const createdWindow = createFloatingPdfWindow(current.floatingWindows, docId, windowId);
      const fittedWindow = viewport
        ? { ...createdWindow, ...scaleFloatingWindow(createdWindow, viewport, 1) }
        : createdWindow;
      const floatingWindows = [
        ...current.floatingWindows,
        fittedWindow,
      ];
      const openIds = current.openIds.includes(docId) ? current.openIds : [...current.openIds, docId];
      return syncFloatingWindowState({ ...current, openIds }, floatingWindows, windowId);
    });
    setTabDocumentChooser(null);
    setWorkspacePickerMode(null);
    navigate(`/document/${encodeURIComponent(layout.primaryId || docId)}`);
  };
  const toggleFloatingWindowHidden = (windowId: string, hidden?: boolean) => {
    const window = layout.floatingWindows.find((item) => item.id === windowId);
    if (!window) return;
    const nextHidden = hidden ?? !window.hidden;
    if (nextHidden && !window.hidden) persistPaneView(window.docId, 'secondary');
    setLayout((current) => {
      const currentWindow = current.floatingWindows.find((item) => item.id === windowId);
      if (!currentWindow) return current;
      const nextWindows = updateFloatingPdfWindow(current.floatingWindows, windowId, { hidden: nextHidden });
      return syncFloatingWindowState(current, nextWindows, windowId);
    });
  };
  const closeFloatingWindow = async (windowId: string) => {
    try {
      await flushWorkspacePanes();
    } catch (error) {
      toast({
        title: t('تعذر حفظ التعليقات قبل إغلاق النافذة العائمة', 'Could not save annotations before closing the floating window'),
        description: (error as Error).message,
        variant: 'destructive',
      });
      return;
    }
    setLayout((current) => {
      const removed = current.floatingWindows.find((item) => item.id === windowId);
      const floatingWindows = removeFloatingPdfWindow(current.floatingWindows, windowId);
      const activeId = current.activeFloatingWindowId === windowId
        ? [...floatingWindows].sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null
        : current.activeFloatingWindowId;
      const stillUsed = !!removed && (current.primaryId === removed.docId
        || (current.mode !== 'floating' && current.secondaryId === removed.docId)
        || floatingWindows.some((item) => item.docId === removed.docId));
      const openIds = removed && !stillUsed
        ? current.openIds.filter((docId) => docId !== removed.docId)
        : current.openIds;
      return syncFloatingWindowState({ ...current, openIds }, floatingWindows, activeId);
    });
    setFullscreenFloatingId((current) => current === windowId ? null : current);
  };
  const collapseFloatingWindowsFromPrimaryPdf = () => {
    if (layout.mode !== 'floating' || !layout.floatingWindows.length) return;
    for (const floatingWindow of layout.floatingWindows) {
      if (!floatingWindow.pinned && !floatingWindow.hidden) persistPaneView(floatingWindow.docId, 'secondary');
    }
    setLayout((current) => {
      if (current.mode !== 'floating' || !current.floatingWindows.length) return current;
      const floatingWindows = collapseUnpinnedFloatingPdfWindows(current.floatingWindows);
      if (floatingWindows.every((item, index) => item === current.floatingWindows[index])) return current;
      return syncFloatingWindowState(current, floatingWindows, current.activeFloatingWindowId);
    });
  };
  const [mainToolbarItems, setMainToolbarItems] = useState<MainToolbarItem[]>(() => {
    const items = normalizeMainToolbarItems(readJSON<unknown>(MAIN_TOOLBAR_KEY, DEFAULT_MAIN_TOOLBAR_ITEMS));
    const revision = readJSON<number>(MAIN_TOOLBAR_ITEMS_REVISION_KEY, 0);
    if (revision < 4) {
      const migrated: MainToolbarItem[] = [
        ...items,
        ...(revision < 1 && !items.includes('inspiration') ? ['inspiration' as MainToolbarItem] : []),
        ...(revision < 2 && !items.includes('insert-image') ? ['insert-image' as MainToolbarItem] : []),
        ...(!items.includes('translator') ? ['translator' as MainToolbarItem] : []),
        ...(!items.includes('ocr-selection') ? ['ocr-selection' as MainToolbarItem] : []),
      ];
      writeJSON(MAIN_TOOLBAR_KEY, migrated);
      writeJSON(MAIN_TOOLBAR_ITEMS_REVISION_KEY, 4);
      return migrated;
    }
    return items;
  });
  const [readerDrawerSettings, setReaderDrawerSettings] = useState<ReaderDrawerSettings>(() => {
    const saved = readJSON<unknown>(READER_DRAWER_SETTINGS_KEY, null);
    const normalized = normalizeReaderDrawerSettings(saved ?? DEFAULT_READER_DRAWER_SETTINGS);
    return saved == null
      ? setReaderDrawerItemVisible(normalized, 'leftFull', 'scientific-library', readJSON<boolean>(SCIENTIFIC_LIBRARY_SHORTCUT_KEY, false))
      : normalized;
  });
  const [libraryDocs, setLibraryDocs] = useState<DocMeta[]>([]);
  const [libraryFolders, setLibraryFolders] = useState<Folder[]>([]);
  const [libraryDocsLoaded, setLibraryDocsLoaded] = useState(false);
  const [floatingPdfThumbnailFallbacks, setFloatingPdfThumbnailFallbacks] = useState<Record<string, string>>({});
  const floatingPdfThumbnailFallbacksRef = useRef(floatingPdfThumbnailFallbacks);
  floatingPdfThumbnailFallbacksRef.current = floatingPdfThumbnailFallbacks;
  const floatingPdfThumbnailRequests = useRef(new Map<string, AbortController>());
  const floatingBubbleActionsRef = useRef<{
    restore: (windowId: string) => void;
    close: (windowId: string) => Promise<void>;
  }>({ restore: () => {}, close: async () => {} });
  floatingBubbleActionsRef.current = {
    restore: (windowId) => toggleFloatingWindowHidden(windowId, false),
    close: (windowId) => closeFloatingWindow(windowId),
  };
  const [draggingDivider, setDraggingDivider] = useState(false);
  const [draggingFloatingId, setDraggingFloatingId] = useState<string | null>(null);
  const [floatingFitRevisions, setFloatingFitRevisions] = useState<Record<string, number>>({});
  const bodyRef = useRef<HTMLDivElement>(null);
  const floatingWindowRefs = useRef(new Map<string, HTMLDivElement>());
  const dividerDrag = useRef(false);
  const floatingDragOrigin = useRef<{ id: string; x: number; y: number; startX: number; startY: number } | null>(null);
  const floatingResizeOrigin = useRef<{
    id: string; corner: 'left' | 'right'; x: number; y: number; windowX: number; windowY: number;
    width: number; height: number;
  } | null>(null);
  const floatingPreview = useRef<{ id: string; geometry: WorkspaceLayoutState['floating'] } | null>(null);
  const scrollContainers = useRef(new Map<WorkspacePaneInstance, HTMLDivElement>());
  const paneFlushers = useRef(new Map<string, () => Promise<void>>());
  const registerPaneFlush = useCallback((
    targetPane: WorkspacePane,
    flush: (() => Promise<void>) | null,
    instanceId?: string,
  ) => {
    const key = instanceId ?? targetPane;
    if (flush) paneFlushers.current.set(key, flush);
    else paneFlushers.current.delete(key);
  }, []);
  const flushWorkspacePanes = useCallback(async () => {
    await Promise.all([...paneFlushers.current.values()].map((flush) => flush()));
  }, []);
  const returnToLibrary = useCallback(async () => {
    if (!androidEdgeGestures) {
      navigate('/');
      return;
    }
    try {
      await flushWorkspacePanes();
      await syncAndroidNativePdfAnnotationJournal();
      navigate('/');
    } catch (error) {
      toast({
        title: t('تعذر حفظ التعليقات قبل العودة للمكتبة', 'Could not save annotations before returning to the library'),
        description: (error as Error).message,
        variant: 'destructive',
      });
    }
  }, [androidEdgeGestures, flushWorkspacePanes, navigate, t, toast]);
  const switchAndroidReader = useCallback(async () => {
    if (!androidEdgeGestures || androidNativeReaderSwitchBusy) return;
    const nextPreference = androidNativeReaderPreference === 'native' ? 'legacy' : 'native';
    setAndroidNativeReaderSwitchBusy(true);
    try {
      await flushWorkspacePanes();
      await syncAndroidNativePdfAnnotationJournal();
      setAndroidNativePdfReaderPreference(nextPreference);
      setAndroidNativeReaderPreferenceState(nextPreference);
    } catch (error) {
      toast({
        title: t('تعذر تغيير عارض PDF', 'Could not switch the PDF reader'),
        description: (error as Error).message,
        variant: 'destructive',
      });
    } finally {
      setAndroidNativeReaderSwitchBusy(false);
    }
  }, [
    androidEdgeGestures, androidNativeReaderPreference, androidNativeReaderSwitchBusy,
    flushWorkspacePanes, t, toast,
  ]);
  const syncGuard = useRef(false);
  const paneZooms = useRef<Partial<Record<WorkspacePane, number>>>({});
  const pendingSyncedZooms = useRef<Partial<Record<WorkspacePane, number>>>({});
  const zoomSyncRevision = useRef(0);
  const [zoomSyncRequest, setZoomSyncRequest] = useState<PaneZoomSyncRequest | null>(null);
  const nativeScrollSyncRevision = useRef(0);
  const nativeScrollSyncGuard = useRef<{ pane: WorkspacePane; docId: string; until: number } | null>(null);
  const [nativeScrollSyncRequest, setNativeScrollSyncRequest] = useState<PaneScrollSyncRequest | null>(null);
  const sessionSaveTimer = useRef<number | null>(null);
  const lastSessionSaveError = useRef<string | null>(null);
  const edgeGesture = useRef<{ edge: WorkspaceFileDrawerEdge; pointerId: number; x: number; y: number; moved: boolean; handle: boolean; pointerType: string } | null>(null);
  const edgeSwipeDiagnostic = useRef<{
    pointerId: number;
    side: WorkspaceFileDrawerEdge;
    inConfiguredZone: boolean;
    zoneTargeted: boolean;
    zoneHandlerStarted: boolean;
    target: string;
    startX: number;
    startY: number;
    distanceFromScreenEdge: number;
    dx: number;
    dy: number;
    maxInwardDistance: number;
    verticalAtMaxInward: number;
    triggerDistance: number;
    horizontalDominance: number;
    movementConditionMet: boolean;
    actionDispatched: boolean;
    action: string;
  } | null>(null);
  const suppressHandleClick = useRef(false);

  useEffect(() => { writeJSON(workspaceLayoutStorageKey, layout); }, [layout, workspaceLayoutStorageKey]);
  useEffect(() => {
    const zoneSelector = '[data-testid^="workspace-edge-swipe-"]';
    const describeTarget = (target: EventTarget | null) => {
      const element = target instanceof Element ? target : null;
      const testId = element?.closest<HTMLElement>('[data-testid]')?.dataset.testid;
      if (!testId) return element?.tagName.toLowerCase() ?? 'unknown';
      if (testId.startsWith('floating-pdf-window-')) return 'testid:floating-pdf-window';
      if (testId.startsWith('workspace-pane-')) return 'testid:workspace-pane';
      return `testid:${testId}`;
    };
    const edgeForElement = (element: HTMLElement) => (
      element.dataset.testid?.endsWith('-right') ? 'right' : 'left'
    ) as WorkspaceFileDrawerEdge;
    const activeGestureFor = (pointerId: number) => {
      const active = edgeGesture.current;
      return active?.pointerId === pointerId ? active : null;
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      const distanceFromScreenEdge = Math.max(0, Math.min(event.clientX, window.innerWidth - event.clientX));
      if (distanceFromScreenEdge > 120) return;
      const candidates = Array.from(document.querySelectorAll<HTMLElement>(zoneSelector)).map((element) => {
        const bounds = element.getBoundingClientRect();
        const inBounds = event.clientX >= bounds.left && event.clientX <= bounds.right
          && event.clientY >= bounds.top && event.clientY <= bounds.bottom;
        return { element, bounds, inBounds, side: edgeForElement(element) };
      });
      const candidate = candidates.find((item) => item.inBounds);
      const side = candidate?.side ?? (event.clientX < window.innerWidth / 2 ? 'left' : 'right');
      const action = workspaceFileDrawerActionForEdge(fileDrawerSettings, side);
      const tuning = workspaceEdgeSwipeTuning(fileDrawerSettings, androidEdgeGestures && event.pointerType === 'touch');
      const targetElement = event.target instanceof Element ? event.target : null;
      const zoneTargeted = !!targetElement?.closest(`[data-testid="workspace-edge-swipe-${side}"]`);
      const active = activeGestureFor(event.pointerId);
      edgeSwipeDiagnostic.current = {
        pointerId: event.pointerId,
        side,
        inConfiguredZone: candidate?.inBounds ?? false,
        zoneTargeted,
        zoneHandlerStarted: !!active,
        target: describeTarget(event.target),
        startX: Math.round(event.clientX),
        startY: Math.round(event.clientY),
        distanceFromScreenEdge: Math.round(distanceFromScreenEdge),
        dx: 0,
        dy: 0,
        maxInwardDistance: 0,
        verticalAtMaxInward: 0,
        triggerDistance: tuning.triggerDistance,
        horizontalDominance: tuning.horizontalDominance,
        movementConditionMet: false,
        actionDispatched: false,
        action,
      };
    };
    const onPointerMove = (event: PointerEvent) => {
      const sample = edgeSwipeDiagnostic.current;
      if (!sample || sample.pointerId !== event.pointerId) return;
      sample.dx = Math.round(event.clientX - sample.startX);
      sample.dy = Math.round(event.clientY - sample.startY);
      const inwardDistance = sample.side === 'left' ? sample.dx : -sample.dx;
      if (inwardDistance > sample.maxInwardDistance) {
        sample.maxInwardDistance = Math.round(inwardDistance);
        sample.verticalAtMaxInward = Math.abs(sample.dy);
      }
      sample.movementConditionMet ||= isInwardEdgeSwipe(
        sample.side,
        sample.dx,
        sample.dy,
        sample.triggerDistance,
        sample.horizontalDominance,
      );
      const active = activeGestureFor(event.pointerId);
      if (active) {
        sample.zoneHandlerStarted = true;
        sample.movementConditionMet ||= active.moved;
        sample.actionDispatched ||= active.moved;
      }
    };
    const finishPointer = (event: PointerEvent) => {
      const sample = edgeSwipeDiagnostic.current;
      if (!sample || sample.pointerId !== event.pointerId) return;
      const active = activeGestureFor(event.pointerId);
      if (active) {
        sample.zoneHandlerStarted = true;
        sample.movementConditionMet ||= active.moved;
        sample.actionDispatched ||= active.moved;
      }
      const cancelled = event.type === 'pointercancel';
      const report = {
        capturedAt: Date.now(),
        pointerType: event.pointerType || 'unknown',
        side: sample.side,
        inConfiguredZone: sample.inConfiguredZone,
        zoneTargeted: sample.zoneTargeted,
        zoneHandlerStarted: sample.zoneHandlerStarted,
        target: sample.target,
        startX: sample.startX,
        startY: sample.startY,
        distanceFromScreenEdge: sample.distanceFromScreenEdge,
        dx: sample.dx,
        dy: sample.dy,
        maxInwardDistance: sample.maxInwardDistance,
        verticalAtMaxInward: sample.verticalAtMaxInward,
        triggerDistance: sample.triggerDistance,
        horizontalDominance: sample.horizontalDominance,
        movementConditionMet: sample.movementConditionMet,
        action: sample.action,
        actionDispatched: sample.actionDispatched,
        cancelled,
        outcome: classifyEdgeSwipeDiagnostic({
          inConfiguredZone: sample.inConfiguredZone,
          zoneTargeted: sample.zoneTargeted,
          zoneHandlerStarted: sample.zoneHandlerStarted,
          side: sample.side,
          dx: sample.dx,
          dy: sample.dy,
          maxInwardDistance: sample.maxInwardDistance,
          verticalAtMaxInward: sample.verticalAtMaxInward,
          triggerDistance: sample.triggerDistance,
          horizontalDominance: sample.horizontalDominance,
          movementConditionMet: sample.movementConditionMet,
          actionDispatched: sample.actionDispatched,
          cancelled,
        }),
      };
      window.setTimeout(() => writeEdgeSwipeDiagnostic(report), 0);
      edgeSwipeDiagnostic.current = null;
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', finishPointer, true);
    window.addEventListener('pointercancel', finishPointer, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', finishPointer, true);
      window.removeEventListener('pointercancel', finishPointer, true);
    };
  }, [androidEdgeGestures, edgeZoneSettings, fileDrawerSettings]);
  const scheduleSessionSnapshotSave = useCallback(() => {
    if (snapshotSession.startupSnapshot || snapshotSession.initializationError) return;
    if (!layout.openIds.length || !libraryDocs.some((doc) => doc.id === layout.primaryId)) return;
    if (sessionSaveTimer.current != null) window.clearTimeout(sessionSaveTimer.current);
    sessionSaveTimer.current = window.setTimeout(() => {
      sessionSaveTimer.current = null;
      const title = libraryDocs.find((doc) => doc.id === layout.primaryId)?.title ?? 'مساحة العمل الحالية';
      try {
        const snapshot = captureWorkspaceSnapshot(libraryDocs, title, `session-${snapshotSession.sessionId}`);
        if (snapshot) {
          snapshotSession.saveLatestSnapshot(snapshot);
          lastSessionSaveError.current = null;
        }
      } catch (error) {
        const message = (error as Error).message || 'تعذر حفظ جلسة مساحة العمل.';
        if (lastSessionSaveError.current !== message) {
          lastSessionSaveError.current = message;
          toast({ title: message, variant: 'destructive' });
        }
      }
    }, 500);
  }, [
    layout.openIds, layout.primaryId, layout.secondaryId, layout.mode, layout.orientation, layout.ratio,
    layout.floatingWindows, layout.activeFloatingWindowId,
    layout.activePane, layout.maximizedPane, layout.primaryViewSource, libraryDocs, snapshotSession.initializationError,
    snapshotSession.saveLatestSnapshot, snapshotSession.sessionId, snapshotSession.startupSnapshot, toast,
  ]);
  const persistSessionSnapshotNow = useCallback(() => {
    if (snapshotSession.startupSnapshot || snapshotSession.initializationError) return;
    if (!layout.openIds.length || !libraryDocs.some((doc) => doc.id === layout.primaryId)) return;
    try {
      localStorage.setItem(workspaceLayoutStorageKey, JSON.stringify(layout));
      window.dispatchEvent(new CustomEvent('aew:workspace-persist-view', {
        detail: { docId: layout.primaryId, pane: 'primary' },
      }));
      if (layout.secondaryId) {
        window.dispatchEvent(new CustomEvent('aew:workspace-persist-view', {
          detail: { docId: layout.secondaryId, pane: 'secondary' },
        }));
      }
      for (const floatingWindow of layout.floatingWindows) {
        window.dispatchEvent(new CustomEvent('aew:workspace-persist-view', {
          detail: { docId: floatingWindow.docId, pane: 'secondary' },
        }));
      }
      const title = libraryDocs.find((doc) => doc.id === layout.primaryId)?.title ?? 'مساحة العمل الحالية';
      const snapshot = captureWorkspaceSnapshot(libraryDocs, title, `session-${snapshotSession.sessionId}`);
      if (snapshot) {
        snapshotSession.saveLatestSnapshot(snapshot);
        lastSessionSaveError.current = null;
      }
    } catch (error) {
      const message = (error as Error).message || 'تعذر حفظ جلسة مساحة العمل.';
      if (lastSessionSaveError.current !== message) {
        lastSessionSaveError.current = message;
        toast({ title: message, variant: 'destructive' });
      }
    }
  }, [
    layout, libraryDocs, snapshotSession.initializationError, snapshotSession.saveLatestSnapshot,
    snapshotSession.sessionId, snapshotSession.startupSnapshot, toast, workspaceLayoutStorageKey,
  ]);
  const openScientificLibrary = useCallback(async () => {
    try {
      await flushWorkspacePanes();
      persistSessionSnapshotNow();
      const targetPane = layout.activePane === 'secondary' && layout.secondaryId ? 'secondary' : 'primary';
      const targetDocumentId = targetPane === 'secondary' ? layout.secondaryId : layout.primaryId;
      navigate(scientificLibraryHref(currentLocation, targetDocumentId ? { pane: targetPane, documentId: targetDocumentId } : undefined));
    } catch (error) {
      toast({
        title: t('تعذر حفظ التعليقات قبل فتح المكتبة العلمية', 'Could not save annotations before opening the scientific library'),
        description: (error as Error).message,
        variant: 'destructive',
      });
    }
  }, [
    currentLocation, flushWorkspacePanes, layout.activePane, layout.primaryId, layout.secondaryId, navigate,
    persistSessionSnapshotNow, t, toast,
  ]);
  const beginWorkspaceLibraryPick = (mode: WorkspaceOpenMode) => {
    const anchorDocId = layout.activePane === 'secondary' && layout.secondaryId
      ? layout.secondaryId
      : layout.primaryId || id;
    if (!anchorDocId) {
      toast({ title: t('افتح ملفًا أولًا قبل اختيار طريقة العرض', 'Open a file before choosing a view mode') });
      return;
    }
    setWorkspacePickerAnchorDocId(anchorDocId);
    setWorkspacePickerMode(mode);
  };
  // Opens a document that was just created/imported (it may not be in libraryDocs yet) as a new tab.
  const openNewDocumentAsTab = async (doc: { id: string }) => {
    const anchorDocId = layout.activePane === 'secondary' && layout.secondaryId ? layout.secondaryId : layout.primaryId || id;
    const nextLayout = applyWorkspaceLibraryPickToLayout(layout, { mode: 'single', anchorDocId: anchorDocId || doc.id, selectedDocId: doc.id });
    if (!nextLayout) return;
    try {
      await flushWorkspacePanes();
      persistSessionSnapshotNow();
      setLayout(nextLayout);
      navigate(`/document/${encodeURIComponent(nextLayout.primaryId)}`);
    } catch (error) {
      toast({ title: t('تعذر حفظ التعليقات قبل فتح الملف', 'Could not save annotations before opening the file'), description: (error as Error).message, variant: 'destructive' });
    }
  };
  const selectWorkspaceLibraryDocument = async (selectedDocId: string) => {
    const mode = workspacePickerMode;
    const anchorDocId = workspacePickerAnchorDocId;
    if (!mode || !anchorDocId) return;
    const selectedDoc = libraryDocs.find((doc) => doc.id === selectedDocId);
    if (!selectedDoc) {
      toast({ title: t('تعذر العثور على الملف الذي اخترته في المكتبة.', 'The selected file is no longer in the library.'), variant: 'destructive' });
      return;
    }
    if (selectedDoc.kind !== 'pdf' && selectedDoc.kind !== 'pptx' && selectedDoc.kind !== 'note') {
      toast({ title: t('نوع الملف هذا غير مدعوم في مساحة العمل.', 'This file type is not supported in the workspace.'), variant: 'destructive' });
      return;
    }
    if (mode === 'floating') {
      await openFloatingWindow(selectedDocId);
      setWorkspacePickerMode(null);
      setWorkspacePickerAnchorDocId('');
      return;
    }
    const pickedLayout = applyWorkspaceLibraryPickToLayout(layout, {
      mode,
      anchorDocId,
      selectedDocId,
      allowDuplicatePdf: mode === 'split' && selectedDoc.kind === 'pdf',
    });
    if (!pickedLayout) {
      toast({ title: t('اختر ملفًا مختلفًا عن الملف الحالي لهذا الوضع', 'Choose a different file for this view mode') });
      return;
    }
    const nextLayout = {
      ...pickedLayout,
      floatingWindows: pickedLayout.floatingWindows.map((item) => ({ ...item, hidden: true })),
    };
    try {
      await flushWorkspacePanes();
      persistSessionSnapshotNow();
      setLayout(nextLayout);
      setWorkspacePickerMode(null);
      setWorkspacePickerAnchorDocId('');
      const nextPath = `/document/${encodeURIComponent(nextLayout.primaryId)}`;
      if (currentLocation.split('?')[0] !== nextPath) navigate(nextPath);
    } catch (error) {
      toast({
        title: t('تعذر حفظ التعليقات قبل تغيير مساحة العمل', 'Could not save annotations before changing the workspace'),
        description: (error as Error).message,
        variant: 'destructive',
      });
    }
  };
  useEffect(() => {
    scheduleSessionSnapshotSave();
    return () => {
      if (sessionSaveTimer.current != null) {
        window.clearTimeout(sessionSaveTimer.current);
        sessionSaveTimer.current = null;
      }
    };
  }, [scheduleSessionSnapshotSave]);
  useEffect(() => {
    window.addEventListener('aew:workspace-view-persisted', scheduleSessionSnapshotSave);
    return () => window.removeEventListener('aew:workspace-view-persisted', scheduleSessionSnapshotSave);
  }, [scheduleSessionSnapshotSave]);
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') persistSessionSnapshotNow();
    };
    window.addEventListener('pagehide', persistSessionSnapshotNow);
    window.addEventListener('aew:flush-before-close', persistSessionSnapshotNow);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', persistSessionSnapshotNow);
      window.removeEventListener('aew:flush-before-close', persistSessionSnapshotNow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [persistSessionSnapshotNow]);
  useEffect(() => { writeJSON(WORKSPACE_FILE_DRAWER_SETTINGS_KEY, fileDrawerSettings); }, [fileDrawerSettings]);
  useEffect(() => { writeJSON(MAIN_TOOLBAR_KEY, mainToolbarItems); }, [mainToolbarItems]);
  useEffect(() => { writeJSON(READER_DRAWER_SETTINGS_KEY, readerDrawerSettings); }, [readerDrawerSettings]);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void Promise.all([listDocs(), listFolders()]).then(([docs, folders]) => {
        if (alive) {
          setLibraryDocs(docs);
          setLibraryFolders(folders);
          setLibraryDocsLoaded(true);
        }
      }).catch(() => { if (alive) setLibraryDocsLoaded(true); });
    };
    refresh();
    const unsubscribe = onLibraryChange(refresh);
    return () => { alive = false; unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!id || id === layout.primaryId) return;
    setLayout((current) => ({
      ...current,
      openIds: current.openIds.includes(id) ? current.openIds : [...current.openIds, id],
      primaryId: id, activePane: 'primary', maximizedPane: null,
      primaryViewSource: id === current.primaryId ? current.primaryViewSource : null,
    }));
  }, [id, layout.primaryId]);

  const docsById = useMemo(() => new Map(libraryDocs.map((doc) => [doc.id, doc])), [libraryDocs]);
  const hiddenFloatingPdfWindows = [...layout.floatingWindows]
    .filter((item) => item.hidden)
    .sort((a, b) => b.zIndex - a.zIndex);
  const hiddenFloatingPdfSignature = hiddenFloatingPdfWindows.map((item) => `${item.id}:${item.docId}`).join('|');
  useEffect(() => {
    if (layout.mode !== 'floating') return;
    const startedRequests: Array<{ key: string; controller: AbortController }> = [];
    for (const floatingWindow of hiddenFloatingPdfWindows) {
      const doc = docsById.get(floatingWindow.docId);
      if (!doc || doc.kind !== 'pdf' || doc.thumbnail || floatingPdfThumbnailFallbacksRef.current[doc.id]) continue;
      const requestKey = `${doc.id}:${doc.size}:${doc.updatedAt}`;
      if (floatingPdfThumbnailRequests.current.has(requestKey)) continue;
      const controller = new AbortController();
      floatingPdfThumbnailRequests.current.set(requestKey, controller);
      startedRequests.push({ key: requestKey, controller });
      void (async () => {
        try {
          const blob = await getBlob(doc.id);
          if (!blob || controller.signal.aborted) return;
          const lease = await acquirePdfDocument(doc.id, blob, controller.signal);
          try {
            const thumbnail = await renderPdfFirstPageThumbnail(lease.pdf);
            if (thumbnail && !controller.signal.aborted) {
              setFloatingPdfThumbnailFallbacks((current) => current[doc.id]
                ? current
                : { ...current, [doc.id]: thumbnail });
            }
          } finally {
            lease.release();
          }
        } catch (error) {
          if (!controller.signal.aborted) console.warn('Could not render the first-page preview for the floating PDF.', error);
        } finally {
          if (floatingPdfThumbnailRequests.current.get(requestKey) === controller) {
            floatingPdfThumbnailRequests.current.delete(requestKey);
          }
        }
      })();
    }
    return () => {
      for (const { key, controller } of startedRequests) {
        controller.abort();
        if (floatingPdfThumbnailRequests.current.get(key) === controller) {
          floatingPdfThumbnailRequests.current.delete(key);
        }
      }
    };
  }, [docsById, hiddenFloatingPdfSignature, layout.mode]);
  const pdfBubbles = useMemo(() => {
    if (layout.mode !== 'floating') return [];
    return hiddenFloatingPdfWindows.flatMap((floatingWindow) => {
      const doc = docsById.get(floatingWindow.docId);
      if (!doc || doc.kind !== 'pdf') return [];
      return [{
        id: `pdf:${floatingWindow.id}` as const,
        kind: 'pdf' as const,
        label: doc.title || t('ملف PDF مطوي', 'Collapsed PDF'),
        visible: true,
        onOpen: () => floatingBubbleActionsRef.current.restore(floatingWindow.id),
        onDismiss: () => floatingBubbleActionsRef.current.close(floatingWindow.id),
        thumbnail: doc.thumbnail || floatingPdfThumbnailFallbacks[doc.id] || null,
      }];
    });
  }, [docsById, floatingPdfThumbnailFallbacks, hiddenFloatingPdfSignature, layout.mode, t]);
  useFloatingBubbles(pdfBubbles);
  const sharedWhiteboardId = layout.secondaryId
    ? `workspace-whiteboard:${[layout.primaryId, layout.secondaryId].sort().map(encodeURIComponent).join(':')}`
    : undefined;
  const sharedWhiteboardDocuments = layout.secondaryId
    ? [...new Set([layout.primaryId, layout.secondaryId])].map((sharedDocId) => ({
      id: sharedDocId,
      pageCount: docsById.get(sharedDocId)?.pageCount ?? null,
    }))
    : [];
  const patchLayout = (patch: Partial<WorkspaceLayoutState>) => setLayout((current) => ({ ...current, ...patch }));
  const setSplitRatio = (ratio: number) => {
    patchLayout({ ratio });
    setSplitResizeRevision((revision) => revision + 1);
  };
  const persistPaneView = (docId: string, pane: WorkspacePaneViewScope) => {
    window.dispatchEvent(new CustomEvent('aew:workspace-persist-view', { detail: { docId, pane } }));
  };
  const swapSplitPanes = () => {
    if (!layout.secondaryId) return;
    const next = {
      ...swapWorkspacePanes(layout),
      floatingWindows: layout.floatingWindows,
      activeFloatingWindowId: layout.activeFloatingWindowId,
    };
    setLayout(next);
    navigate(`/document/${encodeURIComponent(next.primaryId)}`);
  };
  const toggleSplitOrientation = () => setLayout((current) => ({
    ...toggleWorkspaceSplitOrientation(current),
    floatingWindows: current.floatingWindows,
    activeFloatingWindowId: current.activeFloatingWindowId,
  }));
  const activateTab = (docId: string) => {
    if (layout.mode === 'floating') {
      if (docId === layout.primaryId) {
        setLayout((current) => ({ ...current, activePane: 'primary' }));
        return;
      }
      const matchingWindow = [...layout.floatingWindows]
        .filter((item) => item.docId === docId)
        .sort((a, b) => b.zIndex - a.zIndex)[0];
      if (matchingWindow) {
        if (matchingWindow.hidden) toggleFloatingWindowHidden(matchingWindow.id, false);
        focusFloatingWindow(matchingWindow.id);
        return;
      }
      if (libraryDocs.find((doc) => doc.id === docId)?.kind === 'pdf') beginPdfTiming('documentSwitch', docId);
      setLayout((current) => ({
        ...current, primaryId: docId, activePane: 'primary', maximizedPane: null, primaryViewSource: null,
      }));
      navigate(`/document/${encodeURIComponent(docId)}`);
      return;
    }
    const nextPrimary = layout.mode === 'single'
      ? docId
      : docId === layout.primaryId || docId === layout.secondaryId
        ? layout.primaryId
        : layout.activePane === 'secondary' && layout.secondaryId ? layout.primaryId : docId;
    if (layout.mode === 'single' && docId !== layout.primaryId && libraryDocs.find((doc) => doc.id === docId)?.kind === 'pdf') {
      beginPdfTiming('documentSwitch', docId);
    }
    setLayout((current) => {
      if (current.mode === 'single') return {
        ...current, primaryId: docId, activePane: 'primary',
        primaryViewSource: docId === current.primaryId ? current.primaryViewSource : null,
      };
      if (docId === current.primaryId) return { ...current, activePane: 'primary' };
      if (docId === current.secondaryId) return { ...current, activePane: 'secondary' };
      if (current.activePane === 'secondary' && current.secondaryId) return { ...current, secondaryId: docId, activePane: 'secondary' };
      return { ...current, primaryId: docId, activePane: 'primary' };
    });
    if (nextPrimary !== layout.primaryId) navigate(`/document/${encodeURIComponent(nextPrimary)}`);
  };
  const addDocument = (docId: string) => {
    if (!docId) return;
    if (layout.mode === 'floating') {
      if (docId !== layout.primaryId && libraryDocs.find((doc) => doc.id === docId)?.kind === 'pdf') {
        beginPdfTiming('documentSwitch', docId);
      }
      setLayout((current) => ({
        ...current,
        openIds: current.openIds.includes(docId) ? current.openIds : [...current.openIds, docId],
        primaryId: docId,
        activePane: 'primary',
        maximizedPane: null,
        primaryViewSource: null,
      }));
      navigate(`/document/${encodeURIComponent(docId)}`);
      return;
    }
    const nextPrimary = layout.mode === 'single' || (layout.secondaryId && layout.activePane === 'primary') ? docId : layout.primaryId;
    if (nextPrimary !== layout.primaryId && libraryDocs.find((doc) => doc.id === nextPrimary)?.kind === 'pdf') {
      beginPdfTiming('documentSwitch', nextPrimary);
    }
    setLayout((current) => {
      const openIds = current.openIds.includes(docId) ? current.openIds : [...current.openIds, docId];
      if (current.mode === 'single') return {
        ...current, openIds, primaryId: docId, activePane: 'primary',
        primaryViewSource: docId === current.primaryId ? current.primaryViewSource : null,
      };
      if (!current.secondaryId || current.activePane === 'secondary') return { ...current, openIds, secondaryId: docId, activePane: 'secondary' };
      return { ...current, openIds, primaryId: docId, activePane: 'primary' };
    });
    if (nextPrimary !== layout.primaryId) navigate(`/document/${encodeURIComponent(nextPrimary)}`);
  };
  const closeDocument = (docId: string) => {
    if (layout.primaryId === docId) persistPaneView(docId, 'primary');
    if (layout.secondaryId === docId) persistPaneView(docId, 'secondary');
    for (const floatingWindow of layout.floatingWindows) {
      if (floatingWindow.docId === docId) persistPaneView(docId, 'secondary');
    }
    const remaining = layout.openIds.filter((value) => value !== docId);
    if (!remaining.length) { setLayout(DEFAULT_WORKSPACE_LAYOUT('')); navigate('/'); return; }
    if (layout.mode === 'floating') {
      const floatingWindows = layout.floatingWindows.filter((item) => item.docId !== docId);
      const nextPrimaryId = docId === layout.primaryId ? remaining[0] : layout.primaryId;
      const nextActiveId = floatingWindows.some((item) => item.id === layout.activeFloatingWindowId)
        ? layout.activeFloatingWindowId
        : [...floatingWindows].sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null;
      setLayout((current) => syncFloatingWindowState({
        ...current,
        openIds: remaining,
        primaryId: nextPrimaryId,
        primaryViewSource: null,
      }, floatingWindows, nextActiveId));
      if (nextPrimaryId !== layout.primaryId) navigate(`/document/${encodeURIComponent(nextPrimaryId)}`);
      return;
    }
    let next = { ...layout, openIds: remaining, primaryViewSource: null };
    if (docId === layout.secondaryId) next = { ...next, secondaryId: null, activePane: 'primary', maximizedPane: null };
    if (docId === layout.primaryId) {
      if (layout.secondaryId && layout.secondaryId !== docId) {
        next = { ...next, primaryId: layout.secondaryId, secondaryId: null, mode: 'single', activePane: 'primary', maximizedPane: null };
      } else {
        const replacement = remaining[0];
        next = { ...next, primaryId: replacement, activePane: 'primary', secondaryId: null, maximizedPane: null };
      }
    }
    setLayout(next);
    if (next.primaryId !== layout.primaryId) navigate(`/document/${encodeURIComponent(next.primaryId)}`);
  };
  const closeOtherDocuments = async (keepDocId: string) => {
    try {
      await flushWorkspacePanes();
    } catch (error) {
      toast({
        title: t('تعذر حفظ التعليقات قبل إغلاق التبويبات الأخرى', 'Could not save annotations before closing other tabs'),
        description: (error as Error).message,
        variant: 'destructive',
      });
      return;
    }
    if (!layout.openIds.includes(keepDocId)) return;
    if (layout.mode === 'floating') {
      const floatingWindows = layout.floatingWindows.filter((item) => item.docId === keepDocId);
      const activeId = floatingWindows.some((item) => item.id === layout.activeFloatingWindowId)
        ? layout.activeFloatingWindowId
        : [...floatingWindows].sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null;
      setLayout((current) => syncFloatingWindowState({
        ...current,
        openIds: [keepDocId],
        primaryId: keepDocId,
        primaryViewSource: null,
      }, floatingWindows, activeId));
      setTabManagementMenuDocId(null);
      navigate(`/document/${encodeURIComponent(keepDocId)}`);
      return;
    }
    const sourcePane: WorkspacePane = layout.mode !== 'single' && layout.secondaryId === keepDocId ? 'secondary' : 'primary';
    setLayout((current) => current.openIds.includes(keepDocId) ? ({
      ...current,
      openIds: [keepDocId],
      primaryId: keepDocId,
      secondaryId: null,
      mode: 'single',
      activePane: 'primary',
      maximizedPane: null,
      primaryViewSource: sourcePane === 'secondary' ? 'secondary' : null,
    }) : current);
    setTabManagementMenuDocId(null);
    navigate(`/document/${encodeURIComponent(keepDocId)}`);
  };
  const closeTabFromManagement = async (docId: string) => {
    try {
      await flushWorkspacePanes();
    } catch (error) {
      toast({
        title: t('تعذر حفظ التعليقات قبل إغلاق الملف', 'Could not save annotations before closing the file'),
        description: (error as Error).message,
        variant: 'destructive',
      });
      return;
    }
    setTabManagementMenuDocId(null);
    closeDocument(docId);
  };
  const splitTabWithDocument = async (activeDocId: string, otherDocId: string) => {
    if (activeDocId === otherDocId) return;
    try {
      await flushWorkspacePanes();
    } catch (error) {
      toast({
        title: t('تعذر حفظ التعليقات قبل تقسيم الشاشة', 'Could not save annotations before splitting the screen'),
        description: (error as Error).message,
        variant: 'destructive',
      });
      return;
    }
    setLayout((current) => {
      if (!current.openIds.includes(activeDocId) || !current.openIds.includes(otherDocId)) return current;
      return {
        ...current,
        primaryId: activeDocId,
        secondaryId: otherDocId,
        mode: 'split',
        activePane: 'primary',
        maximizedPane: null,
        primaryViewSource: null,
      };
    });
    setTabManagementMenuDocId(null);
    setTabDocumentChooser(null);
    navigate(`/document/${encodeURIComponent(activeDocId)}`);
  };
  const floatTabWithDocument = async (floatingDocId: string, mainDocId: string) => {
    if (!layout.openIds.includes(mainDocId)) return;
    await openFloatingWindow(floatingDocId);
    setTabManagementMenuDocId(null);
    setTabDocumentChooser(null);
  };
  const closePane = (pane: WorkspacePane) => {
    const next = {
      ...closeDuplicatePdfPane(layout, pane),
      floatingWindows: layout.floatingWindows,
      activeFloatingWindowId: layout.activeFloatingWindowId,
    };
    if (next !== layout) {
      if (next.primaryViewSource) persistPaneView(layout.primaryId, next.primaryViewSource);
      setLayout(next);
      return;
    }
    const docId = pane === 'primary' ? layout.primaryId : layout.secondaryId;
    if (docId) closeDocument(docId);
  };
  const endSplitKeepingActivePane = async () => {
    if (!layout.secondaryId) return;
    const keepPane: WorkspacePane = layout.ratio <= 0.06
      ? 'secondary'
      : layout.ratio >= 0.94
        ? 'primary'
        : layout.activePane === 'secondary' ? 'secondary' : 'primary';
    const keepDocId = keepPane === 'secondary' ? layout.secondaryId : layout.primaryId;
    const closeDocId = keepPane === 'secondary' ? layout.primaryId : layout.secondaryId;
    if (!keepDocId || !closeDocId) return;
    try {
      await flushWorkspacePanes();
    } catch (error) {
      toast({
        title: t('تعذر حفظ التعليقات قبل إنهاء التقسيم', 'Could not save annotations before ending split view'),
        description: (error as Error).message,
        variant: 'destructive',
      });
      return;
    }
    persistPaneView(layout.primaryId, 'primary');
    persistPaneView(layout.secondaryId, 'secondary');
    setSharedWhiteboardPane(null);
    setLayout((current) => {
      if (current.primaryId !== layout.primaryId || current.secondaryId !== layout.secondaryId) return current;
      return {
        ...current,
        openIds: closeDocId === keepDocId
          ? current.openIds
          : current.openIds.filter((docId) => docId !== closeDocId),
        primaryId: keepDocId,
        secondaryId: null,
        mode: 'single',
        activePane: 'primary',
        maximizedPane: null,
        primaryViewSource: keepPane === 'secondary' ? 'secondary' : null,
      };
    });
    navigate(`/document/${encodeURIComponent(keepDocId)}`);
  };
  const paneFocus = (pane: WorkspacePane) => { if (layout.activePane !== pane) patchLayout({ activePane: pane }); };
  const handleSharedWhiteboardChange = useCallback((pane: WorkspacePane, open: boolean) => {
    if (layout.mode === 'single') return;
    if (open) {
      setLayout((current) => current.activePane === pane ? current : { ...current, activePane: pane });
      setOpenDocumentsDrawer(false);
      setLibraryFileDrag(null);
    }
    setSharedWhiteboardPane(open ? pane : null);
  }, [layout.mode]);
  const registerScrollContainer = (pane: WorkspacePane, node: HTMLDivElement | null) => {
    if (node) scrollContainers.current.set(pane, node);
    else scrollContainers.current.delete(pane);
  };
  const syncPaneScroll = (sourcePane: WorkspacePane, source: HTMLDivElement) => {
    if (!layout.syncScroll || (layout.mode !== 'split' && layout.mode !== 'compare') || syncGuard.current) return;
    const target = scrollContainers.current.get(sourcePane === 'primary' ? 'secondary' : 'primary');
    if (!target) return;
    const sourceMax = Math.max(1, source.scrollHeight - source.clientHeight);
    const targetMax = Math.max(0, target.scrollHeight - target.clientHeight);
    const progress = source.scrollTop / sourceMax;
    syncGuard.current = true;
    target.scrollTop = progress * targetMax;
    requestAnimationFrame(() => { syncGuard.current = false; });
  };
  const reportNativeScrollAnchor = useCallback((
    sourcePane: WorkspacePane,
    sourceDocId: string,
    anchorPage: number,
    anchorOffset: number,
  ) => {
    const guard = nativeScrollSyncGuard.current;
    if (guard && guard.pane === sourcePane && guard.docId === sourceDocId && performance.now() < guard.until) return;
    if (!layout.syncScroll || (layout.mode !== 'split' && layout.mode !== 'compare')
      || !layout.secondaryId || sourcePane !== layout.activePane) return;
    const targetPane: WorkspacePane = sourcePane === 'primary' ? 'secondary' : 'primary';
    const targetDocId = targetPane === 'primary' ? layout.primaryId : layout.secondaryId;
    if (!targetDocId) return;
    nativeScrollSyncGuard.current = { pane: targetPane, docId: targetDocId, until: performance.now() + 700 };
    setNativeScrollSyncRequest({
      targetPane,
      targetDocId,
      anchorPage: Math.max(1, Math.floor(anchorPage)),
      anchorOffset: Math.max(0, Math.min(1, anchorOffset)),
      revision: ++nativeScrollSyncRevision.current,
    });
  }, [layout.activePane, layout.mode, layout.primaryId, layout.secondaryId, layout.syncScroll]);
  const requestPaneZoomSync = useCallback((targetPane: WorkspacePane, zoom: number) => {
    const targetDocId = targetPane === 'primary' ? layout.primaryId : layout.secondaryId;
    if (!targetDocId) return;
    pendingSyncedZooms.current[targetPane] = zoom;
    setZoomSyncRequest({ targetPane, targetDocId, zoom, revision: ++zoomSyncRevision.current });
  }, [layout.primaryId, layout.secondaryId]);
  const reportPaneZoom = useCallback((sourcePane: WorkspacePane, zoom: number) => {
    paneZooms.current[sourcePane] = zoom;
    const expected = pendingSyncedZooms.current[sourcePane];
    if (expected !== undefined && Math.abs(expected - zoom) < 0.005) {
      delete pendingSyncedZooms.current[sourcePane];
      setZoomSyncRequest((current) => current?.targetPane === sourcePane
        && current.targetDocId === (sourcePane === 'primary' ? layout.primaryId : layout.secondaryId)
        && Math.abs(current.zoom - zoom) < 0.005 ? null : current);
      return;
    }
    if (expected !== undefined) delete pendingSyncedZooms.current[sourcePane];
    if (
      !layout.syncZoom
      || (layout.mode !== 'split' && layout.mode !== 'compare')
      || !layout.secondaryId
      || sourcePane !== layout.activePane
    ) return;
    const targetPane: WorkspacePane = sourcePane === 'primary' ? 'secondary' : 'primary';
    const targetZoom = paneZooms.current[targetPane];
    if (targetZoom !== undefined && Math.abs(targetZoom - zoom) < 0.005) return;
    requestPaneZoomSync(targetPane, zoom);
  }, [layout.activePane, layout.mode, layout.primaryId, layout.secondaryId, layout.syncZoom, requestPaneZoomSync]);
  useEffect(() => {
    if (
      !layout.syncZoom
      || (layout.mode !== 'split' && layout.mode !== 'compare')
      || !layout.secondaryId
    ) return;
    const frame = requestAnimationFrame(() => {
      const sourcePane = layout.activePane === 'secondary' ? 'secondary' : 'primary';
      const sourceZoom = paneZooms.current[sourcePane];
      if (sourceZoom === undefined) return;
      requestPaneZoomSync(sourcePane === 'primary' ? 'secondary' : 'primary', sourceZoom);
    });
    return () => cancelAnimationFrame(frame);
  }, [layout.activePane, layout.mode, layout.primaryId, layout.secondaryId, layout.syncZoom, requestPaneZoomSync]);
  const targetForFileDrop = (x: number, y: number) => {
    if (isPointerOverFileDrawer(x, y)) return null;
    const canvas = bodyRef.current?.getBoundingClientRect();
    if (!canvas) return null;
    const rectFor = (selector: string) => bodyRef.current?.querySelector<HTMLElement>(selector)?.getBoundingClientRect() ?? null;
    const topFloatingWindow = [...layout.floatingWindows]
      .filter((item) => !item.hidden)
      .sort((a, b) => b.zIndex - a.zIndex)[0];
    return resolveWorkspaceFileDropTarget({
      mode: layout.mode,
      x, y, canvas,
      floating: topFloatingWindow
        ? floatingWindowRefs.current.get(topFloatingWindow.id)?.getBoundingClientRect() ?? null
        : null,
      primaryPane: rectFor('[data-testid="workspace-pane-primary"]'),
      secondaryPane: rectFor('[data-testid="workspace-pane-secondary"]'),
      floatingVisible: layout.mode === 'floating' && !!topFloatingWindow,
    });
  };
  const isPointerOverFileDrawer = (x: number, y: number) => {
    const drawers = Array.from(document.querySelectorAll<HTMLElement>(
      '[data-testid="workspace-open-documents-drawer"], [data-testid="files-sidebar"]',
    )).filter((drawer) => drawer.getAttribute('aria-hidden') !== 'true');
    const rects: WorkspaceFileRect[] = drawers.map((drawer) => {
      const rect = drawer.getBoundingClientRect();
      return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
    });
    return isWorkspaceFileDrawerDrop(x, y, rects);
  };
  const handleLibraryFileDrag = (docId: string, x: number, y: number, phase: 'move' | 'drop' | 'cancel') => {
    if (phase === 'cancel') {
      setLibraryFileDrag(null);
      return;
    }
    const target = targetForFileDrop(x, y);
    if (!target) {
      if (phase === 'move') setLibraryFileDrag(null);
      if (phase === 'drop') {
        setLibraryFileDrag(null);
        if (isPointerOverFileDrawer(x, y)) return;
        setOpenDocumentsDrawer(false);
        window.dispatchEvent(new Event('aew:close-library-files'));
      }
      return;
    }
    if (phase === 'move') {
      setLibraryFileDrag({ id: docId, x, y, target });
      return;
    }
    if (target === 'floating') {
      setLibraryFileDrag(null);
      setOpenDocumentsDrawer(false);
      window.dispatchEvent(new Event('aew:close-library-files'));
      const targetWindow = [...layout.floatingWindows]
        .filter((item) => !item.hidden)
        .sort((a, b) => b.zIndex - a.zIndex)[0];
      if (!targetWindow || targetWindow.docId === docId) return;
      if (docsById.get(docId)?.kind !== 'pdf') {
        toast({ title: t('النوافذ العائمة تدعم ملفات PDF فقط.', 'Floating windows support PDF files only.') });
        return;
      }
      persistPaneView(targetWindow.docId, 'secondary');
      setLayout((current) => {
        const currentWindow = current.floatingWindows.find((item) => item.id === targetWindow.id);
        if (!currentWindow) return current;
        const floatingWindows = focusFloatingPdfWindow(
          updateFloatingPdfWindow(current.floatingWindows, targetWindow.id, { docId, hidden: false }),
          targetWindow.id,
        );
        const openIds = current.openIds.includes(docId) ? current.openIds : [...current.openIds, docId];
        return syncFloatingWindowState({ ...current, openIds }, floatingWindows, targetWindow.id);
      });
      return;
    }
    const samePdfAlreadyOpen = libraryDocs.some((doc) => doc.id === docId && doc.kind === 'pdf')
      && (layout.primaryId === docId || layout.secondaryId === docId
        || layout.floatingWindows.some((item) => item.docId === docId));
    if (samePdfAlreadyOpen && layout.mode === 'single') persistPaneView(docId, 'primary');
    let next: WorkspaceLayoutState = {
      ...applyWorkspaceFileDrop(
        layout, target, docId, getComputedStyle(document.documentElement).direction === 'rtl', samePdfAlreadyOpen,
      ),
      floatingWindows: layout.floatingWindows,
      activeFloatingWindowId: layout.activeFloatingWindowId,
    };
    setLibraryFileDrag(null);
    if (next === layout) {
      setOpenDocumentsDrawer(false);
      window.dispatchEvent(new Event('aew:close-library-files'));
      return;
    }
    if (next.primaryId === docId && next.secondaryId === docId) {
      const baseKey = viewKey(docId);
      const sourceKey = layout.primaryViewSource
        ? workspaceViewStorageKey(baseKey, layout.primaryViewSource)
        : baseKey;
      const primaryKey = workspaceViewStorageKey(baseKey, 'primary');
      if (sourceKey !== primaryKey) {
        const savedView = localStorage.getItem(sourceKey);
        if (savedView !== null) localStorage.setItem(primaryKey, savedView);
      }
      next = { ...next, primaryViewSource: null };
    } else {
      next = { ...next, primaryViewSource: null };
    }
    setLayout(next);
    setOpenDocumentsDrawer(false);
    window.dispatchEvent(new Event('aew:close-library-files'));
    if (next.primaryId !== layout.primaryId) navigate(`/document/${encodeURIComponent(next.primaryId)}`);
  };
  const beginOpenDocumentDrag = (docId: string, event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    suppressOpenDocumentClick.current = false;
    event.stopPropagation();
    const drag: WorkspaceFileCardPointerDrag = {
      docId, pointerId: event.pointerId, pointerType: event.pointerType,
      x: event.clientX, y: event.clientY, lastY: event.clientY,
      moved: false, drawerClosed: false, touchArmed: event.pointerType !== 'touch',
      holdTimer: null, phase: 'pending',
    };
    openDocumentPointerDrag.current = drag;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Continue with pointer events when capture is unavailable.
    }
    if (event.pointerType === 'touch') {
      drag.holdTimer = window.setTimeout(() => {
        if (openDocumentPointerDrag.current === drag && drag.phase === 'pending') drag.touchArmed = true;
      }, WORKSPACE_FILE_CARD_TOUCH_HOLD_MS);
    }
  };
  const moveOpenDocumentDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = openDocumentPointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (drag.phase === 'scrolling') {
      const list = event.currentTarget.closest<HTMLElement>('[data-testid="workspace-open-documents-list"]');
      if (list) list.scrollTop -= event.clientY - drag.lastY;
      drag.lastY = event.clientY;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (drag.phase === 'cancelled') {
      event.stopPropagation();
      return;
    }
    if (drag.phase === 'pending' && drag.pointerType === 'touch' && !drag.touchArmed) {
      event.stopPropagation();
      const intent = classifyWorkspaceFileCardTouchMove(dx, dy);
      if (intent === 'pending') return;
      if (drag.holdTimer !== null) window.clearTimeout(drag.holdTimer);
      drag.holdTimer = null;
      if (intent === 'scroll') {
        drag.phase = 'scrolling';
        drag.lastY = event.clientY;
        const list = event.currentTarget.closest<HTMLElement>('[data-testid="workspace-open-documents-list"]');
        if (list) list.scrollTop -= dy;
        suppressOpenDocumentClick.current = true;
      } else {
        drag.phase = 'cancelled';
        suppressOpenDocumentClick.current = true;
      }
      event.preventDefault();
      return;
    }
    if (drag.phase === 'pending' && Math.hypot(dx, dy) >= WORKSPACE_FILE_CARD_DRAG_THRESHOLD_PX) {
      if (drag.holdTimer !== null) window.clearTimeout(drag.holdTimer);
      drag.holdTimer = null;
      drag.phase = 'dragging';
      drag.moved = true;
    }
    if (drag.phase !== 'dragging') {
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const drawer = event.currentTarget.closest<HTMLElement>('[data-testid="workspace-open-documents-drawer"]');
    if (shouldCloseWorkspaceFileDrawerOnDragOut(
      event.clientX,
      event.clientY,
      drawer?.getBoundingClientRect(),
      drag.drawerClosed,
    )) {
      drag.drawerClosed = true;
      setOpenDocumentsDrawer(false);
    }
    handleLibraryFileDrag(drag.docId, event.clientX, event.clientY, 'move');
  };
  const finishOpenDocumentDrag = (event: ReactPointerEvent<HTMLElement>, cancelled = false) => {
    const drag = openDocumentPointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    if (drag.holdTimer !== null) window.clearTimeout(drag.holdTimer);
    if (drag.phase === 'dragging' && drag.moved) {
      event.preventDefault();
      handleLibraryFileDrag(drag.docId, event.clientX, event.clientY, cancelled ? 'cancel' : 'drop');
      suppressOpenDocumentClick.current = true;
    } else if (drag.phase === 'scrolling' || drag.phase === 'cancelled') {
      suppressOpenDocumentClick.current = true;
    }
    openDocumentPointerDrag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const activateDrawerAction = useCallback((edge: WorkspaceFileDrawerEdge) => {
    const action: WorkspaceFileDrawerAction = workspaceFileDrawerActionForEdge(fileDrawerSettings, edge);
    if (action === 'none') return;
    if (action === 'library') {
      setOpenDocumentsDrawer(false);
      window.dispatchEvent(new CustomEvent('aew:toggle-library-files', { detail: { edge } }));
      return;
    }
    if (action === 'open-documents') {
      window.dispatchEvent(new Event('aew:close-library-files'));
      if (openDocumentsDrawer && openDocumentsDrawerEdge === edge) {
        setOpenDocumentsDrawer(false);
        return;
      }
      setOpenDocumentsDrawerEdge(edge);
      setOpenDocumentsDrawer(true);
      return;
    }
    remote.invokeAction(action);
  }, [fileDrawerSettings, openDocumentsDrawer, openDocumentsDrawerEdge, remote]);
  const beginEdgeGesture = useCallback((
    edge: WorkspaceFileDrawerEdge,
    event: ReactPointerEvent<HTMLElement>,
    handle: boolean,
  ) => {
    if (event.pointerType === 'pen' || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if (!handle && androidEdgeGestures && event.pointerType === 'touch') {
      const bounds = event.currentTarget.getBoundingClientRect();
      // The full configured gold strip is the touch target. Do not silently
      // narrow it with a second Android-only width setting.
      if (!isWithinWorkspaceEdgeSwipeZone(edge, event.clientX, bounds.left, bounds.right, bounds.width)) return;
    }
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Workspace-level pointer handlers continue tracking if capture is unavailable.
    }
    edgeGesture.current = { edge, pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false, handle, pointerType: event.pointerType };
  }, [androidEdgeGestures, fileDrawerSettings]);
  const moveEdgeGesture = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const active = edgeGesture.current;
    if (!active || active.pointerId !== event.pointerId || active.moved) return;
    const dx = event.clientX - active.x;
    const dy = event.clientY - active.y;
    const touchEnhancement = androidEdgeGestures && active.pointerType === 'touch';
    const tuning = workspaceEdgeSwipeTuning(fileDrawerSettings, touchEnhancement);
    if (!isInwardEdgeSwipe(active.edge, dx, dy, tuning.triggerDistance, tuning.horizontalDominance)) return;
    event.preventDefault();
    event.stopPropagation();
    active.moved = true;
    suppressHandleClick.current = active.handle;
    activateDrawerAction(active.edge);
  }, [activateDrawerAction, androidEdgeGestures, fileDrawerSettings]);
  const endEdgeGesture = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const active = edgeGesture.current;
    if (active?.pointerId !== event.pointerId) return;
    edgeGesture.current = null;
    if (!active.handle || active.moved) event.preventDefault();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (suppressHandleClick.current) window.setTimeout(() => { suppressHandleClick.current = false; }, 0);
  }, []);
  const onEdgeHandleClick = useCallback((edge: WorkspaceFileDrawerEdge) => {
    if (suppressHandleClick.current) { suppressHandleClick.current = false; return; }
    activateDrawerAction(edge);
  }, [activateDrawerAction]);
  const getEdgeActionLabel = (action: WorkspaceFileDrawerAction) => {
    if (action === 'library') return t('فتح ملفات المكتبة', 'Open library files');
    if (action === 'open-documents') return t('فتح الملفات المفتوحة', 'Open open documents');
    const shortcut = ACTIONS.find((entry) => entry.id === action);
    return shortcut ? t(shortcut.ar, shortcut.en) : t('تنفيذ اختصار الحافة', 'Run edge shortcut');
  };

  const splitRef = useRef<HTMLDivElement>(null);
  const primarySplitPaneRef = useRef<HTMLDivElement>(null);
  const secondarySplitPaneRef = useRef<HTMLDivElement>(null);
  const primarySplitContentRef = useRef<HTMLDivElement>(null);
  const secondarySplitContentRef = useRef<HTMLDivElement>(null);
  const dividerTrackRef = useRef<HTMLDivElement>(null);
  const dividerPointerCaptureTargetRef = useRef<HTMLElement | null>(null);
  const dividerPointerIdRef = useRef<number | null>(null);
  const dividerFrameRef = useRef(0);
  const dividerHoldReleaseFramesRef = useRef<number[]>([]);
  const dividerLatestAxisRef = useRef<number | null>(null);
  const dividerStartAxisRef = useRef<number | null>(null);
  const dividerRatioRef = useRef(layout.ratio);
  const dividerSuppressClickUntilRef = useRef(0);
  const dividerGeometryRef = useRef<{
    orientation: WorkspaceLayoutState['orientation'];
    direction: 'ltr' | 'rtl';
    axisStart: number;
    axisLength: number;
    dividerSize: number;
  } | null>(null);
  const dividerWindowListenersRef = useRef<{
    move: (event: PointerEvent) => void;
    end: (event: PointerEvent) => void;
    cancel: (event: PointerEvent) => void;
  } | null>(null);
  const dividerDragMoved = useRef(false);
  const dividerDragOffset = useRef(0);
  const dividerStartedOnButtonRef = useRef<HTMLButtonElement | null>(null);
  const lockSplitPaneContent = (
    pane: HTMLDivElement | null,
    content: HTMLDivElement | null,
    orientation: WorkspaceLayoutState['orientation'],
    anchor: 'start' | 'end',
  ) => {
    if (!pane || !content) return;
    if ((orientation === 'vertical' ? pane.clientWidth : pane.clientHeight) <= 1) return;
    content.style.position = 'absolute';
    if (orientation === 'vertical') {
      content.style.top = '0';
      content.style.bottom = '0';
      content.style.width = `${pane.clientWidth}px`;
      content.style.height = 'auto';
      content.style.left = anchor === 'start' ? '0' : 'auto';
      content.style.right = anchor === 'end' ? '0' : 'auto';
    } else {
      content.style.left = '0';
      content.style.right = '0';
      content.style.height = `${pane.clientHeight}px`;
      content.style.width = 'auto';
      content.style.top = anchor === 'start' ? '0' : 'auto';
      content.style.bottom = anchor === 'end' ? '0' : 'auto';
    }
  };
  const unlockSplitPaneContent = () => {
    for (const content of [primarySplitContentRef.current, secondarySplitContentRef.current]) {
      if (!content) continue;
      for (const property of ['position', 'top', 'right', 'bottom', 'left', 'width', 'height']) {
        content.style.removeProperty(property);
      }
    }
  };
  const cancelDividerHoldRelease = () => {
    for (const frame of dividerHoldReleaseFramesRef.current) cancelAnimationFrame(frame);
    dividerHoldReleaseFramesRef.current = [];
  };
  const scheduleDividerHoldRelease = () => {
    cancelDividerHoldRelease();
    const firstFrame = requestAnimationFrame(() => {
      const secondFrame = requestAnimationFrame(() => {
        dividerHoldReleaseFramesRef.current = [];
        if (dividerPointerIdRef.current === null) {
          setAppInteractionRenderHold('split-divider-resize', false);
        }
      });
      dividerHoldReleaseFramesRef.current = [secondFrame];
    });
    dividerHoldReleaseFramesRef.current = [firstFrame];
  };
  const applyDividerPointerAxis = (pointerAxis: number) => {
    const geometry = dividerGeometryRef.current;
    if (!geometry || !Number.isFinite(pointerAxis)) return dividerRatioRef.current;
    const axisRatio = (pointerAxis - dividerDragOffset.current - geometry.axisStart - geometry.dividerSize / 2)
      / Math.max(geometry.axisLength - geometry.dividerSize, 1);
    const ratio = splitRatioFromPointer(axisRatio, geometry.orientation, geometry.direction);
    dividerRatioRef.current = ratio;
    if (primarySplitPaneRef.current) {
      primarySplitPaneRef.current.style.flex = `0 0 calc(${ratio * 100}% - ${ratio * 6}px)`;
    }
    if (secondarySplitPaneRef.current) {
      const secondaryRatio = 1 - ratio;
      secondarySplitPaneRef.current.style.flex = `0 0 calc(${secondaryRatio * 100}% - ${secondaryRatio * 6}px)`;
    }
    return ratio;
  };
  const endDividerDrag = (event: PointerEvent, reason: 'pointerup' | 'pointercancel') => {
    const pointerId = dividerPointerIdRef.current;
    if (pointerId === null || event.pointerId !== pointerId) return;
    if (dividerFrameRef.current) {
      cancelAnimationFrame(dividerFrameRef.current);
      dividerFrameRef.current = 0;
    }
    const pointerEvent = event as PointerEvent;
    const orientation = dividerGeometryRef.current?.orientation ?? layout.orientation;
    const eventAxis = orientation === 'vertical' ? pointerEvent.clientX : pointerEvent.clientY;
    const finalAxis = splitDividerEndAxis(reason, eventAxis, dividerLatestAxisRef.current);
    if (finalAxis !== null && (dividerDragMoved.current || finalAxis !== dividerStartAxisRef.current)) {
      dividerDragMoved.current = true;
      applyDividerPointerAxis(finalAxis);
    }
    unlockSplitPaneContent();
    dividerPointerIdRef.current = null;
    dividerDrag.current = false;
    setDraggingDivider(false);
    const moved = dividerDragMoved.current;
    const startedOnButton = dividerStartedOnButtonRef.current;
    if (moved && startedOnButton && (event.target as Element).closest('button') === startedOnButton) {
      dividerSuppressClickUntilRef.current = performance.now() + 300;
    }
    dividerStartedOnButtonRef.current = null;
    dividerDragMoved.current = false;
    dividerDragOffset.current = 0;
    dividerLatestAxisRef.current = null;
    dividerStartAxisRef.current = null;
    dividerGeometryRef.current = null;
    const listeners = dividerWindowListenersRef.current;
    if (listeners) {
      window.removeEventListener('pointermove', listeners.move, true);
      window.removeEventListener('pointerup', listeners.end, true);
      window.removeEventListener('pointercancel', listeners.cancel, true);
      dividerWindowListenersRef.current = null;
    }
    try {
      if (dividerPointerCaptureTargetRef.current?.hasPointerCapture(pointerId)) {
        dividerPointerCaptureTargetRef.current.releasePointerCapture(pointerId);
      }
    } catch { /* Pointer capture may already be lost; the window listeners still ended the drag. */ }
    dividerPointerCaptureTargetRef.current = null;
    if (moved && layout.secondaryId) {
      setLayout((current) => ({ ...current, ratio: dividerRatioRef.current }));
      setSplitResizeRevision((revision) => revision + 1);
      scheduleDividerHoldRelease();
    } else {
      setAppInteractionRenderHold('split-divider-resize', false);
    }
  };
  const moveDivider = (event: PointerEvent) => {
    if (!dividerDrag.current || event.pointerId !== dividerPointerIdRef.current) return;
    event.preventDefault();
    const geometry = dividerGeometryRef.current;
    if (!geometry) return;
    const pointerAxis = geometry.orientation === 'vertical' ? event.clientX : event.clientY;
    dividerLatestAxisRef.current = pointerAxis;
    if (dividerStartAxisRef.current !== null && pointerAxis !== dividerStartAxisRef.current) {
      dividerDragMoved.current = true;
    }
    if (dividerFrameRef.current) return;
    dividerFrameRef.current = requestAnimationFrame(() => {
      dividerFrameRef.current = 0;
      if (!dividerDrag.current || dividerPointerIdRef.current !== event.pointerId) return;
      const latestAxis = dividerLatestAxisRef.current;
      if (latestAxis !== null) applyDividerPointerAxis(latestAxis);
    });
  };
  const startDividerDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dividerPointerIdRef.current !== null || (event.pointerType === 'mouse' && event.button !== 0)) return;
    cancelDividerHoldRelease();
    const startedOnButton = (event.target as Element).closest('button') as HTMLButtonElement | null;
    dividerStartedOnButtonRef.current = startedOnButton;
    if (!startedOnButton) event.preventDefault();
    const splitRect = splitRef.current?.getBoundingClientRect();
    const dividerRect = dividerTrackRef.current?.getBoundingClientRect();
    const direction = splitRef.current ? getComputedStyle(splitRef.current).direction as 'ltr' | 'rtl' : 'ltr';
    const primaryAtRight = layout.orientation === 'vertical' && direction === 'rtl';
    lockSplitPaneContent(
      primarySplitPaneRef.current,
      primarySplitContentRef.current,
      layout.orientation,
      primaryAtRight ? 'end' : 'start',
    );
    lockSplitPaneContent(
      secondarySplitPaneRef.current,
      secondarySplitContentRef.current,
      layout.orientation,
      primaryAtRight ? 'start' : 'end',
    );
    const axisStart = layout.orientation === 'vertical' ? splitRect?.left : splitRect?.top;
    const axisLength = layout.orientation === 'vertical' ? splitRect?.width : splitRect?.height;
    const dividerSize = layout.orientation === 'vertical' ? dividerRect?.width : dividerRect?.height;
    if (axisStart !== undefined && axisLength !== undefined) {
      dividerGeometryRef.current = {
        orientation: layout.orientation,
        direction,
        axisStart,
        axisLength,
        dividerSize: dividerSize ?? 6,
      };
    }
    if (dividerRect) {
      const trackCenter = layout.orientation === 'vertical'
        ? dividerRect.left + dividerRect.width / 2
        : dividerRect.top + dividerRect.height / 2;
      dividerDragOffset.current = (layout.orientation === 'vertical' ? event.clientX : event.clientY) - trackCenter;
    }
    const startAxis = layout.orientation === 'vertical' ? event.clientX : event.clientY;
    dividerLatestAxisRef.current = startAxis;
    dividerStartAxisRef.current = startAxis;
    dividerRatioRef.current = layout.ratio;
    dividerPointerIdRef.current = event.pointerId;
    dividerDrag.current = true;
    dividerDragMoved.current = false;
    setAppInteractionRenderHold('split-divider-resize', true);
    setDraggingDivider(true);
    const pointerId = event.pointerId;
    const moveListener = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId === pointerId) moveDivider(pointerEvent);
    };
    const endListener = (pointerEvent: PointerEvent) => endDividerDrag(pointerEvent, 'pointerup');
    const cancelListener = (pointerEvent: PointerEvent) => endDividerDrag(pointerEvent, 'pointercancel');
    dividerWindowListenersRef.current = { move: moveListener, end: endListener, cancel: cancelListener };
    window.addEventListener('pointermove', moveListener, { capture: true, passive: false });
    window.addEventListener('pointerup', endListener, true);
    window.addEventListener('pointercancel', cancelListener, true);
    if (!startedOnButton) {
      dividerPointerCaptureTargetRef.current = event.currentTarget;
      try { event.currentTarget.setPointerCapture(pointerId); } catch { /* Window listeners keep web and touch drags alive without capture. */ }
    }
  };
  useEffect(() => () => {
    const listeners = dividerWindowListenersRef.current;
    if (listeners) {
      window.removeEventListener('pointermove', listeners.move, true);
      window.removeEventListener('pointerup', listeners.end, true);
      window.removeEventListener('pointercancel', listeners.cancel, true);
    }
    dividerWindowListenersRef.current = null;
    dividerPointerIdRef.current = null;
    dividerPointerCaptureTargetRef.current = null;
    cancelDividerHoldRelease();
    if (dividerFrameRef.current) cancelAnimationFrame(dividerFrameRef.current);
    dividerFrameRef.current = 0;
    dividerLatestAxisRef.current = null;
    dividerStartAxisRef.current = null;
    dividerGeometryRef.current = null;
    dividerDrag.current = false;
    unlockSplitPaneContent();
    setAppInteractionRenderHold('split-divider-resize', false);
  }, []);
  const handleDividerKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const direction = splitRef.current ? getComputedStyle(splitRef.current).direction as 'ltr' | 'rtl' : 'ltr';
    const step = event.shiftKey ? 0.1 : 0.02;
    let nextRatio: number | null = null;
    if (event.key === 'Home') nextRatio = 0;
    else if (event.key === 'End') nextRatio = 1;
    else if (layout.orientation === 'vertical' && event.key === 'ArrowLeft') {
      nextRatio = layout.ratio + (direction === 'rtl' ? -step : step);
    } else if (layout.orientation === 'vertical' && event.key === 'ArrowRight') {
      nextRatio = layout.ratio + (direction === 'rtl' ? step : -step);
    } else if (layout.orientation === 'horizontal' && event.key === 'ArrowUp') nextRatio = layout.ratio - step;
    else if (layout.orientation === 'horizontal' && event.key === 'ArrowDown') nextRatio = layout.ratio + step;
    if (nextRatio === null) return;
    event.preventDefault();
    patchLayout({ ratio: Math.max(0, Math.min(1, nextRatio)) });
    if (layout.secondaryId) setSplitResizeRevision((revision) => revision + 1);
  };
  const startFloatingDrag = (windowId: string, event: ReactPointerEvent<HTMLDivElement>) => {
    const window = layout.floatingWindows.find((item) => item.id === windowId);
    if (!window || window.pinned || event.button !== 0 || (event.target as HTMLElement).closest('button,input')) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    focusFloatingWindow(windowId);
    floatingPreview.current = null;
    floatingDragOrigin.current = { id: windowId, x: window.x, y: window.y, startX: event.clientX, startY: event.clientY };
    setDraggingFloatingId(windowId);
  };
  const moveFloatingDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const start = floatingDragOrigin.current;
    if (!start) return;
    const window = layout.floatingWindows.find((item) => item.id === start.id);
    if (!window) return;
    const box = bodyRef.current?.getBoundingClientRect();
    if (!box) return;
    const x = Math.max(0, Math.min(box.width - window.width, start.x + event.clientX - start.startX));
    const y = Math.max(0, Math.min(box.height - window.height, start.y + event.clientY - start.startY));
    floatingPreview.current = { id: start.id, geometry: { ...window, x, y } };
    const floating = floatingWindowRefs.current.get(start.id);
    if (floating) {
      floating.style.left = `${x}px`;
      floating.style.top = `${y}px`;
    }
  };
  const startFloatingResize = (
    windowId: string,
    corner: 'left' | 'right',
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    const window = layout.floatingWindows.find((item) => item.id === windowId);
    if (!window || window.pinned) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    focusFloatingWindow(windowId);
    floatingPreview.current = null;
    floatingResizeOrigin.current = {
      id: windowId, corner, x: event.clientX, y: event.clientY,
      windowX: window.x, windowY: window.y, width: window.width, height: window.height,
    };
  };
  const moveFloatingResize = (event: ReactPointerEvent<HTMLElement>) => {
    const start = floatingResizeOrigin.current;
    if (!start) return;
    const window = layout.floatingWindows.find((item) => item.id === start.id);
    if (!window) return;
    const box = bodyRef.current?.getBoundingClientRect();
    if (!box) return;
    const next = resizeFloatingWindowFromCorner(
      {
        ...window,
        x: start.windowX,
        y: start.windowY,
        width: start.width,
        height: start.height,
      },
      { width: box.width, height: box.height },
      start.corner,
      event.clientX - start.x,
      event.clientY - start.y,
    );
    floatingPreview.current = { id: start.id, geometry: { ...window, ...next } };
    const floating = floatingWindowRefs.current.get(start.id);
    if (floating) {
      floating.style.left = `${next.x}px`;
      floating.style.top = `${next.y}px`;
      floating.style.width = `${next.width}px`;
      floating.style.height = `${next.height}px`;
    }
  };
  const finishFloatingGesture = () => {
    const preview = floatingPreview.current;
    const resized = !!preview && (
      Math.abs(preview.geometry.width - (layout.floatingWindows.find((item) => item.id === preview.id)?.width ?? preview.geometry.width)) > 1
      || Math.abs(preview.geometry.height - (layout.floatingWindows.find((item) => item.id === preview.id)?.height ?? preview.geometry.height)) > 1
    );
    if (preview) setLayout((current) => syncFloatingWindowState(
      current,
      updateFloatingPdfWindow(current.floatingWindows, preview.id, {
        x: preview.geometry.x, y: preview.geometry.y,
        width: preview.geometry.width, height: preview.geometry.height,
      }),
      preview.id,
    ));
    if (resized && preview) {
      setFloatingFitRevisions((current) => ({ ...current, [preview.id]: (current[preview.id] ?? 0) + 1 }));
    }
    floatingPreview.current = null;
    floatingDragOrigin.current = null;
    floatingResizeOrigin.current = null;
    setDraggingFloatingId(null);
  };
  const resizeFloatingBy = (windowId: string, factor: number) => {
    const window = layout.floatingWindows.find((item) => item.id === windowId);
    if (!window || window.pinned || fullscreenFloatingId === windowId) return;
    const box = bodyRef.current?.getBoundingClientRect();
    if (!box) return;
    const next = scaleFloatingWindow(window, { width: box.width, height: box.height }, factor);
    if (next.width === window.width && next.height === window.height
      && next.x === window.x && next.y === window.y) return;
    setLayout((current) => syncFloatingWindowState(
      current,
      updateFloatingPdfWindow(current.floatingWindows, windowId, next),
      windowId,
    ));
    setFloatingFitRevisions((current) => ({ ...current, [windowId]: (current[windowId] ?? 0) + 1 }));
  };

  const visibleFloatingWindows = layout.floatingWindows.filter((item) => !item.hidden);
  const floatingMainToolbarOwnerId = visibleFloatingWindows.find((item) => item.id === layout.activeFloatingWindowId)?.id
    ?? [...visibleFloatingWindows].sort((a, b) => b.zIndex - a.zIndex)[0]?.id
    ?? null;
  const renderPane = (
    docId: string | null,
    pane: WorkspacePane,
    floatingWindow?: FloatingPdfWindowState,
  ) => {
  if (!docId) return <div key={pane} data-testid={`workspace-empty-${pane}`} className="flex h-full min-h-0 flex-col items-center justify-center gap-3 bg-background p-5 text-center text-sm text-muted-foreground">
      <FileText className="size-8 opacity-50" />
      <p>{t('اختر ملف PDF لإضافته إلى مساحة العمل.', 'Choose a PDF to add to this workspace.')}</p>
      <select aria-label={t('اختيار ملف PDF', 'Choose a PDF')} data-testid={`select-empty-pane-${pane}`} defaultValue="" onChange={(event) => addDocument(event.target.value)} className="h-9 max-w-full rounded-lg border border-border bg-background px-2 text-sm">
        <option value="">{t('اختيار ملف…', 'Choose a file…')}</option>
        {libraryDocs.filter((doc) => !layout.openIds.includes(doc.id)).map((doc) => <option key={doc.id} value={doc.id}>{doc.title}</option>)}
      </select>
    </div>;
    const isFloatingWindow = !!floatingWindow;
    const instanceId = isFloatingWindow ? `floating:${floatingWindow.id}` : pane;
    const isSharedWhiteboardPane = !isFloatingWindow && sharedWhiteboardPane === pane;
    const isDuplicatedSplitView = (layout.mode === 'split' || layout.mode === 'compare')
      && !!layout.secondaryId && layout.primaryId === layout.secondaryId;
    const viewStateScope: WorkspacePaneViewScope | null = floatingWindow
      ? `floating:${floatingWindow.id}`
      : isDuplicatedSplitView
      ? pane
      : pane === 'primary' ? layout.primaryViewSource ?? null : null;
    const reloadFromSecondary = pane === 'primary' && layout.primaryViewSource === 'secondary';
    const paneKey = `${instanceId}-${docId}${reloadFromSecondary ? '-from-secondary' : ''}`;
    const nativeViewportZIndex = isFloatingWindow
      ? Math.min(999, (floatingWindow.pinned ? 500 : 40) + floatingWindow.zIndex)
      : pane === 'secondary' ? 1 : 0;
    const nativeViewportLayoutRevision = [
      layout.mode,
      layout.ratio,
      layout.orientation,
      layout.maximizedPane ?? '',
      isFullscreen ? 'fullscreen' : 'windowed',
      splitResizeRevision,
      floatingWindow ? `${floatingWindow.x},${floatingWindow.y},${floatingWindow.width},${floatingWindow.height},${floatingWindow.hidden}` : '',
      layout.floatingWindows.map((item) => `${item.id}:${item.zIndex}:${item.hidden}`).join('|'),
      isSharedWhiteboardPane ? 'shared-board' : '',
    ].join(':');
    const hiddenFloatingWindows = layout.floatingWindows.some((item) => item.hidden);
    const floatingMainToolbarOwner = layout.mode === 'floating' && (
      isFloatingWindow
        ? floatingWindow.id === floatingMainToolbarOwnerId
        : floatingMainToolbarOwnerId === null
    );
    return <div key={paneKey} data-testid={`workspace-pane-${instanceId}`}
      data-workspace-board-overlay={isSharedWhiteboardPane ? 'true' : undefined}
      className={cn('h-full min-h-0 min-w-0 overflow-hidden', isSharedWhiteboardPane ? 'fixed inset-0 z-[50] bg-background' : 'relative')}
      onPointerDownCapture={() => isFloatingWindow ? focusFloatingWindow(floatingWindow.id) : paneFocus(pane)}>
      <Workspace key={paneKey} docId={docId} embedded
        nativeViewportId={paneKey}
        nativeViewportZIndex={nativeViewportZIndex}
        nativeViewportLayoutRevision={nativeViewportLayoutRevision}
        shortcutOwner={isFloatingWindow
          ? layout.activeFloatingWindowId === floatingWindow.id
          : layout.activePane === pane}
        pane={pane}
        fullscreenModeMenu={workspaceOpenModeMenu}
        fullscreenBackOffset={layout.mode === 'floating' && hiddenFloatingWindows && pane === 'primary'}
        hideBottomQuickInputMode={layout.mode === 'split' || layout.mode === 'compare'}
        splitResizeRevision={splitResizeRevision}
        splitPaneShare={layout.mode === 'split' || layout.mode === 'compare'
          ? pane === 'primary' ? layout.ratio : 1 - layout.ratio
          : 1}
        splitFitMode={(layout.mode === 'split' || layout.mode === 'compare') && layout.orientation === 'horizontal' ? 'page' : 'width'}
        splitDividerDragging={draggingDivider && (layout.mode === 'split' || layout.mode === 'compare')}
        onRegisterFlush={(targetPane, flush) => registerPaneFlush(targetPane, flush, isFloatingWindow ? instanceId : undefined)}
        viewStateScope={viewStateScope}
        isFullscreen={isFullscreen}
        toolbarPortalHost={floatingToolbarHost}
        toolbarPortalEnabled={layout.mode !== 'single' && (!isFloatingWindow || layout.activeFloatingWindowId === floatingWindow.id)}
        mainToolbarPortalHost={sharedFloatingMainToolbarHost}
        mainToolbarPortalEnabled={floatingMainToolbarOwner}
        hideMainToolbarInline={layout.mode === 'floating'}
        androidReaderPreference={androidEdgeGestures ? androidNativeReaderPreference : undefined}
        androidReaderSwitchBusy={androidNativeReaderSwitchBusy}
        onAndroidReaderToggle={canSwitchAndroidReader ? switchAndroidReader : undefined}
        sharedPaneLayout={!isFloatingWindow && (layout.mode === 'split' || layout.mode === 'compare')}
        edgeHandleAvoidance={{
          left: !isSharedWhiteboardPane && fileDrawerSettings.mode === 'handle' && fileDrawerSettings.leftAction !== 'none',
          right: !isSharedWhiteboardPane && fileDrawerSettings.mode === 'handle' && fileDrawerSettings.rightAction !== 'none',
        }}
        onWorkspaceWhiteboardChange={isFloatingWindow ? undefined : handleSharedWhiteboardChange}
        sharedWhiteboardId={!isFloatingWindow && (layout.mode === 'split' || layout.mode === 'compare') ? sharedWhiteboardId : undefined}
        sharedWhiteboardDocuments={!isFloatingWindow && (layout.mode === 'split' || layout.mode === 'compare') ? sharedWhiteboardDocuments : []}
        hidePinnedFullscreenExit={(layout.mode === 'floating' && hiddenFloatingWindows && pane === 'primary') || !!workspacePickerMode}
        preserveZoomOnResize={layout.mode !== 'single'}
        fitOnResizeRevision={floatingWindow
          ? floatingFitRevisions[floatingWindow.id] ?? 0
          : (layout.mode === 'split' || layout.mode === 'compare')
            ? (layout.orientation === 'vertical' ? 1 : 2)
            : 0}
        zoomSyncEnabled={layout.syncZoom}
        zoomSyncRequest={zoomSyncRequest}
        nativeScrollSyncRequest={nativeScrollSyncRequest}
        onZoomChange={reportPaneZoom}
        onNativeScrollAnchor={isFloatingWindow ? undefined : reportNativeScrollAnchor}
        onPrimaryPdfSurfaceInteract={pane === 'primary' ? collapseFloatingWindowsFromPrimaryPdf : undefined}
        onLibraryFileDrag={handleLibraryFileDrag} isLibraryFileDragActive={!!libraryFileDrag}
        mainToolbarItems={mainToolbarItems} onMainToolbarItemsChange={setMainToolbarItems}
        readerDrawerSettings={readerDrawerSettings} onReaderDrawerSettingsChange={setReaderDrawerSettings}
        onOpenScientificLibrary={openScientificLibrary}
        onScrollContainer={isFloatingWindow ? undefined : registerScrollContainer}
        onSyncScroll={isFloatingWindow ? undefined : syncPaneScroll} />
      {!isFloatingWindow && layout.mode !== 'single' && !isFullscreen && !sharedWhiteboardPane && (
        <div className="theme-chrome absolute end-2 top-[4.5rem] z-40 flex items-center gap-1 rounded-lg border border-border/70 bg-[hsl(221_46%_7%/0.86)] p-1 shadow-md backdrop-blur-sm">
          <span className="px-1 text-[10px] text-muted-foreground">{pane === 'primary' ? t('أساسي', 'Primary') : t('ثانوي', 'Secondary')}</span>
          <button type="button" data-testid={`button-maximize-${pane}`} aria-label={layout.maximizedPane === pane ? t('استعادة التقسيم', 'Restore split') : t('تكبير اللوحة مؤقتًا', 'Maximize pane temporarily')} onClick={() => patchLayout({ maximizedPane: layout.maximizedPane === pane ? null : pane })} className="grid size-7 place-items-center rounded-md hover:bg-secondary">
            {layout.maximizedPane === pane ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
          <button type="button" data-testid={`button-close-pane-${pane}`} aria-label={t('إغلاق هذه اللوحة', 'Close this pane')} onClick={() => closePane(pane)} className="grid size-7 place-items-center rounded-md hover:bg-secondary"><X className="size-3.5" /></button>
        </div>
      )}
    </div>;
  };
  const closeSecondary = () => { if (layout.secondaryId) closePane('secondary'); };
  const mainTabId = layout.mode === 'single' || layout.activePane === 'primary' ? layout.primaryId : (layout.secondaryId ?? layout.primaryId);
  const workspaceTabsRef = useRef<HTMLDivElement | null>(null);
  const beginWorkspaceTabPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element
      ? event.target.closest<HTMLElement>('[role="tab"][data-workspace-tab-id]')
      : null;
    const docId = target?.dataset.workspaceTabId;
    if (!docId || !isWorkspaceTabTapContact(event)) {
      workspaceTabPointer.current = null;
      return;
    }
    workspaceTabPointer.current = {
      docId,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startedAt: event.timeStamp,
      moved: false,
    };
  };
  const moveWorkspaceTabPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pointer = workspaceTabPointer.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 12) {
      pointer.moved = true;
      lastWorkspaceTabTap.current = null;
    }
  };
  const finishWorkspaceTabPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pointer = workspaceTabPointer.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;
    workspaceTabPointer.current = null;
    const elapsedMs = event.timeStamp - pointer.startedAt;
    if (pointer.moved || !isWorkspaceTabTap({
      startX: pointer.x,
      startY: pointer.y,
      endX: event.clientX,
      endY: event.clientY,
      elapsedMs,
    })) {
      lastWorkspaceTabTap.current = null;
      return;
    }
    const previous = lastWorkspaceTabTap.current;
    if (isSecondWorkspaceTabTap({
      docId: pointer.docId,
      selectedDocId: mainTabId,
      previousDocId: previous?.docId ?? null,
      elapsedMs: previous ? event.timeStamp - previous.at : -1,
    }) && tabManagementMenuDocId !== pointer.docId) {
      setTabManagementMenuDocId(pointer.docId);
      lastWorkspaceTabTap.current = null;
      return;
    }
    lastWorkspaceTabTap.current = { docId: pointer.docId, at: event.timeStamp };
  };
  const cancelWorkspaceTabPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (workspaceTabPointer.current?.pointerId !== event.pointerId) return;
    workspaceTabPointer.current = null;
    lastWorkspaceTabTap.current = null;
  };
  useEffect(() => {
    const selectedTab = workspaceTabsRef.current?.querySelector<HTMLElement>(`[data-testid="workspace-tab-${mainTabId}"]`);
    selectedTab?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [mainTabId]);

  const workspaceOpenModeMenu = (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <button type="button" data-testid="button-workspace-open-mode-menu"
              aria-label={t('اختيار طريقة فتح ملف من المكتبة', 'Choose how to open a library file')}
              className="grid size-10 shrink-0 touch-manipulation place-items-center rounded-md border border-border/80 text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Layers aria-hidden="true" className="size-[18px]" />
            </button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">{t('اختيار طريقة فتح ملف من المكتبة', 'Choose how to open a library file')}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" side="bottom" sideOffset={6} className="theme-chrome z-[100] w-64 border-border/80 bg-[hsl(220_38%_10%)] text-foreground">
        <DropdownMenuLabel className="text-xs">{t('اختر طريقة العرض ثم اختر ملفًا من المكتبة', 'Choose a view mode, then select a library file')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem data-testid="workspace-open-mode-new-file" onSelect={() => setAddChooserOpen(true)} className="min-h-11 gap-2.5">
          <Plus aria-hidden="true" className="size-4" /><span>{t('ملف جديد', 'New file')}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem data-testid="workspace-open-mode-single" onSelect={() => beginWorkspaceLibraryPick('single')} className="min-h-11 gap-2.5">
          <FilePlus2 aria-hidden="true" className="size-4" /><span>{t('ملف واحد', 'Single file')}</span>
        </DropdownMenuItem>
        <DropdownMenuItem data-testid="workspace-open-mode-split" onSelect={() => beginWorkspaceLibraryPick('split')} className="min-h-11 gap-2.5">
          <PanelLeft aria-hidden="true" className="size-4" /><span>{t('تقسيم الشاشة', 'Split screen')}</span>
        </DropdownMenuItem>
        <DropdownMenuItem data-testid="workspace-open-mode-floating" onSelect={() => beginWorkspaceLibraryPick('floating')} className="min-h-11 gap-2.5">
          <PictureInPicture2 aria-hidden="true" className="size-4" /><span>{t('نافذة عائمة', 'Floating window')}</span>
        </DropdownMenuItem>
        <DropdownMenuItem data-testid="workspace-open-mode-compare" onSelect={() => beginWorkspaceLibraryPick('compare')} className="min-h-11 gap-2.5">
          <ArrowLeftRight aria-hidden="true" className="size-4" /><span>{t('مقارنة الملفات', 'Compare files')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const showWorkspaceFullscreenToggle = !workspacePickerMode
    && !(layout.mode === 'floating' && layout.floatingWindows.some((item) => item.hidden) && layout.activePane === 'primary');
  const activeWorkspaceDocumentId = layout.mode === 'floating' && layout.activeFloatingWindowId
    ? layout.floatingWindows.find((item) => item.id === layout.activeFloatingWindowId)?.docId ?? layout.primaryId
    : layout.activePane === 'secondary' && layout.secondaryId
      ? layout.secondaryId
      : layout.primaryId;
  const canSwitchAndroidReader = androidEdgeGestures
    && docsById.get(activeWorkspaceDocumentId)?.kind === 'pdf';
  const workspaceFullscreenToggle = (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" data-testid="button-workspace-fullscreen-toggle"
          aria-label={t('ملء شاشة مساحة العمل', 'Fullscreen workspace')}
          aria-pressed={isFullscreen}
          onClick={() => window.dispatchEvent(new Event('aew:toggle-workspace-fullscreen'))}
          className="theme-chrome grid size-10 shrink-0 touch-manipulation place-items-center rounded-md border border-border/80 text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {isFullscreen ? <Minimize2 aria-hidden="true" className="size-4" /> : <Maximize2 aria-hidden="true" className="size-4" />}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{isFullscreen ? t('الخروج من ملء الشاشة', 'Exit fullscreen') : t('ملء شاشة مساحة العمل', 'Fullscreen workspace')}</TooltipContent>
    </Tooltip>
  );

  return <div className="flex h-[100dvh] min-h-0 flex-col bg-background" data-testid="multi-pdf-workspace" data-workspace-mode={layout.mode} data-fullscreen={isFullscreen ? 'true' : 'false'}>
    <MagnifierLens />
    <StealthClock active={isFullscreen} />
    <ExamClock />
    {!isFullscreen && <header className="theme-chrome z-50 flex h-10 shrink-0 items-center gap-1.5 border-b border-border/90 bg-[hsl(221_46%_7%)] px-2 sm:px-2.5">
      <button type="button" data-testid="button-workspace-back-library" onClick={() => { void returnToLibrary(); }}
        aria-label={t('العودة إلى المكتبة', 'Back to library')} title={t('العودة إلى المكتبة', 'Back to library')}
        className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground">
        <ArrowLeft className="size-4 rtl:rotate-180" />
      </button>
      {canSwitchAndroidReader && <button type="button" data-testid="button-switch-android-pdf-reader"
        onClick={() => { void switchAndroidReader(); }}
        disabled={androidNativeReaderSwitchBusy}
        aria-label={androidNativeReaderPreference === 'native' ? t('العارض القديم', 'Legacy PDF reader') : t('العارض الأصلي', 'Native PDF reader')}
        title={androidNativeReaderPreference === 'native' ? t('العارض القديم', 'Legacy PDF reader') : t('العارض الأصلي', 'Native PDF reader')}
        className="inline-flex h-8 min-w-8 shrink-0 touch-manipulation items-center gap-1 rounded-md border border-border/80 px-2 text-[10px] text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50">
        {androidNativeReaderSwitchBusy ? <Loader2 aria-hidden="true" className="size-3.5 animate-spin" /> : <FileText aria-hidden="true" className="size-3.5" />}
        <span>{androidNativeReaderPreference === 'native' ? t('العارض القديم', 'Old reader') : t('العارض الأصلي', 'Native reader')}</span>
      </button>}
      {showCircuitLabShortcut && (
        <div data-testid="workspace-circuit-lab-shortcut" className="inline-flex h-10 shrink-0 items-center rounded-md border border-primary/30 bg-primary/10">
          <button type="button" data-testid="button-workspace-open-circuit-simulator"
            onClick={async () => {
              try {
                await flushWorkspacePanes();
                navigate(`/circuit-simulator?from=${encodeURIComponent(currentLocation)}`);
              } catch (error) {
                toast({
                  title: t('تعذر حفظ التعليقات قبل الانتقال', 'Could not save annotations before leaving'),
                  description: (error as Error).message,
                  variant: 'destructive',
                });
              }
            }}
            aria-label={t('فتح مختبر الدوائر الكهربائية', 'Open the circuit lab')}
            title={t('فتح مختبر الدوائر الكهربائية', 'Open the circuit lab')}
            className="inline-flex h-10 min-h-10 shrink-0 items-center gap-1.5 rounded-s-md px-2 text-[10px] font-medium text-foreground hover:bg-primary/15 sm:text-xs">
            <Zap className="size-4" />
            <span>{t('مختبر الدوائر', 'Circuit lab')}</span>
          </button>
          <button type="button" data-testid="button-close-workspace-circuit-shortcut"
            onClick={dismissCircuitLabShortcut}
            aria-label={t('إغلاق اختصار مختبر الدوائر', 'Close circuit lab shortcut')}
            title={t('إغلاق الاختصار', 'Close shortcut')}
            className="grid size-8 shrink-0 touch-manipulation place-items-center rounded-e-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="size-3.5" />
          </button>
        </div>
      )}
      <div ref={workspaceTabsRef} className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain touch-pan-x scrollbar-none" role="tablist" aria-label={t('ملفات مساحة العمل', 'Workspace documents')} data-testid="workspace-tabs"
        onPointerDownCapture={beginWorkspaceTabPointer}
        onPointerMoveCapture={moveWorkspaceTabPointer}
        onPointerUpCapture={finishWorkspaceTabPointer}
        onPointerCancelCapture={cancelWorkspaceTabPointer}
        onWheel={(event) => {
          if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
          const direction = getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1;
          event.currentTarget.scrollBy({ left: event.deltaY * direction, behavior: 'auto' });
        }}>
        {layout.openIds.map((docId) => {
          const doc = docsById.get(docId);
          const selected = docId === mainTabId;
          const title = doc?.title ?? docId;
          return <div key={docId} role="presentation" data-selected={selected ? 'true' : 'false'} className={cn('aew-motion-document-tab workspace-tab-card group flex h-10 shrink-0 items-center rounded-md border', selected ? 'border-[hsl(var(--gold)/0.85)] bg-[hsl(var(--petrol)/0.34)] shadow-[inset_0_-3px_0_hsl(var(--gold))]' : 'border-transparent hover:border-border/70 hover:bg-secondary/60')}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" role="tab" aria-selected={selected} aria-label={`${t('فتح المستند', 'Open document')}: ${title}`} data-testid={`workspace-tab-${docId}`} data-workspace-tab-id={docId} onClick={() => activateTab(docId)} className={cn('flex min-h-10 min-w-0 max-w-[clamp(6rem,11vw,10rem)] touch-manipulation items-center gap-1.5 truncate px-2 text-xs', selected ? 'font-semibold text-foreground' : 'text-muted-foreground group-hover:text-foreground')}>
                  {doc?.thumbnail
                    ? <img src={doc.thumbnail} alt="" loading="lazy" decoding="async" draggable={false} className="h-7 w-5 shrink-0 rounded-sm border border-border/60 object-cover object-top" />
                    : <span aria-hidden="true" className="grid h-7 w-5 shrink-0 place-items-center rounded-sm bg-primary/10 text-[6px] font-bold text-primary">{doc?.kind === 'pptx' ? 'PPTX' : doc?.kind === 'note' ? 'TXT' : 'PDF'}</span>}
                  <span className="min-w-0 truncate">{title}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{title}</TooltipContent>
            </Tooltip>
             {layout.openIds.length > 1 && <Tooltip>
               <TooltipTrigger asChild>
                 <button type="button" data-testid={`workspace-tab-close-${docId}`} aria-label={`${t('إغلاق', 'Close')} ${title}`} onClick={() => closeDocument(docId)} className="me-0.5 grid size-8 shrink-0 touch-manipulation place-items-center rounded text-muted-foreground hover:bg-destructive/15 hover:text-destructive focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"><X className="size-3" /></button>
               </TooltipTrigger>
               <TooltipContent side="bottom">{`${t('إغلاق', 'Close')} ${title}`}</TooltipContent>
             </Tooltip>}
            {selected && <DropdownMenu open={tabManagementMenuDocId === docId} onOpenChange={(open) => setTabManagementMenuDocId(open ? docId : null)}>
              <DropdownMenuTrigger asChild>
                <button type="button" data-testid={`workspace-tab-manage-${docId}`}
                  aria-label={t(`إدارة التبويبات للملف ${title}`, `Manage tabs for ${title}`)}
                  title={t('إدارة التبويبات', 'Manage tabs')}
                  className="me-0.5 grid size-10 shrink-0 touch-manipulation place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <MoreVertical className="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="bottom" className="theme-chrome w-64 border-border/80 bg-[hsl(220_38%_10%)] text-foreground">
                <DropdownMenuLabel className="text-xs">{t('إدارة التبويبات', 'Tab management')}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={layout.openIds.length < 2} onSelect={() => { void closeOtherDocuments(docId); }}
                  className="min-h-11 whitespace-normal">{t('الاحتفاظ بهذا الملف وإغلاق الباقي', 'Keep this file and close the others')}</DropdownMenuItem>
                <DropdownMenuItem disabled={layout.openIds.length < 2} onSelect={() => setTabDocumentChooser({ action: 'split', activeDocId: docId })}
                  className="min-h-11 whitespace-normal">{t('تقسيم الشاشة مع ملف آخر', 'Split screen with another file')}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => { setTabManagementMenuDocId(null); void openFloatingWindow(docId); }}
                  className="min-h-11 whitespace-normal">{t('فتح هذا الملف كنافذة عائمة', 'Open this file as a floating window')}</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => { void closeTabFromManagement(docId); }}
                  className="min-h-11 text-destructive focus:bg-destructive/10 focus:text-destructive">{t('إغلاق هذا الملف', 'Close this file')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>}
          </div>;
        })}
        <button type="button" data-testid="button-workspace-tab-add" onClick={() => setAddChooserOpen(true)}
          aria-label={t('ملف جديد: ملاحظة أو من المكتبة أو من الجهاز', 'New file: note, library or device')}
          title={t('فتح ملف آخر', 'Open another file')}
          className="grid size-10 shrink-0 touch-manipulation place-items-center rounded-md border border-dashed border-border/80 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))]">
          <Plus aria-hidden="true" className="size-4" />
        </button>
      </div>
      <div role="group" aria-label={t('خيارات عرض مساحة العمل', 'Workspace view options')} className="flex shrink-0 items-center gap-1">
        {workspaceOpenModeMenu}
        {layout.floatingWindows.filter((item) => item.hidden).map((item) => (
          <button key={item.id} type="button" data-testid={`button-restore-floating-window-${item.id}`}
            aria-label={t(`استعادة ${docsById.get(item.docId)?.title ?? 'الملف العائم'}`, `Restore ${docsById.get(item.docId)?.title ?? 'floating PDF'}`)}
            title={t(`استعادة ${docsById.get(item.docId)?.title ?? 'الملف العائم'}`, `Restore ${docsById.get(item.docId)?.title ?? 'floating PDF'}`)}
            onClick={() => toggleFloatingWindowHidden(item.id, false)}
            className="flex h-8 max-w-28 shrink-0 items-center gap-1 rounded-lg border border-border/70 px-2 text-[10px] hover:bg-secondary">
            <PictureInPicture2 className="size-3.5 shrink-0" />
            <span className="truncate">{docsById.get(item.docId)?.title ?? t('استعادة', 'Restore')}</span>
          </button>
        ))}
        {showWorkspaceFullscreenToggle && workspaceFullscreenToggle}
      </div>
      {(layout.mode === 'split' || layout.mode === 'compare') && <>
        <select aria-label={t('اتجاه التقسيم', 'Split orientation')} data-testid="select-split-orientation" value={layout.orientation} onChange={(event) => patchLayout({ orientation: event.target.value as WorkspaceLayoutState['orientation'] })} className="h-7 max-w-24 rounded-md border border-border/80 bg-background px-1 sm:max-w-none sm:px-1.5 text-[11px] sm:text-xs">
          <option value="vertical">{t('جنبًا لجنب', 'Side by side')}</option><option value="horizontal">{t('فوق وتحت', 'Top and bottom')}</option>
        </select>
        <div className="hidden items-center gap-0.5 lg:flex" role="group" aria-label={t('نسبة التقسيم', 'Split ratio')}>
          <button type="button" data-testid="split-ratio-25" onClick={() => setSplitRatio(0.25)} className="h-7 rounded-md px-1.5 text-[10px] hover:bg-secondary">1/4</button>
          <button type="button" data-testid="split-ratio-33" onClick={() => setSplitRatio(1 / 3)} className="h-7 rounded-md px-1.5 text-[10px] hover:bg-secondary">1/3</button>
          <button type="button" data-testid="split-ratio-50" onClick={() => setSplitRatio(0.5)} className="h-7 rounded-md px-1.5 text-[10px] hover:bg-secondary">50/50</button>
        </div>
        <input aria-label={t('نسبة تقسيم مخصصة', 'Custom split ratio')} data-testid="input-split-ratio" type="range" min="0" max="100" value={Math.round(layout.ratio * 100)} onChange={(event) => patchLayout({ ratio: Number(event.target.value) / 100 })} onPointerUp={() => setSplitResizeRevision((revision) => revision + 1)} onKeyUp={() => setSplitResizeRevision((revision) => revision + 1)} className="hidden w-16 accent-[hsl(var(--gold))] xl:block" />
         {layout.secondaryId && <button type="button" data-testid="button-swap-panes" aria-label={t('تبديل الملفين ومكانيهما', 'Swap documents and positions')} onClick={swapSplitPanes}
           className="grid size-8 place-items-center rounded-lg hover:bg-secondary"><ArrowLeftRight className="size-4" /></button>}
        <label className="hidden items-center gap-1 text-[10px] text-muted-foreground xl:flex"><input type="checkbox" checked={layout.syncScroll} onChange={(event) => patchLayout({ syncScroll: event.target.checked })} data-testid="checkbox-sync-scroll" className="accent-[hsl(var(--gold))]" />{t('مزامنة', 'Sync')}</label>
        {layout.secondaryId && <button type="button" data-testid="button-sync-zoom" aria-pressed={layout.syncZoom}
          aria-label={layout.syncZoom ? t('إيقاف قفل التكبير بين اللوحتين', 'Turn off zoom lock between panes') : t('قفل التكبير بين اللوحتين', 'Lock zoom between panes')}
          title={layout.syncZoom ? t('التكبير متزامن بين اللوحتين', 'Zoom is linked between panes') : t('مزامنة تكبير اختيارية', 'Optional zoom synchronization')}
          onClick={() => {
            if (layout.syncZoom) {
              pendingSyncedZooms.current = {};
              setZoomSyncRequest(null);
            }
            patchLayout({ syncZoom: !layout.syncZoom });
          }}
          className={cn('grid size-8 shrink-0 place-items-center rounded-lg border border-transparent hover:bg-secondary',
            layout.syncZoom && 'border-[hsl(var(--gold)/.55)] bg-[hsl(var(--gold)/.12)] text-[hsl(var(--gold))]')}>
          {layout.syncZoom ? <Lock className="size-4" /> : <Unlock className="size-4" />}
        </button>}
      </>}
    </header>}
    <Dialog open={tabDocumentChooser !== null} onOpenChange={(open) => { if (!open) setTabDocumentChooser(null); }}>
      <DialogContent className="theme-chrome w-[min(28rem,calc(100vw-2rem))] max-h-[80dvh] overflow-y-auto border-border bg-[hsl(220_38%_10%)] text-foreground">
        <DialogHeader>
          <DialogTitle>{tabDocumentChooser?.action === 'float'
            ? t('اختر الملف الذي سيبقى في مساحة العمل', 'Choose the file to keep in the workspace')
            : t('اختر الملف الذي سيظهر بجانب الملف الحالي', 'Choose the file to show beside the current document')}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-1.5">
          {layout.openIds.filter((docId) => docId !== tabDocumentChooser?.activeDocId).map((docId) => (
            <button key={docId} type="button" data-testid={`workspace-tab-${tabDocumentChooser?.action}-with-${docId}`}
              onClick={() => {
                const chooser = tabDocumentChooser;
                if (!chooser) return;
                if (chooser.action === 'float') void floatTabWithDocument(chooser.activeDocId, docId);
                else void splitTabWithDocument(chooser.activeDocId, docId);
              }}
              className="flex min-h-12 w-full touch-manipulation items-center gap-3 rounded-lg border border-border/60 px-3 text-start text-sm transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <FileText className="size-4 shrink-0 text-[hsl(var(--petrol))]" />
              <span className="min-w-0 flex-1 truncate">{docsById.get(docId)?.title ?? docId}</span>
            </button>
          ))}
          {layout.openIds.filter((docId) => docId !== tabDocumentChooser?.activeDocId).length === 0
            && <p className="px-2 py-4 text-center text-sm text-muted-foreground">{tabDocumentChooser?.action === 'float'
              ? t('افتح ملفًا آخر أولًا لتبقى مساحة العمل خلف النافذة العائمة.', 'Open another file first to keep a workspace behind the floating window.')
              : t('افتح ملفًا آخر أولًا لتقسيم الشاشة.', 'Open another file before splitting the screen.')}</p>}
        </div>
      </DialogContent>
    </Dialog>
    <WorkspaceAddChooser open={addChooserOpen} onOpenChange={setAddChooserOpen}
      onOpenFromLibrary={() => beginWorkspaceLibraryPick('single')} onOpenDocument={openNewDocumentAsTab} />
    {workspacePickerMode && <WorkspaceLibraryPicker
      open
      onOpenChange={(open) => {
        if (!open) {
          setWorkspacePickerMode(null);
          setWorkspacePickerAnchorDocId('');
        }
      }}
      mode={workspacePickerMode}
      anchorDocId={workspacePickerAnchorDocId}
      documents={libraryDocs}
      folders={libraryFolders}
      loading={!libraryDocsLoaded}
      onSelect={selectWorkspaceLibraryDocument}
    />}
    <div
      ref={bodyRef}
      onPointerMove={(event) => {
        if (edgeGesture.current?.pointerId === event.pointerId) {
          moveEdgeGesture(event);
          if (edgeGesture.current?.moved) return;
        }
        moveFloatingDrag(event);
        moveFloatingResize(event);
      }}
      onPointerUp={(event) => {
        if (edgeGesture.current?.pointerId === event.pointerId) endEdgeGesture(event);
        finishFloatingGesture();
      }}
      onPointerCancel={(event) => {
        if (edgeGesture.current?.pointerId === event.pointerId) endEdgeGesture(event);
        finishFloatingGesture();
      }}
      className="relative min-h-0 flex-1 overflow-hidden"
    >
      <WorkspaceEdgeZones
        enabled={!sharedWhiteboardPane}
        mode={fileDrawerSettings.mode}
        leftAction={fileDrawerSettings.leftAction}
        rightAction={fileDrawerSettings.rightAction}
        leftLabel={getEdgeActionLabel(fileDrawerSettings.leftAction)}
        rightLabel={getEdgeActionLabel(fileDrawerSettings.rightAction)}
        handleLengthPercent={fileDrawerSettings.handleLengthPercent}
        settings={edgeZoneSettings}
        android={androidEdgeGestures}
        onBegin={beginEdgeGesture}
        onMove={moveEdgeGesture}
        onEnd={endEdgeGesture}
        onHandleClick={onEdgeHandleClick}
      />
      <div ref={setSharedFloatingMainToolbarHost} data-testid="workspace-shared-floating-main-toolbar-host"
        className="pointer-events-none absolute inset-x-0 top-0 z-[900]" />
      {!sharedWhiteboardPane && isFullscreen && layout.mode === 'floating'
        && layout.floatingWindows.some((item) => item.hidden) && (
          <div data-testid="fullscreen-floating-actions" className="pointer-events-auto absolute right-3 top-3 z-[90] flex max-w-[80%] items-center gap-2 overflow-x-auto">
            {layout.floatingWindows.filter((item) => item.hidden).map((item) => (
              <button key={item.id} type="button" data-testid={`button-fullscreen-restore-floating-${item.id}`}
                aria-label={t(`استعادة ${docsById.get(item.docId)?.title ?? 'الملف العائم'}`, `Restore ${docsById.get(item.docId)?.title ?? 'floating PDF'}`)}
                onClick={() => toggleFloatingWindowHidden(item.id, false)}
                className="theme-chrome flex h-10 items-center gap-1 rounded-xl border border-[hsl(var(--gold)/.5)] bg-[hsl(221_46%_7%/0.82)] px-2 text-xs text-gold-contrast shadow-lg backdrop-blur-md hover:bg-secondary">
                <PictureInPicture2 className="size-4 shrink-0" />
                <span className="max-w-24 truncate">{docsById.get(item.docId)?.title ?? t('استعادة', 'Restore')}</span>
              </button>
            ))}
          </div>
        )}
      {layout.mode === 'single' && renderPane(layout.primaryId || id || null, 'primary')}
      {(layout.mode === 'split' || layout.mode === 'compare') && (
        layout.maximizedPane
          ? <>{renderPane(layout.maximizedPane === 'primary' ? layout.primaryId : layout.secondaryId, layout.maximizedPane)}
            {!isFullscreen && <button type="button" data-testid="button-restore-split" onClick={() => patchLayout({ maximizedPane: null })} className="theme-chrome absolute bottom-3 end-3 z-50 flex h-9 items-center gap-1 rounded-lg border border-border bg-[hsl(221_46%_7%/0.9)] px-3 text-xs shadow-lg"><Minimize2 className="size-4" />{t('استعادة التقسيم', 'Restore split')}</button>}</>
          : <div ref={splitRef} data-testid="split-workspace-panes" className={cn('flex h-full min-h-0 min-w-0', layout.orientation === 'vertical' ? 'flex-row' : 'flex-col')}>
            <div ref={primarySplitPaneRef} style={{ flex: `0 0 calc(${layout.ratio * 100}% - ${layout.ratio * 6}px)` }} className="relative min-h-0 min-w-0 overflow-hidden">
              <div ref={primarySplitContentRef} data-testid="workspace-split-pane-content-primary" className="h-full min-h-0 min-w-0">{renderPane(layout.primaryId || null, 'primary')}</div>
            </div>
            <div ref={dividerTrackRef} data-testid="workspace-split-divider-track" className={cn('relative z-20 shrink-0', layout.orientation === 'vertical' ? 'w-1.5' : 'h-1.5')}>
              <div role="separator" aria-orientation={layout.orientation === 'vertical' ? 'vertical' : 'horizontal'} tabIndex={0}
                aria-label={t('اسحب لتغيير نسبة اللوحتين', 'Drag to resize panes')}
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(layout.ratio * 100)}
                data-testid="workspace-split-divider"
                onPointerDown={startDividerDrag}
                onKeyDown={handleDividerKeyDown}
                className={cn('group absolute z-20 touch-none select-none', layout.orientation === 'vertical'
                  ? 'inset-y-0 -left-[21px] -right-[21px] cursor-col-resize'
                  : 'inset-x-0 -top-[21px] -bottom-[21px] cursor-row-resize')}>
                <span className={cn('pointer-events-none absolute rounded-full transition-colors',
                  draggingDivider ? 'bg-[hsl(var(--petrol))]' : 'bg-border/70 group-hover:bg-[hsl(var(--petrol))]',
                  layout.orientation === 'vertical' ? 'inset-y-0 left-1/2 w-1.5 -translate-x-1/2' : 'inset-x-0 top-1/2 h-1.5 -translate-y-1/2')} />
                <span className={cn('pointer-events-none absolute rounded-full bg-foreground/35',
                  layout.orientation === 'vertical' ? 'left-1/2 top-1/2 h-10 w-0.5 -translate-x-1/2 -translate-y-1/2' : 'left-1/2 top-1/2 h-0.5 w-10 -translate-x-1/2 -translate-y-1/2')} />
              </div>
              {/* Same small, faint icons as before; only the spacing between them changed so they never touch. */}
              {layout.secondaryId && <div data-testid="workspace-split-divider-controls" onPointerDownCapture={startDividerDrag}
                onClickCapture={(event) => {
                  if (performance.now() <= dividerSuppressClickUntilRef.current) {
                    dividerSuppressClickUntilRef.current = 0;
                    event.preventDefault();
                    event.stopPropagation();
                  }
                }}
                className={cn(
                  'absolute left-1/2 top-1/2 z-30 flex touch-none items-center gap-12',
                  layout.orientation === 'vertical'
                    ? cn(
                      'flex-col -translate-y-1/2',
                      layout.ratio <= 0.06 ? 'translate-x-0' : layout.ratio >= 0.94 ? '-translate-x-full' : '-translate-x-1/2',
                    )
                    : cn(
                      'flex-row -translate-x-1/2',
                      layout.ratio <= 0.06 ? 'translate-y-0' : layout.ratio >= 0.94 ? '-translate-y-full' : '-translate-y-1/2',
                    ),
                )}>
                {layout.ratio > 0.06 && layout.ratio < 0.94 && <>
                  <button type="button" data-testid="button-swap-panes-divider"
                    aria-label={t('تبديل الملفين ومكانيهما', 'Swap documents and positions')}
                    title={t('تبديل الملفين ومكانيهما', 'Swap documents and positions')}
                    onClick={swapSplitPanes}
                    className="grid size-12 shrink-0 touch-none place-items-center rounded-full bg-transparent text-foreground transition-transform hover:bg-background/25 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))]">
                    <ArrowLeftRight className="size-4" strokeWidth={2.9}
                      style={{ filter: 'drop-shadow(0 0 1px rgba(255,255,255,.95)) drop-shadow(0 0 1.5px rgba(0,0,0,.9))' }} />
                  </button>
                  <button type="button" data-testid="button-toggle-split-orientation-divider"
                    aria-label={layout.orientation === 'vertical' ? t('تقسيم أفقي، فوق وتحت', 'Switch to top-and-bottom split') : t('تقسيم رأسي، جنبًا لجنب', 'Switch to side-by-side split')}
                    title={layout.orientation === 'vertical' ? t('تقسيم أفقي، فوق وتحت', 'Switch to top-and-bottom split') : t('تقسيم رأسي، جنبًا لجنب', 'Switch to side-by-side split')}
                    onClick={toggleSplitOrientation}
                    className="grid size-12 shrink-0 touch-none place-items-center rounded-full bg-transparent text-foreground transition-transform hover:bg-background/25 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))]">
                    {layout.orientation === 'vertical'
                      ? <PanelTop className="size-4" strokeWidth={2.9} style={{ filter: 'drop-shadow(0 0 1px rgba(255,255,255,.95)) drop-shadow(0 0 1.5px rgba(0,0,0,.9))' }} />
                      : <PanelLeft className="size-4" strokeWidth={2.9} style={{ filter: 'drop-shadow(0 0 1px rgba(255,255,255,.95)) drop-shadow(0 0 1.5px rgba(0,0,0,.9))' }} />}
                  </button>
                </>}
                <button type="button" data-testid="button-end-split-divider"
                  aria-label={t('إنهاء التقسيم وإغلاق الملف الآخر', 'End split and close the other file')}
                  title={t('إنهاء التقسيم وإغلاق الملف الآخر', 'End split and close the other file')}
                  onClick={() => void endSplitKeepingActivePane()}
                  className="flex size-12 shrink-0 touch-none flex-col items-center justify-center gap-0.5 rounded-full bg-transparent text-foreground transition-transform hover:bg-background/25 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))]">
                  <Minimize2 className="size-4" strokeWidth={2.9}
                    style={{ filter: 'drop-shadow(0 0 1px rgba(255,255,255,.95)) drop-shadow(0 0 1.5px rgba(0,0,0,.9))' }} />
                  <span className="text-[9px] leading-none">{t('إنهاء', 'End')}</span>
                </button>
              </div>}
            </div>
            <div ref={secondarySplitPaneRef} style={{ flex: `0 0 calc(${100 - layout.ratio * 100}% - ${(1 - layout.ratio) * 6}px)` }} className="relative min-h-0 min-w-0 overflow-hidden">
              <div ref={secondarySplitContentRef} data-testid="workspace-split-pane-content-secondary" className="h-full min-h-0 min-w-0">{renderPane(layout.secondaryId, 'secondary')}</div>
            </div>
          </div>
      )}
      {layout.mode === 'floating' && <>
        {renderPane(layout.primaryId || null, 'primary')}
        {layout.floatingWindows.filter((item) => !item.hidden).map((floatingWindow) => {
          const floatingDoc = docsById.get(floatingWindow.docId);
          const isWindowFullscreen = fullscreenFloatingId === floatingWindow.id;
          const isWindowDragging = draggingFloatingId === floatingWindow.id;
          const isWindowActive = layout.activeFloatingWindowId === floatingWindow.id;
          const testId = (base: string) => isWindowActive ? base : `${base}-${floatingWindow.id}`;
          const title = floatingDoc?.title ?? t('ملف PDF عائم', 'Floating PDF');
          return <div key={floatingWindow.id}
            ref={(node) => {
              if (node) floatingWindowRefs.current.set(floatingWindow.id, node);
              else floatingWindowRefs.current.delete(floatingWindow.id);
            }}
            data-testid={testId('floating-pdf-window')}
            data-floating-window-id={floatingWindow.id}
            data-floating-dragging={isWindowDragging ? 'true' : 'false'}
            data-floating-fullscreen={isWindowFullscreen ? 'true' : 'false'}
            onPointerDownCapture={() => focusFloatingWindow(floatingWindow.id)}
            className={cn('theme-chrome absolute flex min-h-0 min-w-0 flex-col overflow-hidden border border-[hsl(var(--gold)/0.4)] bg-[hsl(221_46%_7%)] shadow-2xl',
              isWindowFullscreen ? 'rounded-none' : 'rounded-xl')}
            style={isWindowFullscreen
              ? { inset: 0, zIndex: 999 }
              : {
                left: floatingWindow.x, top: floatingWindow.y,
                width: floatingWindow.width, height: floatingWindow.height,
                zIndex: floatingWindow.pinned ? 500 + floatingWindow.zIndex : 40 + floatingWindow.zIndex,
              }}>
            <div data-testid={testId('floating-pdf-titlebar')}
              onPointerDown={isWindowFullscreen ? undefined : (event) => startFloatingDrag(floatingWindow.id, event)}
              className={cn('theme-chrome flex h-10 shrink-0 items-center gap-2 border-b border-border bg-[hsl(221_46%_7%)] px-2',
                isWindowFullscreen ? 'cursor-default' : 'touch-none cursor-move')}>
              <Move className="size-3.5 shrink-0 text-muted-foreground" />
              <span dir="auto" className="min-w-0 flex-1 truncate text-xs">{title}</span>
              <div dir="ltr" className="ms-auto flex shrink-0 items-center gap-1.5">
                <label className="hidden shrink-0 items-center gap-1 text-[9px] text-muted-foreground sm:flex">
                  <span>%</span>
                  <input type="range" min="10" max="100" value={floatingWindow.opacity}
                    aria-label={t(`شفافية ${title}`, `${title} opacity`)} data-testid={testId('input-floating-opacity')}
                    onChange={(event) => patchFloatingWindow(floatingWindow.id, { opacity: Number(event.target.value) })}
                    className="w-16 accent-[hsl(var(--gold))]" />
                </label>
                {!isWindowFullscreen && <div role="group" aria-label={t('حجم الملف العائم', 'Floating PDF size')}
                  data-testid={testId('floating-pdf-size-controls')}
                  className="flex shrink-0 items-center gap-0.5 rounded-lg border border-border/70 bg-background/40 p-0.5">
                  <button type="button" data-testid={testId('button-floating-size-down')} aria-label={t('تصغير الملف العائم', 'Make floating PDF smaller')}
                    title={t('تصغير الملف العائم', 'Make floating PDF smaller')} disabled={floatingWindow.pinned}
                    onClick={() => resizeFloatingBy(floatingWindow.id, 1 / 1.12)}
                    className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-secondary disabled:opacity-40"><Minus className="size-3.5" /></button>
                  <button type="button" data-testid={testId('button-floating-size-up')} aria-label={t('تكبير الملف العائم', 'Make floating PDF larger')}
                    title={t('تكبير الملف العائم', 'Make floating PDF larger')} disabled={floatingWindow.pinned}
                    onClick={() => resizeFloatingBy(floatingWindow.id, 1.12)}
                    className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-secondary disabled:opacity-40"><Plus className="size-3.5" /></button>
                </div>}
                <div role="group" aria-label={t('أدوات الملف العائم', 'Floating PDF controls')}
                  className="flex shrink-0 items-center gap-0.5 rounded-lg border border-border/70 bg-background/40 p-0.5">
                  <button type="button" data-testid={testId('button-primary-pdf-fullscreen-from-floating')}
                    aria-label={isFullscreen ? t('استعادة عرض الملف الأساسي', 'Restore primary PDF view') : t('ملء شاشة الملف الأساسي', 'Fullscreen primary PDF')}
                    aria-pressed={isFullscreen}
                    title={isFullscreen ? t('استعادة عرض الملف الأساسي', 'Restore primary PDF view') : t('ملء شاشة الملف الأساسي', 'Fullscreen primary PDF')}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => window.dispatchEvent(new Event('aew:toggle-primary-pdf-fullscreen'))}
                    className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-secondary">
                    {isFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                  </button>
                  <button type="button" data-testid={testId('button-floating-pdf-fullscreen')} aria-pressed={isWindowFullscreen}
                    aria-label={isWindowFullscreen ? t('استعادة حجم الملف العائم', 'Restore floating PDF size') : t('ملء شاشة الملف العائم', 'Fullscreen floating PDF')}
                    title={isWindowFullscreen ? t('استعادة حجم الملف العائم', 'Restore floating PDF size') : t('ملء شاشة الملف العائم', 'Fullscreen floating PDF')}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => setFullscreenFloatingId((current) => current === floatingWindow.id ? null : floatingWindow.id)}
                    className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-secondary">
                    {isWindowFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                  </button>
                  <button type="button" data-testid={testId('button-pin-floating')} aria-pressed={floatingWindow.pinned}
                    aria-label={floatingWindow.pinned ? t('إلغاء تثبيت النافذة', 'Unpin window') : t('تثبيت النافذة', 'Pin window')}
                    title={floatingWindow.pinned ? t('إلغاء تثبيت النافذة', 'Unpin window') : t('تثبيت النافذة', 'Pin window')}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => patchFloatingWindow(floatingWindow.id, { pinned: !floatingWindow.pinned })}
                    className={cn('grid size-8 shrink-0 place-items-center rounded-md hover:bg-secondary', floatingWindow.pinned && 'text-[hsl(var(--gold))]')}><PanelTop className="size-3.5" /></button>
                  <button type="button" data-testid={testId('button-hide-floating')} aria-label={t('طي النافذة', 'Collapse window')} title={t('طي النافذة', 'Collapse window')}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => toggleFloatingWindowHidden(floatingWindow.id, true)}
                    className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-secondary"><Minus className="size-3.5" /></button>
                  <button type="button" data-testid={testId('button-close-floating')} aria-label={t('إغلاق الملف العائم', 'Close floating PDF')} title={t('إغلاق الملف العائم', 'Close floating PDF')}
                    onPointerDown={(event) => event.stopPropagation()} onClick={() => void closeFloatingWindow(floatingWindow.id)}
                    className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-secondary"><X className="size-3.5" /></button>
                </div>
              </div>
            </div>
            <div className="min-h-0 flex-1" style={{ opacity: floatingWindow.opacity / 100 }}>
              {renderPane(floatingWindow.docId, 'secondary', floatingWindow)}
            </div>
            {!isWindowFullscreen && <>
              <button type="button" data-testid={testId('floating-pdf-resize-left')}
                disabled={floatingWindow.pinned}
                onPointerDown={(event) => startFloatingResize(floatingWindow.id, 'left', event)}
                aria-label={t('اسحب الزاوية السفلية اليسرى لتغيير العرض والارتفاع', 'Drag the lower-left corner to resize the floating PDF')}
                title={t('اسحب الزاوية السفلية اليسرى لتغيير العرض والارتفاع', 'Drag the lower-left corner to resize the floating PDF')}
                className="absolute bottom-0 left-0 z-50 grid size-8 touch-none cursor-nesw-resize place-items-center rounded-tr-lg border-e border-t border-border/70 bg-[hsl(221_46%_7%/0.8)] text-muted-foreground shadow-md hover:text-[hsl(var(--gold))] disabled:opacity-30">
                <Maximize className="size-3.5 -rotate-90" />
              </button>
              <button type="button" data-testid={testId('floating-pdf-resize')}
                disabled={floatingWindow.pinned}
                onPointerDown={(event) => startFloatingResize(floatingWindow.id, 'right', event)}
                aria-label={t('اسحب الزاوية السفلية اليمنى لتغيير العرض والارتفاع', 'Drag the lower-right corner to resize the floating PDF')}
                title={t('اسحب الزاوية السفلية اليمنى لتغيير العرض والارتفاع', 'Drag the lower-right corner to resize the floating PDF')}
                className="absolute bottom-0 right-0 z-50 grid size-8 touch-none cursor-nwse-resize place-items-center rounded-tl-lg border-s border-t border-border/70 bg-[hsl(221_46%_7%/0.8)] text-muted-foreground shadow-md hover:text-[hsl(var(--gold))] disabled:opacity-30">
                <Maximize className="size-3.5 rotate-90" />
              </button>
            </>}
          </div>;
        })}
      </>}
      <aside data-testid="workspace-open-documents-drawer" aria-label={t('الملفات المفتوحة', 'Open documents')}
        aria-hidden={!openDocumentsDrawer} inert={!openDocumentsDrawer}
        className={cn('aew-motion-drawer theme-chrome absolute inset-y-0 flex w-[min(12rem,calc(100vw-1rem))] flex-col border-border bg-[hsl(221_44%_9%/0.98)] shadow-2xl backdrop-blur-md transition-[transform,opacity] duration-200 ease-out will-change-transform',
          openDocumentsDrawer ? 'z-[90]' : 'z-[35]',
          openDocumentsDrawerEdge === 'left' ? 'left-0 border-e' : 'right-0 border-s',
          openDocumentsDrawer ? 'translate-x-0 opacity-100' : cn('pointer-events-none opacity-0', openDocumentsDrawerEdge === 'left' ? '-translate-x-full' : 'translate-x-full'))}>
          <div className="flex items-center gap-2 border-b border-border p-3">
            <FileText className="size-4 text-[hsl(var(--gold))]" />
            <h2 className="flex-1 text-sm font-semibold">{t('الملفات المفتوحة', 'Open documents')}</h2>
            <button type="button" data-testid="button-close-open-documents-drawer" aria-label={t('إغلاق قائمة الملفات المفتوحة', 'Close open documents')}
              onClick={() => setOpenDocumentsDrawer(false)} className="grid size-8 place-items-center rounded-lg hover:bg-secondary"><X className="size-4" /></button>
          </div>
          <div data-testid="workspace-open-documents-list" className="min-h-0 flex-1 overflow-y-auto px-2">
            <div className="flex flex-col gap-2">
            {layout.openIds.map((docId) => {
              const doc = docsById.get(docId);
              if (!doc) return null;
              return <button key={docId} type="button" data-testid={`workspace-open-doc-${docId}`}
                onPointerDown={(event) => beginOpenDocumentDrag(docId, event)}
                onPointerMove={moveOpenDocumentDrag}
                onPointerUp={(event) => finishOpenDocumentDrag(event)}
                onPointerCancel={(event) => finishOpenDocumentDrag(event, true)}
                onClick={(event) => {
                  if (suppressOpenDocumentClick.current) { event.preventDefault(); event.stopPropagation(); suppressOpenDocumentClick.current = false; return; }
                  activateTab(docId); setOpenDocumentsDrawer(false);
                }}
                 className={cn('relative flex min-h-[10.5rem] min-w-0 touch-none select-none flex-col items-center rounded-lg border-b border-border/70 px-2 py-3 text-center transition-colors hover:bg-secondary',
                  docId === layout.primaryId && 'bg-[hsl(var(--petrol)/.15)]')}>
                <span className="relative block aspect-[3/4] w-24 shrink-0 self-center overflow-hidden rounded-md border border-border/70 bg-[hsl(var(--paper))]">
                  {doc.thumbnail
                    ? <img data-testid={`workspace-open-doc-cover-${docId}`} src={doc.thumbnail} alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-cover object-top" />
                    : doc.kind === 'pptx'
                      ? <span className="grid h-full w-full place-items-center bg-[hsl(var(--petrol)/0.08)] text-[hsl(var(--petrol))]"><Presentation className="size-8" /></span>
                      : doc.kind === 'note'
                        ? <span className={cn('relative block h-full w-full', `paper-${doc.paper ?? 'grid'}`)}><PenLine className="absolute bottom-2 start-2 size-4 text-[hsl(var(--petrol))]" /></span>
                        : <span className="grid h-full w-full place-items-center text-muted-foreground"><FileText className="size-8" /></span>}
                  <span aria-hidden="true" className="absolute bottom-1 end-1 rounded bg-[hsl(220_45%_12%/0.86)] px-1 text-[9px] font-semibold text-[hsl(var(--gold))]">
                    {doc.kind === 'pdf' ? 'PDF' : doc.kind === 'pptx' ? 'PPTX' : t('ملاحظة', 'Note')}
                  </span>
                </span>
                <span className="mt-1.5 block w-full truncate text-xs font-medium">{doc.title}</span>
                <span className="block w-full truncate text-[10px] text-muted-foreground">{doc.pageCount} {t('صفحات', 'pages')}</span>
                <span aria-hidden="true" data-testid={`workspace-open-doc-drag-${docId}`} title={t('اسحب الملف إلى الصفحة أو طرف الشاشة للتقسيم', 'Drag the file to a pane or screen edge to split')}
                  onClick={(event) => { event.preventDefault(); event.stopPropagation(); }}
                  className="absolute end-2 top-2 grid size-10 touch-none place-items-center rounded-md bg-background/85 text-muted-foreground shadow hover:text-[hsl(var(--gold))]">
                  <GripVertical className="size-4" />
                </span>
              </button>;
            })}
            </div>
          </div>
        </aside>
      {libraryFileDrag && (() => {
        const body = bodyRef.current?.getBoundingClientRect();
        let style: React.CSSProperties = {};
        if (body && libraryFileDrag.target === 'floating') {
          const topFloating = [...layout.floatingWindows].filter((item) => !item.hidden).sort((a, b) => b.zIndex - a.zIndex)[0];
          const floating = topFloating ? floatingWindowRefs.current.get(topFloating.id)?.getBoundingClientRect() : null;
          if (floating) style = { left: floating.left - body.left, top: floating.top - body.top, width: floating.width, height: floating.height };
        } else if (body && (libraryFileDrag.target === 'pane-primary' || libraryFileDrag.target === 'pane-secondary')) {
          const pane = bodyRef.current?.querySelector<HTMLElement>(`[data-testid="workspace-pane-${libraryFileDrag.target === 'pane-primary' ? 'primary' : 'secondary'}"]`)?.getBoundingClientRect();
          if (pane) style = { left: pane.left - body.left, top: pane.top - body.top, width: pane.width, height: pane.height };
        }
        const targetClass = libraryFileDrag.target === 'floating' || libraryFileDrag.target.startsWith('pane-') ? ''
          : libraryFileDrag.target === 'split-left' ? 'left-0 inset-y-0 w-1/5'
          : libraryFileDrag.target === 'split-right' ? 'right-0 inset-y-0 w-1/5'
            : libraryFileDrag.target === 'split-top' ? 'top-0 inset-x-0 h-1/5'
              : libraryFileDrag.target === 'split-bottom' ? 'bottom-0 inset-x-0 h-1/5' : 'inset-0';
        return <div data-testid={`file-drop-preview-${libraryFileDrag.target}`} aria-hidden="true"
          className={cn('pointer-events-none absolute z-[75] border border-[hsl(var(--gold)/.45)] bg-transparent', targetClass)}
          style={style} />;
      })()}
      <div ref={setFloatingToolbarHost} data-testid="workspace-floating-toolbar-host"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[60]"
        style={{ top: 0 }} />
    </div>
  </div>;
}

function Workspace({
  docId, embedded = false, shortcutOwner = true, pane = 'primary', viewStateScope = null, isFullscreen, onScrollContainer, onSyncScroll, preserveZoomOnResize = false,
  nativeViewportId, nativeViewportZIndex = 0, nativeViewportLayoutRevision = '',
  hidePinnedFullscreenExit = false, fullscreenBackOffset = false, fullscreenModeMenu,
  androidReaderPreference, androidReaderSwitchBusy = false, onAndroidReaderToggle,
  hideBottomQuickInputMode = false,
  fitOnResizeRevision = 0,
  splitResizeRevision = 0,
  splitPaneShare = 1,
  splitFitMode = 'width',
  splitDividerDragging = false,
  zoomSyncEnabled, zoomSyncRequest, nativeScrollSyncRequest, onZoomChange, onNativeScrollAnchor, onPrimaryPdfSurfaceInteract,
  onLibraryFileDrag, isLibraryFileDragActive, mainToolbarItems, onMainToolbarItemsChange,
  readerDrawerSettings, onReaderDrawerSettingsChange,
  onOpenScientificLibrary, onRegisterFlush,
  toolbarPortalHost, toolbarPortalEnabled, mainToolbarPortalHost, mainToolbarPortalEnabled, hideMainToolbarInline,
  sharedPaneLayout, edgeHandleAvoidance, onWorkspaceWhiteboardChange, sharedWhiteboardId, sharedWhiteboardDocuments,
}: {
  docId: string; embedded?: boolean; shortcutOwner?: boolean; pane?: WorkspacePane; viewStateScope?: WorkspacePaneViewScope | null; preserveZoomOnResize?: boolean;
  nativeViewportId?: string; nativeViewportZIndex?: number; nativeViewportLayoutRevision?: string;
  isFullscreen: boolean;
  hidePinnedFullscreenExit?: boolean;
  fullscreenBackOffset?: boolean;
  hideBottomQuickInputMode?: boolean;
  fullscreenModeMenu: ReactNode;
  androidReaderPreference?: AndroidNativePdfReaderPreference;
  androidReaderSwitchBusy?: boolean;
  onAndroidReaderToggle?: () => void | Promise<void>;
  fitOnResizeRevision?: number;
  splitResizeRevision?: number;
  splitPaneShare?: number;
  splitFitMode?: 'width' | 'page';
  splitDividerDragging?: boolean;
  zoomSyncEnabled: boolean; zoomSyncRequest: PaneZoomSyncRequest | null;
  nativeScrollSyncRequest: PaneScrollSyncRequest | null;
  onZoomChange: (pane: WorkspacePane, zoom: number) => void;
  onNativeScrollAnchor?: (pane: WorkspacePane, docId: string, anchorPage: number, anchorOffset: number) => void;
  onPrimaryPdfSurfaceInteract?: () => void;
  onLibraryFileDrag?: (docId: string, x: number, y: number, phase: 'move' | 'drop' | 'cancel') => void;
  isLibraryFileDragActive?: boolean;
  onWorkspaceWhiteboardChange?: (pane: WorkspacePane, open: boolean) => void;
  sharedWhiteboardId?: string;
  sharedWhiteboardDocuments?: Array<{ id: string; pageCount: number | null }>;
  edgeHandleAvoidance: { left: boolean; right: boolean };
  onScrollContainer?: (pane: WorkspacePane, node: HTMLDivElement | null) => void;
  onSyncScroll?: (pane: WorkspacePane, node: HTMLDivElement) => void;
  mainToolbarItems: MainToolbarItem[];
  onMainToolbarItemsChange(items: MainToolbarItem[]): void;
  readerDrawerSettings: ReaderDrawerSettings;
  onReaderDrawerSettingsChange(settings: ReaderDrawerSettings): void;
  onOpenScientificLibrary(): Promise<void>;
  onRegisterFlush?: (pane: WorkspacePane, flush: (() => Promise<void>) | null) => void;
  toolbarPortalHost: HTMLElement | null; toolbarPortalEnabled: boolean;
  mainToolbarPortalHost: HTMLElement | null; mainToolbarPortalEnabled: boolean; hideMainToolbarInline: boolean;
  sharedPaneLayout: boolean;
}) {
  const [workspaceLocation, navigate] = useLocation();
  const pdfScrollHoldSource = `reader:${viewStateScope ?? pane}:${docId}`;
  const [assistantMinimized, setAssistantMinimized] = useState(false);
  const [assistantRestore, setAssistantRestore] = useState<{ url?: string; width?: number; height?: number; x?: number; y?: number }>({});
  const [browserMinimized, setBrowserMinimized] = useState(false);
  const [browserRestore, setBrowserRestore] = useState<{ url?: string; width?: number; height?: number; x?: number; y?: number }>({});
  const [assistantPickerOpen, setAssistantPickerOpen] = useState(false);
  const persistViewRef = useRef<((force?: boolean, fullscreenOverride?: boolean) => void) | null>(null);
  const readerExitFlushRef = useRef<() => Promise<void>>(async () => undefined);
  const browserWorkspaceLocation = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const scientificInsertRequest = useMemo(
    () => scientificDiagramInsertRequest(browserWorkspaceLocation),
    [browserWorkspaceLocation, workspaceLocation],
  );
  const handledScientificInsert = useRef<string | null>(null);
  const runtimeInputEnvironment = useMemo(() => detectRuntimeInputEnvironment(undefined, isTauri()), []);
  const androidAutoInputRouting = runtimeInputEnvironment.platform === 'android' && runtimeInputEnvironment.runtime === 'tauri';
  const windowsDesktopInput = runtimeInputEnvironment.platform === 'windows' && runtimeInputEnvironment.runtime === 'tauri';
  const androidPdfMotionTraceArmed = useSyncExternalStore(
    subscribeAndroidPdfMotionFrameTraceCapture,
    isAndroidPdfMotionFrameTraceCaptureArmed,
    () => false,
  );
  useEffect(() => {
    if (!isTauri() || !shortcutOwner) return;
    let active = true;
    const unlisten: Array<() => void> = [];
    const updateAssistant = (detail: { url?: string; width?: number; height?: number; x?: number; y?: number } = {}) => {
      setAssistantRestore((previous) => ({ ...previous, ...detail, url: detail.url ?? previous.url }));
      setAssistantMinimized(true);
    };
    const updateBrowser = (detail: { url?: string; width?: number; height?: number; x?: number; y?: number } = {}) => {
      setBrowserRestore((previous) => ({ ...previous, ...detail, url: detail.url ?? previous.url }));
      setBrowserMinimized(true);
    };
    const onAssistantMinimized = (event: Event) =>
      updateAssistant((event as CustomEvent<{ url?: string; width?: number; height?: number; x?: number; y?: number }>).detail);
    const onBrowserMinimized = (event: Event) =>
      updateBrowser((event as CustomEvent<{ url?: string; width?: number; height?: number; x?: number; y?: number }>).detail);
    const onAssistantClosed = () => setAssistantMinimized(false);
    const onBrowserClosed = () => setBrowserMinimized(false);
    window.addEventListener('aew:assistant-panel-minimized', onAssistantMinimized);
    window.addEventListener('aew:browser-panel-minimized', onBrowserMinimized);
    window.addEventListener('aew:assistant-panel-closed', onAssistantClosed);
    window.addEventListener('aew:browser-panel-closed', onBrowserClosed);
    void listen('assistant-panel-minimized', (event) => updateAssistant(event.payload as typeof assistantRestore)).then((stop) => {
      if (active) unlisten.push(stop);
      else stop();
    }).catch(() => undefined);
    void listen('assistant-panel-closed', onAssistantClosed).then((stop) => {
      if (active) unlisten.push(stop);
      else stop();
    }).catch(() => undefined);
    void listen('browser-panel-minimized', (event) => updateBrowser(event.payload as typeof browserRestore)).then((stop) => {
      if (active) unlisten.push(stop);
      else stop();
    }).catch(() => undefined);
    void listen('browser-panel-closed', onBrowserClosed).then((stop) => {
      if (active) unlisten.push(stop);
      else stop();
    }).catch(() => undefined);
    return () => {
      active = false;
      window.removeEventListener('aew:assistant-panel-minimized', onAssistantMinimized);
      window.removeEventListener('aew:browser-panel-minimized', onBrowserMinimized);
      window.removeEventListener('aew:assistant-panel-closed', onAssistantClosed);
      window.removeEventListener('aew:browser-panel-closed', onBrowserClosed);
      unlisten.forEach((stop) => stop());
    };
  }, [shortcutOwner]);
  const backToLibrary = () => {
    const leaveWorkspace = () => {
      persistViewRef.current?.(true, false);
      setSoftFullscreen(false);
      syncNativeWindowFullscreen(false);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      navigate('/');
    };
    if (!isAndroidTauriRuntime()) {
      leaveWorkspace();
      return;
    }
    void (async () => {
      try {
        await readerExitFlushRef.current();
        await syncAndroidNativePdfAnnotationJournal();
        leaveWorkspace();
      } catch (error) {
        toast({
          title: t('تعذر حفظ التعليقات قبل العودة للمكتبة', 'Could not save annotations before returning to the library'),
          description: (error as Error).message,
          variant: 'destructive',
        });
      }
    })();
  };
  const {
    t, language, boardBackground, boardCustomColor, boardLineSpacing, boardLineColor, boardLineOpacity,
    theme, whiteboardDisplay: globalWhiteboardDisplay, whiteboardCustomPresets,
  } = useSettings();
  const [whiteboardScrollSettings, setWhiteboardScrollSettings] = useWhiteboardScrollSettings();
  const appWhiteboardDefaults = useMemo<WhiteboardFileSettingsOverrides>(() => ({
    ...globalWhiteboardDisplay,
    background: boardBackground,
    customColor: boardCustomColor,
    lineSpacing: boardLineSpacing,
    lineColor: boardLineColor,
    lineOpacity: boardLineOpacity,
    scroll: { preset: whiteboardScrollSettings.preset, sensitivity: whiteboardScrollSettings.sensitivity },
  }), [
    boardBackground, boardCustomColor, boardLineColor, boardLineOpacity, boardLineSpacing,
    globalWhiteboardDisplay, whiteboardScrollSettings.preset, whiteboardScrollSettings.sensitivity,
  ]);
  const { toast } = useToast();
  const [adviceItem, setAdviceItem] = useState<AdviceItem | null>(null);
  const [advicePresentationOpen, setAdvicePresentationOpen] = useState(false);
  const [adviceHistory, setAdviceHistory] = useState<AdviceItem[]>([]);
  const chooseAdvice = useCallback(async () => {
    try {
      const next = await chooseAdviceForDisplay();
      if (!next) {
        toast({ title: t('لا توجد نصائح مفعّلة للعرض.', 'No active advice is available.') });
        return;
      }
      setAdviceHistory([]);
      setAdviceItem(next);
      setAdvicePresentationOpen(true);
    } catch (error) {
      toast({ title: t('تعذر فتح النصيحة', 'Could not open advice'), description: (error as Error).message, variant: 'destructive' });
    }
  }, [t, toast]);
  const chooseAnotherAdvice = useCallback(async (category?: string) => {
    try {
      const next = await chooseAdviceForDisplay(10, category);
      if (!next) {
        toast({ title: category ? t('لا توجد نصائح مفعّلة في هذا التصنيف.', 'No enabled items in this category.') : t('لا توجد نصائح مفعّلة للعرض.', 'No active advice is available.') });
        return;
      }
      setAdviceHistory((history) => adviceItem && adviceItem.id !== next.id ? [...history, adviceItem].slice(-50) : history);
      setAdviceItem(next);
    } catch (error) {
      toast({ title: t('تعذر اختيار نصيحة أخرى', 'Could not select another tip'), description: (error as Error).message, variant: 'destructive' });
    }
  }, [t, toast, adviceItem]);
  const previousAdvice = useCallback(() => {
    const previous = adviceHistory.at(-1);
    if (!previous) return;
    setAdviceItem(previous);
    setAdviceHistory((history) => history.slice(0, -1));
  }, [adviceHistory]);
  const selectAdvice = useCallback((selected: AdviceItem) => {
    rememberAdviceForDisplay(selected.id);
    setAdviceHistory((history) => adviceItem && adviceItem.id !== selected.id ? [...history, adviceItem].slice(-50) : history);
    setAdviceItem(selected);
  }, [adviceItem]);
  const fitModeForPdfRenderRef = useRef(false);
  const landscapePageCacheRef = useRef(false);
  const expandedPdfPageWindowRef = useRef(false);
  const [performanceSettings, setPerformanceSettings] = useState(readPerformanceSettings);
  useEffect(() => {
    const refreshPerformance = () => setPerformanceSettings(readPerformanceSettings());
    window.addEventListener(PERFORMANCE_SETTINGS_EVENT, refreshPerformance);
    return () => window.removeEventListener(PERFORMANCE_SETTINGS_EVENT, refreshPerformance);
  }, []);
  const renderMaxDpr = renderMaxDprForQuality(performanceSettings.renderQuality, window.devicePixelRatio || 1);
  const renderNeighborsRef = useRef(performanceSettings.renderNeighbors);
  useEffect(() => {
    renderNeighborsRef.current = performanceSettings.renderNeighbors;
    if (!performanceSettings.renderNeighbors) {
      adaptivePrefetchAheadRef.current = 0;
      setScrollPad(NO_RENDER_PADDING);
    } else if (!scrollMotionRenderHoldRef.current) {
      const fitMode = expandedPdfPageWindowRef.current;
      adaptivePrefetchAheadRef.current = fitMode ? 2 : 1;
      setScrollPad(fitMode
        ? fitModeRenderPadding(true, true, scrollDirectionRef.current, adaptivePrefetchAheadRef.current)
        : adaptivePagePadding(true, false, scrollDirectionRef.current, 1));
    }
  }, [performanceSettings.renderNeighbors]);
  const goSettings = useCallback((section: string) => {
    const from = window.location.pathname;
    persistViewRef.current?.(true, false);
    setSoftFullscreen(false);
    syncNativeWindowFullscreen(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    navigate(`/settings?section=${encodeURIComponent(section)}&from=${encodeURIComponent(from)}&doc=${encodeURIComponent(docId)}`);
  }, [docId, navigate]);
  useEffect(() => {
    const key = isExternalPdfTaskWindow() ? 'aew:last-document:external-pdf' : 'aew:last-document';
    localStorage.setItem(key, docId);
  }, [docId]);
  const baseViewStorageKey = viewKey(docId);
  const viewStorageKey = workspaceViewStorageKey(baseViewStorageKey, viewStateScope);
  const zoomLockStorageKey = workspaceViewStorageKey(documentSettingKey(ZOOM_LOCK_KEY, docId), viewStateScope);
  const [initialView] = useState<Partial<DocumentViewState>>(() =>
    readJSON<Partial<DocumentViewState>>(viewStorageKey, readJSON<Partial<DocumentViewState>>(baseViewStorageKey, {})),
  );
  const whiteboardScopeId = sharedWhiteboardId ?? docId;
  const sourceReferenceScopeId = sharedWhiteboardId ? `${sharedWhiteboardId}:${docId}` : whiteboardScopeId;
  const sharedWhiteboardIdRef = useRef(sharedWhiteboardId);
  sharedWhiteboardIdRef.current = sharedWhiteboardId;
  const [miniWhiteboardState, setMiniWhiteboardState] = useState(() => ({
    docId,
    value: { version: 1 as const, extensions: [] as MiniWhiteboardExtension[] },
    hydrated: false,
  }));
  const [miniExtensionInkById, setMiniExtensionInkById] = useState<Record<string, AnnObj[]>>({});
  const miniWhiteboardExtensions = miniWhiteboardState.docId === docId && miniWhiteboardState.hydrated
    ? miniWhiteboardState.value.extensions
    : [];
  const miniWhiteboardExtensionsByPage = useMemo(() => {
    const byPage = new Map<number, MiniWhiteboardExtension[]>();
    for (const extension of miniWhiteboardExtensions) {
      const pageExtensions = byPage.get(extension.page) ?? [];
      pageExtensions.push(extension);
      byPage.set(extension.page, pageExtensions);
    }
    return byPage;
  }, [miniWhiteboardExtensions]);
  const miniExtensionInkByPage = useMemo(() => {
    const byPage = new Map<number, Record<string, AnnObj[]>>();
    for (const extension of miniWhiteboardExtensions) {
      const pageInk = byPage.get(extension.page) ?? {};
      pageInk[extension.id] = miniExtensionInkById[extension.id] ?? [];
      byPage.set(extension.page, pageInk);
    }
    return byPage;
  }, [miniExtensionInkById, miniWhiteboardExtensions]);
  const [miniWhiteboardPreset, setMiniWhiteboardPreset] = useState<MiniWhiteboardPresetDraft>(() => {
    const defaultTemplate = readMiniWhiteboardGlobalPreset()
      ?? readMiniWhiteboardTemplateLibrary().find((template) => template.isDefault);
    return defaultTemplate ? { ...defaultTemplate, backgroundImageFit: defaultTemplate.backgroundImageFit ?? 'cover' } : {
      template: MINI_WHITEBOARD_DEFAULTS.template,
      backgroundColor: MINI_WHITEBOARD_DEFAULTS.backgroundColor,
      lineColor: MINI_WHITEBOARD_DEFAULTS.lineColor,
      lineSpacing: MINI_WHITEBOARD_DEFAULTS.lineSpacing,
      lineOpacity: MINI_WHITEBOARD_DEFAULTS.lineOpacity,
      backgroundImageFit: MINI_WHITEBOARD_DEFAULTS.backgroundImageFit,
    };
  });
  useEffect(() => subscribeMiniWhiteboardGlobalPreset((preset) => {
    if (preset) setMiniWhiteboardPreset(preset);
  }), []);
  const [miniWhiteboardPlacementActive, setMiniWhiteboardPlacementActive] = useState(false);
  const [miniWhiteboardResizeActive, setMiniWhiteboardResizeActive] = useState(false);
  const [deletedMiniWhiteboard, setDeletedMiniWhiteboard] = useState<{ docId: string; extension: MiniWhiteboardExtension; ink: AnnObj[] } | null>(null);
  useEffect(() => {
    let active = true;
    setMiniWhiteboardState({
      docId,
      value: { version: 1, extensions: [] },
      hydrated: false,
    });
    setMiniExtensionInkById({});
    setMiniWhiteboardPlacementActive(false);
    setMiniWhiteboardResizeActive(false);
    setDeletedMiniWhiteboard(null);
    void loadMiniWhiteboardDocument(docId).then(({ state, inkByExtension }) => {
      if (!active) return;
      for (const [extensionId, objects] of Object.entries(inkByExtension)) {
        cache.current.set(miniWhiteboardInkStorageKey(docId, extensionId), objects);
      }
      setMiniExtensionInkById(inkByExtension);
      setAnnTick((tick) => tick + 1);
      setMiniWhiteboardState({ docId, value: state, hydrated: true });
    }).catch((error: unknown) => {
      if (!active) return;
      setMiniWhiteboardState({ docId, value: { version: 1, extensions: [] }, hydrated: true });
      toast({
        title: t('تعذر استعادة السبورات المصغرة', 'Could not restore Mini Whiteboards'),
        description: error instanceof Error ? error.message : undefined,
        variant: 'destructive',
      });
    });
    return () => { active = false; };
  }, [docId, t, toast]);
  useEffect(() => {
    if (!miniWhiteboardState.hydrated || miniWhiteboardState.docId !== docId) return;
    const timer = window.setTimeout(() => {
      void saveMiniWhiteboardDocumentState(docId, miniWhiteboardState.value).catch((error: unknown) => {
        toast({
          title: t('تعذر حفظ السبورات المصغرة', 'Could not save Mini Whiteboards'),
          description: error instanceof Error ? error.message : undefined,
          variant: 'destructive',
        });
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [docId, miniWhiteboardState, t, toast]);
  useEffect(() => {
    const prefix = `${docId}::mini-whiteboard::ink::`;
    const onAnnotationsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ docId?: string; key?: string; objects?: AnnObj[] }>).detail;
      if (detail?.docId !== docId || !detail.key?.startsWith(prefix) || !Array.isArray(detail.objects)) return;
      const extensionId = detail.key.slice(prefix.length);
      if (!extensionId) return;
      setMiniExtensionInkById((current) => ({ ...current, [extensionId]: detail.objects! }));
    };
    window.addEventListener('aew:workspace-annotations-updated', onAnnotationsUpdated);
    return () => window.removeEventListener('aew:workspace-annotations-updated', onAnnotationsUpdated);
  }, [docId]);
  const [whiteboardPageState, setWhiteboardPageState] = useState(() => ({
    scopeId: whiteboardScopeId,
    value: normalizeWhiteboardPageState(
      readJSON<unknown>(whiteboardPageStateKey(whiteboardScopeId), null),
      1,
      [],
      [],
      appWhiteboardDefaults,
    ),
  }));
  const whiteboardFileDefaults = useMemo<WhiteboardFileSettingsOverrides>(() => whiteboardPageState.scopeId === whiteboardScopeId
    ? { ...appWhiteboardDefaults, ...whiteboardPageState.value.defaults }
    : appWhiteboardDefaults, [appWhiteboardDefaults, whiteboardPageState, whiteboardScopeId]);
  // The hydration effect below rewrites whiteboardPageState, which rebuilds this
  // object. Reading it from a ref keeps that effect from depending on an identity
  // that its own write changes, which used to re-run the hydration on every commit.
  const whiteboardFileDefaultsRef = useRef(whiteboardFileDefaults);
  whiteboardFileDefaultsRef.current = whiteboardFileDefaults;
  const annotationKeyFor = useCallback((annotationLayer: Layer, annotationPage: number) =>
    annKey(annotationLayer === 'board' ? sharedWhiteboardIdRef.current ?? docId : docId, annotationLayer, annotationPage),
  [docId]);
  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [viewReady, setViewReady] = useState(false);
  const [renderedPageDocId, setRenderedPageDocId] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const initialLayer: Layer = initialView.layer === 'board' ? 'board' : 'page';
  const initialLayerView = useMemo(
    () => layerViewFor(initialView, initialLayer, DEFAULT_LAYER_VIEW),
    [initialView, initialLayer],
  );
  const hasInitialLayerView = Boolean(initialView.layerViews?.[initialLayer] || initialView.layer === initialLayer);
  const [layer, setLayer] = useState<Layer>(initialLayer);
  // Tool state is remembered per surface: the board keeps its own pen and colour, and each
  // document keeps its own, so switching between them does not carry a white pen onto paper.
  const isFloatingViewScope = viewStateScope?.startsWith('floating:') === true;
  const toolSurface = toolSurfaceId(layer, docId, whiteboardScopeId, viewStateScope);
  const toolPrefsStorageKey = toolSurfaceStorageKey(PREFS_KEY, toolSurface);
  const [whiteboardSettingsState, setWhiteboardSettingsState] = useState(() => ({
    docId: whiteboardScopeId, value: normalizeWhiteboardFileSettingsOverrides(readJSON(whiteboardDisplaySettingsKey(whiteboardScopeId), {})),
  }));
  const whiteboardDisplayOverrides = whiteboardSettingsState.docId === whiteboardScopeId
    ? whiteboardSettingsState.value
    : normalizeWhiteboardFileSettingsOverrides(readJSON(whiteboardDisplaySettingsKey(whiteboardScopeId), {}));
  const whiteboardDisplay = resolveWhiteboardDisplaySettings(whiteboardFileDefaults as WhiteboardDisplaySettings, whiteboardDisplayOverrides);
  const whiteboardBackground = whiteboardDisplayOverrides.background ?? whiteboardFileDefaults.background ?? boardBackground;
  const whiteboardCustomColor = whiteboardDisplayOverrides.customColor ?? whiteboardFileDefaults.customColor ?? boardCustomColor;
  const whiteboardLineSpacing = whiteboardDisplayOverrides.lineSpacing ?? whiteboardFileDefaults.lineSpacing ?? boardLineSpacing;
  const whiteboardLineColor = whiteboardDisplayOverrides.lineColor ?? whiteboardFileDefaults.lineColor ?? boardLineColor;
  const whiteboardLineOpacity = whiteboardDisplayOverrides.lineOpacity ?? whiteboardFileDefaults.lineOpacity ?? boardLineOpacity;
  const effectiveWhiteboardScrollSettings = normalizeScrollSettings(
    { ...whiteboardFileDefaults.scroll, ...whiteboardDisplayOverrides.scroll },
    whiteboardScrollSettings,
  );
  const updateWhiteboardDisplay = useCallback((patch: Partial<WhiteboardFileSettingsOverrides>) => {
    setWhiteboardSettingsState((current) => ({
      docId: whiteboardScopeId,
      value: patchWhiteboardFileSettingsOverrides(
        current.docId === whiteboardScopeId ? current.value : normalizeWhiteboardFileSettingsOverrides(readJSON(whiteboardDisplaySettingsKey(whiteboardScopeId), {})),
        patch,
        whiteboardFileDefaults,
      ),
    }));
  }, [whiteboardScopeId, whiteboardFileDefaults]);
  const resetWhiteboardSettingsForDocument = useCallback(() => {
    setWhiteboardSettingsState({ docId: whiteboardScopeId, value: {} });
  }, [whiteboardScopeId]);
  const updateWhiteboardAxis = useCallback((scrollAxis: 'vertical' | 'horizontal') => {
    if (layer === 'board' && scrollAxis !== whiteboardDisplay.scrollAxis) {
      const element = containerRef.current;
      const currentLayout = layoutRef.current;
      if (element && currentLayout && viewReadyRef.current) {
        const currentAnchor = capturePageFlowAnchor(currentLayout, element.scrollTop, element.scrollLeft);
        anchor.current = { i: currentAnchor.anchorPage - 1, off: currentAnchor.anchorOffset };
        viewDataRef.current = {
          ...viewDataRef.current,
          scrollTop: element.scrollTop,
          scrollLeft: element.scrollLeft,
          ...currentAnchor,
        };
        pendingWhiteboardAxisPersist.current = true;
      }
    }
    updateWhiteboardDisplay({ scrollAxis });
  }, [layer, whiteboardDisplay.scrollAxis, updateWhiteboardDisplay]);
  useEffect(() => {
    if (whiteboardSettingsState.docId !== whiteboardScopeId) return;
    const key = whiteboardDisplaySettingsKey(whiteboardScopeId);
    if (Object.keys(whiteboardSettingsState.value).length) {
      writeJSON(key, { version: 2, overrides: whiteboardSettingsState.value });
    } else {
      localStorage.removeItem(key);
    }
  }, [whiteboardScopeId, whiteboardSettingsState]);
  const [sourceReferencesState, setSourceReferencesState] = useState(() => ({
    docId: sourceReferenceScopeId, value: readJSON<unknown>(boardPageReferencesKey(sourceReferenceScopeId), {}),
  }));
  const sourceReferences = normalizeBoardPageReferences(
    sourceReferencesState.docId === sourceReferenceScopeId ? sourceReferencesState.value : readJSON<unknown>(boardPageReferencesKey(sourceReferenceScopeId), {}),
    meta?.pageCount ?? 0,
  );
  const updateBoardSourceReference = useCallback((boardPage: number, sourcePage: number | null) => {
    setSourceReferencesState((current) => {
      const source = current.docId === sourceReferenceScopeId
        ? current.value
        : readJSON<unknown>(boardPageReferencesKey(sourceReferenceScopeId), {});
      const references = normalizeBoardPageReferences(source, meta?.pageCount ?? 0);
      return {
        docId: sourceReferenceScopeId,
        value: setBoardPageReference(references, boardPage, sourcePage, meta?.pageCount ?? 0),
      };
    });
  }, [meta?.pageCount, sourceReferenceScopeId]);
  const lastWhiteboardPageSignature = useRef(JSON.stringify(whiteboardPageState.value));
  const [hydratedWhiteboardScope, setHydratedWhiteboardScope] = useState('');
  const whiteboardPages = whiteboardPageState.scopeId === whiteboardScopeId
    ? whiteboardPageState.value.pages
    : normalizeWhiteboardPageState(null, 1, [], [], whiteboardFileDefaults).pages;
  useEffect(() => {
    if (whiteboardPageState.scopeId !== hydratedWhiteboardScope || hydratedWhiteboardScope !== whiteboardScopeId) return;
    writeJSON(whiteboardPageStateKey(whiteboardScopeId), whiteboardPageState.value);
    const signature = JSON.stringify(whiteboardPageState.value);
    if (signature === lastWhiteboardPageSignature.current) return;
    lastWhiteboardPageSignature.current = signature;
    window.dispatchEvent(new CustomEvent('aew:whiteboard-pages-updated', {
      detail: { scopeId: whiteboardScopeId, value: whiteboardPageState.value },
    }));
  }, [hydratedWhiteboardScope, whiteboardPageState, whiteboardScopeId]);
  useEffect(() => {
    const onPagesUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ scopeId?: string; value?: unknown }>).detail;
      if (detail?.scopeId !== whiteboardScopeId || !detail.value) return;
      const value = normalizeWhiteboardPageState(detail.value, 1, [], [], whiteboardFileDefaults);
      lastWhiteboardPageSignature.current = JSON.stringify(value);
      setWhiteboardPageState({ scopeId: whiteboardScopeId, value });
      setHydratedWhiteboardScope(whiteboardScopeId);
    };
    window.addEventListener('aew:whiteboard-pages-updated', onPagesUpdated);
    return () => window.removeEventListener('aew:whiteboard-pages-updated', onPagesUpdated);
  }, [whiteboardFileDefaults, whiteboardScopeId]);
  useEffect(() => {
    if (sourceReferencesState.docId !== sourceReferenceScopeId || !meta?.pageCount) return;
    writeJSON(boardPageReferencesKey(sourceReferenceScopeId), normalizeBoardPageReferences(sourceReferencesState.value, meta.pageCount));
  }, [meta?.pageCount, sourceReferenceScopeId, sourceReferencesState]);
  useEffect(() => {
    const onSharedSourceReferencesUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ scopeId?: string; value?: unknown }>).detail;
      if (detail?.scopeId !== sourceReferenceScopeId || detail.value === undefined) return;
      setSourceReferencesState({
        docId: sourceReferenceScopeId,
        value: meta?.pageCount
          ? normalizeBoardPageReferences(detail.value, meta.pageCount)
          : detail.value,
      });
    };
    window.addEventListener('aew:whiteboard-source-pages-updated', onSharedSourceReferencesUpdated);
    return () => window.removeEventListener('aew:whiteboard-source-pages-updated', onSharedSourceReferencesUpdated);
  }, [meta?.pageCount, sourceReferenceScopeId]);
  const [pageSettingsState, setPageSettingsState] = useState(() => ({ docId, value: readDocumentPageSettings(docId) }));
  useLayoutEffect(() => {
    if (shortcutOwner && viewStateScope) {
      setPageSettingsState({ docId, value: readDocumentPageSettings(docId) });
    }
  }, [docId, shortcutOwner, viewStateScope]);
  const pageSettings = useMemo(
    () => pageSettingsState.docId === docId ? pageSettingsState.value : readDocumentPageSettings(docId),
    [pageSettingsState, docId],
  );
  const setPageSettings = (value: PageSettings) => {
    const requested = { ...DEFAULT_PAGE_SETTINGS, ...value };
    const normalized = normalizePageSettings(requested);
    setPageSettingsState({ docId, value: normalized });
    saveDocumentPageSettings(docId, normalized);
    if (requested.turnMode === 'spread' && requested.scrollDirection === 'horizontal') {
      toast({
        title: t('تم ضبط اتجاه التمرير', 'Scroll direction adjusted'),
        description: t(
          'وضع الصفحتين يعمل بصفوف رأسية؛ تم اختيار التمرير الرأسي بدلًا من الأفقي.',
          'Two-page spread uses vertical rows, so vertical scrolling was selected instead of horizontal.',
        ),
      });
    }
  };
  const setPageRotation = (degrees: number) => {
    pendingLayoutPage.current = page - 1;
    setPageSettings(withPageRotation(pageSettings, page, normalizePageRotation(degrees)));
  };
  const rotationPressTimer = useRef<number | null>(null);
  const rotationPressOrigin = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const suppressRotationClick = useRef(false);
  const clearRotationPressTimer = () => {
    if (rotationPressTimer.current !== null) window.clearTimeout(rotationPressTimer.current);
    rotationPressTimer.current = null;
  };
  useEffect(() => () => {
    if (rotationPressTimer.current !== null) window.clearTimeout(rotationPressTimer.current);
  }, []);
  const [pageSettingsOpen, setPageSettingsOpen] = useState(false);
  const [teacherMenuOpen, setTeacherMenuOpen] = useState(false);
  const [teacherSelectionMode, setTeacherSelectionMode] = useState<Extract<TeacherAction, 'crop' | 'cover'> | null>(null);
  const [teacherSelectionShape, setTeacherSelectionShape] = useState<'rectangle' | 'freehand'>('rectangle');
  const [examQuestionOpen, setExamQuestionOpen] = useState(false);
  const calc = useCalculator();
  const pinchZoomRef = useRef<(factor: number, point?: { clientX: number; clientY: number }) => void>(() => undefined);
  const [scrollSettings, setScrollSettings] = useScrollSettings();
  const activeScrollSettingsRef = useRef(scrollSettings);
  const activeScrollSettings = scrollSettingsForLayer(layer, scrollSettings, effectiveWhiteboardScrollSettings);
  activeScrollSettingsRef.current = activeScrollSettings;
  const [tactInputShortcuts] = useTactInputShortcutSettings();
  const tactGestureActionRef = useRef<
    (action: TactGestureAction, temporary?: boolean, source?: AndroidInputSource) => void | (() => void)
  >(() => undefined);
  const [modeButtonPosition, setModeButtonPosition] = useState(() => readInputModeButtonPosition(
    typeof window === 'undefined' ? null : window.localStorage,
  ));
  const [floatingInputControlVisible, setFloatingInputControlVisible] = useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem(FLOATING_MODE_CONTROL_VISIBLE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(FLOATING_MODE_CONTROL_VISIBLE_KEY, String(floatingInputControlVisible));
    } catch {
      // Keep the control usable when browser storage is unavailable.
    }
  }, [floatingInputControlVisible]);
  const clampModeButtonPosition = useCallback((position: InputModeButtonPosition) => {
    const button = modeButtonRef.current;
    return clampInputModeButtonPosition(
      position,
      { width: window.innerWidth, height: window.innerHeight },
      { width: button?.offsetWidth ?? 176, height: button?.offsetHeight ?? 40 },
    );
  }, []);
  const modeButtonRef = useRef<HTMLButtonElement | null>(null);
  const modeButtonDragRef = useRef<{ pointerId: number; startX: number; startY: number; origin: InputModeButtonPosition; moved: boolean } | null>(null);
  const suppressModeButtonClickRef = useRef(false);
  const clearModeButtonClickTimerRef = useRef<number | null>(null);
  const selectedAnnotationTargetRef = useRef<(target: EventTarget | null) => boolean>(() => false);
  const isSelectedAnnotationTarget = useCallback(
    (target: EventTarget | null) => selectedAnnotationTargetRef.current(target),
    [],
  );
  useEffect(() => {
    const onResize = () => setModeButtonPosition((position) => clampModeButtonPosition(position));
    const onPositionChange = () => setModeButtonPosition(readInputModeButtonPosition(window.localStorage));
    const onStorage = (event: StorageEvent) => {
      if (event.key === INPUT_MODE_BUTTON_POSITION_KEY) onPositionChange();
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('aew:input-mode-button-position-change', onPositionChange);
    window.addEventListener('storage', onStorage);
    onResize();
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('aew:input-mode-button-position-change', onPositionChange);
      window.removeEventListener('storage', onStorage);
      if (clearModeButtonClickTimerRef.current != null) window.clearTimeout(clearModeButtonClickTimerRef.current);
    };
  }, [clampModeButtonPosition]);
  const [horizontalPanLocked, setHorizontalPanLocked] = useState(
    () => readJSON<boolean>(FULLSCREEN_HORIZONTAL_PAN_LOCK_KEY, false) === true,
  );
  const horizontalPanLockedRef = useRef(false);
  const toggleHorizontalPanLock = useCallback(() => {
    setHorizontalPanLocked((current) => {
      const next = current !== true;
      writeJSON(FULLSCREEN_HORIZONTAL_PAN_LOCK_KEY, next);
      return next;
    });
  }, []);

  // Student mode: one tap hides every teaching control and keeps the pen toggle.
  const [studentMode, setStudentMode] = useState(() => readJSON<boolean>(STUDENT_MODE_KEY, false) === true);
  const [studentTouchAt, setStudentTouchAt] = useState<number | null>(null);
  const applyStudentMode = useCallback((next: boolean) => {
    setStudentMode(next);
    writeJSON(STUDENT_MODE_KEY, next);
    window.dispatchEvent(new CustomEvent('aew:student-mode-changed', { detail: { on: next } }));
  }, []);
  const toggleStudentMode = useCallback(() => applyStudentMode(!studentMode), [applyStudentMode, studentMode]);
  useEffect(() => {
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ on?: boolean }>).detail;
      if (typeof detail?.on === 'boolean') setStudentMode(detail.on);
    };
    window.addEventListener('aew:student-mode-changed', onChanged);
    return () => window.removeEventListener('aew:student-mode-changed', onChanged);
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    if (studentMode) root.setAttribute('data-student-mode', 'true');
    else root.removeAttribute('data-student-mode');
    return () => root.removeAttribute('data-student-mode');
  }, [studentMode]);
  useEffect(() => {
    if (!studentMode) {
      setStudentTouchAt(null);
      return;
    }
    let timer: number | null = null;
    const markTouch = () => {
      setStudentTouchAt(Date.now());
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => setStudentTouchAt(null), STUDENT_MODE_ARROW_VISIBLE_MS);
    };
    window.addEventListener('pointerdown', markTouch, true);
    window.addEventListener('touchstart', markTouch, true);
    return () => {
      window.removeEventListener('pointerdown', markTouch, true);
      window.removeEventListener('touchstart', markTouch, true);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [studentMode]);
  const studentArrowState = studentModeArrowState({
    studentMode,
    lastTouchAt: studentTouchAt,
    now: Date.now(),
  });
  const studentExitOpacity = studentModeExitOpacity({
    studentMode,
    lastTouchAt: studentTouchAt,
    now: Date.now(),
  });
  // Hold background PDF raster work during motion while keeping visible-page
  // rendering prioritized for the current scroll speed.
  const scrollMotionRenderHoldRef = useRef(false);
  const androidDragRenderHoldRef = useRef(false);
  const androidFlingRenderHoldRef = useRef(false);
  const androidFlingFrameMeasureRef = useRef<() => void>(() => {});
  const handleAndroidFlingFrame = useCallback(() => androidFlingFrameMeasureRef.current(), []);
  const renderHoldReleaseTimerRef = useRef<number | null>(null);
  const renderMotionUpdateRef = useRef<(state: 'drag' | 'fling' | 'scroll' | null) => void>(() => {});
  const handleScrollMotionStateChange = useCallback((state: 'drag' | 'fling' | null) => {
    renderMotionUpdateRef.current(state);
  }, []);
  const handlePinchZoomStateChange = useCallback((active: boolean) => {
    if (androidAutoInputRouting) setAppPinchZoomHold(active);
  }, [androidAutoInputRouting]);
  useEffect(() => () => {
    if (renderHoldReleaseTimerRef.current !== null) window.clearTimeout(renderHoldReleaseTimerRef.current);
    renderHoldReleaseTimerRef.current = null;
    scrollMotionRenderHoldRef.current = false;
    androidDragRenderHoldRef.current = false;
    androidFlingRenderHoldRef.current = false;
    setPdfRenderHoldForSource(false, undefined, pdfScrollHoldSource);
  }, [pdfScrollHoldSource]);
  const {
    mode: inputMode, changeMode, scrollAxis, setScrollAxis, resetWindowsInput, pointerHandlers,
    androidFingerWritingEnabled, androidFingerOnlyEnabled, cycleAndroidInputMode,
  } = useInputMode(
    (factor, point) => pinchZoomRef.current(factor, point),
    activeScrollSettings,
    pageSettings.dragResistance,
    pageSettings.freeMoving,
    tactInputShortcuts,
    (action, temporary, source) => tactGestureActionRef.current(action, temporary, source),
    shortcutOwner,
    layer === 'board' ? whiteboardDisplay.scrollAxis : undefined,
    updateWhiteboardAxis,
    androidAutoInputRouting,
    windowsDesktopInput,
    isSelectedAnnotationTarget,
    meta?.kind === 'pptx' && layer === 'page' && pageSettings.turnMode !== 'continuous',
    horizontalPanLockedRef,
    handleScrollMotionStateChange,
    handlePinchZoomStateChange,
    handleAndroidFlingFrame,
  );
  const inputModeButtonPressed = androidAutoInputRouting ? androidFingerWritingEnabled : inputMode === 'write';
  // Edge tuck for the pen/hand toggle: near a side edge it hides half past the edge; a tap slides it out first.
  const [modeButtonExpanded, setModeButtonExpanded] = useState(false);
  const modeButtonRetuckRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const modeButtonTuckSide = typeof window === 'undefined' ? null : edgeTuckSide(modeButtonPosition.x, window.innerWidth, 48, 8);
  const modeButtonTucked = modeButtonTuckSide !== null && !modeButtonExpanded && !modeButtonDragRef.current?.moved;
  const scheduleModeButtonRetuck = () => {
    if (modeButtonRetuckRef.current) clearTimeout(modeButtonRetuckRef.current);
    modeButtonRetuckRef.current = setTimeout(() => setModeButtonExpanded(false), EDGE_TUCK_IDLE_MS);
  };
  const modeToggleShowsHand = androidAutoInputRouting ? androidFingerOnlyEnabled : inputMode !== 'write';
  const modeToggleIconUrl = modeToggleShowsHand
    ? (theme === 'dark' ? handModeDarkIconUrl : handModeLightIconUrl)
    : (theme === 'dark' ? penModeDarkIconUrl : penModeLightIconUrl);
  const androidFingerModeStatus = androidFingerOnlyEnabled
    ? t('الإصبع فقط', 'Finger only')
    : androidFingerWritingEnabled ? t('القلم والإصبع', 'Pen + finger') : t('القلم فقط', 'Pen only');
  const androidFingerModeBadge = androidFingerOnlyEnabled
    ? t('إصبع فقط', 'Finger only')
    : androidFingerWritingEnabled ? t('قلم + إصبع', 'Pen + finger') : t('قلم فقط', 'Pen only');
  const androidFingerModeAction = androidFingerOnlyEnabled
    ? t(`الوضع الحالي: ${androidFingerModeStatus}. الإصبع يكتب والقلم لا يرسم. اضغط للتبديل إلى القلم فقط.`, `Current mode: ${androidFingerModeStatus}. Finger writes and the stylus does not draw. Tap to switch to pen only.`)
    : androidFingerWritingEnabled
      ? t(`الوضع الحالي: ${androidFingerModeStatus}. القلم والإصبع يكتبان كلٌ على حدة؛ تُحجب لمسات الإصبع أثناء تماس القلم. اضغط للتبديل إلى الإصبع فقط.`, `Current mode: ${androidFingerModeStatus}. Pen and finger write separately; touch is suppressed while the pen is in contact. Tap for finger only.`)
      : t(`الوضع الحالي: ${androidFingerModeStatus}. القلم يكتب والإصبع للتصفح. اضغط للسماح بكتابة الإصبع.`, `Current mode: ${androidFingerModeStatus}. The stylus writes and touch navigates. Tap to allow finger writing.`);
  const renderInputModeIcon = () => {
    if (!androidAutoInputRouting) return inputMode === 'scroll'
      ? <Hand className="size-3.5" aria-hidden="true" />
      : <PenLine className="size-3.5" aria-hidden="true" />;
    if (androidFingerOnlyEnabled) return <Hand className="size-3.5" aria-hidden="true" />;
    if (!androidFingerWritingEnabled) return <PenLine className="size-3.5" aria-hidden="true" />;
    return <span className="relative inline-grid size-3.5 shrink-0 place-items-center" aria-hidden="true">
      <PenLine className="size-3.5" />
      <span className="absolute -bottom-1 -right-1 grid size-2.5 place-items-center rounded-full bg-background text-foreground shadow-sm ring-1 ring-border">
        <Hand className="size-1.5" />
      </span>
    </span>;
  };
  const remote = useRemote();
  const keys = useMemo(() => Object.fromEntries(ACTIONS.map((a) => [a.id, remote.label(a.id)])) as Record<ActionId, string>, [remote]);
  const hint = (a: ActionId) => (keys[a] ? ` (${keys[a]})` : '');
  // Presenter pointer: separate state; overrides ink without touching the saved Scroll/Write choice.
  const [presenterOn, setPresenterOn] = useState(false);
  const [presenterInputSource, setPresenterInputSource] = useState<AndroidInputSource | null>(null);
  const androidSourceScopedPresenter = androidAutoInputRouting && androidFingerWritingEnabled && !androidFingerOnlyEnabled;
  const lastPresenterToggleSourceRef = useRef<AndroidInputSource>('stylus');
  useEffect(() => {
    if (!androidSourceScopedPresenter) return;
    const rememberPointerSource = (event: PointerEvent) => {
      if (!event.isPrimary) return;
      const source = presenterSourceForPointerType(event.pointerType);
      if (source) lastPresenterToggleSourceRef.current = source;
    };
    window.addEventListener('pointerdown', rememberPointerSource, { capture: true, passive: true });
    return () => window.removeEventListener('pointerdown', rememberPointerSource, true);
  }, [androidSourceScopedPresenter]);
  useEffect(() => {
    if (androidSourceScopedPresenter || !presenterOn || !presenterInputSource) return;
    setPresenterOn(false);
    setPresenterInputSource(null);
    remote.setPresenter({ visible: false });
  }, [androidSourceScopedPresenter, presenterInputSource, presenterOn, remote.setPresenter]);
  const dotVisible = remote.presenter.visible;
  const [penSettings, setPenSettings] = useState<PenSettings>(() => normalizePenSettings(readJSON(PEN_SETTINGS_KEY, DEFAULT_PEN_SETTINGS)));
  const [smartShapeSettings, setSmartShapeSettings] = useState<SmartShapeSettings>(() =>
    loadSmartShapeSettings(readJSON(SMART_SHAPE_SETTINGS_KEY, null), readJSON(LEGACY_SMART_SHAPE_SETTINGS_KEY, null)));
  useEffect(() => {
    const refresh = () => setSmartShapeSettings(loadSmartShapeSettings(
      readJSON(SMART_SHAPE_SETTINGS_KEY, null), readJSON(LEGACY_SMART_SHAPE_SETTINGS_KEY, null),
    ));
    window.addEventListener('aew:smart-shapes-change', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('aew:smart-shapes-change', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  const [pressureCapability, setPressureCapability] = useState<PressureCapability>(() => {
    const saved = readJSON<PressureCapability>('aew:pen-capability', 'undetected');
    return saved === 'available' || saved === 'unavailable' ? saved : 'undetected';
  });
  const [pressureInputReports, setPressureInputReports] = useState(() =>
    normalizePressureInputReports(readJSON(PEN_PRESSURE_REPORTS_KEY, {})));
  const [devicePressureInputReports, setDevicePressureInputReports] = useState(() =>
    normalizeDevicePressureInputReports(
      readJSON(PEN_DEVICE_PRESSURE_REPORTS_KEY, {}),
      readJSON(PEN_PRESSURE_REPORTS_KEY, {}),
    ));
  const [inputDeviceProfile, setInputDeviceProfile] = useState(() =>
    normalizeInputDeviceProfile(readJSON(INPUT_DEVICE_PROFILE_KEY, 'auto')));
  const reportPressureInput = useCallback((report: PressureInputReport) => {
    setPressureInputReports((current) => mergePressureInputReport(current, report));
    const profile = normalizeInputDeviceProfile(readJSON(INPUT_DEVICE_PROFILE_KEY, 'auto'));
    setDevicePressureInputReports((current) => mergeDevicePressureInputReport(current, profile, report));
  }, []);
  useEffect(() => {
    const refresh = () => setInputDeviceProfile(normalizeInputDeviceProfile(readJSON(INPUT_DEVICE_PROFILE_KEY, 'auto')));
    window.addEventListener('aew:input-device-profile-change', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('aew:input-device-profile-change', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  useEffect(() => { writeJSON(PEN_PRESSURE_REPORTS_KEY, pressureInputReports); }, [pressureInputReports]);
  useEffect(() => { writeJSON(PEN_DEVICE_PRESSURE_REPORTS_KEY, devicePressureInputReports); }, [devicePressureInputReports]);
  useEffect(() => { writeJSON('aew:pen-capability', pressureCapability); }, [pressureCapability]);
  const activePressureCapability: PressureCapability =
    devicePressureInputReports[inputDeviceProfile]?.pen?.status === 'variable' ? 'available' : 'undetected';
  const [filesOpen, setFilesOpen] = useState(false);
  const [filesPanelSide, setFilesPanelSide] = useState<'end' | WorkspaceFileDrawerEdge>(
    () => androidAutoInputRouting ? 'right' : 'end',
  );
  const [keepScreenOnEnabled, setKeepScreenOnEnabled] = useState(readAndroidKeepScreenOnPreference);
  useEffect(() => {
    const syncKeepScreenOn = () => setKeepScreenOnEnabled(readAndroidKeepScreenOnPreference());
    window.addEventListener(ANDROID_KEEP_SCREEN_ON_CHANGED_EVENT, syncKeepScreenOn);
    return () => window.removeEventListener(ANDROID_KEEP_SCREEN_ON_CHANGED_EVENT, syncKeepScreenOn);
  }, []);
  const libraryFilePointerDrag = useRef<WorkspaceFileCardPointerDrag | null>(null);
  const suppressFileOpenClick = useRef(false);
  useEffect(() => {
    if (!shortcutOwner) return;
    const onToggleLibraryFiles = (event: Event) => {
      const edge = (event as CustomEvent<{ edge?: WorkspaceFileDrawerEdge }>).detail?.edge;
      if (!edge) { setFilesOpen((open) => !open); return; }
      setFilesPanelSide(edge);
      setFilesOpen((open) => !(open && filesPanelSide === edge));
    };
    const onCloseLibraryFiles = () => setFilesOpen(false);
    window.addEventListener('aew:toggle-library-files', onToggleLibraryFiles);
    window.addEventListener('aew:close-library-files', onCloseLibraryFiles);
    return () => {
      window.removeEventListener('aew:toggle-library-files', onToggleLibraryFiles);
      window.removeEventListener('aew:close-library-files', onCloseLibraryFiles);
    };
  }, [filesPanelSide, shortcutOwner]);
  useEffect(() => {
    if (!filesOpen) return;
    const closeLibraryFilesFromDocumentSurface = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-testid="files-sidebar"]')) return;
      if (target.closest('[data-testid="workspace-scroll"], [data-testid^="page-slot-"]')) {
        setFilesOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeLibraryFilesFromDocumentSurface, true);
    return () => document.removeEventListener('pointerdown', closeLibraryFilesFromDocumentSurface, true);
  }, [filesOpen]);
  const beginLibraryFilePointerDrag = (docId: string, event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    suppressFileOpenClick.current = false;
    event.stopPropagation();
    const drag: WorkspaceFileCardPointerDrag = {
      docId, pointerId: event.pointerId, pointerType: event.pointerType,
      x: event.clientX, y: event.clientY, lastY: event.clientY,
      moved: false, drawerClosed: false, touchArmed: event.pointerType !== 'touch',
      holdTimer: null, phase: 'pending',
    };
    libraryFilePointerDrag.current = drag;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Continue with pointer events when capture is unavailable.
    }
    if (event.pointerType === 'touch') {
      drag.holdTimer = window.setTimeout(() => {
        if (libraryFilePointerDrag.current === drag && drag.phase === 'pending') drag.touchArmed = true;
      }, WORKSPACE_FILE_CARD_TOUCH_HOLD_MS);
    }
  };
  const moveLibraryFilePointerDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = libraryFilePointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (drag.phase === 'scrolling') {
      const list = event.currentTarget.closest<HTMLElement>('[data-testid="files-sidebar-grid"]');
      if (list) list.scrollTop -= event.clientY - drag.lastY;
      drag.lastY = event.clientY;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (drag.phase === 'cancelled') {
      event.stopPropagation();
      return;
    }
    if (drag.phase === 'pending' && drag.pointerType === 'touch' && !drag.touchArmed) {
      event.stopPropagation();
      const intent = classifyWorkspaceFileCardTouchMove(dx, dy);
      if (intent === 'pending') return;
      if (drag.holdTimer !== null) window.clearTimeout(drag.holdTimer);
      drag.holdTimer = null;
      if (intent === 'scroll') {
        drag.phase = 'scrolling';
        drag.lastY = event.clientY;
        const list = event.currentTarget.closest<HTMLElement>('[data-testid="files-sidebar-grid"]');
        if (list) list.scrollTop -= dy;
        suppressFileOpenClick.current = true;
      } else {
        drag.phase = 'cancelled';
        suppressFileOpenClick.current = true;
      }
      event.preventDefault();
      return;
    }
    if (drag.phase === 'pending' && Math.hypot(dx, dy) >= WORKSPACE_FILE_CARD_DRAG_THRESHOLD_PX) {
      if (drag.holdTimer !== null) window.clearTimeout(drag.holdTimer);
      drag.holdTimer = null;
      drag.phase = 'dragging';
      drag.moved = true;
    }
    if (drag.phase !== 'dragging') {
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const drawer = event.currentTarget.closest<HTMLElement>('[data-testid="files-sidebar"]');
    if (shouldCloseWorkspaceFileDrawerOnDragOut(
      event.clientX,
      event.clientY,
      drawer?.getBoundingClientRect(),
      drag.drawerClosed,
    )) {
      drag.drawerClosed = true;
      setFilesOpen(false);
    }
    onLibraryFileDrag?.(drag.docId, event.clientX, event.clientY, 'move');
  };
  const finishLibraryFilePointerDrag = (event: ReactPointerEvent<HTMLElement>, cancelled = false) => {
    const drag = libraryFilePointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    if (drag.holdTimer !== null) window.clearTimeout(drag.holdTimer);
    if (drag.phase === 'dragging' && drag.moved) {
      event.preventDefault();
      onLibraryFileDrag?.(drag.docId, event.clientX, event.clientY, cancelled ? 'cancel' : 'drop');
      suppressFileOpenClick.current = true;
    } else if (drag.phase === 'scrolling' || drag.phase === 'cancelled') {
      suppressFileOpenClick.current = true;
    }
    libraryFilePointerDrag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const [mainToolbarCustomizeOpen, setMainToolbarCustomizeOpen] = useState(false);
  const [mainToolbarExpanded, setMainToolbarExpanded] = useState(() =>
    !hideMainToolbarInline && readJSON<Partial<ToolbarState>>(TB_KEY, {}).style !== 'compact',
  );
  const [mainToolbarDrawerStage, setMainToolbarDrawerStage] = useState(() =>
    !hideMainToolbarInline && readJSON<Partial<ToolbarState>>(TB_KEY, {}).style !== 'compact' ? 2 : 0,
  );
  const [fileToolsToggleTop, setFileToolsToggleTop] = useState(44);
  const fileToolsPullRef = useRef<{
    pointerId: number;
    startX: number;
    startStage: number;
    moved: boolean;
  } | null>(null);
  const suppressFileToolsToggleClickRef = useRef(false);
  const [toolbarViewportWidth, setToolbarViewportWidth] = useState(1440);
  const mainToolbarRef = useRef<HTMLElement>(null);
  const imageImportInputRef = useRef<HTMLInputElement>(null);
  const bottomDrawerPointerGestureRef = useRef<BottomDrawerPointerGesture | null>(null);
  const bottomDrawerSuppressClickRef = useRef(false);
  const readerControlsScrollGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startScrollLeft: number;
    dragging: boolean;
  } | null>(null);
  const readerControlsScrollSuppressClickRef = useRef(false);
  const [readerControls, setReaderControls] = useState<ReaderControlsState>(() => {
    const saved = readJSON<Partial<ReaderControlsState>>(READER_CONTROLS_KEY, {});
    const legacyCollapsed = saved.collapsed === true || readJSON<boolean>(BOTTOM_STATUS_KEY, false);
    const visibility = normalizeReaderControlsVisibility(saved, legacyCollapsed);
    return {
      position: 'top-right', direction: 'left',
      ...saved,
      ...visibility,
      collapsed: visibility.collapseLevel < 2,
    };
  });
  useLayoutEffect(() => {
    if (!shortcutOwner) return;
    const saved = readJSON<Partial<ReaderControlsState>>(READER_CONTROLS_KEY, {});
    const legacyCollapsed = saved.collapsed === true || readJSON<boolean>(BOTTOM_STATUS_KEY, false);
    const visibility = normalizeReaderControlsVisibility(saved, legacyCollapsed);
    setReaderControls((current) => ({
      ...current,
      ...saved,
      ...visibility,
      collapsed: visibility.collapseLevel < 2,
    }));
  }, [shortcutOwner]);
  useEffect(() => {
    if (!shortcutOwner) return;
    writeJSON(READER_CONTROLS_KEY, readerControls);
    writeJSON(BOTTOM_STATUS_KEY, readerControls.collapsed);
  }, [readerControls, shortcutOwner]);
  const [libraryDocs, setLibraryDocs] = useState<DocMeta[]>([]);
  const [fileQuery, setFileQuery] = useState('');
  // The route owns the single fullscreen state shared by every open pane.
  const isFs = isFullscreen;
  const previousFullscreen = useRef(isFs);
  const containerRef = useRef<HTMLDivElement>(null);
  const [toolbarReaderInsets, setToolbarReaderInsets] = useState<ToolbarReaderInsets>(NO_TOOLBAR_READER_INSETS);
  const toolbarReaderInsetsRef = useRef(toolbarReaderInsets);
  toolbarReaderInsetsRef.current = toolbarReaderInsets;
  const toolbarInsetReflowPending = useRef(false);
  useLayoutEffect(() => {
    const reader = containerRef.current;
    if (!reader) return;
    let frame = 0;
    let observedToolbar: HTMLElement | null = null;
    let stopObservingToolbarTransitions: (() => void) | null = null;
    const resizeObserver = new ResizeObserver(scheduleMeasure);
    const toolbarAttributesObserver = new MutationObserver(scheduleMeasure);
    const findToolbar = () => document.querySelector<HTMLElement>(
      '[data-testid="floating-toolbar"][data-toolbar-style="compact"]',
    );
    const measure = () => {
      const toolbar = findToolbar();
      if (toolbar !== observedToolbar) {
        if (observedToolbar) {
          resizeObserver.unobserve(observedToolbar);
          toolbarAttributesObserver.disconnect();
          stopObservingToolbarTransitions?.();
          stopObservingToolbarTransitions = null;
        }
        observedToolbar = toolbar;
        if (toolbar) {
          resizeObserver.observe(toolbar);
          // Position changes are animated; ResizeObserver does not report them.
          // Re-measure at the final dock position so the PDF inset matches the bar.
          stopObservingToolbarTransitions = observeToolbarPositionTransitions(toolbar, scheduleMeasure);
          toolbarAttributesObserver.observe(toolbar, {
            attributes: true,
            attributeFilter: ['data-toolbar-dock', 'data-toolbar-dragging', 'data-toolbar-collapsed', 'data-toolbar-hidden', 'style'],
          });
        }
      }
      const currentInsets = toolbarReaderInsetsRef.current;
      const readerRect = restoreUninsetReaderRect(reader.getBoundingClientRect(), currentInsets);
      const toolbarRect = toolbar?.getBoundingClientRect();
      const shouldReserveReader = shouldReserveToolbarReaderSpace(layer, meta?.kind);
      const floatingBarInsets = shouldReserveReader && toolbar && toolbarRect
        && toolbar.dataset.toolbarHidden !== 'true'
        ? computeToolbarReaderInsets({
          dock: toolbar.dataset.toolbarDock,
          dragging: toolbar.dataset.toolbarDragging === 'true',
          toolbar: toolbarRect,
          reader: readerRect,
        })
        : NO_TOOLBAR_READER_INSETS;
      // The Windows control bar is a separate overlay and never reserves reader
      // width; only the measured annotation toolbar overlap affects the PDF.
      const insets: ToolbarReaderInsets = floatingBarInsets;
      const insetsChanged = Math.abs(currentInsets.top - insets.top) >= 1
        || Math.abs(currentInsets.right - insets.right) >= 1
        || Math.abs(currentInsets.bottom - insets.bottom) >= 1
        || Math.abs(currentInsets.left - insets.left) >= 1;
      if (insetsChanged) {
        const width = Math.max(0, reader.clientWidth + currentInsets.left + currentInsets.right - insets.left - insets.right);
        const height = Math.max(0, reader.clientHeight + currentInsets.top + currentInsets.bottom - insets.top - insets.bottom);
        if (Math.abs(width - reader.clientWidth) >= 1 || Math.abs(height - reader.clientHeight) >= 1) {
          toolbarInsetReflowPending.current = true;
          setBox((current) => current.w === width && current.h === height ? current : { w: width, h: height });
        }
        setToolbarReaderInsets(insets);
      }
    };
    function scheduleMeasure() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }
    resizeObserver.observe(reader);
    window.addEventListener('resize', scheduleMeasure);
    document.addEventListener('fullscreenchange', scheduleMeasure);
    window.addEventListener('aew:floating-toolbar-state-change', scheduleMeasure);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      toolbarAttributesObserver.disconnect();
      stopObservingToolbarTransitions?.();
      window.removeEventListener('resize', scheduleMeasure);
      document.removeEventListener('fullscreenchange', scheduleMeasure);
      window.removeEventListener('aew:floating-toolbar-state-change', scheduleMeasure);
    };
  }, [isFs, layer, meta?.kind, shortcutOwner]);
  const layoutRef = useRef<Layout | null>(null);
  const fullscreenEntryAnchor = useRef<PdfPageAnchor | null>(null);
  const fullscreenAnchor = useRef<PdfPageAnchor>({ x: 0.5, y: 0.5 });
  const pendingFullscreenAnchor = useRef<PdfPageAnchor | null>(null);
  const fullscreenFitReferencePage = useRef(initialLayerView.page);
  const fullscreenScrollDrivenPage = useRef<number | null>(null);
  const pendingFullscreenPageJump = useRef<number | null>(null);
  const smoothFullscreenPageTarget = useRef<number | null>(null);
  const lastFullscreenLayout = useRef<Layout | null>(null);
  const pendingZoomAnchor = useRef<{
    page: number; anchor: PdfPageAnchor; viewportX: number; viewportY: number;
  } | null>(null);
  const pendingNormalScrollRestore = useRef<{
    pageChanged: boolean; scrollTop: number; scrollLeft: number; anchorPage: number; anchorOffset: number; fit: LayerFitMode;
  } | null>(null);
  const fullscreenSessionView = useRef<{
    docId: string; page: number; zoom: number; fit: LayerFitMode; anchor: PdfPageAnchor;
  } | null>(null);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void listDocs().then((docs) => {
        if (alive) setLibraryDocs(docs.sort((a, b) => (b.openedAt ?? b.updatedAt) - (a.openedAt ?? a.updatedAt)));
      }).catch(() => undefined);
    };
    refresh();
    const unsubscribe = onLibraryChange(refresh);
    return () => { alive = false; unsubscribe(); };
  }, []);
  // documentElement is the fullscreen root so toolbar, dialogs (portals) and calculator stay visible.
  const toggleFullscreen = useCallback(() => {
    if (getSoftFullscreen()) {
      setSoftFullscreen(false);
      syncNativeWindowFullscreen(false);
      return;
    }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else {
      const container = containerRef.current;
      const slot = container?.querySelector<HTMLElement>('[data-current-page="true"]');
      if (container && slot) {
        const viewport = container.getBoundingClientRect();
        const pageRect = slot.getBoundingClientRect();
        fullscreenEntryAnchor.current = {
          x: Math.max(0, Math.min(1, (viewport.left + viewport.width / 2 - pageRect.left) / Math.max(1, pageRect.width))),
          y: Math.max(0, Math.min(1, (viewport.top + viewport.height / 2 - pageRect.top) / Math.max(1, pageRect.height))),
        };
      }
      // The Android app's WebView refuses the Fullscreen API (see soft-fullscreen.ts), so use the soft mode there.
      if (isAndroidAppRuntime(isTauri())) {
        setSoftFullscreen(true);
        syncNativeWindowFullscreen(true);
      }
      else document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  }, []);
  useEffect(() => {
    if (fullscreenRestoreAttempted.current || !viewReady || !shortcutOwner) return;
    fullscreenRestoreAttempted.current = true;
    if (initialView.fullscreen !== true || isFs) return;

    let active = true;
    const useSoftFullscreenFallback = () => {
      if (!active) return;
      fullscreenRestorePending.current = true;
      setSoftFullscreen(true);
      syncNativeWindowFullscreen(true);
    };
    if (isAndroidAppRuntime(isTauri())) {
      useSoftFullscreenFallback();
      return () => { active = false; };
    }
    const fullscreenRoot = document.documentElement;
    if (typeof fullscreenRoot.requestFullscreen !== 'function') {
      useSoftFullscreenFallback();
      return () => { active = false; };
    }
    fullscreenRestorePending.current = true;
    void fullscreenRoot.requestFullscreen().catch(useSoftFullscreenFallback);
    return () => { active = false; };
  }, [initialView.fullscreen, isFs, shortcutOwner, viewReady]);
  useEffect(() => {
    if (pane !== 'primary') return;
    const onTogglePrimaryFullscreen = () => toggleFullscreen();
    window.addEventListener('aew:toggle-primary-pdf-fullscreen', onTogglePrimaryFullscreen);
    return () => window.removeEventListener('aew:toggle-primary-pdf-fullscreen', onTogglePrimaryFullscreen);
  }, [pane, toggleFullscreen]);
  useEffect(() => {
    if (!shortcutOwner) return;
    const onToggleWorkspaceFullscreen = () => toggleFullscreen();
    window.addEventListener('aew:toggle-workspace-fullscreen', onToggleWorkspaceFullscreen);
    return () => window.removeEventListener('aew:toggle-workspace-fullscreen', onToggleWorkspaceFullscreen);
  }, [shortcutOwner, toggleFullscreen]);
  const togglePresenter = useCallback(() => {
    if (androidSourceScopedPresenter) {
      if (presenterOn && remote.presenter.visible) {
        setPresenterOn(false);
        setPresenterInputSource(null);
        remote.setPresenter({ visible: false });
      } else {
        if (!presenterOn) {
          setPresenterInputSource(lastPresenterToggleSourceRef.current);
          setPresenterOn(true);
        } else if (!presenterInputSource) {
          setPresenterInputSource(lastPresenterToggleSourceRef.current);
        }
        remote.setPresenter({ visible: true });
      }
      return;
    }
    if (!presenterOn) { setPresenterOn(true); remote.setPresenter({ visible: true }); }
    else if (!remote.presenter.visible) remote.setPresenter({ visible: true });
    else { setPresenterOn(false); remote.setPresenter({ visible: false }); }
  }, [androidSourceScopedPresenter, presenterInputSource, presenterOn, remote.presenter.visible, remote.setPresenter]);
  const stopPresenter = useCallback(() => {
    if (!presenterOn && !remote.presenter.visible) return;
    setPresenterOn(false);
    setPresenterInputSource(null);
    remote.setPresenter({ visible: false });
  }, [presenterOn, remote.presenter.visible, remote.setPresenter]);
  const switchInputMode = useCallback((next: InputMode) => {
    stopPresenter();
    changeMode(next);
  }, [changeMode, stopPresenter]);
  const clearPointer = useCallback(() => remote.setPresenter({ visible: false }), [remote]);

  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pptxRenderer, setPptxRenderer] = useState<PptxRenderer | null>(null);
  const [imageNoteUrl, setImageNoteUrl] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Size[] | null>(null);
  const pptxAnnotationsKey = `aew:pptx-annotations-visible:${docId}`;
  const [pptxAnnotationsVisible, setPptxAnnotationsVisible] = useState(() =>
    readJSON<unknown>(pptxAnnotationsKey, true) !== false);
  const [hasDocumentRecovery, setHasDocumentRecovery] = useState(false);
  const [hasPdfRecovery, setHasPdfRecovery] = useState(false);
  const [pptxActionsOpen, setPptxActionsOpen] = useState(false);
  const [pptxTransitionRequest, setPptxTransitionRequest] = useState<{
    fromPage: number; toPage: number; id: number;
  } | null>(null);
  const pptxTransitionId = useRef(0);
  const lastPptxTransitionRequest = useRef<{ fromPage: number; toPage: number } | null>(null);
  const activePptxTransitionId = useRef<number | null>(null);
  const requestPptxTransition = useCallback((fromPage: number, toPage: number) => {
    if (meta?.kind !== 'pptx' || fromPage === toPage) return;
    const previous = lastPptxTransitionRequest.current;
    if (previous?.fromPage === fromPage && previous.toPage === toPage) return;
    lastPptxTransitionRequest.current = { fromPage, toPage };
    // Navigation is immediate; cancel animation work if another jump arrives mid-transition.
    if (
      Math.abs(toPage - fromPage) !== 1
      || activePptxTransitionId.current !== null
    ) {
      activePptxTransitionId.current = null;
      setPptxTransitionRequest(null);
      return;
    }
    const id = ++pptxTransitionId.current;
    activePptxTransitionId.current = id;
    setPptxTransitionRequest({ fromPage, toPage, id });
  }, [meta?.kind]);
  const completePptxTransition = useCallback((id: number) => {
    if (activePptxTransitionId.current === id) activePptxTransitionId.current = null;
    setPptxTransitionRequest((current) => current?.id === id ? null : current);
  }, []);
  useEffect(() => {
    activePptxTransitionId.current = null;
    lastPptxTransitionRequest.current = null;
    setPptxTransitionRequest(null);
  }, [docId]);
  const [pptxExportBusy, setPptxExportBusy] = useState<null | 'pdf' | 'pptx'>(null);
  const [whiteboardExportOpen, setWhiteboardExportOpen] = useState(false);
  const [whiteboardExportBusy, setWhiteboardExportBusy] = useState(false);
  const [whiteboardPageManagerOpen, setWhiteboardPageManagerOpen] = useState(false);
  const [imageInsertBusy, setImageInsertBusy] = useState(false);
  const [stickerLibraryOpen, setStickerLibraryOpen] = useState(false);
  const [whiteboardPdfImportProgress, setWhiteboardPdfImportProgress] = useState<{ done: number; total: number } | null>(null);
  const [pdfAnnotationExportOpen, setPdfAnnotationExportOpen] = useState(false);
  const [pdfAnnotationExportBusy, setPdfAnnotationExportBusy] = useState(false);
  const [pdfAnnotationExportProgress, setPdfAnnotationExportProgress] = useState({ done: 0, total: 0 });
  const [androidNativePdfBusy, setAndroidNativePdfBusy] = useState(false);
  const [androidNativePdfAttached, setAndroidNativePdfAttached] = useState(false);
  const [androidNativePdfLayer, setAndroidNativePdfLayer] = useState<Layer | null>(null);
  const nativeBoardSourceSignatureRef = useRef('');
  const pendingNativeViewportAnnotationsRef = useRef(new Map<string, AnnObj[]>());
  const nativeViewportAnnotationWarningRef = useRef(false);
  const [androidNativePdfPreference, setAndroidNativePdfPreference] = useState<AndroidNativePdfReaderPreference>('native');
  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime() || !miniWhiteboardState.hydrated
      || miniWhiteboardState.docId !== docId || androidNativePdfPreference !== 'native'
      || !androidNativePdfAttached || androidNativePdfLayer !== 'page' || layer !== 'page'
    ) return;
    let active = true;
    void resolveNativeMiniWhiteboardBackgrounds(miniWhiteboardExtensions).then((extensions) => {
      if (!active) return;
      if (!setAndroidNativePdfMiniWhiteboards(nativeViewportId, extensions)) {
        throw new Error('العارض الأصلي لم يقبل إعدادات السبورات المصغرة.');
      }
    }).catch((error: unknown) => {
      if (!active) return;
      toast({
        title: t('تعذر تجهيز السبورة المصغرة في العارض الأصلي', 'Could not prepare Mini Whiteboard in native viewer'),
        description: error instanceof Error ? error.message : undefined,
        variant: 'destructive',
      });
    });
    return () => { active = false; };
  }, [
    androidNativePdfAttached, androidNativePdfLayer, androidNativePdfPreference, docId, layer,
    miniWhiteboardExtensions, miniWhiteboardState.docId, miniWhiteboardState.hydrated, nativeViewportId, t, toast,
  ]);
  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime() || androidNativePdfPreference !== 'native'
      || !androidNativePdfAttached || androidNativePdfLayer !== 'page' || layer !== 'page'
    ) return;
    for (const extension of miniWhiteboardExtensions) {
      if (!updateAndroidNativePdfMiniWhiteboardAnnotations(
        nativeViewportId,
        extension.id,
        miniExtensionInkById[extension.id] ?? [],
      )) {
        console.warn('Native Mini Whiteboard annotation snapshot was not accepted:', extension.id);
      }
    }
  }, [
    androidNativePdfAttached, androidNativePdfLayer, androidNativePdfPreference, docId, layer,
    miniExtensionInkById, miniWhiteboardExtensions, nativeViewportId,
  ]);
  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime() || androidNativePdfPreference !== 'native'
      || !androidNativePdfAttached || androidNativePdfLayer !== 'page' || layer !== 'page'
    ) return;
    if (!setAndroidNativePdfMiniWhiteboardPlacementMode(nativeViewportId, miniWhiteboardPlacementActive)) {
      if (miniWhiteboardPlacementActive) {
        toast({
          title: t('تعذر تفعيل وضع إضافة السبورة المصغرة', 'Could not activate Mini Whiteboard placement'),
          description: t('أعد المحاولة بعد اكتمال فتح العارض الأصلي.', 'Try again after the native viewer finishes opening.'),
          variant: 'destructive',
        });
      }
    }
  }, [
    androidNativePdfAttached, androidNativePdfLayer, androidNativePdfPreference, layer, miniWhiteboardPlacementActive,
    nativeViewportId, t, toast,
  ]);
  const [annotationClearPrompt, setAnnotationClearPrompt] = useState<'page' | 'pdf' | 'document' | null>(null);
  const initialPage = initialLayerView.page;
  const [page, setPage] = useState(initialPage);
  const [pageJumpPreview, setPageJumpPreview] = useState<number | null>(null);
  const pageJumpPreviewTargetRef = useRef<number | null>(null);
  useEffect(() => {
    pageJumpPreviewTargetRef.current = null;
    setPageJumpPreview(null);
  }, [docId]);
  useEffect(() => {
    if (pageJumpPreviewTargetRef.current !== null && pageJumpPreviewTargetRef.current !== page) {
      pageJumpPreviewTargetRef.current = null;
      setPageJumpPreview(null);
    }
  }, [page]);
  const pageRef = useRef(page);
  pageRef.current = page;
  const currentPageRotation = pageRotationForPage(pageSettings, page);
  const [pageRotationDraft, setPageRotationDraft] = useState(currentPageRotation);
  useEffect(() => setPageRotationDraft(currentPageRotation), [currentPageRotation]);
  const [translatorOpen, setTranslatorOpen] = useState(false);
  const [translatorSelectionActive, setTranslatorSelectionActive] = useState(false);
  const [translatorForceOcr, setTranslatorForceOcr] = useState(false);
  const [nativePdfTextSelectionRequest, setNativePdfTextSelectionRequest] = useState<NativePdfTextSelectionRequest | null>(null);
  const nativePdfTextSelectionRequestIdRef = useRef(0);
  const pendingNativePdfTextSelectionsRef = useRef(new Map<number, NativePdfTextSelectionRequest>());
  const nativeTeacherCropRequestIdRef = useRef(0);
  const pendingNativeTeacherCropRef = useRef<{
    id: number;
    docId: string;
    points: number[];
    pageNumber: number;
    pageWidth: number;
    pageHeight: number;
  } | null>(null);
  const [nativePdfTextSelectionProcessing, setNativePdfTextSelectionProcessing] = useState(false);
  const [translatorSelectedText, setTranslatorSelectedText] = useState('');
  const [translatorSelectionSource, setTranslatorSelectionSource] = useState<'pdf-text' | 'ocr' | null>(null);
  const [translatorQuery, setTranslatorQuery] = useState('');
  const [translatorMode, setTranslatorMode] = useState<TranslatorMode>(() =>
    readJSON<unknown>('aew:translator-mode', 'offline') === 'external' ? 'external' : 'offline',
  );
  const [translatorSpeechRate, setTranslatorSpeechRate] = useState(() => {
    const stored = readJSON<unknown>('aew:translator-speech-rate', 1);
    return typeof stored === 'number' && Number.isFinite(stored)
      ? Math.max(0.75, Math.min(1.5, Math.round(stored * 4) / 4))
      : 1;
  });
  const [translatorEntries, setTranslatorEntries] = useState<TranslatorEntry[]>([]);
  const [translatorHistory, setTranslatorHistory] = useState<TranslatorHistoryItem[]>([]);
  const [translatorLocalMatches, setTranslatorLocalMatches] = useState<TranslatorEntry[]>([]);
  const [translatorBuiltinMatches, setTranslatorBuiltinMatches] = useState<TranslatorEntry[]>([]);
  const [arabTermEnabled, setArabTermEnabled] = useState(() => readArabTermSettings().enabled);
  const [arabTermMatches, setArabTermMatches] = useState<ArabTermSearchResult[]>([]);
  const [arabTermSearchState, setArabTermSearchState] = useState<'idle' | 'loading' | 'ready' | 'not-installed' | 'error'>('idle');
  const [arabTermSearchError, setArabTermSearchError] = useState<string | null>(null);
  const [translatorDictionaryState, setTranslatorDictionaryState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [translatorDictionaryError, setTranslatorDictionaryError] = useState<string | null>(null);
  const dictionaryWorkerRef = useRef<Worker | null>(null);
  const dictionaryRequestIdRef = useRef(0);
  const arabTermWorkerRef = useRef<Worker | null>(null);
  const arabTermRequestIdRef = useRef(0);
  const lastTranslatorHistoryRef = useRef<{ query: string; source: TranslatorHistoryItem['source'] } | null>(null);
  const [speechVoiceRevision, setSpeechVoiceRevision] = useState(0);

  useEffect(() => {
    const refreshArabTermSetting = () => setArabTermEnabled(readArabTermSettings().enabled);
    window.addEventListener(ARABTERM_SETTINGS_EVENT, refreshArabTermSetting);
    window.addEventListener('storage', refreshArabTermSetting);
    return () => {
      window.removeEventListener(ARABTERM_SETTINGS_EVENT, refreshArabTermSetting);
      window.removeEventListener('storage', refreshArabTermSetting);
    };
  }, []);

  const refreshTranslatorData = useCallback(async () => {
    const [entries, history] = await Promise.all([listDictionaryEntries(), listTranslatorHistory()]);
    setTranslatorEntries(entries);
    setTranslatorHistory(history);
  }, []);

  const openTranslator = useCallback(() => {
    if (meta?.kind !== 'pdf' || layer !== 'page') return;
    pendingNativePdfTextSelectionsRef.current.clear();
    nativePdfTextSelectionRequestIdRef.current += 1;
    setTranslatorSelectionActive(false);
    setTranslatorForceOcr(false);
    setNativePdfTextSelectionRequest(null);
    setNativePdfTextSelectionProcessing(false);
    setTranslatorSelectedText('');
    setTranslatorSelectionSource(null);
    setTranslatorQuery('');
    setTranslatorOpen(true);
  }, [layer, meta?.kind]);

  const startOcrSelection = useCallback(() => {
    if (meta?.kind !== 'pdf' || layer !== 'page') return;
    pendingNativePdfTextSelectionsRef.current.clear();
    nativePdfTextSelectionRequestIdRef.current += 1;
    setTranslatorOpen(false);
    setTranslatorSelectionActive(true);
    setTranslatorForceOcr(true);
    setNativePdfTextSelectionRequest(null);
    setNativePdfTextSelectionProcessing(false);
    setTranslatorSelectedText('');
    setTranslatorSelectionSource(null);
    setTranslatorQuery('');
  }, [layer, meta?.kind]);

  const closeTranslator = useCallback(() => {
    pendingNativePdfTextSelectionsRef.current.clear();
    nativePdfTextSelectionRequestIdRef.current += 1;
    setTranslatorOpen(false);
    setTranslatorSelectionActive(false);
    setTranslatorForceOcr(false);
    setNativePdfTextSelectionRequest(null);
    setNativePdfTextSelectionProcessing(false);
    setTranslatorSelectedText('');
    setTranslatorSelectionSource(null);
  }, []);

  const handleTranslatorTextSelected = useCallback((text: string, source: 'pdf-text' | 'ocr') => {
    const cleaned = text.trim();
    if (!cleaned) return;
    setTranslatorSelectedText(cleaned);
    setNativePdfTextSelectionProcessing(false);
    setTranslatorSelectionSource(source);
    lastTranslatorHistoryRef.current = { query: cleaned, source };
    setTranslatorQuery(cleaned);
    void addTranslatorHistory(cleaned, source).then(refreshTranslatorData).catch((error: unknown) => {
      setTranslatorDictionaryError(error instanceof Error ? error.message : t('تعذر حفظ سجل البحث محليًا.', 'Could not save lookup history locally.'));
    });
  }, [refreshTranslatorData, t]);

  const handleNativePdfTextSelectionRequestHandled = useCallback((requestId: number) => {
    setNativePdfTextSelectionRequest((current) => current?.id === requestId ? null : current);
  }, []);

  const handleNativePdfTextSelectionError = useCallback((message: string) => {
    setNativePdfTextSelectionProcessing(false);
    toast({ title: message, variant: 'destructive' });
  }, [toast]);

  useEffect(() => {
    if (!translatorOpen || meta?.kind !== 'pdf' || layer !== 'page') return;
    let cancelled = false;
    void refreshTranslatorData().catch((error: unknown) => {
      if (cancelled) return;
      setTranslatorDictionaryState('error');
      setTranslatorDictionaryError(error instanceof Error
        ? error.message
        : t('تعذر فتح قاموسك المحلي.', 'Could not open your local dictionary.'));
    });
    return () => { cancelled = true; };
  }, [docId, layer, meta?.kind, refreshTranslatorData, t, translatorOpen]);

  useEffect(() => {
    if (!translatorOpen || meta?.kind !== 'pdf' || layer !== 'page') {
      const worker = dictionaryWorkerRef.current;
      dictionaryWorkerRef.current = null;
      worker?.terminate();
      setTranslatorBuiltinMatches([]);
      setTranslatorDictionaryState('idle');
      return;
    }
    const query = translatorQuery.trim();
    if (!query) {
      setTranslatorBuiltinMatches([]);
      setTranslatorLocalMatches([]);
      setTranslatorDictionaryState('idle');
      setTranslatorDictionaryError(null);
      return;
    }
    const requestId = ++dictionaryRequestIdRef.current;
    setTranslatorDictionaryState('loading');
    setTranslatorDictionaryError(null);
    let worker = dictionaryWorkerRef.current;
    if (!worker) {
      worker = new Worker(new URL('../workers/freedict-search.worker.ts', import.meta.url), { type: 'module' });
      dictionaryWorkerRef.current = worker;
    }
    const activeWorker = worker;
    activeWorker.onmessage = (event: MessageEvent<{
      requestId: number;
      type: 'results' | 'error';
      entries?: FreeDictEntry[];
      message?: string;
    }>) => {
      if (event.data.requestId !== dictionaryRequestIdRef.current) return;
      if (event.data.type === 'error') {
        setTranslatorBuiltinMatches([]);
        setTranslatorDictionaryState('error');
        setTranslatorDictionaryError(event.data.message ?? t('تعذر البحث في القاموس المحلي.', 'Could not search the offline dictionary.'));
      } else {
        setTranslatorBuiltinMatches((event.data.entries ?? []) as TranslatorEntry[]);
        setTranslatorDictionaryState('ready');
        setTranslatorDictionaryError(null);
      }
    };
    activeWorker.onerror = () => {
      if (requestId !== dictionaryRequestIdRef.current) return;
      setTranslatorDictionaryState('error');
      setTranslatorDictionaryError(t('توقف عامل القاموس المحلي. أعد فتح اللوحة للمحاولة.', 'The offline dictionary worker stopped. Reopen the panel to retry.'));
      activeWorker.terminate();
      if (dictionaryWorkerRef.current === activeWorker) dictionaryWorkerRef.current = null;
    };
    activeWorker.postMessage({ requestId, query });
    void searchLocalDictionaryEntries(query).then((entries) => {
      if (requestId === dictionaryRequestIdRef.current) setTranslatorLocalMatches(entries);
    }).catch((error: unknown) => {
      if (requestId !== dictionaryRequestIdRef.current) return;
      setTranslatorDictionaryState('error');
      setTranslatorDictionaryError(error instanceof Error ? error.message : t('تعذر البحث في قاموسك الشخصي.', 'Could not search your personal dictionary.'));
    });
    return () => {
      if (dictionaryRequestIdRef.current === requestId) dictionaryRequestIdRef.current++;
    };
  }, [layer, meta?.kind, t, translatorOpen, translatorQuery]);

  useEffect(() => {
    const query = translatorQuery.trim();
    if (!translatorOpen || meta?.kind !== 'pdf' || layer !== 'page') {
      const worker = arabTermWorkerRef.current;
      arabTermWorkerRef.current = null;
      worker?.terminate();
      setArabTermMatches([]);
      setArabTermSearchState('idle');
      setArabTermSearchError(null);
      return;
    }
    if (!arabTermEnabled || !query || /[\u0600-\u06ff]/u.test(query)) {
      setArabTermMatches([]);
      setArabTermSearchState('idle');
      setArabTermSearchError(null);
      return;
    }

    const requestId = ++arabTermRequestIdRef.current;
    setArabTermSearchState('loading');
    setArabTermSearchError(null);
    let worker = arabTermWorkerRef.current;
    if (!worker) {
      worker = new Worker(new URL('../workers/arabterm-search.worker.ts', import.meta.url), { type: 'module' });
      arabTermWorkerRef.current = worker;
    }
    const activeWorker = worker;
    activeWorker.onmessage = (event: MessageEvent<{
      requestId: number;
      type: 'results' | 'error';
      installed?: boolean;
      entries?: ArabTermSearchResult[];
      message?: string;
    }>) => {
      if (event.data.requestId !== arabTermRequestIdRef.current) return;
      if (event.data.type === 'error') {
        setArabTermMatches([]);
        setArabTermSearchState('error');
        setArabTermSearchError(event.data.message ?? t('تعذر البحث في ArabTerm المحلي.', 'Could not search the local ArabTerm index.'));
      } else {
        setArabTermMatches(event.data.entries ?? []);
        setArabTermSearchState(event.data.installed ? 'ready' : 'not-installed');
        setArabTermSearchError(null);
      }
    };
    activeWorker.onerror = () => {
      if (requestId !== arabTermRequestIdRef.current) return;
      setArabTermMatches([]);
      setArabTermSearchState('error');
      setArabTermSearchError(t('توقف عامل البحث في ArabTerm.', 'The ArabTerm search worker stopped.'));
      activeWorker.terminate();
      if (arabTermWorkerRef.current === activeWorker) arabTermWorkerRef.current = null;
    };
    activeWorker.postMessage({ requestId, query });
    return () => {
      if (arabTermRequestIdRef.current === requestId) arabTermRequestIdRef.current++;
    };
  }, [arabTermEnabled, layer, meta?.kind, t, translatorOpen, translatorQuery]);

  useEffect(() => {
    const query = translatorQuery.trim();
    if (!translatorOpen || !query) return;
    const known = lastTranslatorHistoryRef.current;
    if (known?.query === query) {
      lastTranslatorHistoryRef.current = null;
      return;
    }
    const timer = window.setTimeout(() => {
      lastTranslatorHistoryRef.current = { query, source: 'manual' };
      void addTranslatorHistory(query, 'manual').then(refreshTranslatorData).catch((error: unknown) => {
        setTranslatorDictionaryError(error instanceof Error ? error.message : t('تعذر حفظ سجل البحث محليًا.', 'Could not save lookup history locally.'));
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [refreshTranslatorData, t, translatorOpen, translatorQuery]);

  useEffect(() => {
    setTranslatorSelectionActive(false);
    setTranslatorSelectedText('');
    setTranslatorSelectionSource(null);
  }, [docId, layer, page]);

  useEffect(() => {
    if (!translatorOpen || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const updateVoices = () => setSpeechVoiceRevision((revision) => revision + 1);
    window.speechSynthesis.addEventListener('voiceschanged', updateVoices);
    updateVoices();
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', updateVoices);
      window.speechSynthesis.cancel();
    };
  }, [translatorOpen]);

  useEffect(() => () => {
    dictionaryWorkerRef.current?.terminate();
  }, []);
  const fitPageReferencePage = useRef(initialPage);
  const fitWidthReferencePage = useRef(initialPage);
  const navigationPageRef = useRef(initialPage);
  const pageGeometryJumpRef = useRef(0);
  const pendingBoardNavigation = useRef<number | null>(null);
  const previousPageForMotion = useRef(initialPage);
  const pageMotionDirection = page < previousPageForMotion.current ? 'previous' : 'next';
  useEffect(() => { previousPageForMotion.current = page; }, [page]);
  const [geometryTools, setGeometryTools] = useState<GeometryToolState | null>(null);
  const [geometryPanelOpen, setGeometryPanelOpen] = useState(false);
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [fullscreenCounterEditing, setFullscreenCounterEditing] = useState(false);
  const [fullscreenCounterValue, setFullscreenCounterValue] = useState(String(initialPage));
  const [fullscreenPageControlsLevel, setFullscreenPageControlsLevel] = useState<FullscreenPageControlsLevel>(() =>
    normalizeFullscreenPageControlsLevel(readJSON<unknown>(FULLSCREEN_PAGE_CONTROLS_KEY, 0)),
  );
  const persistentPdfPageCounter = meta?.kind === 'pdf' && layer === 'page';
  const fullscreenPageControlsShowNumber = fullscreenPageControlsLevel >= 1;
  const hasPageRotationControls = layer === 'page' && meta?.kind === 'pdf'
    && visibleReaderDrawerItems(readerDrawerSettings, 'rightRotation').length > 0;
  const fullscreenPageControlsShowZoom = hasPageRotationControls
    ? fullscreenPageControlsLevel >= 1
    : fullscreenPageControlsLevel !== 0;
  const fullscreenPageControlsShowRotation = hasPageRotationControls && fullscreenPageControlsLevel === 2;
  useEffect(() => {
    writeJSON(FULLSCREEN_PAGE_CONTROLS_KEY, fullscreenPageControlsLevel);
  }, [fullscreenPageControlsLevel]);
  const [range, setRange] = useState({ vf: 0, vl: 0 });
  const lastVirtualizationCheckKeyRef = useRef('');
  const [scrollPad, setScrollPad] = useState<RenderWindowPadding>(() => androidAutoInputRouting
    ? NO_RENDER_PADDING
    : { back: BASE_RENDER_PADDING, fwd: BASE_RENDER_PADDING });
  const scrollSpeedRef = useRef({ at: 0, pos: 0, speed: 0 });
  const scrollDirectionRef = useRef<-1 | 1>(1);
  const androidPdfScrollTraceRef = useRef<AndroidPdfScrollTrace | null>(null);
  const androidPdfScrollTraceFlushTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!pdf || meta?.kind !== 'pdf') return;
    return startAndroidPdfPreviewIndexing({
      pdf,
      docId,
      contentVersion: meta.contentVersion ?? docId,
      getCurrentPage: () => pageRef.current,
      getScrollDirection: () => scrollDirectionRef.current,
      getRotation: (pageNumber) => pageRotationForPage(pageSettings, pageNumber),
    });
  }, [docId, meta?.contentVersion, meta?.kind, page, pageSettings, pdf]);
  const adaptivePrefetchAheadRef = useRef(0);
  const recentPdfPageHistoryRef = useRef<{ docId: string; pages: number[] }>({ docId, pages: [] });
  const scrollPadResetRef = useRef<number | null>(null);
  const continuousPdfMotionRef = useRef(false);
  const updatePdfRenderMotion = useCallback((
    state: 'drag' | 'fling' | 'scroll' | null,
    fastScroll?: boolean,
  ) => {
    if (layer !== 'page' || meta?.kind !== 'pdf') return;
    if (renderHoldReleaseTimerRef.current !== null) window.clearTimeout(renderHoldReleaseTimerRef.current);
    renderHoldReleaseTimerRef.current = null;
    androidDragRenderHoldRef.current = androidAutoInputRouting
      ? nextAndroidDragRenderActive(androidDragRenderHoldRef.current, state)
      : false;
    androidFlingRenderHoldRef.current = androidAutoInputRouting
      ? nextFlingRenderActive(androidFlingRenderHoldRef.current, state)
      : false;

    if (state !== null) {
      setPdfRenderHoldForSource(true, fastScroll, pdfScrollHoldSource);
      scrollMotionRenderHoldRef.current = true;
      adaptivePrefetchAheadRef.current = 0;
      const currentLayout = layoutRef.current;
      const pageExtent = currentLayout
        ? currentLayout.horizontal ? currentLayout.maxW : currentLayout.averagePageHeight
        : 0;
      const motionPadding = renderWindowPadding(
        scrollSpeedRef.current.speed,
        pageExtent,
        MAX_RENDER_AHEAD,
      );
      const motionAhead = Math.max(2, motionPadding.back, motionPadding.fwd);
      setScrollPad(androidMotionRenderPadding(
        continuousPdfMotionRef.current,
        scrollDirectionRef.current,
        motionAhead,
      ));
    }

    // Scroll silence during a slow finger drag must not resume PDF.js work
    // underneath the contact; release only after pointer-up, then settle.
    if (androidAutoInputRouting
      && (androidDragRenderHoldRef.current || androidFlingRenderHoldRef.current)) return;

    // A still finger is not motion. Resume quality rendering after the surface
    // has been idle long enough, even if pointer-up has not happened yet.
    const renderResumeDelayMs = androidAutoInputRouting
      ? ANDROID_FULL_RENDER_RESUME_IDLE_MS
      : SCROLL_SETTLE_IDLE_MS;
    renderHoldReleaseTimerRef.current = window.setTimeout(() => {
      renderHoldReleaseTimerRef.current = null;
      scrollMotionRenderHoldRef.current = false;
      scrollSpeedRef.current = { ...scrollSpeedRef.current, speed: 0 };
      const fitMode = expandedPdfPageWindowRef.current;
      const initialAhead = renderNeighborsRef.current ? (fitMode ? 2 : 1) : 0;
      adaptivePrefetchAheadRef.current = initialAhead;
      setScrollPad(fitMode
        ? fitModeRenderPadding(true, renderNeighborsRef.current, scrollDirectionRef.current, initialAhead)
        : adaptivePagePadding(
          renderNeighborsRef.current,
          false,
          scrollDirectionRef.current,
          initialAhead,
        ));
      {
        const recent = recentPdfPageHistoryRef.current;
        const history = recent.docId === docId ? recent.pages : [pageRef.current];
        setRecentPdfPages(docId, pdfRasterRetentionPages(
          pageRef.current,
          history,
          scrollDirectionRef.current,
          renderNeighborsRef.current ? initialAhead : 0,
          meta?.pageCount ?? Number.MAX_SAFE_INTEGER,
        ));
      }
      setPdfRenderHoldForSource(false, undefined, pdfScrollHoldSource);
    }, renderResumeDelayMs);
  }, [androidAutoInputRouting, docId, layer, meta?.kind, meta?.pageCount, pdfScrollHoldSource]);
  renderMotionUpdateRef.current = updatePdfRenderMotion;
  useEffect(() => { setGeometryTools(null); setGeometryPanelOpen(false); }, [docId, page, layer]);
  useEffect(() => {
    setTeacherMenuOpen(false);
    setTeacherSelectionMode(null);
    setExamQuestionOpen(false);
  }, [docId]);
  const [overlay, setOverlay] = useState(initialView.overlay === true);
  const isPdfFullscreen = isFs && layer === 'page' && meta?.kind === 'pdf';
  const isPptxDocument = layer === 'page' && meta?.kind === 'pptx';
  const isFullscreenPptx = isFs && layer === 'page' && meta?.kind === 'pptx';
  const fullViewportPptxSlide = isPptxDocument
    && (pageSettings.turnMode === 'single' || pageSettings.turnMode === 'page');
  const isPdfFullscreenRef = useRef(isPdfFullscreen);
  isPdfFullscreenRef.current = isPdfFullscreen;
  const initialZoom = initialLayer === 'board' && whiteboardDisplay.displayMode === 'stretch'
    ? 1
    : initialLayerView.zoom;
  const [zoomLocks, setZoomLocks] = useState<Record<string, boolean>>(() => {
    const saved = readJSON<unknown>(
      zoomLockStorageKey,
      readJSON<unknown>(documentSettingKey(ZOOM_LOCK_KEY, docId), {}),
    );
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter(([, locked]) => typeof locked === 'boolean')) as Record<string, boolean>;
  });
  const zoomLocked = zoomLocks[layer] === true;
  const [zoomPillPing, setZoomPillPing] = useState(0);
  const pingZoomPill = useCallback(() => setZoomPillPing((n) => n + 1), []);
  const zoomLockedRef = useRef(zoomLocked);
  zoomLockedRef.current = zoomLocked;
  const [magnifier, toggleMagnifier] = useMagnifier();
  const toggleZoomLock = useCallback(() => {
    setZoomLocks((current) => ({ ...current, [layer]: current[layer] !== true }));
  }, [layer]);
  const [zoom, setZoomState] = useState(initialZoom);
  const setZoom = useCallback((nextZoom: number | ((current: number) => number)) => {
    if (zoomLockedRef.current) { pingZoomPill(); return; }
    setZoomState(nextZoom);
  }, [pingZoomPill]);
  const [zoomPickMode, setZoomPickMode] = useState<PdfZoomPickMode>(null);
  const startBottomDrawerPull = (
    event: ReactPointerEvent<HTMLButtonElement>,
    side: BottomDrawerSide,
    startLevel: 0 | 1 | 2,
    singleStage = false,
  ) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    bottomDrawerPointerGestureRef.current = {
      pointerId: event.pointerId,
      side,
      startX: event.clientX,
      startY: event.clientY,
      startLevel,
      singleStage,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveBottomDrawerPull = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const gesture = bottomDrawerPointerGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const horizontalDelta = gesture.side === 'left'
      ? event.clientX - gesture.startX
      : gesture.startX - event.clientX;
    const verticalDelta = Math.abs(event.clientY - gesture.startY);
    if (Math.abs(horizontalDelta) > 12 && Math.abs(horizontalDelta) > verticalDelta) gesture.moved = true;
    if (Math.abs(horizontalDelta) <= verticalDelta) return;
    const pulledLevel = readerDrawerLevelFromPull(horizontalDelta, gesture.singleStage);
    if (pulledLevel <= gesture.startLevel) return;
    event.preventDefault();
    gesture.moved = true;
    if (gesture.side === 'left') {
      setReaderControls((current) => ({
        ...current,
        collapseLevel: pulledLevel,
        collapseDirection: pulledLevel === 2 ? 'collapse' : 'expand',
        collapsed: pulledLevel < 2,
      }));
      if (pulledLevel === 2) setFullscreenPageControlsLevel(0);
      return;
    }
    setFullscreenPageControlsLevel(pulledLevel);
    if (pulledLevel !== 1) setZoomPickMode(null);
    if (pulledLevel === 2) {
      setReaderControls((current) => ({
        ...current,
        collapseLevel: 0,
        collapseDirection: 'expand',
        collapsed: true,
      }));
    }
    setFullscreenCounterEditing(false);
    setFullscreenCounterValue(String(page));
  };
  const finishBottomDrawerPull = (event: ReactPointerEvent<HTMLButtonElement>, cancelled = false) => {
    const gesture = bottomDrawerPointerGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    bottomDrawerPointerGestureRef.current = null;
    if (gesture.moved && !cancelled) {
      bottomDrawerSuppressClickRef.current = true;
      window.setTimeout(() => {
        bottomDrawerSuppressClickRef.current = false;
      }, 0);
    }
  };
  const consumeBottomDrawerClick = () => {
    if (!bottomDrawerSuppressClickRef.current) return false;
    bottomDrawerSuppressClickRef.current = false;
    return true;
  };
  const beginReaderControlsScroll = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (readerControls.collapseLevel !== 2
      || event.pointerType === 'mouse' && event.button !== 0
      || event.target instanceof Element && event.target.closest('[data-testid="button-reader-controls-toggle"]')) return;
    if (event.currentTarget.scrollWidth <= event.currentTarget.clientWidth + 2) return;
    readerControlsScrollGestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: event.currentTarget.scrollLeft,
      dragging: false,
    };
  };
  const moveReaderControlsScroll = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = readerControlsScrollGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - gesture.startX;
    const deltaY = event.clientY - gesture.startY;
    if (!gesture.dragging) {
      if (Math.abs(deltaY) >= Math.abs(deltaX) && Math.abs(deltaY) > 8) {
        readerControlsScrollGestureRef.current = null;
        return;
      }
      if (Math.abs(deltaX) < 8 || Math.abs(deltaX) <= Math.abs(deltaY)) return;
      gesture.dragging = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Continue with bubbling pointer events. */ }
    }
    event.preventDefault();
    event.currentTarget.scrollLeft = gesture.startScrollLeft - deltaX;
  };
  const finishReaderControlsScroll = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = readerControlsScrollGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    readerControlsScrollGestureRef.current = null;
    if (gesture.dragging) {
      event.preventDefault();
      readerControlsScrollSuppressClickRef.current = true;
      window.setTimeout(() => {
        readerControlsScrollSuppressClickRef.current = false;
      }, 0);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  };
  const suppressReaderControlsDragClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!readerControlsScrollSuppressClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    readerControlsScrollSuppressClickRef.current = false;
  };
  useEffect(() => {
    if (zoomLocked) setZoomPickMode(null);
  }, [zoomLocked]);
  const lastAppliedZoomSyncRevision = useRef(0);
  const lastAppliedNativeScrollSyncRevision = useRef(0);
  const [fit, setFit] = useState<LayerFitMode>(initialLayer === 'board'
    ? whiteboardFitForDisplayMode(whiteboardDisplay.displayMode)
    : hasInitialLayerView ? initialLayerView.fit : pageSettings.fitMode);
  fitModeForPdfRenderRef.current = layer === 'page' && meta?.kind === 'pdf'
    && (fit === 'width' || fit === 'page');
  expandedPdfPageWindowRef.current = fitModeForPdfRenderRef.current
    || landscapePageCacheRef.current;
  useEffect(() => {
    if (layer !== 'page' || meta?.kind !== 'pdf') return;
    const currentHistory = recentPdfPageHistoryRef.current;
    const previousPages = currentHistory.docId === docId ? currentHistory.pages : [];
    const nextHistory = previousPages[0] === page
      ? previousPages
      : [page, ...previousPages.filter((recentPage) => recentPage !== page)].slice(0, 3);
    recentPdfPageHistoryRef.current = { docId, pages: nextHistory };
    const pageCount = meta.pageCount ?? Number.MAX_SAFE_INTEGER;
    const fitMode = expandedPdfPageWindowRef.current;
    if (!scrollMotionRenderHoldRef.current) {
      adaptivePrefetchAheadRef.current = renderNeighborsRef.current ? (fitMode ? 2 : 1) : 0;
    }
    const ahead = scrollMotionRenderHoldRef.current ? 0 : adaptivePrefetchAheadRef.current;
    const cachePages = pdfRasterRetentionPages(
      page,
      nextHistory,
      scrollDirectionRef.current,
      renderNeighborsRef.current ? ahead : 0,
      pageCount,
    );
    setRecentPdfPages(docId, cachePages);
    if (!scrollMotionRenderHoldRef.current) {
      setScrollPad(fitMode
        ? fitModeRenderPadding(true, renderNeighborsRef.current, scrollDirectionRef.current, ahead)
        : adaptivePagePadding(
          renderNeighborsRef.current,
          false,
          scrollDirectionRef.current,
          ahead,
        ));
    }
  }, [docId, fit, layer, meta?.kind, meta?.pageCount, page, performanceSettings.renderNeighbors]);
  const [fitRequest, setFitRequest] = useState(0);
  useEffect(() => {
    if (!isPdfFullscreen) setZoomPickMode(null);
  }, [docId, isPdfFullscreen]);
  const appliedFloatingFitRevision = useRef(fitOnResizeRevision);
  useEffect(() => {
    if (appliedFloatingFitRevision.current === fitOnResizeRevision) return;
    appliedFloatingFitRevision.current = fitOnResizeRevision;
    if (fit) {
      setFit(splitFitMode);
      setFitRequest((request) => request + 1);
    }
  }, [fitOnResizeRevision, fit, splitFitMode]);
  const fitApplied = useRef(false);
  // Panes restored with a saved layout can be measured before they reach their real size;
  // keep re-fitting during this short settle window so the first, tiny measurement never sticks.
  const fitMountedAt = useRef(Date.now());
  const lastFitRequest = useRef(-1);
  const [normalRestoreReady, setNormalRestoreReady] = useState(false);
  const normalRestoreFrame = useRef(0);
  const fullscreenRestoreView = useRef<{
    layer: Layer; zoom: number; fit: LayerFitMode; page: number; scrollTop: number; scrollLeft: number;
    anchorPage: number; anchorOffset: number;
  } | null>(null);
  const fullscreenRestoreAttempted = useRef(false);
  const fullscreenRestorePending = useRef(false);
  useEffect(() => () => cancelAnimationFrame(normalRestoreFrame.current), []);
  const captureCurrentPdfAnchor = useCallback((): PdfPageAnchor => {
    const el = containerRef.current;
    const currentLayout = layoutRef.current;
    if (!el || !currentLayout) return fullscreenAnchor.current;
    const index = Math.max(0, Math.min(page - 1, currentLayout.ws.length - 1));
    return pageAnchorAtViewportCenter({
      pageLeft: currentLayout.lefts[index] ?? 0,
      pageTop: currentLayout.tops[index] ?? 0,
      pageWidth: currentLayout.ws[index] ?? 1,
      pageHeight: currentLayout.hs[index] ?? 1,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
      viewportWidth: el.clientWidth,
      viewportHeight: el.clientHeight,
    });
  }, [page]);
  const applyFitMode = useCallback((nextFit: Exclude<LayerFitMode, null>) => {
    if (zoomLockedRef.current) return;
    if ((nextFit === 'page' || nextFit === 'fill'
      || (nextFit === 'stretch' && isAndroidTauriRuntime())) && layer === 'page') {
      fitPageReferencePage.current = page;
    }
    if (nextFit === 'width' && layer === 'page') fitWidthReferencePage.current = page;
    if (nextFit === 'width' && !isPdfFullscreen && layer === 'page' && meta?.kind === 'pdf'
      && pageSettings.turnMode === 'continuous') {
      const container = containerRef.current;
      if (container) {
        pendingZoomAnchor.current = {
          page,
          anchor: captureCurrentPdfAnchor(),
          viewportX: container.clientWidth / 2,
          viewportY: container.clientHeight / 2,
        };
      }
    }
    if (isPdfFullscreen) {
      pendingZoomAnchor.current = null;
      fullscreenFitReferencePage.current = page;
      pendingFullscreenAnchor.current = captureCurrentPdfAnchor();
    }
    setFit(nextFit);
    setFitRequest((request) => request + 1);
  }, [captureCurrentPdfAnchor, isPdfFullscreen, layer, meta?.kind, page, pageSettings.turnMode]);
  const appliedSplitResizeRevision = useRef(splitResizeRevision);
  const splitResizeAwaitingFitRef = useRef(false);
  useEffect(() => {
    if (splitResizeRevision <= appliedSplitResizeRevision.current) return;
    const shouldFitPdf = layer === 'page' && meta?.kind === 'pdf' && !zoomLocked && splitPaneShare >= 0.02;
    if (shouldFitPdf) {
      if (splitFitMode === 'page') fitPageReferencePage.current = page;
      else fitWidthReferencePage.current = page;
    }
    splitResizeAwaitingFitRef.current = true;
    const frame = requestAnimationFrame(() => {
      appliedSplitResizeRevision.current = splitResizeRevision;
      const container = containerRef.current;
      if (container) {
        const width = container.clientWidth;
        const height = container.clientHeight;
        setBox((current) => current.w === width && current.h === height ? current : { w: width, h: height });
      }
      if (shouldFitPdf) {
        setFit(splitFitMode);
        setFitRequest((request) => request + 1);
      }
      splitResizeAwaitingFitRef.current = false;
    });
    return () => {
      cancelAnimationFrame(frame);
      splitResizeAwaitingFitRef.current = false;
    };
  }, [layer, meta?.kind, page, splitFitMode, splitPaneShare, splitResizeRevision, zoomLocked]);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<ToolPrefs>(() => normalizeToolPreferences(
    firstStoredToolState(
      readJSON<Partial<ToolPrefs> | null>(toolPrefsStorageKey, null),
      readJSON<Partial<ToolPrefs> | null>(documentSettingKey(PREFS_KEY, docId), null),
      initialView.prefs ?? null,
      readJSON<Partial<ToolPrefs>>(PREFS_KEY, {}),
    ) ?? {},
    DEFAULT_PREFS,
  ));
  const [brushStudioState, setBrushStudioState] = useState<BrushStudioState>(() => readBrushStudioState());
  const [brushStudioOpen, setBrushStudioOpen] = useState(false);
  const [brushStudioFamilyFilter, setBrushStudioFamilyFilter] = useState<BrushStudioFamily | 'all'>('all');
  const [brushStudioSelectionId, setBrushStudioSelectionId] = useState<string | null>(null);
  useEffect(() => { writeBrushStudioState(brushStudioState); }, [brushStudioState]);
  const [shapeToolSettings, setShapeToolSettings] = useState<ShapeToolSettings>(() =>
    readDocumentShapeToolSettings(docId, toolSurface, prefs));
  const updateShapeToolStyle = (shape: ShapeTool, patch: Partial<ShapeToolStyle>) => {
    setShapeToolSettings((current) => normalizeShapeToolSettings({
      ...current,
      tools: {
        ...current.tools,
        [shape]: { ...shapeToolStyle(current, shape), ...patch },
      },
    }, current));
  };
  const setShapeStyleAsDefault = useCallback((style: ShapeToolStyle) => {
    setShapeToolSettings((current) => normalizeShapeToolSettings({ ...current, defaultStyle: style }, current));
  }, []);
  const applyShapeStyleToAll = (style: ShapeToolStyle) => {
    setShapeToolSettings((current) => normalizeShapeToolSettings({ defaultStyle: style, tools: {} }, current));
  };
  const toolSelectionPairRef = useRef<ToolSelectionPair<Tool>>({ current: prefs.tool, previous: null });
  const androidToolSelectionPairsRef = useRef<Record<AndroidInputSource, ToolSelectionPair<Tool>>>({
    stylus: { current: prefs.tool, previous: null },
    finger: { current: prefs.tool, previous: null },
  });
  const observedToolRef = useRef(prefs.tool);
  const temporaryTactToolRef = useRef<{
    tool: Tool;
    shape: ShapeTool;
    pair: ToolSelectionPair<Tool>;
    source?: AndroidInputSource;
  } | null>(null);
  useEffect(() => {
    if (observedToolRef.current === prefs.tool) return;
    if (temporaryTactToolRef.current) {
      observedToolRef.current = prefs.tool;
      return;
    }
    toolSelectionPairRef.current = selectToolPair(toolSelectionPairRef.current, prefs.tool);
    if (androidAutoInputRouting) {
      androidToolSelectionPairsRef.current[activeAndroidInputSourceRef.current] = {
        ...toolSelectionPairRef.current,
      };
    }
    observedToolRef.current = prefs.tool;
  }, [androidAutoInputRouting, prefs.tool]);
  const [tb, setTb] = useState<ToolbarState>(() => {
    const saved = readJSON<Partial<ToolbarState>>(TB_KEY, {});
    return expandCompactToolbarForNormalView({ ...DEFAULT_TOOLBAR, ...saved, ...normalizeToolbarPosition(saved) });
  });
  const mainToolbarToggleAvailable = !isFs && !sharedPaneLayout && !tb.hidden;
  const mainToolbarVisible = !mainToolbarToggleAvailable || mainToolbarExpanded;
  const applyMainToolbarDrawerStage = useCallback((stage: number) => {
    const nextStage = Math.max(0, Math.min(2, stage));
    setMainToolbarDrawerStage(nextStage);
    setMainToolbarExpanded(nextStage > 0);
  }, []);
  useEffect(() => {
    if (!mainToolbarToggleAvailable) return;
    const updateTop = () => {
      const workspaceHeader = document.querySelector<HTMLElement>(
        '[data-testid="multi-pdf-workspace"] > header',
      );
      const toggle = document.querySelector<HTMLElement>(
        '[data-testid="button-toggle-main-toolbar"]',
      );
      const baseTop = Math.max(44, Math.ceil(workspaceHeader?.getBoundingClientRect().bottom ?? 0));
      const toggleLeft = toggle?.getBoundingClientRect().left ?? 0;
      const floatingToolbar = document.querySelector<HTMLElement>('[data-testid="floating-toolbar"]');
      const floatingRect = floatingToolbar?.getBoundingClientRect();
      const overlapsToggleLane = !!floatingRect
        && floatingRect.width > 0
        && floatingRect.height > 0
        && floatingRect.right > toggleLeft
        && floatingRect.left < toggleLeft + 44
        && floatingRect.bottom > baseTop
        && floatingRect.top < baseTop + 44;
      const nextTop = overlapsToggleLane
        ? Math.ceil((floatingRect?.bottom ?? baseTop) + 6)
        : baseTop;
      setFileToolsToggleTop((current) => current === nextTop ? current : nextTop);
    };
    let frame = 0;
    const scheduleUpdate = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateTop);
    };
    updateTop();
    const floatingToolbar = document.querySelector<HTMLElement>('[data-testid="floating-toolbar"]');
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(scheduleUpdate);
    const workspaceHeader = document.querySelector<HTMLElement>(
      '[data-testid="multi-pdf-workspace"] > header',
    );
    if (floatingToolbar) resizeObserver?.observe(floatingToolbar);
    if (workspaceHeader) resizeObserver?.observe(workspaceHeader);
    const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(scheduleUpdate);
    if (floatingToolbar) {
      mutations?.observe(floatingToolbar, {
        attributes: true,
        attributeFilter: ['style', 'data-toolbar-dock', 'data-toolbar-collapsed', 'data-top-docked-merged'],
      });
    }
    const onToolbarTransition = (event: TransitionEvent) => {
      if (event.target !== floatingToolbar || !['top', 'right', 'bottom', 'left'].includes(event.propertyName)) return;
      scheduleUpdate();
    };
    floatingToolbar?.addEventListener('transitionend', onToolbarTransition);
    floatingToolbar?.addEventListener('transitioncancel', onToolbarTransition);
    window.addEventListener('resize', scheduleUpdate);
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      mutations?.disconnect();
      floatingToolbar?.removeEventListener('transitionend', onToolbarTransition);
      floatingToolbar?.removeEventListener('transitioncancel', onToolbarTransition);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [mainToolbarToggleAvailable]);
  useEffect(() => {
    const element = mainToolbarRef.current;
    if (!element) return;
    const update = () => {
      const width = mainToolbarToggleAvailable ? window.innerWidth : element.getBoundingClientRect().width;
      setToolbarViewportWidth(Math.round(width || window.innerWidth));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [isFs, sharedPaneLayout, mainToolbarVisible, mainToolbarToggleAvailable]);
  const [toolbarPresentation, setToolbarPresentation] = useState<ToolbarPresentation>(() =>
    normalizeToolbarPresentation(readJSON<Partial<ToolbarPresentation>>(TB_PRESENTATION_KEY, DEFAULT_TOOLBAR_PRESENTATION)));
  const [smartDock, setSmartDockState] = useState<SmartDockConfig>(() =>
    normalizeSmartDock(readJSON<Partial<SmartDockConfig>>(SMART_DOCK_KEY, DEFAULT_SMART_DOCK)));
  const setSmartDock = useCallback((next: SmartDockConfig) => setSmartDockState(normalizeSmartDock(next)), []);
  useLayoutEffect(() => {
    if (!shortcutOwner) return;
    const savedToolbar = readJSON<Partial<ToolbarState>>(TB_KEY, {});
    const restoredToolbar = { ...DEFAULT_TOOLBAR, ...savedToolbar, ...normalizeToolbarPosition(savedToolbar) };
    setTb(expandCompactToolbarForNormalView(restoredToolbar));
    setToolbarPresentation(normalizeToolbarPresentation(readJSON<Partial<ToolbarPresentation>>(TB_PRESENTATION_KEY, DEFAULT_TOOLBAR_PRESENTATION)));
    setSmartDockState(normalizeSmartDock(readJSON<Partial<SmartDockConfig>>(SMART_DOCK_KEY, DEFAULT_SMART_DOCK)));
  }, [shortcutOwner]);
  // The surface the in-memory tool state was loaded for. The write effects only run once it
  // matches the current surface, so a layer switch never writes the old surface's state into the new key.
  const [toolStateSurface, setToolStateSurface] = useState(toolSurface);
  const toolStateReady = toolStateSurface === toolSurface;
  const [penPresets, setPenPresets] = useState<PenPreset[]>(() => readDocumentPenPresets(docId, toolSurface));
  const [activePenPreset, setActivePenPreset] = useState(() => Math.max(0, Math.min(2, readJSON<number>(
    documentSettingKey(ACTIVE_PEN_PRESET_KEY, toolSurface),
    readJSON<number>(documentSettingKey(ACTIVE_PEN_PRESET_KEY, docId), readJSON<number>(ACTIVE_PEN_PRESET_KEY, 0)),
  ) | 0)));
  const [quickColors, setQuickColors] = useState<[string, string, string]>(() =>
    normalizeQuickColors(readJSON(documentSettingKey(QUICK_COLORS_KEY, toolSurface),
      readJSON(documentSettingKey(QUICK_COLORS_KEY, docId), readJSON(QUICK_COLORS_KEY, DEFAULT_QUICK_COLORS)))));
  const [quickColorOpacities, setQuickColorOpacities] = useState<QuickColorOpacities>(() =>
    normalizeQuickColorOpacities(readJSON(documentSettingKey(QUICK_COLOR_OPACITIES_KEY, toolSurface),
      readJSON(documentSettingKey(QUICK_COLOR_OPACITIES_KEY, docId), readJSON(QUICK_COLOR_OPACITIES_KEY, DEFAULT_QUICK_COLOR_OPACITIES)))));
  const [drawingToolSettings, setDrawingToolSettings] = useState<DrawingToolSettings>(() =>
    readDocumentDrawingToolSettings(docId, prefs, penPresets, activePenPreset, toolSurface));
  const [activeAndroidInputSource, setActiveAndroidInputSource] = useState<AndroidInputSource>('stylus');
  const activeAndroidInputSourceRef = useRef<AndroidInputSource>('stylus');
  activeAndroidInputSourceRef.current = activeAndroidInputSource;
  const presenterInputSourceScope = androidSourceScopedPresenter
    ? presenterInputSource ?? activeAndroidInputSource
    : null;
  const presenterPointerTypeFilter = androidSourceScopedPresenter
    ? presenterPointerTypeForSource(presenterInputSourceScope ?? activeAndroidInputSource)
    : undefined;
  const shouldCapturePresenterPointer = useCallback((pointerType: string, isPrimary = true) => shouldPresenterHandlePointer(
    presenterOn,
    androidSourceScopedPresenter,
    presenterInputSourceScope,
    pointerType,
    isPrimary,
  ), [androidSourceScopedPresenter, presenterInputSourceScope, presenterOn]);
  const presenterOwnsActiveInput = presenterOn
    && (!androidSourceScopedPresenter || presenterInputSourceScope === activeAndroidInputSource);
  const [androidProfileReadySurface, setAndroidProfileReadySurface] = useState('');
  const androidInputProfilesRef = useRef<{
    surfaceId: string;
    profiles: AndroidInputProfiles<AndroidToolProfile>;
  } | null>(null);
  const currentAndroidToolProfile = useMemo<AndroidToolProfile>(() => ({
    prefs,
    drawingToolSettings,
    shapeToolSettings,
    penPresets,
    activePenPreset,
    quickColors,
    quickColorOpacities,
  }), [activePenPreset, drawingToolSettings, penPresets, prefs, quickColorOpacities, quickColors, shapeToolSettings]);
  const currentAndroidToolProfileRef = useRef(currentAndroidToolProfile);
  currentAndroidToolProfileRef.current = currentAndroidToolProfile;
  const applyAndroidToolProfile = useCallback((profile: AndroidToolProfile) => {
    setPrefs(profile.prefs);
    setDrawingToolSettings(profile.drawingToolSettings);
    setShapeToolSettings(profile.shapeToolSettings);
    setPenPresets(profile.penPresets);
    setActivePenPreset(profile.activePenPreset);
    setQuickColors(profile.quickColors);
    setQuickColorOpacities(profile.quickColorOpacities);
  }, []);
  const activateAndroidInputSource = useCallback((source: AndroidInputSource, immediate = true) => {
    if (!androidAutoInputRouting || (androidFingerOnlyEnabled && source === 'stylus')
      || source === activeAndroidInputSourceRef.current) return;
    const cached = androidInputProfilesRef.current;
    if (!cached || cached.surfaceId !== toolSurface || androidProfileReadySurface !== toolSurface) return;
    const currentSource = activeAndroidInputSourceRef.current;
    androidToolSelectionPairsRef.current[currentSource] = { ...toolSelectionPairRef.current };
    const current = normalizeAndroidToolProfile(
      currentAndroidToolProfileRef.current,
      currentAndroidToolProfileRef.current,
      currentSource,
    );
    let profiles = replaceAndroidInputProfile(cached.profiles, currentSource, current);
    const next = normalizeAndroidToolProfile(profiles.profiles[source], current, source);
    profiles = replaceAndroidInputProfile(profiles, source, next);
    androidInputProfilesRef.current = { surfaceId: toolSurface, profiles };
    writeAndroidInputProfiles(window.localStorage, toolSurface, profiles);
    const targetPair = androidToolSelectionPairsRef.current[source];
    toolSelectionPairRef.current = targetPair.current === next.prefs.tool
      ? { ...targetPair }
      : selectToolPair(targetPair, next.prefs.tool);
    observedToolRef.current = next.prefs.tool;
    const apply = () => {
      activeAndroidInputSourceRef.current = source;
      setActiveAndroidInputSource(source);
      applyAndroidToolProfile(next);
    };
    if (immediate) flushSync(apply);
    else apply();
  }, [androidAutoInputRouting, androidFingerOnlyEnabled, androidProfileReadySurface, applyAndroidToolProfile, toolSurface]);
  useEffect(() => {
    if (!androidAutoInputRouting || !toolStateReady || androidProfileReadySurface !== toolSurface) return;
    const cached = androidInputProfilesRef.current;
    if (!cached || cached.surfaceId !== toolSurface) return;
    const current = normalizeAndroidToolProfile(
      currentAndroidToolProfileRef.current,
      currentAndroidToolProfileRef.current,
      activeAndroidInputSourceRef.current,
    );
    const profiles = replaceAndroidInputProfile(cached.profiles, activeAndroidInputSourceRef.current, current);
    androidInputProfilesRef.current = { surfaceId: toolSurface, profiles };
    writeAndroidInputProfiles(window.localStorage, toolSurface, profiles);
  }, [
    activeAndroidInputSource, androidAutoInputRouting, androidProfileReadySurface, toolSurface, toolStateReady,
    currentAndroidToolProfile,
  ]);
  useEffect(() => {
    if (!androidAutoInputRouting || androidProfileReadySurface !== toolSurface) return;
    if (androidFingerOnlyEnabled) activateAndroidInputSource('finger', false);
    else if (!androidFingerWritingEnabled) activateAndroidInputSource('stylus', false);
  }, [
    activateAndroidInputSource, androidAutoInputRouting, androidFingerOnlyEnabled, androidFingerWritingEnabled,
    androidProfileReadySurface, toolSurface,
  ]);
  useLayoutEffect(() => {
    if (!shortcutOwner) return;
    const nextPrefs = normalizeToolPreferences(
      firstStoredToolState(
        readJSON<Partial<ToolPrefs> | null>(toolPrefsStorageKey, null),
        readJSON<Partial<ToolPrefs> | null>(documentSettingKey(PREFS_KEY, docId), null),
        initialView.prefs ?? null,
        readJSON<Partial<ToolPrefs>>(PREFS_KEY, {}),
      ) ?? {},
      DEFAULT_PREFS,
    );
    const nextPresets = readDocumentPenPresets(docId, toolSurface);
    const nextActivePreset = Math.max(0, Math.min(2,
      readJSON<number>(documentSettingKey(ACTIVE_PEN_PRESET_KEY, docId), readJSON<number>(ACTIVE_PEN_PRESET_KEY, 0)) | 0));
    const nextQuickColors = normalizeQuickColors(
      readJSON(documentSettingKey(QUICK_COLORS_KEY, docId), readJSON(QUICK_COLORS_KEY, DEFAULT_QUICK_COLORS)),
    );
    const nextQuickColorOpacities = normalizeQuickColorOpacities(
      readJSON(documentSettingKey(QUICK_COLOR_OPACITIES_KEY, docId), readJSON(QUICK_COLOR_OPACITIES_KEY, DEFAULT_QUICK_COLOR_OPACITIES)),
    );
    const nextDrawingToolSettings = readDocumentDrawingToolSettings(docId, nextPrefs, nextPresets, nextActivePreset, toolSurface);
    const nextShapeToolSettings = readDocumentShapeToolSettings(docId, toolSurface, nextPrefs);
    setToolStateSurface(toolSurface);
    if (androidAutoInputRouting) {
      const legacyProfile: AndroidToolProfile = {
        prefs: nextPrefs,
        drawingToolSettings: nextDrawingToolSettings,
        shapeToolSettings: nextShapeToolSettings,
        penPresets: nextPresets,
        activePenPreset: nextActivePreset,
        quickColors: nextQuickColors,
        quickColorOpacities: nextQuickColorOpacities,
      };
      const stored = readAndroidInputProfiles(window.localStorage, toolSurface, legacyProfile);
      const stylus = normalizeAndroidToolProfile(stored.profiles.stylus, legacyProfile, 'stylus');
      const finger = normalizeAndroidToolProfile(stored.profiles.finger, stylus, 'finger');
      const profiles: AndroidInputProfiles<AndroidToolProfile> = {
        version: stored.version,
        profiles: { stylus, finger },
      };
      androidToolSelectionPairsRef.current = {
        stylus: { current: stylus.prefs.tool, previous: null },
        finger: { current: finger.prefs.tool, previous: null },
      };
      toolSelectionPairRef.current = { ...androidToolSelectionPairsRef.current.stylus };
      observedToolRef.current = stylus.prefs.tool;
      androidInputProfilesRef.current = { surfaceId: toolSurface, profiles };
      activeAndroidInputSourceRef.current = 'stylus';
      setActiveAndroidInputSource('stylus');
      setAndroidProfileReadySurface(toolSurface);
      applyAndroidToolProfile(stylus);
      writeAndroidInputProfiles(window.localStorage, toolSurface, profiles);
    } else {
      androidInputProfilesRef.current = null;
      setActiveAndroidInputSource('stylus');
      setPrefs(nextPrefs);
      setPenPresets(nextPresets);
      setActivePenPreset(nextActivePreset);
      setQuickColors(nextQuickColors);
      setQuickColorOpacities(nextQuickColorOpacities);
      setDrawingToolSettings(nextDrawingToolSettings);
      setShapeToolSettings(nextShapeToolSettings);
    }
  }, [
    androidAutoInputRouting, applyAndroidToolProfile, docId, initialView.prefs,
    shortcutOwner, toolPrefsStorageKey, toolSurface, viewStateScope,
  ]);
  const highlightBehindInk = drawingToolSettings.profiles.highlight.highlightBehindInk;
  const pagePad = isFullscreenPptx || fullViewportPptxSlide ? 0 : 12;
  const bottomPad = isFullscreenPptx || fullViewportPptxSlide ? 0 : 24;
  const [sel, setSel] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] });
  const [nativeHandwritingBusy, setNativeHandwritingBusy] = useState(false);
  const [persistentSelectionMode, setPersistentSelectionMode] = useState(false);
  const [temporarySelectionReturnStyle, setTemporarySelectionReturnStyle] = useState<TemporarySelectionReturnStyle | null>(null);
  const [hasAnnotationClipboard, setHasAnnotationClipboard] = useState(false);
  const annotationClipboardRef = useRef<AnnotationClipboard | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [annTick, setAnnTick] = useState(0);
  const [, setHistTick] = useState(0);
  const wheelTargetRef = useRef<{ top: number; left: number } | null>(null);
  const wheelRafRef = useRef(0);
  const lastWheelAtRef = useRef(0);
  const wheelBurstRef = useRef(0);
  const pptxWheelGestureRef = useRef({ accumulated: 0, lastAt: 0 });
  const cancelWheelMotion = useCallback(() => {
    if (wheelRafRef.current) cancelAnimationFrame(wheelRafRef.current);
    wheelRafRef.current = 0;
    wheelTargetRef.current = null;
  }, []);
  const animateScrollTarget = useCallback(() => {
    if (wheelRafRef.current) return;
    const step = () => {
      const el = containerRef.current;
      const target = wheelTargetRef.current;
      if (!el || !target) { wheelRafRef.current = 0; return; }
      const dy = target.top - el.scrollTop;
      const dx = target.left - el.scrollLeft;
      if (Math.abs(dy) < 0.8 && Math.abs(dx) < 0.8) {
        el.scrollTop = target.top;
        el.scrollLeft = target.left;
        wheelTargetRef.current = null;
        wheelRafRef.current = 0;
        return;
      }
      const easing = Math.max(0.22, Math.min(0.42, 0.16 + scrollGain(activeScrollSettingsRef.current) * 0.12));
      el.scrollTop += dy * easing;
      el.scrollLeft += dx * easing;
      wheelRafRef.current = requestAnimationFrame(step);
    };
    wheelRafRef.current = requestAnimationFrame(step);
  }, []);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const splitDividerDraggingRef = useRef(splitDividerDragging);
  splitDividerDraggingRef.current = splitDividerDragging;
  const layerViewsRef = useRef<LayerViewMap>({
    ...(initialView.layerViews ?? {}),
    [initialLayer]: initialLayerView,
  });
  const viewDataRef = useRef<DocumentViewState>({
    ...initialLayerView, layer, layerViews: layerViewsRef.current, overlay, prefs, fullscreen: isFs,
  });
  viewDataRef.current = {
    ...viewDataRef.current, page, zoom, fit, layer, layerViews: layerViewsRef.current, overlay, prefs,
    fullscreen: isFs,
    scrollTop: viewDataRef.current.scrollTop,
    scrollLeft: viewDataRef.current.scrollLeft,
  };
  const rememberLayerView = useCallback((patch: Partial<LayerViewState> = {}) => {
    const current = normalizeLayerView({
      ...viewDataRef.current, page, zoom, fit, ...patch,
    }, DEFAULT_LAYER_VIEW);
    const nextViews = { ...layerViewsRef.current, [layer]: current };
    layerViewsRef.current = nextViews;
    viewDataRef.current = { ...viewDataRef.current, ...current, layer, layerViews: nextViews };
  }, [fit, layer, page, zoom]);
  useEffect(() => { rememberLayerView(); }, [rememberLayerView]);
  const viewSaveTimer = useRef<number | null>(null);
  const viewCheckpointTimer = useRef<number | null>(null);
  const viewReadyRef = useRef(false);
  const onScrollContainerRef = useRef(onScrollContainer);
  const sizeCacheTimer = useRef<number | null>(null);
  const sizesRef = useRef(sizes);
  sizesRef.current = sizes;
  // Sizes measured from the document itself in this session. Only these are
  // persisted; the fallback layout size is never stored as a real size.
  const measuredSizes = useRef(new Map<number, Size>());
  const storedSizes = useRef<CachedPageSize[] | null>(null);
  onScrollContainerRef.current = onScrollContainer;
  const persistViewNow = useCallback((force = false, fullscreenOverride = isFs) => {
    if (!viewReadyRef.current || (isPdfFullscreenRef.current && !force)) return;
    const scrollTop = containerRef.current?.scrollTop ?? viewDataRef.current.scrollTop;
    const scrollLeft = containerRef.current?.scrollLeft ?? viewDataRef.current.scrollLeft ?? 0;
    const anchor = layoutRef.current ? viewAnchor(layoutRef.current, scrollTop, scrollLeft) : null;
    const temporaryTool = temporaryTactToolRef.current;
    const current = normalizeLayerView({
      ...viewDataRef.current,
      page: anchor?.anchorPage ?? viewDataRef.current.page,
      prefs: temporaryTool
        ? { ...viewDataRef.current.prefs, tool: temporaryTool.tool, shape: temporaryTool.shape }
        : viewDataRef.current.prefs,
      fullscreen: fullscreenOverride,
      scrollTop, scrollLeft,
      ...(anchor ?? {}),
    }, DEFAULT_LAYER_VIEW);
    const nextViews = { ...layerViewsRef.current, [viewDataRef.current.layer]: current };
    const savedFullscreenAnchor = isPdfFullscreenRef.current
      ? captureCurrentPdfAnchor()
      : viewDataRef.current.fullscreenAnchor;
    const saved = {
      ...viewDataRef.current,
      ...current,
      fullscreen: fullscreenOverride,
      ...(savedFullscreenAnchor ? { fullscreenAnchor: savedFullscreenAnchor } : {}),
      layerViews: nextViews,
    };
    layerViewsRef.current = nextViews;
    viewDataRef.current = saved;
    writeJSON(viewStorageKey, saved);
    window.dispatchEvent(new Event('aew:workspace-view-persisted'));
  }, [captureCurrentPdfAnchor, isFs, viewStorageKey]);
  persistViewRef.current = persistViewNow;
  useEffect(() => {
    const onPersistRequested = (event: Event) => {
      const detail = (event as CustomEvent<{ docId?: string; pane?: WorkspacePane }>).detail;
      if (detail?.docId === docId && detail.pane === pane) persistViewNow(true);
    };
    window.addEventListener('aew:workspace-persist-view', onPersistRequested);
    return () => window.removeEventListener('aew:workspace-persist-view', onPersistRequested);
  }, [docId, pane, persistViewNow]);
  // Save the fullscreen choice at each transition; PDF fullscreen scroll checkpoints
  // also persist the normalized page anchor and the within-page pan anchor.
  const wasFullscreenRef = useRef(isFs);
  useEffect(() => {
    const was = wasFullscreenRef.current;
    wasFullscreenRef.current = isFs;
    if (was !== isFs) persistViewNow(true);
  }, [isFs, persistViewNow]);
  // Closing the window (or the app going to the background) used to lose the last
  // scroll within the 280ms debounce, and everything done in fullscreen. Flush the
  // current view synchronously, forced, so reopening returns to the same spot.
  useEffect(() => {
    const flushView = () => {
      if (viewSaveTimer.current != null) {
        window.clearTimeout(viewSaveTimer.current);
        viewSaveTimer.current = null;
      }
      if (viewCheckpointTimer.current != null) {
        window.clearTimeout(viewCheckpointTimer.current);
        viewCheckpointTimer.current = null;
      }
      persistViewNow(true);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushView();
    };
    const onCloseFlush = (event: Event) => {
      flushView();
      (event as CustomEvent<{ tasks?: Promise<unknown>[] }>).detail?.tasks?.push(Promise.resolve());
    };
    window.addEventListener('pagehide', flushView);
    window.addEventListener('beforeunload', flushView);
    window.addEventListener('aew:flush-before-close', onCloseFlush);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushView);
      window.removeEventListener('beforeunload', flushView);
      window.removeEventListener('aew:flush-before-close', onCloseFlush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [persistViewNow]);
  const scheduleViewSave = useCallback(() => {
    if (!viewReadyRef.current) return;
    if (viewSaveTimer.current != null) window.clearTimeout(viewSaveTimer.current);
    viewSaveTimer.current = window.setTimeout(() => {
      viewSaveTimer.current = null;
      if (viewCheckpointTimer.current != null) {
        window.clearTimeout(viewCheckpointTimer.current);
        viewCheckpointTimer.current = null;
      }
      persistViewNow(isPdfFullscreen);
    }, 280);
    if (viewCheckpointTimer.current == null) {
      viewCheckpointTimer.current = window.setTimeout(() => {
        viewCheckpointTimer.current = null;
        persistViewNow(isPdfFullscreen);
      }, 900);
    }
  }, [isPdfFullscreen, persistViewNow]);

  useEffect(() => {
    const issues = [
      ...inspectAndPreserveInvalidColors({ storageKey: PREFS_KEY, source: 'global-tool-prefs', fields: ['ink', 'hl'] }),
      ...inspectAndPreserveInvalidColors({ storageKey: documentSettingKey(PREFS_KEY, docId), source: 'document-tool-prefs', fields: ['ink', 'hl'] }),
      ...inspectAndPreserveInvalidColors({ storageKey: toolPrefsStorageKey, source: 'surface-tool-prefs', fields: ['ink', 'hl'] }),
      ...inspectAndPreserveInvalidColors({ storageKey: viewStorageKey, source: 'document-view-state', fields: ['prefs.ink', 'prefs.hl'] }),
      ...inspectAndPreserveInvalidColors({ storageKey: PEN_PRESETS_KEY, source: 'pen-presets', fields: ['0.color', '1.color', '2.color'] }),
      ...inspectAndPreserveInvalidColors({ storageKey: documentSettingKey(PEN_PRESETS_KEY, docId), source: 'document-pen-presets', fields: ['0.color', '1.color', '2.color'] }),
    ];
    for (const issue of issues) {
      recordPdfRuntimeEvent({
        source: issue.source === 'pen-presets' ? 'pen-presets' : 'tool-preferences',
        outcome: 'warning',
        code: 'stored-color-normalized',
        valueType: `${issue.field}:${issue.valueType}`,
        runtime: getPdfRuntimeInfo(),
      });
    }
  }, [docId, toolPrefsStorageKey, viewStorageKey]);
  useEffect(() => {
    if (!toolStateReady || (androidAutoInputRouting
      && (androidProfileReadySurface !== toolSurface || activeAndroidInputSource !== 'stylus'))) return;
    const temporaryTool = temporaryTactToolRef.current;
    const storedPrefs = temporaryTool
      ? { ...prefs, tool: temporaryTool.tool, shape: temporaryTool.shape }
      : prefs;
    writeJSON(toolPrefsStorageKey, storedPrefs);
    // The document key stays current on the page layer so the settings screen and the desktop
    // overlay keep reading the same state they always did; the board must not touch it.
    if (layer !== 'board' && !isFloatingViewScope) writeJSON(documentSettingKey(PREFS_KEY, docId), storedPrefs);
  }, [activeAndroidInputSource, androidAutoInputRouting, androidProfileReadySurface, prefs, docId, isFloatingViewScope, layer, toolPrefsStorageKey, toolStateReady, toolSurface]);
  useEffect(() => {
    writeJSON(zoomLockStorageKey, zoomLocks);
  }, [zoomLockStorageKey, zoomLocks]);
  useEffect(() => { if (shortcutOwner) writeJSON(TB_KEY, tb); }, [shortcutOwner, tb]);
  useEffect(() => {
    if (shortcutOwner) window.dispatchEvent(new Event('aew:floating-toolbar-state-change'));
  }, [shortcutOwner, tb]);
  useEffect(() => { if (shortcutOwner) writeJSON(TB_PRESENTATION_KEY, toolbarPresentation); }, [shortcutOwner, toolbarPresentation]);
  const [appThemeMode, setAppThemeMode] = useState<'dark' | 'light'>(() => (typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light'));
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setAppThemeMode(root.classList.contains('dark') ? 'dark' : 'light');
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class', 'data-aew-theme'] });
    return () => observer.disconnect();
  }, []);
  const resolvedToolbarPresentation = useMemo(() => resolveToolbarPresentationTheme(toolbarPresentation, appThemeMode), [toolbarPresentation, appThemeMode]);
  useEffect(() => { if (shortcutOwner) writeJSON(SMART_DOCK_KEY, smartDock); }, [shortcutOwner, smartDock]);
  useEffect(() => {
    if (isFs && shortcutOwner) setTb((current) => current.hidden ? { ...current, hidden: false } : current);
  }, [isFs, shortcutOwner, setTb]);
  useLayoutEffect(() => {
    if (!isFs && previousFullscreen.current) {
      setTb((current) => expandCompactToolbarForNormalView(current));
    }
    if (isFs && !previousFullscreen.current) {
      const restoringSavedFullscreen = fullscreenRestorePending.current;
      fullscreenRestorePending.current = false;
      cancelAnimationFrame(normalRestoreFrame.current);
      normalRestoreFrame.current = 0;
      setNormalRestoreReady(false);
      const el = containerRef.current;
      fullscreenRestoreView.current = {
        layer, zoom, fit, page,
        scrollTop: el?.scrollTop ?? viewDataRef.current.scrollTop,
        scrollLeft: el?.scrollLeft ?? viewDataRef.current.scrollLeft ?? 0,
        ...(el && layoutRef.current
          ? viewAnchor(layoutRef.current, el.scrollTop, el.scrollLeft)
          : { anchorPage: page, anchorOffset: 0 }),
      };
      if (layer === 'board') {
        if (zoomLockedRef.current) {
          fitApplied.current = false;
        } else if (whiteboardDisplay.displayMode === 'stretch') {
          setFit(null);
          setZoom(1);
          fitApplied.current = false;
        } else {
          applyFitMode(whiteboardDisplay.displayMode === 'fit-width' ? 'width' : 'page');
        }
      } else if (meta?.kind === 'pdf') {
        fullscreenScrollDrivenPage.current = null;
        pendingFullscreenPageJump.current = null;
        lastFullscreenLayout.current = null;
        const saved = fullscreenSessionView.current;
        if (restoringSavedFullscreen) {
          fullscreenFitReferencePage.current = page;
          fullscreenAnchor.current = initialView.fullscreenAnchor ?? { x: 0.5, y: 0.5 };
          setFit(initialLayerView.fit);
          setZoom(initialLayerView.zoom);
          pendingFullscreenAnchor.current = fullscreenAnchor.current;
        } else if (zoomLockedRef.current) {
          fullscreenFitReferencePage.current = page;
          pendingFullscreenAnchor.current = saved?.docId === docId && saved.page === page
            ? saved.anchor
            : fullscreenEntryAnchor.current ?? { x: 0.5, y: 0.5 };
        } else if (saved?.docId === docId && saved.page === page) {
          fullscreenFitReferencePage.current = saved.page;
          setFit(saved.fit);
          setZoom(saved.zoom);
          pendingFullscreenAnchor.current = saved.anchor;
        } else {
          fullscreenFitReferencePage.current = page;
          setFit('fill');
          setFitRequest((request) => request + 1);
          pendingFullscreenAnchor.current = fullscreenEntryAnchor.current ?? { x: 0.5, y: 0.5 };
        }
        fullscreenEntryAnchor.current = null;
        fitApplied.current = false;
      } else if (meta?.kind === 'pptx') {
        if (!restoringSavedFullscreen) applyFitMode('page');
      } else {
        applyFitMode('width');
      }
    } else if (!isFs && previousFullscreen.current && fullscreenRestoreView.current) {
      cancelAnimationFrame(normalRestoreFrame.current);
      setNormalRestoreReady(false);
      normalRestoreFrame.current = requestAnimationFrame(() => {
        normalRestoreFrame.current = requestAnimationFrame(() => {
          normalRestoreFrame.current = 0;
          setNormalRestoreReady(true);
        });
      });
      const el = containerRef.current;
      const previousView = fullscreenRestoreView.current;
      fullscreenRestoreView.current = null;
      fullscreenScrollDrivenPage.current = null;
      pendingFullscreenPageJump.current = null;
      lastFullscreenLayout.current = null;
      if (previousView.layer === 'page' && meta?.kind === 'pdf') {
        fullscreenSessionView.current = { docId, page, zoom, fit, anchor: fullscreenAnchor.current };
      }
      const restoredFit = previousView.layer === 'board'
        ? whiteboardFitForDisplayMode(whiteboardDisplay.displayMode)
        : previousView.fit;
      const preserveLockedZoom = layer === previousView.layer && zoomLockedRef.current;
      const restoredZoom = preserveLockedZoom ? zoom : previousView.zoom;
      const effectiveRestoredFit = preserveLockedZoom ? fit : restoredFit;
      if (previousView.layer === 'page' && effectiveRestoredFit === 'page') fitPageReferencePage.current = page;
      if (previousView.layer === 'page' && meta?.kind === 'pdf') {
        pendingNormalScrollRestore.current = {
          pageChanged: page !== previousView.page,
          scrollTop: previousView.scrollTop,
          scrollLeft: previousView.scrollLeft,
          anchorPage: previousView.anchorPage,
          anchorOffset: previousView.anchorOffset,
          fit: effectiveRestoredFit,
        };
      }
      const restored = {
        ...layerViewsRef.current[previousView.layer],
        page,
        zoom: restoredZoom,
        fit: effectiveRestoredFit,
        ...(page === previousView.page ? { scrollTop: previousView.scrollTop, scrollLeft: previousView.scrollLeft } : {}),
      };
      const nextViews = { ...layerViewsRef.current, [previousView.layer]: restored };
      layerViewsRef.current = nextViews;
      viewDataRef.current = { ...viewDataRef.current, ...restored, layerViews: nextViews };
      if (layer === previousView.layer && !preserveLockedZoom) {
        setFit(effectiveRestoredFit);
        setZoom(restoredZoom);
      }
      fitApplied.current = preserveZoomOnResize;
      if (preserveZoomOnResize) lastFitRequest.current = fitRequest;
      if (el && page === previousView.page) {
        el.scrollTop = previousView.scrollTop;
        el.scrollLeft = previousView.scrollLeft;
      } else if (el && layoutRef.current) {
        const currentLayout = layoutRef.current;
        const index = Math.max(0, Math.min(page - 1, currentLayout.tops.length - 1));
        if (currentLayout.horizontal) {
          el.scrollLeft = Math.max(0, Math.min(
            currentLayout.totalWidth - el.clientWidth,
            (Math.max(box.w, currentLayout.totalWidth) - currentLayout.maxW) / 2 + currentLayout.lefts[index] - 12,
          ));
        } else {
          el.scrollTop = Math.max(0, Math.min(
            currentLayout.total - el.clientHeight,
            currentLayout.tops[index] - 12,
          ));
        }
      }
    }
    previousFullscreen.current = isFs;
  }, [isFs, applyFitMode, layer, whiteboardDisplay.displayMode, page, zoom, fit, fitRequest, meta?.kind, docId, box.w]);
  useEffect(() => {
    if (!toolStateReady || (androidAutoInputRouting
      && (androidProfileReadySurface !== toolSurface || activeAndroidInputSource !== 'stylus'))) return;
    writeJSON(documentSettingKey(PEN_PRESETS_KEY, toolSurface), penPresets);
    if (layer !== 'board' && !isFloatingViewScope) writeJSON(documentSettingKey(PEN_PRESETS_KEY, docId), penPresets);
  }, [activeAndroidInputSource, androidAutoInputRouting, androidProfileReadySurface, docId, isFloatingViewScope, layer, penPresets, toolSurface, toolStateReady]);
  useEffect(() => {
    if (androidAutoInputRouting
      && (androidProfileReadySurface !== toolSurface || activeAndroidInputSource !== 'stylus')) return;
    writeJSON(documentSettingKey(ACTIVE_PEN_PRESET_KEY, toolSurface), activePenPreset);
    if (!isFloatingViewScope) {
      writeJSON(documentSettingKey(ACTIVE_PEN_PRESET_KEY, docId), activePenPreset);
    }
  }, [activeAndroidInputSource, activePenPreset, androidAutoInputRouting, androidProfileReadySurface, docId, isFloatingViewScope, toolSurface]);
  useEffect(() => {
    if (androidAutoInputRouting
      && (androidProfileReadySurface !== toolSurface || activeAndroidInputSource !== 'stylus')) return;
    writeJSON(documentSettingKey(QUICK_COLORS_KEY, toolSurface), quickColors);
    if (!isFloatingViewScope) writeJSON(documentSettingKey(QUICK_COLORS_KEY, docId), quickColors);
  }, [activeAndroidInputSource, androidAutoInputRouting, androidProfileReadySurface, docId, isFloatingViewScope, quickColors, toolSurface]);
  useEffect(() => {
    if (androidAutoInputRouting
      && (androidProfileReadySurface !== toolSurface || activeAndroidInputSource !== 'stylus')) return;
    writeJSON(documentSettingKey(QUICK_COLOR_OPACITIES_KEY, toolSurface), quickColorOpacities);
    if (!isFloatingViewScope) writeJSON(documentSettingKey(QUICK_COLOR_OPACITIES_KEY, docId), quickColorOpacities);
  }, [activeAndroidInputSource, androidAutoInputRouting, androidProfileReadySurface, docId, isFloatingViewScope, quickColorOpacities, toolSurface]);
  useEffect(() => {
    if (!toolStateReady || (androidAutoInputRouting
      && (androidProfileReadySurface !== toolSurface || activeAndroidInputSource !== 'stylus'))) return;
    writeJSON(documentSettingKey(DRAWING_TOOL_SETTINGS_KEY, toolSurface), drawingToolSettings);
    if (layer !== 'board' && !isFloatingViewScope) writeJSON(documentSettingKey(DRAWING_TOOL_SETTINGS_KEY, docId), drawingToolSettings);
  }, [activeAndroidInputSource, androidAutoInputRouting, androidProfileReadySurface, docId, drawingToolSettings, isFloatingViewScope, layer, toolSurface, toolStateReady]);
  useEffect(() => {
    if (!toolStateReady || (androidAutoInputRouting
      && (androidProfileReadySurface !== toolSurface || activeAndroidInputSource !== 'stylus'))) return;
    writeJSON(documentSettingKey(SHAPE_TOOL_SETTINGS_KEY, toolSurface), shapeToolSettings);
    if (layer !== 'board' && toolSurface !== docId && !isFloatingViewScope) {
      writeJSON(documentSettingKey(SHAPE_TOOL_SETTINGS_KEY, docId), shapeToolSettings);
    }
  }, [
    activeAndroidInputSource, androidAutoInputRouting, androidProfileReadySurface, docId, isFloatingViewScope, layer,
    shapeToolSettings, toolSurface, toolStateReady,
  ]);
  useEffect(() => writeJSON(PEN_SETTINGS_KEY, penSettings), [penSettings]);
  useEffect(() => writeJSON(PEN_PRESSURE_REPORTS_KEY, pressureInputReports), [pressureInputReports]);
  useEffect(() => writeJSON(pptxAnnotationsKey, pptxAnnotationsVisible), [pptxAnnotationsKey, pptxAnnotationsVisible]);
  useEffect(() => {
    let active = true;
    setHasDocumentRecovery(false);
    if (!meta || meta.kind === 'pdf') return () => { active = false; };
    void hasPresentationAnnotationRecovery(docId).then((available) => {
      if (active) setHasDocumentRecovery(available);
    }).catch(() => {
      if (active) setHasDocumentRecovery(false);
    });
    return () => { active = false; };
  }, [docId, meta?.kind]);
  useEffect(() => {
    let active = true;
    setHasPdfRecovery(false);
    if (meta?.kind !== 'pdf') return () => { active = false; };
    void hasPdfAnnotationRecovery(docId).then((available) => {
      if (active) setHasPdfRecovery(available);
    }).catch(() => {
      if (active) setHasPdfRecovery(false);
    });
    return () => { active = false; };
  }, [docId, meta?.kind]);
  useEffect(() => { scheduleViewSave(); }, [page, zoom, fit, layer, overlay, prefs, scheduleViewSave]);
  useEffect(() => {
    onScrollContainerRef.current?.(pane, containerRef.current);
    return () => onScrollContainerRef.current?.(pane, null);
  }, [docId, pane]);
  useEffect(() => () => {
    if (viewSaveTimer.current != null) window.clearTimeout(viewSaveTimer.current);
    if (viewCheckpointTimer.current != null) window.clearTimeout(viewCheckpointTimer.current);
    persistViewNow(true);
  }, [persistViewNow]);

  const startPage = useRef(initialPage);
  const initialScrollTop = useRef(initialLayerView.scrollTop);
  const known = useRef<Uint8Array>(new Uint8Array(0));

  /* ---------- load document ---------- */
  useEffect(() => {
    let alive = true;
    let lease: PdfDocumentLease | null = null;
    let loadedPptx: PptxRenderer | null = null;
    let loadedImageUrl: string | null = null;
    let documentKind: DocMeta['kind'] | 'unknown' = 'unknown';
    const controller = new AbortController();
    setImageNoteUrl(null);
    (async () => {
      try {
        const m = await getDoc(docId);
        if (!alive) return;
        if (!m) {
          cancelPdfTiming('open', docId);
          setLoadError('لم يتم العثور على هذا الملف في المكتبة المحلية');
          return;
        }
        documentKind = m.kind;
        if (m.kind === 'pdf') beginPdfTiming('open', docId);
        setMeta(m);
        setLoadError(null);
        const savedPage = initialView.layerViews?.[initialLayer]?.page
          ?? (Number.isFinite(initialView.page) ? initialView.page! : (m.lastPage || 1));
        const storedBoardPages = initialLayer === 'board'
          ? readJSON<Partial<WhiteboardPageState> | null>(whiteboardPageStateKey(whiteboardScopeId), null)?.pages?.length
          : undefined;
        const initialLayerPageCount = initialLayer === 'board' ? Math.max(1, storedBoardPages ?? 1) : m.pageCount;
        const sp = Math.min(Math.max(1, savedPage), initialLayerPageCount);
        startPage.current = sp;
        fitPageReferencePage.current = sp;
        initialScrollTop.current = initialLayerView.scrollTop;
        setPage(sp);
        updateDoc(docId, { openedAt: Date.now() }, true).catch(() => undefined);
        if (m.kind === 'note') {
          cancelPdfTiming('open', docId);
          setPptxRenderer(null);
          setPdf(null);
          if (m.imageNote) {
            const imageBlob = await getBlob(docId);
            if (!imageBlob) throw new Error('بيانات الصورة غير موجودة في التخزين المحلي');
            if (!alive) return;
            loadedImageUrl = URL.createObjectURL(imageBlob);
            setImageNoteUrl(loadedImageUrl);
            const imageSize = Number.isFinite(m.pageWidth) && Number.isFinite(m.pageHeight)
              && m.pageWidth! > 0 && m.pageHeight! > 0
              ? { w: m.pageWidth!, h: m.pageHeight! }
              : NOTE_SIZE;
            setSizes(Array.from({ length: m.pageCount }, () => imageSize));
          } else {
            setImageNoteUrl(null);
            setSizes(Array.from({ length: m.pageCount }, () => NOTE_SIZE));
          }
          return;
        }
        setImageNoteUrl(null);
        const blob = await getBlob(docId);
        if (!blob) throw new Error(m.kind === 'pptx' ? 'بيانات ملف PPTX مفقودة من التخزين المحلي' : 'بيانات ملف PDF مفقودة من التخزين المحلي');
        if (!alive) return;
        if (m.kind === 'pptx') {
          cancelPdfTiming('open', docId);
          loadedPptx = await openPptxRenderer(blob);
          if (!alive) {
            loadedPptx.destroy();
            loadedPptx = null;
            return;
          }
          const info = loadedPptx.getInfo();
          const dimensions = pptxPageDimensions(info.widthEmu, info.heightEmu);
          const count = loadedPptx.slideCount;
          const pptxPage = Math.min(Math.max(1, savedPage), count);
          const pptxMeta = {
            ...m,
            pageCount: count,
            pageWidth: dimensions.width,
            pageHeight: dimensions.height,
          };
          known.current = new Uint8Array(count).fill(1);
          measuredSizes.current = new Map(Array.from({ length: count }, (_, index) => [index, { w: dimensions.width, h: dimensions.height }] as [number, Size]));
          storedSizes.current = null;
          startPage.current = pptxPage;
          setMeta(pptxMeta);
          setPage(pptxPage);
          setPageInput(String(pptxPage));
          setPptxRenderer(loadedPptx);
          setPdf(null);
          setSizes(Array.from({ length: count }, () => ({ w: dimensions.width, h: dimensions.height })));
          updateDoc(docId, {
            pageCount: count,
            pageWidth: dimensions.width,
            pageHeight: dimensions.height,
          }, true).catch(() => undefined);
          return;
        }
        lease = await acquirePdfDocument(docId, blob, controller.signal);
        if (!alive) { lease.release(); lease = null; return; }
        const doc = lease.pdf;
        if (!alive) return;
        const n = doc.numPages;
        const meta2 = n !== m.pageCount ? { ...m, pageCount: n } : m;
        startPage.current = Math.min(sp, n);
        // Restore known page geometries, but never walk every page on open.
        const cached = readJSON<Array<[number, number] | null> | null>(sizeKey(docId), null);
        const cachedSizes = cached?.length === n ? cached.map((entry) => {
          if (!Array.isArray(entry) || entry.length < 2) return null;
          const [w, h] = entry;
          return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? { w, h } : null;
        }) : null;
        known.current = new Uint8Array(n);
        measuredSizes.current = new Map();
        storedSizes.current = cached?.length === n ? cached : null;
        const fallback = cachedSizes?.[startPage.current - 1] ?? cachedSizes?.find((entry): entry is Size => entry !== null) ?? { w: 595, h: 842 };
        const initial = Array.from({ length: n }, (_, index) => {
          const s = cachedSizes?.[index];
          if (s) known.current[index] = 1;
          return s ?? fallback;
        });
        if (!cachedSizes?.[startPage.current - 1]) {
          const firstVisible = await doc.getPage(startPage.current);
          const viewport = firstVisible.getViewport({ scale: 1 });
          firstVisible.cleanup();
          const startSize = roundPageSize(viewport.width, viewport.height);
          initial[startPage.current - 1] = startSize;
          measuredSizes.current.set(startPage.current - 1, startSize);
          known.current[startPage.current - 1] = 1;
        }
        if (!alive) return;
        setMeta(meta2);
        setPptxRenderer(null);
        setPdf(doc);
        setSizes(initial);
        beginPdfTiming('firstPage', docId, startPage.current);
        finishPdfTiming('open', docId);
      } catch (e) {
        if (alive && (e as { name?: string })?.name !== 'AbortError') {
          cancelPdfTiming('open', docId);
          cancelPdfTiming('firstPage', docId);
          if (documentKind === 'pdf') {
            recordPdfImportFailure(e, 'workspace-open', getPdfRuntimeInfo());
            setLoadError(friendlyPdfError(e));
          } else {
            setLoadError(documentKind === 'pptx' ? friendlyPptxError(e) : (e as Error)?.message || 'تعذر فتح المستند');
          }
        }
      }
    })();
    return () => {
      alive = false;
      controller.abort();
      lease?.release();
      loadedPptx?.destroy();
      if (loadedImageUrl) URL.revokeObjectURL(loadedImageUrl);
      cancelPdfTiming('open', docId);
      cancelPdfTiming('firstPage', docId);
    };
  }, [docId, initialView, whiteboardScopeId]);

  /* ---------- independent whiteboard pages and safe legacy migration ---------- */
  useEffect(() => {
    if (!meta || meta.id !== docId || (meta.kind === 'pdf' && !pdf)) return;
    let alive = true;
    const scopeId = whiteboardScopeId;
    setHydratedWhiteboardScope('');
    void (async () => {
      const key = whiteboardPageStateKey(scopeId);
      const saved = readJSON<unknown>(key, null);
      const savedState = saved && typeof saved === 'object' ? saved as Partial<WhiteboardPageState> : null;
      const storedPages = Array.isArray(savedState?.pages) ? savedState!.pages! : [];
      const annotatedPages = await listAnnotationPageNumbers(scopeId, 'board');
      const savedReferences = normalizeBoardPageReferences(
        readJSON<unknown>(boardPageReferencesKey(sourceReferenceScopeId), {}),
        meta.pageCount,
      );
      const referencedPages = Object.keys(savedReferences).map(Number)
        .filter((number) => Number.isInteger(number) && number > 0);
      const legacyPageNumbers = [...annotatedPages, ...referencedPages];
      const count = Math.max(1, storedPages.length, ...legacyPageNumbers);
      const fallbackSizes: Array<{ width: number; height: number } | null> = Array.from({ length: count }, (_, index) => {
        const item = storedPages[index] as Partial<WhiteboardPageInfo> | undefined;
        if (item && Number.isFinite(item.width) && Number.isFinite(item.height)) {
          return { width: item.width!, height: item.height! };
        }
        const cached = readJSON<Array<[number, number] | null> | null>(sizeKey(docId), null);
        const entry = cached?.[index];
        if (Array.isArray(entry) && Number.isFinite(entry[0]) && Number.isFinite(entry[1]) && entry[0] > 0 && entry[1] > 0) {
          return { width: entry[0], height: entry[1] };
        }
        return null;
      });
      if (pdf) {
        for (const boardPage of annotatedPages) {
          if (boardPage > pdf.numPages || fallbackSizes[boardPage - 1]) continue;
          let sourcePage: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
          try {
            sourcePage = await pdf.getPage(boardPage);
            const viewport = sourcePage.getViewport({ scale: 1 });
            fallbackSizes[boardPage - 1] = { width: viewport.width, height: viewport.height };
          } finally {
            sourcePage?.cleanup();
          }
        }
      }
      const next = normalizeWhiteboardPageState(saved, count, legacyPageNumbers, fallbackSizes, whiteboardFileDefaultsRef.current);
      if (!alive) return;
      setWhiteboardPageState({ scopeId, value: next });
      setHydratedWhiteboardScope(scopeId);
      if (layer === 'board') {
        setPage((current) => {
          const requested = initialView.layerViews?.board?.page
            ?? (initialView.layer === 'board' ? initialView.page : current);
          const pageToKeep = savedState?.pages?.length ? current : requested;
          const restored = Math.max(1, Math.min(next.pages.length, pageToKeep ?? 1));
          setPageInput(String(restored));
          return restored;
        });
      }
    })().catch((error) => {
      if (alive) {
        setHydratedWhiteboardScope('');
        toast({ title: t('تعذر استعادة صفحات السبورة المحفوظة', 'Could not restore saved whiteboard pages'), description: (error as Error).message, variant: 'destructive' });
      }
    });
    return () => { alive = false; };
  }, [docId, initialView, layer, meta, pdf, sourceReferenceScopeId, t, toast, whiteboardScopeId]);

  /* ---------- page sizes: lazy, sequential, batched ---------- */
  const pendingSizes = useRef(new Map<number, Size>());
  const sizeFlushTimer = useRef<number | null>(null);
  const pendingGeometryAnchor = useRef<PageFlowGeometryAnchor | null>(null);
  const pendingAndroidGeometryDiagnostics = useRef<AndroidPdfGeometryTrace[]>([]);
  // During a direct page jump, hold intermediate size flushes so resolving many
  // uncached pages triggers one relayout at the end instead of one per batch.
  const sizeFlushHold = useRef(false);
  // Persist only sizes measured from the document. Stored entries are kept until
  // a real measurement replaces them, so a fallback is never saved as real.
  const writeSizeCache = useCallback(() => {
    const count = sizesRef.current?.length ?? 0;
    if (!count) return;
    const merged = mergeMeasuredSizes(storedSizes.current, measuredSizes.current, count);
    storedSizes.current = merged;
    writeJSON(sizeKey(docId), merged);
  }, [docId]);
  const scheduleSizeCacheWrite = useCallback(() => {
    if (sizeCacheTimer.current != null) window.clearTimeout(sizeCacheTimer.current);
    sizeCacheTimer.current = window.setTimeout(() => {
      sizeCacheTimer.current = null;
      writeSizeCache();
    }, 900);
  }, [writeSizeCache]);
  const applySizes = useCallback((immediate = false) => {
    sizeFlushTimer.current = null;
    const idleFor = scrollIdleFor(performance.now());
    if (!immediate && !sizeFlushHold.current && shouldPauseLookahead(idleFor, SCROLL_SETTLE_IDLE_MS)) {
      sizeFlushTimer.current = window.setTimeout(
        applySizes,
        Math.max(40, SCROLL_SETTLE_IDLE_MS - idleFor),
      );
      return;
    }
    const upd = [...pendingSizes.current.entries()];
    pendingSizes.current.clear();
    if (!upd.length) return;
    const currentSizes = sizesRef.current;
    const changedIndexes = new Set(upd
      .filter(([index, size]) => {
        const current = currentSizes?.[index];
        return current && (Math.abs(current.w - size.w) > 0.5 || Math.abs(current.h - size.h) > 0.5);
      })
      .map(([index]) => index));
    if (changedIndexes.size && viewReadyRef.current && !sizeFlushHold.current) {
      const element = containerRef.current;
      const currentLayout = layoutRef.current;
      if (element && currentLayout) {
        if (isAndroidTauriRuntime() && meta?.kind === 'pdf' && layer === 'page') {
          const updates = new Map(upd);
          const traceEntries = [...changedIndexes]
            .sort((a, b) => Math.abs(a - (pageRef.current - 1)) - Math.abs(b - (pageRef.current - 1)))
            .slice(0, 8)
            .flatMap((index): AndroidPdfGeometryTrace[] => {
              const previous = currentSizes?.[index];
              const next = updates.get(index);
              if (!previous || !next) return [];
              return [{
                pageNumber: index + 1,
                previousPageWidth: previous.w,
                previousPageHeight: previous.h,
                pageWidth: next.w,
                pageHeight: next.h,
                previousPageLeft: currentLayout.lefts[index] ?? 0,
                scrollLeftBefore: element.scrollLeft,
                scrollTopBefore: element.scrollTop,
              }];
            });
          pendingAndroidGeometryDiagnostics.current = [
            ...pendingAndroidGeometryDiagnostics.current,
            ...traceEntries,
          ].slice(-16);
        }
        if (!pendingGeometryAnchor.current) {
          pendingGeometryAnchor.current = capturePageFlowGeometryAnchor(
            currentLayout,
            element.scrollTop,
            element.scrollLeft,
            changedIndexes,
          );
        }
      }
    }
    setSizes((cur) => {
      if (!cur) return cur;
      let changed = false;
      const next = cur.slice();
      for (const [i, s] of upd) {
        if (i < next.length && (Math.abs(next[i].w - s.w) > 0.5 || Math.abs(next[i].h - s.h) > 0.5)) { next[i] = s; changed = true; }
      }
      return changed ? next : cur;
    });
  }, [layer, meta?.kind]);
  const reportSize = useCallback(async (pageNum: number, w: number, h: number, options?: PdfPageSizeOptions) => {
    const i = pageNum - 1;
    if (!isUsablePageSize(w, h)) {
      if (options?.waitForLayout) throw new Error(`PDF_PAGE_SIZE_INVALID: page ${pageNum} (${w}x${h})`);
      return;
    }
    const next = roundPageSize(w, h);
    // A size restored from storage is not a measurement, so it never blocks the
    // first real one for that page.
    if (shouldApplyMeasurement(measuredSizes.current.get(i), next, pendingSizes.current.has(i))) {
      measuredSizes.current.set(i, next);
      known.current[i] = 1;
      pendingSizes.current.set(i, next);
      if (!sizeFlushTimer.current && !sizeFlushHold.current) sizeFlushTimer.current = window.setTimeout(applySizes, 120);
      scheduleSizeCacheWrite();
    }

    if (!options?.waitForLayout) return;
    if (options.signal?.aborted) return;
    if (pendingSizes.current.has(i) && !sizeFlushHold.current
      && (options.allowDuringMotion
        || !shouldPauseLookahead(scrollIdleFor(performance.now()), SCROLL_SETTLE_IDLE_MS))) {
      if (sizeFlushTimer.current !== null) {
        window.clearTimeout(sizeFlushTimer.current);
        sizeFlushTimer.current = null;
      }
      applySizes(true);
    }

    await new Promise<void>((resolve) => {
      let frame = 0;
      let settleTimer = 0;
      let earlyMotionLayoutFrames = options.allowDuringMotion ? 2 : 0;
      let unsubscribeRenderHolds: (() => void) | null = null;
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (frame) window.cancelAnimationFrame(frame);
        if (settleTimer) window.clearTimeout(settleTimer);
        unsubscribeRenderHolds?.();
        unsubscribeRenderHolds = null;
        options.signal?.removeEventListener('abort', finish);
        resolve();
      };
      const scheduleCheckAfterSettle = () => {
        if (settled) return;
        const delay = Math.max(0, SCROLL_SETTLE_IDLE_MS - scrollIdleFor(performance.now()));
        if (delay > 0) {
          settleTimer = window.setTimeout(() => {
            settleTimer = 0;
            if (!settled) frame = window.requestAnimationFrame(checkAppliedLayout);
          }, delay);
          return;
        }
        frame = window.requestAnimationFrame(checkAppliedLayout);
      };
      const waitForMotionRelease = () => {
        if (unsubscribeRenderHolds) return;
        unsubscribeRenderHolds = subscribeAppRenderHolds(() => {
          if (isAppScrollRenderHeld()) return;
          unsubscribeRenderHolds?.();
          unsubscribeRenderHolds = null;
          scheduleCheckAfterSettle();
        });
      };
      const checkAppliedLayout = () => {
        frame = 0;
        if (options.signal?.aborted) {
          finish();
          return;
        }
        const applied = sizesRef.current?.[i];
        const currentLayout = layoutRef.current;
        const wrapperWidth = currentLayout?.ws[i] ?? 0;
        const wrapperHeight = currentLayout?.hs[i] ?? 0;
        const slot = containerRef.current?.querySelector<HTMLElement>(`[data-testid="page-slot-${pageNum}"]`);
        const rect = slot?.getBoundingClientRect();
        const sizeApplied = !!applied
          && Math.abs(applied.w - next.w) <= 0.5
          && Math.abs(applied.h - next.h) <= 0.5;
        if (sizeApplied && wrapperWidth > 0 && wrapperHeight > 0
          && rect && rect.width > 0 && rect.height > 0) {
          finish();
          return;
        }
        // Give React/layout a frame or two to apply a measured visible-page
        // correction. If it has not landed, keep the existing settle barrier.
        if (earlyMotionLayoutFrames > 0) {
          earlyMotionLayoutFrames -= 1;
          frame = window.requestAnimationFrame(checkAppliedLayout);
          return;
        }
        const idleFor = scrollIdleFor(performance.now());
        if (shouldWaitForPageLayoutAfterMotion(isAppScrollRenderHeld(), idleFor)) {
          if (isAppScrollRenderHeld()) waitForMotionRelease();
          else scheduleCheckAfterSettle();
          return;
        }
        frame = window.requestAnimationFrame(checkAppliedLayout);
      };
      options.signal?.addEventListener('abort', finish, { once: true });
      checkAppliedLayout();
    });
  }, [applySizes, scheduleSizeCacheWrite]);

  const onPageRendered = useCallback((renderedPage: number) => {
    if (pageJumpPreviewTargetRef.current === renderedPage) {
      pageJumpPreviewTargetRef.current = null;
      setPageJumpPreview(null);
    }
    if (renderedPage === pageRef.current) setRenderedPageDocId(docId);
    if (layer !== 'page' || meta?.kind !== 'pdf') return;
    finishPdfTiming('firstPage', docId, renderedPage);
    finishPdfTiming('pageJump', docId, renderedPage);
    if (renderedPage === pageRef.current) finishPdfTiming('documentSwitch', docId, renderedPage);
    if (scrollMotionRenderHoldRef.current || !renderNeighborsRef.current) return;

    const fitMode = expandedPdfPageWindowRef.current;
    const minimumAhead = fitMode ? 2 : 1;
    const currentAhead = adaptivePrefetchAheadRef.current;
    if (currentAhead === 0) {
      adaptivePrefetchAheadRef.current = minimumAhead;
      setScrollPad(fitMode
        ? fitModeRenderPadding(true, true, scrollDirectionRef.current, minimumAhead)
        : adaptivePagePadding(true, false, scrollDirectionRef.current, minimumAhead));
      const recent = recentPdfPageHistoryRef.current;
      const history = recent.docId === docId ? recent.pages : [pageRef.current];
      setRecentPdfPages(docId, pdfRasterRetentionPages(
        pageRef.current,
        history,
        scrollDirectionRef.current,
        minimumAhead,
        meta?.pageCount ?? Number.MAX_SAFE_INTEGER,
      ));
      return;
    }
    const expectedPage = pageRef.current + scrollDirectionRef.current * currentAhead;
    if (renderedPage !== expectedPage) return;
    const nextAhead = nextAdaptivePrefetchAhead(currentAhead, currentPdfRenderPressure(), minimumAhead, fitMode ? 3 : 2);
    if (nextAhead <= currentAhead || scrollMotionRenderHoldRef.current) return;
    adaptivePrefetchAheadRef.current = nextAhead;
    setScrollPad(fitMode
      ? fitModeRenderPadding(true, true, scrollDirectionRef.current, nextAhead)
      : adaptivePagePadding(true, false, scrollDirectionRef.current, nextAhead));
    const recent = recentPdfPageHistoryRef.current;
    const history = recent.docId === docId ? recent.pages : [pageRef.current];
    setRecentPdfPages(docId, pdfRasterRetentionPages(
      pageRef.current,
      history,
      scrollDirectionRef.current,
      nextAhead,
      meta?.pageCount ?? Number.MAX_SAFE_INTEGER,
    ));
  }, [docId, layer, meta?.kind, meta?.pageCount]);

  useEffect(() => {
    const applyLatestSample = () => {
      if (layer !== 'page' || meta?.kind !== 'pdf' || scrollMotionRenderHoldRef.current || !renderNeighborsRef.current) return;
      const fitMode = expandedPdfPageWindowRef.current;
      const currentAhead = adaptivePrefetchAheadRef.current;
      if (currentAhead < 1) return;
      const minimumAhead = fitMode ? 2 : 1;
      const nextAhead = nextAdaptivePrefetchAhead(currentAhead, currentPdfRenderPressure(), minimumAhead, fitMode ? 3 : 2);
      if (nextAhead === currentAhead) return;
      adaptivePrefetchAheadRef.current = nextAhead;
      setScrollPad(fitMode
        ? fitModeRenderPadding(true, true, scrollDirectionRef.current, nextAhead)
        : adaptivePagePadding(true, false, scrollDirectionRef.current, nextAhead));
      const recent = recentPdfPageHistoryRef.current;
      const history = recent.docId === docId ? recent.pages : [pageRef.current];
      setRecentPdfPages(docId, pdfRasterRetentionPages(
        pageRef.current,
        history,
        scrollDirectionRef.current,
        nextAhead,
        meta?.pageCount ?? Number.MAX_SAFE_INTEGER,
      ));
    };
    window.addEventListener(FRAME_TIMING_UPDATED_EVENT, applyLatestSample);
    return () => window.removeEventListener(FRAME_TIMING_UPDATED_EVENT, applyLatestSample);
  }, [docId, layer, meta?.kind, meta?.pageCount]);

  useEffect(() => {
    return () => {
      if (sizeCacheTimer.current != null) window.clearTimeout(sizeCacheTimer.current);
      writeSizeCache();
    };
  }, [writeSizeCache]);

  /* ---------- page sizes: exact metadata for the pages just ahead ---------- */
  // Read the geometry of the pages below the viewport while the reader is still,
  // using pdf.js page metadata only: no raster, no image decode. Exact sizes are
  // then already known before those pages scroll into view, so a slot does not
  // grow under the reader's finger. Pages outside the window keep the fallback
  // until they are reached.
  const PAGE_SIZE_LOOKAHEAD = 24;
  const PAGE_SIZE_LOOKAHEAD_BEHIND = 4;
  const PAGE_SIZE_RETRY_MS = 600;
  const PAGE_SIZE_MAX_FAILURES = 3;
  const lookaheadTargets = useRef<number[]>([]);
  const lookaheadFailures = useRef(new Map<number, number>());
  const lookaheadPdf = useRef<PDFDocumentProxy | null>(null);
  useEffect(() => {
    if (!pdf || meta?.kind !== 'pdf') return;
    if (lookaheadPdf.current !== pdf) {
      lookaheadPdf.current = pdf;
      lookaheadTargets.current = [];
      lookaheadFailures.current.clear();
    }
    let cancelled = false;
    let timer: number | null = null;
    const schedule = (delay: number) => {
      if (cancelled) return;
      if (timer != null) window.clearTimeout(timer);
      timer = window.setTimeout(() => { timer = null; void seed(); }, delay);
    };
    const seed = async () => {
      const isMeasured = (index: number) => measuredSizes.current.has(index);
      const requested = lookaheadPages(pageRef.current, pdf.numPages, PAGE_SIZE_LOOKAHEAD, isMeasured, PAGE_SIZE_LOOKAHEAD_BEHIND);
      lookaheadTargets.current = mergeLookaheadTargets(lookaheadTargets.current, requested, pdf.numPages, isMeasured);
      for (const pageNumber of [...lookaheadTargets.current]) {
        if (cancelled) return;
        // Never resolve geometry while the reader is moving: that is the layout
        // change we are trying to keep out of the gesture. Resume once it is
        // still, so pages that entered the window during a fling are not left
        // on the fallback until the page number happens to change again.
        if (isAppScrollRenderHeld()
          || shouldPauseLookahead(scrollIdleFor(performance.now()), SCROLL_SETTLE_IDLE_MS)) {
          schedule(PAGE_SIZE_RETRY_MS);
          return;
        }
        try {
          const pageProxy = await pdf.getPage(pageNumber);
          if (cancelled) return;
          if (isAppScrollRenderHeld()
            || shouldPauseLookahead(scrollIdleFor(performance.now()), SCROLL_SETTLE_IDLE_MS)) {
            schedule(PAGE_SIZE_RETRY_MS);
            return;
          }
          const viewport = pageProxy.getViewport({ scale: 1 });
          reportSize(pageNumber, viewport.width, viewport.height);
          lookaheadFailures.current.delete(pageNumber);
          lookaheadTargets.current = lookaheadTargets.current.filter((target) => target !== pageNumber);
        } catch {
          // A single page that refuses metadata must not stop the rest.
          const failures = (lookaheadFailures.current.get(pageNumber) ?? 0) + 1;
          lookaheadFailures.current.set(pageNumber, failures);
          const retry = retryDelayAfterFailure(failures, PAGE_SIZE_RETRY_MS, PAGE_SIZE_MAX_FAILURES);
          if (retry === null) {
            lookaheadTargets.current = lookaheadTargets.current.filter((target) => target !== pageNumber);
            continue;
          }
          schedule(retry);
          return;
        }
      }
    };
    schedule(800);
    return () => {
      cancelled = true;
      if (timer != null) window.clearTimeout(timer);
    };
  }, [pdf, meta?.kind, page, reportSize]);

  /* ---------- layout ---------- */
  const isPdfBookMode = androidAutoInputRouting
    && layer === 'page'
    && meta?.kind === 'pdf'
    && pageSettings.androidPdfBookMode;
  const isPdfBookModeRef = useRef(isPdfBookMode);
  isPdfBookModeRef.current = isPdfBookMode;
  const activeTurnMode = isPdfBookMode
    ? 'book'
    : layer === 'board' || isPdfFullscreen ? 'continuous' : pageSettings.turnMode;
  continuousPdfMotionRef.current = layer === 'page' && meta?.kind === 'pdf' && activeTurnMode === 'continuous';
  const activeNavigationStep = isPdfBookMode || layer === 'board' || isPdfFullscreen ? 1 : pageSettings.navigationStep;
  const layoutSizes = useMemo(
    () => layer === 'board'
      ? whiteboardPages.map(({ width, height }) => ({ w: width, h: height }))
      : sizes,
    [layer, sizes, whiteboardPages],
  );
  const currentBoardInfo = whiteboardPages[page - 1] ?? whiteboardPages[0];
  const currentSourceSize = layer === 'board'
    ? { w: currentBoardInfo?.width ?? NOTE_SIZE.w, h: currentBoardInfo?.height ?? NOTE_SIZE.h }
    : sizes?.[page - 1] ?? NOTE_SIZE;
  const defaultBoardAppearance = useMemo<WhiteboardPageAppearance>(() => ({
    orientation: whiteboardDisplay.orientation,
    paperSize: whiteboardDisplay.paperSize,
    customDimensions: whiteboardDisplay.customDimensions,
    template: whiteboardDisplay.template,
    splitAxis: whiteboardDisplay.splitAxis,
    splitRatio: whiteboardDisplay.splitRatio,
    background: whiteboardBackground,
    customColor: whiteboardCustomColor,
    lineSpacing: whiteboardLineSpacing,
    lineColor: whiteboardLineColor,
    lineOpacity: whiteboardLineOpacity,
  }), [
    whiteboardBackground, whiteboardCustomColor, whiteboardDisplay.customDimensions, whiteboardDisplay.orientation,
    whiteboardDisplay.paperSize, whiteboardDisplay.splitAxis, whiteboardDisplay.splitRatio, whiteboardDisplay.template,
    whiteboardLineColor, whiteboardLineOpacity, whiteboardLineSpacing,
  ]);
  const nativeBoardSourceSignature = useMemo(() => JSON.stringify(whiteboardPages.map((info) => ({
    width: info.width,
    height: info.height,
    appearance: resolveWhiteboardPageAppearance(defaultBoardAppearance, info),
  }))), [defaultBoardAppearance, whiteboardPages]);
  const currentBoardAppearance = resolveWhiteboardPageAppearance(defaultBoardAppearance, currentBoardInfo);
  const boardPageDimensions = whiteboardPageSize(currentBoardAppearance.orientation, {
    width: currentSourceSize.w, height: currentSourceSize.h,
  }, currentBoardAppearance.paperSize, currentBoardAppearance.customDimensions);
  const freeSideRoom = freeSideRoomPx({ enabled: pageSettings.freePaperMovement, viewportWidth: box.w, layer, kind: meta?.kind, horizontal: pageSettings.scrollDirection === 'horizontal', rotation: pageSettings.rotation });
  const miniWhiteboardHeightByPage = useMemo(() => {
    const heights = new Map<number, number>();
    if (layer !== 'page' || meta?.kind !== 'pdf' || !sizes) return heights;
    for (const [index, size] of sizes.entries()) {
      const extensions = miniWhiteboardExtensions.filter((item) => item.page === index + 1);
      if (extensions.length) {
        const collapsedHeight = MINI_WHITEBOARD_COLLAPSED_HANDLE_HEIGHT_PX / Math.max(0.1, zoom);
        heights.set(index + 1, miniWhiteboardPageFlow(size.h, extensions, collapsedHeight).height - size.h);
      }
    }
    return heights;
  }, [layer, meta?.kind, miniWhiteboardExtensions, sizes, zoom]);
  const hasExpandedMiniWhiteboard = layer === 'page'
    && meta?.kind === 'pdf'
    && miniWhiteboardExtensions.some((extension) => !extension.collapsed);
  const layout = useMemo<Layout | null>(() => {
    if (!layoutSizes) return null;
    const pages = layer === 'board'
      ? layoutSizes.map((size, index) => {
        const pageAppearance = resolveWhiteboardPageAppearance(defaultBoardAppearance, whiteboardPages[index]);
        const boardSize = whiteboardPageSize(pageAppearance.orientation, { width: size.w, height: size.h }, pageAppearance.paperSize, pageAppearance.customDimensions);
        return { w: boardSize.width, h: boardSize.height };
      })
      : layoutSizes.map((size, index) => rotatedPageBounds(
        size.w,
        size.h + (meta?.kind === 'pdf' ? miniWhiteboardHeightByPage.get(index + 1) ?? 0 : 0),
        pageRotationForPage(pageSettings, index + 1),
      ));
    const stretch = layer === 'board' && whiteboardDisplay.displayMode === 'stretch';
    const stretchedWidth = Math.max(1, box.w - 24) * zoom;
    const stretchedHeight = Math.max(1, box.h - pagePad - bottomPad) * zoom;
    const pptxViewportFits = fullViewportPptxSlide
      ? pages.map((size) => resolvePptxViewportFit(size.w, size.h, box.w, box.h, zoom))
      : null;
    const ws = pages.map((size, index) => Math.round(
      pptxViewportFits?.[index].width ?? (stretch ? stretchedWidth : size.w * zoom),
    ));
    const hs = pages.map((size, index) => Math.round(
      pptxViewportFits?.[index].height ?? (stretch ? stretchedHeight : size.h * zoom),
    ));
    const averagePageHeight = hs.length ? hs.reduce((sum, height) => sum + height, 0) / hs.length : 0;
    const scaleXs = pages.map((_, index) => pptxViewportFits?.[index].scaleX ?? zoom);
    const scaleYs = pages.map((_, index) => pptxViewportFits?.[index].scaleY ?? zoom);
    const renderScales = pages.map((_, index) => pptxViewportFits?.[index].renderScale ?? zoom);
    const tops = Array.from({ length: layoutSizes.length }, () => 0);
    const lefts = Array.from({ length: layoutSizes.length }, () => 0);
    const spread = layer === 'page' && pageSettings.turnMode === 'spread' && !isPdfBookMode;
    const horizontal = isPdfBookMode ? false : layer === 'board'
      ? whiteboardDisplay.scrollAxis === 'horizontal'
      : !spread && (
        pageSettings.scrollDirection === 'horizontal' ||
        (pageSettings.scrollDirection === 'auto' && meta?.kind !== 'pptx' && pages[0].w > pages[0].h)
      );
    let maxW = 0, maxPtW = 0, total = 0, totalWidth = 0;
    if (isPdfBookMode && pages.length) {
      const window = pdfBookPageWindow(page, pages.length);
      const stagePages = window.pageNumbers.map((pageNumber) => pageNumber - 1);
      const stageWidth = Math.max(1, ...stagePages.map((index) => ws[index] ?? 1));
      const stageHeight = Math.max(1, ...stagePages.map((index) => hs[index] ?? 1));
      const stageTop = Math.max(0, Math.round((Math.max(box.h, stageHeight) - stageHeight) / 2));
      const stageLeft = Math.max(0, Math.round((Math.max(box.w, stageWidth) - stageWidth) / 2));
      tops.fill(stageTop);
      lefts.fill(stageLeft);
      const currentIndex = Math.max(0, Math.min(pages.length - 1, page - 1));
      return {
        tops,
        lefts,
        hs,
        ws,
        scaleXs,
        scaleYs,
        renderScales,
        total: Math.max(box.h, stageHeight),
        totalWidth: Math.max(box.w, stageWidth),
        maxW: stageWidth,
        maxPtW: Math.max(1, ...stagePages.map((index) => pages[index]?.w ?? 1)),
        averagePageHeight: hs[currentIndex] ?? stageHeight,
        horizontal: false,
      };
    }
    if (isPdfFullscreen && !isPdfBookMode && pages.length) {
      const index = Math.max(0, Math.min(pages.length - 1, fullscreenFitReferencePage.current - 1));
      const displayMode: PdfDisplayFit = fit === 'width' || fit === 'page' || fit === 'fill' || fit === 'stretch'
        ? fit : 'manual';
      const continuous = computePdfContinuousPageLayout({
        pages,
        referencePage: index,
        viewportWidth: box.w,
        viewportHeight: box.h,
        mode: displayMode,
        manualScale: zoom,
        normalizePageWidths: displayMode === 'manual',
        gap: PDF_CONTINUOUS_PAGE_GAP,
      });
      return { ...continuous, lefts: continuous.lefts.map((l) => l + freeSideRoom), totalWidth: continuous.totalWidth + 2 * freeSideRoom, horizontal: false };
    }
    if (layer === 'page' && meta?.kind === 'pdf' && activeTurnMode === 'continuous'
      && !horizontal && !spread && pages.length > 0 && (fit === 'width' || fit === null)) {
      const horizontalFitInset = fit === 'width' || isFs ? 0 : 24;
      const referenceIndex = Math.max(0, Math.min(
        pages.length - 1,
        Math.floor(fitWidthReferencePage.current - 1),
      ));
      const continuous = computePdfContinuousPageLayout({
        pages,
        referencePage: referenceIndex,
        viewportWidth: Math.max(1, box.w - horizontalFitInset),
        viewportHeight: 1,
        mode: fit === 'width' ? 'width' : 'manual',
        manualScale: zoom,
        normalizePageWidths: fit === null,
        gap: PDF_CONTINUOUS_PAGE_GAP,
      });
      const totalWidth = continuous.totalWidth + horizontalFitInset + 2 * freeSideRoom;
      const innerWidth = Math.max(box.w, totalWidth);
      return {
        ...continuous,
        tops: continuous.tops.map((top) => top + pagePad),
        lefts: continuous.ws.map((width) => Math.max(0, (innerWidth - width) / 2)),
        total: continuous.total + pagePad + bottomPad,
        totalWidth,
        horizontal: false,
      };
    }
    if (horizontal) {
      const flow = layer === 'board'
        ? computeWhiteboardPageFlow(ws.map((w, i) => ({ w, h: hs[i] })), 'horizontal')
        : null;
      const maxH = Math.max(...hs, 1);
      let x = 12;
      for (let i = 0; i < layoutSizes.length; i++) {
        lefts[i] = flow ? 12 + flow.lefts[i] : x;
        tops[i] = pagePad + (flow ? flow.tops[i] : Math.round((maxH - hs[i]) / 2));
        x += ws[i] + (flow ? WHITEBOARD_PAGE_GAP : GAP);
        maxPtW = Math.max(maxPtW, pages[i].w);
      }
      maxW = flow ? flow.width : x - GAP - 12;
      totalWidth = maxW + 24;
      total = maxH + pagePad + bottomPad;
    } else if (spread) {
      let y = pagePad;
      const rows: Array<{ start: number; end: number; width: number; height: number }> = [];
      for (let start = 0; start < layoutSizes.length; start += 2) {
        const end = Math.min(start + 1, layoutSizes.length - 1);
        const width = ws[start] + (end !== start ? GAP + ws[end] : 0);
        const height = Math.max(hs[start], hs[end]);
        rows.push({ start, end, width, height });
        maxW = Math.max(maxW, width);
        maxPtW = Math.max(maxPtW, pages[start].w + (end !== start ? pages[end].w : 0));
      }
      for (const row of rows) {
        let x = 12 + Math.round((maxW - row.width) / 2);
        for (let i = row.start; i <= row.end; i++) {
          tops[i] = y;
          lefts[i] = x;
          x += ws[i] + GAP;
        }
        y += row.height + GAP;
      }
      total = y - GAP + bottomPad;
      maxW += 24;
      totalWidth = maxW;
    } else {
      if (layer === 'board') {
        const flow = computeWhiteboardPageFlow(ws.map((w, i) => ({ w, h: hs[i] })), 'vertical');
        for (let i = 0; i < layoutSizes.length; i++) {
          tops[i] = pagePad + flow.tops[i];
          maxW = Math.max(maxW, ws[i]);
          maxPtW = Math.max(maxPtW, pages[i].w);
        }
        total = flow.height + pagePad + bottomPad;
        totalWidth = flow.width + 24;
      } else {
        const pageTurnSlots = meta?.kind === 'pptx' && activeTurnMode !== 'continuous';
        let y = pagePad;
        for (let i = 0; i < layoutSizes.length; i++) {
          tops[i] = y;
          y += pageTurnSlots
            ? resolvePptxPageTurnStride(hs[i], box.h, PDF_CONTINUOUS_PAGE_GAP)
            : hs[i] + PDF_CONTINUOUS_PAGE_GAP;
          maxW = Math.max(maxW, ws[i]);
          maxPtW = Math.max(maxPtW, pages[i].w);
        }
        if (pageTurnSlots && layoutSizes.length) {
          const lastIndex = layoutSizes.length - 1;
          const lastTop = tops[lastIndex];
          total = Math.max(
            box.h,
            lastTop + box.h - pagePad,
            lastTop + hs[lastIndex] + bottomPad,
          );
        } else {
          total = y - PDF_CONTINUOUS_PAGE_GAP + bottomPad;
        }
        totalWidth = maxW + 24;
      }
    }
    return {
      tops, lefts, hs, ws, scaleXs, scaleYs, renderScales, total,
      totalWidth: fullViewportPptxSlide ? box.w : horizontal || activeTurnMode === 'spread' ? totalWidth : totalWidth + 2 * freeSideRoom,
      maxW, maxPtW, averagePageHeight, horizontal,
    };
  }, [freeSideRoom, layoutSizes, zoom, fit, isPdfFullscreen, isPdfBookMode, page, pagePad, bottomPad, pageSettings.rotation, pageSettings.rotationByPage, pageSettings.turnMode, pageSettings.scrollDirection, layer, meta?.kind, miniWhiteboardHeightByPage, whiteboardDisplay.orientation, whiteboardDisplay.paperSize, whiteboardDisplay.customDimensions, whiteboardDisplay.template, whiteboardDisplay.splitAxis, whiteboardDisplay.splitRatio, whiteboardDisplay.displayMode, whiteboardDisplay.scrollAxis, whiteboardBackground, whiteboardCustomColor, whiteboardLineSpacing, whiteboardLineColor, whiteboardLineOpacity, whiteboardPages, box.w, box.h]);

  // Sideways panning only helps once the page is wider than the reader. With
  // fit-width, or any zoom that still fills the width, the leftover strip is just
  // page padding, and spending it made the page drift sideways under the finger
  // (and during vertical flings). Lock it automatically in that state; the manual
  // lock toggle still forces the lock at any zoom.
  // Normal (windowed) mode needs the same lock: with fit-width the 12px page padding was free to pan, so the page
  // drifted left and right under the finger on the tablet. Horizontal-scroll documents are left alone.
  const normalReaderLockScope = !isFs && layer === 'page' && (meta?.kind === 'pdf' || meta?.kind === 'pptx') && !(layout?.horizontal);
  const horizontalPanAutoLocked = shouldAutoLockHorizontalPan({
    fullscreen: isPdfFullscreen || isFullscreenPptx || normalReaderLockScope,
    fit,
    contentWidth: layout?.totalWidth ?? Number.POSITIVE_INFINITY,
    viewportWidth: box.w,
    horizontalPadding: pagePad,
  });
  horizontalPanLockedRef.current = !pageSettings.freePaperMovement
    && (((isPdfFullscreen || isFullscreenPptx) && (horizontalPanLocked || horizontalPanAutoLocked)) || (normalReaderLockScope && horizontalPanAutoLocked));
  useEffect(() => {
    if (!horizontalPanAutoLocked || pageSettings.freePaperMovement) return;
    const el = containerRef.current;
    if (!el) return;
    const centeredLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2);
    if (Math.abs(el.scrollLeft - centeredLeft) > 1) el.scrollLeft = centeredLeft;
  }, [horizontalPanAutoLocked, pageSettings.freePaperMovement, layout, zoom, fit, box.w]);
  // Free paper movement: start with the page centered in its new side room (once per ON switch / document).
  const sideRoomCenteredFor = useRef('');
  useEffect(() => {
    const el = containerRef.current;
    if (!el || freeSideRoom <= 0 || !layout) { sideRoomCenteredFor.current = ''; return; }
    const key = `${docId}:${freeSideRoom}`;
    if (sideRoomCenteredFor.current === key) return;
    sideRoomCenteredFor.current = key;
    el.scrollLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2);
  }, [freeSideRoom, layout, docId]);
  layoutRef.current = layout;
  const landscapePageCacheMode = androidAutoInputRouting
    && layer === 'page'
    && meta?.kind === 'pdf'
    && box.w > box.h;
  const currentPdfRenderScale = layout?.renderScales[page - 1] ?? zoom;
  landscapePageCacheRef.current = landscapePageCacheMode && currentPdfRenderScale <= 2.5;
  expandedPdfPageWindowRef.current = fitModeForPdfRenderRef.current
    || landscapePageCacheRef.current;
  const pageCount = layer === 'board' ? whiteboardPages.length : sizes?.length ?? meta?.pageCount ?? 1;
  const rotateCurrentPageBy = (delta: number) => {
    setPageRotation(currentPageRotation + delta);
    toast({ title: t('تم تدوير الصفحة الحالية', 'Rotated current page'), duration: 1800 });
  };
  const rotateAllPagesBy = (delta: number) => {
    pendingLayoutPage.current = page - 1;
    setPageSettings(rotateAllPageRotations(pageSettings, pageCount, delta));
    toast({ title: t('تم تدوير جميع صفحات الملف', 'Rotated all pages'), duration: 1800 });
  };
  const beginRotationPress = (delta: number, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    clearRotationPressTimer();
    rotationPressOrigin.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    suppressRotationClick.current = false;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Click behavior still works without capture. */ }
    rotationPressTimer.current = window.setTimeout(() => {
      rotationPressTimer.current = null;
      if (!rotationPressOrigin.current) return;
      rotationPressOrigin.current = null;
      suppressRotationClick.current = true;
      rotateAllPagesBy(delta);
    }, PAGE_ROTATION_LONG_PRESS_MS);
  };
  const moveRotationPress = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const origin = rotationPressOrigin.current;
    if (!origin || origin.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 10) {
      clearRotationPressTimer();
      rotationPressOrigin.current = null;
    }
  };
  const endRotationPress = (cancelled = false) => {
    clearRotationPressTimer();
    rotationPressOrigin.current = null;
    if (cancelled) suppressRotationClick.current = false;
  };
  const clickRotation = (delta: number) => {
    if (suppressRotationClick.current) {
      suppressRotationClick.current = false;
      return;
    }
    rotateCurrentPageBy(delta);
  };
  const sourcePdfPageCount = meta?.kind === 'pdf' ? pdf?.numPages ?? meta.pageCount : 0;
  const pdfPageScrubberEnabled = meta?.kind === 'pdf' && layer === 'page' && pageCount > 1;
  const pptxSlideScrubberEnabled = meta?.kind === 'pptx' && layer === 'page' && pageCount > 1;
  const pageScrubberEnabled = pdfPageScrubberEnabled || pptxSlideScrubberEnabled;
  const pageScrubberVisible = pdfPageScrubberEnabled
    || (pptxSlideScrubberEnabled && layout?.horizontal);
  const compactPageControls = pageScrubberEnabled || !isFs;
  const showFullscreenPageZoomControls = fullscreenPageControlsShowZoom;
  const showFullscreenPageCounter = readerDrawerSettings.showPageNumber && (
    (fullscreenPageControlsShowNumber && (!pageScrubberEnabled || fullscreenCounterEditing)) || persistentPdfPageCounter
  );
  const compactPageCounterWidth = `${72 + (String(page).length + String(pageCount).length) * 8}px`;
  const currentPdfSourcePage = Math.max(1, Math.min(
    sourcePdfPageCount || 1,
    layerViewsRef.current.page?.page ?? initialView.layerViews?.page?.page ?? meta?.lastPage ?? 1,
  ));
  const spreadStartPage = Math.floor((page - 1) / 2) * 2 + 1;
  const canGoPrevious = activeTurnMode === 'spread' ? spreadStartPage > 1 : page > 1;
  const canGoNext = activeTurnMode === 'spread' ? spreadStartPage + 2 <= pageCount : page < pageCount;
  useEffect(() => {
    if (layer === 'board') {
      setScrollAxis(whiteboardDisplay.scrollAxis);
      return;
    }
    if (isPdfFullscreen || isPdfBookMode) {
      setScrollAxis('vertical');
      return;
    }
    if (pageSettings.turnMode === 'spread') {
      setScrollAxis('vertical');
      return;
    }
    if (meta?.kind === 'pptx') {
      setScrollAxis(resolvePptxScrollAxis(pageSettings.scrollDirection));
      return;
    }
    if (pageSettings.scrollDirection !== 'auto') {
      setScrollAxis(pageSettings.scrollDirection);
      return;
    }
    const size = sizes?.[0];
    if (!size) { setScrollAxis('vertical'); return; }
    const bounds = rotatedPageBounds(size.w, size.h, pageRotationForPage(pageSettings, 1));
    setScrollAxis(bounds.w > bounds.h ? 'horizontal' : 'vertical');
  }, [layer, isPdfFullscreen, isPdfBookMode, whiteboardDisplay.scrollAxis, pageSettings.scrollDirection, pageSettings.turnMode, pageSettings.rotation, pageSettings.rotationByPage, sizes, setScrollAxis, meta?.kind]);

  /* ---------- container size + fit ---------- */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateBox = () => {
      if (splitDividerDraggingRef.current || splitResizeAwaitingFitRef.current) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      setBox((current) => current.w === w && current.h === h ? current : { w, h });
    };
    const ro = new ResizeObserver(updateBox);
    ro.observe(el);
    updateBox();
    return () => ro.disconnect();
  }, [meta]);
  const maxPtW = layout?.maxPtW ?? 0;
  useEffect(() => {
    if (splitDividerDragging || splitResizeAwaitingFitRef.current) return;
    if (!sizes || !box.w) return;
    const explicitlyRequested = lastFitRequest.current !== fitRequest;
    const updateFittedZoom = (target: number) => setZoom((current) =>
      layer !== 'board' || shouldUpdateWhiteboardFitZoom(current, target, fitApplied.current, explicitlyRequested)
        ? target
        : current);
    if (fullViewportPptxSlide && fit) {
      updateFittedZoom(1);
      fitApplied.current = true;
      lastFitRequest.current = fitRequest;
      toolbarInsetReflowPending.current = false;
      return;
    }
    if (!fit) return;
    const hasSideDockedToolbar = toolbarReaderInsets.left > 0 || toolbarReaderInsets.right > 0;
    // In a multi-document workspace, apply Fit on open or on command, not on every divider/window resize.
    if (layer === 'page' && !isFs && preserveZoomOnResize && pageSettings.preserveViewOnResize
      && fitApplied.current && !explicitlyRequested && !toolbarInsetReflowPending.current
      && Date.now() - fitMountedAt.current > FIT_SETTLE_WINDOW_MS) return;
    if (isPdfFullscreen && fit === 'stretch') {
      updateFittedZoom(1);
    } else if (isPdfFullscreen) {
      const source = sizes[fullscreenFitReferencePage.current - 1] ?? sizes[0];
      const { w: pageWidth, h: pageHeight } = rotatedPageBounds(source.w, source.h, pageRotationForPage(pageSettings, fullscreenFitReferencePage.current));
      const displayMode: PdfDisplayFit = fit === 'width' || fit === 'page' || fit === 'fill' ? fit : 'fill';
      const geometry = computePdfDisplayGeometry(pageWidth, pageHeight, box.w, box.h, displayMode);
      updateFittedZoom(Math.max(0.2, Math.min(12, geometry.scale)));
    } else if (fit === 'width') {
      const fillsContinuousPdfReader = layer === 'page'
        && meta?.kind === 'pdf'
        && activeTurnMode === 'continuous'
        && !layout?.horizontal
        && pageSettings.turnMode !== 'spread'
        && !isPdfBookMode;
      const horizontalInset = fillsContinuousPdfReader || isFs || hasSideDockedToolbar ? 0 : 24;
      const widthRefSource = sizes[fitWidthReferencePage.current - 1] ?? sizes[0];
      const widthRefBounds = widthRefSource
        ? rotatedPageBounds(widthRefSource.w, widthRefSource.h, pageRotationForPage(pageSettings, fitWidthReferencePage.current))
        : null;
      const fitWidthBasis = fitWidthReferenceWidth({
        layer,
        spread: pageSettings.turnMode === 'spread' && !isPdfBookModeRef.current,
        horizontal: layout?.horizontal ?? false,
        maxPtW,
        referencePageWidth: widthRefBounds?.w ?? 0,
      });
      updateFittedZoom(Math.max(0.25, Math.min(4, (box.w - horizontalInset) / fitWidthBasis)));
    } else {
      const source = layer === 'board'
        ? { w: boardPageDimensions.width, h: boardPageDimensions.height }
        : sizes[fitPageReferencePage.current - 1] ?? sizes[0];
      const s = layer === 'board' ? source : rotatedPageBounds(source.w, source.h, pageRotationForPage(pageSettings, fitPageReferencePage.current));
      const horizontalFitInset = isFullscreenPptx || hasSideDockedToolbar ? 0 : 24;
      updateFittedZoom(Math.max(0.2, Math.min(4, Math.min((box.w - horizontalFitInset) / s.w, (box.h - pagePad - bottomPad) / s.h))));
    }
    fitApplied.current = true;
    lastFitRequest.current = fitRequest;
    toolbarInsetReflowPending.current = false;
  }, [fit, fitRequest, isFs, isPdfFullscreen, isFullscreenPptx, fullViewportPptxSlide, preserveZoomOnResize, pageSettings.preserveViewOnResize, pageSettings.rotation, pageSettings.rotationByPage, sizes, box, toolbarReaderInsets, maxPtW, pageSettings.turnMode, layout?.horizontal, activeTurnMode, isPdfBookMode, meta?.kind, pagePad, bottomPad, layer, boardPageDimensions.width, boardPageDimensions.height, splitDividerDragging]);

  const queueZoomAnchor = useCallback((point?: { clientX: number; clientY: number }) => {
    const el = containerRef.current;
    const pointerSlot = isPdfFullscreen && point
      ? document.elementFromPoint(point.clientX, point.clientY)?.closest<HTMLElement>('[data-testid^="page-slot-"]') ?? null
      : null;
    const activeSlot = el?.querySelector<HTMLElement>(`[data-testid="page-slot-${page}"]`) ?? null;
    const slot = pointerSlot && el?.contains(pointerSlot) ? pointerSlot : activeSlot;
    if (!el || !slot) return;
    const targetPage = isPdfFullscreen
      ? Number(slot.dataset.testid?.match(/^page-slot-(\d+)$/)?.[1] ?? page)
      : page;
    if (!Number.isFinite(targetPage) || targetPage < 1) return;
    const viewport = el.getBoundingClientRect();
    const pageRect = slot.getBoundingClientRect();
    const clientX = point?.clientX ?? viewport.left + el.clientWidth / 2;
    const clientY = point?.clientY ?? viewport.top + el.clientHeight / 2;
    pendingZoomAnchor.current = {
      page: targetPage,
      anchor: pageAnchorAtViewportPoint({
        pageLeft: el.scrollLeft + pageRect.left - viewport.left,
        pageTop: el.scrollTop + pageRect.top - viewport.top,
        pageWidth: pageRect.width,
        pageHeight: pageRect.height,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
        viewportX: clientX - viewport.left,
        viewportY: clientY - viewport.top,
      }),
      viewportX: clientX - viewport.left,
      viewportY: clientY - viewport.top,
    };
    if (isPdfFullscreen) {
      pendingFullscreenAnchor.current = null;
      if (targetPage !== page) {
        fullscreenScrollDrivenPage.current = null;
        setPage(targetPage);
        setPageInput(String(targetPage));
      }
    }
  }, [isPdfFullscreen, page]);
  const zoomBy = useCallback((f: number, point?: { clientX: number; clientY: number }) => {
    if (zoomLockedRef.current) { pingZoomPill(); return; }
    if (androidNativePdfAttached && androidNativePdfLayer === layer
      && androidNativePdfPreference === 'native' && nativeViewportId && meta?.kind === 'pdf'
      && isAndroidTauriRuntime()) {
      zoomAndroidNativePdfViewport(nativeViewportId, f);
      return;
    }
    queueZoomAnchor(point);
    setFit(null);
    setZoom((z) => scaleZoomByFactor(z, f, 0.25, isPdfFullscreen ? 12 : 4));
  }, [androidNativePdfAttached, androidNativePdfLayer, androidNativePdfPreference, isPdfFullscreen, layer, meta?.kind, nativeViewportId, queueZoomAnchor, pingZoomPill]);
  useEffect(() => {
    onZoomChange(pane, zoom);
  }, [onZoomChange, pane, zoom]);
  useEffect(() => {
    if (!zoomSyncEnabled || !zoomSyncRequest || zoomSyncRequest.targetPane !== pane || zoomSyncRequest.targetDocId !== docId
      || zoomSyncRequest.revision === lastAppliedZoomSyncRevision.current) return;
    lastAppliedZoomSyncRevision.current = zoomSyncRequest.revision;
    if (zoomLockedRef.current) return;
    const nativeZoomTarget = androidNativePdfAttached && androidNativePdfLayer === layer
      && androidNativePdfPreference === 'native'
      && !!nativeViewportId && meta?.kind === 'pdf' && isAndroidTauriRuntime();
    const target = Math.max(nativeZoomTarget ? 0.6 : 0.25, Math.min(
      nativeZoomTarget ? 5 : isPdfFullscreen ? 12 : 4,
      zoomSyncRequest.zoom,
    ));
    if (Math.abs(target - zoom) < 0.005) {
      onZoomChange(pane, zoom);
      return;
    }
    if (nativeZoomTarget && nativeViewportId) {
      zoomAndroidNativePdfViewport(nativeViewportId, target / zoom);
      setFit(null);
      setZoom(target);
      return;
    }
    queueZoomAnchor();
    setFit(null);
    setZoom(target);
  }, [
    androidNativePdfAttached, androidNativePdfLayer, androidNativePdfPreference, docId, isPdfFullscreen,
    layer, meta?.kind, nativeViewportId, onZoomChange, pane, queueZoomAnchor, zoom,
    zoomSyncEnabled, zoomSyncRequest,
  ]);
  useEffect(() => {
    if (!sharedPaneLayout || !nativeScrollSyncRequest || nativeScrollSyncRequest.targetPane !== pane
      || nativeScrollSyncRequest.targetDocId !== docId
      || nativeScrollSyncRequest.revision === lastAppliedNativeScrollSyncRevision.current
      || !androidNativePdfAttached || androidNativePdfPreference !== 'native'
      || androidNativePdfLayer !== layer || !nativeViewportId || meta?.kind !== 'pdf'
      || (layer !== 'page' && layer !== 'board') || !isAndroidTauriRuntime()) return;
    lastAppliedNativeScrollSyncRevision.current = nativeScrollSyncRequest.revision;
    scrollAndroidNativePdfViewportToAnchor(
      nativeViewportId,
      nativeScrollSyncRequest.anchorPage,
      nativeScrollSyncRequest.anchorOffset,
    );
  }, [
    androidNativePdfAttached, androidNativePdfLayer, androidNativePdfPreference, docId, layer, meta?.kind,
    nativeScrollSyncRequest, nativeViewportId, pane, sharedPaneLayout,
  ]);
  const recenterPdfPage = useCallback(() => {
    if (!isPdfFullscreen) return;
    const el = containerRef.current;
    const currentLayout = layoutRef.current;
    if (!el || !currentLayout) return;
    const index = page - 1;
    pendingZoomAnchor.current = null;
    pendingFullscreenAnchor.current = null;
    const scroll = scrollToPageAnchor({
      pageLeft: currentLayout.lefts[index] ?? 0,
      pageTop: currentLayout.tops[index] ?? 0,
      pageWidth: currentLayout.ws[index] ?? 1,
      pageHeight: currentLayout.hs[index] ?? 1,
      anchor: { x: 0.5, y: 0.5 },
      viewportWidth: el.clientWidth,
      viewportHeight: el.clientHeight,
      contentWidth: currentLayout.totalWidth,
      contentHeight: currentLayout.total,
    });
    el.scrollLeft = scroll.left;
    el.scrollTop = scroll.top;
    fullscreenAnchor.current = { x: 0.5, y: 0.5 };
  }, [isPdfFullscreen, page]);
  const fitCurrentPdfWidth = useCallback(() => {
    if (!isPdfFullscreen) return;
    setZoomPickMode(null);
    applyFitMode('width');
  }, [applyFitMode, isPdfFullscreen]);
  const zoomAtPickedPoint = useCallback((point: { clientX: number; clientY: number }) => {
    if (!isPdfFullscreen || !zoomPickMode || zoomLockedRef.current) return;
    queueZoomAnchor(point);
    setFit(null);
    setZoom((current) => applyPdfZoomPick(current, zoomPickMode, 0.25, 12).zoom);
  }, [isPdfFullscreen, queueZoomAnchor, zoomPickMode]);
  pinchZoomRef.current = zoomBy;

  /* ---------- scroll tracking: visible range + active page ---------- */
  const anchor = useRef({ i: 0, off: 0 });
  const miniWhiteboardResizeViewportRef = useRef<MiniWhiteboardResizeViewport | null>(null);
  const miniWhiteboardResizeReleaseFrameRef = useRef<number>(0);
  const pendingWhiteboardAxisPersist = useRef(false);
  const pendingLayoutPage = useRef<number | null>(null);
  const navLock = useRef(0);
  const navTarget = useRef<number | null>(null);
  const smoothPageNavigation = useRef(false);
  const didInit = useRef(false);
  const rafId = useRef(0);

  const scheduleAndroidPdfVirtualizationCheck = useCallback((visibleFirst: number, visibleLast: number) => {
    if (!performanceSettings.frameTiming || !pdf || !isAndroidTauriRuntime()
      || layer !== 'page' || meta?.kind !== 'pdf' || visibleLast < visibleFirst) return;
    const rangeKey = `${docId}:${visibleFirst}:${visibleLast}`;
    if (lastVirtualizationCheckKeyRef.current === rangeKey) return;
    lastVirtualizationCheckKeyRef.current = rangeKey;
    const checkStillVisible = () => {
      const el = containerRef.current;
      const currentLayout = layoutRef.current;
      if (!el || !currentLayout || !currentLayout.tops.length) return false;
      const starts = isPdfFullscreen ? currentLayout.tops : currentLayout.horizontal ? currentLayout.lefts : currentLayout.tops;
      const extents = isPdfFullscreen ? currentLayout.hs : currentLayout.horizontal ? currentLayout.ws : currentLayout.hs;
      const position = isPdfFullscreen ? el.scrollTop : currentLayout.horizontal ? el.scrollLeft : el.scrollTop;
      const viewport = isPdfFullscreen ? el.clientHeight || 1
        : currentLayout.horizontal ? el.clientWidth || 1 : el.clientHeight || 1;
      const visible = getVisiblePdfPageRange(starts, extents, position, viewport, isPdfFullscreen ? undefined : 0.38);
      let first = visible.first;
      if (!isPdfFullscreen && activeTurnMode === 'spread') {
        while (first > 0 && starts[first - 1] === starts[first]) first -= 1;
      }
      return first === visibleFirst && visible.last === visibleLast;
    };
    const getMissingPages = () => {
      const el = containerRef.current;
      if (!el || !checkStillVisible()) return null;
      const missing: number[] = [];
      for (let index = visibleFirst; index <= visibleLast; index += 1) {
        const pageNumber = index + 1;
        if (!el.querySelector(`[data-testid="canvas-pdf-page-${pageNumber}"]`)) missing.push(pageNumber);
      }
      return missing;
    };
    requestAnimationFrame(() => {
      const firstCheck = getMissingPages();
      if (firstCheck === null) return;
      if (firstCheck.length === 0) {
        const trace = androidPdfScrollTraceRef.current;
        if (trace) trace.virtualizationCheckCount += 1;
        return;
      }
      requestAnimationFrame(() => {
        const secondCheck = getMissingPages();
        if (secondCheck === null) return;
        const trace = androidPdfScrollTraceRef.current;
        if (trace) {
          trace.virtualizationCheckCount += 1;
          if (secondCheck.length === 0) trace.virtualizationTransientMissingPages += firstCheck.length;
          else trace.virtualizationMissingCheckCount += 1;
        }
        if (secondCheck.length > 0) {
          recordAndroidPdfPageRenderEvent({
            pageNumber: secondCheck[0],
            phase: 'virtualization-check',
            visiblePageFirst: visibleFirst + 1,
            visiblePageLast: visibleLast + 1,
            visiblePageCount: visibleLast - visibleFirst + 1,
            mountedVisiblePageCount: visibleLast - visibleFirst + 1 - secondCheck.length,
            missingVisiblePageCount: secondCheck.length,
            virtualizationCheckDelayFrames: 2,
          });
        }
      });
    });
  }, [activeTurnMode, docId, isPdfFullscreen, layer, meta?.kind, pdf, performanceSettings.frameTiming]);

  const recordAndroidPdfScrollWork = useCallback((kind: 'range-sync' | 'frame-measure', durationMs: number) => {
    if (!performanceSettings.frameTiming || !isAndroidTauriRuntime() || layer !== 'page' || meta?.kind !== 'pdf') return;
    const trace = androidPdfScrollTraceRef.current;
    if (!trace || !Number.isFinite(durationMs) || durationMs < 0) return;
    if (kind === 'range-sync') {
      trace.rangeSyncCount += 1;
      trace.rangeSyncTotalMs += durationMs;
      trace.rangeSyncMaxMs = Math.max(trace.rangeSyncMaxMs, durationMs);
    } else {
      trace.frameMeasureCount += 1;
      trace.frameMeasureTotalMs += durationMs;
      trace.frameMeasureMaxMs = Math.max(trace.frameMeasureMaxMs, durationMs);
    }
  }, [layer, meta?.kind, performanceSettings.frameTiming]);

  const measure = useCallback(() => {
    const el = containerRef.current, Lo = layoutRef.current;
    if (!el || !Lo || !Lo.tops.length) return;
    {
      // Scroll speed drives how far ahead pages are rendered, so a fast fling
      // never outruns the rendered window and leaves blank pages.
      const speed = scrollSpeedRef.current.speed;
      if (Math.abs(speed) >= 0.05) scrollDirectionRef.current = speed < 0 ? -1 : 1;
      const extent = Lo.horizontal ? Lo.maxW : Lo.averagePageHeight;
      const adaptivePdfWindow = layer === 'page' && meta?.kind === 'pdf';
      const motionPadding = renderWindowPadding(speed, extent, MAX_RENDER_AHEAD);
      const motionAhead = Math.max(2, motionPadding.back, motionPadding.fwd);
      const nextPad = adaptivePdfWindow
        ? scrollMotionRenderHoldRef.current
          ? androidMotionRenderPadding(
            continuousPdfMotionRef.current,
            scrollDirectionRef.current,
            motionAhead,
          )
          : expandedPdfPageWindowRef.current
            ? fitModeRenderPadding(
              true,
              renderNeighborsRef.current,
              scrollDirectionRef.current,
              adaptivePrefetchAheadRef.current,
            )
            : adaptivePagePadding(
              renderNeighborsRef.current,
              false,
              scrollDirectionRef.current,
              adaptivePrefetchAheadRef.current,
            )
        : renderWindowForNeighbors(
          renderNeighborsRef.current,
          renderWindowPadding(speed, extent || 1, MAX_RENDER_AHEAD),
        );
      setScrollPad((cur) => (cur.back === nextPad.back && cur.fwd === nextPad.fwd ? cur : nextPad));
      if (adaptivePdfWindow) {
        if (scrollPadResetRef.current !== null) window.clearTimeout(scrollPadResetRef.current);
        scrollPadResetRef.current = null;
      } else {
        if (scrollPadResetRef.current !== null) window.clearTimeout(scrollPadResetRef.current);
        scrollPadResetRef.current = window.setTimeout(() => {
          scrollPadResetRef.current = null;
          scrollSpeedRef.current = { ...scrollSpeedRef.current, speed: 0 };
          const restPad = renderWindowForNeighbors(renderNeighborsRef.current, { back: BASE_RENDER_PADDING, fwd: BASE_RENDER_PADDING });
          setScrollPad((cur) => (cur.back === restPad.back && cur.fwd === restPad.fwd ? cur : restPad));
        }, 220);
      }
    }
    if (isPdfFullscreen) {
      const position = el.scrollTop;
      const viewport = el.clientHeight || 1;
      const visible = getVisiblePdfPageRange(Lo.tops, Lo.hs, position, viewport);
      const vf = visible.first;
      const vl = visible.last;
      const current = visible.current;
      const activePage = current + 1;
      scheduleAndroidPdfVirtualizationCheck(vf, vl);
      fullscreenAnchor.current = pageAnchorAtViewportCenter({
        pageLeft: Lo.lefts[current] ?? 0,
        pageTop: Lo.tops[current] ?? 0,
        pageWidth: Lo.ws[current] ?? 1,
        pageHeight: Lo.hs[current] ?? 1,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
        viewportWidth: el.clientWidth,
        viewportHeight: viewport,
      });
      anchor.current = { i: vf, off: (position - Lo.tops[vf]) / Math.max(1, Lo.hs[vf]) };
      setRange((r) => r.vf === vf && r.vl === vl ? r : { vf, vl });
      if (smoothFullscreenPageTarget.current === activePage) smoothFullscreenPageTarget.current = null;
      if (activePage !== page) {
        if (smoothFullscreenPageTarget.current !== null) return;
        fullscreenScrollDrivenPage.current = activePage;
        navTarget.current = null;
        navigationPageRef.current = activePage;
        setPage(activePage);
      }
      return;
    }
    const position = Lo.horizontal ? el.scrollLeft : el.scrollTop;
    const viewport = Lo.horizontal ? el.clientWidth || 1 : el.clientHeight || 1;
    const starts = Lo.horizontal ? Lo.lefts : Lo.tops;
    const extents = Lo.horizontal ? Lo.ws : Lo.hs;
    if (smoothPageNavigation.current && navTarget.current !== null) {
      const maxPosition = Math.max(0, (Lo.horizontal ? Lo.totalWidth - el.clientWidth : Lo.total - el.clientHeight));
      const targetPosition = Math.max(0, Math.min(maxPosition, starts[navTarget.current] - 12));
      if (hasReachedPageScrollTarget(position, targetPosition)) smoothPageNavigation.current = false;
    }
    const visible = getVisiblePdfPageRange(starts, extents, position, viewport, 0.38);
    let vf = visible.first;
    let vl = visible.last;
    let cur = visible.current;
    if (activeTurnMode === 'spread') while (vf > 0 && starts[vf - 1] === starts[vf]) vf--;
    if (activeTurnMode === 'spread') {
      const rowStart = Math.floor(cur / 2) * 2;
      const currentRowStart = Math.floor((page - 1) / 2) * 2;
      cur = rowStart === currentRowStart ? page - 1 : rowStart;
    }
    anchor.current = { i: vf, off: (position - starts[vf]) / Math.max(1, extents[vf]) };
    if (layer === 'page' && meta?.kind === 'pdf') scheduleAndroidPdfVirtualizationCheck(vf, vl);
    setRange((r) => (r.vf === vf && r.vl === vl ? r : { vf, vl }));
    if (performance.now() > navLock.current) {
      navTarget.current = null;
      if (meta?.kind === 'pptx' && activeTurnMode !== 'continuous' && cur + 1 !== page) {
        requestPptxTransition(page, cur + 1);
      }
      navigationPageRef.current = cur + 1;
      setPage(cur + 1);
    }
  }, [activeTurnMode, androidAutoInputRouting, isPdfFullscreen, page, meta?.kind, requestPptxTransition, scheduleAndroidPdfVirtualizationCheck]);
  const measureAndroidFlingFrame = useCallback(() => {
    const traceStartedAt = isAndroidPdfMotionFrameTraceCaptureArmed() ? performance.now() : 0;
    measure();
    const el = containerRef.current;
    const currentLayout = layoutRef.current;
    if (!el || !currentLayout) {
      if (traceStartedAt) recordAndroidPdfFrameWork('fling-measure', performance.now() - traceStartedAt);
      return;
    }
    viewDataRef.current = {
      ...viewDataRef.current,
      scrollTop: el.scrollTop,
      scrollLeft: el.scrollLeft,
      ...(isPdfFullscreen
        ? { anchorPage: page, anchorOffset: fullscreenAnchor.current.y }
        : viewAnchor(currentLayout, el.scrollTop, el.scrollLeft)),
    };
    if (traceStartedAt) recordAndroidPdfFrameWork('fling-measure', performance.now() - traceStartedAt);
  }, [isPdfFullscreen, measure, page]);
  androidFlingFrameMeasureRef.current = measureAndroidFlingFrame;
  const syncVisibleRangeOnScroll = useCallback(() => {
    const el = containerRef.current, Lo = layoutRef.current;
    if (!el || !Lo || !Lo.tops.length) return;

    // A side-scrollbar drag can move beyond the mounted page window in one
    // native scroll event. Mount the destination slots immediately; the
    // heavier page and anchor bookkeeping stays coalesced in measure().
    if (isPdfFullscreen) {
      const visible = getVisiblePdfPageRange(Lo.tops, Lo.hs, el.scrollTop, el.clientHeight || 1);
      setRange((current) => current.vf === visible.first && current.vl === visible.last
        ? current
        : { vf: visible.first, vl: visible.last });
      return;
    }

    const position = Lo.horizontal ? el.scrollLeft : el.scrollTop;
    const viewport = Lo.horizontal ? el.clientWidth || 1 : el.clientHeight || 1;
    const starts = Lo.horizontal ? Lo.lefts : Lo.tops;
    const extents = Lo.horizontal ? Lo.ws : Lo.hs;
    const visible = getVisiblePdfPageRange(starts, extents, position, viewport, 0.38);
    let vf = visible.first;
    if (activeTurnMode === 'spread') {
      while (vf > 0 && starts[vf - 1] === starts[vf]) vf--;
    }
    setRange((current) => current.vf === vf && current.vl === visible.last
      ? current
      : { vf, vl: visible.last });
  }, [activeTurnMode, isPdfFullscreen]);
  const sampleAndroidPdfScroll = useCallback((
    element: HTMLDivElement,
    currentLayout: Layout,
    observedScrollLeft: number,
    observedScrollTop: number,
    fastScroll?: boolean,
  ) => {
    if (!isAndroidTauriRuntime() || layer !== 'page' || meta?.kind !== 'pdf') return;
    const now = performance.now();
    const pageNumber = Math.max(1, Math.min(currentLayout.lefts.length, pageRef.current));
    const pageIndex = pageNumber - 1;
    const pageLeft = currentLayout.lefts[pageIndex] ?? 0;
    const pageWidth = currentLayout.ws[pageIndex] ?? 0;
    const pageHeight = currentLayout.hs[pageIndex] ?? 0;
    const axisPosition = currentLayout.horizontal ? observedScrollLeft : observedScrollTop;
    const trace = androidPdfScrollTraceRef.current;
    if (!trace) {
      cancelAndroidPdfQualityRecoveryProbe(docId);
      androidPdfScrollTraceRef.current = {
        startedAt: now,
        lastAt: now,
        startPageNumber: pageNumber,
        endPageNumber: pageNumber,
        scrollStartLeft: observedScrollLeft,
        scrollEndLeft: observedScrollLeft,
        scrollMinLeft: observedScrollLeft,
        scrollMaxLeft: observedScrollLeft,
        scrollStartTop: observedScrollTop,
        scrollEndTop: observedScrollTop,
        scrollEventCount: 1,
        axisPosition,
        totalScrollDistancePx: 0,
        maxScrollSpeedPxPerMs: 0,
        slowScrollEventCount: fastScroll ? 0 : 1,
        fastScrollEventCount: fastScroll ? 1 : 0,
        scrollDirection: currentLayout.horizontal
          ? scrollDirectionRef.current > 0 ? 'right' : 'left'
          : scrollDirectionRef.current > 0 ? 'down' : 'up',
        rangeSyncCount: 0,
        rangeSyncTotalMs: 0,
        rangeSyncMaxMs: 0,
        frameMeasureCount: 0,
        frameMeasureTotalMs: 0,
        frameMeasureMaxMs: 0,
        touchPointerEventCount: 0,
        touchDomEventCount: 0,
        penEventCount: 0,
        penFrameCount: 0,
        penStallCount: 0,
        virtualizationCheckCount: 0,
        virtualizationMissingCheckCount: 0,
        virtualizationTransientMissingPages: 0,
        pageLeftStart: pageLeft,
        pageLeftEnd: pageLeft,
        pageWidthStart: pageWidth,
        pageWidthEnd: pageWidth,
        pageHeightStart: pageHeight,
        pageHeightEnd: pageHeight,
        viewportWidth: element.clientWidth,
        viewportHeight: element.clientHeight,
        horizontalPanLocked: horizontalPanLockedRef.current,
        dragHeld: androidDragRenderHoldRef.current,
        flingHeld: androidFlingRenderHoldRef.current,
        scrollHeld: isAppScrollRenderHeld(),
      };
    } else {
      const elapsedMs = Math.max(1, now - trace.lastAt);
      const axisDelta = axisPosition - trace.axisPosition;
      const absoluteDistance = Math.abs(axisDelta);
      trace.totalScrollDistancePx += absoluteDistance;
      trace.maxScrollSpeedPxPerMs = Math.max(trace.maxScrollSpeedPxPerMs, absoluteDistance / elapsedMs);
      trace.axisPosition = axisPosition;
      if (fastScroll) trace.fastScrollEventCount += 1;
      else trace.slowScrollEventCount += 1;
      if (absoluteDistance > 0.1) {
        const direction = currentLayout.horizontal
          ? axisDelta > 0 ? 'right' : 'left'
          : axisDelta > 0 ? 'down' : 'up';
        if (trace.scrollDirection && trace.scrollDirection !== direction) trace.scrollDirection = 'mixed';
        else trace.scrollDirection = direction;
      }
      trace.lastAt = now;
      trace.endPageNumber = pageNumber;
      trace.scrollEndLeft = observedScrollLeft;
      trace.scrollMinLeft = Math.min(trace.scrollMinLeft, observedScrollLeft);
      trace.scrollMaxLeft = Math.max(trace.scrollMaxLeft, observedScrollLeft);
      trace.scrollEndTop = observedScrollTop;
      trace.scrollEventCount += 1;
      trace.pageLeftEnd = pageLeft;
      trace.pageWidthEnd = pageWidth;
      trace.pageHeightEnd = pageHeight;
      trace.viewportWidth = element.clientWidth;
      trace.viewportHeight = element.clientHeight;
      trace.horizontalPanLocked = horizontalPanLockedRef.current;
      trace.dragHeld ||= androidDragRenderHoldRef.current;
      trace.flingHeld ||= androidFlingRenderHoldRef.current;
      trace.scrollHeld ||= isAppScrollRenderHeld();
    }

    if (androidPdfScrollTraceFlushTimerRef.current !== null) return;
    const flush = () => {
      androidPdfScrollTraceFlushTimerRef.current = null;
      const pending = androidPdfScrollTraceRef.current;
      if (!pending) return;
      const idleFor = performance.now() - pending.lastAt;
      if (idleFor < SCROLL_SETTLE_IDLE_MS) {
        androidPdfScrollTraceFlushTimerRef.current = window.setTimeout(
          flush,
          Math.max(32, SCROLL_SETTLE_IDLE_MS - idleFor),
        );
        return;
      }
      androidPdfScrollTraceRef.current = null;
      const motionProfile = pending.fastScrollEventCount > 0 && pending.slowScrollEventCount > 0
        ? 'mixed' : pending.fastScrollEventCount > 0 ? 'fast' : 'slow';
      const drawImageMetrics = consumeAndroidPdfFastScrollDrawImageMetrics();
      startAndroidPdfQualityRecoveryProbe({
        scope: docId,
        pageNumber: pending.endPageNumber,
        scale: currentLayout.renderScales[pending.endPageNumber - 1] ?? 1,
        scrollStartedAtMs: pending.startedAt,
        scrollEndedAtMs: pending.lastAt,
        motionProfile,
      });
      recordAndroidPdfPageRenderEvent({
        pageNumber: pending.endPageNumber,
        startPageNumber: pending.startPageNumber,
        phase: 'scroll-summary',
        scrollStartLeft: pending.scrollStartLeft,
        scrollEndLeft: pending.scrollEndLeft,
        scrollMinLeft: pending.scrollMinLeft,
        scrollMaxLeft: pending.scrollMaxLeft,
        scrollStartTop: pending.scrollStartTop,
        scrollEndTop: pending.scrollEndTop,
        scrollEventCount: pending.scrollEventCount,
        motionProfile,
        scrollDirection: pending.scrollDirection,
        maxScrollSpeedPxPerMs: pending.maxScrollSpeedPxPerMs,
        averageScrollSpeedPxPerMs: pending.totalScrollDistancePx
          / Math.max(1, pending.lastAt - pending.startedAt),
        slowScrollEventCount: pending.slowScrollEventCount,
        fastScrollEventCount: pending.fastScrollEventCount,
        fastScrollDrawImageCount: drawImageMetrics.count,
        fastScrollDrawImageTotalMs: drawImageMetrics.totalMs,
        fastScrollDrawImageMaxMs: drawImageMetrics.maxMs,
        fastScrollPreviewOnlyExperiment: isAndroidFastScrollPreviewOnlyExperimentEnabled(),
        rangeSyncCount: pending.rangeSyncCount,
        rangeSyncTotalMs: pending.rangeSyncTotalMs,
        rangeSyncMaxMs: pending.rangeSyncMaxMs,
        frameMeasureCount: pending.frameMeasureCount,
        frameMeasureTotalMs: pending.frameMeasureTotalMs,
        frameMeasureMaxMs: pending.frameMeasureMaxMs,
        virtualizationCheckCount: pending.virtualizationCheckCount,
        virtualizationMissingCheckCount: pending.virtualizationMissingCheckCount,
        virtualizationTransientMissingPages: pending.virtualizationTransientMissingPages,
        touchPointerEvents: pending.touchPointerEventCount,
        touchDomEvents: pending.touchDomEventCount,
        penEvents: pending.penEventCount,
        penFrames: pending.penFrameCount,
        penStalls: pending.penStallCount,
        pageLeftStart: pending.pageLeftStart,
        pageLeftEnd: pending.pageLeftEnd,
        pageWidthStart: pending.pageWidthStart,
        pageWidthEnd: pending.pageWidthEnd,
        pageHeightStart: pending.pageHeightStart,
        pageHeightEnd: pending.pageHeightEnd,
        viewportWidth: pending.viewportWidth,
        viewportHeight: pending.viewportHeight,
        horizontalPanLocked: pending.horizontalPanLocked,
        dragHeld: pending.dragHeld,
        flingHeld: pending.flingHeld,
        scrollHeld: pending.scrollHeld,
        durationMs: pending.lastAt - pending.startedAt,
      });
    };
    androidPdfScrollTraceFlushTimerRef.current = window.setTimeout(
      flush,
      SCROLL_SETTLE_IDLE_MS + 24,
    );
  }, [docId, layer, meta?.kind, performanceSettings.frameTiming]);
  const onScroll = useCallback(() => {
    const el = containerRef.current;
    const Lo = layoutRef.current;
    if (isPdfBookMode) {
      if (el) {
        viewDataRef.current = {
          ...viewDataRef.current,
          page,
          scrollTop: el.scrollTop,
          scrollLeft: el.scrollLeft,
          anchorPage: page,
          anchorOffset: 0,
        };
      }
      scheduleViewSave();
      return;
    }
    const fixedResizeViewport = miniWhiteboardResizeViewportRef.current;
    if (el && fixedResizeViewport && miniWhiteboardResizeActive) {
      restoreMiniWhiteboardResizeViewport(el, fixedResizeViewport);
      viewDataRef.current = {
        ...viewDataRef.current,
        scrollTop: el.scrollTop,
        scrollLeft: el.scrollLeft,
      };
      return;
    }
    if (el && fixedResizeViewport && !miniWhiteboardResizeActive) {
      restoreMiniWhiteboardResizeViewport(el, fixedResizeViewport);
      const liveAnchor = Lo ? viewAnchor(Lo, el.scrollTop, el.scrollLeft) : null;
      if (liveAnchor) anchor.current = { i: liveAnchor.anchorPage - 1, off: liveAnchor.anchorOffset };
      viewDataRef.current = {
        ...viewDataRef.current,
        scrollTop: el.scrollTop,
        scrollLeft: el.scrollLeft,
        ...(liveAnchor ?? {}),
      };
      miniWhiteboardResizeViewportRef.current = null;
    }
    let fastScroll: boolean | undefined;
    if (el && Lo) {
      const nowAt = performance.now();
      const pos = Lo.horizontal ? el.scrollLeft : el.scrollTop;
      const last = scrollSpeedRef.current;
      const deltaPx = pos - last.pos;
      const elapsedMs = nowAt - last.at;
      const speed = smoothScrollSpeed(last.speed, deltaPx, elapsedMs);
      scrollSpeedRef.current = { at: nowAt, pos, speed };
      if (Math.abs(speed) >= 0.05) scrollDirectionRef.current = speed < 0 ? -1 : 1;
      if (layer === 'page' && meta?.kind === 'pdf') {
        fastScroll = isFastScrollSample(speed, deltaPx, elapsedMs, isAppFastScrollActive());
      }
    }
    if (layer === 'page' && meta?.kind === 'pdf') updatePdfRenderMotion('scroll', fastScroll);
    if (el && Lo && layer === 'page' && meta?.kind === 'pdf') {
      // Capture the position before the horizontal-lock correction below; that
      // correction is a safety behavior and must not hide the user's raw X drift.
      sampleAndroidPdfScroll(el, Lo, el.scrollLeft, el.scrollTop, fastScroll);
    }
    if (el) {
      if (horizontalPanLockedRef.current && el.scrollWidth > el.clientWidth) {
        const centeredLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2);
        if (Math.abs(el.scrollLeft - centeredLeft) > 1) {
          el.scrollLeft = centeredLeft;
        }
      }
      viewDataRef.current.scrollTop = el.scrollTop;
      viewDataRef.current.scrollLeft = el.scrollLeft;
    }
    // Android drag/fling already schedules a frame-coalesced measure. Avoid
    // calculating visible pages again for every input-generated scroll event;
    // the display-frame measurement still updates the visible range in time.
    if (shouldSyncVisibleRangeImmediately(
      androidAutoInputRouting,
      androidDragRenderHoldRef.current,
      androidFlingRenderHoldRef.current,
    )) {
      const traceRangeSync = isAndroidPdfMotionFrameTraceCaptureArmed()
        && isAndroidTauriRuntime() && layer === 'page' && meta?.kind === 'pdf';
      const rangeSyncStartedAt = performanceSettings.frameTiming || traceRangeSync ? performance.now() : 0;
      syncVisibleRangeOnScroll();
      if (performanceSettings.frameTiming) {
        recordAndroidPdfScrollWork('range-sync', performance.now() - rangeSyncStartedAt);
      }
      if (traceRangeSync) recordAndroidPdfFrameWork('range-sync', performance.now() - rangeSyncStartedAt);
    }
    scheduleViewSave();
    // The Android fling loop already writes scroll position in this frame and
    // calls measureAndroidFlingFrame immediately afterward. Avoid queuing a
    // second animation-frame measurement from the resulting scroll event.
    if (androidAutoInputRouting && androidFlingRenderHoldRef.current) return;
    if (rafId.current) return;
    rafId.current = requestAnimationFrame(() => {
      rafId.current = 0;
      const traceFrameMeasure = isAndroidPdfMotionFrameTraceCaptureArmed()
        && isAndroidTauriRuntime() && layer === 'page' && meta?.kind === 'pdf';
      const frameMeasureStartedAt = performanceSettings.frameTiming || traceFrameMeasure ? performance.now() : 0;
      measure();
      if (performanceSettings.frameTiming) {
        recordAndroidPdfScrollWork('frame-measure', performance.now() - frameMeasureStartedAt);
      }
      if (traceFrameMeasure) recordAndroidPdfFrameWork('scroll-measure', performance.now() - frameMeasureStartedAt);
      const el = containerRef.current;
      const currentLayout = layoutRef.current;
      if (el && currentLayout) {
        viewDataRef.current = {
          ...viewDataRef.current,
          scrollTop: el.scrollTop,
          scrollLeft: el.scrollLeft,
          ...(isPdfFullscreen ? { anchorPage: page, anchorOffset: fullscreenAnchor.current.y } : viewAnchor(currentLayout, el.scrollTop, el.scrollLeft)),
        };
      }
    });
  }, [androidAutoInputRouting, isPdfBookMode, isPdfFullscreen, layer, meta?.kind, measure, miniWhiteboardResizeActive, page, performanceSettings.frameTiming, recordAndroidPdfScrollWork, sampleAndroidPdfScroll, scheduleViewSave, syncVisibleRangeOnScroll, updatePdfRenderMotion]);
  useEffect(() => () => cancelAnimationFrame(rafId.current), []);
  useEffect(() => () => {
    if (androidPdfScrollTraceFlushTimerRef.current !== null) {
      window.clearTimeout(androidPdfScrollTraceFlushTimerRef.current);
    }
    androidPdfScrollTraceFlushTimerRef.current = null;
    androidPdfScrollTraceRef.current = null;
    pendingAndroidGeometryDiagnostics.current = [];
  }, [docId, layer, meta?.kind]);

  useEffect(() => {
    if (!isAndroidTauriRuntime() || layer !== 'page' || meta?.kind !== 'pdf') return;
    recordAndroidPdfPageRenderEvent({
      pageNumber: Math.max(1, page),
      phase: 'active-page',
      priority: 0,
      scrollHeld: isAppScrollRenderHeld(),
    });
  }, [docId, layer, meta?.kind, page]);

  // Sampling does not update UI during motion. Android runs a fixed 30-second
  // capture across multiple swipe bursts so one short fling cannot look like a
  // comparable device benchmark.
  useEffect(() => {
    if (!performanceSettings.frameTiming && !androidPdfMotionTraceArmed) return;
    const surface = containerRef.current;
    if (!surface) return;
    const androidDevice = isAndroidDeviceRuntime();
    let frame = 0;
    let idle = 0;
    let fixedWindow = 0;
    let lastScrollAt = 0;
    let lastTouchEventAt = 0;
    let lastTouchDomEventAt = -Infinity;
    let lastPenEventAt = 0;
    let lastFrameAt: number | null = null;
    let lastTraceScrollTop: number | null = null;
    let lastTraceScrollLeft: number | null = null;
    let sampleStartedAt: number | null = null;
    let intervals: number[] = [];
    let pendingInputs: Array<{ kind: 'touch' | 'pen'; at: number }> = [];
    const touchToRafSamples: number[] = [];
    const penToRafSamples: number[] = [];
    const touchPointers = new Set<number>();
    const penPointers = new Set<number>();
    let activeDomTouches = 0;
    let touchPointerEvents = 0;
    let touchDomEvents = 0;
    let penEvents = 0;
    let touchActiveFrames = 0;
    let touchActiveStalls = 0;
    let penActiveFrames = 0;
    let penActiveStalls = 0;
    let slowScrollFrames = 0;
    let slowScrollStalls = 0;
    let fastScrollFrames = 0;
    let fastScrollStalls = 0;
    let longTaskCount = 0;
    let longTaskObserverAvailable = false;
    let longTaskObserver: PerformanceObserver | null = null;
    const isTouchActive = () => touchPointers.size > 0 || activeDomTouches > 0;
    const isPenActive = () => penPointers.size > 0;
    const eventTimeInPerformanceClock = (rawTimestamp: number, now: number) => {
      if (!Number.isFinite(rawTimestamp)) return null;
      const converted = rawTimestamp > now + 1000 ? rawTimestamp - performance.timeOrigin : rawTimestamp;
      if (!Number.isFinite(converted) || converted < 0 || converted > now + 5 || now - converted > 10_000) return null;
      return Math.min(now, converted);
    };
    const finishSample = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastFrameAt = null;
      longTaskObserver?.disconnect();
      longTaskObserver = null;
      const cache = getPdfImageCacheStats();
      const androidMemory = getLatestAndroidPdfMemoryStatus();
      const runtimeInfo = getPdfRuntimeInfo();
      const renderStats = recentPdfRenderStats();
      const performanceWithMemory = performance as Performance & { memory?: { usedJSHeapSize?: number } };
      let jsHeapUsedBytes: number | undefined;
      try { jsHeapUsedBytes = performanceWithMemory.memory?.usedJSHeapSize; } catch { /* Optional Chromium metric. */ }
      const sampleDurationMs = sampleStartedAt === null
        ? undefined
        : Math.max(0, performance.now() - sampleStartedAt);
      const summary = performanceSettings.frameTiming ? summarizeFrameIntervals(intervals, Date.now(), {
        ...(sampleDurationMs != null ? { sampleDurationMs } : {}),
        appRuntime: runtimeInfo.appRuntime,
        os: runtimeInfo.os,
        engine: runtimeInfo.engine,
        engineVersion: runtimeInfo.engineVersion,
        pdfRenderSampleCount: renderStats.fullCount,
        pdfRenderP50Ms: renderStats.fullP50Ms ?? undefined,
        pdfRenderP95Ms: renderStats.fullP95Ms ?? undefined,
        pdfPreviewSampleCount: renderStats.previewCount,
        pdfPreviewP95Ms: renderStats.previewP95Ms ?? undefined,
        touchToRafMs: touchToRafSamples,
        touchPointerEvents,
        touchDomEvents,
        penEvents,
        penToRafMs: penToRafSamples,
        touchActiveFrames,
        touchActiveStalls,
        penActiveFrames,
        penActiveStalls,
        slowScrollFrames,
        slowScrollStalls,
        fastScrollFrames,
        fastScrollStalls,
        longTaskObserverAvailable,
        longTaskCount,
        pdfCacheBytes: cache.bytes,
        pdfCacheBudgetBytes: cache.budgetBytes,
        liveCanvasBytes: getPdfLiveCanvasBytes(),
        ...(Number.isFinite(jsHeapUsedBytes) ? { jsHeapUsedBytes } : {}),
        ...(androidMemory ? {
          androidAvailableBytes: androidMemory.availableBytes,
          androidTotalBytes: androidMemory.totalBytes,
          androidMemorySampleAgeMs: Math.max(0, Date.now() - androidMemory.sampledAt),
        } : {}),
      }) : null;
      intervals = [];
      touchToRafSamples.length = 0;
      penToRafSamples.length = 0;
      sampleStartedAt = null;
      if (summary) writeFrameTiming(summary, performanceSettings.renderQuality);
    };
    const sample = (now: number) => {
      const previousFrameAt = lastFrameAt;
      if (previousFrameAt !== null) {
        const delta = now - previousFrameAt;
        const touchActive = isTouchActive() || lastTouchEventAt >= previousFrameAt;
        const penActive = isPenActive() || lastPenEventAt >= previousFrameAt;
        const scrollActive = lastScrollAt >= previousFrameAt
          || (now - lastScrollAt <= FRAME_TIMING_ACTIVE_WINDOW_MS && isAppScrollRenderHeld());
        const fastMotion = scrollActive && isAppFastScrollActive();
        const inputDuringInterval = scrollActive || touchActive || penActive;
        if (androidPdfMotionTraceArmed && androidDevice && layer === 'page' && meta?.kind === 'pdf'
          && (scrollActive || touchActive || isAppScrollRenderHeld())) {
          const scrollTop = surface.scrollTop;
          const scrollLeft = surface.scrollLeft;
          const queue = getPdfRenderQueueSnapshot();
          const dragHeld = androidDragRenderHoldRef.current;
          const flingHeld = androidFlingRenderHoldRef.current;
          recordAndroidPdfMotionFrameSample({
            atMonotonicMs: now,
            frameDeltaMs: delta,
            scrollTop,
            deltaScrollTop: lastTraceScrollTop === null ? 0 : scrollTop - lastTraceScrollTop,
            scrollLeft,
            deltaScrollLeft: lastTraceScrollLeft === null ? 0 : scrollLeft - lastTraceScrollLeft,
            motionSource: flingHeld ? 'js-fling' : (touchActive || dragHeld) ? 'finger-drag' : 'other-scroll',
            touchActive,
            dragHeld,
            flingHeld,
            fastScroll: fastMotion,
            scrollHeld: isAppScrollRenderHeld(),
            previewOnlyExperiment: isAndroidFastScrollPreviewOnlyExperimentEnabled(),
            queue: {
              activeSlots: queue.activeRenderSlots,
              activeFull: queue.activeFullRenders,
              activePreview: queue.activePreviewRenders,
              activeTiles: queue.activeTileRenders,
              queuedFull: queue.queuedFullRenders,
              queuedPreview: queue.queuedPreviewRenders,
              queuedTiles: queue.queuedTileRenders,
            },
            work: consumeAndroidPdfFrameWork(),
          });
          lastTraceScrollTop = scrollTop;
          lastTraceScrollLeft = scrollLeft;
        }
        if (delta > 0 && delta <= MAX_CAPTURED_FRAME_INTERVAL_MS
          && (delta <= FRAME_TIMING_ACTIVE_WINDOW_MS || inputDuringInterval)) {
          intervals.push(delta);
          if (touchActive) touchActiveFrames += 1;
          if (penActive) penActiveFrames += 1;
          if (scrollActive && fastMotion) fastScrollFrames += 1;
          else if (scrollActive) slowScrollFrames += 1;
          const stallThreshold = frameJankThresholdMs(intervals);
          const isStall = stallThreshold != null && delta > stallThreshold;
          if (isStall) {
            if (touchActive) touchActiveStalls += 1;
            if (penActive) penActiveStalls += 1;
            if (scrollActive && fastMotion) fastScrollStalls += 1;
            else if (scrollActive) slowScrollStalls += 1;
          }
          const trace = androidPdfScrollTraceRef.current;
          if (trace && now - trace.lastAt <= FRAME_TIMING_ACTIVE_WINDOW_MS && penActive) {
            trace.penFrameCount += 1;
            if (isStall) trace.penStallCount += 1;
          }
          if (androidDevice && layer === 'page' && meta?.kind === 'pdf' && !androidPdfMotionTraceArmed) {
            if (isStall) {
              const queueSnapshot = getPdfRenderQueueSnapshot();
              const currentLayout = layoutRef.current;
              const direction = scrollDirectionRef.current > 0
                ? currentLayout?.horizontal ? 'right' : 'down'
                : currentLayout?.horizontal ? 'left' : 'up';
              const activeTrace = androidPdfScrollTraceRef.current;
              recordAndroidPdfPageRenderEvent({
                pageNumber: Math.max(1, pageRef.current),
                phase: 'frame-stall',
                durationMs: delta,
                scrollHeld: isAppScrollRenderHeld(),
                ...(scrollActive ? { motionProfile: fastMotion ? 'fast' : 'slow', scrollDirection: direction } : {}),
                touchActive,
                penActive,
                touchPointerEvents,
                touchDomEvents,
                penEvents,
                ...(activeTrace ? {
                  rangeSyncCount: activeTrace.rangeSyncCount,
                  rangeSyncTotalMs: activeTrace.rangeSyncTotalMs,
                  rangeSyncMaxMs: activeTrace.rangeSyncMaxMs,
                  frameMeasureCount: activeTrace.frameMeasureCount,
                  frameMeasureTotalMs: activeTrace.frameMeasureTotalMs,
                  frameMeasureMaxMs: activeTrace.frameMeasureMaxMs,
                } : {}),
                ...queueSnapshot,
              });
            }
          }
        }
      }
      lastFrameAt = now;
      const pendingForNextFrame: typeof pendingInputs = [];
      for (const input of pendingInputs) {
        if (input.at <= now + 1) {
          const latency = Math.max(0, now - input.at);
          if (input.kind === 'touch') touchToRafSamples.push(latency);
          else penToRafSamples.push(latency);
        } else pendingForNextFrame.push(input);
      }
      pendingInputs = pendingForNextFrame;
      if (now - Math.max(lastScrollAt, lastTouchEventAt, lastPenEventAt) > FRAME_TIMING_ACTIVE_WINDOW_MS) {
        frame = 0;
        lastFrameAt = null;
        return;
      }
      frame = requestAnimationFrame(sample);
    };
    const startCaptureWindow = (activityAt: number) => {
      if (!frame) {
        lastFrameAt = null;
        frame = requestAnimationFrame(sample);
      }
      if (androidDevice) {
        if (sampleStartedAt === null) {
          sampleStartedAt = activityAt;
          fixedWindow = window.setTimeout(finishSample, ANDROID_FRAME_SAMPLE_WINDOW_MS);
        }
      } else {
        if (idle) window.clearTimeout(idle);
        idle = window.setTimeout(() => {
          idle = 0;
          finishSample();
        }, FRAME_TIMING_IDLE_MS);
      }
    };
    const noteInputEvent = (kind: 'touch' | 'pen', source: 'pointer' | 'dom', rawTimestamp: number) => {
      const now = performance.now();
      const eventAt = eventTimeInPerformanceClock(rawTimestamp, now);
      if (kind === 'touch') {
        if (source === 'pointer') touchPointerEvents += 1;
        else touchDomEvents += 1;
        lastTouchEventAt = eventAt ?? now;
      } else {
        penEvents += 1;
        lastPenEventAt = eventAt ?? now;
      }
      if (eventAt !== null && kind === 'touch') {
        const duplicateIndex = pendingInputs.findIndex((input) =>
          input.kind === 'touch' && Math.abs(input.at - eventAt) <= 2);
        if (duplicateIndex >= 0) {
          if (source === 'dom') pendingInputs[duplicateIndex] = { kind, at: eventAt };
        } else if (source === 'dom' || Math.abs(eventAt - lastTouchDomEventAt) > 2) {
          pendingInputs.push({ kind, at: eventAt });
        }
        if (source === 'dom') lastTouchDomEventAt = eventAt;
      } else if (eventAt !== null) {
        pendingInputs.push({ kind, at: eventAt });
      }
      if (pendingInputs.length > 4096) pendingInputs.splice(0, pendingInputs.length - 4096);
      const trace = androidPdfScrollTraceRef.current;
      if (trace && now - trace.lastAt <= FRAME_TIMING_ACTIVE_WINDOW_MS) {
        if (kind === 'touch' && source === 'pointer') trace.touchPointerEventCount += 1;
        else if (kind === 'touch') trace.touchDomEventCount += 1;
        else trace.penEventCount += 1;
      }
      startCaptureWindow(now);
    };
    const onPointerEvent = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !surface.contains(event.target)) return;
      const eventType = event.type;
      if (event.pointerType === 'touch') {
        if (eventType === 'pointerdown') touchPointers.add(event.pointerId);
        noteInputEvent('touch', 'pointer', event.timeStamp);
        if (eventType === 'pointerup' || eventType === 'pointercancel') touchPointers.delete(event.pointerId);
      } else if (event.pointerType === 'pen') {
        const isWriting = eventType === 'pointerdown' || penPointers.has(event.pointerId)
          || (eventType === 'pointermove' && event.buttons !== 0);
        if (!isWriting) return;
        if (eventType === 'pointerdown') penPointers.add(event.pointerId);
        noteInputEvent('pen', 'pointer', event.timeStamp);
        if (eventType === 'pointerup' || eventType === 'pointercancel') penPointers.delete(event.pointerId);
      }
    };
    const onTouchEvent = (event: TouchEvent) => {
      if (!(event.target instanceof Node) || !surface.contains(event.target)) return;
      if (event.type === 'touchstart' || event.type === 'touchmove') activeDomTouches = event.touches.length;
      noteInputEvent('touch', 'dom', event.timeStamp);
      if (event.type === 'touchend' || event.type === 'touchcancel') activeDomTouches = event.touches.length;
    };
    if (androidDevice && layer === 'page' && meta?.kind === 'pdf'
      && typeof PerformanceObserver !== 'undefined'
      && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
      try {
        longTaskObserver = new PerformanceObserver((list) => {
          const now = performance.now();
          for (const entry of list.getEntries()) {
            if (now - Math.max(lastScrollAt, lastTouchEventAt, lastPenEventAt) > FRAME_TIMING_ACTIVE_WINDOW_MS) continue;
            longTaskCount += 1;
            if (androidPdfMotionTraceArmed) {
              recordAndroidPdfFrameWork('long-task', entry.duration);
              continue;
            }
            const activeTrace = androidPdfScrollTraceRef.current;
            recordAndroidPdfPageRenderEvent({
              pageNumber: Math.max(1, pageRef.current),
              phase: 'main-thread-longtask',
              durationMs: entry.duration,
              workStartMonotonicMs: entry.startTime,
              scrollHeld: isAppScrollRenderHeld(),
              touchActive: isTouchActive(),
              penActive: isPenActive(),
              touchPointerEvents,
              touchDomEvents,
              penEvents,
              longTaskCount,
              ...(activeTrace ? {
                rangeSyncCount: activeTrace.rangeSyncCount,
                rangeSyncTotalMs: activeTrace.rangeSyncTotalMs,
                rangeSyncMaxMs: activeTrace.rangeSyncMaxMs,
                frameMeasureCount: activeTrace.frameMeasureCount,
                frameMeasureTotalMs: activeTrace.frameMeasureTotalMs,
                frameMeasureMaxMs: activeTrace.frameMeasureMaxMs,
              } : {}),
              ...getPdfRenderQueueSnapshot(),
            });
          }
        });
        longTaskObserver.observe({ entryTypes: ['longtask'] });
        longTaskObserverAvailable = true;
      } catch {
        longTaskObserver?.disconnect();
        longTaskObserver = null;
      }
    }
    const onScrollSample = () => {
      lastScrollAt = performance.now();
      startCaptureWindow(lastScrollAt);
    };
    surface.addEventListener('scroll', onScrollSample, { passive: true });
    window.addEventListener('pointerdown', onPointerEvent, { capture: true, passive: true });
    window.addEventListener('pointermove', onPointerEvent, { capture: true, passive: true });
    window.addEventListener('pointerup', onPointerEvent, { capture: true, passive: true });
    window.addEventListener('pointercancel', onPointerEvent, { capture: true, passive: true });
    window.addEventListener('touchstart', onTouchEvent, { capture: true, passive: true });
    window.addEventListener('touchmove', onTouchEvent, { capture: true, passive: true });
    window.addEventListener('touchend', onTouchEvent, { capture: true, passive: true });
    window.addEventListener('touchcancel', onTouchEvent, { capture: true, passive: true });
    return () => {
      surface.removeEventListener('scroll', onScrollSample);
      window.removeEventListener('pointerdown', onPointerEvent, true);
      window.removeEventListener('pointermove', onPointerEvent, true);
      window.removeEventListener('pointerup', onPointerEvent, true);
      window.removeEventListener('pointercancel', onPointerEvent, true);
      window.removeEventListener('touchstart', onTouchEvent, true);
      window.removeEventListener('touchmove', onTouchEvent, true);
      window.removeEventListener('touchend', onTouchEvent, true);
      window.removeEventListener('touchcancel', onTouchEvent, true);
      longTaskObserver?.disconnect();
      if (frame) cancelAnimationFrame(frame);
      if (idle) window.clearTimeout(idle);
      if (fixedWindow) window.clearTimeout(fixedWindow);
    };
  }, [androidPdfMotionTraceArmed, layer, meta?.kind, performanceSettings.frameTiming, performanceSettings.renderQuality]);

  // Keep the reading position stable across zoom, fit and lazily discovered page sizes.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || !layout) return;
    if (isPdfFullscreen) {
      didInit.current = true;
      const index = Math.max(0, Math.min(page - 1, layout.ws.length - 1));
      const innerWidth = Math.max(box.w, layout.totalWidth);
      const pendingZoom = pendingZoomAnchor.current;
      const pendingJump = pendingFullscreenPageJump.current;
      const scrollDrivenPageChange = fullscreenScrollDrivenPage.current === page
        && pendingJump == null
        && pendingFullscreenAnchor.current == null
        && pendingZoom == null
        && lastFullscreenLayout.current === layout;
      if (pendingJump != null) {
        const jumpIndex = Math.max(0, Math.min(pendingJump - 1, layout.tops.length - 1));
        const targetLeft = Math.max(0, Math.min(
          layout.totalWidth - el.clientWidth,
          (layout.lefts[jumpIndex] ?? 0) + (layout.ws[jumpIndex] ?? 0) / 2 - el.clientWidth / 2,
        ));
        const targetTop = Math.max(0, Math.min(layout.total - el.clientHeight, layout.tops[jumpIndex] ?? 0));
        const distance = Math.hypot(targetLeft - el.scrollLeft, targetTop - el.scrollTop);
        const smooth = shouldUseSmoothPageJump(activeScrollSettingsRef.current.smooth, distance, Math.hypot(el.clientWidth, el.clientHeight));
        smoothFullscreenPageTarget.current = smooth ? jumpIndex + 1 : null;
        if (smooth) {
          el.scrollTo({ left: targetLeft, top: targetTop, behavior: 'smooth' });
        } else {
          el.scrollLeft = targetLeft;
          el.scrollTop = targetTop;
        }
        fullscreenAnchor.current = { x: 0.5, y: 0 };
        pendingFullscreenPageJump.current = null;
        fullscreenScrollDrivenPage.current = null;
      } else if (scrollDrivenPageChange) {
        // Continuous scrolling already positioned the active page; don't jump it back to the viewport center.
        fullscreenScrollDrivenPage.current = null;
      } else if (smoothFullscreenPageTarget.current !== null) {
        // A new page layout must not interrupt an in-flight native smooth jump.
      } else if (pendingZoom?.page === page) {
        const positionLeft = layout.lefts[index] ?? 0;
        const positionTop = layout.tops[index] ?? 0;
        el.scrollLeft = Math.max(0, Math.min(
          layout.totalWidth - el.clientWidth,
          positionLeft + pendingZoom.anchor.x * layout.ws[index] - pendingZoom.viewportX,
        ));
        el.scrollTop = Math.max(0, Math.min(
          layout.total - el.clientHeight,
          positionTop + pendingZoom.anchor.y * layout.hs[index] - pendingZoom.viewportY,
        ));
        fullscreenAnchor.current = pendingZoom.anchor;
        pendingZoomAnchor.current = null;
      } else if (pendingFullscreenAnchor.current || lastFullscreenLayout.current !== layout) {
        const requestedAnchor = pendingFullscreenAnchor.current ?? fullscreenAnchor.current;
        const scroll = scrollToPageAnchor({
          pageLeft: layout.lefts[index] ?? 0,
          pageTop: layout.tops[index] ?? 0,
          pageWidth: layout.ws[index] ?? 1,
          pageHeight: layout.hs[index] ?? 1,
          anchor: requestedAnchor,
          viewportWidth: el.clientWidth,
          viewportHeight: el.clientHeight,
          contentWidth: layout.totalWidth,
          contentHeight: layout.total,
        });
        el.scrollLeft = scroll.left;
        el.scrollTop = scroll.top;
        fullscreenAnchor.current = requestedAnchor;
        pendingFullscreenAnchor.current = null;
      }
      lastFullscreenLayout.current = layout;
      viewReadyRef.current = true;
      setViewReady(true);
      viewDataRef.current.scrollTop = el.scrollTop;
      viewDataRef.current.scrollLeft = el.scrollLeft;
    } else if (!didInit.current) {
      if (!box.h) return;
      didInit.current = true;
      const savedAnchorPage = Number.isFinite(initialLayerView.anchorPage)
        ? Math.max(1, Math.min(layout.tops.length, Math.floor(initialLayerView.anchorPage!))) - 1
        : -1;
      const savedAnchorOffset = Number.isFinite(initialLayerView.anchorOffset)
        ? Math.max(0, Math.min(1, initialLayerView.anchorOffset!))
        : 0;
      const starts = layout.horizontal ? layout.lefts : layout.tops;
      const extents = layout.horizontal ? layout.ws : layout.hs;
       const savedPosition = savedAnchorPage >= 0
        ? pageFlowScrollPosition(layout, { anchorPage: savedAnchorPage + 1, anchorOffset: savedAnchorOffset })
        : layout.horizontal
          ? initialLayerView.scrollLeft ?? Math.max(0, layout.lefts[startPage.current - 1] - 12)
          : initialScrollTop.current > 0 ? initialScrollTop.current : Math.max(0, layout.tops[startPage.current - 1] - 12);
      if (savedAnchorPage >= 0) anchor.current = { i: savedAnchorPage, off: savedAnchorOffset };
      if (layout.horizontal) el.scrollLeft = Math.max(0, Math.min(savedPosition, layout.totalWidth - el.clientWidth));
      else el.scrollTop = Math.max(0, Math.min(savedPosition, layout.total - el.clientHeight));
      viewReadyRef.current = true;
      viewDataRef.current.scrollTop = el.scrollTop;
      viewDataRef.current.scrollLeft = el.scrollLeft;
      setViewReady(true);
    } else if (pendingNormalScrollRestore.current) {
      const restore = pendingNormalScrollRestore.current;
      if (!normalRestoreReady || restore.fit !== fit || (fit !== null && !fitApplied.current)) return;
      pendingNormalScrollRestore.current = null;
      if (restore.pageChanged) {
        const index = Math.max(0, Math.min(page - 1, layout.tops.length - 1));
        if (layout.horizontal) {
          const target = Math.max(0, (innerW - layout.maxW) / 2 + layout.lefts[index] - 12);
          el.scrollLeft = Math.min(target, layout.totalWidth - el.clientWidth);
        } else {
          el.scrollTop = Math.max(0, Math.min(layout.total - el.clientHeight, layout.tops[index] - 12));
        }
      } else {
        if (preserveZoomOnResize) {
          el.scrollTop = Math.max(0, Math.min(layout.total - el.clientHeight, restore.scrollTop));
          el.scrollLeft = Math.max(0, Math.min(layout.totalWidth - el.clientWidth, restore.scrollLeft));
          const restoredAnchor = viewAnchor(layout, el.scrollTop, el.scrollLeft);
          anchor.current = { i: restoredAnchor.anchorPage - 1, off: restoredAnchor.anchorOffset };
        } else {
          const index = Math.max(0, Math.min(restore.anchorPage - 1, layout.tops.length - 1));
          anchor.current = { i: index, off: restore.anchorOffset };
          const starts = layout.horizontal ? layout.lefts : layout.tops;
          const extents = layout.horizontal ? layout.ws : layout.hs;
          const position = (starts[index] ?? 0) + restore.anchorOffset * (extents[index] ?? 0);
          if (layout.horizontal) {
            el.scrollLeft = Math.max(0, Math.min(layout.totalWidth - el.clientWidth, position));
            el.scrollTop = Math.max(0, Math.min(layout.total - el.clientHeight, restore.scrollTop));
          } else {
            el.scrollTop = Math.max(0, Math.min(layout.total - el.clientHeight, position));
            el.scrollLeft = Math.max(0, Math.min(layout.totalWidth - el.clientWidth, restore.scrollLeft));
          }
        }
      }
    } else if (miniWhiteboardResizeActive) {
      const fixedViewport = miniWhiteboardResizeViewportRef.current;
      if (fixedViewport) {
        restoreMiniWhiteboardResizeViewport(el, fixedViewport);
      }
    } else if (miniWhiteboardResizeViewportRef.current) {
      const fixedViewport = miniWhiteboardResizeViewportRef.current;
      restoreMiniWhiteboardResizeViewport(el, fixedViewport);
      const pageAnchor = viewAnchor(layout, el.scrollTop, el.scrollLeft);
      anchor.current = { i: pageAnchor.anchorPage - 1, off: pageAnchor.anchorOffset };
      viewDataRef.current = { ...viewDataRef.current, scrollTop: el.scrollTop, scrollLeft: el.scrollLeft };
      miniWhiteboardResizeViewportRef.current = null;
    } else if (pendingZoomAnchor.current?.page === page) {
      const pending = pendingZoomAnchor.current;
      const index = page - 1;
      const horizontalOrSpread = layout.horizontal || activeTurnMode === 'spread';
      const left = horizontalOrSpread
        ? (Math.max(box.w, layout.totalWidth) - layout.maxW) / 2 + layout.lefts[index]
        : (Math.max(box.w, layout.totalWidth) - layout.ws[index]) / 2;
      const scroll = scrollPageAnchorToViewportPoint({
        pageLeft: left,
        pageTop: layout.tops[index],
        pageWidth: layout.ws[index],
        pageHeight: layout.hs[index],
        anchor: pending.anchor,
        viewportX: pending.viewportX,
        viewportY: pending.viewportY,
        viewportWidth: el.clientWidth,
        viewportHeight: el.clientHeight,
        contentWidth: layout.totalWidth,
        contentHeight: layout.total,
      });
      el.scrollLeft = scroll.left;
      el.scrollTop = scroll.top;
      pendingZoomAnchor.current = null;
    } else if (pendingGeometryAnchor.current) {
      const pending = pendingGeometryAnchor.current;
      pendingGeometryAnchor.current = null;
      const position = pageFlowGeometryScrollPosition(layout, pending);
      if (layout.horizontal) el.scrollLeft = position;
      else el.scrollTop = position;
    } else if (navTarget.current != null && performance.now() < navLock.current) {
      if (!shouldPreserveNativeSmoothPageNavigation({
        smooth: smoothPageNavigation.current,
        targetIndex: navTarget.current,
        now: performance.now(),
        lockUntil: navLock.current,
      })) {
        if (layout.horizontal) el.scrollLeft = Math.max(0, layout.lefts[navTarget.current] - 12);
        else el.scrollTop = Math.max(0, layout.tops[navTarget.current] - 12);
      }
    } else {
      const a = anchor.current;
      const pending = pendingLayoutPage.current;
      const i = pending == null ? Math.min(a.i, layout.tops.length - 1) : Math.min(Math.max(0, pending), layout.tops.length - 1);
      const offset = pending == null ? a.off : 0;
      pendingLayoutPage.current = null;
      const position = pageFlowScrollPosition(layout, { anchorPage: i + 1, anchorOffset: offset });
      if (layout.horizontal) el.scrollLeft = position;
      else el.scrollTop = position;
    }
    measure();
    const position = viewAnchor(layout, el.scrollTop, el.scrollLeft);
    viewDataRef.current = { ...viewDataRef.current, scrollTop: el.scrollTop, scrollLeft: el.scrollLeft, ...position };
    if (pendingWhiteboardAxisPersist.current) {
      pendingWhiteboardAxisPersist.current = false;
      persistViewNow(true);
    }
  }, [layout, box.h, box.w, measure, isPdfFullscreen, page, activeTurnMode, initialLayerView.anchorPage, initialLayerView.anchorOffset, initialLayerView.scrollLeft, fit, normalRestoreReady, persistViewNow, miniWhiteboardResizeActive]);
  useLayoutEffect(() => {
    const pending = pendingAndroidGeometryDiagnostics.current;
    const element = containerRef.current;
    const currentLayout = layoutRef.current;
    if (!pending.length || !element || !currentLayout) return;
    pendingAndroidGeometryDiagnostics.current = [];
    for (const item of pending) {
      const pageIndex = item.pageNumber - 1;
      recordAndroidPdfPageRenderEvent({
        pageNumber: item.pageNumber,
        phase: 'geometry-change',
        previousPageWidth: item.previousPageWidth,
        previousPageHeight: item.previousPageHeight,
        pageWidth: item.pageWidth,
        pageHeight: item.pageHeight,
        previousPageLeft: item.previousPageLeft,
        pageLeft: currentLayout.lefts[pageIndex] ?? item.previousPageLeft,
        scrollLeftBefore: item.scrollLeftBefore,
        scrollLeftAfter: element.scrollLeft,
        scrollTopBefore: item.scrollTopBefore,
        scrollTopAfter: element.scrollTop,
        viewportWidth: element.clientWidth,
        viewportHeight: element.clientHeight,
        scrollHeld: isAppScrollRenderHeld(),
      });
    }
  }, [layout]);

  const goPage = useCallback((n: number) => {
    const el = containerRef.current, Lo = layoutRef.current;
    const next = Math.min(Math.max(1, Math.floor(n)), Lo?.tops.length ?? pageCount);
    if (androidNativePdfAttached && androidNativePdfLayer === layer
      && androidNativePdfPreference === 'native' && nativeViewportId && meta?.kind === 'pdf'
      && isAndroidTauriRuntime()) {
      goToAndroidNativePdfViewportPage(nativeViewportId, next);
      navigationPageRef.current = next;
      pendingLayoutPage.current = null;
      setPage(next);
      setPageInput(String(next));
      rememberLayerView({ page: next });
      return;
    }
    if (isPdfBookMode) {
      navigationPageRef.current = next;
      pendingLayoutPage.current = null;
      setPage(next);
      setPageInput(String(next));
      if (el) {
        viewDataRef.current = {
          ...viewDataRef.current,
          page: next,
          scrollTop: el.scrollTop,
          scrollLeft: el.scrollLeft,
          anchorPage: next,
          anchorOffset: 0,
        };
      }
      rememberLayerView({ page: next });
      return;
    }
    if (androidAutoInputRouting && meta?.kind === 'pdf' && next !== page) {
      pageJumpPreviewTargetRef.current = next;
      setPageJumpPreview(next);
    }
    const previousTarget = navigationPageRef.current;
    const geometryJumpToken = ++pageGeometryJumpRef.current;
    navigationPageRef.current = next;
    if (!Lo) {
      pendingLayoutPage.current = next - 1;
      setPage(next);
      setPageInput(String(next));
      return;
    }
    smoothPageNavigation.current = false;
    smoothFullscreenPageTarget.current = null;
    if (meta?.kind === 'pptx' && next !== previousTarget) requestPptxTransition(previousTarget, next);
    if (meta?.kind === 'pdf') beginPdfTiming('pageJump', docId, next);
    if (isPdfFullscreen) {
      pendingZoomAnchor.current = null;
      pendingFullscreenAnchor.current = null;
      fullscreenScrollDrivenPage.current = null;
      pendingFullscreenPageJump.current = next;
      navTarget.current = null;
      cancelWheelMotion();
      setPage(next);
      setPageInput(String(next));
      rememberLayerView({ page: next });
      if (next === page && el) {
        const index = next - 1;
        const targetLeft = Math.max(0, Math.min(
          Lo.totalWidth - el.clientWidth,
          (Lo.lefts[index] ?? 0) + (Lo.ws[index] ?? 0) / 2 - el.clientWidth / 2,
        ));
        const targetTop = Math.max(0, Math.min(Lo.total - el.clientHeight, Lo.tops[index] ?? 0));
        const distance = Math.hypot(targetLeft - el.scrollLeft, targetTop - el.scrollTop);
        const smooth = shouldUseSmoothPageJump(activeScrollSettingsRef.current.smooth, distance, Math.hypot(el.clientWidth, el.clientHeight));
        smoothFullscreenPageTarget.current = smooth ? index + 1 : null;
        if (smooth) {
          el.scrollTo({ left: targetLeft, top: targetTop, behavior: 'smooth' });
        } else {
          el.scrollLeft = targetLeft;
          el.scrollTop = targetTop;
        }
        fullscreenAnchor.current = { x: 0.5, y: 0 };
        pendingFullscreenPageJump.current = null;
      }
      requestAnimationFrame(() => {
        const canvas = document.querySelector<HTMLCanvasElement>(`[data-testid="page-slot-${next}"] canvas`);
        if (canvas && canvas.width > 0 && canvas.height > 0) finishPdfTiming('pageJump', docId, next);
      });
      return;
    }
    const needsPdfGeometry = meta?.kind === 'pdf' && !!pdf
      && Array.from({ length: next }, (_, index) => index).some((index) => known.current[index] !== 1);
    if (needsPdfGeometry && el && pdf) {
      setPage(next);
      setPageInput(String(next));
      navTarget.current = next - 1;
      navLock.current = performance.now() + 60_000;
      smoothPageNavigation.current = false;
      pendingLayoutPage.current = null;
      cancelWheelMotion();
      void (async () => {
        sizeFlushHold.current = true;
        try {
          const missingPages = Array.from({ length: next }, (_, index) => index)
            .filter((index) => known.current[index] !== 1);
          for (let offset = 0; offset < missingPages.length; offset += 24) {
            if (geometryJumpToken !== pageGeometryJumpRef.current) return;
            const batch = missingPages.slice(offset, offset + 24);
            await Promise.all(batch.map(async (index) => {
              const pageProxy = await pdf.getPage(index + 1);
              const viewport = pageProxy.getViewport({ scale: 1 });
              reportSize(index + 1, viewport.width, viewport.height);
            }));
          }
          if (geometryJumpToken !== pageGeometryJumpRef.current) return;
          if (sizeFlushTimer.current !== null) {
            window.clearTimeout(sizeFlushTimer.current);
            sizeFlushTimer.current = null;
          }
          applySizes();
          await new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
          if (geometryJumpToken !== pageGeometryJumpRef.current) return;
          const measuredLayout = layoutRef.current;
          const scrollElement = containerRef.current;
          if (!measuredLayout || !scrollElement) return;
          const horizontal = measuredLayout.horizontal;
          const position = horizontal ? measuredLayout.lefts[next - 1] : measuredLayout.tops[next - 1];
          const extent = horizontal ? measuredLayout.totalWidth : measuredLayout.total;
          const viewport = horizontal ? scrollElement.clientWidth : scrollElement.clientHeight;
          const target = Math.min(Math.max(0, position - 12), Math.max(0, extent - viewport));
          scrollElement.scrollTo({ [horizontal ? 'left' : 'top']: target, behavior: 'auto' });
          anchor.current = { i: next - 1, off: 0 };
          navigationPageRef.current = next;
          navTarget.current = next - 1;
          navLock.current = performance.now() + 750;
          viewDataRef.current = {
            ...viewDataRef.current,
            page: next,
            scrollTop: horizontal ? scrollElement.scrollTop : target,
            scrollLeft: horizontal ? target : scrollElement.scrollLeft,
            anchorPage: next,
            anchorOffset: 0,
          };
          rememberLayerView({
            page: next,
            scrollTop: viewDataRef.current.scrollTop,
            scrollLeft: viewDataRef.current.scrollLeft,
            anchorPage: next,
            anchorOffset: 0,
          });
          measure();
          requestAnimationFrame(() => {
            const canvas = document.querySelector<HTMLCanvasElement>(`[data-testid="page-slot-${next}"] canvas`);
            if (canvas && canvas.width > 0 && canvas.height > 0) finishPdfTiming('pageJump', docId, next);
          });
        } catch (error) {
          if (geometryJumpToken === pageGeometryJumpRef.current) {
            navTarget.current = null;
            navLock.current = performance.now();
            toast({
              title: t('تعذر حساب موضع الصفحة', 'Could not calculate the page position'),
              description: (error as Error)?.message,
              variant: 'destructive',
            });
          }
        } finally {
          sizeFlushHold.current = false;
          // Flush any sizes measured before an early exit so they are not lost.
          if (pendingSizes.current.size && !sizeFlushTimer.current) applySizes();
        }
      })();
      return;
    }
    const horizontal = Lo.horizontal;
    const position = horizontal ? Lo.lefts[next - 1] : Lo.tops[next - 1];
    const extent = horizontal ? Lo.totalWidth : Lo.total;
    const viewport = horizontal ? el?.clientWidth ?? 0 : el?.clientHeight ?? 0;
    const target = Math.min(Math.max(0, position - 12), Math.max(0, extent - viewport));
    setPage(next);
    navTarget.current = next - 1;
    cancelWheelMotion();
    const currentPosition = horizontal ? el?.scrollLeft ?? 0 : el?.scrollTop ?? 0;
    const far = el ? Math.abs(currentPosition - target) > viewport * 3 : true;
    const smooth = !isFullscreenPptx && shouldUseSmoothPageJump(
      activeScrollSettingsRef.current.smooth,
      far ? Number.POSITIVE_INFINITY : Math.abs(currentPosition - target),
      viewport,
    );
    smoothPageNavigation.current = smooth;
    navLock.current = performance.now() + (far ? 250 : 750);
    el?.scrollTo({ [horizontal ? 'left' : 'top']: target, behavior: smooth ? 'smooth' : 'auto' });
    anchor.current = { i: next - 1, off: 0 };
    viewDataRef.current = { ...viewDataRef.current, page: next, scrollTop: horizontal ? el?.scrollTop ?? 0 : target, scrollLeft: horizontal ? target : el?.scrollLeft ?? 0, anchorPage: next, anchorOffset: 0 };
    rememberLayerView({ page: next, scrollTop: viewDataRef.current.scrollTop, scrollLeft: viewDataRef.current.scrollLeft, anchorPage: next, anchorOffset: 0 });
    requestAnimationFrame(() => {
      const canvas = document.querySelector<HTMLCanvasElement>(`[data-testid="page-slot-${next}"] canvas`);
      if (canvas && canvas.width > 0 && canvas.height > 0) finishPdfTiming('pageJump', docId, next);
    });
  }, [androidAutoInputRouting, androidNativePdfAttached, androidNativePdfLayer, androidNativePdfPreference, applySizes, cancelWheelMotion, docId, isFullscreenPptx, isPdfBookMode, isPdfFullscreen, layer, measure, meta?.kind, nativeViewportId, page, pageCount, pdf, rememberLayerView, reportSize, requestPptxTransition, t, toast]);
  const switchLayer = useCallback((nextLayer: Layer) => {
    if (nextLayer === layer) return;
    onWorkspaceWhiteboardChange?.(pane, nextLayer === 'board');
    const element = containerRef.current;
    const currentLayout = layoutRef.current;
    const scrollTop = element?.scrollTop ?? viewDataRef.current.scrollTop;
    const scrollLeft = element?.scrollLeft ?? viewDataRef.current.scrollLeft ?? 0;
    const current = normalizeLayerView({
      ...viewDataRef.current,
      page, zoom, fit, scrollTop, scrollLeft,
      ...(currentLayout ? viewAnchor(currentLayout, scrollTop, scrollLeft) : {}),
    }, DEFAULT_LAYER_VIEW);
    const nextViews = { ...layerViewsRef.current, [layer]: current };
    const savedTarget = nextViews[nextLayer];
    const targetBase = savedTarget ? normalizeLayerView(savedTarget) : {
      ...current,
      zoom: nextLayer === 'board' && whiteboardDisplay.displayMode === 'stretch' ? 1 : current.zoom,
        fit: nextLayer === 'board'
          ? whiteboardFitForDisplayMode(whiteboardDisplay.displayMode)
          : current.fit ?? pageSettings.fitMode,
    };
    const targetPageCount = nextLayer === 'board'
      ? whiteboardPages.length
      : sizes?.length ?? meta?.pageCount ?? 1;
    const target = normalizeLayerView({
      ...targetBase,
      zoom: nextLayer === 'board' && whiteboardDisplay.displayMode === 'stretch' ? 1 : targetBase.zoom,
      page: Math.max(1, Math.min(targetPageCount, targetBase.page)),
    });
    const updatedViews = { ...nextViews, [nextLayer]: target };
    layerViewsRef.current = updatedViews;
    viewDataRef.current = { ...viewDataRef.current, ...target, layer: nextLayer, layerViews: updatedViews };
    anchor.current = {
      i: Math.max(0, (target.anchorPage ?? target.page) - 1),
      off: target.anchorOffset ?? 0,
    };
    pendingLayoutPage.current = null;
    navTarget.current = null;
    smoothPageNavigation.current = false;
    navLock.current = performance.now() + 500;
    cancelWheelMotion();
    setLayer(nextLayer);
    setPage(target.page);
    setPageInput(String(target.page));
    setZoom(target.zoom);
    setFit(target.fit);
    setFitRequest((request) => request + 1);
    fitApplied.current = false;
    if (nextLayer === 'board' && whiteboardDisplay.displayMode === 'full-screen' && !isFs) toggleFullscreen();
  }, [cancelWheelMotion, fit, isFs, layer, meta?.pageCount, onWorkspaceWhiteboardChange, pane, page, pageCount, pageSettings.fitMode, sizes, toggleFullscreen, whiteboardDisplay.displayMode, whiteboardPages.length, zoom]);

  const changeWhiteboardOrientation = useCallback((orientation: WhiteboardOrientation) => {
    updateWhiteboardDisplay({ orientation });
  }, [updateWhiteboardDisplay]);
  const changeWhiteboardDisplayMode = useCallback((displayMode: WhiteboardDisplayMode) => {
    updateWhiteboardDisplay({ displayMode });
    if (displayMode === 'full-screen') {
      if (!isFs) toggleFullscreen();
      else applyFitMode('page');
    } else {
      if (layer === 'board' && isFs) toggleFullscreen();
      if (displayMode === 'fit-width') applyFitMode('width');
      else if (displayMode === 'fit-page') applyFitMode('page');
      else { setFit(null); setZoom(1); fitApplied.current = false; }
    }
  }, [applyFitMode, isFs, layer, toggleFullscreen, updateWhiteboardDisplay]);

  const stepPage = useCallback((direction: -1 | 1) => {
    const currentPage = navigationPageRef.current;
    if (activeTurnMode === 'spread') {
      const groupStart = Math.floor((currentPage - 1) / 2) * 2 + 1;
      const target = groupStart + direction * 2;
      if (target < 1 || target > pageCount) return;
      goPage(target);
      return;
    }
    goPage(currentPage + direction * activeNavigationStep);
  }, [activeNavigationStep, activeTurnMode, goPage, pageCount]);

  const pptxTouchSwipeStart = useRef<{ pointerId: number; x: number; y: number; page: number; startedAt: number } | null>(null);
  const beginPptxTouchSwipe = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const canSwipe = canStartPptxSwipe({
      pointerType: event.pointerType,
      inputMode,
      androidAutoRouting: androidAutoInputRouting,
      androidFingerWritingEnabled,
      button: event.button,
      buttons: event.buttons,
    });
    if (isPptxDocument && activeTurnMode !== 'continuous'
      && !shouldCapturePresenterPointer(event.pointerType, event.isPrimary) && canSwipe && event.isPrimary && !isSelectedAnnotationTarget(event.target)) {
      pptxTouchSwipeStart.current = {
        pointerId: event.pointerId, x: event.clientX, y: event.clientY,
        page: navigationPageRef.current, startedAt: performance.now(),
      };
      // Let touch contacts reach useInputMode so a second contact can become a
      // pinch; that hook suppresses only one-finger panning in this mode.
      if (event.pointerType !== 'touch') {
        event.preventDefault();
        event.stopPropagation();
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Synthetic input may not support pointer capture. */ }
      }
    } else {
      pptxTouchSwipeStart.current = null;
    }
  }, [activeTurnMode, androidAutoInputRouting, androidFingerWritingEnabled, inputMode, isPptxDocument, isSelectedAnnotationTarget, shouldCapturePresenterPointer]);
  const finishPptxTouchSwipe = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const swipe = pptxTouchSwipeStart.current;
    pptxTouchSwipeStart.current = null;
    if (!swipe || swipe.pointerId !== event.pointerId || !isPptxDocument || activeTurnMode === 'continuous') return;
    const deltaX = event.clientX - swipe.x;
    const deltaY = event.clientY - swipe.y;
    const quickDirection = resolvePptxSwipeDirection(
      deltaX, deltaY, 'both', 64, performance.now() - swipe.startedAt,
    );
    const direction = quickDirection ?? resolvePptxSwipeDirection(deltaX, deltaY, 'both', 64);
    if (direction == null) return;
    event.preventDefault();
    if (navigationPageRef.current === swipe.page) stepPage(direction);
  }, [activeTurnMode, isPptxDocument, stepPage]);

  useEffect(() => {
    navigationPageRef.current = page;
    setPageInput(String(page));
    setFullscreenCounterValue(String(page));
  }, [page]);
  useEffect(() => {
    if (!meta || layer !== 'page' || (viewStateScope && !shortcutOwner)) return;
    const tm = window.setTimeout(() => updateDoc(docId, { lastPage: page }, true).catch(() => undefined), 600);
    return () => window.clearTimeout(tm);
  }, [page, docId, layer, meta, shortcutOwner, viewStateScope]);
  // Native window close: write the last page now instead of waiting out the 600ms delay.
  const closePageRef = useRef(page);
  closePageRef.current = page;
  useEffect(() => {
    if (!meta || layer !== 'page' || (viewStateScope && !shortcutOwner)) return;
    const onCloseFlush = (event: Event) => {
      const tasks = (event as CustomEvent<{ tasks?: Promise<unknown>[] }>).detail?.tasks;
      tasks?.push(updateDoc(docId, { lastPage: closePageRef.current }, true).catch(() => undefined));
    };
    window.addEventListener('aew:flush-before-close', onCloseFlush);
    return () => window.removeEventListener('aew:flush-before-close', onCloseFlush);
  }, [docId, layer, meta, shortcutOwner, viewStateScope]);

  /* ---------- annotations: per-page records, history, durable autosave ---------- */
  const cache = useRef(new Map<string, AnnObj[]>());
  const nativeHandwritingBusyRef = useRef(false);
  const selectedHandwritingStrokes = useMemo(
    () => selectedVisibleHandwritingStrokes(cache.current.get(sel.key) ?? [], sel.ids),
    [annTick, sel.ids, sel.key],
  );
  const startNativeHandwritingConversion = useCallback(async () => {
    if (nativeHandwritingBusyRef.current) return;
    const strokes = selectedVisibleHandwritingStrokes(cache.current.get(sel.key) ?? [], sel.ids);
    if (!strokes.length) {
      toast({ title: t('حدد كتابة بالقلم أولًا', 'Select handwriting first') });
      return;
    }
    const bridge = androidNativePdfBridge();
    if (!bridge?.showNativeHandwritingReview) {
      toast({
        title: t('المراجعة الأصلية غير متاحة', 'Native review is unavailable'),
        description: t('حدّث التطبيق إلى آخر نسخة من العارض الأصلي.', 'Update the app to the latest native reader build.'),
        variant: 'destructive',
      });
      return;
    }

    nativeHandwritingBusyRef.current = true;
    setNativeHandwritingBusy(true);
    const annotationKey = sel.key;
    const objectIds = strokes.map((stroke) => stroke.id);
    try {
      const { canvas } = rasterizeHandwritingStrokes(strokes);
      const result = await recognizeHandwritingLocally(canvas);
      if (!bridge.showNativeHandwritingReview(uid(), annotationKey, JSON.stringify(objectIds), result.text)) {
        throw new Error(t('تعذر فتح شاشة مراجعة النص الأصلية.', 'Could not open the native text review.'));
      }
    } catch (error) {
      toast({
        title: t('تعذر تحويل الكتابة', 'Could not convert handwriting'),
        description: error instanceof Error ? error.message : t('حدث خطأ أثناء التعرف المحلي.', 'The local recognizer failed.'),
        variant: 'destructive',
      });
    } finally {
      nativeHandwritingBusyRef.current = false;
      setNativeHandwritingBusy(false);
    }
  }, [sel.ids, sel.key, t, toast]);

  const loading = useRef(new Set<string>());
  const loadingPromises = useRef(new Map<string, Promise<void>>());
  const undoStack = useRef<HistEntry[]>([]);
  const redoStack = useRef<HistEntry[]>([]);
  const pending = useRef(new Map<string, AnnObj[]>());
  const pendingTeacherSelection = useRef<{ layer: Layer; key: string; id: string } | null>(null);
  const saveTimer = useRef<number | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    const onAnnotationsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ docId?: string; key?: string; objects?: AnnObj[] }>).detail;
      if (
        (detail?.docId !== docId && !(sharedWhiteboardIdRef.current && typeof detail?.key === 'string'
          && detail.key.startsWith(`${sharedWhiteboardIdRef.current}::board::`)))
        || typeof detail.key !== 'string' || !Array.isArray(detail.objects)
      ) return;
      // A duplicated PDF pane can receive an update before its lazy page load
      // has populated this cache. Store the complete update now; ensureLoaded
      // won't replace it when its in-flight read later resolves.
      if (pending.current.has(detail.key)) pending.current.set(detail.key, detail.objects);
      cache.current.set(detail.key, detail.objects);
      setAnnTick((tick) => tick + 1);
    };
    window.addEventListener('aew:workspace-annotations-updated', onAnnotationsUpdated);
    return () => window.removeEventListener('aew:workspace-annotations-updated', onAnnotationsUpdated);
  }, [docId]);

  const flush = useCallback(() => {
    if (saveTimer.current) { window.clearTimeout(saveTimer.current); saveTimer.current = null; }
    if (!pending.current.size) return chain.current;
    const entries = [...pending.current.entries()];
    pending.current.clear();
    setSaveState('saving');
    chain.current = chain.current
      .then(async () => {
        const grouped = new Map<string, Array<[string, AnnObj[]]>>();
        for (const entry of entries) {
          const separator = entry[0].indexOf('::');
          if (separator < 1) throw new Error('مفتاح تعليقات غير صالح');
          const ownerId = entry[0].slice(0, separator);
          const group = grouped.get(ownerId) ?? [];
          group.push(entry);
          grouped.set(ownerId, group);
        }
        for (const [ownerId, group] of grouped) await saveAnnotationBatch(ownerId, group);
      })
      .then(() => {
        if (!pending.current.size) setSaveState('saved');
        setSaveError(null);
      })
      .catch((e: unknown) => {
        for (const [k, v] of entries) if (!pending.current.has(k)) pending.current.set(k, v);
        setSaveState('error');
        setSaveError((e as Error)?.message || 'تعذر الحفظ');
      });
    return chain.current;
  }, [docId]);
  const flushRef = useRef(flush);
  flushRef.current = flush;
  const flushBeforeLeaving = useCallback(async () => {
    await flush();
    if (pending.current.size) {
      throw new Error(saveError ?? 'تعذر تأكيد حفظ التعليقات. أعد المحاولة قبل مغادرة مساحة العمل.');
    }
  }, [flush, saveError]);
  readerExitFlushRef.current = flushBeforeLeaving;
  useEffect(() => {
    onRegisterFlush?.(pane, flushBeforeLeaving);
    return () => onRegisterFlush?.(pane, null);
  }, [flushBeforeLeaving, onRegisterFlush, pane]);

  const scheduleSave = useCallback((k: string, objs: AnnObj[]) => {
    pending.current.set(k, objs);
    setSaveState('dirty');
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => flushRef.current(), 450);
  }, []);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flushRef.current(); };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (pending.current.size) { flushRef.current(); e.preventDefault(); }
    };
    const onCloseFlush = (event: Event) => {
      (event as CustomEvent<{ tasks?: Promise<unknown>[] }>).detail?.tasks?.push(flushRef.current());
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('aew:flush-before-close', onCloseFlush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('aew:flush-before-close', onCloseFlush);
      flushRef.current();
      // Child layers commit in-flight strokes during their own unmount; catch those too.
      window.setTimeout(() => flushRef.current(), 0);
    };
  }, []);

  // Layer switch: unmounting layers have committed their drafts; persist now.
  useEffect(() => {
    flushRef.current();
    const pendingSelection = pendingTeacherSelection.current;
    if (pendingSelection?.layer === layer) {
      setSel({ key: pendingSelection.key, ids: [pendingSelection.id] });
      pendingTeacherSelection.current = null;
    } else setSel({ key: '', ids: [] });
  }, [layer]);

  const ensureLoaded = useCallback((keys: string[]) => {
    for (const k of keys) {
      if (cache.current.has(k) || loading.current.has(k)) continue;
      loading.current.add(k);
      const loadingPromise = getAnnotations(k)
        .then((o) => {
          const invalidTypes = new Set(o.filter((item) => !isSupportedStoredColor(item.color)).map((item) => colorValueType(item.color)));
          for (const valueType of invalidTypes) {
            recordPdfRuntimeEvent({
              source: 'annotations', outcome: 'warning', code: 'stored-annotation-color-fallback',
              valueType, runtime: getPdfRuntimeInfo(),
            });
          }
          if (!cache.current.has(k)) cache.current.set(k, o);
        })
        .catch((e) => setSaveError(`تعذر تحميل التعليقات: ${(e as Error).message}`))
        .finally(() => {
          loading.current.delete(k);
          loadingPromises.current.delete(k);
          setAnnTick((n) => n + 1);
        });
      loadingPromises.current.set(k, loadingPromise);
    }
  }, []);

  const rf = Math.max(0, range.vf - scrollPad.back);
  const rl = Math.min(pageCount - 1, range.vl + scrollPad.fwd);
  useEffect(() => {
    if (!meta) return;
    const keys: string[] = [];
    for (let i = rf; i <= rl; i++) {
      keys.push(annotationKeyFor(layer, i + 1));
      if (layer === 'board' && overlay) {
        const sourcePage = sourcePageForBoardPage(sourceReferences, i + 1, sourcePdfPageCount);
        if (sourcePage) keys.push(annotationKeyFor('page', sourcePage));
      }
    }
    ensureLoaded(keys);
  }, [meta, rf, rl, layer, overlay, docId, ensureLoaded, sourceReferencesState, sourcePdfPageCount]);

  const apply = useCallback((k: string, next: AnnObj[]) => {
    cache.current.set(k, next);
    const miniInkPrefix = `${docId}::mini-whiteboard::ink::`;
    if (k.startsWith(miniInkPrefix)) {
      const extensionId = k.slice(miniInkPrefix.length);
      setMiniExtensionInkById((current) => ({ ...current, [extensionId]: next }));
    }
    scheduleSave(k, next);
    window.dispatchEvent(new CustomEvent('aew:workspace-annotations-updated', {
      detail: { docId, key: k, objects: next, origin: 'react' },
    }));
    setAnnTick((n) => n + 1);
    setHistTick((n) => n + 1);
  }, [docId, scheduleSave]);

  // Every commit is bound to the record key of the page it happened on.
  const commit = useCallback((k: string, next: AnnObj[]) => {
    const before = cache.current.get(k) ?? [];
    undoStack.current.push({ key: k, before, after: next });
    if (undoStack.current.length > 200) undoStack.current.shift();
    redoStack.current = [];
    apply(k, next);
  }, [apply]);
  const updateMiniWhiteboardState = useCallback((update: (extensions: MiniWhiteboardExtension[]) => MiniWhiteboardExtension[]) => {
    setMiniWhiteboardState((current) => current.docId === docId && current.hydrated
      ? { ...current, value: { version: 1, extensions: update(current.value.extensions) } }
      : current);
  }, [docId]);
  const captureMiniWhiteboardFlowAnchor = useCallback(() => {
    if (miniWhiteboardResizeActive || layer !== 'page' || meta?.kind !== 'pdf' || !viewReadyRef.current) return;
    const el = containerRef.current;
    const currentLayout = layoutRef.current;
    if (!el || !currentLayout) return;
    // The insertion changes the page's height but not the content above it.
    // Preserve the viewport's pixel offset instead of reusing a page fraction.
    pendingGeometryAnchor.current = capturePageFlowGeometryAnchor(
      currentLayout,
      el.scrollTop,
      el.scrollLeft,
    );
  }, [layer, meta?.kind, miniWhiteboardResizeActive]);
  const createMiniWhiteboard = useCallback((
    pageNumber: number,
    anchorRatio: number,
    height: number,
    nativePageHeight?: number,
  ) => {
    if (meta?.kind !== 'pdf' || !miniWhiteboardState.hydrated || miniWhiteboardState.docId !== docId) return;
    const pageHeight = nativePageHeight ?? sizes?.[pageNumber - 1]?.h ?? meta.pageHeight ?? 1;
    if (!Number.isFinite(pageHeight) || pageHeight <= 0) return;
    captureMiniWhiteboardFlowAnchor();
    const extension = createMiniWhiteboardExtension({
      page: pageNumber,
      anchorY: Math.max(0, Math.min(1, anchorRatio)) * pageHeight,
      anchorRatio,
      height,
      order: miniWhiteboardExtensions.filter((item) => item.page === pageNumber).length,
      preset: miniWhiteboardPreset,
    });
    updateMiniWhiteboardState((items) => [...items, extension]);
    setMiniWhiteboardPlacementActive(false);
  }, [captureMiniWhiteboardFlowAnchor, docId, meta, miniWhiteboardExtensions, miniWhiteboardPreset, miniWhiteboardState, sizes, updateMiniWhiteboardState]);
  const resizeMiniWhiteboard = useCallback((id: string, height: number) => {
    updateMiniWhiteboardState((items) => items.map((item) => item.id === id
      ? resizeMiniWhiteboardExtension(item, height)
      : item));
  }, [updateMiniWhiteboardState]);
  const beginMiniWhiteboardResize = useCallback((extensionId: string, extensionElement: HTMLElement | null) => {
    if (miniWhiteboardResizeReleaseFrameRef.current) {
      cancelAnimationFrame(miniWhiteboardResizeReleaseFrameRef.current);
      miniWhiteboardResizeReleaseFrameRef.current = 0;
    }
    const el = containerRef.current;
    miniWhiteboardResizeViewportRef.current = el
      ? {
        top: el.scrollTop,
        left: el.scrollLeft,
        extensionId,
        extensionTop: extensionElement?.getBoundingClientRect().top ?? null,
        extensionElement,
      }
      : null;
    setMiniWhiteboardResizeActive(true);
  }, []);
  const endMiniWhiteboardResize = useCallback(() => {
    if (miniWhiteboardResizeReleaseFrameRef.current) {
      cancelAnimationFrame(miniWhiteboardResizeReleaseFrameRef.current);
    }
    miniWhiteboardResizeReleaseFrameRef.current = requestAnimationFrame(() => {
      miniWhiteboardResizeReleaseFrameRef.current = 0;
      setMiniWhiteboardResizeActive(false);
    });
  }, []);
  useEffect(() => () => {
    if (miniWhiteboardResizeReleaseFrameRef.current) {
      cancelAnimationFrame(miniWhiteboardResizeReleaseFrameRef.current);
    }
  }, []);
  const toggleMiniWhiteboardCollapse = useCallback((id: string) => {
    captureMiniWhiteboardFlowAnchor();
    updateMiniWhiteboardState((items) => items.map((item) => item.id === id
      ? { ...item, collapsed: !item.collapsed }
      : item));
  }, [captureMiniWhiteboardFlowAnchor, updateMiniWhiteboardState]);
  const deleteMiniWhiteboard = useCallback((id: string) => {
    const extension = miniWhiteboardExtensions.find((item) => item.id === id);
    if (!extension) return;
    captureMiniWhiteboardFlowAnchor();
    const key = miniWhiteboardInkStorageKey(docId, id);
    const ink = cache.current.get(key) ?? [];
    setDeletedMiniWhiteboard({ docId, extension, ink });
    if (sel.key === key) setSel({ key: '', ids: [] });
    updateMiniWhiteboardState((items) => items.filter((item) => item.id !== id));
    if (ink.length) commit(key, []);
  }, [captureMiniWhiteboardFlowAnchor, commit, docId, miniWhiteboardExtensions, sel.key, setSel, updateMiniWhiteboardState]);
  const undoDeleteMiniWhiteboard = useCallback(() => {
    const deleted = deletedMiniWhiteboard;
    if (!deleted || deleted.docId !== docId) return;
    captureMiniWhiteboardFlowAnchor();
    updateMiniWhiteboardState((items) => [...items, deleted.extension]);
    if (deleted.ink.length) commit(miniWhiteboardInkStorageKey(docId, deleted.extension.id), deleted.ink);
    setDeletedMiniWhiteboard(null);
  }, [captureMiniWhiteboardFlowAnchor, commit, deletedMiniWhiteboard, docId, updateMiniWhiteboardState]);
  const clearMiniWhiteboardInk = useCallback((id: string) => {
    commit(miniWhiteboardInkStorageKey(docId, id), []);
  }, [commit, docId]);
  useEffect(() => {
    if (!isAndroidTauriRuntime() || !nativeViewportId || layer !== 'page' || meta?.kind !== 'pdf') return;
    const matches = (detail: { viewportId?: string; docId?: string }) =>
      detail.viewportId === nativeViewportId && detail.docId === docId;
    const onPlacement = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string; docId?: string; page?: number; anchorRatio?: number; height?: number; pageHeight?: number;
      }>).detail;
      if (!detail || !matches(detail) || !Number.isInteger(detail.page) || !Number.isFinite(detail.anchorRatio)
        || !Number.isFinite(detail.height) || !Number.isFinite(detail.pageHeight)
        || (detail.page ?? 0) < 1 || (detail.pageHeight ?? 0) <= 0
      ) return;
      createMiniWhiteboard(detail.page!, detail.anchorRatio!, detail.height!, detail.pageHeight!);
    };
    const onResize = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string; docId?: string; extensionId?: string; height?: number;
      }>).detail;
      if (!detail || !matches(detail) || !detail.extensionId || !Number.isFinite(detail.height)) return;
      resizeMiniWhiteboard(detail.extensionId, detail.height!);
    };
    const onCollapse = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string; docId?: string; extensionId?: string; collapsed?: boolean;
      }>).detail;
      if (!detail || !matches(detail) || !detail.extensionId || typeof detail.collapsed !== 'boolean') return;
      updateMiniWhiteboardState((items) => items.map((item) => item.id === detail.extensionId
        ? { ...item, collapsed: detail.collapsed }
        : item));
    };
    const onDelete = (event: Event) => {
      const detail = (event as CustomEvent<{ viewportId?: string; docId?: string; extensionId?: string }>).detail;
      if (!detail || !matches(detail) || !detail.extensionId) return;
      void syncAndroidNativePdfAnnotationJournal().then(() => {
        if (matches(detail)) deleteMiniWhiteboard(detail.extensionId!);
      }).catch((error: unknown) => {
        toast({
          title: t('تعذر حفظ كتابة السبورة قبل حذفها', 'Could not save Mini Whiteboard ink before deletion'),
          description: error instanceof Error ? error.message : undefined,
          variant: 'destructive',
        });
      });
    };
    window.addEventListener('aew:native-pdf-mini-whiteboard-place', onPlacement);
    window.addEventListener('aew:native-pdf-mini-whiteboard-resize', onResize);
    window.addEventListener('aew:native-pdf-mini-whiteboard-collapse', onCollapse);
    window.addEventListener('aew:native-pdf-mini-whiteboard-delete', onDelete);
    return () => {
      window.removeEventListener('aew:native-pdf-mini-whiteboard-place', onPlacement);
      window.removeEventListener('aew:native-pdf-mini-whiteboard-resize', onResize);
      window.removeEventListener('aew:native-pdf-mini-whiteboard-collapse', onCollapse);
      window.removeEventListener('aew:native-pdf-mini-whiteboard-delete', onDelete);
    };
  }, [
    createMiniWhiteboard, deleteMiniWhiteboard, docId, layer, meta?.kind, nativeViewportId,
    resizeMiniWhiteboard, t, toast, updateMiniWhiteboardState,
  ]);

  const exportScientificDiagramCopy = useCallback(async () => {
    if (!meta?.imageNote || !meta.scientificDiagramEditor) return;
    try {
      const key = annotationKeyFor('page', pageRef.current);
      const source = meta.scientificDiagramEditor === 'raster' ? await getBlob(docId) : null;
      if (meta.scientificDiagramEditor === 'raster' && !source) throw new Error('الصورة الأصلية غير موجودة في التخزين المحلي.');
      const objects = cache.current.get(key) ?? await getAnnotations(key);
      const dimensions = sizes?.[page - 1] ?? { w: meta.pageWidth ?? NOTE_SIZE.w, h: meta.pageHeight ?? NOTE_SIZE.h };
      const image = await createAnnotatedImageCopy(source ?? null, objects, dimensions.w, dimensions.h);
      const name = meta.title.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 90) || 'رسم علمي';
      downloadLocalFile(await image.arrayBuffer(), 'image/png', `${name}-مشروح.png`);
      toast({ title: 'تم حفظ نسخة PNG مشروحة', description: 'بقي الرسم الأصلي في المكتبة دون تغيير.' });
    } catch (reason) {
      toast({ title: 'تعذر حفظ النسخة المشروحة', description: (reason as Error).message, variant: 'destructive' });
    }
  }, [annotationKeyFor, docId, meta, sizes, toast]);

  const restoreScientificDiagramOriginal = useCallback(() => {
    if (!meta?.scientificDiagramEditor) return;
    if (!window.confirm('سيُزال الشرح الحالي من نسخة العمل وتعود مكوّنات الرسم إلى حالتها الأصلية. لن يتغير الرسم الموجود في المكتبة. هل تريد المتابعة؟')) return;
    void (async () => {
      try {
        const key = annotationKeyFor('page', pageRef.current);
        if (meta.scientificDiagramEditor === 'vector') {
          const source = await getBlob(docId);
          if (!source) throw new Error('ملف الرسم الأصلي غير موجود.');
          const parsed = parseScientificSvg(await source.text());
          if (!parsed.fullySupported) throw new Error('تعذر إعادة تكوين عناصر الرسم الأصلية بأمان.');
          commit(key, parsed.objects);
        } else {
          commit(key, []);
        }
        setSel({ key: '', ids: [] });
        toast({ title: 'عادت نسخة الشرح إلى أصلها', description: 'الرسم في المكتبة لم يتغير.' });
      } catch (reason) {
        toast({ title: 'تعذرت استعادة الأصل', description: (reason as Error).message, variant: 'destructive' });
      }
    })();
  }, [annotationKeyFor, commit, docId, meta, toast]);

  const commitGroup = useCallback((rawChanges: HistChange[]) => {
    const changes = rawChanges.filter((change) => change.before !== change.after);
    if (!changes.length) return;
    const first = changes[0]!;
    undoStack.current.push({ ...first, grouped: changes });
    if (undoStack.current.length > 200) undoStack.current.shift();
    redoStack.current = [];
    for (const change of changes) apply(change.key, change.after);
  }, [apply]);

  const revealKey = useCallback((k: string) => {
    const [, lyr, pg] = k.split('::');
    const n = Number(pg);
    if (lyr === layer && (n - 1 < range.vf || n - 1 > range.vl)) goPage(n);
  }, [layer, range, goPage]);
  const undo = useCallback(() => {
    if (androidNativePdfAttached && androidNativePdfLayer === layer
      && androidNativePdfPreference === 'native' && nativeViewportId
      && isAndroidTauriRuntime() && undoAndroidNativePdfViewport(nativeViewportId)) return;
    const e = undoStack.current.pop();
    if (!e) return;
    redoStack.current.push(e);
    for (const change of historyChanges(e, 'undo')) apply(change.key, change.objects);
    setSel({ key: '', ids: [] });
    if (!e.grouped) revealKey(e.key);
  }, [androidNativePdfAttached, androidNativePdfLayer, androidNativePdfPreference, apply, layer, nativeViewportId, revealKey]);
  const redo = useCallback(() => {
    if (androidNativePdfAttached && androidNativePdfLayer === layer
      && androidNativePdfPreference === 'native' && nativeViewportId
      && isAndroidTauriRuntime() && redoAndroidNativePdfViewport(nativeViewportId)) return;
    const e = redoStack.current.pop();
    if (!e) return;
    undoStack.current.push(e);
    for (const change of historyChanges(e, 'redo')) apply(change.key, change.objects);
    setSel({ key: '', ids: [] });
    if (!e.grouped) revealKey(e.key);
  }, [androidNativePdfAttached, androidNativePdfLayer, androidNativePdfPreference, apply, layer, nativeViewportId, revealKey]);

  const loadAnnotationRecord = useCallback(async (key: string) => {
    if (cache.current.has(key)) return cache.current.get(key) ?? [];
    const objects = await getAnnotations(key);
    cache.current.set(key, objects);
    loading.current.delete(key);
    setAnnTick((n) => n + 1);
    return objects;
  }, []);
  const copyAnnotationSelection = useCallback((sourcePage: number, ids: string[]) => {
    if (!ids.length || !(layer === 'board' || (meta?.kind === 'pdf' && layer === 'page'))) return;
    const sourceKey = annotationKeyFor(layer, sourcePage);
    const sourceObjects = cache.current.get(sourceKey) ?? [];
    const selectedObjects = sourceObjects.filter((object) => ids.includes(object.id) && !object.hidden);
    const bounds = unionBox(selectedObjects);
    const boardSize = layer === 'board' ? whiteboardPages[sourcePage - 1] : undefined;
    const dimensions = layer === 'board'
      ? (boardSize ? { w: boardSize.width, h: boardSize.height } : undefined)
      : sizes?.[sourcePage - 1];
    if (!bounds || !dimensions || !selectedObjects.length) return;
    try {
      annotationClipboardRef.current = {
        documentId: docId,
        sourcePageWidth: dimensions.w,
        sourcePageHeight: dimensions.h,
        anchor: { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 },
        objects: JSON.parse(JSON.stringify(selectedObjects)) as AnnObj[],
      };
      setHasAnnotationClipboard(true);
    } catch (error) {
      toast({ title: 'تعذر نسخ التحديد', description: (error as Error).message, variant: 'destructive' });
    }
  }, [annotationKeyFor, docId, layer, meta?.kind, sizes, toast, whiteboardPages]);
  const pasteAnnotationClipboard = useCallback(async (targetPage: number) => {
    const clipboard = annotationClipboardRef.current;
    if (!clipboard || clipboard.documentId !== docId
      || !(layer === 'board' || (meta?.kind === 'pdf' && layer === 'page'))) return;
    const boardDestinationSize = layer === 'board' ? whiteboardPages[targetPage - 1] : undefined;
    const destinationSize = layer === 'board'
      ? (boardDestinationSize ? { w: boardDestinationSize.width, h: boardDestinationSize.height } : undefined)
      : sizes?.[targetPage - 1];
    if (!destinationSize || targetPage < 1 || targetPage > pageCount) return;
    const destinationKey = annotationKeyFor(layer, targetPage);
    try {
      const existing = await loadAnnotationRecord(destinationKey);
      const destinationAnchor = targetPage === pageRef.current
        ? { x: clipboard.anchor.x + 24 / Math.max(zoom, 0.5), y: clipboard.anchor.y + 24 / Math.max(zoom, 0.5) }
        : { x: destinationSize.w / 2, y: destinationSize.h / 2 };
      const scaleX = destinationSize.w / clipboard.sourcePageWidth;
      const scaleY = destinationSize.h / clipboard.sourcePageHeight;
      const groupIds = new Map<string, string>();
      const copies = clipboard.objects.map((original) => {
        const cloned = JSON.parse(JSON.stringify(original)) as AnnObj;
        const oldGroupId = cloned.groupId;
        const groupId = oldGroupId
          ? groupIds.get(oldGroupId) ?? (() => {
            const nextId = uid();
            groupIds.set(oldGroupId, nextId);
            return nextId;
          })()
          : undefined;
        const copy = cloned.type === 'text'
          ? (() => {
            const { handwritingSourceIds: _sourceIds, ...text } = cloned;
            return { ...text, id: uid(), ...(groupId ? { groupId } : {}) };
          })()
          : { ...cloned, id: uid(), ...(groupId ? { groupId } : {}) };
        return mapAnnotationBetweenPages(
          copy,
          clipboard.anchor,
          destinationAnchor,
          scaleX,
          scaleY,
        );
      });
      commit(destinationKey, [...existing, ...copies]);
      setSel({ key: destinationKey, ids: copies.map((object) => object.id) });
      setPrefs((currentPrefs) => ({ ...currentPrefs, tool: 'select' }));
      toast({ title: layer === 'board' ? 'تم لصق العناصر في السبورة' : 'تم لصق العناصر في الصفحة' });
    } catch (error) {
      toast({ title: 'تعذر لصق العناصر', description: (error as Error).message, variant: 'destructive' });
    }
  }, [annotationKeyFor, commit, docId, layer, loadAnnotationRecord, meta?.kind, pageCount, setPrefs, sizes, toast, whiteboardPages, zoom]);
  const pasteSelectionOnPage = useCallback((pageNumber: number) => { void pasteAnnotationClipboard(pageNumber); }, [pasteAnnotationClipboard]);
  const moveSelectionAcrossPdfPages = useCallback((input: {
    sourcePage: number;
    objects: AnnObj[];
    sourceAnchor: { x: number; y: number };
    clientX: number;
    clientY: number;
  }) => {
    if (meta?.kind !== 'pdf' || layer !== 'page') return false;
    const pageSlots = Array.from(document.querySelectorAll<HTMLElement>('[data-testid^="page-slot-"]'))
      .filter((slot) => slot.dataset.documentId === docId && slot.dataset.pageLayer === 'page' && slot.dataset.documentKind === 'pdf');
    const destinationSlot = pageSlots.find((slot) => {
      const rect = slot.getBoundingClientRect();
      return input.clientX >= rect.left && input.clientX < rect.right
        && input.clientY >= rect.top && input.clientY < rect.bottom;
    });
    const sourceSlot = pageSlots.find((slot) => Number(slot.dataset.page) === input.sourcePage);
    const destinationPage = Number(destinationSlot?.dataset.page);
    if (!destinationSlot || !sourceSlot || !Number.isInteger(destinationPage) || destinationPage === input.sourcePage) return false;
    const sourceSize = sizes?.[input.sourcePage - 1];
    const destinationSize = sizes?.[destinationPage - 1];
    const sourceRect = sourceSlot.getBoundingClientRect();
    const destinationRect = destinationSlot.getBoundingClientRect();
    if (!sourceSize || !destinationSize || sourceRect.width <= 0 || sourceRect.height <= 0
      || destinationRect.width <= 0 || destinationRect.height <= 0) return false;
    const destinationAnchor = {
      x: ((input.clientX - destinationRect.left) / destinationRect.width) * destinationSize.w,
      y: ((input.clientY - destinationRect.top) / destinationRect.height) * destinationSize.h,
    };
    const scaleX = (sourceRect.width / sourceSize.w) / (destinationRect.width / destinationSize.w);
    const scaleY = (sourceRect.height / sourceSize.h) / (destinationRect.height / destinationSize.h);
    const movedObjects = input.objects.map((object) =>
      mapAnnotationBetweenPages(object, input.sourceAnchor, destinationAnchor, scaleX, scaleY),
    );
    const sourceKey = annotationKeyFor('page', input.sourcePage);
    const destinationKey = annotationKeyFor('page', destinationPage);
    const movedIds = new Set(movedObjects.map((object) => object.id));
    void (async () => {
      const [sourceObjects, destinationObjects] = await Promise.all([
        loadAnnotationRecord(sourceKey),
        loadAnnotationRecord(destinationKey),
      ]);
      if (movedObjects.some((object) => !sourceObjects.some((source) => source.id === object.id))) {
        throw new Error('لم تعد العناصر المحددة موجودة في الصفحة الأصلية.');
      }
      commitGroup([
        { key: sourceKey, before: sourceObjects, after: sourceObjects.filter((object) => !movedIds.has(object.id)) },
        { key: destinationKey, before: destinationObjects, after: [...destinationObjects, ...movedObjects] },
      ]);
      setSel({ key: destinationKey, ids: movedObjects.map((object) => object.id) });
    })().catch((error: unknown) => {
      toast({ title: 'تعذر نقل العناصر إلى الصفحة الأخرى', description: (error as Error).message, variant: 'destructive' });
    });
    return true;
  }, [annotationKeyFor, commitGroup, docId, layer, loadAnnotationRecord, meta?.kind, sizes, toast]);
  useEffect(() => {
    const onClipboardShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 'c' && sel.ids.length) {
        const [selectedDocument, selectedLayer, selectedPage] = sel.key.split('::');
        if (selectedDocument !== docId || (selectedLayer !== 'page' && selectedLayer !== 'board')) return;
        const sourcePage = Number(selectedPage);
        if (!Number.isInteger(sourcePage) || sourcePage < 1) return;
        event.preventDefault();
        copyAnnotationSelection(sourcePage, sel.ids);
      } else if (key === 'v' && (layer === 'board' || (meta?.kind === 'pdf' && layer === 'page'))
        && annotationClipboardRef.current?.documentId === docId) {
        event.preventDefault();
        void pasteAnnotationClipboard(page);
      }
    };
    window.addEventListener('keydown', onClipboardShortcut);
    return () => window.removeEventListener('keydown', onClipboardShortcut);
  }, [copyAnnotationSelection, docId, layer, meta?.kind, page, pasteAnnotationClipboard, sel]);
  const commitGeometryObject = useCallback((input: AnnObj | AnnObj[]) => {
    const key = annotationKeyFor('page', pageRef.current);
    const additions = Array.isArray(input) ? input : [input];
    void loadAnnotationRecord(key).then((objects) => commit(key, [...objects, ...additions]))
      .catch((error) => setSaveError(`تعذر حفظ الشكل: ${(error as Error).message}`));
  }, [commit, docId, loadAnnotationRecord]);

  const startTeacherAction = useCallback((action: TeacherAction) => {
    setTeacherMenuOpen(false);
    stopPresenter();
    if (meta?.kind !== 'pdf') return;
    if (action === 'exam') {
      if (layer !== 'page') switchLayer('page');
      setExamQuestionOpen(true);
      return;
    }
    if (layer !== 'page') switchLayer('page');
    setTeacherSelectionShape('rectangle');
    setTeacherSelectionMode(action);
  }, [layer, meta?.kind, stopPresenter, switchLayer]);

  const finishTeacherSelection = useCallback(async (
    purpose: 'crop' | 'cover', points: number[], pageNumber: number, pageWidth: number, pageHeight: number, rotation: number,
    nativeCropDataUrl?: string,
  ) => {
    setTeacherSelectionMode(null);
    const region = selectionBounds(points);
    if (!region || !meta || meta.kind !== 'pdf') return;
    if (purpose === 'cover') {
      const key = annotationKeyFor('page', pageNumber);
      const cover: SolutionCoverObj = { id: uid(), type: 'solution-cover', color: '#ffffff', width: 2, points, revealed: false, revealProgress: 0 };
      try {
        const current = await loadAnnotationRecord(key);
        commit(key, [...current, cover]);
        setPrefs((currentPrefs) => ({ ...currentPrefs, tool: 'select' }));
        setSel({ key, ids: [cover.id] });
        toast({ title: t('تمت إضافة غطاء الحل', 'Solution cover added'), description: t('يمكنك تحديد الغطاء لتحريكه أو تغيير حجمه وإظهار الحل عند الحاجة.', 'Select the cover to move, resize, or reveal the original answer.') });
      } catch (error) {
        setSaveError(`تعذر حفظ الغطاء: ${(error as Error).message}`);
      }
      return;
    }

    try {
      let src: string | null = nativeCropDataUrl ?? null;
      if (!src) {
        const findSourceCanvas = () => containerRef.current?.querySelector<HTMLCanvasElement>(
          `[data-testid="canvas-pdf-page-${pageNumber}"]`,
        ) ?? null;
        let source = findSourceCanvas();
        const waitUntilRendered = performance.now() + 3000;
        while ((!source || !source.width || !source.height) && performance.now() < waitUntilRendered) {
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          source = findSourceCanvas();
        }
        if (pdf && pageWidth > 0 && pageHeight > 0) {
          let pageProxy: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
          let highResolutionCanvas: HTMLCanvasElement | null = null;
          try {
            pageProxy = await pdf.getPage(pageNumber);
            const renderScale = Math.min(1.5, Math.sqrt(6_000_000 / (pageWidth * pageHeight)));
            const viewport = pageProxy.getViewport({ scale: renderScale });
            highResolutionCanvas = document.createElement('canvas');
            highResolutionCanvas.width = Math.floor(viewport.width);
            highResolutionCanvas.height = Math.floor(viewport.height);
            await pageProxy.render({ canvas: highResolutionCanvas, viewport }).promise;
            src = cropCanvasToPng(highResolutionCanvas, pageWidth, pageHeight, points, rotation);
          } catch {
            src = cropCanvasToPng(source, pageWidth, pageHeight, points, rotation);
          } finally {
            pageProxy?.cleanup();
            if (highResolutionCanvas) { highResolutionCanvas.width = 0; highResolutionCanvas.height = 0; }
          }
        } else {
          src = cropCanvasToPng(source, pageWidth, pageHeight, points, rotation);
        }
      }
      if (!src) {
        toast({ title: t('تعذر قص المنطقة', 'Could not crop selection'), description: t('تأكد من ظهور الصفحة بالكامل ثم أعد التحديد.', 'Wait for the page to finish rendering and try again.') });
        return;
      }
      const boardPage = Math.max(1, Math.min(pageCount, layerViewsRef.current.board?.page ?? pageNumber));
      const boardPageSourceSize = sizes?.[boardPage - 1] ?? { w: pageWidth, h: pageHeight };
      const boardSize = whiteboardPageSize(whiteboardDisplay.orientation, { width: boardPageSourceSize.w, height: boardPageSourceSize.h }, whiteboardDisplay.paperSize, whiteboardDisplay.customDimensions);
      const rotated = rotation === 90 || rotation === 270;
      const cropW = rotated ? region.h : region.w, cropH = rotated ? region.w : region.h;
      const factor = Math.min((boardSize.width * 0.78) / Math.max(1, cropW), (boardSize.height * 0.46) / Math.max(1, cropH));
      const image: ImageObj = {
        id: uid(), type: 'image', color: '#13213a', src,
        x: (boardSize.width - cropW * factor) / 2,
        y: (boardSize.height - cropH * factor) / 2,
        width: cropW * factor, height: cropH * factor, lockAspectRatio: false,
      };
      const key = annotationKeyFor('board', boardPage);
      const current = await loadAnnotationRecord(key);
      commit(key, [...current, image]);
      updateBoardSourceReference(boardPage, pageNumber);
      if (layer !== 'board') {
        pendingTeacherSelection.current = { layer: 'board', key, id: image.id };
        switchLayer('board');
      } else setSel({ key, ids: [image.id] });
      setPrefs((currentPrefs) => ({ ...currentPrefs, tool: 'select' }));
      toast({ title: t('تم قص السؤال وإرساله للسبورة', 'Question cropped to the whiteboard'), description: t('أُدرجت القصاصة كصورة مستقلة ويمكن تحريكها وتغيير حجمها.', 'The crop was added as a separate movable and resizable image.') });
    } catch (error) {
      setSaveError(`تعذر قص السؤال: ${(error as Error).message}`);
    }
  }, [commit, docId, layer, loadAnnotationRecord, meta, pageCount, pdf, sizes, switchLayer, t, toast, updateBoardSourceReference, whiteboardDisplay.orientation, whiteboardDisplay.paperSize]);

  const addExamQuestion = useCallback(async (draft: ExamQuestionDraft) => {
    if (!meta || meta.kind !== 'pdf') return;
    const pageSize = sizes?.[page - 1] ?? NOTE_SIZE;
    const width = Math.min(pageSize.w * 0.64, 380);
    const height = Math.min(pageSize.h * 0.58, 68 + draft.options.length * 26);
    const question: ExamQuestionObj = {
      id: uid(), type: 'exam-question', color: '#0f6e73',
      x: (pageSize.w - width) / 2, y: pageSize.h * 0.12, width, height,
      question: draft.question, options: draft.options, correctIndex: draft.correctIndex, revealed: false, selectedIndex: null,
    };
    const key = annotationKeyFor('page', page);
    try {
      const current = await loadAnnotationRecord(key);
      commit(key, [...current, question]);
      setPrefs((currentPrefs) => ({ ...currentPrefs, tool: 'select' }));
      setSel({ key, ids: [question.id] });
      setExamQuestionOpen(false);
      toast({ title: t('أُضيف السؤال التفاعلي', 'Interactive question added'), description: t('حدد إحدى الإجابات للطلاب، ثم أظهر الإجابة الصحيحة وقت المناقشة.', 'Students can choose an option; reveal the correct answer when ready.') });
    } catch (error) {
      setSaveError(`تعذر حفظ السؤال: ${(error as Error).message}`);
    }
  }, [commit, docId, loadAnnotationRecord, meta, page, sizes, t, toast]);

  const clearPptxSlideAnnotations = useCallback(async () => {
    if (meta?.kind !== 'pptx') return;
    await flush();
    const keys = [annotationKeyFor('page', page)];
    if (!sharedWhiteboardId) keys.push(annotationKeyFor('board', page));
    for (const key of keys) {
      const current = await loadAnnotationRecord(key);
      if (current.length) commit(key, []);
    }
    toast({ title: t('تم مسح تعليقات الشريحة الحالية', 'Current slide annotations cleared') });
  }, [annotationKeyFor, commit, docId, flush, loadAnnotationRecord, meta?.kind, page, sharedWhiteboardId, t, toast]);

  const clearAllDocumentAnnotations = useCallback(async () => {
    if (!meta || meta.kind === 'pdf') return;
    await flush();
    try {
      const result = await clearPresentationAnnotations(docId);
      const changes = result.entries.map(([key, before]) => ({ key, before, after: [] as AnnObj[] }));
      for (const [key] of result.entries) {
        cache.current.set(key, []);
        pending.current.delete(key);
        loading.current.delete(key);
      }
      commitGroup(changes);
      setHasDocumentRecovery(result.recoveryCount > 0);
      setSaveError(null);
      setAnnTick((n) => n + 1);
      setHistTick((n) => n + 1);
      toast({
        title: meta.kind === 'pptx' ? t('تم مسح تعليقات العرض', 'Presentation annotations cleared') : t('تم مسح كتابات الملف', 'Document writing cleared'),
        description: result.clearedCount
          ? t('يمكن استعادتها من خيارات الممحاة أو استخدام تراجع.', 'Restore from eraser settings or use Undo.')
          : t('لم تكن هناك كتابات محفوظة في هذا الملف.', 'There was no saved writing in this document.'),
      });
    } catch (error) {
      toast({ title: t('تعذر مسح التعليقات', 'Could not clear annotations'), description: (error as Error)?.message, variant: 'destructive' });
    }
  }, [commitGroup, docId, flush, meta, t, toast]);

  const restoreDocumentAnnotations = useCallback(async () => {
    if (!meta || meta.kind === 'pdf') return;
    await flush();
    try {
      const result = await restorePresentationAnnotations(docId);
      const changes = result.entries.map(([key, after]) => ({ key, before: cache.current.get(key) ?? [], after }));
      commitGroup(changes);
      setHasDocumentRecovery(result.recoveryCount > 0);
      setAnnTick((n) => n + 1);
      setHistTick((n) => n + 1);
      toast({
        title: t('تمت استعادة الكتابة', 'Writing restored'),
        description: t(`استُعيدت بيانات ${result.restoredCount} صفحة.`, `Restored annotations for ${result.restoredCount} page(s).`),
      });
    } catch (error) {
      toast({ title: t('تعذرت استعادة التعليقات', 'Could not restore annotations'), description: (error as Error)?.message, variant: 'destructive' });
    }
  }, [commitGroup, docId, flush, meta, t, toast]);

  const clearPdfCurrentPage = useCallback(async () => {
    if (meta?.kind !== 'pdf' || layer !== 'page') return;
    try {
      await flush();
      const key = annotationKeyFor('page', page);
      const before = await loadAnnotationRecord(key);
      if (before.length) commit(key, []);
      setSel({ key: '', ids: [] });
      toast({ title: t('تم مسح تعليقات صفحة PDF الحالية', 'Current PDF page annotations cleared') });
    } catch (error) {
      toast({ title: t('تعذر مسح تعليقات الصفحة', 'Could not clear page annotations'), description: (error as Error)?.message, variant: 'destructive' });
    }
  }, [commit, docId, flush, layer, loadAnnotationRecord, meta?.kind, page, t, toast]);

  const clearCurrentDocumentPageAnnotations = useCallback(async () => {
    if (!meta) return;
    if (meta.kind === 'pdf' && layer === 'page') {
      await clearPdfCurrentPage();
      return;
    }
    try {
      await flush();
      const key = annotationKeyFor(layer, page);
      const before = await loadAnnotationRecord(key);
      if (before.length) commit(key, []);
      setSel({ key: '', ids: [] });
      const title = layer === 'board'
        ? t('تم مسح كتابة صفحة السبورة الحالية', 'Current whiteboard page cleared')
        : meta.kind === 'pptx'
          ? t('تم مسح كتابة الشريحة الحالية', 'Current slide writing cleared')
          : t('تم مسح الكتابة على الصفحة الحالية', 'Current page writing cleared');
      toast({ title });
    } catch (error) {
      toast({ title: t('تعذر مسح الصفحة', 'Could not clear page'), description: (error as Error)?.message, variant: 'destructive' });
    }
  }, [clearPdfCurrentPage, commit, docId, flush, layer, loadAnnotationRecord, meta, page, t, toast]);

  const clearAllPdfAnnotations = useCallback(async () => {
    if (meta?.kind !== 'pdf') return;
    try {
      await flush();
      const result = await clearPdfAnnotations(docId);
      const changes = result.entries.map(([key, before]) => ({ key, before, after: [] as AnnObj[] }));
      for (const [key] of result.entries) {
        cache.current.set(key, []);
        pending.current.delete(key);
        loading.current.delete(key);
      }
      commitGroup(changes);
      setHasPdfRecovery(result.recoveryCount > 0);
      setSel({ key: '', ids: [] });
      setAnnTick((tick) => tick + 1);
      setHistTick((tick) => tick + 1);
      toast({
        title: t('تم مسح تعليقات ملف PDF', 'PDF annotations cleared'),
        description: result.clearedCount
          ? t('تم حفظ نسخة استعادة محلية. يمكنك الاسترجاع من خيارات الممحاة أو استخدام تراجع.', 'A local recovery copy was saved. Restore it from eraser options or use Undo.')
          : t('لم توجد تعليقات محفوظة في صفحات هذا الملف.', 'There were no saved annotations on this PDF.'),
      });
    } catch (error) {
      toast({ title: t('تعذر مسح تعليقات PDF', 'Could not clear PDF annotations'), description: (error as Error)?.message, variant: 'destructive' });
    }
  }, [commitGroup, docId, flush, meta?.kind, t, toast]);

  const restoreClearedPdfAnnotations = useCallback(async () => {
    if (meta?.kind !== 'pdf') return;
    try {
      await flush();
      const result = await restorePdfAnnotations(docId);
      const beforeMap = new Map(result.beforeEntries);
      const changes = result.entries.map(([key, after]) => ({ key, before: beforeMap.get(key) ?? [], after }));
      commitGroup(changes);
      setHasPdfRecovery(result.recoveryCount > 0);
      setSel({ key: '', ids: [] });
      toast({
        title: t('تمت استعادة تعليقات PDF', 'PDF annotations restored'),
        description: t(`استُعيدت تعليقات ${result.restoredCount} صفحة.`, `Restored annotations for ${result.restoredCount} page(s).`),
      });
    } catch (error) {
      toast({ title: t('تعذرت استعادة التعليقات', 'Could not restore annotations'), description: (error as Error)?.message, variant: 'destructive' });
    }
  }, [commitGroup, docId, flush, meta?.kind, t, toast]);

  const requestClearCurrentAnnotations = useCallback(() => {
    if (meta?.kind === 'pdf' && layer === 'page') setAnnotationClearPrompt('page');
    else {
      commit(annotationKeyFor(layer, page), []);
      setSel({ key: '', ids: [] });
    }
  }, [commit, docId, layer, meta?.kind, page]);

  const exportPptxDocument = useCallback(async (format: 'pdf' | 'pptx') => {
    if (meta?.kind !== 'pptx' || !pptxRenderer) return;
    setPptxExportBusy(format);
    try {
      await flush();
      const { exportPresentationPdf, exportPresentationPptx } = await import('@/lib/pptx-export');
      const readPageAnnotations = (slide: number) => getAnnotations(annotationKeyFor('page', slide));
      const bytes = format === 'pdf'
        ? await exportPresentationPdf(pptxRenderer, readPageAnnotations, undefined, highlightBehindInk)
        : await exportPresentationPptx(pptxRenderer, readPageAnnotations, undefined, highlightBehindInk);
      const ext = format === 'pdf' ? 'pdf' : 'pptx';
      const stableBytes = new Uint8Array(bytes.length);
      stableBytes.set(bytes);
      downloadLocalFile(stableBytes.buffer, format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.presentationml.presentation', safePptxDownloadName(meta.title, ext));
      toast({
        title: t('اكتمل التصدير المحلي', 'Local export complete'),
        description: format === 'pdf'
          ? t('تم إنشاء PDF مع التعليقات دون تعديل العرض الأصلي.', 'Annotated PDF created; the original presentation was not changed.')
          : t('تم إنشاء نسخة PPTX بالتعليقات دون تعديل العرض الأصلي.', 'Annotated PPTX copy created; the original presentation was not changed.'),
      });
    } catch (error) {
      toast({ title: t('تعذر التصدير', 'Export failed'), description: friendlyPptxError(error), variant: 'destructive' });
    } finally {
      setPptxExportBusy(null);
    }
  }, [docId, flush, highlightBehindInk, meta, pptxRenderer, t, toast]);

  const exportPdfAnnotations = useCallback(async (requestedPages: number[]) => {
    if (meta?.kind !== 'pdf' || !pdf) return;
    const pages = [...new Set(requestedPages)]
      .filter((number) => Number.isInteger(number) && number >= 1 && number <= pageCount)
      .sort((a, b) => a - b);
    if (!pages.length) return;
    setPdfAnnotationExportBusy(true);
    setPdfAnnotationExportProgress({ done: 0, total: pages.length });
    try {
      await flush();
      const { exportAnnotatedPdf } = await import('@/lib/pdf-annotation-export');
      const bytes = await exportAnnotatedPdf(
        pdf,
        pages,
        (number) => getAnnotations(annotationKeyFor('page', number)),
        (done, total) => setPdfAnnotationExportProgress({ done, total }),
        highlightBehindInk,
      );
      const buffer = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(buffer).set(bytes);
      downloadLocalFile(buffer, 'application/pdf', safePptxDownloadName(meta.title, 'annotated.pdf'));
      setPdfAnnotationExportOpen(false);
      toast({
        title: t('تم تصدير نسخة PDF', 'PDF copy exported'),
        description: t('حُفظت نسخة مستقلة بالتعليقات، وبقي الملف الأصلي وتعليقاته القابلة للتعديل كما هي.', 'A separate copy with annotations was saved; the original PDF and editable annotations remain unchanged.'),
      });
    } catch (error) {
      toast({
        title: t('تعذر تصدير PDF', 'PDF export failed'),
        description: error instanceof Error ? error.message : t('حدث خطأ غير متوقع', 'Unexpected error'),
        variant: 'destructive',
      });
    } finally {
      setPdfAnnotationExportBusy(false);
    }
  }, [docId, flush, highlightBehindInk, meta, pageCount, pdf, t, toast]);

  const exportMiniWhiteboardPdf = useCallback(async () => {
    if (meta?.kind !== 'pdf' || !pdf || miniWhiteboardExtensions.length === 0) return;
    setPdfAnnotationExportBusy(true);
    setPdfAnnotationExportProgress({ done: 0, total: pageCount });
    try {
      await flush();
      const { exportMiniWhiteboardPdf: exportCopy } = await import('@/lib/pdf-annotation-export');
      const bytes = await exportCopy(
        pdf,
        miniWhiteboardExtensions,
        (number) => getAnnotations(annotationKeyFor('page', number)),
        (extensionId) => getAnnotations(miniWhiteboardInkStorageKey(docId, extensionId)),
        (done, total) => setPdfAnnotationExportProgress({ done, total }),
        highlightBehindInk,
      );
      const buffer = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(buffer).set(bytes);
      downloadLocalFile(buffer, 'application/pdf', safePptxDownloadName(meta.title, 'mini-whiteboard.pdf'));
      toast({
        title: t('تم تصدير نسخة PDF بالمساحات', 'PDF copy with Mini Whiteboards exported'),
        description: t('تم إنشاء ملف مستقل؛ بقي ملف PDF الأصلي كما هو.', 'A separate file was created; the original PDF remains unchanged.'),
      });
    } catch (error) {
      toast({
        title: t('تعذر تصدير نسخة PDF', 'Could not export PDF copy'),
        description: error instanceof Error ? error.message : t('حدث خطأ غير متوقع', 'Unexpected error'),
        variant: 'destructive',
      });
    } finally {
      setPdfAnnotationExportBusy(false);
    }
  }, [annotationKeyFor, docId, flush, highlightBehindInk, meta, miniWhiteboardExtensions, pageCount, pdf, t, toast]);

  const exportWhiteboard = useCallback(async (format: WhiteboardExportFormat, selectedPages: number[]) => {
    if (!meta || layer !== 'board') return;
    const pagesToExport = [...new Set(selectedPages)]
      .filter((number) => Number.isInteger(number) && number >= 1 && number <= pageCount)
      .sort((a, b) => a - b);
    if (!pagesToExport.length) return;
    setWhiteboardExportBusy(true);
    try {
      await flush();
      const pages: WhiteboardExportPage[] = [];
      for (const boardPage of pagesToExport) {
        const pageInfo = whiteboardPages[boardPage - 1] ?? { width: NOTE_SIZE.w, height: NOTE_SIZE.h };
        const pageAppearance = resolveWhiteboardPageAppearance(defaultBoardAppearance, pageInfo);
        pages.push({
          boardPage,
          sourceWidth: pageInfo.width,
          sourceHeight: pageInfo.height,
          objects: await getAnnotations(annotationKeyFor('board', boardPage)),
          appearance: {
            ...pageAppearance,
            background: pageAppearance.background === 'dark'
              ? '#0b111b'
              : pageAppearance.background === 'custom' ? pageAppearance.customColor : '#ffffff',
          },
        });
      }
      const result = await createWhiteboardExport(pages, {
        orientation: whiteboardDisplay.orientation,
        paperSize: whiteboardDisplay.paperSize,
        customDimensions: whiteboardDisplay.customDimensions,
        template: whiteboardDisplay.template,
        splitAxis: whiteboardDisplay.splitAxis,
        splitRatio: whiteboardDisplay.splitRatio,
        background: whiteboardBackground === 'dark' ? '#0b111b' : whiteboardBackground === 'custom' ? whiteboardCustomColor : '#ffffff',
        lineSpacing: whiteboardLineSpacing,
        lineColor: whiteboardLineColor,
        lineOpacity: whiteboardLineOpacity,
      }, format, meta.title, highlightBehindInk);
      const buffer = new ArrayBuffer(result.bytes.byteLength);
      new Uint8Array(buffer).set(result.bytes);
      downloadLocalFile(buffer, result.mimeType, result.filename);
      setWhiteboardExportOpen(false);
      toast({ title: t('تم تصدير السبورة', 'Whiteboard exported') });
    } catch (error) {
      toast({
        title: t('تعذر تصدير السبورة', 'Whiteboard export failed'),
        description: error instanceof Error ? error.message : t('حدث خطأ غير متوقع', 'Unexpected error'),
        variant: 'destructive',
      });
    } finally {
      setWhiteboardExportBusy(false);
    }
  }, [
    defaultBoardAppearance, docId, flush, getAnnotations, highlightBehindInk, layer, meta, pageCount, t, toast,
    whiteboardPages, whiteboardDisplay.orientation, whiteboardDisplay.paperSize, whiteboardDisplay.customDimensions,
    whiteboardDisplay.splitAxis, whiteboardDisplay.splitRatio, whiteboardDisplay.template,
    whiteboardBackground, whiteboardCustomColor, whiteboardLineColor, whiteboardLineOpacity, whiteboardLineSpacing,
  ]);

  const deleteSelected = useCallback(() => {
    if (!sel.ids.length) return;
    const s = new Set(sel.ids);
    const current = cache.current.get(sel.key) ?? [];
    const next = restoreHandwritingSourcesForDeletedText(current, current.filter((object) => !s.has(object.id)));
    commit(sel.key, next);
    setSel({ key: '', ids: [] });
  }, [sel, commit]);

  const cancelTeacherSelection = useCallback(() => setTeacherSelectionMode(null), []);
  const onSelect = useCallback((k: string, ids: string[]) => {
    setSel((cur) => (ids.length ? { key: k, ids } : cur.key === k || !cur.ids.length ? { key: '', ids: [] } : cur));
  }, []);
  const updateSelectedWhiteboardImage = useCallback((patch: Partial<Pick<ImageObj, 'opacity' | 'placement'>>) => {
    if (layer !== 'board' || sel.ids.length !== 1 || sel.key !== annotationKeyFor('board', page)) return;
    const objects = cache.current.get(sel.key) ?? [];
    commit(sel.key, objects.map((object) =>
      object.type === 'image' && sel.ids.includes(object.id) ? { ...object, ...patch } : object,
    ));
  }, [annotationKeyFor, commit, layer, page, sel]);

  const currentKey = annotationKeyFor(layer, page);
  selectedAnnotationTargetRef.current = (target) => {
    if (!(target instanceof Element)) return false;
    const objectId = target.closest('[data-annotation-object-id]')?.getAttribute('data-annotation-object-id');
    const annotationKey = target.closest('[data-annotation-key]')?.getAttribute('data-annotation-key');
    return !!objectId && annotationKey === sel.key && sel.ids.includes(objectId);
  };

  /* ---------- note pages ---------- */
  const addNotePage = async () => {
    if (!meta || meta.kind !== 'note') return;
    const n = pageSettings.insertPage === 'after-current' ? Math.min(meta.pageCount + 1, page + 1) : meta.pageCount + 1;
    try {
      await flush();
      if (n <= meta.pageCount) {
        const moved: Array<{ layer: Layer; page: number; objects: AnnObj[] }> = [];
        const layersToShift: Layer[] = sharedWhiteboardId ? ['page'] : ['page', 'board'];
        for (const annotationLayer of layersToShift) {
          for (let oldPage = n; oldPage <= meta.pageCount; oldPage++) {
            moved.push({ layer: annotationLayer, page: oldPage, objects: await getAnnotations(annotationKeyFor(annotationLayer, oldPage)) });
          }
        }
        const final = new Map<string, AnnObj[]>();
        for (const item of moved) {
          final.set(annotationKeyFor(item.layer, item.page), []);
          final.set(annotationKeyFor(item.layer, item.page + 1), item.objects);
        }
        await saveAnnotationBatch(docId, [...final.entries()]);
        for (const key of final.keys()) cache.current.delete(key);
        undoStack.current = [];
        redoStack.current = [];
        setAnnTick((tick) => tick + 1);
      }
      await updateDoc(docId, { pageCount: n });
      setMeta({ ...meta, pageCount: n });
      navTarget.current = n - 1;
      navLock.current = performance.now() + 700;
      setPage(n);
      setSizes((s) => {
        if (!s) return s;
        const next = [...s];
        next.splice(n - 1, 0, NOTE_SIZE);
        return next;
      });
    } catch (e) {
      setSaveError((e as Error).message);
    }
  };

  const appendWhiteboardPages = useCallback((newPages: WhiteboardPageInfo[]) => {
    if (!newPages.length || hydratedWhiteboardScope !== whiteboardScopeId) return 0;
    const scopeId = whiteboardScopeId;
    const savedCount = whiteboardPages.length;
    const firstNewPage = savedCount + 1;
    setWhiteboardPageState((current) => {
      const base = current.scopeId === scopeId
        ? current.value
        : normalizeWhiteboardPageState(readJSON<unknown>(whiteboardPageStateKey(scopeId), null), 1, [], [], whiteboardFileDefaults);
      return {
        scopeId,
        value: { ...base, version: 1, pages: [...base.pages, ...newPages] },
      };
    });
    pendingBoardNavigation.current = firstNewPage;
    setPage(firstNewPage);
    setPageInput(String(firstNewPage));
    navigationPageRef.current = firstNewPage;
    return firstNewPage;
  }, [hydratedWhiteboardScope, navigationPageRef, whiteboardFileDefaults, whiteboardPages.length, whiteboardScopeId]);

  const addWhiteboardPages = useCallback((
    count: number,
    appearance: WhiteboardPageAppearance,
    saveAppearanceOverride: boolean,
  ) => {
    if (hydratedWhiteboardScope !== whiteboardScopeId) {
      toast({ title: t('السبورة ما زالت تُحمّل', 'The board is still loading'), variant: 'destructive' });
      return;
    }
    const safeCount = Math.max(1, Math.min(200, Math.floor(count)));
    const pageAppearance = normalizeWhiteboardPageAppearance(appearance);
    appendWhiteboardPages(Array.from({ length: safeCount }, () => ({
      width: NOTE_SIZE.w,
      height: NOTE_SIZE.h,
      ...(saveAppearanceOverride ? { appearance: pageAppearance } : {}),
    })));
  }, [appendWhiteboardPages, hydratedWhiteboardScope, t, toast, whiteboardScopeId]);

  const canAddNextWhiteboardPage = layer === 'board'
    && page >= 1
    && page <= whiteboardPages.length
    && hydratedWhiteboardScope === whiteboardScopeId;
  const [isAddingWhiteboardPage, setIsAddingWhiteboardPage] = useState(false);
  const boardPageInsertBusy = useRef(false);
  const addNextWhiteboardPage = useCallback(() => {
    if (!canAddNextWhiteboardPage || boardPageInsertBusy.current) return;
    const activePage = page;
    const insertAt = activePage + 1;
    const scopeId = whiteboardScopeId;
    const annotationOwnerId = sharedWhiteboardId ?? docId;
    boardPageInsertBusy.current = true;
    setIsAddingWhiteboardPage(true);
    void (async () => {
      try {
        await flush();
        if (pending.current.size) {
          throw new Error(t('تعذر حفظ تعليقات السبورة الحالية. أعد المحاولة بعد اكتمال الحفظ.', 'Could not save current board annotations. Retry after saving finishes.'));
        }
        await Promise.all([...loadingPromises.current.values()]);
        if (page !== activePage || hydratedWhiteboardScope !== scopeId) return;

        if (insertAt <= whiteboardPages.length) {
          const existingPages = (await listAnnotationPageNumbers(annotationOwnerId, 'board'))
            .filter((boardPage) => boardPage >= insertAt)
            .sort((a, b) => b - a);
          const shiftedAnnotations = await Promise.all(existingPages.map(async (boardPage) => ({
            boardPage,
            objects: await getAnnotations(annotationKeyFor('board', boardPage)),
          })));
          const updates = new Map<string, AnnObj[]>();
          for (const boardPage of existingPages) {
            updates.set(annotationKeyFor('board', boardPage), []);
          }
          for (const { boardPage, objects } of shiftedAnnotations) {
            updates.set(annotationKeyFor('board', boardPage + 1), objects);
          }
          updates.set(annotationKeyFor('board', insertAt), []);
          if (updates.size) await saveAnnotationBatch(annotationOwnerId, [...updates.entries()]);

          for (const key of updates.keys()) cache.current.delete(key);
          const shiftHistoryChange = (change: HistChange): HistChange => {
            const prefix = `${annotationOwnerId}::board::`;
            if (!change.key.startsWith(prefix)) return change;
            const boardPage = Number(change.key.slice(prefix.length));
            return Number.isInteger(boardPage) && boardPage >= insertAt
              ? { ...change, key: `${prefix}${boardPage + 1}` }
              : change;
          };
          const shiftHistoryEntry = (entry: HistEntry): HistEntry => ({
            ...shiftHistoryChange(entry),
            ...(entry.grouped ? { grouped: entry.grouped.map(shiftHistoryChange) } : {}),
          });
          undoStack.current = undoStack.current.map(shiftHistoryEntry);
          redoStack.current = redoStack.current.map(shiftHistoryEntry);
          setAnnTick((tick) => tick + 1);
        }

        const referenceDocuments = new Map((sharedWhiteboardId ? sharedWhiteboardDocuments ?? [] : [])
          .map((sharedDoc) => [sharedDoc.id, sharedDoc]));
        referenceDocuments.set(docId, {
          id: docId,
          pageCount: meta?.pageCount ?? referenceDocuments.get(docId)?.pageCount ?? 0,
        });
        const shiftedReferences = insertSharedBoardPageReferencesAfter(
          [...referenceDocuments.values()].map((sharedDoc) => {
            const scopeId = sharedWhiteboardId ? `${sharedWhiteboardId}:${sharedDoc.id}` : whiteboardScopeId;
            const references = scopeId === sourceReferenceScopeId && sourceReferencesState.docId === scopeId
              ? sourceReferencesState.value
              : readJSON<unknown>(boardPageReferencesKey(scopeId), {});
            return { documentId: sharedDoc.id, references, pdfPageCount: sharedDoc.pageCount };
          }),
          activePage,
        );
        for (const [sharedDocId, references] of Object.entries(shiftedReferences)) {
          const scopeId = sharedWhiteboardId ? `${sharedWhiteboardId}:${sharedDocId}` : whiteboardScopeId;
          writeJSON(boardPageReferencesKey(scopeId), references);
          window.dispatchEvent(new CustomEvent('aew:whiteboard-source-pages-updated', {
            detail: { scopeId, value: references },
          }));
        }
        const insertedPage: WhiteboardPageInfo = {
          width: currentBoardInfo?.width ?? NOTE_SIZE.w,
          height: currentBoardInfo?.height ?? NOTE_SIZE.h,
          appearance: normalizeWhiteboardPageAppearance(currentBoardAppearance),
        };
        setWhiteboardPageState((current) => {
          const base = current.scopeId === scopeId
            ? current.value
            : normalizeWhiteboardPageState(readJSON<unknown>(whiteboardPageStateKey(scopeId), null), 1, [], [], whiteboardFileDefaults);
          const pages = [...base.pages];
          pages.splice(Math.min(activePage, pages.length), 0, insertedPage);
          return { scopeId, value: { ...base, version: 1, pages } };
        });
        pendingBoardNavigation.current = insertAt;
        setPage(insertAt);
        setPageInput(String(insertAt));
        navigationPageRef.current = insertAt;
        setSel({ key: '', ids: [] });
        toast({ title: t('تمت إضافة صفحة بعد الصفحة الحالية', 'A page was added after the current page') });
      } catch (error) {
        const message = error instanceof Error ? error.message : t('حدث خطأ غير متوقع', 'Unexpected error');
        setSaveError(message);
        toast({ title: t('تعذرت إضافة الصفحة', 'Could not add the page'), description: message, variant: 'destructive' });
      } finally {
        boardPageInsertBusy.current = false;
        setIsAddingWhiteboardPage(false);
      }
    })();
  }, [
    annotationKeyFor, canAddNextWhiteboardPage, currentBoardAppearance, currentBoardInfo?.height, currentBoardInfo?.width,
    docId, flush, hydratedWhiteboardScope, meta?.pageCount, navigationPageRef, page, sharedWhiteboardId,
    sourceReferenceScopeId, sourceReferencesState, sharedWhiteboardDocuments, t, toast, whiteboardFileDefaults, whiteboardPages, whiteboardScopeId,
  ]);
  const boardAddPointer = useRef<{ pointerId: number; startX: number; startY: number; didSwipe: boolean } | null>(null);
  const suppressBoardAddClick = useRef(false);
  const boardAddWheelDelta = useRef(0);
  const boardAddWheelTimer = useRef<number | null>(null);
  const startBoardAddGesture = useCallback((event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!canAddNextWhiteboardPage || isAddingWhiteboardPage || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    boardAddPointer.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      didSwipe: false,
    };
  }, [canAddNextWhiteboardPage, isAddingWhiteboardPage]);
  const moveBoardAddGesture = useCallback((event: ReactPointerEvent<HTMLButtonElement>) => {
    const gesture = boardAddPointer.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    event.stopPropagation();
    if (gesture.startY - event.clientY >= 48 && Math.abs(gesture.startX - event.clientX) < 96) {
      gesture.didSwipe = true;
    }
  }, []);
  const finishBoardAddGesture = useCallback((event: ReactPointerEvent<HTMLButtonElement>) => {
    const gesture = boardAddPointer.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    event.stopPropagation();
    boardAddPointer.current = null;
    if (!gesture.didSwipe) return;
    suppressBoardAddClick.current = true;
    window.setTimeout(() => { suppressBoardAddClick.current = false; }, 0);
    addNextWhiteboardPage();
  }, [addNextWhiteboardPage]);
  const addPageFromBoardWheel = useCallback((event: React.WheelEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.deltaY >= 0 || !canAddNextWhiteboardPage) {
      boardAddWheelDelta.current = 0;
      if (boardAddWheelTimer.current != null) window.clearTimeout(boardAddWheelTimer.current);
      boardAddWheelTimer.current = null;
      return;
    }
    const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 600 : 1;
    boardAddWheelDelta.current = Math.min(160, boardAddWheelDelta.current + Math.abs(event.deltaY) * multiplier);
    if (boardAddWheelTimer.current != null) window.clearTimeout(boardAddWheelTimer.current);
    boardAddWheelTimer.current = window.setTimeout(() => {
      const shouldAddPage = boardAddWheelDelta.current >= 32;
      boardAddWheelDelta.current = 0;
      boardAddWheelTimer.current = null;
      if (shouldAddPage) addNextWhiteboardPage();
    }, 180);
  }, [addNextWhiteboardPage, canAddNextWhiteboardPage]);
  useEffect(() => () => {
    if (boardAddWheelTimer.current != null) window.clearTimeout(boardAddWheelTimer.current);
  }, []);

  const saveWhiteboardPhoto = useCallback(async (
    file: File,
    knownDimensions?: { width: number; height: number },
  ): Promise<WhiteboardPhotoAsset> => {
    const dimensions = knownDimensions ?? await imageFileDimensions(file);
    const id = uid();
    const blobKey = `aew:whiteboard-photo:${id}`;
    await putBlob(blobKey, file);
    return {
      id,
      name: file.name || t('صورة', 'Photo'),
      blobKey,
      width: dimensions.width,
      height: dimensions.height,
      createdAt: Date.now(),
    };
  }, [t]);

  const insertImageOnActivePage = useCallback(async (file: File, crop?: ImageCropInsets): Promise<boolean> => {
    setImageInsertBusy(true);
    try {
      const fileError = localImageFileError(file);
      if (fileError) {
        const english: Record<string, string> = {
          'اختر ملف صورة صالحًا.': 'Choose a valid image file.',
          'ملف الصورة فارغ أو غير صالح.': 'The image file is empty or invalid.',
          'حجم الصورة أكبر من 30 ميجابايت.': 'The image is larger than 30 MB.',
        };
        throw new Error(t(fileError, english[fileError] ?? fileError));
      }
      if (!meta) throw new Error(t('افتح صفحة قبل إدراج الصورة.', 'Open a page before inserting an image.'));

      const dimensions = await imageFileDimensions(file);
      const dimensionsError = localImageDimensionsError(dimensions);
      if (dimensionsError) {
        const english: Record<string, string> = {
          'تعذر قراءة أبعاد الصورة.': 'Could not read the image dimensions.',
          'أبعاد الصورة أكبر من الحد الآمن للإدراج.': 'The image dimensions exceed the safe insertion limit.',
        };
        throw new Error(t(dimensionsError, english[dimensionsError] ?? dimensionsError));
      }

      const asset = await saveWhiteboardPhoto(file, dimensions);
      const pageDimensions = layer === 'board'
        ? whiteboardPages[pageRef.current - 1] ?? { width: NOTE_SIZE.w, height: NOTE_SIZE.h }
        : {
            width: sizes?.[pageRef.current - 1]?.w ?? meta.pageWidth ?? NOTE_SIZE.w,
            height: sizes?.[pageRef.current - 1]?.h ?? meta.pageHeight ?? NOTE_SIZE.h,
          };
      const placement = fitImageToPage(dimensions, pageDimensions);
      const image: ImageObj = {
        id: uid(),
        type: 'image',
        color: '#13213a',
        src: '',
        assetId: asset.blobKey,
        ...placement,
        opacity: 1,
        placement: 'behind',
        lockAspectRatio: true,
        ...(crop ? { crop } : {}),
      };
      const key = annotationKeyFor(layer, pageRef.current);
      const current = await loadAnnotationRecord(key);
      commit(key, [...current, image]);
      setPrefs((currentPrefs) => ({ ...currentPrefs, tool: 'select' }));
      setSel({ key, ids: [image.id] });

      const photoLibrary = normalizeWhiteboardPhotoLibrary(readJSON<unknown>(whiteboardPhotoLibraryKey, []));
      writeJSON(whiteboardPhotoLibraryKey, [asset, ...photoLibrary.filter((photo) => photo.id !== asset.id)]);
      await flush();
      toast({
        title: t('تم إدراج الصورة في الصفحة الحالية', 'Image inserted on the current page'),
        description: t('أُضيفت كعنصر مستقل يمكنك تحريكه وتغيير حجمه، دون تعديل ملف PDF الأصلي.', 'The image is a separate movable and resizable annotation; the original document remains unchanged.'),
      });
      return true;
    } catch (error) {
      toast({
        title: t('تعذر إدراج الصورة', 'Could not insert the image'),
        description: error instanceof Error ? error.message : t('حدث خطأ غير متوقع.', 'An unexpected error occurred.'),
        variant: 'destructive',
      });
      return false;
    } finally {
      setImageInsertBusy(false);
    }
  }, [
    annotationKeyFor, commit, flush, layer, loadAnnotationRecord, meta, saveWhiteboardPhoto,
    setPrefs, setSel, sizes, t, toast, whiteboardPages,
  ]);

  const applyWhiteboardPhoto = useCallback(async (
    asset: WhiteboardPhotoAsset,
    options: { pages: number[]; opacity: number; placement: 'behind' | 'front' },
  ) => {
    const blob = await getBlob(asset.blobKey);
    if (!blob) throw new Error(t('الصورة غير موجودة في المكتبة المحلية.', 'The photo is missing from the local library.'));
    const targetPages = [...new Set(options.pages)]
      .filter((target) => Number.isInteger(target) && target >= 1 && target <= whiteboardPages.length);
    if (!targetPages.length) throw new Error(t('لم يتم اختيار صفحات صالحة.', 'No valid board pages were selected.'));
    let selectedImage: { key: string; id: string } | null = null;
    for (const targetPage of targetPages) {
      const sourceSize = whiteboardPages[targetPage - 1] ?? { width: NOTE_SIZE.w, height: NOTE_SIZE.h };
      const scale = Math.min(
        (sourceSize.width * 0.82) / Math.max(1, asset.width),
        (sourceSize.height * 0.82) / Math.max(1, asset.height),
      );
      const width = Math.max(1, asset.width * scale);
      const height = Math.max(1, asset.height * scale);
      const image: ImageObj = {
        id: uid(), type: 'image', color: '#13213a', src: '', assetId: asset.blobKey,
        x: (sourceSize.width - width) / 2, y: (sourceSize.height - height) / 2,
        width, height, opacity: Math.max(0.05, Math.min(1, options.opacity)),
        placement: options.placement, lockAspectRatio: true,
      };
      const key = annotationKeyFor('board', targetPage);
      const current = await loadAnnotationRecord(key);
      commit(key, [...current, image]);
      if (!selectedImage || targetPage === page) selectedImage = { key, id: image.id };
    }
    if (selectedImage) {
      setPrefs((current) => ({ ...current, tool: 'select' }));
      setSel({ key: selectedImage.key, ids: [selectedImage.id] });
    }
    await flush();
  }, [annotationKeyFor, commit, flush, loadAnnotationRecord, page, t, whiteboardPages]);

  useEffect(() => {
    const request = scientificInsertRequest;
    if (!request || request.targetDocumentId !== docId || request.targetPane !== pane
      || handledScientificInsert.current === `${request.documentId}:${request.targetPane}:${request.diagramId}`) return;
    if (!meta || !viewReady || hydratedWhiteboardScope !== whiteboardScopeId || !whiteboardPages.length) return;

    handledScientificInsert.current = `${request.documentId}:${request.targetPane}:${request.diagramId}`;
    void (async () => {
      try {
        const entry = listScientificDiagramEntries().find((candidate) => candidate.id === request.diagramId);
        if (!entry) throw new Error(t('الرسم لم يعد موجودًا في المكتبة العلمية.', 'This diagram is no longer in the scientific library.'));
        const blob = await getScientificDiagramBlob(entry, language);
        if (!blob) throw new Error(t('تعذر قراءة ملف الرسم من المكتبة المحلية.', 'Could not read the diagram from the local library.'));
        const imageFileError = localImageFileError({ type: blob.type, size: blob.size, name: 'scientific-diagram.svg' });
        if (imageFileError) throw new Error(imageFileError);
        const dimensions = await imageFileDimensions(blob);
        const dimensionsError = localImageDimensionsError(dimensions);
        if (dimensionsError) throw new Error(dimensionsError);

        const targetPageCount = layer === 'board'
          ? whiteboardPages.length
          : Math.max(1, meta.pageCount ?? sizes?.length ?? 1);
        const targetPage = Math.max(1, Math.min(
          targetPageCount,
          layer === 'board' ? layerViewsRef.current.board?.page ?? page : page,
        ));

        const assetId = `aew:scientific-library-insert:${uid()}`;
        await putBlob(assetId, blob);
        try {
          const pageSize = layer === 'board'
            ? whiteboardPages[targetPage - 1] ?? { width: NOTE_SIZE.w, height: NOTE_SIZE.h }
            : {
                width: sizes?.[targetPage - 1]?.w ?? meta.pageWidth ?? NOTE_SIZE.w,
                height: sizes?.[targetPage - 1]?.h ?? meta.pageHeight ?? NOTE_SIZE.h,
              };
          const placement = fitImageToPage(dimensions, pageSize, 0.82);
          const image: ImageObj = {
            id: uid(),
            type: 'image',
            color: '#13213a',
            src: '',
            assetId,
            ...placement,
            opacity: 1,
            placement: 'behind',
            lockAspectRatio: true,
          };
          const key = annotationKeyFor(layer, targetPage);
          const current = await loadAnnotationRecord(key);
          commit(key, [...current, image]);
          setPrefs((currentPrefs) => ({ ...currentPrefs, tool: 'select' }));
          setSel({ key, ids: [image.id] });
          await flush();
        } catch (error) {
          await deleteBlob(assetId).catch(() => undefined);
          throw error;
        }

        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete(SCIENTIFIC_DIAGRAM_INSERT_PARAM);
        cleanUrl.searchParams.delete('insertTargetPane');
        cleanUrl.searchParams.delete('insertTargetDocument');
        window.history.replaceState(window.history.state, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
        toast({
          title: layer === 'board'
            ? t('تمت إضافة الرسم إلى السبورة الحالية', 'Diagram added to the current whiteboard')
            : t('تمت إضافة الرسم إلى الصفحة الحالية', 'Diagram added to the current page'),
          description: t('أُضيفت نسخة مستقلة قابلة للتحريك وتغيير الحجم، مع بقاء الرسم الأصلي في المكتبة.', 'A separate movable and resizable copy was added; the library original remains unchanged.'),
        });
      } catch (error) {
        toast({
          title: t('تعذر إضافة الرسم إلى السبورة', 'Could not add the diagram to the whiteboard'),
          description: error instanceof Error ? error.message : t('حدث خطأ غير متوقع.', 'An unexpected error occurred.'),
          variant: 'destructive',
        });
      }
    })();
  }, [
    annotationKeyFor, commit, docId, flush, hydratedWhiteboardScope, language, layer, loadAnnotationRecord, pane,
    meta, page, scientificInsertRequest, setPrefs, setSel, sizes, t, toast, viewReady, whiteboardPages, whiteboardScopeId,
  ]);

  const importPdfPagesToWhiteboard = useCallback(async (requestedPages: number[]) => {
    if (!pdf || meta?.kind !== 'pdf' || hydratedWhiteboardScope !== whiteboardScopeId) {
      throw new Error(t('افتح ملف PDF وانتظر اكتمال تحميله أولًا.', 'Open a PDF and wait for it to finish loading first.'));
    }
    const pdfPages = [...new Set(requestedPages)]
      .filter((sourcePage) => Number.isInteger(sourcePage) && sourcePage >= 1 && sourcePage <= pdf.numPages)
      .sort((a, b) => a - b);
    if (!pdfPages.length) throw new Error(t('لم يتم اختيار صفحات PDF صالحة.', 'No valid PDF pages were selected.'));

    const created: Array<{ blobKey: string; sourcePage: number; width: number; height: number }> = [];
    setWhiteboardPdfImportProgress({ done: 0, total: pdfPages.length });
    try {
      for (let index = 0; index < pdfPages.length; index++) {
        const sourcePage = pdfPages[index];
        const raster = await rasterizePdfPage(pdf, sourcePage);
        const blobKey = `aew:whiteboard-pdf:${uid()}`;
        await putBlob(blobKey, raster.blob);
        created.push({ blobKey, sourcePage, width: raster.width, height: raster.height });
        setWhiteboardPdfImportProgress({ done: index + 1, total: pdfPages.length });
      }
      const firstPage = appendWhiteboardPages(created.map((item) => ({ width: item.width, height: item.height })));
      if (!firstPage) throw new Error(t('تعذر إضافة صفحات جديدة إلى السبورة.', 'Could not add pages to the board.'));
      for (let index = 0; index < created.length; index++) {
        const item = created[index];
        const boardPage = firstPage + index;
        const image: ImageObj = {
          id: uid(), type: 'image', color: '#13213a', src: '', assetId: item.blobKey,
          x: 0, y: 0, width: item.width, height: item.height, opacity: 1, placement: 'behind',
          lockAspectRatio: true,
        };
        commit(annotationKeyFor('board', boardPage), [image]);
        updateBoardSourceReference(boardPage, item.sourcePage);
      }
      await flush();
      toast({
        title: t('تمت إضافة صفحات PDF إلى السبورة', 'PDF pages added to the board'),
        description: t(`أُضيفت ${created.length} صفحة كصور محلية مستقلة دون تعديل الملف الأصلي.`, `${created.length} pages were copied locally; the original file was not changed.`),
      });
    } catch (error) {
      await Promise.all(created.map((item) => deleteBlob(item.blobKey).catch(() => undefined)));
      throw error;
    } finally {
      setWhiteboardPdfImportProgress(null);
    }
  }, [appendWhiteboardPages, annotationKeyFor, commit, flush, hydratedWhiteboardScope, meta?.kind, pdf, t, toast, updateBoardSourceReference, whiteboardScopeId]);

  useEffect(() => {
    const target = pendingBoardNavigation.current;
    if (layer !== 'board' || target == null || target > pageCount || !layout) return;
    pendingBoardNavigation.current = null;
    goPage(target);
  }, [goPage, layer, layout, pageCount]);

  /* ---------- tool props ---------- */
  const isShape = SHAPE_TOOLS.includes(prefs.tool);
  const isInkTool = prefs.tool === 'pen' || prefs.tool === 'pencil';
  const highlightVariant = drawingToolSettings.profiles.highlight.highlightVariant;
  const highlightMarkerMode = prefs.tool === 'highlight' && highlightVariant === 'marker';
  const storedBrushStudioPreset = getBrushStudioPreset(prefs.brushPresetId);
  const brushPresetMatchesCurrentTool = storedBrushStudioPreset
    && (prefs.tool === 'pencil' ? storedBrushStudioPreset.family === 'pencil'
      : prefs.tool === 'pen' ? ['pen', 'brush', 'arabic'].includes(storedBrushStudioPreset.family)
        : prefs.tool === 'highlight' && highlightMarkerMode ? storedBrushStudioPreset.family === 'marker' : false);
  const activeBrushPresetId = brushPresetMatchesCurrentTool ? storedBrushStudioPreset.id : null;
  const drawingProfileId: DrawingProfileId = prefs.tool === 'highlight'
    ? highlightMarkerMode ? 'marker' : 'highlight'
    : prefs.brush;
  const drawingProfile = useMemo(() => highlightMarkerMode
    ? { ...drawingToolSettings.profiles.marker, highlightVariant: 'marker' as const }
    : drawingToolSettings.profiles[drawingProfileId], [highlightMarkerMode, drawingToolSettings, drawingProfileId]);
  const activeColor = isShape ? shapeToolStyle(shapeToolSettings, prefs.tool as ShapeTool).color
    : prefs.tool === 'text' ? prefs.toolColors.text
      : (isInkTool || prefs.tool === 'highlight') ? drawingProfile.color : prefs.ink;
  const widths = (isInkTool || prefs.tool === 'highlight') ? drawingProfile.quickWidths
    : prefs.tool === 'text' ? SIZE_LEVELS.text
      : isShape ? SIZE_LEVELS.shape
        : prefs.tool === 'eraser' ? [6, 12, 20, 32]
          : BRUSH_WIDTHS[prefs.brush];
  const preciseWidth = (isInkTool || prefs.tool === 'highlight') ? drawingProfile.width
    : prefs.tool === 'eraser' ? prefs.toolSizes.eraser
      : isShape ? shapeToolStyle(shapeToolSettings, prefs.tool as ShapeTool).width
        : prefs.tool === 'text' ? prefs.toolSizes.text
          : BRUSH_WIDTHS[prefs.brush][prefs.level];
  const activeQuickLevel = (isInkTool || prefs.tool === 'highlight') ? drawingProfile.activeQuickWidth
    : nearestQuickSizeIndex(preciseWidth, widths, prefs.level);
  const [widthMin, widthMax] = prefs.tool === 'highlight' ? drawingProfileId === 'marker' ? [1, 48] : [1, 80]
    : prefs.tool === 'eraser' ? [2, 128]
      : prefs.tool === 'text' ? [6, 96]
        : isShape ? [0.25, 24]
          : prefs.brush === 'marker' ? [1, 48] : [0.3, 24];
  const strokeWidth = preciseWidth;
  const textSize = prefs.toolSizes.text;
  const palette = prefs.tool === 'highlight' && !highlightMarkerMode
    ? drawingToolSettings.palettes.highlight
    : drawingToolSettings.palettes.ink;
  const updateActiveColorPalette = (colors: string[]) => setDrawingToolSettings((current) => ({
    ...current,
    palettes: {
      ...current.palettes,
      [prefs.tool === 'highlight' && !highlightMarkerMode ? 'highlight' : 'ink']: colors,
    },
  }));
  const stabilizerRank = { low: 0, medium: 1, high: 2 } as const;
  const profileStabilizer = drawingProfile.stabilization >= 60 ? 'high' : drawingProfile.stabilization >= 25 ? 'medium' : 'low';
  const effectivePenSettings: PenSettings = useMemo(() => ({
    ...penSettings,
    smoothing: Math.min(100, penSettings.smoothing + drawingProfile.smoothing),
    stabilizer: stabilizerRank[profileStabilizer] > stabilizerRank[penSettings.stabilizer] ? profileStabilizer : penSettings.stabilizer,
  }), [penSettings, drawingProfile, profileStabilizer]);
  const updateActivePenPreset = (patch: Partial<PenPreset>) => setPenPresets((current) => current.map((preset, index) =>
    index === activePenPreset && preset.brush === prefs.brush ? { ...preset, ...patch } : preset));
  const updateDrawingProfile = (id: DrawingProfileId, patch: Partial<DrawingToolProfile>) => {
    setDrawingToolSettings((current) => ({
      ...current,
      profiles: { ...current.profiles, [id]: { ...current.profiles[id], ...patch } },
    }));
    if (patch.color !== undefined) {
      if (id === 'highlight') setPrefs((current) => ({
        ...current, hl: patch.color!, toolColors: { ...current.toolColors, highlight: patch.color! },
      }));
      else if ((prefs.tool === 'pen' || prefs.tool === 'pencil') && prefs.brush === id) setPrefs((current) => ({ ...current, ink: patch.color! }));
      if (id !== 'highlight' && prefs.tool === 'pen' && prefs.brush === id) updateActivePenPreset({ color: patch.color });
    }
    if (id === 'highlight' && prefs.tool === 'highlight' && patch.opacity !== undefined) {
      setPrefs((current) => ({ ...current, highlightOpacity: patch.opacity! }));
    }
  };
  const updateActiveDrawingProfile = (patch: Partial<DrawingToolProfile>) => updateDrawingProfile(drawingProfileId, patch);

  const setTool = useCallback((tool: Tool, temporarySelection = false) => {
    setPersistentSelectionMode(tool === 'select' && !temporarySelection);
    if (tool !== 'select' || !temporarySelection) setTemporarySelectionReturnStyle(null);
    setZoomPickMode(null);
    const shouldExitPresenter = presenterOwnsActiveInput
      || (!androidSourceScopedPresenter && remote.presenter.visible);
    if (tool === 'select') {
      if (shouldExitPresenter) stopPresenter();
    } else if (inputMode !== 'write' || shouldExitPresenter) {
      switchInputMode('write');
    }
    if (prefs.tool !== tool) {
      toolSelectionPairRef.current = selectToolPair(toolSelectionPairRef.current, tool);
      if (androidAutoInputRouting) {
        androidToolSelectionPairsRef.current[activeAndroidInputSourceRef.current] = {
          ...toolSelectionPairRef.current,
        };
      }
      observedToolRef.current = tool;
    }
    setPrefs((p) => {
      const { brush, lastPenBrush, lastPencilBrush } = resolveBrushForToolSelection(
        tool, p.brush, p.lastPenBrush, p.lastPencilBrush,
      );
      const presetSelection = resolveBrushStudioPresetForToolSelection(
        tool,
        drawingToolSettings.profiles.highlight.highlightVariant,
        p.brushPresetId,
        {
          lastPenBrushPresetId: p.lastPenBrushPresetId,
          lastPencilBrushPresetId: p.lastPencilBrushPresetId,
          lastMarkerBrushPresetId: p.lastMarkerBrushPresetId,
        },
      );
      return {
        ...p, tool, brush, lastPenBrush, lastPencilBrush, ...presetSelection,
        ...(SHAPE_TOOLS.includes(tool) ? { shape: tool as ShapeTool } : {}),
      };
    });
    if (tool !== 'select') setSel({ key: '', ids: [] });
  }, [
    androidAutoInputRouting, androidSourceScopedPresenter, inputMode, presenterOwnsActiveInput,
    drawingToolSettings.profiles.highlight.highlightVariant,
    prefs.tool, remote.presenter.visible, stopPresenter, switchInputMode,
  ]);
  const setAnnotationTool = useCallback(
    (tool: Tool) => setTool(tool, tool === 'select'),
    [setTool],
  );
  tactGestureActionRef.current = (action, temporary = false, source) => {
    if (!shortcutOwner) return;
    if (androidAutoInputRouting && source && source !== activeAndroidInputSourceRef.current) {
      if ((source === 'stylus' && androidFingerOnlyEnabled) || temporary) return;
      if (temporaryTactToolRef.current?.source) return;
      activateAndroidInputSource(source, true);
      if (source !== activeAndroidInputSourceRef.current) return;
      tactGestureActionRef.current(action, temporary, source);
      return;
    }
    if (androidAutoInputRouting && source === 'finger'
      && !androidFingerWritingEnabled && !androidFingerOnlyEnabled) return;
    if (temporary) {
      const originalTool = prefs.tool;
      const originalShape = prefs.shape;
      const pairBeforeTemporaryOverride = { ...toolSelectionPairRef.current };
      temporaryTactToolRef.current = {
        tool: originalTool,
        shape: originalShape,
        pair: pairBeforeTemporaryOverride,
        source: androidAutoInputRouting ? source : undefined,
      };
      const alternateTool: Tool = action === 'eraser'
        ? 'eraser'
        : action === 'togglePenEraser'
          ? (prefs.tool === 'eraser' ? 'pen' : 'eraser')
          : action === 'togglePreviousTool'
            ? toggleLastSelectedTool(prefs.tool, toolSelectionPairRef.current.previous).tool
            : prefs.tool;
      setPrefs((current) => ({
        ...current,
        tool: alternateTool,
        ...(SHAPE_TOOLS.includes(alternateTool) ? { shape: alternateTool as ShapeTool } : {}),
      }));
      return () => {
        const temporaryOverride = temporaryTactToolRef.current;
        temporaryTactToolRef.current = null;
        observedToolRef.current = originalTool;
        setPrefs((current) => ({ ...current, tool: originalTool, shape: originalShape }));
        toolSelectionPairRef.current = temporaryOverride?.pair ?? pairBeforeTemporaryOverride;
        const restoredSource = temporaryOverride?.source;
        if (androidAutoInputRouting && restoredSource) {
          androidToolSelectionPairsRef.current[restoredSource] = { ...toolSelectionPairRef.current };
        }
      };
    }
    switch (action) {
      case 'toggleMode': switchInputMode(inputMode === 'write' ? 'scroll' : 'write'); break;
      case 'eraser': setTool('eraser'); break;
      case 'togglePenEraser': setTool(prefs.tool === 'eraser' ? 'pen' : 'eraser'); break;
      case 'togglePreviousTool': {
        const next = toggleToolPair(toolSelectionPairRef.current);
        if (next.current !== prefs.tool) setTool(next.current);
        break;
      }
      case 'undo': undo(); break;
      case 'redo': redo(); break;
      case 'fitPage': applyFitMode('page'); break;
      case 'fitWidth': applyFitMode('width'); break;
      case 'previousPage': goPage(page - 1); break;
      case 'nextPage': goPage(page + 1); break;
      case 'toggleLayer': switchLayer(layer === 'page' ? 'board' : 'page'); break;
      case 'calculator': calc.toggle(); break;
    }
    return undefined;
  };
  const updateGeometryTools = useCallback((next: GeometryToolState | null) => {
    const shouldExitPresenter = presenterOwnsActiveInput
      || (!androidSourceScopedPresenter && remote.presenter.visible);
    if (next?.tool && (inputMode !== 'write' || shouldExitPresenter)) switchInputMode('write');
    setGeometryTools(next);
  }, [androidSourceScopedPresenter, inputMode, presenterOwnsActiveInput, remote.presenter.visible, switchInputMode]);
  const pickColor = (c: string) => {
    if (presenterOwnsActiveInput) { remote.setPresenter({ color: c, laserDotColor: c }); return; }
    if (sel.ids.length) {
      const s = new Set(sel.ids);
      commit(sel.key, (cache.current.get(sel.key) ?? []).map((o) => (s.has(o.id) ? { ...o, color: c } : o)));
    }
    setPrefs((p) => p.tool === 'highlight' && !highlightMarkerMode
      ? { ...p, hl: c, toolColors: { ...p.toolColors, highlight: c } }
      : p.tool === 'highlight' && highlightMarkerMode
        ? p
      : SHAPE_TOOLS.includes(p.tool)
        ? { ...p, ink: c, toolColors: { ...p.toolColors, shape: c } }
        : p.tool === 'text'
          ? { ...p, ink: c, toolColors: { ...p.toolColors, text: c } }
          : { ...p, ink: c });
    if (SHAPE_TOOLS.includes(prefs.tool)) updateShapeToolStyle(prefs.tool as ShapeTool, { color: c });
    if (isInkTool || prefs.tool === 'highlight') updateActiveDrawingProfile({ color: c });
    if (prefs.tool === 'pen') updateActivePenPreset({ color: c });
  };
  const pickQuickColor = (c: string, opacity?: number) => {
    if (presenterOn) { remote.setPresenter({ color: c, laserDotColor: c }); return; }
    setPrefs((p) => p.tool === 'highlight' && !highlightMarkerMode
      ? { ...p, hl: c, toolColors: { ...p.toolColors, highlight: c } }
      : p.tool === 'highlight' && highlightMarkerMode
        ? p
      : SHAPE_TOOLS.includes(p.tool)
        ? { ...p, ink: c, toolColors: { ...p.toolColors, shape: c } }
        : p.tool === 'text'
          ? { ...p, ink: c, toolColors: { ...p.toolColors, text: c }, textOpacity: opacity ?? 100 }
          : { ...p, ink: c });
    if (SHAPE_TOOLS.includes(prefs.tool)) updateShapeToolStyle(prefs.tool as ShapeTool, { color: c });
    if (isInkTool || prefs.tool === 'highlight') {
      updateActiveDrawingProfile({ color: c, ...(opacity === undefined ? {} : { opacity }) });
    } else if (SHAPE_TOOLS.includes(prefs.tool)) {
      setPrefs((current) => ({ ...current, shapeOpacity: opacity ?? drawingProfile.opacity }));
    }
    if (prefs.tool === 'pen') updateActivePenPreset({ color: c });
  };
  const pickPenColor = (c: string) => {
    setPrefs((current) => ({ ...current, ink: c }));
    updateActiveDrawingProfile({ color: c });
    updateActivePenPreset({ color: c });
  };
  const pickQuickSize = (index: number) => {
    const slot = Math.max(0, Math.min(2, Math.floor(index))) as 0 | 1 | 2;
    const size = drawingProfile.quickWidths[slot];
    updateActiveDrawingProfile({ activeQuickWidth: slot, width: size });
    if (sel.ids.length) {
      const selected = new Set(sel.ids);
      commit(sel.key, (cache.current.get(sel.key) ?? []).map((object) =>
        selected.has(object.id)
          && ((prefs.tool === 'highlight' && (object.type === 'highlight'
            || (highlightMarkerMode && object.type === 'pen' && object.brush === 'marker')))
            || (isInkTool && object.type === 'pen' && (object.brush ?? 'pen') === prefs.brush))
          ? { ...object, width: size }
          : object));
    }
    const level = prefs.tool === 'highlight' && drawingProfileId !== 'marker'
      ? SIZE_LEVELS.highlight.reduce((best, value, i, list) => Math.abs(value - size) < Math.abs(list[best]! - size) ? i : best, 0)
      : BRUSH_WIDTHS[prefs.tool === 'highlight' ? 'marker' : prefs.brush].reduce((best, value, i, list) => Math.abs(value - size) < Math.abs(list[best]! - size) ? i : best, 0);
    setPrefs((current) => ({
      ...current, level,
      ...(current.tool === 'highlight' && drawingProfileId !== 'marker' ? { toolSizes: { ...current.toolSizes, highlight: size } } : {}),
    }));
    if (prefs.tool === 'pen') updateActivePenPreset({ width: size, level });
  };
  const pickLevel = (lv: number) => {
    if (isInkTool || prefs.tool === 'highlight') {
      pickQuickSize(lv);
      return;
    }
    if (sel.ids.length) {
      const s = new Set(sel.ids);
      commit(sel.key, (cache.current.get(sel.key) ?? []).map((o) => {
        if (!s.has(o.id)) return o;
        if (o.type === 'text') return { ...o, size: SIZE_LEVELS.text[lv] };
        if (o.type === 'highlight') return { ...o, width: SIZE_LEVELS.highlight[lv] };
        if (o.type === 'pen') return { ...o, width: BRUSH_WIDTHS[o.brush ?? 'pen'][lv] };
        return { ...o, width: SIZE_LEVELS.shape[lv] };
      }));
    }
    setPrefs((p) => {
      const toolSizes = { ...p.toolSizes };
      if (p.tool === 'highlight' && drawingProfileId !== 'marker') toolSizes.highlight = SIZE_LEVELS.highlight[lv]!;
      else if (p.tool === 'eraser') toolSizes.eraser = [6, 12, 20, 32][lv]!;
      else if (SHAPE_TOOLS.includes(p.tool)) toolSizes.shape = SIZE_LEVELS.shape[lv]!;
      else if (p.tool === 'text') toolSizes.text = SIZE_LEVELS.text[lv]!;
      return { ...p, level: lv, toolSizes };
    });
    if (SHAPE_TOOLS.includes(prefs.tool)) {
      updateShapeToolStyle(prefs.tool as ShapeTool, { width: SIZE_LEVELS.shape[lv]! });
    }
  };
  const pickPreciseWidth = (rawWidth: number) => {
    const nextWidth = Math.round(Math.max(widthMin, Math.min(widthMax, rawWidth)) * 10) / 10;
    if (sel.ids.length && (isInkTool || prefs.tool === 'highlight' || isShape || prefs.tool === 'text')) {
      const selected = new Set(sel.ids);
      commit(sel.key, (cache.current.get(sel.key) ?? []).map((object) => {
        if (!selected.has(object.id)) return object;
        if (isInkTool && object.type === 'pen') return { ...object, width: nextWidth };
        if (prefs.tool === 'highlight' && (object.type === 'highlight'
          || (highlightMarkerMode && object.type === 'pen' && object.brush === 'marker'))) return { ...object, width: nextWidth };
        if (isShape && ['line', 'arrow', 'rect', 'ellipse', 'polyline'].includes(object.type)) return { ...object, width: nextWidth };
        if (prefs.tool === 'text' && object.type === 'text') return { ...object, size: nextWidth };
        return object;
      }));
    }
    if (isInkTool || prefs.tool === 'highlight') {
      const quickWidths = replaceQuickWidthSlot(drawingProfile.quickWidths, drawingProfile.activeQuickWidth, nextWidth);
      const levelValues = prefs.tool === 'highlight' && drawingProfileId !== 'marker'
        ? SIZE_LEVELS.highlight
        : BRUSH_WIDTHS[prefs.tool === 'highlight' ? 'marker' : prefs.brush];
      const level = levelValues.reduce((best, value, index, list) =>
        Math.abs(value - nextWidth) < Math.abs(list[best]! - nextWidth) ? index : best, 0);
      updateActiveDrawingProfile({ width: nextWidth, quickWidths });
      setPrefs((current) => ({
        ...current, level,
        ...(current.tool === 'highlight' && drawingProfileId !== 'marker' ? { toolSizes: { ...current.toolSizes, highlight: nextWidth } } : {}),
      }));
      if (prefs.tool === 'pen') updateActivePenPreset({ width: nextWidth, level });
      return;
    }
    const sizeLevels = prefs.tool === 'eraser' ? [6, 12, 20, 32]
        : prefs.tool === 'text' ? SIZE_LEVELS.text
          : SIZE_LEVELS.shape;
    const level = sizeLevels.reduce((best, width, index, list) =>
      Math.abs(width - nextWidth) < Math.abs(list[best]! - nextWidth) ? index : best, 0);
    setPrefs((current) => ({
      ...current,
      level,
      toolSizes: {
        ...current.toolSizes,
        ...(current.tool === 'highlight' ? { highlight: nextWidth }
          : current.tool === 'eraser' ? { eraser: nextWidth }
            : current.tool === 'text' ? { text: nextWidth }
              : { shape: nextWidth }),
      },
    }));
    if (SHAPE_TOOLS.includes(prefs.tool)) updateShapeToolStyle(prefs.tool as ShapeTool, { width: nextWidth });
  };
  const pickProfileQuickSize = (id: DrawingProfileId, index: number) => {
    if (((prefs.tool === 'pen' || prefs.tool === 'pencil') && id === prefs.brush) || (prefs.tool === 'highlight' && id === drawingProfileId)) {
      pickQuickSize(index);
      return;
    }
    const profile = drawingToolSettings.profiles[id];
    const slot = Math.max(0, Math.min(2, Math.floor(index))) as 0 | 1 | 2;
    updateDrawingProfile(id, { activeQuickWidth: slot, width: profile.quickWidths[slot] });
  };
  const pickProfilePreciseWidth = (id: DrawingProfileId, rawWidth: number) => {
    const profile = drawingToolSettings.profiles[id];
    const [min, max] = id === 'highlight' ? [1, 80] : id === 'marker' ? [1, 48] : [0.3, 24];
    const nextWidth = Math.round(Math.max(min, Math.min(max, rawWidth)) * 10) / 10;
    if (((prefs.tool === 'pen' || prefs.tool === 'pencil') && id === prefs.brush) || (prefs.tool === 'highlight' && id === drawingProfileId)) {
      pickPreciseWidth(nextWidth);
      return;
    }
    const quickWidths = replaceQuickWidthSlot(profile.quickWidths, profile.activeQuickWidth, nextWidth);
    updateDrawingProfile(id, { width: nextWidth, quickWidths });
  };
  const pickBrush = (b: Brush) => {
    if (presenterOwnsActiveInput || (!androidSourceScopedPresenter && remote.presenter.visible)) switchInputMode('write');
    const profile = drawingToolSettings.profiles[b];
    const level = BRUSH_WIDTHS[b].reduce((best, width, index, list) =>
      Math.abs(width - profile.width) < Math.abs(list[best]! - profile.width) ? index : best, 0);
    setPrefs((p) => ({
      ...p, brush: b, tool: drawingToolForBrush(b), ink: profile.color, level, brushPresetId: null,
      lastPenBrush: PEN_BRUSHES.includes(b as (typeof PEN_BRUSHES)[number]) ? b : p.lastPenBrush,
      lastPencilBrush: PENCIL_BRUSHES.includes(b as (typeof PENCIL_BRUSHES)[number]) ? b : p.lastPencilBrush,
      lastPenBrushPresetId: PEN_BRUSHES.includes(b as (typeof PEN_BRUSHES)[number]) ? null : p.lastPenBrushPresetId,
      lastPencilBrushPresetId: PENCIL_BRUSHES.includes(b as (typeof PENCIL_BRUSHES)[number]) ? null : p.lastPencilBrushPresetId,
    }));
  };
  const openBrushStudio = (family: BrushStudioFamily | 'all') => {
    setBrushStudioFamilyFilter(family);
    const current = getBrushStudioPreset(prefs.brushPresetId);
    const matches = current && (family === 'all' || current.family === family);
    setBrushStudioSelectionId(matches ? current.id : BRUSH_STUDIO_PRESETS.find((preset) => family === 'all' || preset.family === family)?.id ?? null);
    setBrushStudioOpen(true);
  };
  const changeBrushStudioFamily = (family: BrushStudioFamily | 'all') => {
    setBrushStudioFamilyFilter(family);
    const current = getBrushStudioPreset(brushStudioSelectionId);
    if (current && (family === 'all' || current.family === family)) return;
    setBrushStudioSelectionId(BRUSH_STUDIO_PRESETS.find((preset) => family === 'all' || preset.family === family)?.id ?? null);
  };
  const useBrushStudioPreset = (preset: BrushStudioPreset) => {
    if (preset.existingEquivalent) {
      if (preset.existingEquivalent === 'marker') {
        setTool('highlight');
        updateDrawingProfile('highlight', { highlightVariant: 'marker' });
        setPrefs((current) => ({
          ...current, tool: 'highlight', brushPresetId: null, lastMarkerBrushPresetId: null,
        }));
        setSel({ key: '', ids: [] });
      } else {
        pickBrush(preset.existingEquivalent);
      }
      return;
    }
    const tool: Tool = preset.family === 'pencil' ? 'pencil' : preset.family === 'marker' ? 'highlight' : 'pen';
    const brush: Brush = preset.baseBrush;
    setTool(tool);
    setPrefs((current) => ({
      ...current, tool, brush, brushPresetId: preset.id,
      lastPenBrush: tool === 'pen' && PEN_BRUSHES.includes(brush as (typeof PEN_BRUSHES)[number]) ? brush : current.lastPenBrush,
      lastPencilBrush: tool === 'pencil' && PENCIL_BRUSHES.includes(brush as (typeof PENCIL_BRUSHES)[number]) ? brush : current.lastPencilBrush,
      lastPenBrushPresetId: tool === 'pen' ? preset.id : current.lastPenBrushPresetId,
      lastPencilBrushPresetId: tool === 'pencil' ? preset.id : current.lastPencilBrushPresetId,
      lastMarkerBrushPresetId: tool === 'highlight' ? preset.id : current.lastMarkerBrushPresetId,
    }));
    if (preset.family === 'marker') updateDrawingProfile('highlight', { highlightVariant: 'marker' });
    setSel({ key: '', ids: [] });
  };
  const addBrushStudio = (preset: BrushStudioPreset) => setBrushStudioState((current) =>
    normalizeBrushStudioState(addBrushStudioPreset(current, preset.id)));
  const removeBrushStudio = (preset: BrushStudioPreset) => setBrushStudioState((current) =>
    normalizeBrushStudioState(removeBrushStudioPreset(current, preset.id)));
  const hideBrushStudio = (preset: BrushStudioPreset, hidden: boolean) => setBrushStudioState((current) =>
    normalizeBrushStudioState(hideBrushStudioPreset(current, preset.id, hidden)));
  const moveBrushStudio = (preset: BrushStudioPreset, direction: -1 | 1) => setBrushStudioState((current) =>
    normalizeBrushStudioState(moveBrushStudioPreset(current, preset.id, direction)));
  const choosePenPreset = (index: number) => {
    const preset = penPresets[index];
    if (!preset) return;
    if (presenterOwnsActiveInput || (!androidSourceScopedPresenter && remote.presenter.visible)) switchInputMode('write');
    const profile = drawingToolSettings.profiles[preset.brush];
    const quickSlot = closestQuickWidth(preset.width ?? BRUSH_WIDTHS[preset.brush][preset.level]!, profile.quickWidths);
    const width = preset.width ?? BRUSH_WIDTHS[preset.brush][preset.level]!;
    const quickWidths = replaceQuickWidthSlot(profile.quickWidths, quickSlot, width);
    setDrawingToolSettings((current) => ({
      ...current,
      profiles: {
        ...current.profiles,
        [preset.brush]: { ...current.profiles[preset.brush], color: preset.color, width, quickWidths, activeQuickWidth: quickSlot },
      },
    }));
    setActivePenPreset(index);
    setPrefs((p) => ({
      ...p, tool: drawingToolForBrush(preset.brush), brush: preset.brush, ink: preset.color, level: preset.level, brushPresetId: null,
      lastPenBrush: preset.brush,
      lastPenBrushPresetId: null,
    }));
    setSel({ key: '', ids: [] });
  };

  const scrollByRemote = (axis: 'vertical' | 'horizontal', direction: -1 | 1, event?: KeyboardEvent, followSelectedAxis = true) => {
    const el = containerRef.current;
    if (!el) return;
    const settings = activeScrollSettingsRef.current;
    // Remapped scroll actions retain the selected-axis behavior. Smart arrow
    // navigation passes false so arrows move on their physical screen axis.
    const resolvedAxis = followSelectedAxis && axis === 'vertical' ? scrollAxis : axis;
    const extent = resolvedAxis === 'vertical' ? el.clientHeight : el.clientWidth;
    const distance = arrowScrollStepDistance({
      viewportExtent: extent,
      gain: scrollGain(settings),
      presentationMode: remote.presenter.presentationMode,
      repeated: Boolean(event?.repeat),
    });
    const top = resolvedAxis === 'vertical' ? direction * distance : 0;
    const left = resolvedAxis === 'horizontal' ? direction * distance : 0;
    const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
    const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    if (!settings.smooth) {
      cancelWheelMotion();
      el.scrollTop = Math.max(0, Math.min(maxTop, el.scrollTop + top));
      el.scrollLeft = Math.max(0, Math.min(maxLeft, el.scrollLeft + left));
      return;
    }
    // Repeated arrow presses keep advancing this target while the animation
    // eases toward it, instead of jumping by a full step on every key repeat.
    const current = wheelTargetRef.current ?? { top: el.scrollTop, left: el.scrollLeft };
    wheelTargetRef.current = {
      top: Math.max(0, Math.min(maxTop, current.top + top)),
      left: Math.max(0, Math.min(maxLeft, current.left + left)),
    };
    animateScrollTarget();
  };

  /* ---------- keyboard: mapped actions via the unified dispatcher ---------- */
  const handleArrowNavigation = (event: KeyboardEvent, fallbackAxis: 'vertical' | 'horizontal', fallbackDirection: -1 | 1) => {
    const flow = layoutRef.current?.horizontal ? 'horizontal' : 'vertical';
    const action = resolveArrowNavigation(event.key, remote.arrowNavigationMode, flow);
    if (!action) {
      if (isPptxDocument && activeTurnMode !== 'continuous') {
        stepPage(fallbackDirection);
        return;
      }
      scrollByRemote(fallbackAxis, fallbackDirection, event);
      return;
    }
    if (action === 'previousPage') { stepPage(-1); return; }
    if (action === 'nextPage') { stepPage(1); return; }
    if (isPptxDocument && activeTurnMode !== 'continuous' && action.startsWith('scroll')) {
      stepPage(action === 'scrollUp' || action === 'scrollLeft' ? -1 : 1);
      return;
    }
    const axis = action === 'scrollUp' || action === 'scrollDown' ? 'vertical' : 'horizontal';
    const direction = action === 'scrollUp' || action === 'scrollLeft' ? -1 : 1;
    scrollByRemote(axis, direction, event, false);
  };
  const pickPaletteColorRef = useRef<(index: number) => void>(() => {});
  pickPaletteColorRef.current = (index) => { const color = palette[index]; if (color) pickColor(color); };
  useActionHandlers(shortcutOwner ? {
    toggleMode: () => switchInputMode(inputMode === 'write' ? 'scroll' : 'write'),
    toolPen: () => {
      if (prefs.tool === 'pen') {
        if (presenterOwnsActiveInput || (!androidSourceScopedPresenter && remote.presenter.visible)) switchInputMode('write');
        const currentIndex = PEN_BRUSHES.indexOf(prefs.brush as (typeof PEN_BRUSHES)[number]);
        const brush = PEN_BRUSHES[(currentIndex + 1) % PEN_BRUSHES.length]!;
        setPrefs((p) => ({ ...p, brush, lastPenBrush: brush, brushPresetId: null, lastPenBrushPresetId: null }));
        updateActivePenPreset({ brush });
      } else setTool('pen');
    },
    toolHighlight: () => setTool('highlight'),
    toolEraser: () => setTool('eraser'),
    toolSelect: () => setTool('select'),
    togglePreviousTool: () => {
      const next = toggleToolPair(toolSelectionPairRef.current);
      if (next.current !== prefs.tool) setTool(next.current);
    },
    undo: () => undo(),
    redo: () => redo(),
    nextPage: () => stepPage(1),
    prevPage: () => stepPage(-1),
    scrollUp: (event) => handleArrowNavigation(event, 'vertical', -1),
    scrollDown: (event) => handleArrowNavigation(event, 'vertical', 1),
    scrollLeft: (event) => handleArrowNavigation(event, 'horizontal', -1),
    scrollRight: (event) => handleArrowNavigation(event, 'horizontal', 1),
    firstPage: () => goPage(1),
    lastPage: () => goPage(pageCount),
    presentationMode: () => remote.setPresenter({ presentationMode: !remote.presenter.presentationMode }),
    calculator: () => calc.toggle(),
    toolbar: () => setTb((st) => ({ ...st, hidden: !st.hidden })),
    toggleLaser: () => togglePresenter(),
    clearLaser: () => { if (presenterOn) clearPointer(); setSel({ key: '', ids: [] }); },
    toggleBoard: () => switchLayer(layer === 'page' ? 'board' : 'page'),
    fullscreen: () => toggleFullscreen(),
    toggleFiles: () => setFilesOpen((open) => !open),
    toolText: () => setTool('text'),
    shapeLine: () => setTool('line'),
    shapeArrow: () => setTool('arrow'),
    shapeRect: () => setTool('rect'),
    shapeEllipse: () => setTool('ellipse'),
    clearPage: () => { commit(currentKey, []); setSel({ key: '', ids: [] }); },
    deleteSelection: () => deleteSelected(),
    openToolbarSettings: () => goSettings('toolbar-customize'),
    openPenSettings: () => goSettings('tact'),
    openScrollSettings: () => goSettings('pdf'),
    color1: () => pickPaletteColorRef.current(0),
    color2: () => pickPaletteColorRef.current(1),
    color3: () => pickPaletteColorRef.current(2),
    color4: () => pickPaletteColorRef.current(3),
    color5: () => pickPaletteColorRef.current(4),
    color6: () => pickPaletteColorRef.current(5),
  } : {});

  /* ---------- keyboard: fixed built-ins (yield to any user binding) ---------- */
  useEffect(() => {
    const SHAPE_CODES: Record<string, Tool> = { KeyT: 'text', KeyL: 'line', KeyA: 'arrow', KeyR: 'rect', KeyO: 'ellipse', KeyC: 'circle', KeyG: 'angle' };
    const onKey = (e: KeyboardEvent) => {
      if (!shortcutOwner) return;
      const target = e.target as HTMLElement | null;
      if (shouldIgnoreGlobalDocumentKeys({
        defaultPrevented: e.defaultPrevented,
        isComposing: e.isComposing,
        editableTarget: isTypingTarget(e.target),
        interactiveTarget: !(zoomPickMode && e.key === 'Escape')
          && !!target?.closest?.('button,a,input,textarea,select,[contenteditable="true"],[role="button"],[role="menuitem"],[role="slider"],[tabindex]:not([tabindex="-1"])'),
        calculatorTarget: !!target?.closest?.('[data-testid="calculator"]'),
        dialogOpen: !!document.querySelector('[role="dialog"][data-state="open"]'),
        capturingShortcut: remote.capturingRef.current,
        userShortcutMatches: remote.isBound(e),
      })) return;
      const mod = e.ctrlKey || e.metaKey;
      const code = e.code;
      if (mod && code === 'KeyZ' && e.shiftKey) { e.preventDefault(); redo(); return; }
      if (mod && (code === 'Equal' || code === 'NumpadAdd')) { e.preventDefault(); zoomBy(1.15); return; }
      if (mod && (code === 'Minus' || code === 'NumpadSubtract')) { e.preventDefault(); zoomBy(1 / 1.15); return; }
      if (mod && code === 'Digit0') { e.preventDefault(); applyFitMode('width'); return; }
      if (mod && code === 'KeyS') { e.preventDefault(); flushRef.current(); return; }
      if (mod || e.altKey) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel.ids.length) { e.preventDefault(); deleteSelected(); return; }
      if (e.key === 'Escape') {
        if (zoomPickMode) setZoomPickMode(null);
        else setSel({ key: '', ids: [] });
        return;
      }
      if (e.repeat || e.shiftKey) return;
      const tl = SHAPE_CODES[code];
      if (tl) setTool(tl);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [redo, zoomBy, sel, deleteSelected, goPage, page, pageCount, setTool, remote, shortcutOwner, applyFitMode, zoomPickMode]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('input,textarea,button,select,[role="dialog"],[data-testid="calculator"]')) return;
      smoothFullscreenPageTarget.current = null;
      if (windowsDesktopInput && inputMode === 'scroll') resetWindowsInput();
      const settings = activeScrollSettingsRef.current;
      if (event.ctrlKey) {
        event.preventDefault();
        cancelWheelMotion();
        zoomBy(event.deltaY < 0 ? 1.08 : 1 / 1.08, { clientX: event.clientX, clientY: event.clientY });
        return;
      }

      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? el.clientHeight : 1;
      let dx = event.deltaX * unit;
      let dy = event.deltaY * unit;
      if (event.shiftKey && dx === 0) { dx = dy; dy = 0; }
      else if (!isPdfFullscreen && scrollAxis === 'horizontal' && dy !== 0) { dx += dy; dy = 0; }
      if (!dx && !dy) return;

      if (isPptxDocument && activeTurnMode !== 'continuous') {
        const wheelAxis = scrollAxis === 'horizontal' ? 'horizontal' : 'vertical';
        const direction = resolvePptxWheelDirection(dx, dy, wheelAxis, 0.5);
        if (direction == null) return;
        event.preventDefault();
        const now = performance.now();
        const gesture = pptxWheelGestureRef.current;
        const wheelDelta = scrollAxis === 'horizontal' ? dx : dy;
        if (now - gesture.lastAt > 220 || (gesture.accumulated !== 0 && Math.sign(gesture.accumulated) !== direction)) {
          gesture.accumulated = 0;
        }
        const signedWheelDelta = event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? direction * 100
          : direction * Math.abs(wheelDelta);
        const { steps, remainder } = resolvePptxWheelPageSteps(signedWheelDelta, gesture.accumulated);
        gesture.accumulated = remainder;
        gesture.lastAt = now;
        if (steps > 0) {
          const currentPage = navigationPageRef.current;
          const pageStep = activeTurnMode === 'spread' ? 2 : activeNavigationStep;
          const basePage = activeTurnMode === 'spread'
            ? Math.floor((currentPage - 1) / 2) * 2 + 1
            : currentPage;
          goPage(basePage + direction * steps * pageStep);
        }
        return;
      }

      event.preventDefault();

      const now = performance.now();
      const elapsed = lastWheelAtRef.current ? now - lastWheelAtRef.current : 16;
      lastWheelAtRef.current = now;
      wheelBurstRef.current = gestureBurst(wheelBurstRef.current, Math.hypot(dx, dy), elapsed);
      const gain = scrollGain(settings);
      const moveX = dx * gain * gestureBoost(dx, elapsed, settings.acceleration, wheelBurstRef.current);
      const moveY = dy * gain * gestureBoost(dy, elapsed, settings.acceleration, wheelBurstRef.current);
      const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
      const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);

      if (!settings.smooth) {
        cancelWheelMotion();
        el.scrollTop = Math.max(0, Math.min(maxTop, el.scrollTop + moveY));
        el.scrollLeft = Math.max(0, Math.min(maxLeft, el.scrollLeft + moveX));
        return;
      }

      const current = wheelTargetRef.current ?? { top: el.scrollTop, left: el.scrollLeft };
      wheelTargetRef.current = {
        top: Math.max(0, Math.min(maxTop, current.top + moveY)),
        left: Math.max(0, Math.min(maxLeft, current.left + moveX)),
      };
      animateScrollTarget();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      cancelWheelMotion();
    };
  }, [activeNavigationStep, activeTurnMode, animateScrollTarget, cancelWheelMotion, goPage, inputMode, isFullscreenPptx, isPptxDocument, isPdfFullscreen, meta, resetWindowsInput, scrollAxis, windowsDesktopInput, zoomBy]);

  useEffect(() => {
    if (activeScrollSettings.smooth || !wheelTargetRef.current) return;
    const el = containerRef.current;
    if (el) {
      el.scrollTop = wheelTargetRef.current.top;
      el.scrollLeft = wheelTargetRef.current.left;
    }
    cancelWheelMotion();
  }, [activeScrollSettings.smooth, cancelWheelMotion]);

  const back = async () => {
    await flush();
    if (isAndroidTauriRuntime()) await syncAndroidNativePdfAnnotationJournal();
    navigate('/');
  };

  const isMiniWhiteboardDirectManipulationTarget = (target: EventTarget | null, pointerType?: string, isPrimary = true) => {
    if (!(target instanceof Element)) return false;
    if (target.closest('[data-testid^="mini-whiteboard-placement-"], [data-testid^="mini-whiteboard-resize-"]')) {
      return !shouldCapturePresenterPointer(pointerType ?? '', isPrimary);
    }
    const isInkSurface = !!target.closest('[data-testid^="mini-whiteboard-ink-surface-"]');
    // Keep pen/mouse ink in the annotation layer. Route touch through the
    // workspace so one-finger scroll mode and two-finger navigation still work.
    return inputMode === 'write' && !shouldCapturePresenterPointer(pointerType ?? '', isPrimary) && isInkSurface && pointerType !== 'touch';
  };
  // Pointer mode: swallow every press/click on the surface so nothing selects, erases, inks or types.
  const stopPress = (e: React.SyntheticEvent) => {
    const pointerType = 'pointerType' in e.nativeEvent
      ? (e.nativeEvent as PointerEvent).pointerType
      : undefined;
    const isPrimary = 'isPrimary' in e.nativeEvent
      ? (e.nativeEvent as PointerEvent).isPrimary
      : true;
    if (isMiniWhiteboardDirectManipulationTarget(e.target, pointerType, isPrimary)) return;
    if ((e.target as HTMLElement).closest?.('input,textarea,button,select')) return;
    e.preventDefault(); e.stopPropagation();
  };
  const onModeButtonPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!shouldStartPointerDrag({
      pointerType: event.pointerType,
      button: event.button,
      buttons: event.buttons,
      isPrimary: event.isPrimary,
      allowNonPrimaryPen: windowsDesktopInput,
    })) return;
    modeButtonDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: modeButtonPosition,
      moved: false,
    };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Synthetic devices may not support capture. */ }
  };
  const onModeButtonPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = modeButtonDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    event.preventDefault();
    setModeButtonPosition(clampModeButtonPosition({ x: drag.origin.x + dx, y: drag.origin.y + dy }));
  };
  const finishModeButtonPointer = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = modeButtonDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    modeButtonDragRef.current = null;
    if (drag.moved) {
      const position = clampModeButtonPosition({
        x: drag.origin.x + event.clientX - drag.startX,
        y: drag.origin.y + event.clientY - drag.startY,
      });
      setModeButtonPosition(position);
      writeInputModeButtonPosition(window.localStorage, position);
      window.dispatchEvent(new Event('aew:input-mode-button-position-change'));
      suppressModeButtonClickRef.current = true;
      if (clearModeButtonClickTimerRef.current != null) window.clearTimeout(clearModeButtonClickTimerRef.current);
      clearModeButtonClickTimerRef.current = window.setTimeout(() => {
        suppressModeButtonClickRef.current = false;
        clearModeButtonClickTimerRef.current = null;
      }, 500);
    }
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    } catch { /* The browser may already have released this pointer. */ }
  };
  const yieldToTeacherSelection = shouldYieldWorkspacePointerToTeacherSelection(!!teacherSelectionMode);
  const surfaceHandlers = presenterOn && !androidSourceScopedPresenter ? {
    onPointerDownCapture: stopPress, onPointerUpCapture: stopPress, onClickCapture: stopPress,
    onDoubleClickCapture: stopPress, onContextMenuCapture: stopPress, onMouseDownCapture: stopPress,
  } : {
    ...(!yieldToTeacherSelection ? pointerHandlers : {}),
    onPointerDownCapture: (event: ReactPointerEvent<HTMLDivElement>) => {
      cancelWheelMotion();
      if (shouldCapturePresenterPointer(event.pointerType, event.isPrimary)) stopPress(event);
      else if (!yieldToTeacherSelection) pointerHandlers.onPointerDownCapture(event);
    },
  };
  const { onPointerDownCapture: handleSurfacePointerDownCapture, ...surfaceHandlersWithoutPointerDownCapture } = surfaceHandlers;
  const surfaceCursor = presenterOn && !androidSourceScopedPresenter ? (dotVisible ? 'none' : 'default') : inputMode === 'scroll' ? 'grab' : undefined;

  const openExternalTranslator = useCallback(async (value?: string) => {
    const text = value?.trim() || translatorQuery.trim() || translatorSelectedText.trim();
    if (!text) return;
    const configuredUrl = readJSON<unknown>(TRANSLATION_SITE_URL_KEY, DEFAULT_TRANSLATION_SITE_URL);
    const validatedUrl = validateTranslationSiteUrl(configuredUrl);
    if (!validatedUrl.ok) {
      toast({
        title: t('تعذر فتح موقع الترجمة', 'Could not open translation website'),
        description: t(...TRANSLATION_SITE_URL_ERROR_TEXT[validatedUrl.error]),
        variant: 'destructive',
      });
      return;
    }
    const destinationUrl = validatedUrl.url;
    setBrowserRestore((previous) => ({ ...previous, url: destinationUrl }));
    setBrowserMinimized(false);
    let popup: Window | null = null;
    let nativeOpen: Promise<'opened' | 'unsupported' | 'failed'> | null = null;
    if (scientificBrowserAvailable()) {
      nativeOpen = openScientificBrowser(destinationUrl, { focusedPanel: true });
    } else {
      popup = window.open(destinationUrl, '_blank');
      if (popup) popup.opener = null;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: t('تم نسخ النص. الصقه في موقع الترجمة.', 'Text copied. Paste it into the translation website.') });
    } catch {
      window.prompt(t('انسخ النص ثم الصقه في موقع الترجمة', 'Copy the text, then paste it into the translation website'), text);
    }
    if (nativeOpen) {
      const result = await nativeOpen;
      if (result !== 'opened') toast({ title: t('تعذر فتح المتصفح الداخلي.', 'Could not open the in-app browser.'), variant: 'destructive' });
    } else if (!popup) {
      toast({ title: t('حُظر فتح علامة تبويب جديدة. اسمح بالنوافذ المنبثقة للموقع.', 'The new tab was blocked. Allow pop-ups for this site.'), variant: 'destructive' });
    }
  }, [t, toast, translatorQuery, translatorSelectedText]);
  const useDictionaryFromPage = useCallback((text: string, source: 'pdf-text' | 'ocr') => {
    handleTranslatorTextSelected(text, source);
    setTranslatorSelectionActive(false);
    setTranslatorForceOcr(false);
    setNativePdfTextSelectionRequest(null);
    setNativePdfTextSelectionProcessing(false);
    setTranslatorOpen(true);
  }, [handleTranslatorTextSelected]);
  const requestNativePdfOcrImage = useCallback((request: NativePdfTextSelectionRequest) => {
    if (!nativeViewportId) return false;
    const ocrRequest = { ...request, forceOcr: true, ocrImageDataUrl: undefined };
    pendingNativePdfTextSelectionsRef.current.clear();
    pendingNativePdfTextSelectionsRef.current.set(ocrRequest.id, ocrRequest);
    const accepted = renderAndroidNativePdfTextRegionForOcr({
      viewportId: nativeViewportId,
      requestId: ocrRequest.id,
      pageNumber: ocrRequest.pageNumber,
      points: ocrRequest.points,
      pageWidth: ocrRequest.pageWidth,
      pageHeight: ocrRequest.pageHeight,
    });
    if (!accepted) {
      pendingNativePdfTextSelectionsRef.current.delete(ocrRequest.id);
      setNativePdfTextSelectionProcessing(false);
      toast({ title: t('تعذر تجهيز صورة OCR من العارض الأصلي.', 'Could not prepare a native OCR image.'), variant: 'destructive' });
      return false;
    }
    return true;
  }, [nativeViewportId, t, toast]);
  const useExternalTranslatorFromPage = useCallback((text: string, source: 'pdf-text' | 'ocr') => {
    handleTranslatorTextSelected(text, source);
    setTranslatorSelectionActive(false);
    setTranslatorForceOcr(false);
    setNativePdfTextSelectionRequest(null);
    setNativePdfTextSelectionProcessing(false);
    void openExternalTranslator(text);
  }, [handleTranslatorTextSelected, openExternalTranslator]);
  const stopTranslatorSelectionFromPage = useCallback(() => {
    pendingNativePdfTextSelectionsRef.current.clear();
    nativePdfTextSelectionRequestIdRef.current += 1;
    setTranslatorSelectionActive(false);
    setTranslatorForceOcr(false);
    setNativePdfTextSelectionRequest(null);
    setNativePdfTextSelectionProcessing(false);
  }, []);

  /* ---------- render ---------- */
  if (loadError) {
    return (
      <div className={cn('grid place-items-center p-6', embedded ? 'h-full min-h-0' : 'min-h-[100dvh]')}>
        <div className="max-w-md text-center rise">
          <div className="mx-auto size-14 rounded-2xl grid place-items-center bg-[hsl(5_50%_20%)] text-[hsl(5_70%_70%)] mb-5"><AlertTriangle className="size-7" /></div>
          <h1 className="font-display text-2xl mb-2">تعذر فتح الملف</h1>
          <p data-testid="text-load-error" className="text-muted-foreground mb-6">{loadError}</p>
          <div className="flex gap-2 justify-center">
            <button data-testid="button-retry-open" onClick={() => window.location.reload()} className="h-10 px-4 rounded-lg bg-primary text-primary-foreground flex items-center gap-2"><RotateCcw className="size-4" />{t('إعادة المحاولة', 'Retry')}</button>
            <button data-testid="button-back-library" onClick={() => navigate('/')} className="h-10 px-4 rounded-lg bg-secondary">{t('العودة للمكتبة', 'Back to library')}</button>
          </div>
        </div>
      </div>
    );
  }

  const innerW = Math.max(box.w, layout?.totalWidth ?? 0);
  const normalContinuousPdfFitWidth = !isPdfFullscreen
    && layer === 'page'
    && meta?.kind === 'pdf'
    && activeTurnMode === 'continuous'
    && fit === 'width'
    && !layout?.horizontal;
  const documentSurfaceReady = !!meta && viewReady
    && (layer === 'board' || meta.kind === 'note' || renderedPageDocId === docId);
  const normalizedContinuousZoom = isPdfFullscreen && activeTurnMode === 'continuous'
    && (fit === 'width' || fit === null);
  const visibleScale = isPdfFullscreen && layout && !normalizedContinuousZoom
    ? Math.sqrt((layout.scaleXs[page - 1] ?? zoom) * (layout.scaleYs[page - 1] ?? zoom))
    : zoom;
  const zoomLabel = isPdfFullscreen && fit === 'stretch'
    ? t('تمديد', 'Stretch')
    : `${Math.round(visibleScale * 100)}%`;
  const frameFrom = Math.max(0, rf - 2);
  const frameTo = Math.min(pageCount - 1, rl + 2);
  const slots: number[] = [];
  if (layout && meta) for (let i = frameFrom; i <= frameTo; i++) slots.push(i);
  if (layout && meta?.kind === 'pdf' && androidAutoInputRouting && pageJumpPreview !== null) {
    const targetIndex = pageJumpPreview - 1;
    if (targetIndex >= 0 && targetIndex < pageCount && !slots.includes(targetIndex)) slots.push(targetIndex);
    slots.sort((a, b) => a - b);
  }
  const motionPreviewPadding = layout
    ? renderWindowPadding(
      scrollSpeedRef.current.speed,
      layout.horizontal ? layout.maxW : layout.averagePageHeight,
      MAX_RENDER_AHEAD,
    )
    : { back: 1, fwd: 1 };
  const motionPreviewAhead = Math.max(2, motionPreviewPadding.back, motionPreviewPadding.fwd);
  const bookWindow = isPdfBookMode ? pdfBookPageWindow(page, pageCount) : { pageNumbers: [], initialIndex: 0 };
  const bookStageWidth = isPdfBookMode && layout
    ? Math.max(1, ...bookWindow.pageNumbers.map((pageNumber) => layout.ws[pageNumber - 1] ?? 1))
    : 1;
  const bookStageHeight = isPdfBookMode && layout
    ? Math.max(1, ...bookWindow.pageNumbers.map((pageNumber) => layout.hs[pageNumber - 1] ?? 1))
    : 1;
  const nativePdfOwnsRendering = isAndroidTauriRuntime()
    && androidNativePdfPreference === 'native'
    && androidNativePdfAttached
    && androidNativePdfLayer === layer
    && !!nativeViewportId
    && (layer === 'page' || layer === 'board')
    && meta?.kind === 'pdf';
  const renderPageSlot = (i: number, inBookMode = false) => {
    if (!layout || !meta) return null;
    const n = i + 1;
    const pageIsVisible = inBookMode ? n === page : i >= range.vf && i <= range.vl;
    const isContinuousPdf = layer === 'page' && meta.kind === 'pdf' && activeTurnMode === 'continuous';
    const fitModeNeighbors = expandedPdfPageWindowRef.current
      && layer === 'page'
      && meta.kind === 'pdf';
    const slotRenderPriority = fitModeNeighbors
      ? fitModePageRenderPriority(
        n,
        page,
        scrollDirectionRef.current,
        adaptivePrefetchAheadRef.current,
      )
      : pdfPageRenderPriority(
        n,
        page,
        pageIsVisible,
        isContinuousPdf,
      );
    const slotMotionPreviewPriority = isContinuousPdf
      ? pdfPageMotionPreviewPriority(n, page, pageIsVisible, scrollDirectionRef.current)
      : slotRenderPriority;
    const k = annotationKeyFor(layer, n);
    const live = inBookMode ? bookWindow.pageNumbers.includes(n) : i >= rf && i <= rl;
    const objs = cache.current.get(k);
    const sz = layoutSizes![i];
    const pageRotation = layer === 'board' ? 0 : pageRotationForPage(pageSettings, n);
    const boardInfo = whiteboardPages[n - 1] ?? DEFAULT_BOARD_INFO;
    const boardAppearance = stableBoardAppearance(defaultBoardAppearance, boardInfo);
    const sourcePdfPage = layer === 'board'
      ? sourcePageForBoardPage(sourceReferences, n, sourcePdfPageCount)
      : null;
    const miniExtensionsForPage = layer === 'page' && meta.kind === 'pdf'
      ? miniWhiteboardExtensionsByPage.get(n) ?? EMPTY_MINI_WHITEBOARD_EXTENSIONS
      : EMPTY_MINI_WHITEBOARD_EXTENSIONS;
    const selectedSlotKey = sel.key === k || miniExtensionsForPage.some(
      (extension) => miniWhiteboardInkStorageKey(docId, extension.id) === sel.key,
    ) ? sel.ids : EMPTY;
    const nativeGeometryGuideActive = n === page
      && layer === 'page'
      && meta.kind === 'pdf'
      && isAndroidTauriRuntime()
      && androidNativePdfPreference === 'native'
      && androidNativePdfAttached
      && Boolean(geometryTools?.tool);
    const nativeTeacherSelectionActive = n === page
      && layer === 'page'
      && meta.kind === 'pdf'
      && isAndroidTauriRuntime()
      && androidNativePdfPreference === 'native'
      && androidNativePdfAttached
      && teacherSelectionMode !== null;
    const bookSlotTop = inBookMode ? Math.max(0, Math.round((bookStageHeight - layout.hs[i]) / 2)) : layout.tops[i];
    const bookSlotLeft = inBookMode ? Math.max(0, Math.round((bookStageWidth - layout.ws[i]) / 2)) : null;
    return (
      <PageSlot
        key={`${docId}-${layer}-${n}`}
        docId={docId}
        contentVersion={meta.contentVersion ?? docId}
        pageSlotSurface={isFloatingViewScope ? 'floating' : pane ?? 'primary'}
        pageVisible={pageIsVisible}
        renderPriority={slotRenderPriority}
        motionPreviewPriority={slotMotionPreviewPriority}
        pageJumpPreview={!inBookMode && androidAutoInputRouting && pageJumpPreview === n}
        landscapePageCache={landscapePageCacheMode
          && (layout.renderScales[i] ?? zoom) <= 2.5}
        onPageRendered={onPageRendered}
        teacherSelectionMode={layer === 'page' && meta.kind === 'pdf' && n === page && !nativeTeacherSelectionActive ? teacherSelectionMode : null}
        onTeacherSelectionComplete={finishTeacherSelection}
        onTeacherSelectionCancel={cancelTeacherSelection}
        windowsDesktopInput={windowsDesktopInput}
        n={n}
        annK={k}
        nativePdfOwnsRendering={nativePdfOwnsRendering}
        renderMaxDpr={renderMaxDpr}
        top={bookSlotTop}
        left={inBookMode
          ? bookSlotLeft ?? 0
          : Math.round(isPdfFullscreen
            ? layout.lefts[i]
            : layout.horizontal || activeTurnMode === 'spread'
              ? (innerW - layout.maxW) / 2 + layout.lefts[i]
              : (innerW - layout.ws[i]) / 2)}
        cssW={layout.ws[i]}
        cssH={layout.hs[i]}
        rotation={pageRotation}
        snap={!inBookMode && activeTurnMode !== 'continuous' && !hasExpandedMiniWhiteboard}
        bookMode={inBookMode}
        pageW={sz.w}
        pageH={sz.h}
        zoom={meta.kind === 'pptx' ? layout.renderScales[i] : layer === 'page' ? Math.sqrt(layout.scaleXs[i] * layout.scaleYs[i]) : zoom}
        sideRoom={inBookMode || fullViewportPptxSlide || layout.horizontal || activeTurnMode === 'spread' || pageRotation !== 0 ? 0 : freeSideRoom}
        annotationScaleX={layer === 'page' && (pageRotation === 90 || pageRotation === 270) ? layout.scaleYs[i] : layout.scaleXs[i]}
        annotationScaleY={layer === 'page' && (pageRotation === 90 || pageRotation === 270) ? layout.scaleXs[i] : layout.scaleYs[i]}
        pdfRenderScale={meta.kind === 'pdf' ? layout.renderScales[i] : undefined}
        fullBleed={fullViewportPptxSlide}
        layer={layer}
        kind={meta.kind}
        imageNote={!!meta.imageNote}
        imageNoteUrl={meta.imageNote && meta.scientificDiagramEditor !== 'vector' ? imageNoteUrl : null}
        scientificDiagramEditor={meta.scientificDiagramEditor}
        onExportScientificDiagram={exportScientificDiagramCopy}
        onRestoreScientificDiagram={restoreScientificDiagramOriginal}
        fullscreen={isFs}
        paper={meta.scientificDiagramEditor === 'vector' ? 'plain' : meta.paper ?? 'grid'}
        boardBackground={boardAppearance.background}
        boardCustomColor={boardAppearance.customColor}
        boardTemplate={boardAppearance.template}
        boardSplitAxis={boardAppearance.splitAxis ?? 'vertical'}
        boardSplitRatio={boardAppearance.splitRatio ?? 0.5}
        boardLineSpacing={boardAppearance.lineSpacing}
        boardLineColor={boardAppearance.lineColor}
        boardLineOpacity={boardAppearance.lineOpacity ?? 68}
        boardLineScale={layout.hs[i] / Math.max(1, whiteboardPageSize(boardAppearance.orientation, { width: sz.w, height: sz.h }, boardAppearance.paperSize, boardAppearance.customDimensions).height)}
        sourcePage={sourcePdfPage}
        sourcePageWidth={sourcePdfPage ? sizes?.[sourcePdfPage - 1]?.w : undefined}
        sourcePageHeight={sourcePdfPage ? sizes?.[sourcePdfPage - 1]?.h : undefined}
        pdf={pdf}
        translatorSelectionActive={translatorSelectionActive && n === page && layer === 'page' && meta.kind === 'pdf'}
        translatorForceOcr={translatorForceOcr}
        nativeTextSelectionRequest={nativePdfTextSelectionRequest?.docId === docId
          && nativePdfTextSelectionRequest.pageNumber === n ? nativePdfTextSelectionRequest : null}
        autoUseNativeTextSelection={isAndroidTauriRuntime() && androidNativePdfPreference === 'native' && androidNativePdfAttached}
        onNativeTextSelectionRequestHandled={handleNativePdfTextSelectionRequestHandled}
        onNativeTextSelectionError={handleNativePdfTextSelectionError}
        onTranslatorUseDictionary={useDictionaryFromPage}
        onTranslatorUseGoogle={useExternalTranslatorFromPage}
        onTranslatorStop={stopTranslatorSelectionFromPage}
        pptxRenderer={pptxRenderer}
        pptxTransitionFromPage={pptxTransitionRequest?.toPage === n ? pptxTransitionRequest.fromPage : null}
        pptxTransitionId={pptxTransitionRequest?.toPage === n ? pptxTransitionRequest.id : null}
        onPptxTransitionComplete={completePptxTransition}
        pptxAnnotationsVisible={pptxAnnotationsVisible}
        live={live}
        current={n === page}
        overlay={overlay}
        objects={objs}
        overlayObjs={layer === 'board' && overlay && sourcePdfPage
          ? cache.current.get(annotationKeyFor('page', sourcePdfPage))
          : undefined}
        tool={prefs.tool}
        persistentSelectionMode={persistentSelectionMode}
        temporarySelectionReturnStyle={temporarySelectionReturnStyle}
        onTemporarySelectionReturnStyleChange={setTemporarySelectionReturnStyle}
        inputMode={inputMode}
        androidAutoInputRouting={androidAutoInputRouting}
        androidFingerWritingEnabled={androidFingerWritingEnabled}
        androidFingerOnlyEnabled={androidFingerOnlyEnabled}
        onAndroidInputSourceChange={activateAndroidInputSource}
        eraserMode={prefs.eraserMode}
        eraserOnlyHighlighter={prefs.eraserOnlyHighlighter}
        eraserSensitivity={prefs.eraserSensitivity}
        eraserPressureEnabled={prefs.eraserPressureEnabled}
        pressureCapability={activePressureCapability}
        presenter={presenterOn && !androidSourceScopedPresenter}
        penSettings={effectivePenSettings}
        drawingProfile={drawingProfile}
        shapeOpacity={prefs.shapeOpacity}
        shapeToolSettings={shapeToolSettings}
        onSetShapeDefault={setShapeStyleAsDefault}
        textOpacity={prefs.textOpacity}
        highlightBehindInk={highlightBehindInk}
        smartShapeSettings={smartShapeSettings}
        onPressureCapability={setPressureCapability}
        onPressureReport={reportPressureInput}
        brush={prefs.brush}
        brushPresetId={activeBrushPresetId}
        color={activeColor}
        width={strokeWidth}
        highlightOpacity={prefs.highlightOpacity}
        textSize={textSize}
        selected={selectedSlotKey}
        selectedKey={sel.key}
        onCommit={commit}
        onSelect={onSelect}
        onToolChange={setAnnotationTool}
        onError={setRenderError}
        onSize={reportSize}
        boardLabel={layer === 'board'
          ? sourcePdfPage == null
            ? t(`سبورة الصفحة ${n} · غير مرتبطة بصفحة PDF`, `Board page ${n} · unlinked from PDF`)
            : t(`سبورة الصفحة ${n} · صفحة PDF ${sourcePdfPage}`, `Board page ${n} · PDF page ${sourcePdfPage}`)
          : t(`سبورة الصفحة ${n}`, `Board for page ${n}`)}
        geometryTools={n === page && layer === 'page' && meta.kind === 'pdf' && !nativeGeometryGuideActive ? geometryTools : null}
        onGeometryChange={updateGeometryTools}
        onGeometryCommit={commitGeometryObject}
        canPasteSelection={(layer === 'board' || (meta.kind === 'pdf' && layer === 'page'))
          && hasAnnotationClipboard
          && annotationClipboardRef.current?.documentId === docId}
        onCopySelection={copyAnnotationSelection}
        onPasteSelection={pasteSelectionOnPage}
        onMoveSelectionAcrossPages={moveSelectionAcrossPdfPages}
        miniExtensions={miniExtensionsForPage}
        miniExtensionInk={miniExtensionInkByPage.get(n) ?? EMPTY_MINI_WHITEBOARD_INK}
        miniPlacementActive={miniWhiteboardPlacementActive && layer === 'page' && meta.kind === 'pdf'}
        miniPlacementHint={t(
          'اسحب داخل الصفحة لتحديد موضع المساحة وارتفاعها؛ اللمسة وحدها لا تضيف شيئًا',
          'Drag on the page to choose the space position and height; a tap alone adds nothing',
        )}
        miniPreset={miniWhiteboardPreset}
        onMiniWhiteboardCreate={createMiniWhiteboard}
        onMiniWhiteboardResize={resizeMiniWhiteboard}
        onMiniWhiteboardResizeStart={beginMiniWhiteboardResize}
        onMiniWhiteboardResizeEnd={endMiniWhiteboardResize}
      />
    );
  };
  const bookPageContents = isPdfBookMode && layout && meta?.kind === 'pdf'
    ? bookWindow.pageNumbers.map((pageNumber) => ({
      pageNumber,
      content: renderPageSlot(pageNumber - 1, true),
    }))
    : [];
  const canUndo = undoStack.current.length > 0;
  const canRedo = redoStack.current.length > 0;
  const currentObjs = cache.current.get(currentKey) ?? [];
  void annTick;
  const canAccessTeacherTools = meta?.kind === 'pdf' || meta?.kind === 'note';
  const floatingBarExpandedForToolbar = !isFs && tb.style === 'compact' && !tb.hidden && !tb.collapsed;
  const floatingBarContainsMainAction = (item: MainToolbarItem) =>
    floatingBarExpandedForToolbar && toolbarPresentation.barTools.includes(item);
  const floatingViewControlsEnabled = tb.style === 'compact' && !tb.hidden && !tb.collapsed
    && toolbarPresentation.barTools.includes('viewControls');
  const translatorMatches = useMemo(() => {
    const unique = new Map<string, TranslatorEntry>();
    for (const entry of [...translatorLocalMatches, ...translatorBuiltinMatches]) {
      if (!unique.has(entry.id)) unique.set(entry.id, entry);
    }
    return [...unique.values()];
  }, [translatorBuiltinMatches, translatorLocalMatches]);
  const translatorSpeechText = translatorQuery.trim() || translatorSelectedText.trim();
  const translatorVoice = useMemo(() => {
    void speechVoiceRevision;
    if (!translatorOpen || !translatorSpeechText || typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const languagePrefix = /[\u0600-\u06ff]/u.test(translatorSpeechText) ? 'ar' : 'en';
    return window.speechSynthesis.getVoices()
      .filter((voice) => voice.localService === true)
      .find((voice) => voice.lang.toLowerCase().startsWith(languagePrefix)) ?? null;
  }, [speechVoiceRevision, translatorOpen, translatorSpeechText]);
  const translatorSpeechVoiceLabel = translatorVoice ? `${translatorVoice.name} (${translatorVoice.lang})` : null;
  const speakTranslatorText = (text: string) => {
    const cleaned = text.trim();
    if (!cleaned || !translatorVoice || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.voice = translatorVoice;
    utterance.lang = translatorVoice.lang;
    utterance.rate = translatorSpeechRate;
    window.speechSynthesis.speak(utterance);
  };
  const copyTranslatorText = async (value?: string) => {
    const text = value?.trim() || translatorQuery.trim() || translatorSelectedText.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: t('تم نسخ النص.', 'Text copied.') });
    } catch {
      window.prompt(t('انسخ النص من الحقل التالي', 'Copy the text below'), text);
    }
  };
  const saveTranslatorEntry = (draft: { id?: string; source: string; sourceLanguage: 'ar' | 'en'; meanings: string[] }) => {
    const existing = draft.id ? translatorEntries.find((entry) => entry.id === draft.id) : undefined;
    const entry: LocalDictionaryEntry = {
      id: draft.id ?? uid(),
      source: draft.source,
      sourceLanguage: draft.sourceLanguage,
      meanings: draft.meanings,
      favorite: existing?.favorite ?? false,
      updatedAt: Date.now(),
    };
    void putDictionaryEntry(entry).then(refreshTranslatorData).catch((error: unknown) => {
      setTranslatorDictionaryState('error');
      setTranslatorDictionaryError(error instanceof Error ? error.message : t('تعذر حفظ المدخل في قاموسك المحلي.', 'Could not save the entry in your local dictionary.'));
    });
  };
  const toggleTranslatorFavorite = (id: string) => {
    const existing = translatorEntries.find((entry) => entry.id === id);
    if (!existing) return;
    void putDictionaryEntry({ ...existing, favorite: !existing.favorite, updatedAt: Date.now() })
      .then(refreshTranslatorData)
      .catch((error: unknown) => {
        setTranslatorDictionaryState('error');
        setTranslatorDictionaryError(error instanceof Error ? error.message : t('تعذر تحديث المفضلة.', 'Could not update favorites.'));
      });
  };
  const removeTranslatorEntry = (id: string) => {
    void deleteDictionaryEntry(id).then(refreshTranslatorData).catch((error: unknown) => {
      setTranslatorDictionaryState('error');
      setTranslatorDictionaryError(error instanceof Error ? error.message : t('تعذر حذف المدخل.', 'Could not delete the entry.'));
    });
  };
  const useTranslatorHistory = (item: TranslatorHistoryItem) => {
    lastTranslatorHistoryRef.current = { query: item.query, source: item.source };
    setTranslatorSelectedText('');
    setTranslatorSelectionSource(null);
    setTranslatorQuery(item.query);
  };
  const visibleMainToolbarItems = mainToolbarItems.filter((item) =>
    item !== 'fullscreen'
      && (!['translator', 'ocr-selection'].includes(item) || (meta?.kind === 'pdf' && layer === 'page'))
      && !floatingBarContainsMainAction(item)
      && !(floatingViewControlsEnabled && ['page-nav', 'zoom-controls', 'fullscreen'].includes(item)),
  );
  const floatingBarContainsTeacherTools = floatingBarExpandedForToolbar
    && toolbarPresentation.barTools.includes('teacherTools');
  const floatingBarContainsRuler = floatingBarExpandedForToolbar && toolbarPresentation.barTools.includes('ruler');
  const toolbarActionIds = visibleMainToolbarItems.filter((item) =>
    item !== 'library' && item !== 'page-nav' && item !== 'zoom-controls' && item !== 'quick-controls'
      && !(floatingViewControlsEnabled && item === 'fullscreen'),
  );
  const directActionLimit = toolbarViewportWidth < 760 ? 0 : toolbarViewportWidth < 940 ? 1 : toolbarViewportWidth < 1160 ? 2 : toolbarViewportWidth < 1380 ? 3 : 5;
  const directActionItems = toolbarActionIds
     .filter((item) => ['whiteboard', 'calculator', 'presenter', 'files', 'fullscreen', 'scientific-library', 'inspiration', 'insert-image', 'translator', 'ocr-selection'].includes(item))
    .slice(0, directActionLimit);
  const directActionSet = new Set(directActionItems);
  const overflowActionItems = toolbarActionIds.filter((item) => !directActionSet.has(item));
  const launchAssistantSite = async (site: AiAssistantSite) => {
    setAssistantRestore((previous) => ({ ...previous, url: site.url }));
    const result = await openAiAssistantSite(site);
    if (result === 'opened') {
      setAssistantMinimized(false);
      return;
    }
    toast({
      title: t('تعذر فتح الموقع', 'Could not open the website'),
      description: result === 'blocked'
        ? t('تأكد أن الرابط HTTPS عام، واسمح بفتح علامة تبويب جديدة على الويب.', 'Use a public HTTPS address and allow a new browser tab on the web.')
        : t('المتصفح الداخلي غير متاح على هذا الجهاز.', 'The in-app browser is unavailable on this device.'),
      variant: 'destructive',
    });
  };
  const restoreAssistantBubble = async () => {
    const result = await restoreAiAssistantSite(assistantRestore.url, assistantRestore);
    if (result === 'opened') {
      setAssistantMinimized(false);
      return;
    }
    toast({ title: t('تعذر استعادة المساعد.', 'Could not restore the assistant.'), variant: 'destructive' });
  };
  const restoreBrowserBubble = async () => {
    const result = await restoreScientificBrowserPanel(browserRestore.url, false, browserRestore);
    if (result === 'opened') {
      setBrowserMinimized(false);
      return;
    }
    toast({ title: t('تعذر استعادة المتصفح.', 'Could not restore the browser.'), variant: 'destructive' });
  };
  const launchAssistantShortcut = () => {
    const sites = enabledAiAssistantSites(readAiAssistantSettings());
    if (sites.length === 0) {
      goSettings('ai-assistants');
      return;
    }
    if (sites.length === 1) {
      void launchAssistantSite(sites[0]);
      return;
    }
    setAssistantPickerOpen(true);
  };
  const invokeMainToolbarAction = (item: MainToolbarItem) => {
    switch (item) {
      case 'library': back(); break;
      case 'scientific-library': void onOpenScientificLibrary(); break;
      case 'chatgpt': launchAssistantShortcut(); break;
      case 'inspiration': void chooseAdvice(); break;
      case 'insert-image':
        if (meta && !imageInsertBusy) imageImportInputRef.current?.click();
        break;
      case 'whiteboard': switchLayer(layer === 'page' ? 'board' : 'page'); break;
      case 'calculator': calc.toggle(); break;
      case 'translator': openTranslator(); break;
      case 'ocr-selection': startOcrSelection(); break;
      case 'presenter': togglePresenter(); break;
      case 'files': setFilesOpen((current) => !current); break;
      case 'fullscreen': toggleFullscreen(); break;
      case 'scroll-settings': goSettings('pdf'); break;
      case 'toolbar-settings': goSettings('radial'); break;
      case 'pen-settings': goSettings('tact'); break;
      case 'shortcuts': goSettings('shortcuts'); break;
      case 'quick-controls': break;
      case 'page-nav': case 'zoom-controls': break;
    }
  };
  const mainToolbarLabels: Record<MainToolbarItem, string> = {
    library: t('المكتبة', 'Library'),
    'scientific-library': t('المكتبة العلمية', 'Scientific library'),
    inspiration: t('لحظة إلهام', 'Inspiration moment'),
    'insert-image': t('إدراج صورة', 'Insert image'),
    'page-nav': t('التنقل بين الصفحات', 'Page navigation'),
    'zoom-controls': t('التكبير وملاءمة العرض', 'Zoom and fit'),
    whiteboard: layer === 'board' ? t('العودة إلى الصفحة', 'Back to page') : t('السبورة البيضاء', 'Whiteboard'),
    calculator: t('الآلة الحاسبة', 'Calculator'),
    chatgpt: t('مساعدو الذكاء الاصطناعي', 'AI assistants'),
    translator: t('القاموس المحلي', 'Local dictionary'),
    'ocr-selection': t('قراءة منطقة بـ OCR', 'Read area with OCR'),
    presenter: t('مؤشر العرض', 'Presenter pointer'),
    files: t('ملفات المكتبة', 'Library files'),
    fullscreen: t('ملء الشاشة', 'Fullscreen'),
    'quick-controls': t('التحكم السريع', 'Quick controls'),
    'scroll-settings': t('إعدادات التمرير', 'Scroll settings'),
    'pen-settings': t('إعدادات القلم', 'Pen settings'),
    shortcuts: t('الاختصارات والريموت', 'Shortcuts & remote'),
    'toolbar-settings': t('إعدادات شريط التعليق العائم', 'Floating annotation toolbar settings'),
  };
  const mainToolbarIcons: Record<MainToolbarItem, React.ReactNode> = {
    library: <ArrowRight className="size-4" />,
    'scientific-library': <BookOpen className="size-4" />,
    inspiration: <Sparkles className="size-4" />,
    'insert-image': <ImagePlus className="size-4" />,
    'page-nav': <FileText className="size-4" />,
    'zoom-controls': <StretchHorizontal className="size-4" />,
    whiteboard: <Presentation className="size-4" />,
    calculator: <CalcIcon className="size-4" />,
    chatgpt: <Sparkles className="size-4" />,
    translator: <BookOpen className="size-4" />,
    'ocr-selection': <ScanText className="size-4" />,
    presenter: <Crosshair className="size-4" />,
    files: <PanelRight className="size-4" />,
    fullscreen: <Maximize2 className="size-4" />,
    'quick-controls': <SlidersHorizontal className="size-4" />,
    'scroll-settings': <MoveVertical className="size-4" />,
    'pen-settings': <PenLine className="size-4" />,
    shortcuts: <Keyboard className="size-4" />,
    'toolbar-settings': <Settings2 className="size-4" />,
  };
  const mainToolbarTestIds: Record<MainToolbarItem, string> = {
    library: 'button-back',
    'scientific-library': 'button-main-toolbar-scientific-library',
    inspiration: 'button-main-toolbar-inspiration',
    'insert-image': 'button-insert-image-current-page',
    'page-nav': 'workspace-page-navigation',
    'zoom-controls': 'workspace-zoom-controls',
    whiteboard: 'button-toggle-whiteboard',
    calculator: 'button-open-calculator',
    chatgpt: 'button-open-ai-assistants',
    translator: 'button-open-local-dictionary',
    'ocr-selection': 'button-start-ocr-selection',
    presenter: 'button-header-presenter',
    files: 'button-header-toggle-files',
    fullscreen: 'button-header-fullscreen',
    'quick-controls': 'button-quick-controls',
    'scroll-settings': 'button-open-scroll-settings',
    'toolbar-settings': 'button-open-toolbar-settings',
    'pen-settings': 'button-open-pen-settings',
    shortcuts: 'button-open-shortcuts',
  };
  const fullscreenToggleButton = (
    <button type="button" data-testid="button-fullscreen-toggle-pinned"
      aria-label={toolbarPortalEnabled
        ? isFs ? t('الخروج من ملء شاشة مساحة العمل', 'Exit workspace fullscreen') : t('ملء شاشة مساحة العمل', 'Fullscreen workspace')
        : isFs ? t('الخروج من ملء الشاشة', 'Exit fullscreen') : t('ملء الشاشة', 'Enter fullscreen')}
      title={toolbarPortalEnabled
        ? isFs ? t('الخروج من ملء شاشة مساحة العمل', 'Exit workspace fullscreen') : t('ملء شاشة مساحة العمل', 'Fullscreen workspace')
        : isFs ? t('الخروج من ملء الشاشة', 'Exit fullscreen') : t('ملء الشاشة', 'Enter fullscreen')}
      onClick={toggleFullscreen}
      className="theme-chrome pointer-events-auto grid size-10 shrink-0 touch-manipulation place-items-center rounded-xl border border-border/70 bg-[hsl(221_46%_7%/0.82)] text-foreground shadow-md backdrop-blur-md hover:bg-secondary">
      {isFs ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
    </button>
  );
  const fullscreenUtilityMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" data-testid="button-fullscreen-utility-menu"
          aria-label={t('المزيد من أدوات مساحة العمل', 'More workspace tools')}
          title={t('المزيد من أدوات مساحة العمل', 'More workspace tools')}
          className="theme-chrome grid size-10 shrink-0 touch-manipulation place-items-center rounded-xl border border-border/70 bg-[hsl(221_46%_7%/0.82)] text-foreground shadow-md backdrop-blur-md hover:bg-secondary">
          <MoreHorizontal className="size-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="bottom" sideOffset={6} className="theme-chrome z-[100] w-60 border-border/80 bg-[hsl(220_38%_10%)] text-foreground">
        <DropdownMenuLabel className="text-xs">{t('أدوات مساحة العمل', 'Workspace tools')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem data-testid="button-fullscreen-files" onSelect={() => setFilesOpen((open) => !open)} className="min-h-11 gap-2.5">
          <FolderOpen className="size-4" /><span>{t('فتح الملفات والتنقل بينها', 'Open files and switch documents')}</span>{filesOpen && <Check className="ms-auto size-4 text-[hsl(var(--gold))]" />}
        </DropdownMenuItem>
        {canAccessTeacherTools && <DropdownMenuItem data-testid="button-open-teacher-tools-fullscreen" onSelect={() => setTeacherMenuOpen((open) => !open)} className="min-h-11 gap-2.5">
          <ClipboardCheck className="size-4" /><span>{t('أدوات المعلم', 'Teaching tools')}</span>{(teacherMenuOpen || !!teacherSelectionMode) && <Check className="ms-auto size-4 text-[hsl(var(--gold))]" />}
        </DropdownMenuItem>}
        {meta?.kind === 'pdf' && <>
          <DropdownMenuItem data-testid="button-geometry-tools-fullscreen" onSelect={() => setGeometryPanelOpen((open) => !open)} className="min-h-11 gap-2.5">
            <Ruler className="size-4" /><span>{t('أدوات المسطرة والمنقلة والفرجار', 'Ruler, protractor and compass')}</span>{geometryPanelOpen && <Check className="ms-auto size-4 text-[hsl(var(--gold))]" />}
          </DropdownMenuItem>
          {geometryTools?.tool && (() => {
            const canLock = canLockGeometryTool(geometryTools);
            const change = geometryLockChange(geometryTools.locked, canLock);
            const label = geometryTools.locked
              ? t('إلغاء قفل أداة القياس', 'Unlock the geometry guide')
              : canLock
                ? t('قفل الأداة وفعّل الرسم بالقلم', 'Lock the guide and enable pen drawing')
                : geometryTools.tool === 'protractor'
                  ? t('ضع رأس الزاوية من لوحة المنقلة أولًا', 'Set the protractor vertex in its panel first')
                  : t('حدّد المركز ونصف القطر من لوحة الفرجار أولًا', 'Set the compass center and radius in its panel first');
            return <DropdownMenuItem data-testid="button-geometry-lock-draw-fullscreen"
              disabled={!geometryTools.locked && !canLock}
              onSelect={() => { if (change) updateGeometryTools({ ...geometryTools, ...change }); }}
              className="min-h-11 gap-2.5">
              {geometryTools.locked ? <Unlock className="size-4" /> : <Lock className="size-4" />}<span>{label}</span>
            </DropdownMenuItem>;
          })()}
        </>}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // Always-mounted closed dialogs do not depend on scroll state. Memoizing the
  // layer keeps their provider/portal subtrees out of scroll-driven commits.
  const closedDialogLayer = useMemo(() => (
    <>
      <TeacherToolsMenu open={teacherMenuOpen} fullscreen={isFs} pdfActionsAvailable={meta?.kind === 'pdf'}
        onClose={() => setTeacherMenuOpen(false)}
        onSelect={startTeacherAction} onOpenScientificLibrary={() => { void onOpenScientificLibrary(); }} />
      <ExamQuestionDialog open={examQuestionOpen} onOpenChange={setExamQuestionOpen} onSave={(draft) => { void addExamQuestion(draft); }} />
      <AdvicePresentationDialog
        open={advicePresentationOpen}
        item={adviceItem}
        onOpenChange={setAdvicePresentationOpen}
        onAnother={chooseAnotherAdvice}
        onPrevious={adviceHistory.length ? previousAdvice : undefined}
        onSelectItem={selectAdvice}
      />
      <Suspense fallback={null}>
        <StickerLibraryDialog
          open={stickerLibraryOpen}
          onOpenChange={setStickerLibraryOpen}
          onInsert={async (file, crop) => {
            const inserted = await insertImageOnActivePage(file, crop);
            if (!inserted) throw new Error(t('تعذر إدراج الملصق. راجع رسالة الخطأ ثم حاول مرة أخرى.', 'The sticker was not inserted. Review the error and try again.'));
          }}
        />
      </Suspense>
      {shortcutOwner && <InspirationFloatingButton hidden={advicePresentationOpen} onOpen={() => { void chooseAdvice(); }} />}
    </>
  ), [
    teacherMenuOpen, isFs, meta?.kind, startTeacherAction, onOpenScientificLibrary,
    examQuestionOpen, addExamQuestion,
    advicePresentationOpen, adviceItem, chooseAnotherAdvice, previousAdvice, adviceHistory.length, selectAdvice,
    stickerLibraryOpen, insertImageOnActivePage, t,
    shortcutOwner, chooseAdvice,
  ]);

  const renderLeftQuickControl = (item: ReaderDrawerItemId) => {
    switch (item) {
      case 'whiteboard':
        return <IconBtn testId="button-toggle-whiteboard" label={layer === 'board' ? t('العودة إلى الصفحة', 'Back to PDF') : whiteboardBackground === 'dark' ? t('فتح السبورة السوداء', 'Open blackboard') : whiteboardBackground === 'custom' ? t('فتح السبورة بلون مخصص', 'Open custom-color whiteboard') : t('فتح السبورة البيضاء', 'Open whiteboard')} active={layer === 'board'} onClick={() => switchLayer(layer === 'page' ? 'board' : 'page')}><Presentation className="size-4" /></IconBtn>;
      case 'mini-whiteboard':
        return <IconBtn testId="button-mini-whiteboard-place"
          label={miniWhiteboardPlacementActive ? t('إيقاف إضافة مساحة سبورة مصغرة', 'Stop adding a Mini Whiteboard') : t('إضافة مساحة سبورة مصغرة إلى الصفحة', 'Add a Mini Whiteboard to this page')}
          active={miniWhiteboardPlacementActive}
          disabled={!meta || meta.kind !== 'pdf' || !miniWhiteboardState.hydrated}
          onClick={() => {
            setTeacherSelectionMode(null);
            setMiniWhiteboardPlacementActive((active) => !active);
          }}>
          <Plus className="size-4" />
        </IconBtn>;
      case 'calculator':
        return <IconBtn testId="button-open-calculator" label={t('الآلة الحاسبة', 'Calculator')} active={calc.open} onClick={calc.toggle}><CalcIcon className="size-4" /></IconBtn>;
      case 'stickers':
        return <IconBtn testId="button-open-sticker-library-fullscreen" label={t('مكتبة الملصقات', 'Sticker library')} disabled={!meta} onClick={() => setStickerLibraryOpen(true)}><Sticker className="size-4" /></IconBtn>;
      default:
        return null;
    }
  };

  const renderFullscreenZoomControl = (item: ReaderDrawerItemId) => {
    switch (item) {
      case 'zoom-in':
        return <button type="button" data-testid="button-fullscreen-zoom-in"
          aria-label={isPdfFullscreen ? zoomPickMode === 'in' ? t('إلغاء وضع التكبير عند نقطة', 'Cancel zoom-in point mode') : t('اختر نقطة لتكبيرها', 'Choose a point to zoom in') : t('تكبير الصفحة', 'Zoom in')}
          aria-description={isPdfFullscreen && zoomPickMode === 'in' ? t('المس نقطة في الصفحة للتكبير حولها. اضغط Escape أو الزر مرة أخرى للإلغاء.', 'Tap a page point to zoom around it. Press Escape or this button again to cancel.') : undefined}
          aria-pressed={isPdfFullscreen ? zoomPickMode === 'in' : undefined}
          title={isPdfFullscreen ? zoomPickMode === 'in' ? t('المس نقطة للتكبير · Escape للإلغاء', 'Tap a point to zoom in · Escape to cancel') : t('تكبير حول نقطة تختارينها', 'Zoom in around a point you choose') : t('تكبير الصفحة', 'Zoom in')}
          onClick={() => isPdfFullscreen ? setZoomPickMode((mode) => togglePdfZoomPickMode(mode, 'in')) : zoomBy(1.15)}
          disabled={zoomLocked}
          className={cn('grid h-14 w-14 shrink-0 touch-manipulation place-items-center rounded-xl text-current transition-colors active:scale-95', zoomPickMode === 'in' ? 'bg-[hsl(var(--gold)/0.2)] text-[hsl(var(--gold))]' : 'hover:bg-secondary hover:text-[hsl(var(--gold))]')}>
          <ZoomIn className="size-[22px] fullscreen-page-counter-icon" />
        </button>;
      case 'zoom-out':
        return <button type="button" data-testid="button-fullscreen-zoom-out"
          aria-label={isPdfFullscreen ? zoomPickMode === 'out' ? t('إلغاء وضع التصغير عند نقطة', 'Cancel zoom-out point mode') : t('اختر نقطة لتصغيرها', 'Choose a point to zoom out') : t('تصغير الصفحة', 'Zoom out')}
          aria-description={isPdfFullscreen && zoomPickMode === 'out' ? t('المس نقطة في الصفحة للتصغير حولها. اضغط Escape أو الزر مرة أخرى للإلغاء.', 'Tap a page point to zoom around it. Press Escape or this button again to cancel.') : undefined}
          aria-pressed={isPdfFullscreen ? zoomPickMode === 'out' : undefined}
          title={isPdfFullscreen ? zoomPickMode === 'out' ? t('المس نقطة للتصغير · Escape للإلغاء', 'Tap a point to zoom out · Escape to cancel') : t('تصغير حول نقطة تختارينها', 'Zoom out around a point you choose') : t('تصغير الصفحة', 'Zoom out')}
          onClick={() => isPdfFullscreen ? setZoomPickMode((mode) => togglePdfZoomPickMode(mode, 'out')) : zoomBy(1 / 1.15)}
          disabled={zoomLocked}
          className={cn('grid h-14 w-14 shrink-0 touch-manipulation place-items-center rounded-xl text-current transition-colors active:scale-95', zoomPickMode === 'out' ? 'bg-[hsl(var(--gold)/0.2)] text-[hsl(var(--gold))]' : 'hover:bg-secondary hover:text-[hsl(var(--gold))]')}>
          <ZoomOut className="size-[22px] fullscreen-page-counter-icon" />
        </button>;
      case 'zoom-lock':
        return <button type="button" data-testid="button-fullscreen-zoom-lock" aria-pressed={zoomLocked}
          aria-label={zoomLocked ? t('فتح قفل التكبير', 'Unlock zoom') : t('تثبيت التكبير الحالي', 'Lock current zoom')}
          title={zoomLocked ? t('فتح قفل التكبير', 'Unlock zoom') : t('تثبيت التكبير الحالي', 'Lock current zoom')}
          onClick={toggleZoomLock}
          className={cn('grid h-14 w-14 shrink-0 touch-manipulation place-items-center rounded-xl text-current transition-colors active:scale-95', zoomLocked ? 'bg-[hsl(var(--gold)/0.2)] text-[hsl(var(--gold))]' : 'hover:bg-secondary hover:text-[hsl(var(--gold))]')}>
          {zoomLocked ? <Lock className="size-[22px] fullscreen-page-counter-icon" /> : <Unlock className="size-[22px] fullscreen-page-counter-icon" />}
        </button>;
      case 'fit-width':
        return <button type="button" data-testid="button-fullscreen-fit-page" aria-label={t('ملاءمة العرض', 'Fit width')}
          title={t('ملاءمة عرض الصفحة الحالية', 'Fit the current page to width')}
          onClick={() => isPdfFullscreen ? fitCurrentPdfWidth() : applyFitMode('width')}
          disabled={zoomLocked}
          className="grid h-14 w-14 shrink-0 touch-manipulation place-items-center rounded-xl text-current transition-colors hover:bg-secondary hover:text-[hsl(var(--gold))] active:scale-95">
          <ArrowLeftRight className="size-[22px] fullscreen-page-counter-icon" />
        </button>;
      default:
        return null;
    }
  };

  const renderFullscreenRotationControl = (item: ReaderDrawerItemId) => {
    switch (item) {
      case 'rotate-left':
      case 'rotate-right': {
        const degrees = item === 'rotate-left' ? -90 : 90;
        return <button type="button" data-testid={item === 'rotate-left' ? 'button-page-rotate-left' : 'button-page-rotate-right'}
          aria-label={item === 'rotate-left' ? t('تدوير الصفحة 90 درجة لليسار', 'Rotate page 90 degrees left') : t('تدوير الصفحة 90 درجة لليمين', 'Rotate page 90 degrees right')}
          title={t('ضغطة: الصفحة الحالية · ضغط مطوّل: كل الصفحات', 'Tap: current page · hold: all pages')}
          onPointerDown={(event) => beginRotationPress(degrees, event)}
          onPointerMove={moveRotationPress}
          onPointerUp={() => endRotationPress()}
          onPointerCancel={() => endRotationPress(true)}
          onContextMenu={(event) => event.preventDefault()}
          onClick={() => clickRotation(degrees)}
          className="grid h-14 w-14 shrink-0 touch-manipulation place-items-center rounded-xl text-current transition-colors hover:bg-secondary hover:text-[hsl(var(--gold))] active:scale-95">
          {item === 'rotate-left' ? <RotateCcw className="size-[22px] fullscreen-page-counter-icon" /> : <RotateCw className="size-[22px] fullscreen-page-counter-icon" />}
        </button>;
      }
      case 'rotate-custom':
        return <Popover key="rotate-custom">
          <PopoverTrigger asChild>
            <button type="button" data-testid="button-page-custom-rotation"
              aria-label={t('زاوية دوران مخصصة', 'Custom page rotation')}
              title={t(`زاوية الدوران ${currentPageRotation} درجة`, `Page rotation ${currentPageRotation} degrees`)}
              className="grid h-14 w-14 shrink-0 touch-manipulation place-items-center rounded-xl text-current transition-colors hover:bg-secondary hover:text-[hsl(var(--gold))] active:scale-95">
              <span className="relative grid place-items-center"><RotateCw className="size-[22px] fullscreen-page-counter-icon" /><span className="absolute -end-2 -bottom-2 rounded-full bg-background px-1 text-[9px] font-semibold">{currentPageRotation}°</span></span>
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" align="end" dir="rtl" className="w-64 space-y-3">
            <div>
              <p className="text-sm font-semibold">{t('تدوير مخصص', 'Custom rotation')}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t('أدخل زاوية من 0 إلى 359.9 درجة.', 'Enter an angle from 0 to 359.9 degrees.')}</p>
            </div>
            <label className="flex items-center gap-2">
              <input data-testid="input-page-custom-rotation" type="number" min="0" max="359.9" step="1"
                value={pageRotationDraft}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isFinite(value)) setPageRotationDraft(Math.max(0, Math.min(359.9, value)));
                }}
                onBlur={() => setPageRotation(pageRotationDraft)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                  if (event.key === 'Escape') setPageRotationDraft(currentPageRotation);
                }}
                className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-ring" />
              <span className="text-sm text-muted-foreground">°</span>
            </label>
            <button type="button" data-testid="button-page-rotation-reset" onClick={() => setPageRotation(0)}
              className="h-10 w-full rounded-lg border border-border bg-background text-sm font-medium hover:bg-secondary">
              {t('إعادة الدوران إلى 0°', 'Reset rotation')}
            </button>
          </PopoverContent>
        </Popover>;
      default:
        return null;
    }
  };

  const toolbarEvents = useStableEventHandlers({
    onPaletteChange: (colors: string[]) => updateActiveColorPalette(colors),
    onPreciseWidth: (width: number) => pickPreciseWidth(width),
    onQuickColor: (color: string, opacity?: number) => pickQuickColor(color, opacity),
    onShapeToolStyleChange: (shape: ShapeTool, patch: Partial<ShapeToolStyle>) => updateShapeToolStyle(shape, patch),
    onApplyShapeStyleToAll: (style: ShapeToolStyle) => applyShapeStyleToAll(style),
    onDrawingProfileChange: (id: DrawingProfileId, patch: Partial<DrawingToolProfile>) => updateDrawingProfile(id, patch),
    onProfileQuickSize: (id: DrawingProfileId, index: number) => pickProfileQuickSize(id, index),
    onProfilePreciseWidth: (id: DrawingProfileId, width: number) => pickProfilePreciseWidth(id, width),
    onOpenBrushStudio: (family: BrushStudioFamily | 'all') => openBrushStudio(family),
    onBrushStudioFamilyFilterChange: (family: BrushStudioFamily | 'all') => changeBrushStudioFamily(family),
    onAddBrushStudioPreset: (preset: BrushStudioPreset) => addBrushStudio(preset),
    onRemoveBrushStudioPreset: (preset: BrushStudioPreset) => removeBrushStudio(preset),
    onMoveBrushStudioPreset: (preset: BrushStudioPreset, direction: -1 | 1) => moveBrushStudio(preset, direction),
    onUseBrushStudioPreset: (preset: BrushStudioPreset) => useBrushStudioPreset(preset),
    onPenPreset: (index: number) => choosePenPreset(index),
    onBrush: (brush: Brush) => pickBrush(brush),
    onColor: (color: string) => pickColor(color),
    onPenColor: (color: string) => pickPenColor(color),
    onLevel: (level: number) => pickLevel(level),
    onMainToolbarAction: (item: MainToolbarItem) => invokeMainToolbarAction(item),
    onHighlightOpacity: (opacity: number) => updateActiveDrawingProfile({ opacity }),
    onPresentation: (next: ToolbarPresentation) => setToolbarPresentation({
      ...next,
      theme: next.theme === resolvedToolbarPresentation.theme ? toolbarPresentation.theme : next.theme,
    }),
    onOpenCustomizeToolbar: () => goSettings('toolbar-customize'),
    onTeacherTools: () => {
      stopPresenter();
      setTeacherMenuOpen((open) => !open);
    },
    onHideBrushStudioPreset: (preset: BrushStudioPreset) => hideBrushStudio(preset, true),
    onUnhideBrushStudioPreset: (preset: BrushStudioPreset) => hideBrushStudio(preset, false),
    onEraserMode: (mode: EraserMode) => setPrefs((current) => ({ ...current, eraserMode: mode })),
    onEraserOnlyHighlighter: (enabled: boolean) => setPrefs((current) => ({ ...current, eraserOnlyHighlighter: enabled })),
    onEraserSensitivity: (value: number) => setPrefs((current) => ({ ...current, eraserSensitivity: value })),
    onEraserPressureEnabled: (enabled: boolean) => setPrefs((current) => ({
      ...current, eraserPressureEnabled: pressureCapability === 'available' && enabled,
    })),
    onClearCurrentPageAnnotations: () => setAnnotationClearPrompt('page'),
    onClearAllDocumentAnnotations: () => setAnnotationClearPrompt(meta?.kind === 'pdf' ? 'pdf' : 'document'),
    onRestoreDocumentAnnotations: () => {
      if (meta?.kind === 'pdf') void restoreClearedPdfAnnotations();
      else void restoreDocumentAnnotations();
    },
    onExportAnnotatedPdf: () => setPdfAnnotationExportOpen(true),
    onShape: (shape: ShapeTool) => setTool(shape),
    onPresenterStyle: (style: PointerStyle) => remote.setPresenter({ style }),
    onPresenterSize: (size: number) => remote.setPresenter({ size }),
    onPresenterColor: (color: string) => remote.setPresenter({ color }),
    onPresenterTrailDuration: (seconds: number) => remote.setPresenter({ trailDurationSeconds: seconds }),
    onToggleDot: () => remote.setPresenter({ visible: !dotVisible }),
    onToggleGeometryTools: () => setGeometryPanelOpen((open) => !open),
    onZoomIn: () => zoomBy(1.15),
    onZoomOut: () => zoomBy(1 / 1.15),
    onFitWidth: () => applyFitMode('width'),
    onFitPage: () => applyFitMode('page'),
    onOpenSettings: () => goSettings('shortcuts'),
    onOpenPenSettings: () => goSettings('tact'),
    onOpenToolbarSettings: () => goSettings('radial'),
    onToggleFiles: () => setFilesOpen((open) => !open),
    onToggleBoard: () => switchLayer(layer === 'board' ? 'page' : 'board'),
    onTogglePreviousTool: () => {
      const next = toggleToolPair(toolSelectionPairRef.current);
      if (next.current !== prefs.tool) setTool(next.current);
    },
    onOpenStickerLibrary: () => setStickerLibraryOpen(true),
    onOpenScrollSettings: () => goSettings('pdf'),
    onNextPage: () => stepPage(1),
    onPrevPage: () => stepPage(-1),
    onHideToolbar: () => setTb((current) => ({ ...current, hidden: true })),
    onScrollPreset: (preset: ScrollPreset) => setScrollSettings({ ...scrollSettings, preset }),
    onPenSize: (level: number) => setPrefs((current) => ({ ...current, level })),
    onToolbarOpacity: (opacity: number) => setToolbarPresentation((current) => ({ ...current, opacity })),
  });
  const quickControlCenterProps = useMemo<QuickControlCenterProps>(() => ({
    inputMode,
    onInputMode: switchInputMode,
    scrollPreset: scrollSettings.preset,
    onScrollPreset: toolbarEvents.onScrollPreset,
    penSize: prefs.level,
    onPenSize: toolbarEvents.onPenSize,
    toolbarOpacity: toolbarPresentation.opacity,
    onToolbarOpacity: toolbarEvents.onToolbarOpacity,
    calculatorVisible: calc.open,
    onToggleCalculator: calc.toggle,
    laserVisible: presenterOn,
    onToggleLaser: togglePresenter,
    onOpenSettings: goSettings,
  }), [
    inputMode, switchInputMode, scrollSettings.preset, toolbarEvents.onScrollPreset,
    prefs.level, toolbarEvents.onPenSize, toolbarPresentation.opacity, toolbarEvents.onToolbarOpacity,
    calc.open, calc.toggle, presenterOn, togglePresenter, goSettings,
  ]);

  const activeNativePenStyle = useMemo(() => ({
    color: prefs.tool === 'highlight'
      ? drawingToolSettings.profiles.highlight.color
      : drawingToolSettings.profiles[prefs.brush].color,
    width: prefs.tool === 'highlight'
      ? drawingToolSettings.profiles.highlight.width
      : drawingToolSettings.profiles[prefs.brush].width,
    opacity: prefs.tool === 'highlight'
      ? drawingToolSettings.profiles.highlight.opacity
      : drawingToolSettings.profiles[prefs.brush].opacity,
    pressureModeEnabled: penSettings.pressureMode === 'auto',
    pressureSensitivity: prefs.tool === 'highlight'
      ? drawingToolSettings.profiles.highlight.pressureSensitivity
      : drawingToolSettings.profiles[prefs.brush].pressureSensitivity,
    brush: prefs.brush,
    brushPresetId: activeBrushPresetId,
    smoothing: effectivePenSettings.smoothing,
    stabilizer: effectivePenSettings.stabilizer,
    speedPreset: penSettings.speedPreset,
    lowLatency: penSettings.lowLatency,
    handwritingEnhancement: penSettings.handwritingEnhancement,
    smartShapesEnabled: smartShapeSettings.enabled,
    smartShapeHoldDelayMs: smartShapeSettings.holdDelayMs,
    smartShapeSensitivity: smartShapeSettings.sensitivity,
  }), [
    activeBrushPresetId, drawingToolSettings, effectivePenSettings, penSettings.lowLatency,
    penSettings.handwritingEnhancement, penSettings.pressureMode, penSettings.speedPreset, prefs.brush, prefs.tool,
    smartShapeSettings.enabled, smartShapeSettings.holdDelayMs, smartShapeSettings.sensitivity,
  ]);
  const activeNativeShapeStyle = useMemo(() => {
    if (!SHAPE_TOOLS.includes(prefs.tool)) return null;
    const style = shapeToolStyle(shapeToolSettings, prefs.tool as ShapeTool);
    return {
      opacity: Math.max(0, Math.min(1, prefs.shapeOpacity / 100)),
      color: style.color,
      width: style.width,
      lineStyle: style.lineStyle,
      strokeOpacity: style.strokeOpacity,
      filled: style.filled,
      fillColor: style.fillColor,
      fillOpacity: style.fillOpacity,
    };
  }, [prefs.shapeOpacity, prefs.tool, shapeToolSettings]);

  const launchAndroidNativePdf = useCallback(async () => {
    if (!pdf || !meta || meta.kind !== 'pdf' || !nativeViewportId) return;
    setAndroidNativePdfBusy(true);
    try {
      const annotationLayer = layer;
      const boardSourceSignature = nativeBoardSourceSignature;
      const nativeMiniWhiteboards = annotationLayer === 'page'
        ? await resolveNativeMiniWhiteboardBackgrounds(miniWhiteboardExtensions)
        : [];
      const blob = annotationLayer === 'board'
        ? await createAndroidNativeWhiteboardPdf(whiteboardPages.map((info) => ({
          ...info,
          appearance: resolveWhiteboardPageAppearance(defaultBoardAppearance, info),
        })))
        : await getBlob(docId);
      if (!blob) throw new Error('بيانات PDF غير موجودة في المكتبة المحلية.');
      const readerElement = containerRef.current;
      const rect = readerElement?.getBoundingClientRect();
      const viewportBounds = rect ? {
        zIndex: nativeViewportZIndex,
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        devicePixelRatio: window.devicePixelRatio || 1,
      } : undefined;
      await openAndroidNativePdfPreview({
        blob,
        fileName: annotationLayer === 'board' ? `${meta.title}-whiteboard.pdf` : meta.title,
        pageNumber: Math.min(page, annotationLayer === 'board' ? whiteboardPages.length : page),
        docId,
        annotationLayer,
        annotationDocId: annotationLayer === 'board' ? sharedWhiteboardIdRef.current ?? docId : docId,
        viewportId: nativeViewportId,
        viewportBounds,
        penStyle: {
          tool: prefs.tool === 'highlight' ? 'highlight' : prefs.tool === 'pencil' ? 'pencil' : 'pen',
          color: activeNativePenStyle.color,
          width: activeNativePenStyle.width,
          opacity: activeNativePenStyle.opacity,
          eraserMode: prefs.eraserMode,
          eraserSensitivity: prefs.eraserSensitivity,
          eraserOnlyHighlighter: prefs.eraserOnlyHighlighter,
          eraserPressureEnabled: prefs.eraserPressureEnabled,
          brush: activeNativePenStyle.brush,
          pressureModeEnabled: activeNativePenStyle.pressureModeEnabled,
          pressureSensitivity: activeNativePenStyle.pressureSensitivity,
          brushPresetId: activeNativePenStyle.brushPresetId,
          smoothing: activeNativePenStyle.smoothing,
          stabilizer: activeNativePenStyle.stabilizer,
          speedPreset: activeNativePenStyle.speedPreset,
          lowLatency: activeNativePenStyle.lowLatency,
          handwritingEnhancement: activeNativePenStyle.handwritingEnhancement,
          smartShapesEnabled: activeNativePenStyle.smartShapesEnabled,
          smartShapeHoldDelayMs: activeNativePenStyle.smartShapeHoldDelayMs,
          smartShapeSensitivity: activeNativePenStyle.smartShapeSensitivity,
          highlightBehindInk,
          shapeStyle: activeNativeShapeStyle,
          fitMode: resolveAndroidNativePdfFitMode(fit),
          fitPageNumber: fit === 'width'
            ? fitWidthReferencePage.current
            : fitPageReferencePage.current,
          pageRotation: pageSettings.rotation,
          rotationByPage: pageSettings.rotationByPage,
          anchorPage: initialLayerView.anchorPage ?? page,
          anchorOffset: initialLayerView.anchorOffset ?? 0,
          zoom: fit ? 1 : zoom,
        },
      });
      if (annotationLayer === 'page' && !setAndroidNativePdfMiniWhiteboards(nativeViewportId, nativeMiniWhiteboards)) {
        throw new Error('العارض الأصلي لم يقبل إعدادات السبورات المصغرة.');
      }
      setAndroidNativePdfAttached(true);
      setAndroidNativePdfLayer(annotationLayer);
      if (annotationLayer === 'board') nativeBoardSourceSignatureRef.current = boardSourceSignature;
      toast({
        title: t('فتح العارض الأصلي داخل مساحة العمل', 'Opened the native viewer in the workspace'),
        description: t(
          'تظل أشرطة مساحة العمل ظاهرة فوق العرض الأصلي.',
          'Workspace controls remain available above the native page view.',
        ),
      });
    } catch (error) {
      setAndroidNativePdfAttached(false);
      setAndroidNativePdfLayer(null);
      toast({
        title: t('تعذر فتح العارض الأصلي', 'Could not open the native viewer'),
        description: (error as Error)?.message ?? String(error),
        variant: 'destructive',
      });
    } finally {
      setAndroidNativePdfBusy(false);
    }
  }, [
    activeBrushPresetId, activeNativePenStyle, activeNativeShapeStyle, defaultBoardAppearance, docId, fit, layer,
    miniWhiteboardExtensions, nativeBoardSourceSignature,
    initialLayerView.anchorOffset, initialLayerView.anchorPage, meta, nativeViewportId,
    nativeViewportZIndex, page, pageSettings.rotation, pageSettings.rotationByPage, pdf, t, toast, whiteboardPages, zoom,
  ]);

  useLayoutEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()) return;
    const reactPageGestureNeedsPdfJs = meta?.kind === 'pdf' && layer === 'page' && (
      (presenterOn && !androidSourceScopedPresenter)
      || remote.presenter.visible
    );
    const active = androidNativePdfPreference === 'native'
      && meta?.kind === 'pdf'
      && (layer === 'page' || layer === 'board')
      && androidNativePdfAttached
      && androidNativePdfLayer === layer
      && !reactPageGestureNeedsPdfJs;
    const updateViewport = () => {
      const element = containerRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const bounds = {
        zIndex: nativeViewportZIndex,
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        devicePixelRatio: window.devicePixelRatio || 1,
      };
      updateAndroidNativePdfViewport(
        nativeViewportId,
        bounds,
        active && rect.width > 0 && rect.height > 0,
      );
      setAndroidNativePdfPageSelection({
        viewportId: nativeViewportId,
        mode: active && layer === 'page' && teacherSelectionMode
          ? teacherSelectionMode === 'crop' ? 'teacher-crop' : 'teacher-cover'
          : active && layer === 'page' && translatorSelectionActive
            ? translatorForceOcr ? 'translator-ocr' : 'translator-text'
            : 'none',
        shape: teacherSelectionMode ? teacherSelectionShape : 'rectangle',
        allowTouch: active && (teacherSelectionMode === 'crop' || translatorSelectionActive),
      });
      if (active) {
        setAndroidNativePdfViewportTool({
          viewportId: nativeViewportId,
          tool: prefs.tool,
          temporarySelection: prefs.tool === 'select' && temporarySelectionReturnStyle !== null,
          color: activeNativePenStyle.color,
          width: activeNativePenStyle.width,
          brush: activeNativePenStyle.brush,
          eraserMode: prefs.eraserMode,
          eraserSensitivity: prefs.eraserSensitivity,
          eraserOnlyHighlighter: prefs.eraserOnlyHighlighter,
          eraserPressureEnabled: prefs.eraserPressureEnabled,
          opacity: activeNativePenStyle.opacity,
          pressureModeEnabled: activeNativePenStyle.pressureModeEnabled,
          pressureSensitivity: activeNativePenStyle.pressureSensitivity,
          brushPresetId: activeNativePenStyle.brushPresetId,
          smoothing: activeNativePenStyle.smoothing,
          stabilizer: activeNativePenStyle.stabilizer,
          speedPreset: activeNativePenStyle.speedPreset,
          lowLatency: activeNativePenStyle.lowLatency,
          handwritingEnhancement: activeNativePenStyle.handwritingEnhancement,
          smartShapesEnabled: activeNativePenStyle.smartShapesEnabled,
          smartShapeHoldDelayMs: activeNativePenStyle.smartShapeHoldDelayMs,
          smartShapeSensitivity: activeNativePenStyle.smartShapeSensitivity,
          shapeStyle: activeNativeShapeStyle,
           highlightBehindInk,
          zoomEnabled: !zoomLocked,
        });
        setAndroidNativePdfGeometryGuide({
          viewportId: nativeViewportId,
          guide: geometryTools?.tool ? geometryTools : null,
          inputMode,
          allowTouch: inputMode === 'write' && (!androidAutoInputRouting || androidFingerWritingEnabled),
        });
        if (androidNativePdfAttached) {
          setAndroidNativePdfViewportPageRotations(
            nativeViewportId,
            layer === 'board' ? 0 : pageSettings.rotation,
            layer === 'board' ? {} : pageSettings.rotationByPage,
          );
          setAndroidNativePdfViewportFitMode(
            nativeViewportId,
            resolveAndroidNativePdfFitMode(fit),
            fit === 'width' ? fitWidthReferencePage.current : fitPageReferencePage.current,
          );
        }
      }
    };
    updateViewport();
    const element = containerRef.current;
    const observer = typeof ResizeObserver !== 'undefined' && element
      ? new ResizeObserver(updateViewport)
      : null;
    if (element) observer?.observe(element);
    window.addEventListener('resize', updateViewport);
    document.addEventListener('scroll', updateViewport, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateViewport);
      document.removeEventListener('scroll', updateViewport, true);
    };
  }, [
    activeNativePenStyle, activeNativeShapeStyle, androidNativePdfAttached, androidNativePdfLayer, androidNativePdfPreference, androidSourceScopedPresenter, box.h, box.w,
    androidAutoInputRouting, androidFingerWritingEnabled, geometryTools, inputMode,
    highlightBehindInk,
    fit, fitRequest, layer, meta?.kind, nativeViewportId,
    pageSettings.rotation, pageSettings.rotationByPage,
    miniWhiteboardPlacementActive, miniWhiteboardResizeActive, nativeViewportLayoutRevision, nativeViewportZIndex,
    presenterOn, prefs.eraserMode, prefs.eraserSensitivity, teacherSelectionShape,
    prefs.eraserOnlyHighlighter, prefs.eraserPressureEnabled, prefs.tool, zoomLocked, temporarySelectionReturnStyle,
    remote.presenter.visible, teacherSelectionMode, translatorForceOcr, translatorSelectionActive,
  ]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()) return;
    const onNativeGeometryGuideChanged = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string;
        docId?: string;
        guide?: GeometryToolState;
      }>).detail;
      if (detail?.viewportId !== nativeViewportId || detail.docId !== docId
        || !detail.guide?.tool
      ) return;
      setGeometryTools(detail.guide);
    };
    window.addEventListener('aew:native-pdf-geometry-guide-change', onNativeGeometryGuideChanged);
    return () => window.removeEventListener('aew:native-pdf-geometry-guide-change', onNativeGeometryGuideChanged);
  }, [docId, nativeViewportId]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()
      || (!teacherSelectionMode && !translatorSelectionActive)
    ) return;
    const onNativePageRegionSelected = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string;
        docId?: string;
        layer?: Layer;
        page?: number;
        mode?: string;
        points?: unknown;
        pageWidth?: number;
        pageHeight?: number;
      }>).detail;
      if (detail?.viewportId !== nativeViewportId || detail.docId !== docId
        || !Number.isInteger(detail.page) || (detail.page ?? 0) < 1
        || (meta && (detail.page ?? 0) > meta.pageCount)
        || !Number.isFinite(detail.pageWidth) || (detail.pageWidth ?? 0) <= 0
        || !Number.isFinite(detail.pageHeight) || (detail.pageHeight ?? 0) <= 0
        || !Array.isArray(detail.points) || detail.points.length < 6
        || detail.points.length > 2_400 || detail.points.length % 2 !== 0
        || !detail.points.every((value) => typeof value === 'number' && Number.isFinite(value))
      ) return;
      if (teacherSelectionMode) {
        const expectedTeacherMode = teacherSelectionMode === 'crop' ? 'teacher-crop' : 'teacher-cover';
        if (detail.mode !== expectedTeacherMode) return;
        if (teacherSelectionMode === 'crop') {
          const requestId = ++nativeTeacherCropRequestIdRef.current;
          const cropRequest = {
            id: requestId,
            docId,
            points: detail.points as number[],
            pageNumber: detail.page!,
            pageWidth: detail.pageWidth!,
            pageHeight: detail.pageHeight!,
          };
          pendingNativeTeacherCropRef.current = cropRequest;
          const accepted = renderAndroidNativePdfTeacherCrop({
            viewportId: nativeViewportId,
            requestId,
            pageNumber: cropRequest.pageNumber,
            points: cropRequest.points,
            pageWidth: cropRequest.pageWidth,
            pageHeight: cropRequest.pageHeight,
          });
          setTeacherSelectionMode(null);
          if (!accepted) {
            pendingNativeTeacherCropRef.current = null;
            toast({ title: t('تعذر قص المنطقة من العارض الأصلي.', 'Could not crop the selected area natively.'), variant: 'destructive' });
          }
          return;
        }
        void finishTeacherSelection(
          teacherSelectionMode,
          detail.points as number[],
          detail.page!,
          detail.pageWidth!,
          detail.pageHeight!,
          0,
        );
        return;
      }
      const expectedMode = translatorForceOcr ? 'translator-ocr' : 'translator-text';
      if (!translatorSelectionActive || detail.mode !== expectedMode) return;
      navigationPageRef.current = detail.page!;
      setPage(detail.page!);
      setPageInput(String(detail.page));
      setNativePdfTextSelectionProcessing(true);
      const request: NativePdfTextSelectionRequest = {
        id: ++nativePdfTextSelectionRequestIdRef.current,
        docId,
        pageNumber: detail.page!,
        points: detail.points as number[],
        pageWidth: detail.pageWidth!,
        pageHeight: detail.pageHeight!,
        forceOcr: true,
      };
      if (translatorForceOcr || isNativePdfSelectionTilted(request.points)) {
        requestNativePdfOcrImage(request);
        return;
      }
      pendingNativePdfTextSelectionsRef.current.clear();
      pendingNativePdfTextSelectionsRef.current.set(request.id, request);
      const accepted = extractAndroidNativePdfTextRegion({
        viewportId: nativeViewportId,
        requestId: request.id,
        pageNumber: request.pageNumber,
        points: request.points,
        pageWidth: request.pageWidth,
        pageHeight: request.pageHeight,
      });
      if (!accepted) {
        pendingNativePdfTextSelectionsRef.current.delete(request.id);
        setNativePdfTextSelectionProcessing(false);
        toast({ title: t('تعذر بدء استخراج النص محليًا.', 'Could not start local text extraction.'), variant: 'destructive' });
      }
    };
    window.addEventListener('aew:native-pdf-page-region-selected', onNativePageRegionSelected);
    return () => window.removeEventListener('aew:native-pdf-page-region-selected', onNativePageRegionSelected);
  }, [
    docId, finishTeacherSelection, meta, nativeViewportId, page,
    requestNativePdfOcrImage, teacherSelectionMode, toast, t, translatorForceOcr, translatorSelectionActive,
  ]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()) return;
    const onNativeTeacherCropResult = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string;
        docId?: string;
        requestId?: number;
        imageBase64?: string;
        error?: string | null;
      }>).detail;
      if (detail?.viewportId !== nativeViewportId || detail.docId !== docId
        || !Number.isInteger(detail.requestId)
      ) return;
      const pending = pendingNativeTeacherCropRef.current;
      if (!pending || pending.id !== detail.requestId || pending.docId !== docId) return;
      pendingNativeTeacherCropRef.current = null;
      const imageBase64 = typeof detail.imageBase64 === 'string' ? detail.imageBase64 : '';
      if (!imageBase64 || imageBase64.length > 12_000_000) {
        toast({
          title: t('تعذر تجهيز صورة القصاصة من العارض الأصلي.', 'Could not prepare the crop image from the native viewer.'),
          description: detail.error ?? undefined,
          variant: 'destructive',
        });
        return;
      }
      void finishTeacherSelection(
        'crop',
        pending.points,
        pending.pageNumber,
        pending.pageWidth,
        pending.pageHeight,
        0,
        `data:image/png;base64,${imageBase64}`,
      );
    };
    window.addEventListener('aew:native-pdf-teacher-crop-result', onNativeTeacherCropResult);
    return () => window.removeEventListener('aew:native-pdf-teacher-crop-result', onNativeTeacherCropResult);
  }, [docId, finishTeacherSelection, nativeViewportId, t, toast]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()) return;
    const onNativeTextExtractionResult = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string;
        docId?: string;
        requestId?: number;
        text?: string;
        error?: string | null;
      }>).detail;
      if (detail?.viewportId !== nativeViewportId || detail.docId !== docId
        || !Number.isInteger(detail.requestId)
      ) return;
      const requestId = detail.requestId!;
      const pending = pendingNativePdfTextSelectionsRef.current.get(requestId);
      if (!pending || requestId !== nativePdfTextSelectionRequestIdRef.current) return;
      pendingNativePdfTextSelectionsRef.current.delete(requestId);
      const text = typeof detail.text === 'string' ? detail.text.trim() : '';
      if (text) {
        useDictionaryFromPage(text, 'pdf-text');
        return;
      }
      if (!translatorSelectionActive || translatorForceOcr) {
        setNativePdfTextSelectionProcessing(false);
        return;
      }
      setNativePdfTextSelectionProcessing(true);
      requestNativePdfOcrImage({ ...pending, forceOcr: true });
    };
    window.addEventListener('aew:native-pdf-text-extraction-result', onNativeTextExtractionResult);
    return () => window.removeEventListener('aew:native-pdf-text-extraction-result', onNativeTextExtractionResult);
  }, [docId, nativeViewportId, requestNativePdfOcrImage, translatorForceOcr, translatorSelectionActive, useDictionaryFromPage]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()) return;
    const onNativeOcrImageResult = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string;
        docId?: string;
        requestId?: number;
        imageBase64?: string;
        error?: string | null;
      }>).detail;
      if (detail?.viewportId !== nativeViewportId || detail.docId !== docId
        || !Number.isInteger(detail.requestId)
      ) return;
      const requestId = detail.requestId!;
      const pending = pendingNativePdfTextSelectionsRef.current.get(requestId);
      if (!pending || requestId !== nativePdfTextSelectionRequestIdRef.current) return;
      pendingNativePdfTextSelectionsRef.current.delete(requestId);
      const imageBase64 = typeof detail.imageBase64 === 'string' ? detail.imageBase64 : '';
      if (!translatorSelectionActive || !imageBase64 || imageBase64.length > 4_000_000) {
        setNativePdfTextSelectionProcessing(false);
        if (translatorSelectionActive) {
          handleNativePdfTextSelectionError(
            t('تعذر تجهيز صورة المنطقة للمسح المحلي.', 'Could not prepare the selected area for local OCR.'),
          );
        }
        return;
      }
      setNativePdfTextSelectionRequest({
        ...pending,
        forceOcr: true,
        ocrImageDataUrl: `data:image/jpeg;base64,${imageBase64}`,
      });
    };
    window.addEventListener('aew:native-pdf-ocr-image-result', onNativeOcrImageResult);
    return () => window.removeEventListener('aew:native-pdf-ocr-image-result', onNativeOcrImageResult);
  }, [docId, handleNativePdfTextSelectionError, nativeViewportId, t, translatorSelectionActive]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()) return;
    const onNativePageChanged = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string;
        docId?: string;
        page?: number;
        pageCount?: number;
        anchorPage?: number;
        anchorOffset?: number;
        zoom?: number;
      }>).detail;
      if (detail?.viewportId !== nativeViewportId || detail.docId !== docId
        || !Number.isInteger(detail.page) || (detail.page ?? 0) < 1) return;
      const anchorPage = Number.isInteger(detail.anchorPage) && (detail.anchorPage ?? 0) > 0
        ? detail.anchorPage!
        : detail.page!;
      const anchorOffset = Number.isFinite(detail.anchorOffset)
        ? Math.max(0, Math.min(1, detail.anchorOffset!))
        : 0;
      const zoomUpdate = Number.isFinite(detail.zoom) && (detail.zoom ?? 0) >= 0.6 && (detail.zoom ?? 0) <= 5
        ? { zoom: detail.zoom! }
        : {};
      navigationPageRef.current = detail.page!;
      setPage(detail.page!);
      setPageInput(String(detail.page));
      if (zoomUpdate.zoom !== undefined) setZoom(zoomUpdate.zoom);
      viewDataRef.current = { ...viewDataRef.current, page: detail.page!, anchorPage, anchorOffset, ...zoomUpdate };
      rememberLayerView({ page: detail.page!, anchorPage, anchorOffset, ...zoomUpdate });
      onNativeScrollAnchor?.(pane, docId, anchorPage, anchorOffset);
    };
    window.addEventListener('aew:native-pdf-page-change', onNativePageChanged);
    return () => window.removeEventListener('aew:native-pdf-page-change', onNativePageChanged);
  }, [docId, nativeViewportId, onNativeScrollAnchor, pane, rememberLayerView]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()
      || androidNativePdfPreference !== 'native' || layer !== 'page' || meta?.kind !== 'pdf') return;
    const geometryCollector = createNativePdfPageGeometryCollector();
    const applyNativeGeometry = (resolvedSizes: Size[]) => {
      known.current = new Uint8Array(resolvedSizes.length).fill(1);
      measuredSizes.current = new Map(resolvedSizes.map((size, index) => [index, size]));
      storedSizes.current = resolvedSizes.map((size) => [size.w, size.h] as [number, number]);
      writeJSON(sizeKey(docId), storedSizes.current);
      setSizes(resolvedSizes);
      setMeta((current) => current?.kind === 'pdf'
        ? {
          ...current,
          pageCount: resolvedSizes.length,
          pageWidth: resolvedSizes[0]!.w,
          pageHeight: resolvedSizes[0]!.h,
        }
        : current);
      setPage((current) => Math.min(current, resolvedSizes.length));
      setPageInput((current) => String(Math.min(Number(current) || 1, resolvedSizes.length)));
    };
    const onNativePageGeometryChanged = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string;
        docId?: string;
        totalPageCount?: unknown;
        chunkIndex?: unknown;
        chunkCount?: unknown;
        pageStart?: unknown;
        pageSizes?: unknown;
      }>).detail;
      if (!detail) return;
      const pageGeometry = geometryCollector.accept(detail, nativeViewportId, docId);
      if (pageGeometry) applyNativeGeometry(pageGeometry.map(({ width, height }) => roundPageSize(width, height)));
    };
    window.addEventListener('aew:native-pdf-page-geometry-change', onNativePageGeometryChanged);
    return () => {
      window.removeEventListener('aew:native-pdf-page-geometry-change', onNativePageGeometryChanged);
      geometryCollector.reset();
    };
  }, [androidNativePdfPreference, docId, layer, meta?.kind, nativeViewportId]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()) return;
    const onNativeZoomChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ viewportId?: string; docId?: string; zoom?: number; preserveFit?: boolean }>).detail;
      if (detail?.viewportId !== nativeViewportId || detail.docId !== docId
        || !Number.isFinite(detail.zoom) || (detail.zoom ?? 0) < 0.6 || (detail.zoom ?? 0) > 5) return;
      const nextZoom = detail.zoom!;
      if (!detail.preserveFit) setFit(null);
      setZoom(nextZoom);
      viewDataRef.current = {
        ...viewDataRef.current,
        zoom: nextZoom,
        ...(detail.preserveFit ? {} : { fit: null }),
      };
      rememberLayerView({ zoom: nextZoom, ...(detail.preserveFit ? {} : { fit: null }) });
    };
    window.addEventListener('aew:native-pdf-zoom-change', onNativeZoomChanged);
    return () => window.removeEventListener('aew:native-pdf-zoom-change', onNativeZoomChanged);
  }, [docId, nativeViewportId, rememberLayerView]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()) return;
    const onNativeSelectionChanged = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string;
        docId?: string;
        layer?: Layer | 'mini-whiteboard';
        page?: number;
        objectId?: unknown;
        objectIds?: unknown;
        extensionId?: string;
      }>).detail;
      if (detail?.viewportId !== nativeViewportId || detail.docId !== docId) return;
      if (detail.layer === 'mini-whiteboard' && layer === 'page'
        && typeof detail.extensionId === 'string' && detail.extensionId.length > 0
      ) {
        const key = miniWhiteboardInkStorageKey(docId, detail.extensionId);
        const ids = Array.isArray(detail.objectIds)
          ? detail.objectIds.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 240)
          : [];
        setSel({ key: ids.length ? key : '', ids });
        return;
      }
      if ((detail.layer ?? 'page') !== layer
        || !Number.isInteger(detail.page) || (detail.page ?? 0) < 1
        || (layer === 'board'
          ? (detail.page ?? 0) > whiteboardPages.length
          : meta && (detail.page ?? 0) > meta.pageCount)) return;
      if (Array.isArray(detail.objectIds)) {
        const ids = detail.objectIds.filter((id): id is string =>
          typeof id === 'string' && id.length > 0 && id.length <= 240);
        setSel({ key: ids.length ? annotationKeyFor(layer, detail.page!) : '', ids });
      } else if (typeof detail.objectId === 'string' && detail.objectId.length > 0 && detail.objectId.length <= 240) {
        setSel({ key: annotationKeyFor(layer, detail.page!), ids: [detail.objectId] });
      } else if (detail.objectId === null) {
        setSel({ key: '', ids: [] });
      }
    };
    window.addEventListener('aew:native-pdf-selection-change', onNativeSelectionChanged);
    return () => window.removeEventListener('aew:native-pdf-selection-change', onNativeSelectionChanged);
  }, [annotationKeyFor, docId, layer, meta, nativeViewportId, whiteboardPages.length]);

  useEffect(() => {
    const onNativeHandwritingRejected = () => toast({
      title: t('تغيرت الكتابة المحددة قبل حفظ التحويل', 'The selected handwriting changed before saving'),
      description: t('حدد الحبر مرة أخرى ثم أعد التحويل.', 'Select the ink again and retry the conversion.'),
      variant: 'destructive',
    });
    window.addEventListener('aew:native-handwriting-confirmation-rejected', onNativeHandwritingRejected);
    return () => window.removeEventListener('aew:native-handwriting-confirmation-rejected', onNativeHandwritingRejected);
  }, [t, toast]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()
      || androidNativePdfPreference !== 'native' || (layer !== 'page' && layer !== 'board')
      || androidNativePdfLayer !== layer) return;
    const onNativeToolChanged = (event: Event) => {
      const detail = (event as CustomEvent<{
        viewportId?: string;
        docId?: string;
        tool?: string;
        returnStyle?: TemporarySelectionReturnStyle;
      }>).detail;
      if (detail?.viewportId !== nativeViewportId || detail.docId !== docId) return;
      if (detail.tool === 'select') {
        const style = detail.returnStyle;
        if (style && (style.type === 'pen' || style.type === 'highlight')
          && typeof style.color === 'string' && Number.isFinite(style.width)
          && Number.isFinite(style.pressureSensitivity)) {
          setTemporarySelectionReturnStyle(style);
        } else setTemporarySelectionReturnStyle(null);
        setAnnotationTool('select');
      } else if (detail.tool === 'pen' || detail.tool === 'pencil' || detail.tool === 'highlight') {
        setTemporarySelectionReturnStyle(null);
        setAnnotationTool(detail.tool);
      }
    };
    window.addEventListener('aew:native-pdf-tool-change', onNativeToolChanged);
    return () => window.removeEventListener('aew:native-pdf-tool-change', onNativeToolChanged);
  }, [androidNativePdfPreference, docId, layer, nativeViewportId, setAnnotationTool]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()
      || androidNativePdfPreference !== 'native' || (layer !== 'page' && layer !== 'board')) return;
    const sendPage = (pageNumber: number, objects: AnnObj[]) => {
      if (!androidNativePdfAttached || androidNativePdfLayer !== layer) {
        pendingNativeViewportAnnotationsRef.current.set(`${layer}:${pageNumber}`, objects);
        return;
      }
      if (updateAndroidNativePdfViewportPageAnnotations(nativeViewportId, pageNumber, objects)) return;
      if (nativeViewportAnnotationWarningRef.current) return;
      nativeViewportAnnotationWarningRef.current = true;
      toast({
        title: t('تعذر مزامنة التعليقات مع العرض الأصلي', 'Could not sync annotations to native view'),
        description: t(
          'ما زال الحفظ المحلي يعمل، لكن الصفحة الأصلية قد لا تعرض هذا التعديل حتى إعادة فتحها.',
          'Local saving continues, but the native page may not show this edit until reopened.',
        ),
        variant: 'destructive',
      });
    };
    if (androidNativePdfAttached && androidNativePdfLayer === layer) {
      const prefix = `${layer}:`;
      for (const [key, objects] of pendingNativeViewportAnnotationsRef.current) {
        if (!key.startsWith(prefix)) continue;
        const pageNumber = Number(key.slice(prefix.length));
        if (Number.isInteger(pageNumber) && pageNumber > 0) sendPage(pageNumber, objects);
        pendingNativeViewportAnnotationsRef.current.delete(key);
      }
    }
    const onAnnotationsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ docId?: string; key?: string; objects?: AnnObj[]; origin?: string }>).detail;
      const sharedBoardPrefix = sharedWhiteboardIdRef.current
        ? `${sharedWhiteboardIdRef.current}::board::`
        : null;
      const prefix = `${layer === 'board' ? sharedWhiteboardIdRef.current ?? docId : docId}::${layer}::`;
      if ((detail?.docId !== docId
          && !(layer === 'board' && sharedBoardPrefix && detail?.key?.startsWith(sharedBoardPrefix)))
        || !detail.key?.startsWith(prefix)
        || !Array.isArray(detail.objects)) return;
      const pageNumber = Number(detail.key.slice(prefix.length));
      if (!Number.isInteger(pageNumber) || pageNumber < 1) return;
      sendPage(pageNumber, detail.objects);
    };
    window.addEventListener('aew:workspace-annotations-updated', onAnnotationsUpdated);
    return () => window.removeEventListener('aew:workspace-annotations-updated', onAnnotationsUpdated);
  }, [
    androidNativePdfAttached, androidNativePdfLayer, androidNativePdfPreference, docId, layer, nativeViewportId,
    t, toast,
  ]);

  useEffect(() => () => {
    if (nativeViewportId) {
      autoLaunchedAndroidNativePdfDocs.delete(`${nativeViewportId}:${docId}`);
      autoLaunchedAndroidNativePdfDocs.delete(`${nativeViewportId}:${docId}:page`);
      autoLaunchedAndroidNativePdfDocs.delete(`${nativeViewportId}:${docId}:board`);
      pendingNativeViewportAnnotationsRef.current.clear();
      closeAndroidNativePdfViewport(nativeViewportId);
    }
  }, [docId, nativeViewportId]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime()) return;
    installAndroidNativePdfReaderPreferenceSync();
    const applyNativeReaderPreference = (event: Event) => {
      const preference = (event as CustomEvent<{ preference?: unknown }>).detail?.preference;
      if (preference !== 'native' && preference !== 'legacy') return;
      setAndroidNativePdfPreference(preference);
      if (!nativeViewportId) return;
      const viewportKey = `${nativeViewportId}:${docId}:${layer}`;
      if (preference === 'legacy') {
        autoLaunchedAndroidNativePdfDocs.delete(viewportKey);
        setAndroidNativePdfAttached(false);
        setAndroidNativePdfLayer(null);
        pendingNativeViewportAnnotationsRef.current.clear();
        closeAndroidNativePdfViewport(nativeViewportId);
      } else {
        autoLaunchedAndroidNativePdfDocs.delete(viewportKey);
      }
    };
    window.addEventListener(ANDROID_NATIVE_PDF_READER_PREFERENCE_EVENT, applyNativeReaderPreference);
    return () => window.removeEventListener(ANDROID_NATIVE_PDF_READER_PREFERENCE_EVENT, applyNativeReaderPreference);
  }, [docId, layer, nativeViewportId]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime() || meta?.kind !== 'pdf' || !pdf) return;
    const preference = getAndroidNativePdfReaderPreference();
    setAndroidNativePdfPreference(preference);
    const viewportKey = `${nativeViewportId}:${docId}:${layer}`;
    if (preference !== 'native' || androidNativePdfLayer === layer || androidNativePdfBusy
      || autoLaunchedAndroidNativePdfDocs.has(viewportKey)) return;
    autoLaunchedAndroidNativePdfDocs.add(viewportKey);
    void launchAndroidNativePdf();
  }, [androidNativePdfAttached, androidNativePdfBusy, androidNativePdfLayer, androidNativePdfPreference, docId, layer, launchAndroidNativePdf, meta?.kind, nativeViewportId, pdf]);

  useEffect(() => {
    if (!nativeViewportId || !isAndroidTauriRuntime() || meta?.kind !== 'pdf' || !pdf
      || layer !== 'board' || androidNativePdfPreference !== 'native'
      || !androidNativePdfAttached || androidNativePdfLayer !== 'board' || androidNativePdfBusy
      || nativeBoardSourceSignatureRef.current === nativeBoardSourceSignature) return;
    nativeBoardSourceSignatureRef.current = nativeBoardSourceSignature;
    void launchAndroidNativePdf();
  }, [
    androidNativePdfAttached, androidNativePdfBusy, androidNativePdfLayer, androidNativePdfPreference,
    layer, launchAndroidNativePdf, meta?.kind, nativeBoardSourceSignature, nativeViewportId, pdf,
  ]);

  return (
      <div className={cn('relative flex min-h-0 flex-col bg-background', isPdfFullscreen && 'bg-[#e8eaed]', embedded ? 'h-full' : 'h-[100dvh]')}>
      <input
        ref={imageImportInputRef}
        type="file"
        accept="image/*"
        data-testid="input-insert-image-current-page"
        className="hidden"
        tabIndex={-1}
        onChange={(event) => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          input.value = '';
          if (file) void insertImageOnActivePage(file);
        }}
      />
      {/* Header */}
      {!isFs && !sharedPaneLayout && (
        <WorkspaceToolbarPortal host={mainToolbarPortalHost} enabled={mainToolbarPortalEnabled} renderInline={!hideMainToolbarInline}>
        <>
        <header ref={mainToolbarRef} data-testid="main-document-toolbar"
        data-main-toolbar-expanded={mainToolbarExpanded ? 'true' : 'false'}
        data-file-tools-drawer={mainToolbarToggleAvailable ? 'true' : undefined}
        data-file-tools-stage={mainToolbarToggleAvailable ? mainToolbarDrawerStage : undefined}
        aria-hidden={mainToolbarToggleAvailable && !mainToolbarExpanded ? true : undefined}
        inert={mainToolbarToggleAvailable && !mainToolbarExpanded ? true : undefined}
        style={mainToolbarToggleAvailable ? {
          top: fileToolsToggleTop,
          left: 'env(safe-area-inset-left, 0px)',
        } as CSSProperties : undefined}
        className="main-document-toolbar theme-chrome pointer-events-auto z-50 flex h-12 shrink-0 items-center gap-1 overflow-hidden border-b border-border/90 bg-[hsl(221_46%_7%)] px-2 sm:gap-1.5 sm:px-3">
        <div id="main-toolbar-controls" className="contents">
        {visibleMainToolbarItems.includes('library') && <div style={{ order: visibleMainToolbarItems.indexOf('library') + 1 }} className="shrink-0"><IconBtn testId="button-back" label={t('العودة إلى المكتبة', 'Back to library')} onClick={back}><ArrowRight className="size-4" /></IconBtn></div>}
        <div style={{ order: 0 }} className="main-toolbar-document-info flex min-w-0 flex-[1_1_180px] items-center gap-2 border-e border-border/80 pe-2 sm:pe-3">
          <span className={cn('grid size-7 shrink-0 place-items-center rounded-lg',
            meta?.kind === 'pdf' ? 'document-kind-pdf' : meta?.kind === 'pptx' ? 'bg-[hsl(var(--petrol)/0.16)] text-[hsl(var(--petrol))]' : 'document-kind-note')}>
            {meta?.kind === 'note' ? <PenLine className="size-3.5" /> : meta?.kind === 'pptx' ? <Presentation className="size-3.5" /> : <FileText className="size-3.5" />}
          </span>
          <div className="min-w-0">
            <h1 data-testid="text-doc-title" title={meta?.title ?? ''} className="max-w-[22vw] truncate text-xs font-semibold leading-4 sm:text-sm">{meta?.title ?? '…'}</h1>
            <SaveBadge state={saveState} error={saveError} onRetry={() => flush()} />
          </div>
        </div>

        {visibleMainToolbarItems.includes('page-nav') && !floatingViewControlsEnabled
          && !(mainToolbarToggleAvailable && mainToolbarDrawerStage > 0)
          && <div style={{ order: visibleMainToolbarItems.indexOf('page-nav') + 1 }} className="main-toolbar-control-group flex shrink-0 items-center gap-0.5 rounded-lg border border-border/80 bg-secondary/35 p-0.5" role="navigation" aria-label={t('التنقل بين الصفحات', 'Page navigation')}>
          <IconBtn testId="button-prev-page" label={t('الصفحة السابقة', 'Previous page') + hint('prevPage')} onClick={() => stepPage(-1)} disabled={!canGoPrevious}><ChevronRight className="size-4" /></IconBtn>
          <form onSubmit={(e) => { e.preventDefault(); const n = parseInt(pageInput, 10); if (!Number.isNaN(n)) goPage(n); else setPageInput(String(page)); (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.blur(); }} className="flex items-center gap-0.5 text-xs font-mono-num">
            <PageNumberInput testId="input-page-number" label={t('رقم الصفحة', 'Page number')}
              value={pageInput} onChange={setPageInput} onBlur={() => setPageInput(String(page))}
              className="h-7 w-9 rounded-md border border-input bg-background text-center outline-none focus:border-ring sm:w-10" />
            <span data-testid="text-page-count" className="whitespace-nowrap px-0.5 text-[10px] text-muted-foreground sm:text-xs">/ {pageCount}</span>
          </form>
          <IconBtn testId="button-next-page" label={t('الصفحة التالية', 'Next page') + hint('nextPage')} onClick={() => stepPage(1)} disabled={!canGoNext}><ChevronLeft className="size-4" /></IconBtn>
          {meta?.kind === 'note' && <IconBtn testId="button-add-page" label={t('إضافة صفحة', 'Add page')} onClick={addNotePage}><FilePlus2 className="size-4" /></IconBtn>}
        </div>}
        {meta?.kind === 'pdf' && !floatingBarContainsRuler && <div className="hidden shrink-0 xl:block">
          <IconBtn testId="button-geometry-tools" label={t('أدوات المسطرة والمنقلة والفرجار', 'Ruler, protractor and compass')}
            active={geometryPanelOpen || !!geometryTools?.tool} onClick={() => setGeometryPanelOpen((open) => !open)}>
            <Ruler className="size-4" />
          </IconBtn>
        </div>}
        {meta?.kind === 'pdf' && geometryTools?.tool && <div className="shrink-0">
          <IconBtn testId="button-geometry-toggle-visible" label={geometryTools.visible ? t('إخفاء أداة القياس', 'Hide geometry guide') : t('إظهار أداة القياس', 'Show geometry guide')}
            active={geometryTools.visible} onClick={() => setGeometryTools((current) => current ? { ...current, visible: !current.visible } : current)}>
            {geometryTools.visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </IconBtn>
        </div>}
        {meta?.kind === 'pdf' && geometryTools?.tool && <GeometryToolDrawToggle
          state={geometryTools}
          onChange={updateGeometryTools}
          testId="button-geometry-lock-draw"
          t={t}
        />}
        {canAccessTeacherTools && !floatingBarContainsTeacherTools && <div className="shrink-0">
          <IconBtn testId="button-open-teacher-tools" label={t('أدوات المعلم: قص السؤال وإخفاء الحل والامتحان', 'Teaching tools: crop, solution cover, exam')}
            active={teacherMenuOpen || !!teacherSelectionMode} expanded={teacherMenuOpen}
            onClick={() => setTeacherMenuOpen((open) => !open)}
            className={teacherMenuOpen || !!teacherSelectionMode ? undefined : 'text-foreground'}><ClipboardCheck className="size-4" /></IconBtn>
        </div>}
        {isAndroidTauriRuntime() && androidNativePdfPreference === 'native' && androidNativePdfAttached && teacherSelectionMode && (
          <div data-testid="native-teacher-selection-controls" className="flex shrink-0 items-center gap-1 rounded-lg border border-border/80 bg-secondary/35 p-1">
            <span className="px-1 text-[10px] font-semibold">{teacherSelectionMode === 'crop' ? t('حدد السؤال', 'Select question') : t('حدد الحل', 'Select answer')}</span>
            <button type="button" data-testid="button-native-selection-rectangle" aria-pressed={teacherSelectionShape === 'rectangle'}
              onClick={() => setTeacherSelectionShape('rectangle')}
              className={`min-h-8 rounded-md px-2 text-[10px] font-semibold ${teacherSelectionShape === 'rectangle' ? 'bg-primary text-primary-foreground' : 'bg-background hover:bg-secondary'}`}>
              {t('مستطيل', 'Rectangle')}
            </button>
            <button type="button" data-testid="button-native-selection-freehand" aria-pressed={teacherSelectionShape === 'freehand'}
              onClick={() => setTeacherSelectionShape('freehand')}
              className={`min-h-8 rounded-md px-2 text-[10px] font-semibold ${teacherSelectionShape === 'freehand' ? 'bg-primary text-primary-foreground' : 'bg-background hover:bg-secondary'}`}>
              {t('حر بالقلم', 'Freehand')}
            </button>
            <button type="button" data-testid="button-native-selection-cancel" onClick={() => setTeacherSelectionMode(null)}
              className="min-h-8 rounded-md px-2 text-[10px] font-semibold text-destructive hover:bg-destructive/10">
              {t('إلغاء', 'Cancel')}
            </button>
          </div>
        )}
        {isAndroidTauriRuntime() && androidNativePdfPreference === 'native' && androidNativePdfAttached && translatorSelectionActive && (
          <div data-testid="native-translator-selection-controls" className="flex shrink-0 items-center gap-1 rounded-lg border border-border/80 bg-secondary/35 p-1">
            <span className="px-1 text-[10px] font-semibold">
              {nativePdfTextSelectionProcessing
                ? t('جارٍ قراءة المنطقة…', 'Reading selected area…')
                : translatorForceOcr ? t('اسحب لقراءة المنطقة', 'Select OCR area') : t('اسحب حول النص', 'Select text')}
            </span>
            <button type="button" data-testid="button-native-selection-toggle-ocr" aria-pressed={translatorForceOcr}
              onClick={() => setTranslatorForceOcr((force) => !force)}
              className={`min-h-8 rounded-md px-2 text-[10px] font-semibold ${translatorForceOcr ? 'bg-primary text-primary-foreground' : 'bg-background hover:bg-secondary'}`}>
              {t('OCR فقط', 'OCR only')}
            </button>
            <button type="button" data-testid="button-native-translator-selection-stop" onClick={stopTranslatorSelectionFromPage}
              className="min-h-8 rounded-md px-2 text-[10px] font-semibold text-destructive hover:bg-destructive/10">
              {t('إلغاء', 'Cancel')}
            </button>
          </div>
        )}
        {isAndroidTauriRuntime() && androidNativePdfPreference === 'native' && androidNativePdfAttached
          && selectedHandwritingStrokes.length > 0 && (
          <div className="shrink-0" data-testid="native-handwriting-conversion-control">
            <IconBtn
              testId="button-native-handwriting-to-text"
              label={t('مراجعة تحويل الكتابة المحددة إلى نص', 'Review conversion of selected handwriting to text')}
              onClick={() => { void startNativeHandwritingConversion(); }}
              disabled={nativeHandwritingBusy}
              active={nativeHandwritingBusy}
            >
              {nativeHandwritingBusy
                ? <Loader2 className="size-4 animate-spin" />
                : <FileText className="size-4" />}
            </IconBtn>
          </div>
        )}
        {visibleMainToolbarItems.includes('zoom-controls') && !floatingViewControlsEnabled && <div style={{ order: visibleMainToolbarItems.indexOf('zoom-controls') + 1 }} className="main-toolbar-control-group flex shrink-0 items-center gap-0.5 rounded-lg border border-border/80 bg-secondary/35 p-0.5">
          <IconBtn testId="button-zoom-out" label={t('تصغير (Ctrl -)', 'Zoom out')} onClick={() => zoomBy(1 / 1.15)} disabled={zoomLocked}><Minus className="size-4" /></IconBtn>
          <span data-testid="text-zoom" className="w-9 text-center text-[11px] font-mono-num sm:w-10 sm:text-xs">{zoomLabel}</span>
          <IconBtn testId="button-zoom-in" label={t('تكبير (Ctrl +)', 'Zoom in')} onClick={() => zoomBy(1.15)} disabled={zoomLocked}><Plus className="size-4" /></IconBtn>
          <IconBtn testId="button-zoom-lock" label={zoomLocked ? t('فتح قفل التكبير', 'Unlock zoom') : t('تثبيت التكبير الحالي', 'Lock current zoom')}
            active={zoomLocked} onClick={toggleZoomLock}>
            {zoomLocked ? <Lock className="size-4" /> : <Unlock className="size-4" />}
          </IconBtn>
          <div className="hidden items-center gap-0.5 sm:flex">
            <IconBtn testId="button-fit-width" label={t('ملاءمة العرض (Ctrl 0)', 'Fit width')} active={fit === 'width'} onClick={() => applyFitMode('width')} disabled={zoomLocked}><StretchHorizontal className="size-4" /></IconBtn>
            <IconBtn testId="button-fit-page" label={t('ملاءمة الصفحة', 'Fit page')} active={fit === 'page'} onClick={() => applyFitMode('page')} disabled={zoomLocked}><Maximize className="size-4" /></IconBtn>
          </div>
        </div>}

        {directActionItems.map((item, index) => {
            const previousItem = directActionItems[index - 1];
            const crossesGroup = previousItem !== undefined && mainToolbarGroupById.get(previousItem) !== mainToolbarGroupById.get(item);
            const ordered = (content: React.ReactNode) => <div key={item} style={{ order: visibleMainToolbarItems.indexOf(item) + 1 }} className="main-toolbar-direct-action flex shrink-0 items-center">
              {crossesGroup && <span aria-hidden="true" className="main-toolbar-group-separator" />}
              {content}
            </div>;
            if (item === 'whiteboard') return ordered(<button type="button" data-testid="button-toggle-whiteboard" onClick={() => invokeMainToolbarAction(item)} aria-pressed={layer === 'board'} title={mainToolbarLabels[item] + hint('toggleBoard')} className={cn('grid h-9 shrink-0 place-items-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors sm:flex', layer === 'board' ? 'border-transparent bg-[hsl(var(--gold))] text-[hsl(220_45%_10%)]' : 'border-border/80 hover:bg-secondary')}><Presentation className="size-4" /><span className="hidden xl:inline">{mainToolbarLabels[item]}</span></button>);
            if (item === 'scientific-library') return ordered(<IconBtn testId="button-main-toolbar-scientific-library" label={mainToolbarLabels[item]} onClick={() => invokeMainToolbarAction(item)}><BookOpen className="size-4" /></IconBtn>);
            if (item === 'insert-image') return ordered(<div className="flex items-center gap-0.5">
              <IconBtn testId="button-insert-image-current-page"
                label={layer === 'board' ? t('إدراج صورة من الجهاز إلى صفحة السبورة الحالية', 'Insert an image from this device on the current whiteboard page') : t('إدراج صورة من الجهاز إلى الصفحة الحالية', 'Insert an image from this device on the current page')}
                disabled={!meta || imageInsertBusy} onClick={() => invokeMainToolbarAction(item)}>
                {imageInsertBusy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
              </IconBtn>
              <IconBtn testId="button-open-sticker-library" label={t('فتح مكتبة الملصقات', 'Open sticker library')}
                disabled={!meta} onClick={() => setStickerLibraryOpen(true)}>
                <Sticker className="size-4" />
              </IconBtn>
            </div>);
            if (item === 'calculator') return ordered(<IconBtn testId="button-open-calculator" label={mainToolbarLabels[item] + hint('calculator')} active={calc.open} onClick={() => invokeMainToolbarAction(item)}><CalcIcon className="size-4" /></IconBtn>);
            if (item === 'translator') return ordered(<IconBtn testId="button-open-local-dictionary" label={mainToolbarLabels[item]} active={translatorOpen} onClick={() => invokeMainToolbarAction(item)}><BookOpen className="size-4" /></IconBtn>);
            if (item === 'ocr-selection') return ordered(<IconBtn testId="button-start-ocr-selection" label={mainToolbarLabels[item]} active={translatorSelectionActive && translatorForceOcr} onClick={() => invokeMainToolbarAction(item)}><ScanText className="size-4" /></IconBtn>);
            if (item === 'presenter') return ordered(<IconBtn testId="button-header-presenter" label={mainToolbarLabels[item] + hint('toggleLaser')} active={presenterOn} onClick={() => invokeMainToolbarAction(item)}><Crosshair className="size-4" /></IconBtn>);
            if (item === 'files') return ordered(<IconBtn testId="button-header-toggle-files" label={t('إظهار / إخفاء ملفات المكتبة', 'Show / hide file sidebar') + hint('toggleFiles')} active={filesOpen} expanded={filesOpen} onClick={() => invokeMainToolbarAction(item)}><PanelRight className="size-4" /></IconBtn>);
            if (item === 'fullscreen') return ordered(<IconBtn testId="button-header-fullscreen"
              label={(toolbarPortalEnabled ? t('ملء شاشة مساحة العمل', 'Fullscreen workspace') : mainToolbarLabels[item]) + hint('fullscreen')}
              onClick={() => invokeMainToolbarAction(item)}><Maximize2 className="size-4" /></IconBtn>);
            return null;
          })}
        {visibleMainToolbarItems.includes('quick-controls') && shortcutOwner && <div style={{ order: visibleMainToolbarItems.indexOf('quick-controls') + 1 }} className="shrink-0"><QuickControlCenter
            inputMode={inputMode}
            onInputMode={switchInputMode}
            scrollPreset={scrollSettings.preset}
            onScrollPreset={(preset) => setScrollSettings({ ...scrollSettings, preset })}
            penSize={prefs.level}
            onPenSize={(level) => setPrefs((current) => ({ ...current, level }))}
            toolbarOpacity={toolbarPresentation.opacity}
            onToolbarOpacity={(opacity) => setToolbarPresentation((current) => ({ ...current, opacity }))}
            calculatorVisible={calc.open}
            onToggleCalculator={calc.toggle}
            laserVisible={presenterOn}
            onToggleLaser={togglePresenter}
            studentMode={studentMode}
            onToggleStudentMode={toggleStudentMode}
            onOpenSettings={goSettings}
          /></div>}
        <div style={{ order: 1000 }} className="main-toolbar-end flex shrink-0 items-center gap-1">
          {(overflowActionItems.length > 0 || toolbarViewportWidth < 640 || layer === 'board') && <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" data-testid="button-main-toolbar-overflow" aria-label={t('المزيد من أدوات مساحة العمل', 'More workspace controls')} title={t('المزيد', 'More')} className="grid size-9 shrink-0 place-items-center rounded-lg border border-border/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="theme-chrome max-h-[75dvh] w-64 overflow-y-auto border-border bg-[hsl(220_38%_10%)] text-foreground">
              <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t('أدوات وإعدادات أخرى', 'More tools and settings')}</DropdownMenuLabel>
              {overflowActionItems.map((item) => <DropdownMenuItem key={item} data-testid={mainToolbarTestIds[item]}
                disabled={item === 'insert-image' && (!meta || imageInsertBusy)}
                onSelect={() => invokeMainToolbarAction(item)} className="min-h-9 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground">
                {mainToolbarIcons[item]}<span>{mainToolbarLabels[item]}</span>
                {item === 'files' && filesOpen && <Check className="ms-auto size-3.5 text-[hsl(var(--gold))]" />}
                {item === 'calculator' && calc.open && <Check className="ms-auto size-3.5 text-[hsl(var(--gold))]" />}
              </DropdownMenuItem>)}
              <DropdownMenuItem data-testid="menu-open-sticker-library" disabled={!meta}
                onSelect={() => setStickerLibraryOpen(true)} className="min-h-10 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground">
                <Sticker className="size-4" /><span>{t('مكتبة الملصقات', 'Sticker library')}</span>
              </DropdownMenuItem>
              {canAccessTeacherTools && !floatingBarContainsTeacherTools && <DropdownMenuItem data-testid="menu-open-teacher-tools" onSelect={() => setTeacherMenuOpen(true)} className="min-h-9 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground">
                <ClipboardCheck className="size-4" /><span>{t('أدوات المعلم', 'Teaching tools')}</span>
              </DropdownMenuItem>}
              {toolbarViewportWidth < 640 && visibleMainToolbarItems.includes('zoom-controls') && !floatingViewControlsEnabled && <>
                <DropdownMenuSeparator />
                <DropdownMenuItem data-testid="button-zoom-lock-menu" onSelect={toggleZoomLock} className="min-h-9 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground">
                  {zoomLocked ? <Lock className="size-4" /> : <Unlock className="size-4" />}
                  <span>{zoomLocked ? t('فتح قفل التكبير', 'Unlock zoom') : t('تثبيت التكبير الحالي', 'Lock current zoom')}</span>
                </DropdownMenuItem>
                <DropdownMenuItem data-testid="button-fit-width" disabled={zoomLocked} onSelect={() => applyFitMode('width')} className="min-h-9 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground"><StretchHorizontal className="size-4" /><span>{t('ملاءمة العرض', 'Fit width')}</span>{fit === 'width' && <Check className="ms-auto size-3.5 text-[hsl(var(--gold))]" />}</DropdownMenuItem>
                <DropdownMenuItem data-testid="button-fit-page" disabled={zoomLocked} onSelect={() => applyFitMode('page')} className="min-h-9 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground"><Maximize className="size-4" /><span>{t('ملاءمة الصفحة', 'Fit page')}</span>{fit === 'page' && <Check className="ms-auto size-3.5 text-[hsl(var(--gold))]" />}</DropdownMenuItem>
              </>}
              {layer === 'board' && <><DropdownMenuSeparator /><DropdownMenuItem data-testid="menu-toggle-board-overlay" onSelect={() => setOverlay((value) => !value)} className="min-h-9 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground"><Layers className="size-4" /><span>{t('إظهار الصفحة خلف السبورة', 'Toggle page overlay')}</span>{overlay && <Check className="ms-auto size-3.5 text-[hsl(var(--gold))]" />}</DropdownMenuItem></>}
            </DropdownMenuContent>
          </DropdownMenu>}
          <WorkspaceSettingsMenu
            triggerTestId="button-open-workspace-settings"
            pageSettingsTestId="button-open-page-settings"
            triggerLabel={t('إعدادات المستند والتطبيق والشريط', 'Document, app and toolbar settings')}
            pageSettingsLabel={t('إعدادات الصفحة الحالية', 'Current page settings')}
            appSettingsLabel={t('إعدادات التطبيق', 'App settings')}
            toolbarSettingsLabel={t('ترتيب أزرار شريط التحكم', 'Arrange toolbar buttons')}
            onPageSettings={() => setPageSettingsOpen(true)}
            onAppSettings={() => goSettings('general')}
            onToolbarSettings={() => setMainToolbarCustomizeOpen(true)}
          />
        </div>
        </div>
        </header>
      {mainToolbarToggleAvailable && <button type="button" data-testid="button-toggle-main-toolbar"
        data-file-tools-stage={mainToolbarDrawerStage}
        aria-controls="main-toolbar-controls" aria-expanded={mainToolbarDrawerStage > 0}
        aria-label={mainToolbarDrawerStage === 0
          ? t('إظهار أدوات الملف', 'Show file tools')
          : mainToolbarDrawerStage === 1
            ? t('توسيع درج أدوات الملف', 'Expand file tools drawer')
            : t('طي درج أدوات الملف', 'Collapse file tools drawer')}
        title={mainToolbarDrawerStage === 0
          ? t('إظهار أدوات الملف', 'Show file tools')
          : mainToolbarDrawerStage === 1
            ? t('توسيع درج أدوات الملف', 'Expand file tools drawer')
            : t('طي درج أدوات الملف', 'Collapse file tools drawer')}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          fileToolsPullRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startStage: mainToolbarDrawerStage,
            moved: false,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const pull = fileToolsPullRef.current;
          if (!pull || pull.pointerId !== event.pointerId) return;
          const distance = event.clientX - pull.startX;
          if (Math.abs(distance) > 8) pull.moved = true;
          if (!pull.moved) return;
          let nextStage = pull.startStage;
          if (pull.startStage === 0) nextStage = distance >= 72 ? 2 : distance >= 28 ? 1 : 0;
          else if (pull.startStage === 1) nextStage = distance >= 36 ? 2 : distance <= -36 ? 0 : 1;
          else nextStage = distance <= -72 ? 0 : distance <= -28 ? 1 : 2;
          applyMainToolbarDrawerStage(nextStage);
        }}
        onPointerUp={(event) => {
          const pull = fileToolsPullRef.current;
          if (!pull || pull.pointerId !== event.pointerId) return;
          if (pull.moved) {
            const distance = event.clientX - pull.startX;
            let nextStage = pull.startStage;
            if (pull.startStage === 0) nextStage = distance >= 72 ? 2 : distance >= 28 ? 1 : 0;
            else if (pull.startStage === 1) nextStage = distance >= 36 ? 2 : distance <= -36 ? 0 : 1;
            else nextStage = distance <= -72 ? 0 : distance <= -28 ? 1 : 2;
            applyMainToolbarDrawerStage(nextStage);
            suppressFileToolsToggleClickRef.current = true;
          }
          fileToolsPullRef.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={(event) => {
          if (fileToolsPullRef.current?.pointerId !== event.pointerId) return;
          fileToolsPullRef.current = null;
          suppressFileToolsToggleClickRef.current = false;
        }}
        onClick={() => {
          if (suppressFileToolsToggleClickRef.current) {
            suppressFileToolsToggleClickRef.current = false;
            return;
          }
          applyMainToolbarDrawerStage(mainToolbarDrawerStage === 0 ? 1 : mainToolbarDrawerStage === 1 ? 2 : 0);
        }}
        style={{ top: fileToolsToggleTop + 2, left: 'env(safe-area-inset-left, 0px)' }}
        className={cn(
          'pointer-events-auto fixed z-[80] grid size-11 place-items-center text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          mainToolbarDrawerStage > 0
            ? 'rounded-none border-0 bg-transparent shadow-none hover:bg-transparent'
            : 'rounded-r-full rounded-l-none border border-l-0 border-[hsl(var(--petrol)/0.65)] bg-background/95 shadow-md hover:bg-secondary',
        )}>
        {mainToolbarDrawerStage === 2 ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />}
      </button>}
        </>
        </WorkspaceToolbarPortal>
      )}
      <MainToolbarCustomizer
        open={mainToolbarCustomizeOpen}
        onOpenChange={setMainToolbarCustomizeOpen}
        items={mainToolbarItems}
        onItemsChange={onMainToolbarItemsChange}
        floatingInputControlVisible={floatingInputControlVisible}
        onFloatingInputControlVisibleChange={setFloatingInputControlVisible}
        readerDrawerSettings={readerDrawerSettings}
        onReaderDrawerSettingsChange={onReaderDrawerSettingsChange}
        t={t}
      />
      {closedDialogLayer}
      <AiAssistantPicker
        open={assistantPickerOpen}
        onOpenChange={setAssistantPickerOpen}
        onSelect={(site) => { void launchAssistantSite(site); }}
        onManage={() => goSettings('ai-assistants')}
      />

      {renderError && !isFs && (
        <div className="shrink-0 flex items-center gap-2 px-4 py-2 text-sm bg-[hsl(5_45%_16%)] text-[hsl(5_70%_80%)]">
          <AlertTriangle className="size-4" /> <span data-testid="text-render-error">{t('خطأ في عرض الصفحة', 'Render error')}: {renderError}</span>
          <button className="ms-auto underline" onClick={() => setRenderError(null)}>{t('إخفاء', 'Dismiss')}</button>
        </div>
      )}

      {/* Continuous canvas area */}
      <div className="relative flex-1 min-h-0">
        <WorkspaceToolbarPortal host={toolbarPortalHost} enabled={toolbarPortalEnabled}>
        {shortcutOwner && (
          <div data-testid="fullscreen-reader-controls" className={cn(
            'pointer-events-auto absolute bottom-3 left-0 z-[45] max-w-[min(82vw,420px)] overflow-hidden transition-[width] duration-240 ease-out motion-reduce:transition-none',
          )}
            style={{
              bottom: 'max(0.5rem, calc(env(safe-area-inset-bottom) + 0.5rem))',
              left: 'max(0px, env(safe-area-inset-left))',
              width: readerControls.collapseLevel === 0
                ? '44px'
                : readerControls.collapseLevel === 1 ? '184px' : 'min(82vw, 420px)',
            }}>
            <div data-testid="fullscreen-page-controls" data-collapsed={readerControls.collapsed ? 'true' : 'false'} data-collapse-level={readerControls.collapseLevel} data-collapse-direction={readerControls.collapseDirection}
               dir="ltr" className="fullscreen-reader-controls-surface flex h-11 min-h-11 w-full max-w-full flex-nowrap items-center justify-start gap-0 overflow-hidden rounded-none border-0 p-0 shadow-none">
              <div data-testid="fullscreen-reader-controls-scroll" dir="ltr"
                aria-label={readerControls.collapseLevel === 2 ? t('اسحب لليسار لعرض بقية الأدوات', 'Swipe left to reveal remaining tools') : undefined}
                title={readerControls.collapseLevel === 2 ? t('اسحب داخل الشريط لعرض بقية الأدوات', 'Drag inside the bar to reveal remaining tools') : undefined}
                onPointerDown={beginReaderControlsScroll}
                onPointerMove={moveReaderControlsScroll}
                onPointerUp={finishReaderControlsScroll}
                onPointerCancel={finishReaderControlsScroll}
                onLostPointerCapture={finishReaderControlsScroll}
                onClickCapture={suppressReaderControlsDragClick}
                className={cn(
                  'absolute inset-y-0 left-14 flex min-w-0 flex-nowrap items-center gap-0.5 [scrollbar-width:none]',
                  readerControls.collapseLevel === 0
                    ? 'hidden'
                    : readerControls.collapseLevel === 2 ? 'right-0 overflow-x-auto' : 'right-0 overflow-x-hidden',
                )}>
                {readerControls.collapseLevel >= 1 && visibleReaderDrawerItems(readerDrawerSettings, 'leftQuick').map((item) => (
                  <ReaderDrawerSlot key={item} settings={readerDrawerSettings} section="leftQuick" item={item}>
                    {renderLeftQuickControl(item)}
                  </ReaderDrawerSlot>
                ))}
                {readerControls.collapseLevel === 2 && (
                  <>
                    <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="mini-whiteboard-tools">
                      <MiniWhiteboardControls
                        page={page}
                        disabled={!meta || meta.kind !== 'pdf' || !miniWhiteboardState.hydrated}
                        preset={miniWhiteboardPreset}
                        extensions={miniWhiteboardExtensions}
                        canUndoDelete={!!deletedMiniWhiteboard && deletedMiniWhiteboard.docId === docId}
                        exportBusy={pdfAnnotationExportBusy}
                        onPresetChange={setMiniWhiteboardPreset}
                        onToggleCollapse={toggleMiniWhiteboardCollapse}
                        onDeleteExtension={deleteMiniWhiteboard}
                        onResizeExtension={resizeMiniWhiteboard}
                        onClearInk={clearMiniWhiteboardInk}
                        onUndoDelete={undoDeleteMiniWhiteboard}
                        onExport={() => { void exportMiniWhiteboardPdf(); }}
                      />
                    </ReaderDrawerSlot>
                    <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="scientific-library">
                      <IconBtn testId="button-open-scientific-library-bottom-left" label={t('المكتبة العلمية', 'Scientific library')}
                        onClick={() => { void onOpenScientificLibrary(); }}>
                        <BookOpen className="size-4" />
                      </IconBtn>
                    </ReaderDrawerSlot>
                   {layer === 'board' ? (
                      <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="board-add-page">
                       <IconBtn testId="button-add-whiteboard-page-quick" label={isAddingWhiteboardPage ? t('جارٍ إضافة الصفحة', 'Adding page') : t('إضافة صفحة بعد الصفحة الحالية', 'Add a page after the current page')}
                         onClick={addNextWhiteboardPage} disabled={!canAddNextWhiteboardPage || isAddingWhiteboardPage}>
                         {isAddingWhiteboardPage ? <Loader2 className="size-4 animate-spin" /> : <FilePlus2 className="size-4" />}
                       </IconBtn>
                      </ReaderDrawerSlot>
                   ) : (
                      <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="document-tools" className="gap-0.5">
                       <IconBtn testId="button-reader-controls-pan-lock" label={horizontalPanLocked ? t('إلغاء قفل التحريك الأفقي', 'Unlock horizontal pan') : t('قفل التحريك الأفقي وتوسيط الصفحة', 'Lock horizontal pan and center the page')}
                         active={horizontalPanLocked} onClick={toggleHorizontalPanLock}>
                         {horizontalPanLocked ? <Lock className="size-4" /> : <ArrowLeftRight className="size-4" />}
                       </IconBtn>
                       <IconBtn testId="button-reader-controls-magnifier"
                         label={magnifier.enabled ? t('إيقاف العدسة المكبّرة', 'Turn magnifier off') : t('عدسة مكبّرة تتبع القلم', 'Magnifier lens that follows the pen')}
                         active={magnifier.enabled} onClick={toggleMagnifier}>
                         <ZoomIn className="size-4" />
                       </IconBtn>
                       <IconBtn testId="button-toggle-student-mode"
                         label={studentMode ? t('إنهاء وضع الطالب', 'Exit student mode') : t('وضع الطالب: إخفاء كل الأدوات', 'Student mode: hide every tool')}
                         active={studentMode} onClick={toggleStudentMode}>
                         <EyeOff className="size-4" />
                       </IconBtn>
                      </ReaderDrawerSlot>
                   )}
                    <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="insert-image">
                      <IconBtn testId="button-insert-image-current-page" label={layer === 'board' ? t('إدراج صورة من الجهاز إلى صفحة السبورة الحالية', 'Insert an image from this device on the current whiteboard page') : t('إدراج صورة من الجهاز إلى الصفحة الحالية', 'Insert an image from this device on the current page')}
                        disabled={!meta || imageInsertBusy} onClick={() => imageImportInputRef.current?.click()}>
                        {imageInsertBusy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                      </IconBtn>
                    </ReaderDrawerSlot>
                    <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="page-navigation" className="gap-1">
                      <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-border" />
                      <IconBtn testId="button-prev-page" label={t('الصفحة السابقة', 'Previous page')} onClick={() => stepPage(-1)} disabled={!canGoPrevious}><ChevronRight className="size-4" /></IconBtn>
                      <form onSubmit={(e) => { e.preventDefault(); const n = parseInt(pageInput, 10); if (!Number.isNaN(n)) goPage(n); else setPageInput(String(page)); (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.blur(); }} className="flex items-center gap-1 text-sm font-mono-num">
                        <PageNumberInput testId="input-page-number" label={t('رقم الصفحة', 'Page number')}
                          value={pageInput} onChange={setPageInput} onBlur={() => setPageInput(String(page))}
                          className="w-10 h-7 text-center rounded bg-background border border-input outline-none focus:border-ring" />
                        <span data-testid="text-page-count" className="text-muted-foreground px-0.5">/ {pageCount}</span>
                      </form>
                      <IconBtn testId="button-next-page" label={t('الصفحة التالية', 'Next page')} onClick={() => stepPage(1)} disabled={!canGoNext}><ChevronLeft className="size-4" /></IconBtn>
                    </ReaderDrawerSlot>
                    <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="zoom-controls" className="gap-0.5">
                      <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-border" />
                      <IconBtn testId="button-zoom-out" label={t('تصغير', 'Zoom out')} onClick={() => zoomBy(1 / 1.15)} disabled={zoomLocked}><Minus className="size-4" /></IconBtn>
                      <span data-testid="text-zoom" className="w-10 text-center text-xs font-mono-num">{zoomLabel}</span>
                      <IconBtn testId="button-zoom-in" label={t('تكبير', 'Zoom in')} onClick={() => zoomBy(1.15)} disabled={zoomLocked}><Plus className="size-4" /></IconBtn>
                    </ReaderDrawerSlot>
                    <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="page-settings">
                      <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" data-testid="button-reader-page-settings" aria-label={t('إعدادات الصفحة: الملاءمة والتوسيط', 'Page settings: fit and recenter')}
                          title={t('الملاءمة والعرض', 'Fit and view')}
                          className="grid size-8 shrink-0 touch-manipulation place-items-center rounded-md text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))]"><Scaling className="size-4" /></button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" side="top" className="theme-chrome z-[100] w-60 border-border/80 bg-[hsl(220_38%_10%)] text-foreground">
                        <DropdownMenuLabel className="text-xs">{t('إعدادات الصفحة', 'Page settings')}</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem data-testid="button-fit-width" disabled={zoomLocked} onSelect={() => applyFitMode('width')} className="min-h-11 gap-2.5">
                          <StretchHorizontal className="size-4" /><span>{t('ملاءمة العرض', 'Fit width')}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem data-testid="button-fit-page" disabled={zoomLocked} onSelect={() => applyFitMode('page')} className="min-h-11 gap-2.5">
                          <Maximize className="size-4" /><span>{t('ملاءمة الصفحة', 'Fit page')}</span>
                        </DropdownMenuItem>
                        {meta?.kind === 'pdf' && <>
                          <DropdownMenuItem data-testid="button-fit-fill" disabled={zoomLocked} onSelect={() => applyFitMode('fill')} className="min-h-11 gap-2.5">
                            <Maximize2 className="size-4" /><span>{t('ملء مساحة العرض مع قص قابل للتحريك', 'Fill viewport (pan cropped edges)')}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem data-testid="button-fit-stretch" disabled={zoomLocked} onSelect={() => applyFitMode('stretch')} className="min-h-11 gap-2.5">
                            <StretchHorizontal className="size-4" /><span>{t('تمديد الصفحة مع تغيير النسبة', 'Stretch page (changes aspect ratio)')}</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem data-testid="button-fullscreen-recenter" onSelect={recenterPdfPage} className="min-h-11 gap-2.5">
                            <Crosshair className="size-4" /><span>{t('إعادة توسيط الصفحة دون تغيير التكبير', 'Recenter page without changing zoom')}</span>
                          </DropdownMenuItem>
                        </>}
                      </DropdownMenuContent>
                      </DropdownMenu>
                    </ReaderDrawerSlot>
                    <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="page-turning">
                      <IconBtn testId="button-open-page-turning" label={t('تقليب الصفحات', 'Page turning')}
                        disabled={!meta} onClick={() => setPageSettingsOpen(true)}>
                        <BookOpen className="size-4" />
                      </IconBtn>
                    </ReaderDrawerSlot>
                  </>
                )}
                {!readerControls.collapsed && layer === 'board' && <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="board-tools">
                  <>
                    <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-border" />
                    <IconBtn testId="button-manage-whiteboard-pages" label={t('إدارة صفحات السبورة والصور والقوالب', 'Manage board pages, photos and templates')}
                      active={whiteboardPageManagerOpen} onClick={() => setWhiteboardPageManagerOpen(true)}>
                      <FilePlus2 className="size-4" />
                    </IconBtn>
                    <IconBtn testId="button-toggle-overlay" label={t('إظهار الصفحة بشفافية خلف السبورة', 'Translucent page overlay')} active={overlay} onClick={() => setOverlay((value) => !value)}><Layers className="size-4" /></IconBtn>
                    <WhiteboardSettingsMenu
                      orientation={whiteboardDisplay.orientation}
                      displayMode={whiteboardDisplay.displayMode}
                      scrollAxis={whiteboardDisplay.scrollAxis}
                      paperSize={whiteboardDisplay.paperSize}
                      customDimensions={whiteboardDisplay.customDimensions}
                      template={whiteboardDisplay.template}
                      splitAxis={whiteboardDisplay.splitAxis}
                      splitRatio={whiteboardDisplay.splitRatio}
                      background={whiteboardBackground}
                      customColor={whiteboardCustomColor}
                      lineSpacing={whiteboardLineSpacing}
                      lineColor={whiteboardLineColor}
                      lineOpacity={whiteboardLineOpacity}
                      customPresets={whiteboardCustomPresets}
                      scrollSettings={{ preset: effectiveWhiteboardScrollSettings.preset, sensitivity: effectiveWhiteboardScrollSettings.sensitivity }}
                      currentPage={page}
                      pageCount={sourcePdfPageCount}
                      sourcePage={sourcePageForBoardPage(sourceReferences, page, sourcePdfPageCount)}
                      fileSettingsCustomized={Object.keys(whiteboardDisplayOverrides).length > 0}
                      onOrientationChange={changeWhiteboardOrientation}
                      onDisplayModeChange={changeWhiteboardDisplayMode}
                      onScrollAxisChange={updateWhiteboardAxis}
                      onPaperSizeChange={(paperSize) => updateWhiteboardDisplay({ paperSize })}
                      onCustomDimensionsChange={(customDimensions) => updateWhiteboardDisplay({ customDimensions })}
                      onTemplateChange={(template) => updateWhiteboardDisplay({ template })}
                      onSplitChange={(patch) => updateWhiteboardDisplay(patch)}
                      onBackgroundChange={(background) => updateWhiteboardDisplay({ background })}
                      onCustomColorChange={(customColor) => updateWhiteboardDisplay({ customColor })}
                      onLineSpacingChange={(lineSpacing) => updateWhiteboardDisplay({ lineSpacing })}
                      onLineColorChange={(lineColor) => updateWhiteboardDisplay({ lineColor })}
                      onLineOpacityChange={(lineOpacity) => updateWhiteboardDisplay({ lineOpacity })}
                      onScrollSettingsChange={(scroll) => updateWhiteboardDisplay({ scroll })}
                      onResetFileSettings={resetWhiteboardSettingsForDocument}
                      onSourcePageChange={(sourcePage) => updateBoardSourceReference(page, sourcePage)}
                      onOpenExport={() => setWhiteboardExportOpen(true)}
                      onOpenAppSettings={() => goSettings('whiteboard')}
                    />
                  </>
                </ReaderDrawerSlot>}
                {!readerControls.collapsed && <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="workspace-tools">
                  <>
                  <span data-testid="separator-whiteboard-document-settings" aria-hidden="true" className="mx-0.5 h-6 w-px bg-border" />
                  <WorkspaceSettingsMenu
                    triggerTestId="button-open-workspace-settings-fullscreen"
                    pageSettingsTestId="button-open-page-settings-fullscreen"
                    triggerLabel={t('إعدادات المستند والتطبيق والشريط', 'Document, app and toolbar settings')}
                    pageSettingsLabel={t('إعدادات الصفحة الحالية', 'Current page settings')}
                    appSettingsLabel={t('إعدادات التطبيق', 'App settings')}
                    toolbarSettingsLabel={t('ترتيب أزرار شريط التحكم', 'Arrange toolbar buttons')}
                    onPageSettings={() => setPageSettingsOpen(true)}
                    onAppSettings={() => goSettings('general')}
                    onToolbarSettings={() => setMainToolbarCustomizeOpen(true)}
                  />
                  <QuickControlCenter
                    inputMode={inputMode}
                    onInputMode={switchInputMode}
                    scrollPreset={scrollSettings.preset}
                    onScrollPreset={(preset) => setScrollSettings({ ...scrollSettings, preset })}
                    penSize={prefs.level}
                    onPenSize={(level) => setPrefs((current) => ({ ...current, level }))}
                    toolbarOpacity={toolbarPresentation.opacity}
                    onToolbarOpacity={(opacity) => setToolbarPresentation((current) => ({ ...current, opacity }))}
                    calculatorVisible={calc.open}
                    onToggleCalculator={calc.toggle}
                    laserVisible={presenterOn}
                    onToggleLaser={togglePresenter}
                    studentMode={studentMode}
                    onToggleStudentMode={toggleStudentMode}
                    onOpenSettings={goSettings}
                    showInputMode={false}
                    showCalculator={false}
                  />
                  </>
                </ReaderDrawerSlot>}
              {!readerControls.collapsed && <ReaderDrawerSlot settings={readerDrawerSettings} section="leftFull" item="workspace-status">
              <div data-testid="fullscreen-mode-status" className="flex shrink-0 flex-wrap items-center gap-1 border-s border-border/70 ps-2" dir="rtl">
                <span className={cn('size-1.5 rounded-full', layer === 'board' ? 'bg-[hsl(var(--gold))]' : 'bg-[hsl(var(--petrol))]')} />
                {layer === 'board' && <span className="text-[10px] font-semibold">{t('سبورة', 'Board')}</span>}
                <button type="button" data-testid="button-quick-input-mode" data-input-mode={inputMode}
                  data-android-touch-mode={androidAutoInputRouting ? (androidFingerOnlyEnabled ? 'finger-only' : androidFingerWritingEnabled ? 'pen-and-finger' : 'pen-only') : undefined}
                  aria-pressed={inputModeButtonPressed}
                  aria-label={androidAutoInputRouting ? androidFingerModeAction : inputMode === 'scroll' ? t('تبديل إلى وضع الكتابة', 'Switch to write mode') : t('تبديل إلى وضع التمرير', 'Switch to scroll mode')}
                  onClick={(event) => {
                    if (androidAutoInputRouting) cycleAndroidInputMode();
                    else switchInputMode(inputMode === 'write' ? 'scroll' : 'write');
                    event.currentTarget.blur();
                  }}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 font-semibold text-[hsl(var(--gold))] hover:bg-secondary hover:text-[hsl(var(--petrol))]">
                  {renderInputModeIcon()}
                  <span data-testid="status-input-mode">
                    {androidAutoInputRouting ? androidFingerModeStatus : inputMode === 'scroll' ? 'SCROLL · تمرير' : 'WRITE · كتابة'}
                    {!androidAutoInputRouting && keys.toggleMode && <span className="opacity-60 font-mono-num"> [{keys.toggleMode}]</span>}
                  </span>
                </button>
                {!readerControls.collapsed && <>
                  {isPdfFullscreen
                    ? <span data-testid="status-scroll-axis-fixed" title={t('يتم تمرير صفحات الملف رأسيًا في وضع ملء الشاشة', 'Fullscreen scrolls through the document vertically')}
                      className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-[10px] font-semibold text-muted-foreground">
                      <ArrowUpDown className="size-3.5" />{t('رأسي', 'Vertical')}
                    </span>
                    : <button type="button" data-testid="button-scroll-axis-toggle" aria-label={t(
                      scrollAxis === 'vertical' ? 'التمرير رأسي، اضغط للتبديل إلى أفقي' : 'التمرير أفقي، اضغط للتبديل إلى رأسي',
                      scrollAxis === 'vertical' ? 'Vertical scrolling; click to switch to horizontal' : 'Horizontal scrolling; click to switch to vertical',
                    )} title={scrollAxis === 'vertical'
                      ? t('المحور الرأسي للريموت والعجلة؛ سحب الصفحة يحركها في الاتجاهين', 'Vertical axis for remote and wheel; dragging the page pans both ways')
                      : t('المحور الأفقي للريموت والعجلة؛ سحب الصفحة يحركها في الاتجاهين', 'Horizontal axis for remote and wheel; dragging the page pans both ways')}
                      onClick={(event) => {
                        if (inputMode !== 'scroll') switchInputMode('scroll');
                        setScrollAxis(scrollAxis === 'vertical' ? 'horizontal' : 'vertical');
                        event.currentTarget.blur();
                      }}
                      className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-[10px] font-semibold text-foreground hover:bg-secondary">
                      {scrollAxis === 'vertical' ? <ArrowUpDown className="size-3.5" /> : <ArrowLeftRight className="size-3.5" />}
                      {scrollAxis === 'vertical' ? t('رأسي', 'Vertical') : t('أفقي', 'Horizontal')}
                    </button>}
                  <button type="button" data-testid="button-quick-presentation-mode" aria-pressed={remote.presenter.presentationMode}
                    aria-label={remote.presenter.presentationMode ? t('إيقاف وضع العرض بالريموت', 'Turn off presentation remote mode') : t('تشغيل وضع العرض بالريموت', 'Turn on presentation remote mode')}
                    title={remote.presenter.presentationMode ? t('وضع العرض بالريموت مفعل', 'Presentation remote mode is on') : t('تفعيل وضع العرض بالريموت', 'Enable presentation remote mode')}
                    onClick={() => remote.setPresenter({ presentationMode: !remote.presenter.presentationMode })}
                    className={cn('grid size-7 place-items-center rounded-md hover:bg-secondary', remote.presenter.presentationMode && 'text-[hsl(var(--petrol))]')}>
                    <Presentation className="size-3.5" />
                  </button>
                  {presenterOn && (
                    <span data-testid="status-presenter" className="flex items-center gap-1 border-s border-border ps-2 font-semibold text-[11px] text-[hsl(5_75%_68%)]">
                      <Crosshair className="size-3" />{dotVisible ? t('مؤشر العرض', 'Pointer') : t('المؤشر مخفي', 'Pointer hidden')}
                      {keys.toggleLaser && <span className="opacity-60 font-mono-num">[{keys.toggleLaser}]</span>}
                    </span>
                  )}
                </>}
              </div>
              </ReaderDrawerSlot>}
              </div>
              <IconBtn testId="button-reader-controls-toggle" label={readerControls.collapseLevel === 0 ? t('إظهار ثلاثة اختصارات', 'Show three shortcuts') : readerControls.collapseLevel === 1 ? t('إظهار كل أدوات التحكم', 'Show all controls') : t('طي الشريط بالكامل', 'Collapse the entire bar')} active={readerControls.collapseLevel > 0} expanded={readerControls.collapseLevel > 0}
                onPointerDown={(event) => startBottomDrawerPull(event, 'left', readerControls.collapseLevel)}
                onPointerMove={moveBottomDrawerPull}
                onPointerUp={(event) => finishBottomDrawerPull(event)}
                onPointerCancel={(event) => finishBottomDrawerPull(event, true)}
                onClick={() => {
                  if (consumeBottomDrawerClick()) return;
                  setReaderControls((state) => {
                    const next = nextReaderControlsVisibility(state);
                    if (next.collapseLevel === 2) setFullscreenPageControlsLevel(0);
                    return { ...state, ...next, collapsed: next.collapseLevel < 2 };
                  });
                }}
                className="group absolute left-0 top-0 z-20 grid h-11 w-11 min-h-11 min-w-11 touch-none rounded-none bg-transparent p-0 text-current hover:bg-transparent focus-visible:outline-none">
                <span aria-hidden="true" className={cn(
                  'pointer-events-none grid place-items-center transition-colors fullscreen-collapse-handle',
                  readerControls.collapseLevel === 0
                    ? 'fullscreen-bottom-edge-tab fullscreen-bottom-edge-tab-left'
                    : 'fullscreen-counter-attached-chevron size-8',
                )}>
                  {readerControls.collapseLevel < 2 ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
                </span>
              </IconBtn>
            </div>
          </div>
        )}
        </WorkspaceToolbarPortal>
        <WorkspaceToolbarPortal host={toolbarPortalHost} enabled={toolbarPortalEnabled}>
        {shortcutOwner && (layer === 'board' || meta?.kind === 'pdf' || meta?.kind === 'pptx') && (
          <div data-testid="fullscreen-page-counter" dir="ltr"
            data-collapse-level={fullscreenPageControlsLevel}
            data-counter-attached={persistentPdfPageCounter ? 'true' : undefined}
            data-counter-side-drawer={persistentPdfPageCounter ? 'true' : undefined}
            data-counter-attached-layout={persistentPdfPageCounter ? 'counter-then-arrow' : undefined}
             className={cn(
               'fullscreen-page-counter-surface pointer-events-auto absolute bottom-3 right-0 z-[45] flex items-center gap-0.5 overflow-hidden rounded-none p-0 transition-[width] duration-240 ease-out motion-reduce:transition-none',
              fullscreenPageControlsLevel === 0 ? 'max-w-[calc(100vw-1.5rem)]' : 'max-w-[min(82vw,420px)]',
              fullscreenPageControlsLevel === 0 && 'gap-0',
            )}
            style={{
              bottom: 'max(0.5rem, calc(env(safe-area-inset-bottom) + 0.5rem))',
              right: 'max(0px, env(safe-area-inset-right))',
              width: fullscreenPageControlsLevel === 0
                ? showFullscreenPageCounter ? fullscreenCounterEditing ? '196px' : compactPageCounterWidth : '44px'
                : fullscreenPageControlsLevel === 1 ? 'min(82vw, 350px)' : 'min(82vw, 420px)',
            }}>
            <div id="fullscreen-page-control-tools" data-testid="fullscreen-page-control-tools"
              data-collapse-level={fullscreenPageControlsLevel}
              className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
              {fullscreenPageControlsLevel !== 0 && <>
                {showFullscreenPageZoomControls && mainToolbarItems.includes('zoom-controls') && visibleReaderDrawerItems(readerDrawerSettings, 'rightZoom').length > 0 && (
                  <div role="group" aria-label={t('تكبير وتصغير الصفحة', 'Page zoom controls')} className="flex shrink-0 items-center gap-0.5">
                    {visibleReaderDrawerItems(readerDrawerSettings, 'rightZoom').map((item) => (
                      <Fragment key={item}>{renderFullscreenZoomControl(item)}</Fragment>
                    ))}
                  </div>
                )}
                {fullscreenPageControlsShowRotation && mainToolbarItems.includes('zoom-controls') && visibleReaderDrawerItems(readerDrawerSettings, 'rightRotation').length > 0 && (
                  <div role="group" aria-label={t('تدوير الصفحة', 'Page rotation controls')} className="flex items-center gap-0.5">
                    <ReaderDrawerSlot settings={readerDrawerSettings} section="rightRotation" item="rotate-left">
                    <button type="button" data-testid="button-page-rotate-left"
                      aria-label={t('تدوير الصفحة 90 درجة لليسار', 'Rotate page 90 degrees left')}
                      title={t('ضغطة: الصفحة الحالية · ضغط مطوّل: كل الصفحات', 'Tap: current page · hold: all pages')}
                      onPointerDown={(event) => beginRotationPress(-90, event)}
                      onPointerMove={moveRotationPress}
                      onPointerUp={() => endRotationPress()}
                      onPointerCancel={() => endRotationPress(true)}
                      onContextMenu={(event) => event.preventDefault()}
                      onClick={() => clickRotation(-90)}
                      className="grid h-14 w-14 shrink-0 touch-manipulation place-items-center rounded-xl text-current transition-colors hover:bg-secondary hover:text-[hsl(var(--gold))] active:scale-95">
                      <RotateCcw className="size-[22px] fullscreen-page-counter-icon" />
                    </button>
                    </ReaderDrawerSlot>
                    <ReaderDrawerSlot settings={readerDrawerSettings} section="rightRotation" item="rotate-right">
                    <button type="button" data-testid="button-page-rotate-right"
                      aria-label={t('تدوير الصفحة 90 درجة لليمين', 'Rotate page 90 degrees right')}
                      title={t('ضغطة: الصفحة الحالية · ضغط مطوّل: كل الصفحات', 'Tap: current page · hold: all pages')}
                      onPointerDown={(event) => beginRotationPress(90, event)}
                      onPointerMove={moveRotationPress}
                      onPointerUp={() => endRotationPress()}
                      onPointerCancel={() => endRotationPress(true)}
                      onContextMenu={(event) => event.preventDefault()}
                      onClick={() => clickRotation(90)}
                      className="grid h-14 w-14 shrink-0 touch-manipulation place-items-center rounded-xl text-current transition-colors hover:bg-secondary hover:text-[hsl(var(--gold))] active:scale-95">
                      <RotateCw className="size-[22px] fullscreen-page-counter-icon" />
                    </button>
                    </ReaderDrawerSlot>
                    <ReaderDrawerSlot settings={readerDrawerSettings} section="rightRotation" item="rotate-custom">
                    <Popover>
                      <PopoverTrigger asChild>
                        <button type="button" data-testid="button-page-custom-rotation"
                          aria-label={t('زاوية دوران مخصصة', 'Custom page rotation')}
                          title={t(`زاوية الدوران ${currentPageRotation} درجة`, `Page rotation ${currentPageRotation} degrees`)}
                          className="grid h-14 w-14 shrink-0 touch-manipulation place-items-center rounded-xl text-current transition-colors hover:bg-secondary hover:text-[hsl(var(--gold))] active:scale-95">
                          <span className="relative grid place-items-center"><RotateCw className="size-[22px] fullscreen-page-counter-icon" /><span className="absolute -end-2 -bottom-2 rounded-full bg-background px-1 text-[9px] font-semibold">{currentPageRotation}°</span></span>
                        </button>
                      </PopoverTrigger>
                      <PopoverContent side="top" align="end" dir="rtl" className="w-64 space-y-3">
                        <div>
                          <p className="text-sm font-semibold">{t('تدوير مخصص', 'Custom rotation')}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{t('أدخل زاوية من 0 إلى 359.9 درجة.', 'Enter an angle from 0 to 359.9 degrees.')}</p>
                        </div>
                        <label className="flex items-center gap-2">
                          <input data-testid="input-page-custom-rotation" type="number" min="0" max="359.9" step="1"
                            value={pageRotationDraft}
                            onChange={(event) => {
                              const value = Number(event.target.value);
                              if (Number.isFinite(value)) setPageRotationDraft(Math.max(0, Math.min(359.9, value)));
                            }}
                            onBlur={() => setPageRotation(pageRotationDraft)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') event.currentTarget.blur();
                              if (event.key === 'Escape') setPageRotationDraft(currentPageRotation);
                            }}
                            className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-ring" />
                          <span className="text-sm text-muted-foreground">°</span>
                        </label>
                        <button type="button" data-testid="button-page-rotation-reset" onClick={() => setPageRotation(0)}
                          className="h-10 w-full rounded-lg border border-border bg-background text-sm font-medium hover:bg-secondary">
                          {t('إعادة الدوران إلى 0°', 'Reset rotation to 0°')}
                        </button>
                      </PopoverContent>
                    </Popover>
                    </ReaderDrawerSlot>
                  </div>
                )}
                {showFullscreenPageCounter
                  && mainToolbarItems.includes('zoom-controls')
                  && <span aria-hidden="true" className="fullscreen-page-counter-divider mx-0.5 h-8 w-px" />}
              </>}
              {showFullscreenPageCounter && (fullscreenCounterEditing ? (
                  <form dir="ltr" onSubmit={(event) => {
                    event.preventDefault();
                    const requestedPage = Number.parseInt(fullscreenCounterValue, 10);
                    if (Number.isFinite(requestedPage)) goPage(requestedPage);
                    else setFullscreenCounterValue(String(page));
                    setFullscreenCounterEditing(false);
                  }} className={cn(
                    'flex h-14 items-center gap-1 rounded-xl px-2',
                    persistentPdfPageCounter && fullscreenPageControlsLevel === 0 && 'fullscreen-counter-attached-leading',
                  )}>
                    <PageNumberInput autoFocus testId="input-fullscreen-page-counter"
                      label={t('رقم الصفحة للانتقال إليها', 'Page number to jump to')}
                      value={fullscreenCounterValue}
                      onChange={setFullscreenCounterValue}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          event.preventDefault();
                          setFullscreenCounterValue(String(page));
                          setFullscreenCounterEditing(false);
                        }
                      }}
                      className="h-10 w-12 rounded-md border border-input bg-background text-center text-xs font-mono-num text-foreground outline-none focus:border-ring" />
                    <span className="fullscreen-page-counter-separator whitespace-nowrap text-xs font-mono-num">/ {pageCount}</span>
                    <button type="submit" data-testid="button-fullscreen-page-counter-submit" aria-label={t('انتقال إلى الصفحة', 'Go to page')}
                      className="grid size-10 place-items-center rounded-md text-[hsl(var(--gold))] hover:bg-secondary">
                      <Check className="size-4" />
                    </button>
                    <button type="button" data-testid="button-fullscreen-page-counter-cancel" aria-label={t('إلغاء الانتقال', 'Cancel page jump')}
                      onClick={() => { setFullscreenCounterValue(String(page)); setFullscreenCounterEditing(false); }}
                      className="grid size-10 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground">
                      <X className="size-4" />
                    </button>
                  </form>
                ) : (
                  <button type="button" key={page} dir="ltr" aria-live="polite" data-motion-direction={pageMotionDirection}
                    aria-label={t(`الصفحة ${page} من ${pageCount}، اضغط للانتقال إلى صفحة`, `Page ${page} of ${pageCount}; activate to jump to a page`)}
                    title={t('اضغط للانتقال إلى صفحة محددة', 'Click to jump to a specific page')}
                    onClick={() => { setFullscreenCounterValue(String(page)); setFullscreenCounterEditing(true); }}
                    className={cn(
                      'aew-motion-page-counter fullscreen-page-counter-number flex h-14 items-center gap-1.5 rounded-xl px-2 text-sm font-mono-num transition-colors hover:bg-secondary',
                      persistentPdfPageCounter && 'w-max shrink-0 whitespace-nowrap',
                      persistentPdfPageCounter && fullscreenPageControlsLevel === 0 && 'fullscreen-counter-attached-leading fullscreen-counter-compact',
                    )}
                    style={persistentPdfPageCounter ? { width: 'max-content' } : undefined}>
                    <span>{page}</span>
                    <span aria-hidden="true" className="fullscreen-page-counter-separator">/</span>
                    <span className="fullscreen-page-counter-total">{pageCount}</span>
                  </button>
                ))}
            </div>
            <button type="button" data-testid="button-fullscreen-page-controls-toggle"
              data-collapse-level={fullscreenPageControlsLevel}
              aria-expanded={fullscreenPageControlsLevel !== 0}
              aria-controls="fullscreen-page-control-tools"
               aria-label={hasPageRotationControls
                 ? fullscreenPageControlsLevel === 0
                   ? t('إظهار أدوات التكبير', 'Show zoom controls')
                   : fullscreenPageControlsLevel === 1
                     ? t('إظهار أدوات التدوير', 'Show rotate tools')
                     : t('طي أدوات الصفحة', 'Collapse page controls')
                 : fullscreenPageControlsLevel === 0
                   ? t('إظهار أدوات التكبير', 'Show zoom controls')
                   : t('طي أدوات التكبير', 'Hide zoom controls')}
               title={hasPageRotationControls
                 ? fullscreenPageControlsLevel === 0
                   ? t('أدوات التكبير', 'Zoom controls')
                   : fullscreenPageControlsLevel === 1
                     ? t('أدوات التدوير', 'Rotate tools')
                     : t('طي الشريط بالكامل', 'Collapse the right controls')
                 : fullscreenPageControlsLevel === 0
                   ? t('أدوات التكبير', 'Zoom controls')
                   : t('طي أدوات التكبير', 'Hide zoom controls')}
               onPointerDown={(event) => startBottomDrawerPull(event, 'right', fullscreenPageControlsLevel, !hasPageRotationControls)}
               onPointerMove={moveBottomDrawerPull}
               onPointerUp={(event) => finishBottomDrawerPull(event)}
               onPointerCancel={(event) => finishBottomDrawerPull(event, true)}
               onClick={() => {
                 if (consumeBottomDrawerClick()) return;
                const next = nextFullscreenPageControlsLevel(fullscreenPageControlsLevel, !hasPageRotationControls);
                setFullscreenPageControlsLevel(next);
                if (next !== 1) setZoomPickMode(null);
                if (next === 2) setReaderControls((state) => ({ ...state, collapseLevel: 0, collapseDirection: 'expand', collapsed: true }));
                setFullscreenCounterEditing(false);
                setFullscreenCounterValue(String(page));
              }}
              className={cn(
                  'group relative grid h-11 w-11 shrink-0 touch-none place-items-center text-current transition-colors active:scale-95 focus-visible:outline-none',
                 fullscreenPageControlsLevel === 0 ? 'rounded-none hover:bg-transparent' : 'rounded-xl',
               )}>
               <span aria-hidden="true" className={cn(
                 'pointer-events-none absolute grid place-items-center transition-colors fullscreen-collapse-handle',
                  persistentPdfPageCounter
                    ? 'fullscreen-counter-attached-chevron size-8'
                    : fullscreenPageControlsLevel === 0
                      ? 'fullscreen-bottom-edge-tab fullscreen-bottom-edge-tab-right'
                      : 'size-8 rounded-full',
               )}>
              {fullscreenPageControlsLevel === 0
                 ? persistentPdfPageCounter ? <ChevronLeft className="size-3.5" /> : <ChevronRight className="size-4" />
                 : <ChevronLeft className="size-4" />}
              </span>
            </button>
          </div>
        )}
        </WorkspaceToolbarPortal>
        <WorkspaceToolbarPortal host={toolbarPortalHost} enabled={toolbarPortalEnabled}>
        {isFs && shortcutOwner && (
          <div data-testid="fullscreen-top-utility-controls" dir="ltr"
             className="pointer-events-auto absolute left-3 top-3 z-[45] flex max-w-[calc(100vw-8rem)] flex-wrap items-center gap-2"
             style={{ top: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}>
            {fullscreenModeMenu}
            {onAndroidReaderToggle && androidReaderPreference && meta?.kind === 'pdf' && layer === 'page' && (
              <button type="button" data-testid="button-switch-android-pdf-reader-fullscreen"
                onClick={() => { void onAndroidReaderToggle(); }}
                disabled={androidReaderSwitchBusy}
                aria-label={androidReaderPreference === 'native' ? t('العارض القديم', 'Legacy PDF reader') : t('العارض الأصلي', 'Native PDF reader')}
                title={androidReaderPreference === 'native' ? t('العارض القديم', 'Legacy PDF reader') : t('العارض الأصلي', 'Native PDF reader')}
                className="theme-chrome inline-flex h-10 shrink-0 touch-manipulation items-center gap-1 rounded-xl border border-border/70 bg-[hsl(221_46%_7%/0.82)] px-2 text-xs text-foreground shadow-md backdrop-blur-md hover:bg-secondary disabled:opacity-50">
                {androidReaderSwitchBusy ? <Loader2 aria-hidden="true" className="size-3.5 animate-spin" /> : <FileText aria-hidden="true" className="size-3.5" />}
                <span>{androidReaderPreference === 'native' ? t('العارض القديم', 'Old reader') : t('العارض الأصلي', 'Native reader')}</span>
              </button>
            )}
            {isAndroidTauriRuntime() && androidNativePdfPreference === 'native' && androidNativePdfAttached
              && selectedHandwritingStrokes.length > 0 && (
              <button type="button" data-testid="button-native-handwriting-to-text-fullscreen"
                onClick={() => { void startNativeHandwritingConversion(); }}
                disabled={nativeHandwritingBusy}
                aria-label={t('مراجعة تحويل الكتابة المحددة إلى نص', 'Review conversion of selected handwriting to text')}
                title={t('تحويل الكتابة إلى نص', 'Convert handwriting to text')}
                className="theme-chrome inline-flex h-10 shrink-0 touch-manipulation items-center gap-1 rounded-xl border border-border/70 bg-[hsl(221_46%_7%/0.82)] px-2 text-xs text-foreground shadow-md backdrop-blur-md hover:bg-secondary disabled:opacity-50">
                {nativeHandwritingBusy ? <Loader2 aria-hidden="true" className="size-3.5 animate-spin" /> : <FileText aria-hidden="true" className="size-3.5" />}
                <span>{t('تحويل النص', 'To text')}</span>
              </button>
            )}
            {!hidePinnedFullscreenExit && fullscreenToggleButton}
            {fullscreenUtilityMenu}
          </div>
        )}
        {isFs && shortcutOwner && (
          <div data-testid="fullscreen-right-utility-controls" dir="ltr"
            className="pointer-events-auto absolute right-3 z-[90] flex items-center"
            style={{
              right: 'max(1.5rem, env(safe-area-inset-right, 0px))',
              top: fullscreenBackOffset
                ? 'calc(max(0.75rem, env(safe-area-inset-top, 0px)) + 3rem)'
                : 'max(0.75rem, env(safe-area-inset-top, 0px))',
            }}>
            <button type="button" data-testid="button-fullscreen-back-library" aria-label={t('العودة إلى المكتبة', 'Back to library')}
              onClick={backToLibrary} title={t('العودة إلى المكتبة', 'Back to library')}
              className="theme-chrome grid size-10 shrink-0 touch-manipulation place-items-center rounded-xl border border-border/70 bg-[hsl(221_46%_7%/0.82)] text-foreground shadow-md backdrop-blur-md transition-colors hover:bg-secondary">
              <ArrowLeft className="size-4 rtl:rotate-180" />
            </button>
          </div>
        )}
        </WorkspaceToolbarPortal>
        {meta?.kind === 'pptx' && pptxRenderer && (
          <Dialog open={pptxActionsOpen} onOpenChange={setPptxActionsOpen}>
            <DialogTrigger asChild>
              <button type="button" data-testid="button-pptx-actions" aria-label={t('إجراءات العرض التقديمي', 'Presentation actions')}
                title={t('إجراءات العرض والتعليقات', 'Presentation and annotation actions')}
                className="theme-chrome absolute right-16 top-3 z-[45] grid size-9 place-items-center rounded-xl border border-border/70 bg-[hsl(221_46%_7%/0.82)] text-foreground shadow-md backdrop-blur-md hover:bg-secondary">
                <Presentation className="size-4" />
              </button>
            </DialogTrigger>
            <DialogContent dir="rtl" className="max-h-[90vh] w-[min(94vw,30rem)] overflow-y-auto p-4">
              <DialogHeader className="sr-only">
                <DialogTitle>{t('إجراءات العرض التقديمي', 'Presentation actions')}</DialogTitle>
              </DialogHeader>
              <PptxDocumentActions
                t={t}
                currentSlide={page}
                slideCount={pageCount}
                annotationsVisible={pptxAnnotationsVisible}
                onToggleAnnotations={() => setPptxAnnotationsVisible((visible) => !visible)}
                hasRecoverySnapshot={hasDocumentRecovery}
                onRestoreAnnotations={() => { void restoreDocumentAnnotations(); }}
                exportBusy={pptxExportBusy}
                onExportPdf={() => { void exportPptxDocument('pdf'); }}
                onExportPptx={() => { void exportPptxDocument('pptx'); }}
                onClearSlide={() => { void clearPptxSlideAnnotations(); }}
                onClearAll={() => { void clearAllDocumentAnnotations(); }}
              />
            </DialogContent>
          </Dialog>
        )}
        {shortcutOwner && meta?.kind === 'pdf' && (
          <GeometryToolPanel
            open={geometryPanelOpen}
            onOpenChange={setGeometryPanelOpen}
            state={geometryTools}
            onChange={updateGeometryTools}
            pageW={sizes?.[page - 1]?.w ?? NOTE_SIZE.w}
            pageH={sizes?.[page - 1]?.h ?? NOTE_SIZE.h}
            t={t}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
          />
        )}
        <div ref={containerRef} dir="ltr" onPointerDownCapture={(event) => {
          if (event.target instanceof Element && event.target.closest('[data-pdf-text-selection]')) return;
          if (event.target instanceof Element && event.target.closest('[data-testid="fullscreen-reader-controls"], [data-testid="fullscreen-page-counter"]')) return;
          if (consumePdfZoomPickPointer({
            isFullscreenPdf: isPdfFullscreen,
            mode: zoomPickMode,
            event,
            allowNonPrimaryPen: windowsDesktopInput,
            zoomAtPoint: zoomAtPickedPoint,
          })) return;
          const bookFlipGesture = isPdfBookMode && isPdfBookFlipGestureEvent(event.nativeEvent);
          if (bookFlipGesture) return;
          beginPptxTouchSwipe(event);
          if (isPdfFullscreen && inputMode === 'scroll' && event.pointerType === 'touch') smoothFullscreenPageTarget.current = null;
          if (!shouldCapturePresenterPointer(event.pointerType, event.isPrimary) && pane === 'primary' && meta?.kind === 'pdf' && layer === 'page') onPrimaryPdfSurfaceInteract?.();
          if (!isMiniWhiteboardDirectManipulationTarget(event.target, event.pointerType, event.isPrimary)
            && (pptxTouchSwipeStart.current?.pointerId !== event.pointerId || event.pointerType === 'touch')) {
            handleSurfacePointerDownCapture?.(event);
          }
        }} onScroll={(event) => { onScroll(); onSyncScroll?.(pane, event.currentTarget); }} {...surfaceHandlersWithoutPointerDownCapture}
          onPointerMoveCapture={(event) => {
            if (event.target instanceof Element && event.target.closest('[data-pdf-text-selection]')) return;
            if (event.target instanceof Element && event.target.closest('[data-testid="fullscreen-reader-controls"], [data-testid="fullscreen-page-counter"]')) return;
            if (isPdfBookMode && isPdfBookFlipGestureEvent(event.nativeEvent)) return;
            if (!isMiniWhiteboardDirectManipulationTarget(event.target, event.pointerType, event.isPrimary)
              && !shouldCapturePresenterPointer(event.pointerType, event.isPrimary) && !yieldToTeacherSelection) {
              pointerHandlers.onPointerMoveCapture(event);
            }
          }}
          onPointerUpCapture={(event) => {
            if (event.target instanceof Element && event.target.closest('[data-pdf-text-selection]')) return;
            if (event.target instanceof Element && event.target.closest('[data-testid="fullscreen-reader-controls"], [data-testid="fullscreen-page-counter"]')) return;
            if (isPdfBookMode && isPdfBookFlipGestureEvent(event.nativeEvent)) return;
            finishPptxTouchSwipe(event);
            if (isMiniWhiteboardDirectManipulationTarget(event.target, event.pointerType, event.isPrimary)) return;
            if (shouldCapturePresenterPointer(event.pointerType, event.isPrimary)) stopPress(event);
            else if (!yieldToTeacherSelection) pointerHandlers.onPointerUpCapture(event);
          }}
          onPointerCancelCapture={(event) => {
            if (event.target instanceof Element && event.target.closest('[data-pdf-text-selection]')) return;
            if (event.target instanceof Element && event.target.closest('[data-testid="fullscreen-reader-controls"], [data-testid="fullscreen-page-counter"]')) return;
            if (isPdfBookMode && isPdfBookFlipGestureEvent(event.nativeEvent)) return;
            if (shouldCapturePresenterPointer(event.pointerType, event.isPrimary)) stopPress(event);
            else if (!isMiniWhiteboardDirectManipulationTarget(event.target, event.pointerType, event.isPrimary) && !yieldToTeacherSelection) pointerHandlers.onPointerCancelCapture(event);
            pptxTouchSwipeStart.current = null;
          }}
          onLostPointerCapture={(event) => {
            if (event.target instanceof Element && event.target.closest('[data-pdf-text-selection]')) return;
            if (event.target instanceof Element && event.target.closest('[data-testid="fullscreen-reader-controls"], [data-testid="fullscreen-page-counter"]')) return;
            if (isPdfBookMode && isPdfBookFlipGestureEvent(event.nativeEvent)) return;
            if (shouldCapturePresenterPointer(event.pointerType, event.isPrimary)) stopPress(event);
            else if (!isMiniWhiteboardDirectManipulationTarget(event.target, event.pointerType, event.isPrimary) && !yieldToTeacherSelection) pointerHandlers.onLostPointerCapture(event);
            pptxTouchSwipeStart.current = null;
          }}
          style={{
            top: toolbarReaderInsets.top,
            right: toolbarReaderInsets.right,
            bottom: toolbarReaderInsets.bottom,
            left: toolbarReaderInsets.left,
            touchAction: 'none',
            scrollbarGutter: layer === 'board' ? 'stable' : 'auto',
            overflowAnchor: miniWhiteboardResizeActive ? 'none' : undefined,
            scrollBehavior: miniWhiteboardResizeActive ? 'auto' : undefined,
            cursor: surfaceCursor,
            scrollSnapType: miniWhiteboardResizeActive || hasExpandedMiniWhiteboard || isPdfFullscreen || meta?.kind === 'pptx' || activeTurnMode === 'continuous' || activeTurnMode === 'book'
              ? 'none'
              : `${layout?.horizontal ? 'x' : 'y'} mandatory`,
          }}
          className={cn(
            'absolute overflow-auto',
            isPdfFullscreen || normalContinuousPdfFitWidth ? 'bg-[#e8eaed]' : 'bg-background',
            presenterOn && !androidSourceScopedPresenter && 'select-none [&_*]:!cursor-[inherit]',
          )}
          data-testid="workspace-scroll" data-view-ready={viewReady ? 'true' : 'false'} data-input-mode={inputMode}
          data-scroll-axis={layout?.horizontal ? 'horizontal' : 'vertical'}
          data-workspace-fullscreen={isFs ? 'true' : 'false'}
          data-toolbar-inset-top={toolbarReaderInsets.top || undefined}
          data-toolbar-inset-right={toolbarReaderInsets.right || undefined}
          data-toolbar-inset-bottom={toolbarReaderInsets.bottom || undefined}
          data-toolbar-inset-left={toolbarReaderInsets.left || undefined}
          data-zoom-pick-mode={isPdfFullscreen ? zoomPickMode ?? undefined : undefined}
          data-presenter={presenterOn && !androidSourceScopedPresenter ? (dotVisible ? 'on' : 'hidden') : 'off'}>
          {!layout || !meta ? (
            <div className="p-7 flex flex-col items-center gap-7">
              {[0, 1].map((i) => <div key={i} className="w-[min(640px,90%)] aspect-[1/1.414] rounded-sm shimmer bg-[hsl(218_30%_14%)]" />)}
            </div>
          ) : (
            <div dir="ltr" className="relative" style={{ height: layout.total, width: innerW }}>
              {isPdfBookMode && meta.kind === 'pdf' && (
                <PdfBookModeStage
                  documentId={docId}
                  contentVersion={meta.contentVersion ?? docId}
                  currentPage={page}
                  pageCount={pageCount}
                  width={bookStageWidth}
                  height={bookStageHeight}
                  pages={bookPageContents}
                  onPageChange={goPage}
                  pageLabel={(currentPage, totalPages) => t(
                    `تقليب كتاب PDF، الصفحة ${currentPage} من ${totalPages}`,
                    `PDF book mode, page ${currentPage} of ${totalPages}`,
                  )}
                />
              )}
              {!isPdfBookMode && slots.map((i) => {
                const n = i + 1;
                const pageIsVisible = i >= range.vf && i <= range.vl;
                const isContinuousPdf = layer === 'page' && meta!.kind === 'pdf' && activeTurnMode === 'continuous';
                const fitModeNeighbors = expandedPdfPageWindowRef.current
                  && layer === 'page'
                  && meta!.kind === 'pdf';
                const slotRenderPriority = fitModeNeighbors
                  ? fitModePageRenderPriority(
                    n,
                    page,
                    scrollDirectionRef.current,
                    adaptivePrefetchAheadRef.current,
                  )
                  : pdfPageRenderPriority(
                    n,
                    page,
                    pageIsVisible,
                    isContinuousPdf,
                  );
                const slotMotionPreviewPriority = isContinuousPdf
                  ? pdfPageMotionPreviewPriority(
                    n,
                    page,
                    pageIsVisible,
                    scrollDirectionRef.current,
                    motionPreviewAhead,
                  )
                  : slotRenderPriority;
                const k = annotationKeyFor(layer, n);
                const live = (i >= rf && i <= rl)
                  || (androidAutoInputRouting && meta!.kind === 'pdf' && pageJumpPreview === n);
                const objs = cache.current.get(k);
                const sz = layoutSizes![i];
                const pageRotation = layer === 'board' ? 0 : pageRotationForPage(pageSettings, n);
                const boardInfo = whiteboardPages[n - 1] ?? DEFAULT_BOARD_INFO;
                const boardAppearance = stableBoardAppearance(defaultBoardAppearance, boardInfo);
                const sourcePdfPage = layer === 'board'
                  ? sourcePageForBoardPage(sourceReferences, n, sourcePdfPageCount)
                  : null;
                const miniExtensionsForPage = layer === 'page' && meta!.kind === 'pdf'
                  ? miniWhiteboardExtensionsByPage.get(n) ?? EMPTY_MINI_WHITEBOARD_EXTENSIONS
                  : EMPTY_MINI_WHITEBOARD_EXTENSIONS;
                const selectedSlotKey = sel.key === k || miniExtensionsForPage.some(
                  (extension) => miniWhiteboardInkStorageKey(docId, extension.id) === sel.key,
                ) ? sel.ids : EMPTY;
                const nativeGeometryGuideActive = n === page
                  && layer === 'page'
                  && meta!.kind === 'pdf'
                  && isAndroidTauriRuntime()
                  && androidNativePdfPreference === 'native'
                  && androidNativePdfAttached
                  && Boolean(geometryTools?.tool);
                const nativeTeacherSelectionActive = n === page
                  && layer === 'page'
                  && meta!.kind === 'pdf'
                  && isAndroidTauriRuntime()
                  && androidNativePdfPreference === 'native'
                  && androidNativePdfAttached
                  && teacherSelectionMode !== null;
                return (
                  <PageSlot
                    key={`${docId}-${layer}-${n}`}
                    docId={docId}
                    contentVersion={meta!.contentVersion ?? docId}
                    pageSlotSurface={isFloatingViewScope ? 'floating' : pane ?? 'primary'}
                    pageVisible={pageIsVisible}
                    renderPriority={slotRenderPriority}
                    motionPreviewPriority={slotMotionPreviewPriority}
                    pageJumpPreview={androidAutoInputRouting && pageJumpPreview === n}
                    landscapePageCache={landscapePageCacheMode
                      && (layout.renderScales[i] ?? zoom) <= 2.5}
                    onPageRendered={onPageRendered}
                    teacherSelectionMode={layer === 'page' && meta!.kind === 'pdf' && n === page && !nativeTeacherSelectionActive ? teacherSelectionMode : null}
                    onTeacherSelectionComplete={finishTeacherSelection}
                    onTeacherSelectionCancel={cancelTeacherSelection}
                    windowsDesktopInput={windowsDesktopInput}
                    n={n}
                    annK={k}
                    nativePdfOwnsRendering={nativePdfOwnsRendering}
                    renderMaxDpr={renderMaxDpr}
                    top={layout.tops[i]}
                    left={Math.round(isPdfFullscreen
                      ? layout.lefts[i]
                      : layout.horizontal || activeTurnMode === 'spread'
                        ? (innerW - layout.maxW) / 2 + layout.lefts[i]
                        : (innerW - layout.ws[i]) / 2)}
                    cssW={layout.ws[i]}
                    cssH={layout.hs[i]}
                    rotation={pageRotation}
                    snap={activeTurnMode !== 'continuous' && !hasExpandedMiniWhiteboard}
                    pageW={sz.w}
                    pageH={sz.h}
                    zoom={meta!.kind === 'pptx' ? layout.renderScales[i] : layer === 'page' ? Math.sqrt(layout.scaleXs[i] * layout.scaleYs[i]) : zoom}
                    sideRoom={fullViewportPptxSlide || layout.horizontal || activeTurnMode === 'spread' || pageRotation !== 0 ? 0 : freeSideRoom}
                    annotationScaleX={layer === 'page' && (pageRotation === 90 || pageRotation === 270) ? layout.scaleYs[i] : layout.scaleXs[i]}
                    annotationScaleY={layer === 'page' && (pageRotation === 90 || pageRotation === 270) ? layout.scaleXs[i] : layout.scaleYs[i]}
                    pdfRenderScale={meta!.kind === 'pdf' ? layout.renderScales[i] : undefined}
                    fullBleed={fullViewportPptxSlide}
                    layer={layer}
                    kind={meta!.kind}
                    imageNote={!!meta!.imageNote}
                    imageNoteUrl={meta!.imageNote && meta!.scientificDiagramEditor !== 'vector' ? imageNoteUrl : null}
                    scientificDiagramEditor={meta!.scientificDiagramEditor}
                    onExportScientificDiagram={exportScientificDiagramCopy}
                    onRestoreScientificDiagram={restoreScientificDiagramOriginal}
                    fullscreen={isFs}
                    paper={meta!.scientificDiagramEditor === 'vector' ? 'plain' : meta!.paper ?? 'grid'}
                    boardBackground={boardAppearance.background}
                    boardCustomColor={boardAppearance.customColor}
                    boardTemplate={boardAppearance.template}
                    boardSplitAxis={boardAppearance.splitAxis ?? 'vertical'}
                    boardSplitRatio={boardAppearance.splitRatio ?? 0.5}
                    boardLineSpacing={boardAppearance.lineSpacing}
                    boardLineColor={boardAppearance.lineColor}
                    boardLineOpacity={boardAppearance.lineOpacity ?? 68}
                    boardLineScale={layout.hs[i] / Math.max(1, whiteboardPageSize(boardAppearance.orientation, { width: sz.w, height: sz.h }, boardAppearance.paperSize, boardAppearance.customDimensions).height)}
                    sourcePage={sourcePdfPage}
                    sourcePageWidth={sourcePdfPage ? sizes?.[sourcePdfPage - 1]?.w : undefined}
                    sourcePageHeight={sourcePdfPage ? sizes?.[sourcePdfPage - 1]?.h : undefined}
                    pdf={pdf}
                    translatorSelectionActive={translatorSelectionActive && n === page && layer === 'page' && meta!.kind === 'pdf'}
                    translatorForceOcr={translatorForceOcr}
                    nativeTextSelectionRequest={nativePdfTextSelectionRequest?.docId === docId
                      && nativePdfTextSelectionRequest.pageNumber === n ? nativePdfTextSelectionRequest : null}
                    autoUseNativeTextSelection={isAndroidTauriRuntime() && androidNativePdfPreference === 'native' && androidNativePdfAttached}
                    onNativeTextSelectionRequestHandled={handleNativePdfTextSelectionRequestHandled}
                    onNativeTextSelectionError={handleNativePdfTextSelectionError}
                    onTranslatorUseDictionary={useDictionaryFromPage}
                    onTranslatorUseGoogle={useExternalTranslatorFromPage}
                    onTranslatorStop={stopTranslatorSelectionFromPage}
                    pptxRenderer={pptxRenderer}
                    pptxTransitionFromPage={pptxTransitionRequest?.toPage === n ? pptxTransitionRequest.fromPage : null}
                    pptxTransitionId={pptxTransitionRequest?.toPage === n ? pptxTransitionRequest.id : null}
                    onPptxTransitionComplete={completePptxTransition}
                    pptxAnnotationsVisible={pptxAnnotationsVisible}
                    live={live}
                    current={n === page}
                    overlay={overlay}
                    objects={objs}
                    overlayObjs={layer === 'board' && overlay && sourcePdfPage
                      ? cache.current.get(annotationKeyFor('page', sourcePdfPage))
                      : undefined}
                    tool={prefs.tool}
                    persistentSelectionMode={persistentSelectionMode}
                    temporarySelectionReturnStyle={temporarySelectionReturnStyle}
                    onTemporarySelectionReturnStyleChange={setTemporarySelectionReturnStyle}
                    inputMode={inputMode}
                    androidAutoInputRouting={androidAutoInputRouting}
                    androidFingerWritingEnabled={androidFingerWritingEnabled}
                    androidFingerOnlyEnabled={androidFingerOnlyEnabled}
                    onAndroidInputSourceChange={activateAndroidInputSource}
                    eraserMode={prefs.eraserMode}
                    eraserOnlyHighlighter={prefs.eraserOnlyHighlighter}
                    eraserSensitivity={prefs.eraserSensitivity}
                    eraserPressureEnabled={prefs.eraserPressureEnabled}
                    pressureCapability={activePressureCapability}
                    presenter={presenterOn && !androidSourceScopedPresenter}
                    penSettings={effectivePenSettings}
                    drawingProfile={drawingProfile}
                    shapeOpacity={prefs.shapeOpacity}
                    shapeToolSettings={shapeToolSettings}
                    onSetShapeDefault={setShapeStyleAsDefault}
                    textOpacity={prefs.textOpacity}
                    highlightBehindInk={highlightBehindInk}
                    smartShapeSettings={smartShapeSettings}
                    onPressureCapability={setPressureCapability}
                    onPressureReport={reportPressureInput}
                    brush={prefs.brush}
                    brushPresetId={activeBrushPresetId}
                    color={activeColor}
                    width={strokeWidth}
                    highlightOpacity={prefs.highlightOpacity}
                    textSize={textSize}
                    selected={selectedSlotKey}
                    selectedKey={sel.key}
                    onCommit={commit}
                    onSelect={onSelect}
                    onToolChange={setAnnotationTool}
                    onError={setRenderError}
                    onSize={reportSize}
                    boardLabel={layer === 'board'
                      ? sourcePdfPage == null
                        ? t(`سبورة الصفحة ${n} · غير مرتبطة بصفحة PDF`, `Board page ${n} · unlinked from PDF`)
                        : t(`سبورة الصفحة ${n} · صفحة PDF ${sourcePdfPage}`, `Board page ${n} · PDF page ${sourcePdfPage}`)
                      : t(`سبورة الصفحة ${n}`, `Board for page ${n}`)}
                    geometryTools={n === page && layer === 'page' && meta!.kind === 'pdf' && !nativeGeometryGuideActive ? geometryTools : null}
                    onGeometryChange={updateGeometryTools}
                    onGeometryCommit={commitGeometryObject}
                    canPasteSelection={(layer === 'board' || (meta!.kind === 'pdf' && layer === 'page'))
                      && hasAnnotationClipboard
                      && annotationClipboardRef.current?.documentId === docId}
                    onCopySelection={copyAnnotationSelection}
                    onPasteSelection={pasteSelectionOnPage}
                    onMoveSelectionAcrossPages={moveSelectionAcrossPdfPages}
                    miniExtensions={miniExtensionsForPage}
                    miniExtensionInk={miniExtensionInkByPage.get(n) ?? EMPTY_MINI_WHITEBOARD_INK}
                    miniPlacementActive={miniWhiteboardPlacementActive && layer === 'page' && meta!.kind === 'pdf'}
                    miniPlacementHint={t(
                      'اسحب داخل الصفحة لتحديد موضع المساحة وارتفاعها؛ اللمسة وحدها لا تضيف شيئًا',
                      'Drag on the page to choose the space position and height; a tap alone adds nothing',
                    )}
                    miniPreset={miniWhiteboardPreset}
                    onMiniWhiteboardCreate={createMiniWhiteboard}
                    onMiniWhiteboardResize={resizeMiniWhiteboard}
                    onMiniWhiteboardResizeStart={beginMiniWhiteboardResize}
                    onMiniWhiteboardResizeEnd={endMiniWhiteboardResize}
                  />
                );
              })}
            </div>
          )}
        </div>

        {pageScrubberVisible && (
          <PdfPageScrubber
            page={page}
            pageCount={pageCount}
            axis={layout?.horizontal ? 'horizontal' : 'vertical'}
            insetTop={toolbarReaderInsets.top}
            insetRight={toolbarReaderInsets.right}
            insetBottom={toolbarReaderInsets.bottom}
            insetLeft={toolbarReaderInsets.left}
            readerRef={containerRef}
            isFullscreen={isFs}
            rightOffset={0}
            revealOnPageChange={!pptxSlideScrubberEnabled}
            label={(currentPage, totalPages) => pptxSlideScrubberEnabled ? t(
              `مقبض الشرائح: الشريحة ${currentPage} من ${totalPages}. اسحبه للتنقل أو اضغط عليه لإدخال رقم.`,
              `Slide scrubber: slide ${currentPage} of ${totalPages}. Drag to navigate or activate to enter a slide.`,
            ) : t(
              `مقبض الصفحات: الصفحة ${currentPage} من ${totalPages}. اسحبه للتنقل أو اضغط عليه لإدخال رقم.`,
              `Page scrubber: page ${currentPage} of ${totalPages}. Drag to navigate or activate to enter a page.`,
            )}
            onNavigate={goPage}
          />
        )}

        {studentMode && (
          <button
            type="button"
            data-testid="button-exit-student-mode"
            aria-label={t('إنهاء وضع الطالب', 'Exit student mode')}
            title={t('إنهاء وضع الطالب', 'Exit student mode')}
            onClick={() => applyStudentMode(false)}
            style={{ opacity: studentExitOpacity, bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
            className="pointer-events-auto absolute left-1/2 z-[96] grid size-10 -translate-x-1/2 place-items-center rounded-full border border-white/20 bg-slate-950/25 text-white/85 backdrop-blur-[2px] transition-opacity duration-200 hover:bg-slate-950/45 hover:text-white active:bg-slate-950/55">
            <X className="size-4" aria-hidden="true" />
          </button>
        )}

        {canAddNextWhiteboardPage && (
          <button
            type="button"
            data-testid="button-add-whiteboard-page-gesture"
            aria-label={t('اسحب لأعلى أو اضغط لإضافة صفحة سبورة', 'Swipe up or tap to add a whiteboard page')}
            title={t('اسحب لأعلى أو اضغط لإضافة صفحة سبورة', 'Swipe up or tap to add a whiteboard page')}
            onPointerDown={startBoardAddGesture}
            onPointerMove={moveBoardAddGesture}
            onPointerUp={finishBoardAddGesture}
            onPointerCancel={(event) => { event.stopPropagation(); boardAddPointer.current = null; }}
            onLostPointerCapture={(event) => { event.stopPropagation(); boardAddPointer.current = null; }}
            disabled={isAddingWhiteboardPage}
            onClick={(event) => {
              event.stopPropagation();
              if (suppressBoardAddClick.current) {
                suppressBoardAddClick.current = false;
                return;
              }
              addNextWhiteboardPage();
            }}
            onWheel={addPageFromBoardWheel}
            className="pointer-events-auto absolute bottom-16 left-1/2 z-[44] flex -translate-x-1/2 touch-none select-none items-center gap-2 rounded-full border border-[hsl(var(--petrol)/0.38)] bg-card/90 px-3 py-2 text-xs font-medium text-card-foreground shadow-md hover:bg-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--petrol))] sm:bottom-3"
          >
            <ArrowUp className="size-4 text-[hsl(var(--petrol))]" aria-hidden="true" />
            <FilePlus2 className="size-4" aria-hidden="true" />
            <span>{t('اسحب لأعلى لإضافة صفحة', 'Swipe up to add page')}</span>
          </button>
        )}

        {isPptxDocument && pageCount > 1 && (
          <div
            data-testid="pptx-edge-navigation"
            data-student-arrows={studentMode ? (studentArrowState.visible ? 'visible' : 'hidden') : 'normal'}
            dir="ltr"
            className={`pointer-events-none absolute z-[90] flex items-end justify-between transition-opacity duration-200 ${studentMode && !studentArrowState.visible ? '[&_button]:pointer-events-none' : ''}`}
            style={{
              opacity: studentMode ? studentArrowState.opacity : undefined,
              top: (!isFs && !sharedPaneLayout ? 48 : 0) + toolbarReaderInsets.top,
              right: toolbarReaderInsets.right,
              bottom: toolbarReaderInsets.bottom,
              left: toolbarReaderInsets.left,
              paddingBottom: 'max(13rem, calc(env(safe-area-inset-bottom, 0px) + 12rem))',
            }}
          >
            <button
              type="button"
              data-testid="button-pptx-next-slide-edge"
              aria-label={t('الشريحة التالية', 'Next slide')}
              title={t('الشريحة التالية', 'Next slide')}
              onClick={() => stepPage(1)}
              disabled={!canGoNext}
              className="pointer-events-auto grid min-h-16 w-11 touch-manipulation place-items-center rounded-full border border-white/15 bg-slate-950/20 text-white/80 shadow-sm backdrop-blur-[2px] transition-colors hover:bg-slate-950/45 hover:text-white active:bg-slate-950/55 disabled:opacity-25 sm:w-12 -translate-x-3"
            >
              <ChevronLeft className="size-7" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="button-pptx-previous-slide-edge"
              aria-label={t('الشريحة السابقة', 'Previous slide')}
              title={t('الشريحة السابقة', 'Previous slide')}
              onClick={() => stepPage(-1)}
              disabled={!canGoPrevious}
              className={`pointer-events-auto grid min-h-16 w-11 touch-manipulation place-items-center rounded-full border border-white/15 bg-slate-950/20 text-white/80 shadow-sm backdrop-blur-[2px] transition-colors hover:bg-slate-950/45 hover:text-white active:bg-slate-950/55 disabled:opacity-25 sm:w-12 translate-x-3`}
            >
              <ChevronRight className="size-7" aria-hidden="true" />
            </button>
          </div>
        )}

        {!documentSurfaceReady && !loadError && (
          <div data-testid="workspace-document-loading" aria-live="polite"
            className={cn(
              'pointer-events-none absolute inset-x-0 bottom-0 z-30 grid place-items-center bg-background/30 px-4 backdrop-blur-[1px]',
            )}
            style={{ top: isFs ? 0 : 48 }}>
            <div className="flex w-[min(90vw,24rem)] max-w-[min(90vw,24rem)] flex-col gap-2 rounded-xl border border-border/80 bg-card/95 px-4 py-3 text-sm text-foreground shadow-xl">
              <div className="flex items-center gap-2">
                {renderError
                  ? <AlertTriangle className="size-4 shrink-0 text-destructive" />
                  : <Loader2 className="size-4 shrink-0 animate-spin text-[hsl(var(--petrol))]" />}
                <div className="min-w-0 flex-1">
                  <span>
                    {renderError || t('جارٍ فتح الملف وعرض الصفحة…', 'Opening the document and rendering the page…')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {meta && <ZoomPill label={zoomLabel} locked={zoomLocked} onToggleLock={toggleZoomLock} changeKey={zoom} pingKey={zoomPillPing}
          lockLabel={t('تثبيت التكبير الحالي', 'Lock current zoom')} unlockLabel={t('فتح قفل التكبير', 'Unlock zoom')} />}

        {floatingInputControlVisible && shortcutOwner && meta && (
          <button
            ref={modeButtonRef}
            type="button"
            data-testid="button-pen-scroll-write-toggle"
            data-input-mode={inputMode}
            data-input-mode-button-pressed={inputModeButtonPressed ? 'true' : 'false'}
            data-android-touch-mode={androidAutoInputRouting ? (androidFingerOnlyEnabled ? 'finger-only' : androidFingerWritingEnabled ? 'pen-and-finger' : 'pen-only') : undefined}
            aria-pressed={inputModeButtonPressed}
            aria-label={androidAutoInputRouting
              ? androidFingerModeAction
              : inputMode === 'write'
                ? t('التبديل إلى تحريك الصفحة في الاتجاهين', 'Switch to moving the page in both directions')
                : t('التبديل إلى الكتابة بالقلم', 'Switch to writing with the pen')}
            title={androidAutoInputRouting
              ? androidFingerModeAction
              : inputMode === 'write'
                ? t('وضع الكتابة بالقلم نشط — اضغط ثم اسحب الصفحة أفقيًا ورأسيًا', 'Pen writing is active — tap, then drag the page horizontally or vertically')
                : t('وضع تحريك الصفحة نشط — اسحب لتحريكها في الاتجاهين', 'Page-move mode is active — drag in either direction')}
            onPointerDown={onModeButtonPointerDown}
            onPointerMove={onModeButtonPointerMove}
            onPointerUp={finishModeButtonPointer}
            onPointerCancel={finishModeButtonPointer}
            onLostPointerCapture={finishModeButtonPointer}
            onClick={() => {
              if (suppressModeButtonClickRef.current) {
                suppressModeButtonClickRef.current = false;
                if (clearModeButtonClickTimerRef.current != null) window.clearTimeout(clearModeButtonClickTimerRef.current);
                clearModeButtonClickTimerRef.current = null;
                return;
              }
              if (modeButtonTucked) { setModeButtonExpanded(true); scheduleModeButtonRetuck(); return; }
              if (modeButtonTuckSide) scheduleModeButtonRetuck();
              if (androidAutoInputRouting) cycleAndroidInputMode();
              else switchInputMode(inputMode === 'write' ? 'scroll' : 'write');
            }}
            className={cn(
              'workspace-mode fixed z-[46] grid size-12 place-items-center rounded-full border-0 bg-transparent p-0 transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--gold))]',
            )}
            data-edge-tucked={modeButtonTucked ? modeButtonTuckSide : undefined}
            style={{ left: modeButtonTucked && modeButtonTuckSide ? tuckedLeft(modeButtonTuckSide, window.innerWidth, 48) : modeButtonPosition.x, top: modeButtonPosition.y, touchAction: 'none', cursor: modeButtonDragRef.current?.moved ? 'grabbing' : 'grab' }}
          >
            <img
              src={modeToggleIconUrl}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none size-full object-contain"
            />
            {androidAutoInputRouting && androidFingerWritingEnabled && !androidFingerOnlyEnabled && (
              <span aria-hidden="true" className="pointer-events-none absolute bottom-1 right-1 grid size-4 place-items-center rounded-full border border-white/80 bg-[hsl(221_46%_7%/0.96)] text-white shadow-md">
                <Hand className="size-2.5" />
              </span>
            )}
            {androidAutoInputRouting && (
              <span data-testid="status-floating-input-mode" aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/40 bg-[hsl(221_46%_7%/0.94)] px-1 py-0.5 text-[8px] font-semibold leading-[11px] text-white shadow-md">
                {androidFingerModeBadge}
              </span>
            )}
          </button>
        )}

        <aside data-testid="files-sidebar" aria-label={t('ملفات المكتبة', 'Library files')}
          aria-hidden={!filesOpen} inert={!filesOpen}
          className={cn('aew-motion-drawer theme-chrome absolute inset-y-0 flex w-[min(12rem,calc(100vw-1rem))] flex-col border-border bg-[hsl(221_44%_9%/0.98)] shadow-2xl backdrop-blur-md transition-[transform,opacity] duration-200 ease-out will-change-transform',
            filesOpen ? 'z-[90]' : 'z-[35]',
            filesPanelSide === 'end' ? 'end-0 border-s' : filesPanelSide === 'left' ? 'left-0 border-e' : 'right-0 border-s',
            filesOpen ? 'translate-x-0 opacity-100' : cn('pointer-events-none opacity-0',
              filesPanelSide === 'left' ? '-translate-x-full'
                : filesPanelSide === 'right' ? 'translate-x-full'
                  : 'ltr:translate-x-full rtl:-translate-x-full'),
            isLibraryFileDragActive && 'pointer-events-none')}>
            <div className="flex items-center gap-2 p-3 border-b border-border">
              <FolderOpen className="size-4 text-[hsl(var(--gold))]" />
              <h2 className="font-semibold text-sm flex-1">{t('ملفات المكتبة', 'Library files')}</h2>
              <button type="button" data-testid="button-close-files-sidebar" aria-label={t('إغلاق قائمة الملفات', 'Close file list')} onClick={() => setFilesOpen(false)} className="grid size-11 shrink-0 touch-manipulation place-items-center rounded-lg hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))]"><X className="size-4" /></button>
            </div>
            <label className="p-3 pb-2">
              <span className="sr-only">{t('ابحث في الملفات', 'Search files')}</span>
              <input data-testid="input-sidebar-file-search" value={fileQuery} onChange={(e) => setFileQuery(e.target.value)} placeholder={t('ابحث في ملفاتك…', 'Search your files…')} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-ring" />
            </label>
            <div data-testid="files-sidebar-grid" className="min-h-0 flex-1 overflow-y-auto px-2">
              <div className="flex flex-col gap-2">
              {libraryDocs.filter((d) => d.title.toLocaleLowerCase().includes(fileQuery.trim().toLocaleLowerCase())).map((d) => (
                <button key={d.id} type="button" data-testid={`sidebar-file-${d.id}`}
                  onPointerDown={(event) => beginLibraryFilePointerDrag(d.id, event)}
                  onPointerMove={moveLibraryFilePointerDrag}
                  onPointerUp={(event) => finishLibraryFilePointerDrag(event)}
                  onPointerCancel={(event) => finishLibraryFilePointerDrag(event, true)}
                  onClick={(event) => {
                  if (suppressFileOpenClick.current) { event.preventDefault(); event.stopPropagation(); suppressFileOpenClick.current = false; return; }
                  navigate(`/document/${encodeURIComponent(d.id)}`);
                }}
                  className={cn('relative flex min-h-[10.5rem] min-w-0 touch-none select-none flex-col items-center rounded-lg border-b border-border/70 px-2 py-3 text-center transition-colors hover:bg-secondary', d.id === docId && 'bg-[hsl(var(--petrol)/0.22)] ring-1 ring-[hsl(var(--petrol)/0.55)]')}>
                <span className="relative block aspect-[3/4] w-24 shrink-0 self-center overflow-hidden rounded-md border border-border/70 bg-[hsl(var(--paper))]">
                    {d.thumbnail
                      ? <img data-testid={`sidebar-file-cover-${d.id}`} src={d.thumbnail} alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-cover object-top" />
                      : d.kind === 'pptx'
                        ? <span className="grid h-full w-full place-items-center bg-[hsl(var(--petrol)/0.08)] text-[hsl(var(--petrol))]"><Presentation className="size-8" /></span>
                        : d.kind === 'note'
                          ? <span className={cn('relative block h-full w-full', `paper-${d.paper ?? 'grid'}`)}><PenLine className="absolute bottom-2 start-2 size-4 text-[hsl(var(--petrol))]" /></span>
                          : <span className="grid h-full w-full place-items-center text-muted-foreground"><FileText className="size-8" /></span>}
                    <span aria-hidden="true" className="absolute bottom-1 end-1 rounded bg-[hsl(220_45%_12%/0.86)] px-1 text-[9px] font-semibold text-[hsl(var(--gold))]">
                      {d.kind === 'pdf' ? 'PDF' : d.kind === 'pptx' ? 'PPTX' : t('ملاحظة', 'Note')}
                    </span>
                  </span>
                  <span className="mt-1.5 block w-full truncate text-xs font-medium">{d.title}</span>
                  <span className="block w-full truncate text-[10px] text-muted-foreground">{d.pageCount} {t('صفحات', 'pages')}</span>
                  <span aria-hidden="true" data-testid={`sidebar-file-drag-${d.id}`} title={t('اسحب الملف إلى مساحة العمل', 'Drag file into workspace')}
                    onClick={(event) => { event.preventDefault(); event.stopPropagation(); }}
                    className="absolute end-2 top-2 grid size-10 touch-none place-items-center rounded-md bg-background/85 text-muted-foreground shadow hover:text-[hsl(var(--gold))]">
                    <GripVertical className="size-4" />
                  </span>
                </button>
              ))}
              {libraryDocs.filter((d) => d.title.toLocaleLowerCase().includes(fileQuery.trim().toLocaleLowerCase())).length === 0 && (
                <p data-testid="empty-files-sidebar" className="p-5 text-center text-sm text-muted-foreground">{libraryDocs.length ? t('لا توجد ملفات مطابقة للبحث.', 'No matching files.') : t('مكتبتك فارغة. ارجع للمكتبة لاستيراد ملف PDF.', 'Your library is empty. Return to the library to import a PDF.')}</p>
              )}
              </div>
            </div>
            {!isFs && <button type="button" data-testid="button-sidebar-library" onClick={() => navigate('/')} className="m-3 mt-1 h-9 rounded-lg bg-secondary text-sm hover:bg-secondary/80">{t('فتح المكتبة كاملة', 'Open full library')}</button>}
            {androidAutoInputRouting && (
              <button
                type="button"
                data-testid="sidebar-toggle-keep-screen-on"
                aria-pressed={keepScreenOnEnabled}
                aria-label={t('إبقاء الشاشة نشطة', 'Keep screen on')}
                title={t('إبقاء الشاشة نشطة أثناء استخدام التطبيق', 'Keep screen on while using the app')}
                onClick={() => {
                  const enabled = !keepScreenOnEnabled;
                  setKeepScreenOnEnabled(enabled);
                  saveAndroidKeepScreenOnPreference(enabled);
                }}
                className={cn(
                  'mx-3 mb-3 mt-1 flex min-h-11 shrink-0 touch-manipulation items-center gap-2 rounded-lg border px-2.5 text-start text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))]',
                  keepScreenOnEnabled
                    ? 'border-[hsl(var(--gold)/.55)] bg-[hsl(var(--gold)/.12)] text-foreground'
                    : 'border-border/70 text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}
              >
                <Sun aria-hidden="true" className={cn('size-4 shrink-0', keepScreenOnEnabled && 'text-[hsl(var(--gold))]')} />
                <span className="min-w-0 flex-1 leading-4">{t('إبقاء الشاشة نشطة', 'Keep screen on')}</span>
                <span aria-hidden="true" className="shrink-0 rounded-full bg-background/70 px-1.5 py-0.5 text-[9px]">
                  {keepScreenOnEnabled ? t('نشط', 'On') : t('متوقف', 'Off')}
                </span>
              </button>
            )}
        </aside>

        {meta && shortcutOwner && (
          <WorkspaceToolbarPortal host={toolbarPortalHost} enabled={toolbarPortalEnabled}>
          <FloatingToolbar
            sharedPaneLayout={sharedPaneLayout}
            inputMode={inputMode}
            onInputMode={switchInputMode}
            tool={prefs.tool}
            brush={prefs.brush}
            shape={prefs.shape}
            color={activeColor}
            palette={palette}
            onPaletteChange={toolbarEvents.onPaletteChange}
            level={activeQuickLevel}
            widths={widths}
            preciseWidth={preciseWidth}
            widthMin={widthMin}
            widthMax={widthMax}
            onPreciseWidth={toolbarEvents.onPreciseWidth}
            quickColors={quickColors}
            onQuickColors={setQuickColors}
            quickColorOpacities={quickColorOpacities}
            onQuickColorOpacities={setQuickColorOpacities}
            onQuickColor={toolbarEvents.onQuickColor}
            drawingProfile={drawingProfile}
            drawingProfiles={drawingToolSettings.profiles}
            shapeOpacity={prefs.shapeOpacity}
            textOpacity={prefs.textOpacity}
            shapeToolSettings={shapeToolSettings}
            onShapeToolStyleChange={toolbarEvents.onShapeToolStyleChange}
            onSetShapeDefault={setShapeStyleAsDefault}
            onApplyShapeStyleToAll={toolbarEvents.onApplyShapeStyleToAll}
            onDrawingProfileChange={toolbarEvents.onDrawingProfileChange}
            onProfileQuickSize={toolbarEvents.onProfileQuickSize}
            onProfilePreciseWidth={toolbarEvents.onProfilePreciseWidth}
            pressureCapability={pressureCapability}
            pressureModeEnabled={penSettings.pressureMode === 'auto' && (!androidAutoInputRouting || activeAndroidInputSource === 'stylus')}
            highlightOpacity={drawingProfile.opacity}
            onHighlightOpacity={toolbarEvents.onHighlightOpacity}
            selCount={sel.ids.length}
            canUndo={canUndo}
            canRedo={canRedo}
            canClear={currentObjs.length > 0}
            clearLabel={layer === 'board' ? t(`مسح سبورة الصفحة ${page}`, `Clear board ${page}`) : t(`مسح تعليقات الصفحة ${page}`, `Clear marks on page ${page}`)}
            state={tb}
            onState={setTb}
            presentation={resolvedToolbarPresentation}
            onPresentation={toolbarEvents.onPresentation}
            smartDock={smartDock}
            onSmartDock={setSmartDock}
            onOpenCustomizeToolbar={toolbarEvents.onOpenCustomizeToolbar}
            canUseTeacherTools={canAccessTeacherTools}
            teacherToolsActive={teacherMenuOpen || !!teacherSelectionMode}
            onTeacherTools={toolbarEvents.onTeacherTools}
            penPresets={penPresets}
            activePenPreset={activePenPreset}
            brushStudioState={brushStudioState}
            brushStudioOpen={brushStudioOpen}
            brushStudioFamilyFilter={brushStudioFamilyFilter}
            brushStudioSelectionId={brushStudioSelectionId}
            activeBrushPresetId={activeBrushPresetId}
            onOpenBrushStudio={toolbarEvents.onOpenBrushStudio}
            onBrushStudioOpenChange={setBrushStudioOpen}
            onBrushStudioFamilyFilterChange={toolbarEvents.onBrushStudioFamilyFilterChange}
            onBrushStudioActivePresetChange={setBrushStudioSelectionId}
            onAddBrushStudioPreset={toolbarEvents.onAddBrushStudioPreset}
            onRemoveBrushStudioPreset={toolbarEvents.onRemoveBrushStudioPreset}
            onHideBrushStudioPreset={toolbarEvents.onHideBrushStudioPreset}
            onUnhideBrushStudioPreset={toolbarEvents.onUnhideBrushStudioPreset}
            onMoveBrushStudioPreset={toolbarEvents.onMoveBrushStudioPreset}
            onUseBrushStudioPreset={toolbarEvents.onUseBrushStudioPreset}
            penColor={drawingToolSettings.profiles[prefs.brush].color}
            onPenPreset={toolbarEvents.onPenPreset}
            eraserMode={prefs.eraserMode}
            onEraserMode={toolbarEvents.onEraserMode}
            eraserOnlyHighlighter={prefs.eraserOnlyHighlighter}
            onEraserOnlyHighlighter={toolbarEvents.onEraserOnlyHighlighter}
            eraserSensitivity={prefs.eraserSensitivity}
            onEraserSensitivity={toolbarEvents.onEraserSensitivity}
            eraserPressureEnabled={prefs.eraserPressureEnabled}
            eraserPressureAvailable={pressureCapability === 'available'
              && (!androidAutoInputRouting || activeAndroidInputSource === 'stylus')}
            onEraserPressureEnabled={toolbarEvents.onEraserPressureEnabled}
            canManageDocumentAnnotations={!!meta}
            hasDocumentAnnotationRecovery={meta?.kind === 'pdf' ? hasPdfRecovery : hasDocumentRecovery}
            canExportAnnotatedPdf={meta?.kind === 'pdf' && layer === 'page'}
            onClearCurrentPageAnnotations={toolbarEvents.onClearCurrentPageAnnotations}
            onClearAllDocumentAnnotations={toolbarEvents.onClearAllDocumentAnnotations}
            onRestoreDocumentAnnotations={toolbarEvents.onRestoreDocumentAnnotations}
            onExportAnnotatedPdf={toolbarEvents.onExportAnnotatedPdf}
            onTool={setTool}
            onBrush={toolbarEvents.onBrush}
            onShape={toolbarEvents.onShape}
            onColor={toolbarEvents.onColor}
            onPenColor={toolbarEvents.onPenColor}
            onLevel={toolbarEvents.onLevel}
            onUndo={undo}
            onRedo={redo}
            onDelete={deleteSelected}
            onClear={requestClearCurrentAnnotations}
            keys={keys}
            presenterOn={presenterOn}
            dotVisible={dotVisible}
            presenterStyle={remote.presenter.style}
            presenterSize={remote.presenter.size}
            presenterColor={remote.presenter.color}
            presenterTrailDurationSeconds={remote.presenter.trailDurationSeconds}
            onPresenterStyle={toolbarEvents.onPresenterStyle}
            onPresenterSize={toolbarEvents.onPresenterSize}
            onPresenterColor={toolbarEvents.onPresenterColor}
            onPresenterTrailDuration={toolbarEvents.onPresenterTrailDuration}
            onTogglePresenter={togglePresenter}
            onToggleDot={toolbarEvents.onToggleDot}
            canUseGeometryTools={meta?.kind === 'pdf' && layer === 'page'}
            geometryToolsActive={geometryPanelOpen || !!geometryTools?.tool}
            onToggleGeometryTools={toolbarEvents.onToggleGeometryTools}
            fullscreen={isFs}
            onFullscreen={toggleFullscreen}
            zoomLabel={zoomLabel}
            fitMode={fit === 'width' || fit === 'page' ? fit : null}
            zoomLocked={zoomLocked}
            onToggleZoomLock={toggleZoomLock}
            onZoomIn={toolbarEvents.onZoomIn}
            onZoomOut={toolbarEvents.onZoomOut}
            onFitWidth={toolbarEvents.onFitWidth}
            onFitPage={toolbarEvents.onFitPage}
            onOpenSettings={toolbarEvents.onOpenSettings}
            onOpenPenSettings={toolbarEvents.onOpenPenSettings}
            onOpenToolbarSettings={toolbarEvents.onOpenToolbarSettings}
            filesOpen={filesOpen}
            onToggleFiles={toolbarEvents.onToggleFiles}
            calculatorOpen={calc.open}
            onToggleCalculator={calc.toggle}
            onToggleBoard={toolbarEvents.onToggleBoard}
            onTogglePreviousTool={toolbarEvents.onTogglePreviousTool}
            whiteboardOpen={layer === 'board'}
            onMainToolbarAction={toolbarEvents.onMainToolbarAction}
            onOpenStickerLibrary={toolbarEvents.onOpenStickerLibrary}
            imageInsertBusy={imageInsertBusy}
            quickControlCenterProps={quickControlCenterProps}
            androidRuntime={androidAutoInputRouting}
            edgeHandleAvoidance={edgeHandleAvoidance}
            onOpenScrollSettings={toolbarEvents.onOpenScrollSettings}
            currentPage={page}
            totalPages={pageCount}
            onNextPage={toolbarEvents.onNextPage}
            onPrevPage={toolbarEvents.onPrevPage}
            onHideToolbar={toolbarEvents.onHideToolbar}
          />
          </WorkspaceToolbarPortal>
        )}
        <PresenterPointer
          surfaceRef={containerRef}
          cfg={remote.presenter}
          active={presenterOn}
          pointerTypeFilter={presenterPointerTypeFilter}
        />

        {!isFs && !persistentPdfPageCounter && !pdfPageScrubberEnabled && pageSettings.pageNumberPosition !== 'hidden' && layout && (
          <div data-testid="page-number-indicator" aria-live="polite"
            className={cn('page-number-indicator-surface pointer-events-none absolute start-4 z-20 rounded-full border border-border/80 bg-card/95 px-3 py-1.5 text-xs font-mono-num text-card-foreground shadow-md backdrop-blur-sm',
              pageSettings.pageNumberPosition === 'top' ? 'top-14' : 'bottom-14')}>
            {page} / {pageCount}
          </div>
        )}

        {shortcutOwner && <PageSettingsPanel
          open={pageSettingsOpen}
          onOpenChange={setPageSettingsOpen}
          settings={{ ...pageSettings, rotation: currentPageRotation }}
          onChange={(next) => {
            const requestedRotation = normalizePageRotation(next.rotation);
            const rotationChanged = requestedRotation !== currentPageRotation;
            const rotationState = rotationChanged
              ? withPageRotation(pageSettings, page, requestedRotation)
              : pageSettings;
            const effective = normalizePageSettings({
              ...next,
              rotation: pageSettings.rotation,
              rotationByPage: rotationState.rotationByPage,
            });
            if (
              effective.scrollDirection !== pageSettings.scrollDirection ||
              effective.turnMode !== pageSettings.turnMode ||
              effective.androidPdfBookMode !== pageSettings.androidPdfBookMode ||
              rotationChanged
            ) pendingLayoutPage.current = page - 1;
            setPageSettings(effective);
            if (effective.fitMode !== pageSettings.fitMode) applyFitMode(effective.fitMode);
            if (effective.turnMode !== pageSettings.turnMode) {
              if (effective.turnMode === 'single' || (isPptxDocument && effective.turnMode === 'page')) applyFitMode('page');
              else if (effective.turnMode === 'spread') applyFitMode('width');
            }
          }}
          onQuickAction={(action) => {
            if (action === 'single') {
              pendingLayoutPage.current = page - 1;
              setPageSettings({ ...pageSettings, turnMode: 'single', androidPdfBookMode: false });
              applyFitMode('page');
            } else if (action === 'spread') {
              pendingLayoutPage.current = page - 1;
              setPageSettings({ ...pageSettings, turnMode: 'spread', androidPdfBookMode: false });
              applyFitMode('width');
            }
            else if (action === 'rotate') {
              pendingLayoutPage.current = page - 1;
              setPageRotation(currentPageRotation + 90);
            }
            else if (action === 'fit') applyFitMode(pageSettings.fitMode);
          }}
          onReset={() => {
            const defaults = readDefaultPageSettings();
            pendingLayoutPage.current = page - 1;
            setPageSettings(defaults);
            applyFitMode(defaults.fitMode);
          }}
          allowAndroidBookMode={androidAutoInputRouting && meta?.kind === 'pdf'}
          onSaveDefault={() => {
            saveDefaultPageSettings(pageSettings);
            toast({ title: t('تم حفظ الإعدادات الافتراضية للمستندات الجديدة', 'Saved as defaults for new documents') });
          }}
        />}

        {layer === 'board' && (
          <WhiteboardExportDialog
            open={whiteboardExportOpen}
            onOpenChange={setWhiteboardExportOpen}
            page={page}
            pageCount={pageCount}
            busy={whiteboardExportBusy}
            onExport={(format, pages) => { void exportWhiteboard(format, pages); }}
          />
        )}
        {layer === 'board' && (
          <WhiteboardPageManager
            open={whiteboardPageManagerOpen}
            onOpenChange={setWhiteboardPageManagerOpen}
            currentPage={page}
            pageCount={pageCount}
            pdfPageCount={sourcePdfPageCount}
            pdfCurrentPage={currentPdfSourcePage}
            currentAppearance={currentBoardAppearance}
            pdfBusy={whiteboardPdfImportProgress}
            selectedImage={layer === 'board' && sel.ids.length === 1 && sel.key === annotationKeyFor('board', page)
              ? cache.current.get(sel.key)?.find((object): object is ImageObj => object.type === 'image' && sel.ids.includes(object.id)) ?? null
              : null}
            onUpdateSelectedImage={updateSelectedWhiteboardImage}
            onAddPages={addWhiteboardPages}
            onImportPdfPages={importPdfPagesToWhiteboard}
            onSavePhoto={saveWhiteboardPhoto}
            onApplyPhoto={applyWhiteboardPhoto}
          />
        )}
        <PdfAnnotationExportDialog
          open={pdfAnnotationExportOpen}
          onOpenChange={setPdfAnnotationExportOpen}
          page={page}
          pageCount={pageCount}
          busy={pdfAnnotationExportBusy}
          progress={pdfAnnotationExportProgress}
          onExport={(pages) => { void exportPdfAnnotations(pages); }}
        />
        {shortcutOwner && meta?.kind === 'pdf' && layer === 'page' && (
          <SmartOcrTranslatorPanel
            open={translatorOpen}
            onClose={closeTranslator}
            pageNumber={page}
            selectionActive={translatorSelectionActive}
            onStartSelection={() => {
              setTranslatorOpen(false);
              setTranslatorSelectionActive(true);
              setTranslatorForceOcr(false);
              setNativePdfTextSelectionRequest(null);
              setNativePdfTextSelectionProcessing(false);
              setTranslatorSelectedText('');
              setTranslatorSelectionSource(null);
              setTranslatorQuery('');
            }}
            onStopSelection={() => {
              setTranslatorSelectionActive(false);
              setTranslatorForceOcr(false);
              setNativePdfTextSelectionRequest(null);
              setNativePdfTextSelectionProcessing(false);
            }}
            selectedText={translatorSelectedText}
            selectionSource={translatorSelectionSource}
            query={translatorQuery}
            onQueryChange={setTranslatorQuery}
            mode={translatorMode}
            onModeChange={(mode) => {
              setTranslatorMode(mode);
              writeJSON('aew:translator-mode', mode);
            }}
            dictionaryState={translatorDictionaryState}
            dictionaryError={translatorDictionaryError}
            matches={translatorMatches}
            arabTermEnabled={arabTermEnabled}
            arabTermMatches={arabTermMatches}
            arabTermSearchState={arabTermSearchState}
            arabTermSearchError={arabTermSearchError}
            entries={translatorEntries}
            history={translatorHistory}
            onSaveEntry={saveTranslatorEntry}
            onToggleFavorite={toggleTranslatorFavorite}
            onDeleteEntry={removeTranslatorEntry}
            onUseHistory={useTranslatorHistory}
            onCopy={() => { void copyTranslatorText(); }}
            onExternalTranslate={openExternalTranslator}
            onSpeak={speakTranslatorText}
            localVoiceLabel={translatorSpeechVoiceLabel}
            speechRate={translatorSpeechRate}
            onSpeechRateChange={(rate) => {
              const normalized = Math.max(0.75, Math.min(1.5, Math.round(rate * 4) / 4));
              setTranslatorSpeechRate(normalized);
              writeJSON('aew:translator-speech-rate', normalized);
            }}
          />
        )}
        <ConfirmDialog
          open={annotationClearPrompt === 'page'}
          onOpenChange={(open) => { if (!open) setAnnotationClearPrompt(null); }}
          title={meta?.kind === 'pdf' && layer === 'page'
            ? t('مسح تعليقات صفحة PDF الحالية؟', 'Clear annotations on this PDF page?')
            : layer === 'board'
              ? t('مسح كتابة صفحة السبورة الحالية؟', 'Clear writing on this whiteboard page?')
              : t('مسح الكتابة على الصفحة الحالية؟', 'Clear writing on this page?')}
          description={meta?.kind === 'pdf' && layer === 'page'
            ? t('سيتم حذف التعليقات المضافة لهذه الصفحة فقط، ولن يتغير محتوى PDF أو تعليقات الصفحات الأخرى. يمكنك استخدام «تراجع» لاستعادتها.', 'Only annotations on this page will be cleared. The PDF content and annotations on other pages stay unchanged. Use Undo to restore them.')
            : t('سيتم مسح الكتابة المضافة للطبقة الحالية في هذه الصفحة فقط. لن يتغير محتوى الملف أو بقية الصفحات، ويمكنك استخدام «تراجع» للاستعادة.', 'Only writing on the current layer and page will be cleared. The original file and other pages stay unchanged; use Undo to restore it.')}
          confirmLabel={t('مسح الصفحة الحالية', 'Clear current page')}
          onConfirm={() => { setAnnotationClearPrompt(null); void clearCurrentDocumentPageAnnotations(); }}
        />
        <ConfirmDialog
          open={annotationClearPrompt === 'pdf'}
          onOpenChange={(open) => { if (!open) setAnnotationClearPrompt(null); }}
          title={t('مسح تعليقات ملف PDF بالكامل؟', 'Clear all annotations in this PDF?')}
          description={t('سيشمل المسح التعليقات المضافة على جميع صفحات ملف PDF الحالي فقط. لن يُحذف الملف أو محتواه أو السبورة. سيُحفظ سجل استعادة محلي، ويمكن التراجع عن العملية.', 'This clears user annotations on every page of this PDF only. It does not delete the PDF, its page content, or the whiteboard. A local recovery snapshot is saved, and the action can be undone.')}
          confirmLabel={t('مسح تعليقات جميع الصفحات', 'Clear all page annotations')}
          onConfirm={() => { setAnnotationClearPrompt(null); void clearAllPdfAnnotations(); }}
        />
        <ConfirmDialog
          open={annotationClearPrompt === 'document'}
          onOpenChange={(open) => { if (!open) setAnnotationClearPrompt(null); }}
          title={meta?.kind === 'pptx' ? t('مسح الكتابة على العرض بالكامل؟', 'Clear writing on the entire presentation?') : t('مسح الكتابة على الملف بالكامل؟', 'Clear writing on the entire document?')}
          description={t('سيتم مسح التعليقات والكتابة المضافة على كل صفحات هذا الملف وطبقات السبورة. لن يتغير الملف الأصلي، وستُحفظ نسخة استعادة محلية ويمكن استخدام «تراجع».', 'This clears added annotations on every page and whiteboard layer in this document. The original file stays unchanged; a local recovery snapshot is saved and Undo is available.')}
          confirmLabel={t('مسح كل صفحات الملف', 'Clear all document pages')}
          onConfirm={() => { setAnnotationClearPrompt(null); void clearAllDocumentAnnotations(); }}
        />
        {layout && !isFs && !shortcutOwner && (!hideBottomQuickInputMode || layer === 'board') && (
          <div aria-label={t('حالة القراءة', 'Reading status')} aria-live="polite" data-testid="text-current-page" className="theme-chrome pointer-events-none absolute bottom-4 start-4 z-20 h-8 px-3 rounded-full flex items-center gap-2 text-xs bg-[hsl(221_46%_8%/0.9)] border border-[hsl(218_30%_22%)] text-muted-foreground shadow-[var(--shadow-md)]">
            <span className={cn('size-1.5 rounded-full', layer === 'board' ? 'bg-[hsl(var(--gold))]' : 'bg-[hsl(var(--petrol))]')} />
            {layer === 'board' && <span className="font-semibold">{t('سبورة', 'Board')}</span>}
            {!hideBottomQuickInputMode && <button type="button" data-testid="button-quick-input-mode" data-input-mode={inputMode}
              data-android-touch-mode={androidAutoInputRouting ? (androidFingerOnlyEnabled ? 'finger-only' : androidFingerWritingEnabled ? 'pen-and-finger' : 'pen-only') : undefined}
              aria-pressed={inputModeButtonPressed}
              aria-label={androidAutoInputRouting ? androidFingerModeAction : inputMode === 'scroll' ? t('تبديل إلى وضع الكتابة', 'Switch to write mode') : t('تبديل إلى وضع التمرير', 'Switch to scroll mode')}
              onClick={(event) => {
                if (androidAutoInputRouting) cycleAndroidInputMode();
                else switchInputMode(inputMode === 'write' ? 'scroll' : 'write');
                event.currentTarget.blur();
              }}
              className="pointer-events-auto inline-flex items-center gap-1.5 border-s border-border ps-2 font-semibold text-[hsl(var(--gold))] hover:text-[hsl(var(--petrol))]">
              {renderInputModeIcon()}
              <span data-testid="status-input-mode">
                {androidAutoInputRouting ? androidFingerModeStatus : inputMode === 'scroll' ? 'SCROLL · تمرير' : 'WRITE · كتابة'}
                {!androidAutoInputRouting && keys.toggleMode && <span className="opacity-60 font-mono-num"> [{keys.toggleMode}]</span>}
              </span>
            </button>}
            {layer === 'board' && (
              <>
                <button type="button" data-testid="button-manage-whiteboard-pages" title={t('إدارة صفحات السبورة والصور والقوالب', 'Manage board pages, photos and templates')}
                  aria-label={t('إدارة صفحات السبورة والصور والقوالب', 'Manage board pages, photos and templates')}
                  onClick={() => setWhiteboardPageManagerOpen(true)}
                  className="pointer-events-auto inline-grid size-7 place-items-center rounded-md border border-border/70 text-foreground hover:bg-secondary">
                  <FilePlus2 className="size-3.5" />
                </button>
              <WhiteboardSettingsMenu
                orientation={whiteboardDisplay.orientation}
                displayMode={whiteboardDisplay.displayMode}
                scrollAxis={whiteboardDisplay.scrollAxis}
                paperSize={whiteboardDisplay.paperSize}
                customDimensions={whiteboardDisplay.customDimensions}
                template={whiteboardDisplay.template}
                splitAxis={whiteboardDisplay.splitAxis}
                splitRatio={whiteboardDisplay.splitRatio}
                background={whiteboardBackground}
                customColor={whiteboardCustomColor}
                lineSpacing={whiteboardLineSpacing}
                lineColor={whiteboardLineColor}
                lineOpacity={whiteboardLineOpacity}
                customPresets={whiteboardCustomPresets}
                scrollSettings={{ preset: effectiveWhiteboardScrollSettings.preset, sensitivity: effectiveWhiteboardScrollSettings.sensitivity }}
                currentPage={page}
                pageCount={sourcePdfPageCount}
                sourcePage={sourcePageForBoardPage(sourceReferences, page, sourcePdfPageCount)}
                fileSettingsCustomized={Object.keys(whiteboardDisplayOverrides).length > 0}
                onOrientationChange={changeWhiteboardOrientation}
                onDisplayModeChange={changeWhiteboardDisplayMode}
                onScrollAxisChange={updateWhiteboardAxis}
                onPaperSizeChange={(paperSize) => updateWhiteboardDisplay({ paperSize })}
                onCustomDimensionsChange={(customDimensions) => updateWhiteboardDisplay({ customDimensions })}
                onTemplateChange={(template) => updateWhiteboardDisplay({ template })}
                onSplitChange={(patch) => updateWhiteboardDisplay(patch)}
                onBackgroundChange={(background) => updateWhiteboardDisplay({ background })}
                onCustomColorChange={(customColor) => updateWhiteboardDisplay({ customColor })}
                onLineSpacingChange={(lineSpacing) => updateWhiteboardDisplay({ lineSpacing })}
                onLineColorChange={(lineColor) => updateWhiteboardDisplay({ lineColor })}
                onLineOpacityChange={(lineOpacity) => updateWhiteboardDisplay({ lineOpacity })}
                onScrollSettingsChange={(scroll) => updateWhiteboardDisplay({ scroll })}
                onResetFileSettings={resetWhiteboardSettingsForDocument}
                onSourcePageChange={(sourcePage) => updateBoardSourceReference(page, sourcePage)}
                onOpenExport={() => setWhiteboardExportOpen(true)}
                onOpenAppSettings={() => goSettings('whiteboard')}
              />
              </>
            )}
            {isPdfFullscreen
              ? <span data-testid="status-scroll-axis-fixed" title={t('يتم تمرير صفحات الملف رأسيًا في وضع ملء الشاشة', 'Fullscreen scrolls through the document vertically')}
                className="pointer-events-none inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                <ArrowUpDown className="size-3.5" />{t('رأسي', 'Vertical')}
              </span>
              : <button type="button" data-testid="button-scroll-axis-toggle" aria-label={t(
                scrollAxis === 'vertical' ? 'التمرير رأسي، اضغط للتبديل إلى أفقي' : 'التمرير أفقي، اضغط للتبديل إلى رأسي',
                scrollAxis === 'vertical' ? 'Vertical scrolling; click to switch to horizontal' : 'Horizontal scrolling; click to switch to vertical',
              )} title={scrollAxis === 'vertical'
                ? t('المحور الرأسي للريموت والعجلة؛ سحب الصفحة يحركها في الاتجاهين', 'Vertical axis for remote and wheel; dragging the page pans both ways')
                : t('المحور الأفقي للريموت والعجلة؛ سحب الصفحة يحركها في الاتجاهين', 'Horizontal axis for remote and wheel; dragging the page pans both ways')}
                onClick={(event) => {
                  if (inputMode !== 'scroll') switchInputMode('scroll');
                  setScrollAxis(scrollAxis === 'vertical' ? 'horizontal' : 'vertical');
                  event.currentTarget.blur();
                }}
                className="pointer-events-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-foreground hover:bg-secondary">
                {scrollAxis === 'vertical' ? <ArrowUpDown className="size-3.5" /> : <ArrowLeftRight className="size-3.5" />}
                {scrollAxis === 'vertical' ? t('رأسي', 'Vertical') : t('أفقي', 'Horizontal')}
              </button>}
            <button type="button" data-testid="button-quick-presentation-mode" aria-pressed={remote.presenter.presentationMode}
              aria-label={remote.presenter.presentationMode ? t('إيقاف وضع العرض بالريموت', 'Turn off presentation remote mode') : t('تشغيل وضع العرض بالريموت', 'Turn on presentation remote mode')}
              title={remote.presenter.presentationMode ? t('وضع العرض بالريموت مفعل', 'Presentation remote mode is on') : t('تفعيل وضع العرض بالريموت', 'Enable presentation remote mode')}
              onClick={() => remote.setPresenter({ presentationMode: !remote.presenter.presentationMode })}
              className={cn('pointer-events-auto grid size-6 place-items-center rounded-md hover:bg-secondary', remote.presenter.presentationMode && 'text-[hsl(var(--petrol))]')}>
              <Presentation className="size-3.5" />
            </button>
            {presenterOn && (
              <span data-testid="status-presenter" className="border-s border-border ps-2 font-semibold text-[hsl(5_75%_68%)] flex items-center gap-1">
                <Crosshair className="size-3" />{dotVisible ? t('مؤشر العرض', 'Pointer') : t('المؤشر مخفي', 'Pointer hidden')}
                {keys.toggleLaser && <span className="opacity-60 font-mono-num">[{keys.toggleLaser}]</span>}
              </span>
            )}
          </div>
        )}
        <SitePanelBubbles bubbles={[
          { kind: 'assistant', visible: assistantMinimized, onOpen: () => { void restoreAssistantBubble(); } },
          { kind: 'browser', visible: browserMinimized, onOpen: () => { void restoreBrowserBubble(); } },
        ]} />
      </div>
    </div>
  );
}

type MiniWhiteboardResizeViewport = {
  top: number;
  left: number;
  extensionId: string;
  extensionTop: number | null;
  extensionElement: HTMLElement | null;
}

function restoreMiniWhiteboardResizeViewport(container: HTMLElement, saved: MiniWhiteboardResizeViewport) {
  const currentTop = saved.extensionElement?.isConnected
    && saved.extensionElement.dataset.testid === `mini-whiteboard-extension-${saved.extensionId}`
    ? saved.extensionElement.getBoundingClientRect().top
    : null;
  container.scrollTop = miniWhiteboardResizeScrollTop(saved.top, saved.extensionTop, currentTop);
  container.scrollLeft = saved.left;
}

const EMPTY: string[] = [];
const EMPTY_MINI_WHITEBOARD_EXTENSIONS: MiniWhiteboardExtension[] = [];
const EMPTY_MINI_WHITEBOARD_INK: Record<string, AnnObj[]> = {};

interface SlotProps {
  docId: string; contentVersion: string; pageSlotSurface: 'primary' | 'secondary' | 'floating'; pageVisible: boolean;
  renderPriority: number; motionPreviewPriority: number; pageJumpPreview: boolean;
  landscapePageCache: boolean; onPageRendered: (page: number) => void;
  teacherSelectionMode: Extract<TeacherAction, 'crop' | 'cover'> | null;
  onTeacherSelectionComplete: (purpose: 'crop' | 'cover', points: number[], pageNumber: number, pageWidth: number, pageHeight: number, rotation: number) => void;
  onTeacherSelectionCancel: () => void;
  windowsDesktopInput: boolean;
  inputMode: InputMode; androidAutoInputRouting: boolean; androidFingerWritingEnabled: boolean; androidFingerOnlyEnabled: boolean; onAndroidInputSourceChange: (source: AndroidInputSource) => void; presenter: boolean;
  eraserMode: EraserMode;
  eraserOnlyHighlighter: boolean; eraserSensitivity: number; eraserPressureEnabled: boolean;
  pressureCapability: PressureCapability;
  boardBackground: BoardBackground; boardCustomColor: string; boardTemplate: WhiteboardTemplate; boardSplitAxis: 'vertical' | 'horizontal'; boardSplitRatio: number; boardLineSpacing: number; boardLineColor: string; boardLineOpacity: number; boardLineScale: number;
  sourcePage: number | null; sourcePageWidth?: number; sourcePageHeight?: number;
  pptxRenderer: PptxRenderer | null; pptxAnnotationsVisible: boolean;
  pptxTransitionFromPage: number | null; pptxTransitionId: number | null; onPptxTransitionComplete: (id: number) => void;
  penSettings: PenSettings; drawingProfile: DrawingToolProfile; shapeOpacity: number; shapeToolSettings: ShapeToolSettings; onSetShapeDefault: (style: ShapeToolStyle) => void; highlightBehindInk: boolean;
  onPressureCapability: (capability: PressureCapability) => void;
  onPressureReport: (report: PressureInputReport) => void;
  smartShapeSettings: SmartShapeSettings;
  fullscreen: boolean; renderMaxDpr: number;
  n: number; annK: string; top: number; left: number; cssW: number; cssH: number; pageW: number; pageH: number; zoom: number;
  annotationScaleX: number; annotationScaleY: number; pdfRenderScale?: number; sideRoom?: number; fullBleed?: boolean;
  rotation: PageSettings['rotation']; snap: boolean; bookMode?: boolean;
  layer: Layer; kind: DocMeta['kind']; imageNote: boolean; paper: string; imageNoteUrl: string | null; scientificDiagramEditor?: DocMeta['scientificDiagramEditor'];
  onExportScientificDiagram: () => void; onRestoreScientificDiagram: () => void;
   pdf: PDFDocumentProxy | null; live: boolean; current: boolean; overlay: boolean;
   nativePdfOwnsRendering: boolean;
  translatorSelectionActive: boolean;
  translatorForceOcr: boolean;
  nativeTextSelectionRequest: NativePdfTextSelectionRequest | null;
  autoUseNativeTextSelection: boolean;
  onNativeTextSelectionRequestHandled: (requestId: number) => void;
  onNativeTextSelectionError: (message: string) => void;
  onTranslatorUseDictionary: (text: string, source: 'pdf-text' | 'ocr') => void;
  onTranslatorUseGoogle: (text: string, source: 'pdf-text' | 'ocr') => void;
  onTranslatorStop: () => void;
  objects: AnnObj[] | undefined; overlayObjs: AnnObj[] | undefined;
  geometryTools: GeometryToolState | null; onGeometryChange: (state: GeometryToolState | null) => void; onGeometryCommit: (object: AnnObj | AnnObj[]) => void;
  canPasteSelection: boolean;
  selectedKey: string;
  onCopySelection: (pageNumber: number, ids: string[]) => void;
  onPasteSelection: (pageNumber: number) => void;
  onMoveSelectionAcrossPages: (input: {
    sourcePage: number;
    objects: AnnObj[];
    sourceAnchor: { x: number; y: number };
    clientX: number;
    clientY: number;
  }) => boolean;
   tool: Tool; persistentSelectionMode: boolean; temporarySelectionReturnStyle: TemporarySelectionReturnStyle | null;
   onTemporarySelectionReturnStyleChange: (style: TemporarySelectionReturnStyle | null) => void;
   brush: Brush; brushPresetId: string | null; color: string; width: number; highlightOpacity: number; textOpacity: number; textSize: number; selected: string[];
  onCommit: (k: string, next: AnnObj[]) => void; onSelect: (k: string, ids: string[]) => void; onToolChange: (tool: Tool) => void;
  onError: (m: string) => void;
  onSize: (p: number, w: number, h: number, options?: PdfPageSizeOptions) => Promise<void>;
  boardLabel: string;
  miniExtensions: MiniWhiteboardExtension[];
  miniExtensionInk: Record<string, AnnObj[]>;
  miniPlacementActive: boolean;
  miniPlacementHint: string;
  miniPreset: MiniWhiteboardPresetDraft;
  onMiniWhiteboardCreate: (page: number, anchorRatio: number, height: number) => void;
  onMiniWhiteboardResize: (id: string, height: number) => void;
  onMiniWhiteboardResizeStart: (extensionId: string, extensionElement: HTMLElement | null) => void;
  onMiniWhiteboardResizeEnd: () => void;
}

type MiniWhiteboardBackgroundProps = Parameters<typeof miniWhiteboardBackgroundStyle>[0];

const MiniWhiteboardBackground = memo(function MiniWhiteboardBackground(props: MiniWhiteboardBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={miniWhiteboardBackgroundStyle(props)}
    />
  );
});

/**
 * One page slot. Far slots render only a frame; "live" slots (visible +-1)
 * mount the PDF canvas and the interactive annotation layer.
 */
const PageSlot = memo(function PageSlot(p: SlotProps) {
  const tracePageSlotCommit = isAndroidDeviceRuntime()
    && isAndroidPdfMotionFrameTraceCaptureArmed()
    && p.kind === 'pdf'
    && p.layer === 'page'
    && (p.current || p.pageVisible);
  const pageSlotRenderStartedAt = tracePageSlotCommit ? performance.now() : 0;
  const { annK, onCommit, onSelect } = p;
  const pageSlotHasCommittedRef = useRef(false);
  const pageSlotLastTracedRenderRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    const renderPhase = pageSlotHasCommittedRef.current ? 'update' : 'mount';
    pageSlotHasCommittedRef.current = true;
    if (!tracePageSlotCommit || pageSlotLastTracedRenderRef.current === pageSlotRenderStartedAt) return;
    pageSlotLastTracedRenderRef.current = pageSlotRenderStartedAt;
    const pageSlotCommitDurationMs = performance.now() - pageSlotRenderStartedAt;
    if (isAndroidPdfMotionFrameTraceCaptureArmed()) {
      recordAndroidPdfFrameWork('page-slot-commit', pageSlotCommitDurationMs);
    }
    recordAndroidPdfPageRenderEvent({
      pageNumber: p.n,
      ...(p.current ? { currentPageNumber: p.n } : {}),
      phase: 'page-slot-commit',
      pageSlotRenderPhase: renderPhase,
      pageSlotRenderDurationMs: pageSlotCommitDurationMs,
      pageSlotIsCurrent: p.current,
      pageSlotVisible: p.pageVisible,
      pageSlotLive: p.live,
      pageSlotSurface: p.pageSlotSurface,
    });
  }, [tracePageSlotCommit, tracePageSlotCommit ? pageSlotRenderStartedAt : 0]);
  const commitHere = useCallback((next: AnnObj[]) => onCommit(annK, next), [annK, onCommit]);
  const selectHere = useCallback((ids: string[]) => onSelect(annK, ids), [annK, onSelect]);
  const noteRuleSpacing = Math.max(1, Math.round((p.paper === 'lined' ? 26 : 18) * p.zoom));
  const boardRuleSpacing = Math.max(8, Math.round(p.boardLineSpacing * p.boardLineScale));
  const miniFlow = useMemo(() => miniWhiteboardPageFlow(
    p.pageH,
    p.miniExtensions,
    MINI_WHITEBOARD_COLLAPSED_HANDLE_HEIGHT_PX / Math.max(0.1, p.zoom),
  ), [p.pageH, p.miniExtensions, p.zoom]);
  const hasMiniExtensions = p.kind === 'pdf' && p.layer === 'page' && miniFlow.extensions.length > 0;
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const extendedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [bookSnapshotUrl, setBookSnapshotUrl] = useState<string | null>(null);
  const [bookSnapshotImageReady, setBookSnapshotImageReady] = useState(false);
  const bookSnapshotUrlRef = useRef<string | null>(null);
  const bookSnapshotAllowedRef = useRef(false);
  const bookSnapshotKeyRef = useRef('');
  const bookSnapshotRequestedKeyRef = useRef('');
  const bookSnapshotGenerationRef = useRef(0);
  const bookSnapshotUsesCompositeRef = useRef(hasMiniExtensions);
  bookSnapshotUsesCompositeRef.current = hasMiniExtensions;
  const bookSnapshotKey = `${p.docId}:${p.n}:${p.pdfRenderScale ?? p.zoom}:${p.rotation}:${p.cssW}x${p.cssH}:${hasMiniExtensions ? 'composite' : 'page'}`;
  bookSnapshotAllowedRef.current = p.bookMode === true && p.current;
  bookSnapshotKeyRef.current = bookSnapshotKey;
  const [sourceCanvasRevision, setSourceCanvasRevision] = useState(0);
  const [extendedCanvasReady, setExtendedCanvasReady] = useState(false);
  const [placementDrag, setPlacementDrag] = useState<{ startY: number; currentY: number } | null>(null);
  const resizeDragRef = useRef<{
    id: string; startY: number; startHeight: number; pointerId: number;
    latestY: number; frame: number;
  } | null>(null);
  const resizeZoomRef = useRef(p.zoom);
  resizeZoomRef.current = p.zoom;
  const resizeCallbacksRef = useRef({
    onResize: p.onMiniWhiteboardResize,
    onEnd: p.onMiniWhiteboardResizeEnd,
  });
  resizeCallbacksRef.current = {
    onResize: p.onMiniWhiteboardResize,
    onEnd: p.onMiniWhiteboardResizeEnd,
  };
  const [resizingExtensionId, setResizingExtensionId] = useState<string | null>(null);
  const [resizePreview, setResizePreview] = useState<{ id: string; requestedHeight: number } | null>(null);
  const resizePreviewExtension = resizePreview
    ? miniFlow.extensions.find((extension) => extension.id === resizePreview.id)
    : undefined;
  const resizePreviewDisplayHeight = (extension: (typeof miniFlow.extensions)[number]) => {
    if (resizePreview?.id !== extension.id) return extension.displayHeight;
    return resizePreview.requestedHeight < MINI_WHITEBOARD_MIN_HEIGHT
      ? MINI_WHITEBOARD_COLLAPSED_HANDLE_HEIGHT_PX / Math.max(0.1, p.zoom)
      : Math.max(MINI_WHITEBOARD_MIN_HEIGHT, Math.min(MINI_WHITEBOARD_MAX_HEIGHT, resizePreview.requestedHeight));
  };
  const resizePreviewExpanded = (extension: (typeof miniFlow.extensions)[number]) => resizePreview?.id === extension.id
    ? resizePreview.requestedHeight >= MINI_WHITEBOARD_MIN_HEIGHT
    : !extension.collapsed;
  const visibleMiniFlowHeight = miniFlow.height + (resizePreviewExtension
    ? resizePreviewDisplayHeight(resizePreviewExtension) - resizePreviewExtension.displayHeight
    : 0);
  const placementDistance = placementDrag ? Math.abs(placementDrag.currentY - placementDrag.startY) : 0;
  const showPlacementPreview = !!placementDrag
    && placementDistance >= MINI_WHITEBOARD_DRAG_THRESHOLD_PX / Math.max(0.1, p.zoom);
  const placementPreviewTop = placementDrag ? Math.min(placementDrag.startY, placementDrag.currentY) : 0;
  const placementPreviewHeight = Math.min(
    MINI_WHITEBOARD_MAX_HEIGHT,
    Math.max(MINI_WHITEBOARD_INITIAL_MIN_HEIGHT, placementDistance),
  );
  const captureBookSnapshot = useCallback((canvas: HTMLCanvasElement, key: string, force = false) => {
    if (!bookSnapshotAllowedRef.current || bookSnapshotRequestedKeyRef.current === key
      && !force || canvas.width <= 0 || canvas.height <= 0) return;
    bookSnapshotRequestedKeyRef.current = key;
    const generation = ++bookSnapshotGenerationRef.current;
    canvas.toBlob((blob) => {
      if (!blob) return;
      if (generation !== bookSnapshotGenerationRef.current
        || !bookSnapshotAllowedRef.current
        || key !== bookSnapshotKeyRef.current) return;
      const nextUrl = URL.createObjectURL(blob);
      const previousUrl = bookSnapshotUrlRef.current;
      bookSnapshotUrlRef.current = nextUrl;
      setBookSnapshotImageReady(false);
      setBookSnapshotUrl(nextUrl);
      if (previousUrl) URL.revokeObjectURL(previousUrl);
    }, 'image/webp', 0.84);
  }, []);

  const onPdfCanvasRendered = useCallback((_pageNumber: number, canvas: HTMLCanvasElement) => {
    sourceCanvasRef.current = canvas;
    setSourceCanvasRevision((revision) => revision + 1);
    if (bookSnapshotAllowedRef.current && !bookSnapshotUsesCompositeRef.current) {
      captureBookSnapshot(canvas, bookSnapshotKeyRef.current);
    }
  }, [captureBookSnapshot]);

  useEffect(() => {
    if (p.bookMode && p.current) {
      if (!hasMiniExtensions && sourceCanvasRef.current) captureBookSnapshot(sourceCanvasRef.current, bookSnapshotKey);
      return;
    }
    bookSnapshotAllowedRef.current = false;
    bookSnapshotGenerationRef.current += 1;
    bookSnapshotRequestedKeyRef.current = '';
    const previousUrl = bookSnapshotUrlRef.current;
    bookSnapshotUrlRef.current = null;
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    setBookSnapshotImageReady(false);
    setBookSnapshotUrl(null);
  }, [captureBookSnapshot, bookSnapshotKey, hasMiniExtensions, p.bookMode, p.current]);

  useEffect(() => () => {
    bookSnapshotGenerationRef.current += 1;
    const previousUrl = bookSnapshotUrlRef.current;
    bookSnapshotUrlRef.current = null;
    if (previousUrl) URL.revokeObjectURL(previousUrl);
  }, []);

  useLayoutEffect(() => {
    const source = sourceCanvasRef.current;
    const target = extendedCanvasRef.current;
    if (!hasMiniExtensions || !source || !target) return;
    try {
      drawMiniWhiteboardPageRaster(source, target, miniFlow, p.pageH);
      setExtendedCanvasReady(true);
      if (p.bookMode && p.current) captureBookSnapshot(target, bookSnapshotKey, true);
    } catch {
      // Keep the last completed composite visible if a replacement cannot be composed.
    }
  }, [bookSnapshotKey, captureBookSnapshot, hasMiniExtensions, miniFlow, p.bookMode, p.current, p.pageH, sourceCanvasRevision]);

  const placementPoint = (event: React.PointerEvent<SVGSVGElement>) => {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  };
  const beginMiniPlacement = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!p.miniPlacementActive || !p.live || p.kind !== 'pdf' || p.layer !== 'page') return;
    event.preventDefault();
    event.stopPropagation();
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Placement still works without capture for taps. */ }
    const point = placementPoint(event);
    setPlacementDrag({
      startY: point.y,
      currentY: point.y,
    });
  };
  const moveMiniPlacement = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!placementDrag) return;
    event.preventDefault();
    const point = placementPoint(event);
    setPlacementDrag((current) => current ? { ...current, currentY: point.y } : null);
  };
  const finishMiniPlacement = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!placementDrag) return;
    event.preventDefault();
    event.stopPropagation();
    const point = placementPoint(event);
    const anchorY = miniWhiteboardSourceYAtDisplayY(Math.min(placementDrag.startY, point.y), miniFlow);
    const placement = resolveMiniWhiteboardPlacement({
      anchorY,
      startY: placementDrag.startY,
      endY: point.y,
      pageHeight: p.pageH,
      zoom: p.zoom,
    });
    if (placement) p.onMiniWhiteboardCreate(p.n, placement.anchorRatio, placement.height);
    setPlacementDrag(null);
  };
  const startMiniResize = (event: React.PointerEvent<HTMLButtonElement>, extension: MiniWhiteboardExtension) => {
    event.preventDefault();
    event.stopPropagation();
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Keep the resize usable without pointer capture. */ }
    resizeDragRef.current = {
      id: extension.id,
      startY: event.clientY,
      startHeight: extension.collapsed ? 0 : extension.height,
      pointerId: event.pointerId,
      latestY: event.clientY,
      frame: 0,
    };
    setResizePreview({
      id: extension.id,
      requestedHeight: extension.collapsed ? 0 : extension.height,
    });
    setResizingExtensionId(extension.id);
    p.onMiniWhiteboardResizeStart(
      extension.id,
      event.currentTarget.closest<HTMLElement>('[data-testid^="mini-whiteboard-extension-"]'),
    );
  };
  const moveMiniResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    const resize = resizeDragRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    event.preventDefault();
    resize.latestY = event.clientY;
    if (resize.frame) return;
    resize.frame = requestAnimationFrame(() => {
      resize.frame = 0;
      if (resizeDragRef.current !== resize) return;
      const requestedHeight = resize.startHeight + (resize.latestY - resize.startY) / Math.max(0.1, p.zoom);
      setResizePreview({ id: resize.id, requestedHeight });
    });
  };
  const finishMiniResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    const resize = resizeDragRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    if (resize.frame) cancelAnimationFrame(resize.frame);
    const finalY = Number.isFinite(event.clientY) ? event.clientY : resize.latestY;
    const requestedHeight = resize.startHeight + (finalY - resize.startY) / Math.max(0.1, p.zoom);
    p.onMiniWhiteboardResize(resize.id, requestedHeight);
    resizeDragRef.current = null;
    setResizePreview(null);
    setResizingExtensionId(null);
    p.onMiniWhiteboardResizeEnd();
  };
  useEffect(() => () => {
    const resize = resizeDragRef.current;
    if (!resize) return;
    if (resize.frame) cancelAnimationFrame(resize.frame);
    resizeDragRef.current = null;
    resizeCallbacksRef.current.onResize(
      resize.id,
      resize.startHeight + (resize.latestY - resize.startY) / Math.max(0.1, resizeZoomRef.current),
    );
    resizeCallbacksRef.current.onEnd();
  }, []);

  const background = p.kind === 'note'
    ? p.imageNoteUrl
      ? <img src={p.imageNoteUrl} alt="" draggable={false} className="absolute inset-0 size-full object-fill" />
      : <div className={cn('absolute inset-0', `paper-${p.paper}`)} style={{ ['--rule' as string]: `${noteRuleSpacing}px` }} />
    : p.live && p.pdf && !p.nativePdfOwnsRendering
      ? <>
        <div
          className={cn('absolute overflow-hidden', hasMiniExtensions ? 'left-0 top-0' : 'inset-0')}
          style={hasMiniExtensions ? {
            width: p.pageW * p.zoom,
            height: p.pageH * p.zoom,
            opacity: extendedCanvasReady ? 0 : 1,
            pointerEvents: extendedCanvasReady ? 'none' : 'auto',
          } : undefined}
        >
          <PdfCanvas pdf={p.pdf} docId={p.docId} contentVersion={p.contentVersion} pageNumber={p.n} scale={p.pdfRenderScale ?? p.zoom} rotation={p.rotation} priority={p.renderPriority} motionPreviewPriority={p.motionPreviewPriority} pageJumpPreview={p.pageJumpPreview} maxDpr={p.renderMaxDpr} landscapePageCache={p.landscapePageCache} onError={p.onError} onSize={p.onSize} onRendered={p.onPageRendered} onCanvasRendered={onPdfCanvasRendered} />
          {p.bookMode && p.current && !hasMiniExtensions && bookSnapshotUrl && (
            <img
              data-book-page-snapshot
              src={bookSnapshotUrl}
              alt=""
              draggable={false}
              decoding="async"
              onLoad={() => setBookSnapshotImageReady(true)}
              onError={() => setBookSnapshotImageReady(false)}
              className="pointer-events-none absolute inset-0 size-full object-fill opacity-0"
            />
          )}
        </div>
        {hasMiniExtensions && <>
          <canvas ref={extendedCanvasRef} data-testid={`canvas-pdf-extended-${p.n}`}
            className="absolute inset-0 size-full bg-white" style={{ opacity: extendedCanvasReady ? 1 : 0 }} aria-hidden />
          {p.bookMode && p.current && bookSnapshotUrl && (
            <img
              data-book-page-snapshot
              data-book-snapshot-composite
              src={bookSnapshotUrl}
              alt=""
              draggable={false}
              decoding="async"
              onLoad={() => setBookSnapshotImageReady(true)}
              onError={() => setBookSnapshotImageReady(false)}
              className="pointer-events-none absolute inset-0 z-[1] size-full object-fill opacity-0"
            />
          )}
          {miniFlow.extensions.map((extension) => (
            <div key={extension.id} data-testid={`mini-whiteboard-extension-${extension.id}`}
              className="mini-whiteboard-extension-enter absolute left-0 z-[2] overflow-hidden border-y border-[hsl(var(--petrol)/0.25)] shadow-sm"
              style={{
                top: extension.displayTop * p.zoom,
                width: p.pageW * p.zoom,
                height: resizePreviewDisplayHeight(extension) * p.zoom,
              }}>
              <MiniWhiteboardBackground
                template={extension.template}
                backgroundColor={extension.backgroundColor}
                lineColor={extension.lineColor}
                lineSpacing={extension.lineSpacing * p.zoom}
                lineOpacity={extension.lineOpacity}
                imageDataUrl={extension.backgroundImageDataUrl}
                imageFit={extension.backgroundImageFit}
              />
              {extension.watermarkText && <span className="pointer-events-none absolute bottom-2 end-3 z-[2] select-none text-xs font-semibold text-slate-700/20">
                {extension.watermarkText}
              </span>}
            </div>
          ))}
        </>}
      </>
      : p.live && p.pptxRenderer
        ? <PptxSlideCanvas
          renderer={p.pptxRenderer}
          pageNumber={p.n}
          pageWidth={p.pageW}
          zoom={p.zoom}
          maxDpr={p.renderMaxDpr}
          onError={p.onError}
          onRendered={p.onPageRendered}
          transitionFromPage={p.pptxTransitionFromPage}
          transitionId={p.pptxTransitionId}
          onTransitionComplete={p.onPptxTransitionComplete}
        />
      : <div className="absolute inset-0 bg-[hsl(40_20%_93%)]" />;
  const showPptxAnnotations = p.kind !== 'pptx' || p.pptxAnnotationsVisible;
  const boardColor = p.boardBackground === 'dark' ? '#0b111b'
    : p.boardBackground === 'custom' ? p.boardCustomColor : '#ffffff';
  const renderAnnotationLayer = (
    annotationKey: string,
    objects: AnnObj[],
    pageHeight: number,
    keySuffix: string,
    isMiniWhiteboard = false,
  ) => (
    <AnnotationLayer
      key={`${annotationKey}-${p.inputMode}-${p.presenter ? 'ptr' : 'ink'}-${keySuffix}`}
      annotationKey={annotationKey}
      objects={objects}
      pageW={p.pageW}
      pageH={pageHeight}
      scale={p.layer === 'board'
        ? Math.sqrt((p.cssW / Math.max(1, p.pageW)) * (p.cssH / Math.max(1, pageHeight)))
        : p.zoom}
      scaleX={p.layer === 'board' ? p.cssW / Math.max(1, p.pageW) : p.annotationScaleX}
      sideRoom={isMiniWhiteboard ? 0 : p.layer === 'page' ? (p.sideRoom ?? 0) : 0}
      scaleY={p.layer === 'board' ? p.cssH / Math.max(1, pageHeight) : p.annotationScaleY}
      tool={p.tool}
      persistentSelectionMode={p.persistentSelectionMode}
      temporarySelectionReturnStyle={p.temporarySelectionReturnStyle}
      onTemporarySelectionReturnStyleChange={p.onTemporarySelectionReturnStyleChange}
      eraserMode={p.eraserMode}
      eraserOnlyHighlighter={p.eraserOnlyHighlighter}
      eraserSensitivity={p.eraserSensitivity}
      eraserPressureEnabled={p.eraserPressureEnabled}
      pressureCapability={p.pressureCapability}
      brush={p.brush}
      brushPresetId={p.current ? p.brushPresetId : undefined}
      color={p.color}
      width={p.width}
      highlightOpacity={p.highlightOpacity}
      textSize={p.textSize}
      selected={p.selectedKey === annotationKey ? p.selected : []}
       interactive={p.inputMode === 'write' && !p.presenter && !p.translatorSelectionActive && !(p.geometryTools?.tool && p.geometryTools.visible)}
       moveSelectedObjectInScroll={p.inputMode === 'scroll' && !p.presenter && !p.translatorSelectionActive && !(p.geometryTools?.tool && p.geometryTools.visible)}
       androidAutoInputRouting={p.androidAutoInputRouting && !p.presenter && !p.translatorSelectionActive && !(p.geometryTools?.tool && p.geometryTools.visible)}
      androidFingerWritingEnabled={p.androidFingerWritingEnabled}
      androidFingerOnlyEnabled={p.androidFingerOnlyEnabled}
      onAndroidInputSourceChange={p.onAndroidInputSourceChange}
      windowsDesktopInput={p.windowsDesktopInput}
      onSelect={(ids) => p.onSelect(annotationKey, ids)}
      onToolChange={p.onToolChange}
      onCommit={(next) => p.onCommit(annotationKey, next)}
      penSettings={p.penSettings}
      drawingProfile={p.drawingProfile}
      shapeOpacity={p.shapeOpacity}
      shapeToolSettings={p.shapeToolSettings}
      onSetShapeDefault={p.onSetShapeDefault}
      textOpacity={p.textOpacity}
      highlightBehindInk={p.highlightBehindInk}
      smartShapeSettings={p.smartShapeSettings}
      scientificDiagramEditor={!isMiniWhiteboard && p.current && p.layer === 'page' ? p.scientificDiagramEditor : undefined}
      onExportScientificDiagram={isMiniWhiteboard ? undefined : p.onExportScientificDiagram}
      onRestoreScientificDiagram={isMiniWhiteboard ? undefined : p.onRestoreScientificDiagram}
      pageNumber={p.n}
      isCurrentPage={p.current}
      canPasteSelection={!isMiniWhiteboard && p.canPasteSelection}
       onCopySelection={isMiniWhiteboard ? () => undefined : p.onCopySelection}
       onPasteSelection={isMiniWhiteboard ? () => undefined : p.onPasteSelection}
      onMoveSelectionAcrossPages={!isMiniWhiteboard && p.layer === 'page' && p.kind === 'pdf' ? p.onMoveSelectionAcrossPages : undefined}
      onPressureCapability={p.onPressureCapability}
      onPressureReport={p.onPressureReport}
    />
  );
  const isPdfPageSurface = p.kind === 'pdf' && p.layer === 'page';

  return (
    <div
      data-testid={`page-slot-${p.n}`}
      data-page={p.n}
      data-current-page={p.current ? 'true' : undefined}
      data-book-snapshot-ready={p.bookMode && p.current && bookSnapshotImageReady ? 'true' : undefined}
      data-book-snapshot-composite={p.bookMode && p.current && hasMiniExtensions && bookSnapshotUrl ? 'true' : undefined}
      data-document-id={p.docId}
      data-document-kind={p.kind}
      data-page-layer={p.layer}
      data-image-note={p.imageNote ? 'true' : undefined}
      data-page-rotation={p.rotation}
      aria-label={`${p.layer === 'board' ? 'سبورة' : 'صفحة'} ${p.n}`}
      className={cn('absolute',
        isPdfPageSurface && 'bg-white',
        p.bookMode
          ? 'overflow-hidden rounded-none shadow-none'
          : p.fullBleed
          ? 'overflow-hidden'
          : isPdfPageSurface
          ? 'rounded-[2px] shadow-none'
          : 'rounded-[2px] shadow-[0_18px_50px_-18px_hsl(222_60%_2%/0.9),0_0_0_1px_hsl(220_30%_30%/0.4)]',
        resizePreview && 'overflow-visible',
        p.layer === 'board' && 'ring-1 ring-[hsl(var(--gold)/0.6)]',
        p.current && !isPdfPageSurface && !p.bookMode && !p.fullBleed && 'shadow-[0_18px_50px_-18px_hsl(222_60%_2%/0.9)]')}
      style={{
        top: Math.round(p.top),
        left: Math.round(p.left),
        width: p.cssW,
        height: p.cssH,
        contain: 'layout',
        zIndex: resizePreview ? 5 : undefined,
        scrollSnapAlign: p.snap ? 'start' : undefined,
        boxShadow: isPdfPageSurface ? 'none' : undefined,
      }}
    >
      <div
        className={cn('absolute', (p.sideRoom ?? 0) > 0 || resizePreview ? 'overflow-visible' : 'overflow-hidden', p.rotation === 0 ? 'inset-0' : '')}
        style={p.rotation === 0 ? undefined : {
          width: p.fullBleed && (p.rotation === 90 || p.rotation === 270) ? p.cssH : p.fullBleed ? p.cssW : p.pageW * p.zoom,
          height: p.fullBleed && (p.rotation === 90 || p.rotation === 270) ? p.cssW : p.fullBleed ? p.cssH : (p.kind === 'pdf' && p.layer === 'page' ? miniFlow.height : p.pageH) * p.zoom,
          left: '50%', top: '50%', transform: `translate(-50%, -50%) rotate(${p.rotation}deg)`,
        }}
        data-testid={p.current ? 'page-surface' : undefined}>
        {p.layer === 'page' ? background : (
          <>
            <div data-testid={p.current ? 'whiteboard-canvas-background' : undefined} data-board-background={p.boardBackground}
              data-board-template={p.boardTemplate}
              data-split-axis={p.boardSplitAxis}
              data-board-ruled={p.boardTemplate === 'ruled' ? 'true' : 'false'}
              className={cn('whiteboard-surface absolute inset-0', p.boardTemplate === 'ruled' && 'is-ruled')}
              style={{
                backgroundColor: boardColor,
                ['--whiteboard-line-color' as string]: p.boardLineColor,
                ['--whiteboard-line-opacity' as string]: `${p.boardLineOpacity}%`,
                ['--whiteboard-line-spacing' as string]: `${boardRuleSpacing}px`,
                ['--whiteboard-guide-width' as string]: `${Math.max(1, p.boardLineScale * 0.7)}px`,
                ['--whiteboard-split-position' as string]: `${p.boardSplitRatio * 100}%`,
              }} />
            {p.overlay && (
              <div className="absolute inset-0 opacity-[0.22] pointer-events-none">
                {p.sourcePage && p.pdf && p.live && (
                  <div data-testid="board-source-page-overlay" className="absolute inset-0">
                    <PdfCanvas pdf={p.pdf} docId={p.docId} contentVersion={p.contentVersion} pageNumber={p.sourcePage}
                      scale={p.pdfRenderScale ?? p.zoom} rotation={p.rotation} priority={p.renderPriority} maxDpr={p.renderMaxDpr} onError={p.onError} />
                  </div>
                )}
                {showPptxAnnotations && p.overlayObjs && <StaticAnnotations objects={p.overlayObjs} w={p.sourcePageWidth ?? p.pageW} h={p.sourcePageHeight ?? p.pageH} highlightBehindInk={p.highlightBehindInk} />}
              </div>
            )}
          </>
        )}
      {p.kind === 'pdf' && p.layer === 'page' && p.current && p.translatorSelectionActive && p.pdf
        && (!p.autoUseNativeTextSelection || p.translatorForceOcr || p.nativeTextSelectionRequest?.forceOcr) && (
        <div data-testid={`pdf-translator-selection-surface-${p.n}`}
          className="pointer-events-auto absolute left-0 top-0 z-[12]"
          style={{ width: p.pageW * p.zoom, height: p.pageH * p.zoom }}>
          <PdfTextSelectionLayer
            pdf={p.pdf}
            pageNumber={p.n}
            scale={p.zoom}
            rotation={p.rotation}
            pageHeight={p.pageH * p.zoom}
            active={p.translatorSelectionActive}
            forceOcr={p.translatorForceOcr || !!p.nativeTextSelectionRequest?.forceOcr}
            nativeSelectionRequest={p.nativeTextSelectionRequest}
            autoUseNativeSelection={p.autoUseNativeTextSelection}
            onNativeSelectionRequestHandled={p.onNativeTextSelectionRequestHandled}
            onNativeSelectionError={p.onNativeTextSelectionError}
            onUseDictionary={p.onTranslatorUseDictionary}
            onUseGoogle={p.onTranslatorUseGoogle}
            onStop={p.onTranslatorStop}
          />
        </div>
      )}
      {showPptxAnnotations && p.live && p.objects ? (
        hasMiniExtensions ? (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[4]"
            style={{ height: visibleMiniFlowHeight * p.zoom, overflow: resizePreview ? 'visible' : undefined }}>
            {miniFlow.segments.map((segment, index) => (
              <div key={`pdf-annotation-segment-${index}`} className="pointer-events-auto absolute left-0 right-0 overflow-hidden"
                style={{
                  top: segment.displayTop * p.zoom,
                  height: (segment.sourceBottom - segment.sourceTop) * p.zoom,
                }}>
                <div className="absolute left-0 top-0"
                  style={{
                    top: -segment.sourceTop * p.zoom,
                    width: p.pageW * p.zoom,
                    height: p.pageH * p.zoom,
                  }}>
                  {renderAnnotationLayer(p.annK, p.objects ?? [], p.pageH, `pdf-segment-${index}`)}
                </div>
              </div>
            ))}
            {miniFlow.extensions.map((extension) => {
              const annotationKey = miniWhiteboardInkStorageKey(p.docId, extension.id);
              return (
                <div key={extension.id} data-testid={`mini-whiteboard-ink-surface-${extension.id}`}
                  className="pointer-events-auto absolute left-0 overflow-hidden"
                  style={{
                    top: extension.displayTop * p.zoom,
                    width: p.pageW * p.zoom,
                   height: resizePreviewDisplayHeight(extension) * p.zoom,
                  }}>
                   {resizePreviewExpanded(extension) && (
                    <div className="absolute left-0 top-0"
                      style={{ width: p.pageW * p.zoom, height: extension.height * p.zoom }}>
                      {renderAnnotationLayer(annotationKey, p.miniExtensionInk[extension.id] ?? [], extension.height, `mini-${extension.id}`, true)}
                    </div>
                  )}
                  <button type="button" data-testid={`mini-whiteboard-resize-${extension.id}`}
                    aria-label={extension.collapsed ? 'اسحب لفتح مساحة السبورة المصغرة وإظهار الكتابة' : 'اسحب لتكبير مساحة السبورة أو تصغيرها'}
                    title={extension.collapsed ? 'اسحب لأسفل لفتح المساحة' : 'اسحب الحافة لتكبير المساحة أو تصغيرها'}
                    onPointerDown={(event) => startMiniResize(event, extension)}
                    onPointerMove={moveMiniResize}
                    onPointerUp={finishMiniResize}
                    onPointerCancel={finishMiniResize}
                    onLostPointerCapture={finishMiniResize}
                    className="group/mini-resize absolute inset-x-0 bottom-0 z-[6] h-11 cursor-ns-resize touch-none bg-transparent p-0">
                    {extension.collapsed ? (
                      <ChevronDown className="pointer-events-none absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 text-[hsl(var(--petrol))]" />
                    ) : (
                      <>
                      <span className={cn(
                        'pointer-events-none absolute inset-x-0 bottom-1 h-1.5 rounded-full motion-safe:transition-colors motion-safe:duration-100 motion-safe:ease-out',
                        resizingExtensionId === extension.id
                          ? 'bg-[hsl(var(--gold)/0.4)]'
                          : 'bg-[hsl(var(--petrol)/0.22)] group-hover/mini-resize:bg-[hsl(var(--petrol)/0.4)]',
                      )} />
                      <span className={cn(
                        'pointer-events-none absolute left-1/2 top-1/2 h-1 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full motion-safe:transition-colors motion-safe:duration-100 motion-safe:ease-out',
                        resizingExtensionId === extension.id
                          ? 'bg-[hsl(var(--gold))]'
                          : 'bg-[hsl(var(--petrol))]',
                      )} />
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ) : renderAnnotationLayer(p.annK, p.objects, p.pageH, 'page')
      ) : showPptxAnnotations && p.objects
        ? <StaticAnnotations objects={p.objects} w={p.pageW} h={p.pageH} highlightBehindInk={p.highlightBehindInk} sideRoom={p.layer === 'page' ? (p.sideRoom ?? 0) : 0} scaleX={p.annotationScaleX} />
        : null}
        {p.kind === 'pdf' && p.layer === 'page' && p.current && p.live && p.geometryTools?.tool && (
          <GeometryToolOverlay
            state={p.geometryTools}
            inputMode={p.inputMode}
            allowTouch={p.inputMode === 'write' && (!p.androidAutoInputRouting || p.androidFingerWritingEnabled)}
            onChange={p.onGeometryChange}
            pageW={p.pageW}
            pageH={p.pageH}
            scale={p.zoom}
            color={p.color}
            width={p.width}
            brush={p.brush}
            highlight={p.tool === 'highlight'}
            opacity={p.drawingProfile.opacity}
            roundness={p.drawingProfile.roundness}
            onCommit={p.onGeometryCommit}
          />
        )}
        {p.kind === 'pdf' && p.layer === 'page' && p.current && p.live && p.teacherSelectionMode && (
          <TeacherSelectionOverlay
            purpose={p.teacherSelectionMode}
            pageWidth={p.pageW}
            pageHeight={p.pageH}
            rotation={p.rotation}
            allowTouch={p.teacherSelectionMode === 'crop'
              || (p.teacherSelectionMode === 'cover' && p.windowsDesktopInput)}
            allowWindowsTabletFallback={p.windowsDesktopInput}
            onComplete={(points) => p.onTeacherSelectionComplete(p.teacherSelectionMode!, points, p.n, p.pageW, p.pageH, p.rotation)}
            onCancel={p.onTeacherSelectionCancel}
          />
        )}
        {p.kind === 'pdf' && p.layer === 'page' && p.live && p.miniPlacementActive && (
          <svg
            data-testid={`mini-whiteboard-placement-${p.n}`}
            aria-label={p.miniPlacementHint}
            className="absolute inset-0 z-[50] cursor-crosshair touch-none"
            style={{ width: p.pageW * p.zoom, height: miniFlow.height * p.zoom, touchAction: 'none' }}
            viewBox={`0 0 ${p.pageW} ${miniFlow.height}`}
            preserveAspectRatio="none"
            onPointerDown={beginMiniPlacement}
            onPointerMove={moveMiniPlacement}
            onPointerUp={finishMiniPlacement}
            onPointerCancel={() => setPlacementDrag(null)}
            onLostPointerCapture={() => setPlacementDrag(null)}
          >
            <rect x="0" y="0" width={p.pageW} height={miniFlow.height} fill="transparent" />
            {showPlacementPreview && <rect x="0" y={placementPreviewTop}
              width={p.pageW} height={placementPreviewHeight}
              fill="hsl(174 62% 38% / 0.16)" stroke="hsl(174 62% 38% / 0.9)" strokeDasharray="6 4" />}
            {showPlacementPreview && <line x1="0" x2={p.pageW} y1={placementPreviewTop} y2={placementPreviewTop}
              stroke="hsl(43 76% 58%)" strokeWidth={2 / Math.max(0.1, p.zoom)} />}
          </svg>
        )}
        {p.kind === 'pdf' && p.layer === 'page' && p.live && p.miniPlacementActive && (
          <div data-testid={`mini-whiteboard-placement-hint-${p.n}`}
            className="pointer-events-none absolute left-1/2 top-3 z-[60] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-[hsl(var(--petrol)/0.65)] bg-[hsl(221_46%_7%/0.92)] px-3 py-2 text-xs font-medium text-white shadow-lg"
            dir="rtl">
            <Plus className="size-4 shrink-0 text-[hsl(var(--gold))]" />
            <span>{p.miniPlacementHint}</span>
          </div>
        )}
        {showPptxAnnotations && p.live && !p.objects && (
          <div className="absolute top-2 start-2 text-[11px] px-2 py-1 rounded bg-card/95 text-foreground border border-border flex items-center gap-1"><Loader2 className="size-3 animate-spin" />تحميل التعليقات</div>
        )}
      </div>
      <div data-testid="page-footer-indicator" dir="rtl" className={cn('absolute -bottom-6 inset-x-0 flex justify-center text-[11px] font-mono-num pointer-events-none', p.fullscreen && 'hidden', p.current ? 'text-[hsl(var(--gold))]' : 'text-[hsl(216_16%_45%)]')}>
        {p.layer === 'board' ? <span className="flex items-center gap-1"><Presentation className="size-3" />{p.boardLabel}</span> : p.n}
      </div>
    </div>
  );
});

function IconBtn({
  children, label, onClick, disabled, active, testId, expanded, className,
  onPointerDown, onPointerMove, onPointerUp, onPointerCancel,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  testId: string;
  expanded?: boolean;
  className?: string;
  onPointerDown?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerMove?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerUp?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerCancel?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button type="button" data-testid={testId} title={label} aria-label={label} aria-expanded={expanded} onClick={onClick} disabled={disabled}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
      className={cn('size-8 grid place-items-center rounded-md transition-colors disabled:opacity-30 disabled:pointer-events-none',
        active ? 'bg-primary/90 text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-secondary', className)}>
      {children}
    </button>
  );
}

function ReaderDrawerSlot({
  settings, section, item, children, className,
}: {
  settings: ReaderDrawerSettings;
  section: ReaderDrawerSectionId;
  item: ReaderDrawerItemId;
  children: ReactNode;
  className?: string;
}) {
  const sectionSettings = settings[section];
  if (sectionSettings.hidden.includes(item)) return null;
  const order = sectionSettings.order.indexOf(item) + (section === 'leftFull' ? 100 : 0);
  return (
    <div data-reader-drawer-item={item}
      className={cn('flex shrink-0 items-center gap-0.5', className)}
      style={{ order }}>
      {children}
    </div>
  );
}

function SaveBadge({ state, error, onRetry }: { state: SaveState; error: string | null; onRetry: () => void }) {
  const { t } = useSettings();
  if (state === 'error' || error) {
    return (
      <div data-testid="status-save" className="flex items-center gap-1.5 text-[11px] text-[hsl(5_70%_70%)]">
        <AlertTriangle className="size-3" /><span className="truncate max-w-[200px]">{t('فشل الحفظ', 'Save failed')}: {error}</span>
        <button data-testid="button-retry-save" onClick={onRetry} className="underline">{t('أعد المحاولة', 'Retry')}</button>
      </div>
    );
  }
  return (
    <div data-testid="status-save" className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
      {state === 'saving' || state === 'dirty'
        ? <><span className="size-1.5 rounded-full bg-[hsl(var(--gold))] pulse-dot" />{t('جارٍ الحفظ محلياً…', 'Saving locally…')}</>
        : <><Check className="size-3 theme-accent-icon" />{state === 'saved' ? t('حُفظ على هذا الجهاز', 'Saved on this device') : t('محفوظ محلياً', 'Stored locally')}</>}
    </div>
  );
}
