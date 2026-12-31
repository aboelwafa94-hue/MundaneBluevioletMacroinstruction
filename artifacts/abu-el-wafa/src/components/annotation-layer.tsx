import { flushSync } from 'react-dom';
import { lazy, memo, Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown, ArrowUp, BringToFront, ClipboardPaste, Copy, CopyPlus, Crop, Download, Eye, EyeOff,
  FileText, GripVertical, Layers, MoreVertical, Ratio, RotateCcw, RotateCw, SendToBack, Trash2, Ungroup, X,
  MoreHorizontal,
} from 'lucide-react';
import {
  arrowChevronPath, arrowHead, bbox, drawingToolForBrush, fountainOutline, hitTest, imageContentRect, isRtlText, lassoSelect, LINE_HEIGHT, measureText, normalizeImageCrop, polylineArrowHead, polylineChevronPath, restoreHandwritingSourcesForDeletedText, simplifyStroke, smoothClosedPath, smoothStrokePath, straightPolylinePath, strokePath,
  TEXT_FONT, translate, unionBox, isDarkInkColor, normalizeShapeOpacity, orderAnnotationsByInkLayer, type AngleObj, type AnnObj, type Box, type Brush, type CurveObj, type CrystalCellModel, type CrystalLatticeParameters, type EraserMode, type ExamQuestionObj, type ImageObj, type PolygonObj, type ShapeTool, type SolutionCoverObj, type StrokeObj, type TextObj, type Tool,
} from '@/lib/annotations';
import { getBlob, uid } from '@/lib/db';
import {
  filterPenPoint, orderAndDedupePointerSamples, penSampleDistance, shouldStartNewPenSegment,
  type PenSettings, type PressureCapability,
} from '@/lib/pen-settings';
import { normalizeStoredColor } from '@/lib/color-safety.js';
import { inkSvgFrame } from '@/lib/free-side-room';
import { constrainCircleEndpoint } from '@/lib/geometry-tools.mjs';
import { angleFromPolyline, angleMetrics, geometryHandlePositions, geometryRotationHandle, isEditableGeometry, resizeGeometryFromHandle, rightAngleMarkerPoints, rotateGeometry, setAngleDegrees, type EditableGeometry } from '@/lib/annotation-geometry';
import { positionImageToolbar } from '@/lib/image-toolbar-position';
import { selectPredictedPoints } from '@/lib/pen-prediction';
import { canUseLiveStroke, createLivePenRenderer } from '@/lib/live-stroke';
import { recognizeSmartShape, type RecognizedShape } from '@/lib/smart-shape-recognition.mjs';
import { hasVariablePenPressure, isSmartShapeHoldStable, smartShapePressureWidth } from '@/lib/smart-shape-input.mjs';
import type { SmartShapeSettings } from '@/lib/smart-shape-settings';
import { resizeBoxFromHandle, scalePointsToBox, selectionBounds } from '@/lib/teacher-tools.mjs';
import { eraseStrokePartially, isEraserTarget, sampleEraserSweep } from '@/lib/eraser-geometry.mjs';
import { shapeToStroke } from '@/lib/shape-to-stroke.mjs';
import { pressureWidthFactor, type DrawingToolProfile } from '@/lib/drawing-tool-settings';
import { pressureReportForInput, type PressureInputReport } from '@/lib/pen-pressure-diagnostics';
import { scaleInkStrokeForZoom } from '@/lib/annotation-scale';
import { canUseAnnotationPointer as canUseAnnotationPointerForPlatform, detectRuntimeInputEnvironment, getPlatformInputAdapter } from '@/lib/input-adapters';
import { setAppInteractionRenderHold } from '@/lib/app-render-holds';
import { androidInputSourceForPointer, type AndroidInputSource } from '@/lib/android-input-profiles';
import {
  createParametricGeometry, crystalLatticeGuideLabels, crystalParameterControls, crystalParametersForCell, isParametricShape,
  rotateCrystalCell, updateCrystalCellParameters,
} from '@/lib/parametric-shapes';
import {
  setAllSolutionCoversProgress, setSolutionCoverProgress, solutionCoverProgress, solutionCoverProgressAfterDrag, toggledSolutionCover,
} from '@/lib/solution-cover-reveal.mjs';
import { PenStroke, VariableStrokeCaps } from '@/components/annotation-pen-stroke';
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useSettings } from '@/lib/settings';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { shapeAnnotationStyle, shapeSupportsFill, type ShapeToolSettings, type ShapeToolStyle } from '@/lib/shape-tool-settings';
import { curvePath, fitStrokeToCurve, insertCurveAnchorAtPoint, removeCurveAnchor } from '@/lib/smart-curves.mjs';

const HandwritingConversionDialog = lazy(async () => {
  const module = await import('@/components/handwriting-conversion-dialog');
  return { default: module.HandwritingConversionDialog };
});

function AngleMeasurement({ angle, color, strokeOpacity, showArc = true, showRightAngleMarker = showArc }: {
  angle: Extract<AnnObj, { type: 'angle' }>;
  color: string;
  strokeOpacity: number;
  showArc?: boolean;
  showRightAngleMarker?: boolean;
}) {
  const metrics = angleMetrics(angle);
  const arc = metrics.arcPoints.map((value, index) => index % 2 === 0 ? `${value},${metrics.arcPoints[index + 1]}` : '').filter(Boolean).join(' ');
  const rightAngleMarker = showRightAngleMarker ? rightAngleMarkerPoints(angle) : null;
  return <g pointerEvents="none">
    {showArc && !rightAngleMarker && <polyline points={arc} fill="none" stroke={color} strokeOpacity={strokeOpacity} strokeWidth={Math.max(0.7, angle.width * 0.55)} />}
    {rightAngleMarker && <polyline data-testid="right-angle-marker" points={rightAngleMarker.map((value, index) => index % 2 === 0 ? `${value},${rightAngleMarker[index + 1]}` : '').filter(Boolean).join(' ')}
      fill="none" stroke={color} strokeOpacity={strokeOpacity} strokeWidth={Math.max(0.7, angle.width * 0.55)} />}
    <g transform={`translate(${metrics.labelPoint.x} ${metrics.labelPoint.y})`}>
      <text data-testid="angle-measurement-label" x="0" y="0" textAnchor="middle" dominantBaseline="middle"
        fontSize={Math.max(7, metrics.label.fontSize * 0.78)} fontWeight="500"
        fontFamily={TEXT_FONT} fill={color} fillOpacity={strokeOpacity}>{metrics.label.text}</text>
    </g>
  </g>;
}

const localImageUrlCache = new Map<string, Promise<string | null>>();
function localImageUrl(assetId: string) {
  let cached = localImageUrlCache.get(assetId);
  if (!cached) {
    cached = getBlob(assetId).then((blob) => blob ? URL.createObjectURL(blob) : null);
    localImageUrlCache.set(assetId, cached);
  }
  return cached;
}

const IMAGE_TOOLBAR_LABELS_KEY = 'aew:image-toolbar-labels';
const IMAGE_TOOLBAR_LABELS_CHANGE_EVENT = 'aew:image-toolbar-labels-change';

function ImageToolbarButton({
  icon, label, testId, onActivate, showLabel, pressed, destructive = false,
}: {
  icon: ReactNode;
  label: string;
  testId: string;
  onActivate: () => void;
  showLabel: boolean;
  pressed?: boolean;
  destructive?: boolean;
}) {
  const [longPressLabelVisible, setLongPressLabelVisible] = useState(false);
  const longPressTimer = useRef<number | null>(null);
  const resetLabelTimer = useRef<number | null>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const clearLongPressTimer = () => {
    if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current);
    longPressTimer.current = null;
  };
  const clearResetTimer = () => {
    if (resetLabelTimer.current !== null) window.clearTimeout(resetLabelTimer.current);
    resetLabelTimer.current = null;
  };
  useEffect(() => () => {
    clearLongPressTimer();
    clearResetTimer();
  }, []);

  return (
    <button type="button" data-testid={testId} aria-label={label} aria-pressed={pressed} title={label}
      onPointerDown={(event) => {
        event.stopPropagation();
        if (event.pointerType === 'mouse') return;
        pointerStart.current = { x: event.clientX, y: event.clientY };
        clearLongPressTimer();
        clearResetTimer();
        suppressClick.current = false;
        longPressTimer.current = window.setTimeout(() => {
          suppressClick.current = true;
          setLongPressLabelVisible(true);
        }, 550);
      }}
      onPointerMove={(event) => {
        const start = pointerStart.current;
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) {
          clearLongPressTimer();
          pointerStart.current = null;
        }
      }}
      onPointerUp={(event) => {
        event.stopPropagation();
        clearLongPressTimer();
        pointerStart.current = null;
        if (suppressClick.current) {
          resetLabelTimer.current = window.setTimeout(() => {
            suppressClick.current = false;
            setLongPressLabelVisible(false);
          }, 900);
        }
      }}
      onPointerCancel={(event) => {
        event.stopPropagation();
        clearLongPressTimer();
        pointerStart.current = null;
        suppressClick.current = false;
        setLongPressLabelVisible(false);
      }}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        event.stopPropagation();
        if (suppressClick.current) {
          suppressClick.current = false;
          clearResetTimer();
          setLongPressLabelVisible(false);
          return;
        }
        onActivate();
      }}
      className={[
        'relative inline-flex min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-md border border-transparent px-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        showLabel ? 'max-w-[84px] flex-col gap-0.5 py-1' : '',
        pressed ? 'bg-primary/10 text-primary' : '',
        destructive ? 'text-destructive hover:bg-destructive/10 hover:text-destructive' : '',
      ].filter(Boolean).join(' ')}
      style={{ touchAction: 'manipulation' }}
    >
      {icon}
      {showLabel && <span className="max-w-full truncate text-[9px] leading-none">{label}</span>}
      {longPressLabelVisible && (
        <span role="tooltip" data-testid={`tooltip-${testId}`}
          className="pointer-events-none absolute bottom-[calc(100%+0.35rem)] left-1/2 z-[60] -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-[11px] text-popover-foreground shadow-lg">
          {label}
        </span>
      )}
    </button>
  );
}

function SolutionCoverRevealControl({ cover, pageW, pageH, scaleX, scaleY, toPage, onProgressChange, onToggle }: {
  cover: SolutionCoverObj;
  pageW: number;
  pageH: number;
  scaleX: number;
  scaleY: number;
  toPage: (clientX: number, clientY: number) => { x: number; y: number };
  onProgressChange: (id: string, progress: number) => void;
  onToggle: (id: string) => void;
}) {
  const drag = useRef<{ pointerId: number; startY: number; startProgress: number; bounds: Box } | null>(null);
  const bounds = selectionBounds(cover.points);
  if (!bounds || bounds.h <= 0) return null;
  const progress = solutionCoverProgress(cover);
  const controlWidth = 68;
  const controlHeight = 36;
  const left = Math.max(0, Math.min(pageW * scaleX - controlWidth, (bounds.x + bounds.w) * scaleX - controlWidth / 2));
  const top = Math.max(0, Math.min(pageH * scaleY - controlHeight, (bounds.y + bounds.h * progress) * scaleY - controlHeight / 2));
  const updateFromKeyboard = (delta: number) => {
    const next = Math.max(0, Math.min(1, Math.round((progress + delta) * 4) / 4));
    onProgressChange(cover.id, next);
  };

  return <div
    data-testid={`solution-cover-reveal-controls-${cover.id}`}
    data-reveal-progress={progress}
    className="pointer-events-auto absolute z-30 flex h-9 w-[68px] items-center overflow-hidden rounded-lg border border-[hsl(var(--gold)/.82)] bg-card/95 text-foreground shadow-md backdrop-blur"
    style={{ left, top, touchAction: 'none' }}
    onPointerDown={(event) => event.stopPropagation()}
  >
    <div
      role="slider"
      tabIndex={0}
      data-testid={`solution-cover-reveal-handle-${cover.id}`}
      aria-label="مقبض كشف الحل؛ اسحب لأسفل للكشف ولأعلى لإعادة التغطية"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      aria-valuetext={`${Math.round(progress * 100)}%`}
      aria-orientation="vertical"
      className="grid h-full w-8 shrink-0 cursor-ns-resize place-items-center border-e border-border/70 text-muted-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      style={{ touchAction: 'none', userSelect: 'none' }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const start = toPage(event.clientX, event.clientY);
        drag.current = { pointerId: event.pointerId, startY: start.y, startProgress: progress, bounds };
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Some synthetic pointers cannot be captured. */ }
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (current?.pointerId !== event.pointerId) return;
        event.preventDefault();
        event.stopPropagation();
        const point = toPage(event.clientX, event.clientY);
        const next = solutionCoverProgressAfterDrag(current.startProgress, point.y - current.startY, current.bounds.h);
        if (next !== solutionCoverProgress(cover)) onProgressChange(cover.id, next);
      }}
      onPointerUp={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return;
        event.preventDefault();
        event.stopPropagation();
        drag.current = null;
      }}
      onPointerCancel={(event) => {
        if (drag.current?.pointerId === event.pointerId) drag.current = null;
      }}
      onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
          event.preventDefault(); updateFromKeyboard(0.25);
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
          event.preventDefault(); updateFromKeyboard(-0.25);
        } else if (event.key === 'Home') {
          event.preventDefault(); onProgressChange(cover.id, 0);
        } else if (event.key === 'End') {
          event.preventDefault(); onProgressChange(cover.id, 1);
        }
      }}
    >
      <GripVertical className="size-4" aria-hidden="true" />
    </div>
    <button
      type="button"
      data-testid={`button-solution-cover-eye-${cover.id}`}
      aria-label={progress >= 1 ? 'إعادة تغطية الحل' : 'إظهار الحل كاملًا'}
      title={progress >= 1 ? 'إعادة تغطية الحل' : 'إظهار الحل كاملًا'}
      className="grid h-full min-w-0 flex-1 place-items-center text-[hsl(var(--petrol))] hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={(event) => { event.preventDefault(); event.stopPropagation(); onToggle(cover.id); }}
    >
      {progress >= 1 ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
    </button>
  </div>;
}

function ImageAnnotation({ object }: { object: ImageObj }) {
  const cropId = `image-crop-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [src, setSrc] = useState(object.src);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    let alive = true;
    setUnavailable(false);
    if (!object.assetId) {
      setSrc(object.src);
      return () => { alive = false; };
    }
    setSrc('');
    void localImageUrl(object.assetId).then((url) => {
      if (!alive) return;
      if (url) setSrc(url);
      else setUnavailable(true);
    }).catch(() => {
      if (alive) setUnavailable(true);
    });
    return () => { alive = false; };
  }, [object.assetId, object.src]);
  if (!src) {
    if (!unavailable) return null;
    return <g data-testid="whiteboard-image-unavailable" pointerEvents="none">
      <rect x={object.x} y={object.y} width={object.width} height={object.height}
        fill="#fff1f2" fillOpacity="0.9" stroke="#be123c" strokeDasharray="8 5" strokeWidth={3} />
      <text x={object.x + object.width / 2} y={object.y + object.height / 2}
        textAnchor="middle" dominantBaseline="middle" fontSize={Math.max(10, Math.min(18, object.width / 12))}
        fill="#9f1239">تعذر تحميل الصورة</text>
    </g>;
  }
  const crop = normalizeImageCrop(object.crop);
  const content = imageContentRect(object);
  const hasCrop = crop.left + crop.top + crop.right + crop.bottom > 0;
  const centerX = object.x + object.width / 2;
  const centerY = object.y + object.height / 2;
  return <g transform={object.rotation ? `rotate(${object.rotation} ${centerX} ${centerY})` : undefined}>
    {hasCrop && <defs>
      <clipPath id={cropId} clipPathUnits="userSpaceOnUse">
        <rect x={object.x} y={object.y} width={object.width} height={object.height} />
      </clipPath>
    </defs>}
    <image href={src} x={content.x} y={content.y} width={content.w} height={content.h}
      opacity={Math.max(0.05, Math.min(1, object.opacity ?? 1))}
      clipPath={hasCrop ? `url(#${cropId})` : undefined}
      preserveAspectRatio="none" />
  </g>;
}

function SolutionCoverShape({ cover, showTeacherControls }: { cover: SolutionCoverObj; showTeacherControls: boolean }) {
  const solutionCoverClipId = `solution-cover-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const points = cover.points.map((point, index) => index % 2 === 0 ? `${point},${cover.points[index + 1]}` : '').filter(Boolean).join(' ');
  const progress = solutionCoverProgress(cover);
  const bounds = selectionBounds(cover.points);
  const clipY = bounds ? bounds.y + bounds.h * progress : 0;
  const strokeWidth = Math.max(1, cover.width);
  if (progress >= 1) {
    return showTeacherControls
      ? <polygon points={points} fill="transparent" stroke="#c9a03f" strokeWidth={Math.max(2, cover.width)} strokeDasharray="7 5" />
      : null;
  }
  return <g data-testid="solution-cover-mask" data-reveal-progress={progress}>
    {progress > 0 && bounds && <defs>
      <clipPath id={solutionCoverClipId} clipPathUnits="userSpaceOnUse">
        <rect x={bounds.x - strokeWidth} y={clipY} width={bounds.w + strokeWidth * 2}
          height={Math.max(0, bounds.y + bounds.h - clipY + strokeWidth)} />
      </clipPath>
    </defs>}
    <polygon points={points} fill="#fff" stroke="#c9a03f" strokeWidth={strokeWidth}
      clipPath={progress > 0 ? `url(#${solutionCoverClipId})` : undefined} />
  </g>;
}

export const AnnShape = memo(function AnnShape({ o, onExamChoice, showTeacherControls = false }: { o: AnnObj; onExamChoice?: (id: string, index: number) => void; showTeacherControls?: boolean }) {
  const color = normalizeStoredColor(o.color, o.type === 'highlight' ? '#f2d43b' : '#13213a');
  const objectOpacity = normalizeShapeOpacity('opacity' in o ? o.opacity : undefined);
  const lineStyle = 'lineStyle' in o ? o.lineStyle : undefined;
  const dash = lineStyle === 'dotted' ? `0 ${Math.max(2, o.width * 2.2)}`
    : lineStyle === 'dashed' ? `${o.width * 3} ${o.width * 2}` : undefined;
  const lineCap = lineStyle === 'dotted' ? 'round' : undefined;
  const strokeOpacity = 'strokeOpacity' in o ? (o.strokeOpacity ?? 1) : 1;
  const fill = 'fillColor' in o && o.fillColor ? normalizeStoredColor(o.fillColor) : 'none';
  const fillOpacity = 'fillOpacity' in o ? (o.fillOpacity ?? 0.22) : 0.22;
  switch (o.type) {
    case 'pen':
      return <PenStroke o={{ ...o, color }} />;
    case 'highlight':
      return o.widths
        ? <g style={{ mixBlendMode: 'multiply' }}>
            <path d={fountainOutline(o.points, o.widths, o.width, o.breaks)} fill={color} fillOpacity={o.opacity ?? 0.4} />
            <VariableStrokeCaps o={o} />
          </g>
        : <path d={strokePath(o.points, o.breaks)} fill="none" stroke={color} strokeOpacity={o.opacity ?? 0.4}
          strokeWidth={o.width} strokeLinecap={(o.roundness ?? 100) < 50 ? 'square' : 'round'}
          strokeLinejoin={(o.roundness ?? 100) < 50 ? 'bevel' : 'round'} style={{ mixBlendMode: 'multiply' }} />;
    case 'line':
      return <line x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} opacity={objectOpacity} stroke={color} strokeOpacity={strokeOpacity} strokeDasharray={dash} strokeWidth={o.width} strokeLinecap="round" />;
    case 'arrow':
      return (
        <g opacity={objectOpacity * strokeOpacity}>
          <line x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} stroke={color} strokeDasharray={dash} strokeWidth={o.width} strokeLinecap="round" />
          {o.chevronHead
            ? <path d={arrowChevronPath(o)} fill="none" stroke={color} strokeWidth={o.width} strokeLinecap="round" strokeLinejoin="round" />
            : <path d={arrowHead(o)} fill={color} stroke={color} strokeWidth={o.width * 0.6} strokeLinejoin="round" />}
        </g>
      );
    case 'curve':
      return <path data-testid="editable-curve" d={curvePath(o.anchors)} fill="none" opacity={objectOpacity}
        stroke={color} strokeOpacity={strokeOpacity} strokeDasharray={dash} strokeWidth={o.width}
        strokeLinecap="round" strokeLinejoin="round" />;
    case 'rect':
      return <g opacity={objectOpacity} transform={`rotate(${o.rotation ?? 0} ${(o.x1 + o.x2) / 2} ${(o.y1 + o.y2) / 2})`}>
        <rect x={Math.min(o.x1, o.x2)} y={Math.min(o.y1, o.y2)} width={Math.abs(o.x2 - o.x1)} height={Math.abs(o.y2 - o.y1)}
          fill={fill} fillOpacity={fillOpacity} stroke={color} strokeOpacity={strokeOpacity} strokeDasharray={dash} strokeWidth={o.width} strokeLinejoin="round" strokeLinecap={lineCap} />
      </g>;
    case 'ellipse':
      return <g opacity={objectOpacity} transform={`rotate(${o.rotation ?? 0} ${(o.x1 + o.x2) / 2} ${(o.y1 + o.y2) / 2})`}>
        <ellipse cx={(o.x1 + o.x2) / 2} cy={(o.y1 + o.y2) / 2} rx={Math.abs(o.x2 - o.x1) / 2} ry={Math.abs(o.y2 - o.y1) / 2}
          fill={fill} fillOpacity={fillOpacity} stroke={color} strokeOpacity={strokeOpacity} strokeDasharray={dash} strokeWidth={o.width} strokeLinecap={lineCap} />
      </g>;
    case 'triangle':
      return <polygon opacity={objectOpacity} points={Array.from({ length: Math.floor(o.points.length / 2) }, (_, i) => `${o.points[i * 2]},${o.points[i * 2 + 1]}`).join(' ')} fill={fill} fillOpacity={fillOpacity} stroke={color} strokeOpacity={strokeOpacity} strokeDasharray={dash} strokeWidth={o.width} strokeLinejoin="round" strokeLinecap={lineCap} />;
    case 'polyline': {
      if (o.closed && o.cloud) return <path opacity={objectOpacity} d={smoothClosedPath(o.points)} fill={fill} fillOpacity={fillOpacity} stroke={color} strokeOpacity={strokeOpacity} strokeDasharray={dash} strokeWidth={o.width} strokeLinejoin="round" strokeLinecap={lineCap} />;
      if (o.closed) return <polygon opacity={objectOpacity} points={Array.from({ length: Math.floor(o.points.length / 2) }, (_, i) => `${o.points[i * 2]},${o.points[i * 2 + 1]}`).join(' ')} fill={fill} fillOpacity={fillOpacity} stroke={color} strokeOpacity={strokeOpacity} strokeDasharray={dash} strokeWidth={o.width} strokeLinejoin="round" strokeLinecap={lineCap} />;
      const legacyRightAngle = o.points.length === 6 && !o.smooth ? angleFromPolyline(o) : null;
      const exactRightAngle = o.straightSegments || (
        legacyRightAngle !== null
        && Math.abs(Math.abs(angleMetrics(legacyRightAngle).sweep) - Math.PI / 2) < 1e-6
      );
      if (o.breaks?.length) return <g opacity={objectOpacity}>
        <path d={exactRightAngle ? straightPolylinePath(o.points) : strokePath(o.points, o.breaks)} fill="none" stroke={color} strokeOpacity={strokeOpacity} strokeDasharray={dash} strokeWidth={o.width} strokeLinecap="round" strokeLinejoin="round" />
        {o.crystal?.showLatticeLabels && <CrystalLatticeGuide object={o} />}
      </g>;
      const path = exactRightAngle ? straightPolylinePath(o.points) : o.smooth ? smoothStrokePath(o.points) : strokePath(o.points);
      return <g opacity={objectOpacity}>
        <path d={path} fill="none" stroke={color} strokeOpacity={strokeOpacity} strokeDasharray={dash}
          strokeWidth={o.width} strokeLinecap="round" strokeLinejoin="round" />
        {o.arrowHead && (o.chevronHead
          ? <path d={polylineChevronPath(o)} fill="none" stroke={color} strokeOpacity={strokeOpacity} strokeWidth={o.width} strokeLinecap="round" strokeLinejoin="round" />
          : <path d={polylineArrowHead(o)} fill={color} fillOpacity={strokeOpacity}
            stroke={color} strokeWidth={o.width * 0.45} strokeLinejoin="round" />)}
      </g>;
    }
    case 'angle': {
      return <g data-testid="editable-angle" opacity={objectOpacity}>
        <line x1={o.vertex.x} y1={o.vertex.y} x2={o.firstEnd.x} y2={o.firstEnd.y} stroke={color} strokeOpacity={strokeOpacity} strokeDasharray={dash} strokeWidth={o.width} strokeLinecap="round" />
        <line x1={o.vertex.x} y1={o.vertex.y} x2={o.secondEnd.x} y2={o.secondEnd.y} stroke={color} strokeOpacity={strokeOpacity} strokeDasharray={dash} strokeWidth={o.width} strokeLinecap="round" />
        <AngleMeasurement angle={o} color={color} strokeOpacity={strokeOpacity} showArc={o.showMeasurement !== false} />
      </g>;
    }
    case 'text': {
      const lines = o.text.split('\n');
      const rtl = isRtlText(o.text);
      return (
        <text fill={color} opacity={normalizeShapeOpacity(o.opacity)} fontSize={o.size} fontWeight={o.fontWeight ?? '400'} fontFamily={TEXT_FONT} textAnchor={rtl ? 'end' : 'start'} style={{ whiteSpace: 'pre' }}>
          {lines.map((l, i) => (
            <tspan key={i} x={rtl ? o.x + o.width : o.x} y={o.y + o.size * (i * LINE_HEIGHT + 1.02)}>{l || ' '}</tspan>
          ))}
        </text>
      );
    }
    case 'image':
      return <ImageAnnotation object={o} />;
    case 'solution-cover': {
      return <SolutionCoverShape cover={o} showTeacherControls={showTeacherControls} />;
    }
    case 'exam-question': {
      const rowHeight = Math.max(18, (o.height - 78) / Math.max(1, o.options.length));
      const rtl = isRtlText(o.question);
      const textX = rtl ? o.x + o.width - 12 : o.x + 12;
      const anchor = rtl ? 'end' : 'start';
      return (
        <g>
          <rect x={o.x} y={o.y} width={o.width} height={o.height} rx="8" fill="#fff" stroke="#0f6e73" strokeWidth="2" />
          <rect x={o.x} y={o.y} width={o.width} height="32" rx="8" fill="#0d2633" />
          <text x={textX} y={o.y + 21} fill="#fff" fontSize="12" fontFamily={TEXT_FONT} textAnchor={anchor} direction={rtl ? 'rtl' : 'ltr'}>وضع الامتحان</text>
          {o.question.split('\n').slice(0, 2).map((line, index) => (
            <text key={`q-${index}`} x={textX} y={o.y + 49 + index * 16} fill="#172333" fontSize="12" fontFamily={TEXT_FONT} textAnchor={anchor} direction={rtl ? 'rtl' : 'ltr'}>{line}</text>
          ))}
          {o.options.map((option, index) => {
            const y = o.y + 74 + index * rowHeight;
            const correct = index === o.correctIndex;
            const chosen = index === o.selectedIndex;
            const revealedCorrect = o.revealed && correct;
            const revealedWrong = o.revealed && chosen && !correct;
            const fill = revealedCorrect ? '#e0f4ed' : revealedWrong ? '#fae3df' : chosen ? '#f5eed9' : '#f7f8fa';
            return (
              <g key={`${index}-${option}`} data-exam-choice={index} role="button" aria-label={`اختيار ${index + 1}: ${option}`}
                tabIndex={onExamChoice ? 0 : undefined}
                style={{ cursor: onExamChoice ? 'pointer' : undefined }} onClick={(event) => {
                  if (!onExamChoice) return;
                  event.stopPropagation();
                  onExamChoice(o.id, index);
                }} onKeyDown={(event) => {
                  if (onExamChoice && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault(); event.stopPropagation(); onExamChoice(o.id, index);
                  }
                }}>
                <rect x={o.x + 8} y={y - 12} width={o.width - 16} height={Math.max(16, rowHeight - 2)} rx="4" fill={fill} stroke={chosen ? '#c9a03f' : '#d8dee5'} strokeWidth="0.8" />
                <text x={rtl ? o.x + o.width - 15 : o.x + 15} y={y} fill="#172333" fontSize="10.5" fontFamily={TEXT_FONT} textAnchor={anchor} direction={rtl ? 'rtl' : 'ltr'}>
                  {String.fromCharCode(65 + index)}. {option}
                </text>
                {revealedCorrect && <text x={o.x + o.width - 20} y={y} fill="#18734f" fontSize="12" fontWeight="bold">✓</text>}
                {revealedWrong && <text x={o.x + o.width - 20} y={y} fill="#ae382d" fontSize="12" fontWeight="bold">×</text>}
              </g>
            );
          })}
        </g>
      );
    }
  }
});

function CrystalLatticeGuide({ object }: { object: PolygonObj }) {
  const labels = crystalLatticeGuideLabels(object);
  if (!labels.length) return null;
  return <g data-testid="crystal-lattice-guide" aria-label="تسميات محاور وزوايا الخلية البلورية" pointerEvents="none">
    {labels.map((label) => <g key={label.key} transform={`translate(${label.x} ${label.y})`}>
      <rect x={-label.width / 2} y={-label.height / 2} width={label.width} height={label.height} rx={4}
        fill="rgba(255,255,255,0.94)" stroke="#0f6e73" strokeOpacity={0.7} strokeWidth={0.75} />
      <text x="0" y="0" textAnchor="middle" dominantBaseline="middle" fill="#123c40"
        fontFamily={TEXT_FONT} fontSize={label.fontSize} fontWeight="700">{label.text}</text>
    </g>)}
  </g>;
}

export function StaticAnnotations({ objects, w, h, highlightBehindInk = false, sideRoom = 0, scaleX = 1 }: { objects: AnnObj[]; w: number; h: number; highlightBehindInk?: boolean; sideRoom?: number; scaleX?: number }) {
  const frame = inkSvgFrame(w, h, sideRoom, scaleX);
  return (
    <svg className={frame.extended ? 'absolute top-0 h-full pointer-events-none' : 'absolute inset-0 w-full h-full pointer-events-none'} style={frame.style} viewBox={frame.viewBox} preserveAspectRatio="none">
      {orderAnnotationsByInkLayer(objects, highlightBehindInk).map((o) => <AnnShape key={o.id} o={o} />)}
    </svg>
  );
}

export type TemporarySelectionReturnStyle = Pick<
  StrokeObj,
  'type' | 'color' | 'width' | 'brush' | 'brushPresetId' | 'opacity' | 'roundness'
> & { pressureSensitivity: number };

function inkToolForTemporarySelection(style?: TemporarySelectionReturnStyle | null): Tool {
  if (!style) return 'pen';
  if (style.type === 'highlight' || style.brush === 'marker') return 'highlight';
  return drawingToolForBrush(style.brush ?? 'pen');
}

interface Props {
  annotationKey: string;
  objects: AnnObj[];
  pageW: number;
  pageH: number;
  scale: number;
  scaleX?: number;
  scaleY?: number;
  /** Free paper movement side room in CSS px (0 = identical to the original frame). */
  sideRoom?: number;
  tool: Tool;
  eraserMode: EraserMode;
  eraserOnlyHighlighter: boolean;
  eraserSensitivity: number;
  eraserPressureEnabled: boolean;
  pressureCapability: PressureCapability;
  color: string;
  width: number;
  shapeOpacity: number;
  shapeToolSettings: ShapeToolSettings;
  onSetShapeDefault: (style: ShapeToolStyle) => void;
  textOpacity: number;
  highlightOpacity: number;
  textSize: number;
  brush?: Brush;
  brushPresetId?: string | null;
  selected: string[];
  /** Manual Select-tool activation remains active on blank-space contact. */
  persistentSelectionMode?: boolean;
  temporarySelectionReturnStyle?: TemporarySelectionReturnStyle | null;
  onTemporarySelectionReturnStyleChange?: (style: TemporarySelectionReturnStyle | null) => void;
  interactive: boolean;
  moveSelectedObjectInScroll: boolean;
  androidAutoInputRouting: boolean;
  androidFingerWritingEnabled: boolean;
  androidFingerOnlyEnabled: boolean;
  onAndroidInputSourceChange?: (source: AndroidInputSource) => void;
  windowsDesktopInput: boolean;
  onSelect: (ids: string[]) => void;
  onToolChange: (tool: Tool) => void;
  onCommit: (next: AnnObj[]) => void;
  penSettings: PenSettings;
  drawingProfile: DrawingToolProfile;
  highlightBehindInk: boolean;
  onPressureCapability: (capability: PressureCapability) => void;
  onPressureReport: (report: PressureInputReport) => void;
  smartShapeSettings: SmartShapeSettings;
  scientificDiagramEditor?: 'raster' | 'vector';
  onExportScientificDiagram?: () => void;
  onRestoreScientificDiagram?: () => void;
  pageNumber: number;
  isCurrentPage: boolean;
  canPasteSelection: boolean;
  onCopySelection: (pageNumber: number, ids: string[]) => void;
  onPasteSelection: (pageNumber: number) => void;
  onMoveSelectionAcrossPages?: (input: {
    sourcePage: number;
    objects: AnnObj[];
    sourceAnchor: Point2;
    clientX: number;
    clientY: number;
  }) => boolean;
}

interface Editing { id: string; x: number; y: number; value: string; isNew: boolean; color: string; size: number; opacity?: number }
interface Gesture {
  kind: string; sx: number; sy: number; moved: boolean; lx?: number; ly?: number; lt?: number; fx?: number; fy?: number;
  additive?: boolean;
  pressureMin?: number; pressureMax?: number; pressureFactor?: number; pointerType?: string;
  drawingProfileSnapshot?: DrawingToolProfile;
  tiltObserved?: boolean;
  resize?: { handle: string; start: AnnObj; box: Box };
  rotation?: { start: EditableGeometry; center: { x: number; y: number }; pointerAngle: number };
  spatialRotation?: { start: PolygonObj; pointerX: number; pointerY: number };
  curveMode?: CurveObj['mode'];
  curveStyle?: ReturnType<typeof shapeAnnotationStyle>;
}
type AngleConstruction = {
  vertex: { x: number; y: number };
  firstEnd: { x: number; y: number };
  color: string;
  width: number;
  opacity: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  strokeOpacity: number;
};

const RESIZE_HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
function teacherResizeBox(object: AnnObj | undefined): Box | null {
  if (!object) return null;
  if (object.type === 'image') return bbox(object);
  if (object.type === 'solution-cover') return selectionBounds(object.points);
  return null;
}
function resizeTeacherObject(object: AnnObj, start: Box, next: Box): AnnObj {
  if (object.type === 'image') {
    const quarterTurned = Math.abs(Math.round((object.rotation ?? 0) / 90)) % 2 === 1;
    const width = quarterTurned ? next.h : next.w;
    const height = quarterTurned ? next.w : next.h;
    return {
      ...object,
      x: next.x + next.w / 2 - width / 2,
      y: next.y + next.h / 2 - height / 2,
      width,
      height,
    };
  }
  if (object.type === 'solution-cover') return { ...object, points: scalePointsToBox(object.points, start, next) };
  return object;
}
function resizeHandlePositions(box: Box) {
  const midX = box.x + box.w / 2, midY = box.y + box.h / 2;
  return {
    nw: { x: box.x, y: box.y }, n: { x: midX, y: box.y }, ne: { x: box.x + box.w, y: box.y },
    e: { x: box.x + box.w, y: midY }, se: { x: box.x + box.w, y: box.y + box.h },
    s: { x: midX, y: box.y + box.h }, sw: { x: box.x, y: box.y + box.h }, w: { x: box.x, y: midY },
  } as const;
}
function findResizeHandle(box: Box, point: Point2, tolerance: number) {
  const positions = resizeHandlePositions(box);
  return RESIZE_HANDLES.find((name) => Math.hypot(positions[name].x - point.x, positions[name].y - point.y) <= tolerance) ?? null;
}

function hasVariablePressure(g: Gesture) {
  return hasVariablePenPressure(g.pointerType, g.pressureMin, g.pressureMax);
}

function annotationObjectIdAtTarget(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  return target.closest('[data-annotation-object-id]')?.getAttribute('data-annotation-object-id') ?? null;
}

function finalizeStroke(d: StrokeObj, g: Gesture, scale: number, settings: PenSettings): StrokeObj {
  const withPressure = settings.pressureMode === 'auto' && hasVariablePressure(g);
  const source: StrokeObj = { ...d };
  if (!withPressure) delete source.widths;
  const simplified = simplifyStroke(
    source.points,
    source.widths,
    (settings.handwritingEnhancement ? 0.9 : 0.5) / Math.max(scale, 0.5),
    source.breaks,
    { nibRotations: source.nibRotations, tilts: source.tilts },
  );
  return { ...source, ...simplified };
}

function finalizeDrawingStroke(d: StrokeObj, g: Gesture, scale: number, settings: PenSettings, profile: DrawingToolProfile): StrokeObj {
  const completed = finalizeStroke(d, g, scale, settings);
  if (completed.type === 'highlight' && profile.straightHighlight && completed.points.length >= 4) {
    completed.points = [...completed.points.slice(0, 2), ...completed.points.slice(-2)];
    if (completed.widths) completed.widths = [completed.widths[0] ?? 1, completed.widths.at(-1) ?? 1];
    if (completed.nibRotations) completed.nibRotations = [completed.nibRotations[0] ?? 0, completed.nibRotations.at(-1) ?? 0];
    if (completed.tilts) completed.tilts = [completed.tilts[0] ?? 0, completed.tilts.at(-1) ?? 0];
    delete completed.breaks;
  }
  return completed;
}

type Point2 = { x: number; y: number };
type EraserSample = Point2 & { radius: number };

export function AnnotationLayer({ annotationKey, objects, pageW, pageH, scale, scaleX, scaleY, sideRoom = 0, tool, eraserMode, eraserOnlyHighlighter, eraserSensitivity, eraserPressureEnabled, pressureCapability, color, width, shapeOpacity, shapeToolSettings, onSetShapeDefault, textOpacity, highlightOpacity, textSize, brush = 'pen', brushPresetId, selected, persistentSelectionMode = false, temporarySelectionReturnStyle, onTemporarySelectionReturnStyleChange, interactive, moveSelectedObjectInScroll, androidAutoInputRouting, androidFingerWritingEnabled, androidFingerOnlyEnabled, onAndroidInputSourceChange, windowsDesktopInput, onSelect, onToolChange, onCommit, penSettings, drawingProfile, highlightBehindInk, onPressureCapability, onPressureReport, smartShapeSettings, scientificDiagramEditor, onExportScientificDiagram, onRestoreScientificDiagram, pageNumber, isCurrentPage, canPasteSelection, onCopySelection, onPasteSelection, onMoveSelectionAcrossPages }: Props) {
  const { t } = useSettings();
  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const commitObjects = useCallback((next: AnnObj[]) => {
    const existingIds = new Set(objectsRef.current.map((object) => object.id));
    const prepared = scientificDiagramEditor
      ? next.map((object) => !existingIds.has(object.id) && !object.diagramLayer
        ? { ...object, diagramLayer: 'explanations' as const }
        : object)
      : next;
    const recoverable = restoreHandwritingSourcesForDeletedText(objectsRef.current, prepared);
    objectsRef.current = recoverable;
    onCommit(recoverable);
  }, [onCommit, scientificDiagramEditor]);
  const svgRef = useRef<SVGSVGElement>(null);
  const inputSourceChangeRef = useRef(onAndroidInputSourceChange);
  inputSourceChangeRef.current = onAndroidInputSourceChange;
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg || !androidAutoInputRouting || !onAndroidInputSourceChange) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!canUseAnnotationPointerForPlatform(
        event.pointerType,
        androidAutoInputRouting,
        androidFingerWritingEnabled,
        interactive,
        androidFingerOnlyEnabled,
      )) return;
      const source = androidInputSourceForPointer(event.pointerType, event.isPrimary, androidFingerWritingEnabled);
      if (source) inputSourceChangeRef.current?.(source);
    };
    svg.addEventListener('pointerdown', onPointerDown);
    return () => svg.removeEventListener('pointerdown', onPointerDown);
  }, [androidAutoInputRouting, androidFingerOnlyEnabled, androidFingerWritingEnabled, interactive, onAndroidInputSourceChange]);
  const [draft, setDraft] = useState<AnnObj | null>(null);
  const [angleConstruction, setAngleConstructionState] = useState<AngleConstruction | null>(null);
  const angleConstructionRef = useRef<AngleConstruction | null>(null);
  const [erasing, setErasing] = useState<Set<string>>(new Set());
  const [lasso, setLasso] = useState<number[] | null>(null);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [resizePreview, setResizePreview] = useState<AnnObj | null>(null);
  const [eraserCursor, setEraserCursor] = useState<EraserSample | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [handwritingDialogOpen, setHandwritingDialogOpen] = useState(false);
  const [handwritingDialogStrokes, setHandwritingDialogStrokes] = useState<StrokeObj[]>([]);
  const temporarySelectionReturnStyleRef = useRef<TemporarySelectionReturnStyle | null>(null);
  const [imageCropPanelOpen, setImageCropPanelOpen] = useState(false);
  const [showImageToolbarLabels, setShowImageToolbarLabels] = useState(() => {
    try {
      return localStorage.getItem(IMAGE_TOOLBAR_LABELS_KEY) === 'true';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(IMAGE_TOOLBAR_LABELS_KEY, String(showImageToolbarLabels));
    } catch {
      // The toolbar remains usable if local settings storage is unavailable.
    }
  }, [showImageToolbarLabels]);
  useEffect(() => {
    const syncLabels = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === 'boolean') {
        setShowImageToolbarLabels(event.detail);
        return;
      }
      try {
        setShowImageToolbarLabels(localStorage.getItem(IMAGE_TOOLBAR_LABELS_KEY) === 'true');
      } catch {
        setShowImageToolbarLabels(false);
      }
    };
    window.addEventListener(IMAGE_TOOLBAR_LABELS_CHANGE_EVENT, syncLabels);
    return () => window.removeEventListener(IMAGE_TOOLBAR_LABELS_CHANGE_EVENT, syncLabels);
  }, []);
  const gesture = useRef<Gesture | null>(null);
  const activePointer = useRef<{ id: number; type: string } | null>(null);
  const activeInkRenderHoldKey = useRef<string | null>(null);
  const releaseInkRenderHold = () => {
    const key = activeInkRenderHoldKey.current;
    if (!key) return;
    activeInkRenderHoldKey.current = null;
    setAppInteractionRenderHold(key, false);
  };
  const draftRenderFrame = useRef<number | null>(null);
  const pendingDraftRender = useRef<AnnObj | null | undefined>(undefined);
  const scrollSelectionPointers = useRef(new Set<number>());
  const selectionAutoScrollFrame = useRef<number | null>(null);
  const selectionAutoScrollPoint = useRef<Point2 | null>(null);
  useEffect(() => () => {
    if (selectionAutoScrollFrame.current != null) cancelAnimationFrame(selectionAutoScrollFrame.current);
  }, []);
  const activeShapeHoldTimer = useRef<{ timer: number; strokeId: string; x: number; y: number } | null>(null);
  const recognizedShapePreview = useRef<{ stroke: StrokeObj; shape: RecognizedShape; pressureWidthFactor: number } | null>(null);
  const canUseAnnotationPointer = (pointerType: string) => canUseAnnotationPointerForPlatform(
    pointerType, androidAutoInputRouting, androidFingerWritingEnabled, interactive, androidFingerOnlyEnabled,
  );
  const scheduleDraftRender = (next: AnnObj | null) => {
    pendingDraftRender.current = next;
    if (draftRenderFrame.current !== null) return;
    draftRenderFrame.current = requestAnimationFrame(() => {
      draftRenderFrame.current = null;
      const pending = pendingDraftRender.current;
      pendingDraftRender.current = undefined;
      if (pending !== undefined) setDraft(pending);
    });
  };
  const cancelScheduledDraftRender = () => {
    if (draftRenderFrame.current !== null) cancelAnimationFrame(draftRenderFrame.current);
    draftRenderFrame.current = null;
    pendingDraftRender.current = undefined;
  };
  const setAngleConstruction = (next: AngleConstruction | null) => {
    angleConstructionRef.current = next;
    setAngleConstructionState(next);
  };
  const draftRef = useRef<AnnObj | null>(null);
  // Live stroke layer: the plain-pen stroke in progress is painted straight into this
  // <g> (no React render per move). Everything else keeps the draft state path.
  const [liveStrokeId, setLiveStrokeId] = useState<string | null>(null);
  const liveGroupRef = useRef<SVGGElement | null>(null);
  const liveRendererRef = useRef<{ group: SVGGElement; renderer: ReturnType<typeof createLivePenRenderer> } | null>(null);
  const paintLiveStroke = (
    stroke: StrokeObj,
    realCount: number,
    visualTailPoints?: readonly number[],
    visualTailWidths?: readonly number[],
  ) => {
    const group = liveGroupRef.current;
    if (!group) return false;
    if (liveRendererRef.current?.group !== group) liveRendererRef.current = { group, renderer: createLivePenRenderer(group) };
    return liveRendererRef.current.renderer.update(
      scaleInkStrokeForZoom({ ...stroke, color: normalizeStoredColor(stroke.color, '#13213a') }, scale),
      realCount, visualTailPoints, visualTailWidths,
    );
  };
  const restoreTimer = useRef<number | null>(null);
  const [restoreStroke, setRestoreStroke] = useState<{ ids: string[]; stroke: StrokeObj } | null>(null);
  const polygonPoints = useRef<number[]>([]);
  const erasingRef = useRef<Set<string>>(new Set());
  const areaErasePathRef = useRef<EraserSample[]>([]);
  // Live partial erase: the cut is applied to this working copy as the eraser moves
  // and committed once on lift (one undo step). Never saved while the pen is down.
  const [erasePreview, setErasePreview] = useState<AnnObj[] | null>(null);
  const erasePreviewRef = useRef<AnnObj[] | null>(null);
  const erasePreviewFrame = useRef<number | null>(null);
  const resetErasePreview = () => {
    if (erasePreviewFrame.current !== null) cancelAnimationFrame(erasePreviewFrame.current);
    erasePreviewFrame.current = null;
    erasePreviewRef.current = null;
    setErasePreview(null);
  };
  const textRef = useRef<HTMLTextAreaElement>(null);
  const editingRef = useRef<Editing | null>(null);
  editingRef.current = editing;
  const inputAdapter = useMemo(() => {
    const environment = detectRuntimeInputEnvironment();
    return getPlatformInputAdapter(environment.platform);
  }, []);
  const penHoverReported = useRef(false);
  const eraserScaleX = (scaleX ?? scale) / Math.max(0.0001, scale);
  const eraserScaleY = (scaleY ?? scale) / Math.max(0.0001, scale);
  const activeShapeOpacity = Math.max(0, Math.min(1, shapeOpacity / 100));
  const shapeStyleFor = (shape: ShapeTool) => shapeAnnotationStyle(shapeToolSettings, shape, activeShapeOpacity);

  useEffect(() => {
    if (tool === 'polygon' || polygonPoints.current.length === 0) return;
    polygonPoints.current = [];
    draftRef.current = null;
    setDraft(null);
  }, [tool]);

  const clearRestoreTimer = () => {
    if (restoreTimer.current !== null) window.clearTimeout(restoreTimer.current);
    restoreTimer.current = null;
  };
  const clearActiveShapeHoldTimer = () => {
    if (activeShapeHoldTimer.current) window.clearTimeout(activeShapeHoldTimer.current.timer);
    activeShapeHoldTimer.current = null;
  };
  /** Additive flags a recognised polyline carries beyond its points (template shapes, curved arrows, X marks). */
const recognizedPolylineExtras = (shape: RecognizedShape): Partial<PolygonObj> => ({
  ...(shape.shapeKind ? { shapeKind: shape.shapeKind } : {}),
  ...(shape.arrowHead ? { arrowHead: true, chevronHead: true } : {}),
  ...(shape.arrowHead && shape.doubleHead ? { doubleHead: true } : {}),
  ...(shape.smooth ? { smooth: true } : {}),
  ...(shape.breaks ? { breaks: shape.breaks } : {}),
  ...(shape.straightSegments ? { straightSegments: true } : {}),
});

const makeRecognizedAnnotation = (stroke: StrokeObj, shape: RecognizedShape, pressureWidthFactor = 1): AnnObj => {
    const recognizedWidth = stroke.width * pressureWidthFactor;
    const highlightInk = stroke.type === 'highlight' ? { highlightInk: true } : {};
    if (shape.type === 'triangle' || shape.type === 'polyline' || shape.type === 'star' || shape.type === 'axes') {
      return {
        id: stroke.id,
        type: shape.type === 'triangle' ? 'triangle' : 'polyline',
        color: stroke.color,
        width: recognizedWidth,
        opacity: stroke.opacity ?? 1,
        ...highlightInk,
        points: shape.points ?? [],
        ...(shape.type === 'axes' ? { straightSegments: true } : {}),
        ...(shape.type === 'polyline' && shape.closed ? { closed: true, fillColor: null } : {}),
        ...(shape.type === 'polyline' && shape.closed && shape.cloud ? { cloud: true } : {}),
        ...(shape.type === 'polyline' && shape.closed && shape.heart ? { heart: true } : {}),
        ...(shape.type === 'polyline' ? recognizedPolylineExtras(shape) : {}),
      };
    }
    return {
      id: stroke.id, type: shape.type === 'circle' ? 'ellipse' : shape.type, color: stroke.color, width: recognizedWidth, opacity: stroke.opacity ?? 1, ...highlightInk,
      x1: shape.x1 ?? 0, y1: shape.y1 ?? 0, x2: shape.x2 ?? 0, y2: shape.y2 ?? 0,
      ...(shape.type === 'arrow' && shape.chevronHead ? { chevronHead: true } : {}),
      ...(shape.type === 'arrow' && shape.doubleHead ? { doubleHead: true } : {}),
    };
  };
  const commitRecognizedShape = (
    stroke: StrokeObj,
    shape: RecognizedShape,
    pressureWidthFactor = 1,
    profile: DrawingToolProfile = drawingProfile,
  ) => {
    const converted = makeRecognizedAnnotation(stroke, shape, pressureWidthFactor);
    commitObjects([...objectsRef.current, converted]);
    onSelect([converted.id]);
    const returnStyle: TemporarySelectionReturnStyle = {
      type: stroke.type,
      color: stroke.color,
      width: stroke.width,
      brush: stroke.brush,
      brushPresetId: stroke.brushPresetId,
      opacity: stroke.opacity,
      roundness: stroke.roundness,
      pressureSensitivity: profile.pressureSensitivity,
    };
    temporarySelectionReturnStyleRef.current = returnStyle;
    onTemporarySelectionReturnStyleChange?.(returnStyle);
    onToolChange('select');
    clearRestoreTimer();
    setRestoreStroke({ ids: [converted.id], stroke });
    restoreTimer.current = window.setTimeout(() => {
      restoreTimer.current = null;
      setRestoreStroke(null);
    }, 8000);
  };
  const updateShapePreviewWhileInContact = (stroke: StrokeObj, pointerId: number) => {
    if (!smartShapeSettings.enabled) {
      clearActiveShapeHoldTimer();
      recognizedShapePreview.current = null;
      return false;
    }
    const end = { x: stroke.points[stroke.points.length - 2]!, y: stroke.points[stroke.points.length - 1]! };
    const stableTolerance = 3.5 / Math.max(scale, 0.5);
    const existingPreview = recognizedShapePreview.current;
    if (existingPreview?.stroke.id === stroke.id) {
      const previewEnd = existingPreview.stroke.points.length >= 2
        ? { x: existingPreview.stroke.points.at(-2)!, y: existingPreview.stroke.points.at(-1)! }
        : end;
      if (Math.hypot(end.x - previewEnd.x, end.y - previewEnd.y) <= stableTolerance) return true;
      recognizedShapePreview.current = null;
    }
    const currentHold = activeShapeHoldTimer.current;
    if (currentHold?.strokeId === stroke.id
      && Math.hypot(end.x - currentHold.x, end.y - currentHold.y) <= stableTolerance) return false;
    // Shape detection is intentionally deferred until the contact has stayed
    // still for the user's hold interval. Running the full recognizer on every
    // coalesced pointer event stalls ordinary handwriting, especially on older
    // Windows and Android CPUs.
    clearActiveShapeHoldTimer();
    recognizedShapePreview.current = null;
    const hold = { timer: 0, strokeId: stroke.id, x: end.x, y: end.y };
    hold.timer = window.setTimeout(() => {
      if (activeShapeHoldTimer.current !== hold) return;
      activeShapeHoldTimer.current = null;
      const currentGesture = gesture.current;
      const currentStroke = draftRef.current;
      const active = activePointer.current;
      if (!currentGesture || !currentStroke || (currentStroke.type !== 'pen' && currentStroke.type !== 'highlight')) return;
      const endX = currentStroke.points[currentStroke.points.length - 2];
      const endY = currentStroke.points[currentStroke.points.length - 1];
      if (!isSmartShapeHoldStable({
        activePointerId: active?.id,
        pointerId,
        gestureKind: currentGesture.kind,
        strokeType: currentStroke.type,
        strokeId: stroke.id,
        currentStrokeId: currentStroke?.id,
        endX,
        endY,
        holdX: hold.x,
        holdY: hold.y,
        tolerance: stableTolerance,
      })) return;
      const completed = finalizeStroke(currentStroke, currentGesture, scale, penSettings);
      const finalShape = recognizeSmartShape(completed.points, { sensitivity: smartShapeSettings.sensitivity });
      if (!finalShape || finalShape.confidence < 0.92) return;
      const pressureWidthFactor = smartShapePressureWidth(
        1,
        completed.widths,
        hasVariablePressure(currentGesture),
      );
      recognizedShapePreview.current = { stroke: completed, shape: finalShape, pressureWidthFactor };
      cancelScheduledDraftRender();
      setDraft(makeRecognizedAnnotation(completed, finalShape, pressureWidthFactor));
    }, smartShapeSettings.holdDelayMs);
    activeShapeHoldTimer.current = hold;
    return false;
  };
  const selSet = useMemo(() => new Set(selected), [selected]);
  const selBox = useMemo(() => unionBox(objects.filter((o) => !o.hidden && selSet.has(o.id))), [objects, selSet]);
  const selectedTeacher = selected.length === 1 ? objects.find((object) => object.id === selected[0]) : undefined;
  const selectedTeacherBox = teacherResizeBox(selectedTeacher);
  useEffect(() => { setImageCropPanelOpen(false); }, [selectedTeacher?.id]);
  useEffect(() => {
    if (resizePreview && !selected.includes(resizePreview.id)) setResizePreview(null);
  }, [resizePreview, selected]);

  const updateSelectedTeacher = (patch: Partial<ImageObj | SolutionCoverObj | ExamQuestionObj>) => {
    if (!selectedTeacher) return;
    commitObjects(objectsRef.current.map((object) => object.id === selectedTeacher.id ? { ...object, ...patch } as AnnObj : object));
  };
  const moveSelectedImageStack = (direction: -1 | 1) => {
    if (selectedTeacher?.type !== 'image') return;
    const next = [...objectsRef.current];
    const placement = selectedTeacher.placement ?? 'regular';
    const peerIndexes = next.flatMap((object, index) =>
      object.type === 'image' && (object.placement ?? 'regular') === placement ? [index] : [],
    );
    const currentPosition = peerIndexes.findIndex((index) => next[index]?.id === selectedTeacher.id);
    const neighborIndex = peerIndexes[currentPosition + direction];
    if (currentPosition < 0 || neighborIndex == null) return;
    const currentIndex = peerIndexes[currentPosition]!;
    [next[currentIndex], next[neighborIndex]] = [next[neighborIndex]!, next[currentIndex]!];
    commitObjects(next);
  };
  const duplicateSelectedImage = () => {
    if (selectedTeacher?.type !== 'image') return;
    const copy: ImageObj = {
      ...selectedTeacher,
      id: uid(),
      x: selectedTeacher.x + 12 / Math.max(scale, 0.5),
      y: selectedTeacher.y + 12 / Math.max(scale, 0.5),
    };
    commitObjects([...objectsRef.current, copy]);
    onSelect([copy.id]);
  };
  const removeSelectedTeacher = () => {
    if (!selectedTeacher) return;
    commitObjects(objectsRef.current.filter((object) => object.id !== selectedTeacher.id));
    onSelect([]);
  };
  const onExamChoice = useCallback((id: string, index: number) => {
    commitObjects(objectsRef.current.map((object) => object.id === id && object.type === 'exam-question'
      ? { ...object, selectedIndex: index }
      : object));
  }, [commitObjects]);
  const toggleOriginalSolution = () => {
    const covers = objectsRef.current.filter((object): object is SolutionCoverObj => object.type === 'solution-cover');
    if (!covers.length) return;
    const reveal = covers.some((cover) => solutionCoverProgress(cover) < 1);
    commitObjects(setAllSolutionCoversProgress(objectsRef.current, reveal ? 1 : 0));
  };
  const updateSolutionCoverProgress = (id: string, progress: number) => {
    commitObjects(setSolutionCoverProgress(objectsRef.current, id, progress));
  };
  const toggleSolutionCover = (id: string) => {
    const cover = objectsRef.current.find((object): object is SolutionCoverObj => object.id === id && object.type === 'solution-cover');
    if (!cover) return;
    const toggled = toggledSolutionCover(cover);
    commitObjects(objectsRef.current.map((object) => object.id === id && object.type === 'solution-cover' ? toggled : object));
  };

  // Tool switch closes any transient gesture state.
  useEffect(() => {
    clearActiveShapeHoldTimer();
    recognizedShapePreview.current = null;
    setLasso(null);
    setDraft(null);
    setAngleConstruction(null);
  }, [tool]);
  useEffect(() => {
    clearActiveShapeHoldTimer();
    recognizedShapePreview.current = null;
    if ((gesture.current?.kind === 'pen' || gesture.current?.kind === 'pencil') && draftRef.current?.type === 'pen') setDraft(draftRef.current);
  }, [smartShapeSettings.enabled, smartShapeSettings.holdDelayMs, smartShapeSettings.sensitivity]);
  useEffect(() => { if (editing) requestAnimationFrame(() => textRef.current?.focus()); }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const inkFrame = inkSvgFrame(pageW, pageH, sideRoom, scaleX ?? scale);
  const toPage = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!;
    // getScreenCTM includes the viewBox mapping AND any CSS rotation applied
    // to the page wrapper, so pen input stays aligned with the ink at 90/180/
    // 270 degrees and custom angles. A bounding-rect projection is only valid
    // for unrotated pages and was the source of the rotated-page pen offset.
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
      return { x: point.x, y: point.y };
    }
    const r = svg.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * pageW, y: ((e.clientY - r.top) / r.height) * pageH };
  };
  const stopSelectionAutoScroll = () => {
    if (selectionAutoScrollFrame.current != null) cancelAnimationFrame(selectionAutoScrollFrame.current);
    selectionAutoScrollFrame.current = null;
    selectionAutoScrollPoint.current = null;
  };
  const scheduleSelectionAutoScroll = (clientX: number, clientY: number) => {
    selectionAutoScrollPoint.current = { x: clientX, y: clientY };
    if (selectionAutoScrollFrame.current != null) return;
    const tick = () => {
      selectionAutoScrollFrame.current = null;
      if (gesture.current?.kind !== 'move' || !activePointer.current) return;
      const scroller = svgRef.current?.closest<HTMLElement>('[data-testid="workspace-scroll"]');
      const pointer = selectionAutoScrollPoint.current;
      if (!scroller || !pointer) return;
      const bounds = scroller.getBoundingClientRect();
      const threshold = 64;
      const stepFor = (position: number, start: number, end: number) => {
        if (position < start + threshold) return -Math.max(2, Math.min(18, Math.ceil((start + threshold - position) * 0.32)));
        if (position > end - threshold) return Math.max(2, Math.min(18, Math.ceil((position - (end - threshold)) * 0.32)));
        return 0;
      };
      const axis = scroller.dataset.scrollAxis === 'horizontal' ? 'horizontal' : 'vertical';
      const step = axis === 'horizontal'
        ? stepFor(pointer.x, bounds.left, bounds.right)
        : stepFor(pointer.y, bounds.top, bounds.bottom);
      let moved = false;
      if (step) {
        if (axis === 'horizontal') {
          const previous = scroller.scrollLeft;
          scroller.scrollLeft = Math.max(0, Math.min(scroller.scrollWidth - scroller.clientWidth, previous + step));
          moved = scroller.scrollLeft !== previous;
        } else {
          const previous = scroller.scrollTop;
          scroller.scrollTop = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, previous + step));
          moved = scroller.scrollTop !== previous;
        }
      }
      if (!moved) return;
      const point = toPage({ clientX: pointer.x, clientY: pointer.y });
      const currentGesture = gesture.current;
      if (!currentGesture || currentGesture.kind !== 'move') return;
      currentGesture.moved = true;
      setDrag({ dx: point.x - currentGesture.sx, dy: point.y - currentGesture.sy });
      selectionAutoScrollFrame.current = requestAnimationFrame(tick);
    };
    selectionAutoScrollFrame.current = requestAnimationFrame(tick);
  };
  const tol = 6 / scale;

  const commitText = (ed: Editing | null = editing) => {
    if (!ed) return;
    setEditing(null);
    const text = ed.value.replace(/\s+$/, '');
    const existing = objects.find((o) => o.id === ed.id) as TextObj | undefined;
    if (!text.trim()) {
      if (existing) commitObjects(objectsRef.current.filter((o) => o.id !== ed.id));
      return;
    }
    const { w } = measureText(text, ed.size);
    const obj: TextObj = {
      ...(existing ?? {}),
      id: ed.id, type: 'text', x: ed.x, y: ed.y, text, size: ed.size, color: ed.color, width: Math.ceil(w) + 2,
      ...(!existing && ed.opacity !== undefined ? { opacity: normalizeShapeOpacity(ed.opacity) } : {}),
    };
    if (existing) {
      if (existing.text === obj.text) return;
      commitObjects(objectsRef.current.map((o) => (o.id === ed.id ? obj : o)));
    } else commitObjects([...objectsRef.current, obj]);
  };

  const topHit = (x: number, y: number) => {
    for (let i = objects.length - 1; i >= 0; i--) if (!objects[i]!.hidden && hitTest(objects[i]!, x, y, tol)) return objects[i]!;
    return null;
  };
  const selectHit = (hit: AnnObj | null, additive = false) => {
    const hitIds = hit?.groupId
      ? objects.filter((object) => !object.hidden && object.groupId === hit.groupId).map((object) => object.id)
      : hit ? [hit.id] : [];
    if (!additive) { onSelect(hitIds); return; }
    const next = new Set(selected);
    for (const id of hitIds) {
      if (next.has(id)) next.delete(id);
      else next.add(id);
    }
    onSelect([...next]);
  };
  const clearSelectionAndReturnToInkTool = (hit: AnnObj | null) => {
    onSelect(hit ? [hit.id] : []);
    if (!hit) {
      const style = temporarySelectionReturnStyle ?? temporarySelectionReturnStyleRef.current;
      temporarySelectionReturnStyleRef.current = null;
      onTemporarySelectionReturnStyleChange?.(null);
      onToolChange(inkToolForTemporarySelection(style));
    }
  };
  const selectedObjects = objects.filter((object) => !object.hidden && selSet.has(object.id));
  const selectedEditableGeometries = selectedObjects.filter((object): object is EditableGeometry => isEditableGeometry(object));
  const selectedHandwritingStrokes = selectedObjects.filter(
    (object): object is StrokeObj => object.type === 'pen' || object.type === 'highlight',
  );
  const handwritingSelectionBox = unionBox(selectedHandwritingStrokes);
  const confirmHandwritingConversion = (text: string, sourceObjectIds?: string[]) => {
    const sourceIds = new Set(sourceObjectIds ?? handwritingDialogStrokes.map((stroke) => stroke.id));
    const sourceStrokes = objectsRef.current.filter((object): object is StrokeObj =>
      sourceIds.has(object.id) && !object.hidden && (object.type === 'pen' || object.type === 'highlight'),
    );
    const bounds = unionBox(sourceStrokes);
    if (!sourceIds.size || sourceStrokes.length !== sourceIds.size || !bounds) return false;

    const lineCount = Math.max(1, text.split(/\r?\n/).length);
    const size = Math.max(12, Math.min(textSize, Math.max(14, bounds.h / lineCount * 0.82)));
    const textBox = measureText(text, size);
    const converted: TextObj = {
      id: uid(),
      type: 'text',
      color: sourceStrokes[0]?.color ?? color,
      size,
      x: bounds.x,
      y: bounds.y - size * 0.62,
      text,
      width: Math.max(bounds.w, textBox.w + size),
      handwritingSourceIds: [...sourceIds],
    };
    const next = objectsRef.current.map((object) => sourceIds.has(object.id) ? { ...object, hidden: true } : object);
    commitObjects([...next, converted]);
    onSelect([converted.id]);
    return true;
  };
  useEffect(() => {
    const onNativeHandwritingConfirmed = (event: Event) => {
      const detail = (event as CustomEvent<{
        requestId?: unknown;
        annotationKey?: unknown;
        objectIds?: unknown;
        text?: unknown;
      }>).detail;
      if (detail?.annotationKey !== annotationKey
        || typeof detail.requestId !== 'string' || !detail.requestId
        || !Array.isArray(detail.objectIds)
        || typeof detail.text !== 'string' || !detail.text.trim()
      ) return;
      const objectIds = detail.objectIds.filter((id): id is string =>
        typeof id === 'string' && id.length > 0 && id.length <= 240,
      );
      if (!objectIds.length || objectIds.length !== detail.objectIds.length
        || new Set(objectIds).size !== objectIds.length
        || objectIds.length > 500 || detail.text.length > 20_000
      ) return;
      if (!confirmHandwritingConversion(detail.text.trim(), objectIds)) {
        window.dispatchEvent(new CustomEvent('aew:native-handwriting-confirmation-rejected'));
      }
    };
    window.addEventListener('aew:native-handwriting-confirmed', onNativeHandwritingConfirmed);
    return () => window.removeEventListener('aew:native-handwriting-confirmed', onNativeHandwritingConfirmed);
  }, [annotationKey, confirmHandwritingConversion]);
  const restoreHandwritingInk = (textObject: TextObj) => {
    const sourceIds = new Set(textObject.handwritingSourceIds ?? []);
    const restorableIds = objectsRef.current
      .filter((object) => sourceIds.has(object.id) && (object.type === 'pen' || object.type === 'highlight'))
      .map((object) => object.id);
    if (!restorableIds.length) return;
    commitObjects(objectsRef.current.filter((object) => object.id !== textObject.id));
    onSelect(restorableIds);
  };
  const changeHandwritingDialogOpen = (open: boolean) => {
    setHandwritingDialogOpen(open);
    if (!open) setHandwritingDialogStrokes([]);
  };
  const setDiagramLayerVisible = (layer: NonNullable<AnnObj['diagramLayer']>, visible: boolean) => {
    const next = objectsRef.current.map((object) => {
      const objectLayer = object.diagramLayer ?? 'explanations';
      return objectLayer === layer ? { ...object, hidden: !visible } : object;
    });
    const visibleIds = new Set(next.filter((object) => !object.hidden).map((object) => object.id));
    commitObjects(next);
    onSelect(selected.filter((id) => visibleIds.has(id)));
  };
  const diagramLayerVisible = (layer: NonNullable<AnnObj['diagramLayer']>) => (
    objects.some((object) => (object.diagramLayer ?? 'explanations') === layer && !object.hidden)
  );
  const groupSelected = () => {
    if (selectedObjects.length < 2) return;
    const groupId = uid();
    const ids = new Set(selectedObjects.map((object) => object.id));
    commitObjects(objectsRef.current.map((object) => ids.has(object.id) ? { ...object, groupId } : object));
    onSelect([...ids]);
  };
  const ungroupSelected = () => {
    const ids = new Set(selectedObjects.map((object) => object.id));
    commitObjects(objectsRef.current.map((object) => {
      if (!ids.has(object.id) || !object.groupId) return object;
      const { groupId: _groupId, ...rest } = object;
      return rest;
    }));
  };
  const duplicateSelected = () => {
    if (!selectedObjects.length) return;
    const groupId = selectedObjects.length > 1 ? uid() : undefined;
    const copies = selectedObjects.map((object) => {
      const translated = translate(object, 18 / Math.max(scale, 0.5), 18 / Math.max(scale, 0.5));
      if (translated.type === 'text') {
        const { handwritingSourceIds: _sourceIds, ...standaloneText } = translated;
        return { ...standaloneText, id: uid(), ...(groupId ? { groupId } : {}) };
      }
      return { ...translated, id: uid(), ...(groupId ? { groupId } : {}) };
    });
    commitObjects([...objectsRef.current, ...copies]);
    onSelect(copies.map((object) => object.id));
  };
  const deleteSelectedDiagramObjects = () => {
    if (!selectedObjects.length) return;
    const ids = new Set(selectedObjects.map((object) => object.id));
    commitObjects(objectsRef.current.filter((object) => !ids.has(object.id)));
    onSelect([]);
  };
  const applySelectedGeometryStyle = (patch: Partial<ShapeToolStyle>) => {
    const ids = new Set(selectedEditableGeometries.map((object) => object.id));
    if (!ids.size) return;
    commitObjects(objectsRef.current.map((object) => {
      if (!ids.has(object.id) || !isEditableGeometry(object)) return object;
      const next = { ...object };
      if (patch.color !== undefined) next.color = patch.color;
      if (patch.width !== undefined) next.width = patch.width;
      if (patch.lineStyle !== undefined) next.lineStyle = patch.lineStyle;
      if (patch.strokeOpacity !== undefined) next.strokeOpacity = patch.strokeOpacity;
      const supportsFill = object.type === 'rect' || object.type === 'ellipse' || object.type === 'triangle'
        || (object.type === 'polyline' && !!object.closed);
      if (supportsFill) {
        if (patch.fillOpacity !== undefined) next.fillOpacity = patch.fillOpacity;
        if (patch.filled === false) next.fillColor = null;
        else if (patch.filled === true) next.fillColor = patch.fillColor ?? object.fillColor ?? '#ffffff';
        else if (patch.fillColor !== undefined && object.fillColor) next.fillColor = patch.fillColor;
      }
      return next;
    }));
  };
  const finishPolygon = () => {
    const points = polygonPoints.current;
    if (points.length >= 6) {
      const object: AnnObj = { id: uid(), type: 'polyline', ...shapeStyleFor('polygon'), points: [...points], closed: true };
      commitObjects([...objectsRef.current, object]);
      onSelect([object.id]);
      onToolChange('select');
    }
    polygonPoints.current = [];
    draftRef.current = null;
    setDraft(null);
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const penEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0);
    const selectedTargetId = !penEraser ? annotationObjectIdAtTarget(e.target) : null;
    const movingSelectedObjectInScroll = moveSelectedObjectInScroll
      && selectedTargetId != null
      && selected.includes(selectedTargetId);
    if ((!canUseAnnotationPointer(e.pointerType) && !movingSelectedObjectInScroll) || (e.button !== 0 && !penEraser) || (e.pointerType === 'touch' && !e.isPrimary)) return;
    if (e.target instanceof Element && e.target.closest('[data-exam-choice]')) return;
    clearActiveShapeHoldTimer();
    recognizedShapePreview.current = null;
    const previous = activePointer.current;
    if (previous) {
      // A real pen may replace a fallback contact, but a second touch/mouse
      // must never extend or finish someone else's stroke.
      if (e.pointerType !== 'pen' || previous.type === 'pen') return;
      if (svgRef.current?.hasPointerCapture(previous.id)) svgRef.current.releasePointerCapture(previous.id);
      releaseInkRenderHold();
      gesture.current = null; draftRef.current = null; erasingRef.current = new Set();
      setDraft(null); setErasing(new Set()); setLasso(null); setDrag(null);
    }
    if (editing) { commitText(); if (tool === 'text' && !movingSelectedObjectInScroll) return; }
    e.preventDefault();
    activePointer.current = { id: e.pointerId, type: e.pointerType };
    if (movingSelectedObjectInScroll) scrollSelectionPointers.current.add(e.pointerId);
    const pointerTool = penEraser ? 'eraser' : movingSelectedObjectInScroll ? 'select' : tool;
    if (pointerTool === 'pen' || pointerTool === 'pencil' || pointerTool === 'highlight'
      || pointerTool === 'curve' || pointerTool === 'eraser') {
      const holdKey = `${annotationKey}:${e.pointerId}`;
      activeInkRenderHoldKey.current = holdKey;
      setAppInteractionRenderHold(holdKey, true);
    }
    if (pointerTool !== 'select'
      && pointerTool !== 'pen' && pointerTool !== 'pencil' && pointerTool !== 'highlight') {
      temporarySelectionReturnStyleRef.current = null;
      onTemporarySelectionReturnStyleChange?.(null);
    }
    const p = toPage(e);
    try { svgRef.current!.setPointerCapture(e.pointerId); } catch { /* Some browser or synthetic pointer events cannot be captured. */ }
    const inputSample = inputAdapter.read(e.nativeEvent);
    const initialTipSamples = {
      ...(inputSample.nibRotation !== null ? { nibRotations: [inputSample.nibRotation] } : {}),
      ...(inputSample.tiltFactor !== null ? { tilts: [inputSample.tiltFactor] } : {}),
    };
    const pressure = e.nativeEvent.pressure;
    gesture.current = {
      kind: pointerTool, sx: p.x, sy: p.y, moved: false, lx: e.clientX, ly: e.clientY, lt: e.timeStamp, fx: p.x, fy: p.y,
      pointerType: e.pointerType,
      ...(androidAutoInputRouting ? { drawingProfileSnapshot: drawingProfile } : {}),
      tiltObserved: inputSample.tiltObserved,
      ...(Number.isFinite(pressure)
        ? { pressureMin: pressure, pressureMax: pressure, ...(e.pointerType === 'pen' && pressure > 0 && penSettings.pressureMode === 'auto' ? { pressureFactor: penFactor(e.nativeEvent, 1, drawingProfile.pressureSensitivity) } : {}) }
        : {}),
    };

    if (pointerTool === 'polygon') {
      e.currentTarget.focus();
      const points = polygonPoints.current;
      if (points.length >= 6 && Math.hypot(p.x - points[0]!, p.y - points[1]!) <= Math.max(14 / scale, 6)) {
        gesture.current = null;
        activePointer.current = null;
        finishPolygon();
        return;
      }
      polygonPoints.current = [...points, p.x, p.y];
      const polygonDraft: AnnObj = { id: 'polygon-draft', type: 'polyline', ...shapeStyleFor('polygon'), points: [...polygonPoints.current], fillColor: null, closed: false };
      draftRef.current = polygonDraft;
      setDraft(polygonDraft);
      gesture.current.kind = 'polygon-point';
      return;
    }

    if (pointerTool === 'angle') {
      const construction = angleConstructionRef.current;
      const start = construction?.vertex ?? p;
      gesture.current = { kind: construction ? 'angle-second' : 'angle-first', sx: start.x, sy: start.y, moved: false, pointerType: e.pointerType };
      const angleStyle = shapeStyleFor('angle');
      const line: AnnObj = {
        id: uid(), type: 'line', color: construction?.color ?? angleStyle.color, width: construction?.width ?? angleStyle.width,
        opacity: construction?.opacity ?? angleStyle.opacity,
        lineStyle: construction?.lineStyle ?? angleStyle.lineStyle,
        strokeOpacity: construction?.strokeOpacity ?? angleStyle.strokeOpacity,
        x1: start.x, y1: start.y, x2: p.x, y2: p.y,
      };
      draftRef.current = line;
      setDraft(line);
    } else if (pointerTool === 'pen' || pointerTool === 'pencil' || pointerTool === 'highlight') {
      const trackPressure = e.pointerType === 'pen' && penSettings.pressureMode === 'auto';
      const highlightMarkerMode = pointerTool === 'highlight' && drawingProfile.highlightVariant === 'marker';
      const d: AnnObj = pointerTool === 'pen' || pointerTool === 'pencil'
        ? { id: uid(), type: 'pen', color, width, points: [p.x, p.y], brush, brushPresetId: brushPresetId ?? undefined, opacity: Math.max(0, Math.min(1, drawingProfile.opacity / 100)), roundness: drawingProfile.roundness, ...initialTipSamples, ...(trackPressure ? { widths: [penFactor(e.nativeEvent, 1, drawingProfile.pressureSensitivity)] } : {}) }
        : highlightMarkerMode
          ? { id: uid(), type: 'pen', color, width, points: [p.x, p.y], brush: 'marker', brushPresetId: brushPresetId ?? undefined, opacity: Math.max(0, Math.min(1, drawingProfile.opacity / 100)), roundness: drawingProfile.roundness, ...initialTipSamples, ...(trackPressure ? { widths: [penFactor(e.nativeEvent, 1, drawingProfile.pressureSensitivity)] } : {}) }
          : { id: uid(), type: 'highlight', color, width, points: [p.x, p.y], opacity: Math.max(0, Math.min(1, highlightOpacity / 100)), roundness: drawingProfile.roundness, ...initialTipSamples, ...(trackPressure ? { widths: [penFactor(e.nativeEvent, 1, drawingProfile.pressureSensitivity)] } : {}) };
      draftRef.current = d;
      setDraft(d);
    } else if (pointerTool === 'triangle') {
      const d: AnnObj = { id: uid(), type: 'triangle', ...shapeStyleFor('triangle'), points: [p.x, p.y, p.x, p.y, p.x, p.y] };
      draftRef.current = d;
      setDraft(d);
    } else if (pointerTool === 'curved-arrow') {
      const d: PolygonObj = { id: uid(), type: 'polyline', ...shapeStyleFor('curved-arrow'), points: [p.x, p.y], arrowHead: true, smooth: true, fillColor: null };
      draftRef.current = d;
      setDraft(d);
    } else if (pointerTool === 'curve') {
      const style = shapeStyleFor('curve');
      const mode = shapeToolSettings.tools.curve?.curveMode ?? shapeToolSettings.defaultStyle.curveMode;
      gesture.current.curveMode = mode;
      gesture.current.curveStyle = style;
      const trackPressure = e.pointerType === 'pen' && penSettings.pressureMode === 'auto';
      const d: StrokeObj = {
        id: uid(), type: 'pen', color: style.color, width: style.width, points: [p.x, p.y],
        opacity: style.opacity, brush: 'pen',
        ...initialTipSamples,
        ...(trackPressure ? { widths: [penFactor(e.nativeEvent, 1, drawingProfile.pressureSensitivity)] } : {}),
      };
      draftRef.current = d;
      setDraft(d);
    } else if (isParametricShape(pointerTool)) {
      const geometry = createParametricGeometry(pointerTool, p, p);
      const d: AnnObj = { id: uid(), type: 'polyline', ...shapeStyleFor(pointerTool), ...geometry };
      draftRef.current = d;
      setDraft(d);
    } else if (pointerTool === 'line' || pointerTool === 'arrow' || pointerTool === 'rect' || pointerTool === 'ellipse' || pointerTool === 'circle') {
      const d: AnnObj = {
        id: uid(), type: pointerTool === 'circle' ? 'ellipse' : pointerTool, ...shapeStyleFor(pointerTool),
        x1: p.x, y1: p.y, x2: p.x, y2: p.y,
      };
      draftRef.current = d;
      setDraft(d);
    } else if (pointerTool === 'eraser') {
      erasingRef.current = new Set();
      areaErasePathRef.current = [];
      resetErasePreview();
      const radius = eraserRadiusFor(e.nativeEvent);
      setEraserCursor({ x: p.x, y: p.y, radius });
      eraseAt(p.x, p.y, radius);
    } else if (pointerTool === 'select') {
      if (isEditableGeometry(selectedTeacher)) {
        const handleTolerance = Math.max(16 / scale, 6);
        const rotationHandle = geometryRotationHandle(selectedTeacher, scale);
        if (Math.hypot(p.x - rotationHandle.x, p.y - rotationHandle.y) <= handleTolerance) {
          if (selectedTeacher.type === 'polyline' && selectedTeacher.crystal) {
            gesture.current.kind = 'geometry-3d-rotate';
            gesture.current.spatialRotation = { start: selectedTeacher, pointerX: p.x, pointerY: p.y };
            setResizePreview(selectedTeacher);
            return;
          }
          const center = selectedTeacher.type === 'angle'
            ? { x: (selectedTeacher.vertex.x + selectedTeacher.firstEnd.x + selectedTeacher.secondEnd.x) / 3, y: (selectedTeacher.vertex.y + selectedTeacher.firstEnd.y + selectedTeacher.secondEnd.y) / 3 }
            : 'x1' in selectedTeacher
              ? { x: (selectedTeacher.x1 + selectedTeacher.x2) / 2, y: (selectedTeacher.y1 + selectedTeacher.y2) / 2 }
              : (() => {
                const b = bbox(selectedTeacher);
                return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
              })();
          gesture.current.kind = 'geometry-rotate';
          gesture.current.rotation = { start: selectedTeacher, center, pointerAngle: Math.atan2(p.y - center.y, p.x - center.x) };
          setResizePreview(selectedTeacher);
          return;
        }
        const handle = geometryHandlePositions(selectedTeacher)
          .find((candidate) => Math.hypot(p.x - candidate.x, p.y - candidate.y) <= handleTolerance);
        if (handle) {
          gesture.current.kind = 'geometry-handle';
          gesture.current.resize = { handle: handle.id, start: selectedTeacher, box: bbox(selectedTeacher) };
          setResizePreview(selectedTeacher);
          return;
        }
      }
      const resizable = selected.length === 1 ? objects.find((object) => object.id === selected[0]) : undefined;
      const initialBox = teacherResizeBox(resizable);
      const handle = initialBox ? findResizeHandle(initialBox, p, Math.max(9 / scale, 5)) : null;
      if (resizable && initialBox && handle) {
        gesture.current.kind = 'resize';
        gesture.current.resize = { handle, start: resizable, box: initialBox };
        setResizePreview(resizable);
        return;
      }
      const insideSelectionBounds = !!selBox
        && p.x >= selBox.x && p.x <= selBox.x + selBox.w
        && p.y >= selBox.y && p.y <= selBox.y + selBox.h;
      const hitsSelectedObject = selectedObjects.some((object) => hitTest(object, p.x, p.y, tol));
      if (insideSelectionBounds && hitsSelectedObject) {
        gesture.current.kind = 'move';
        setDrag({ dx: 0, dy: 0 });
      } else {
        const hit = topHit(p.x, p.y);
        if (hit) {
          selectHit(hit, e.shiftKey);
          gesture.current.kind = 'move';
          setDrag({ dx: 0, dy: 0 });
        } else {
          if (e.shiftKey || persistentSelectionMode) {
            const additive = persistentSelectionMode && e.shiftKey;
            if (!additive) onSelect([]);
            gesture.current.kind = 'lasso';
            gesture.current.additive = additive;
            setLasso([p.x, p.y]);
          } else {
            // A blank contact dismisses a shape's temporary selection first.
            // Consume this entire contact so it cannot also begin a stroke.
            onSelect([]);
            const resumeStyle = temporarySelectionReturnStyle ?? temporarySelectionReturnStyleRef.current;
            const resumeTool = inkToolForTemporarySelection(resumeStyle);
            temporarySelectionReturnStyleRef.current = null;
            onTemporarySelectionReturnStyleChange?.(null);
            onToolChange(resumeTool);
            if (resumeStyle) {
              activePointer.current = null;
              gesture.current = null;
              draftRef.current = null;
              releaseInkRenderHold();
              try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* Capture may already be released. */ }
              e.stopPropagation();
              return;
            }
            gesture.current.kind = resumeTool === 'highlight' ? 'highlight' : resumeTool === 'pencil' ? 'pencil' : 'pen';
            const trackPressure = e.pointerType === 'pen' && penSettings.pressureMode === 'auto';
            const stroke: StrokeObj = {
              id: uid(),
              type: 'pen',
              color,
              width,
              points: [p.x, p.y],
              ...(brush ? { brush } : {}),
              ...(brushPresetId ? { brushPresetId } : {}),
              opacity: Math.max(0, Math.min(1, drawingProfile.opacity / 100)),
              roundness: drawingProfile.roundness,
              ...initialTipSamples,
              ...(trackPressure
                ? { widths: [penFactor(e.nativeEvent, 1, drawingProfile.pressureSensitivity)] }
                : {}),
            };
            draftRef.current = stroke;
            setDraft(stroke);
          }
        }
      }
    } else if (pointerTool === 'text') {
      gesture.current = null;
      const hit = topHit(p.x, p.y);
      if (hit && hit.type === 'text') {
        setEditing({ id: hit.id, x: hit.x, y: hit.y, value: hit.text, isNew: false, color: normalizeStoredColor(hit.color), size: hit.size });
      } else {
        setEditing({ id: uid(), x: p.x, y: p.y - textSize * 0.7, value: '', isNew: true, color, size: textSize, opacity: normalizeShapeOpacity(textOpacity / 100) });
      }
    }
  };

  const eraserRadiusFor = (event: PointerEvent) => {
    const usePressure = eraserPressureEnabled && pressureCapability === 'available'
      && event.pointerType === 'pen' && Number.isFinite(event.pressure) && event.pressure > 0;
    const pressureFactor = usePressure ? 0.5 + Math.max(0, Math.min(1, event.pressure)) * 0.5 : 1;
    return Math.max(1, width * pressureFactor / 2);
  };

  const applyAreaEraseLive = (samples: EraserSample[]) => {
    if (!samples.length) return;
    const current = erasePreviewRef.current ?? objectsRef.current;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const sample of samples) {
      minX = Math.min(minX, sample.x - sample.radius); maxX = Math.max(maxX, sample.x + sample.radius);
      minY = Math.min(minY, sample.y - sample.radius); maxY = Math.max(maxY, sample.y + sample.radius);
    }
    const metricSamples = samples.map((sample) => ({ ...sample, x: sample.x * eraserScaleX, y: sample.y * eraserScaleY }));
    const next: AnnObj[] = [];
    let changed = false;
    for (const obj of current) {
      if (obj.hidden || !isEraserTarget(obj, 'area', eraserOnlyHighlighter)) { next.push(obj); continue; }
      const source: StrokeObj | null = obj.type === 'pen' || obj.type === 'highlight' ? obj : (shapeToStroke(obj) as StrokeObj | null);
      if (!source) { next.push(obj); continue; }
      let sMinX = Infinity, sMinY = Infinity, sMaxX = -Infinity, sMaxY = -Infinity;
      for (let i = 0; i < source.points.length; i += 2) {
        sMinX = Math.min(sMinX, source.points[i]); sMaxX = Math.max(sMaxX, source.points[i]);
        sMinY = Math.min(sMinY, source.points[i + 1]); sMaxY = Math.max(sMaxY, source.points[i + 1]);
      }
      const pad = source.width * 1.5 + 2;
      if (sMaxX + pad < minX || sMinX - pad > maxX || sMaxY + pad < minY || sMinY - pad > maxY) { next.push(obj); continue; }
      const metricStroke: StrokeObj = {
        ...source,
        points: source.points.map((value: number, index: number) => value * (index % 2 === 0 ? eraserScaleX : eraserScaleY)),
      };
      const pieces = eraseStrokePartially(metricStroke, metricSamples, uid) as StrokeObj[];
      if (pieces.length === 1 && pieces[0] === metricStroke) { next.push(obj); continue; }
      changed = true;
      next.push(...pieces.map((piece) => ({
        ...piece,
        points: piece.points.map((value: number, index: number) => value / (index % 2 === 0 ? eraserScaleX : eraserScaleY)),
      })));
    }
    if (!changed) return;
    erasePreviewRef.current = next;
    if (erasePreviewFrame.current === null) {
      erasePreviewFrame.current = requestAnimationFrame(() => {
        erasePreviewFrame.current = null;
        setErasePreview(erasePreviewRef.current);
      });
    }
  };

  const eraseAt = (x: number, y: number, radius: number) => {
    if (eraserMode === 'area') {
      const point = { x, y, radius };
      const path = areaErasePathRef.current;
      const previous = path[path.length - 1];
      const previousMetric = previous
        ? { ...previous, x: previous.x * eraserScaleX, y: previous.y * eraserScaleY }
        : null;
      const pointMetric = { ...point, x: point.x * eraserScaleX, y: point.y * eraserScaleY };
      const newSamples = sampleEraserSweep(previousMetric, pointMetric, eraserSensitivity).map((sample) => ({
        ...sample, x: sample.x / eraserScaleX, y: sample.y / eraserScaleY,
      }));
      path.push(...newSamples);
      applyAreaEraseLive(newSamples);
      return;
    }
    let changed = false;
    for (const o of objectsRef.current) {
      if (o.hidden || !isEraserTarget(o, eraserMode, eraserOnlyHighlighter)) continue;
      if (!erasingRef.current.has(o.id) && hitTest(o, x, y, Math.max(tol, radius))) {
        erasingRef.current.add(o.id);
        changed = true;
      }
    }
    if (changed) setErasing(new Set(erasingRef.current));
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const inputSample = inputAdapter.read(e.nativeEvent);
    const pointerInteractive = canUseAnnotationPointer(e.pointerType) || scrollSelectionPointers.current.has(e.pointerId);
    if (pointerInteractive && inputSample.hovering && !penHoverReported.current) {
      penHoverReported.current = true;
      onPressureReport(pressureReportForInput('pen', [], Date.now(), { hoverObserved: true }));
    }
    if (pointerInteractive && tool === 'eraser' && !activePointer.current) {
      const point = toPage(e);
      setEraserCursor({ ...point, radius: eraserRadiusFor(e.nativeEvent) });
    }
    if (!pointerInteractive || activePointer.current?.id !== e.pointerId) return;
    const g = gesture.current;
    if (!g) return;
    const strokeProfile = g.drawingProfileSnapshot ?? drawingProfile;
    e.preventDefault();
    const events = (e.nativeEvent.getCoalescedEvents?.() ?? []) as PointerEvent[];
    const list = orderAndDedupePointerSamples(events, e.nativeEvent);
    const p = toPage(e);
    if (Math.hypot(p.x - g.sx, p.y - g.sy) > 1.5 / scale) g.moved = true;
    if (g.kind === 'pen' || g.kind === 'pencil' || g.kind === 'highlight' || g.kind === 'curve') {
      const d = draftRef.current;
      if (d && (d.type === 'pen' || d.type === 'highlight')) {
        // Arrays belong to the live draft only (never the committed object), so they
        // are extended in place instead of copied on every pen move.
        const pts = d.points;
        const ws = d.widths;
        let nibRotations = d.nibRotations;
        let tilts = d.tilts;
        const breaks = d.breaks ?? [];
        const minStep = penSampleDistance(penSettings) / Math.max(scale, 0.5);
        for (const ev of list) {
          const eventSample = inputAdapter.read(ev);
          if (eventSample.tiltObserved) g.tiltObserved = true;
          const raw = toPage(ev);
          const gapPx = Math.hypot(ev.clientX - (g.lx ?? ev.clientX), ev.clientY - (g.ly ?? ev.clientY));
          const elapsedMs = ev.timeStamp - (g.lt ?? ev.timeStamp);
          // Pointer moves from one held contact form one stroke. Ignore ordinary
          // fast-sampling gaps; only a large jump after a long pause is separated.
          const startsNewSegment = shouldStartNewPenSegment({
            gapPx,
            maxGapPx: penSettings.maxGapPx,
            elapsedMs,
            androidAutoInputRouting,
            pointCount: pts.length / 2,
            pointerType: ev.pointerType,
          });
          if (g.pointerType === ev.pointerType && Number.isFinite(ev.pressure)) {
            g.pressureMin = Math.min(g.pressureMin ?? ev.pressure, ev.pressure);
            g.pressureMax = Math.max(g.pressureMax ?? ev.pressure, ev.pressure);
          }
          const previousFiltered = { x: g.fx ?? raw.x, y: g.fy ?? raw.y };
          const q = startsNewSegment ? raw : filterPenPoint(previousFiltered, raw, penSettings);
          const append = (point: { x: number; y: number }, factor: number, force = false) => {
            const last = { x: pts[pts.length - 2], y: pts[pts.length - 1] };
            if (force || Math.hypot((point.x - last.x) * scale, (point.y - last.y) * scale) >= minStep) {
              if (eventSample.nibRotation !== null && !nibRotations) nibRotations = new Array(pts.length / 2).fill(0);
              if (eventSample.tiltFactor !== null && !tilts) tilts = new Array(pts.length / 2).fill(0);
              pts.push(point.x, point.y);
              if (ws) ws.push(factor);
              if (nibRotations) nibRotations.push(eventSample.nibRotation ?? nibRotations.at(-1) ?? 0);
              if (tilts) tilts.push(eventSample.tiltFactor ?? tilts.at(-1) ?? 0);
              return true;
            }
            return false;
          };
          if (startsNewSegment) breaks.push(pts.length / 2);
          const factor = ev.pointerType === 'pen' && penSettings.pressureMode === 'auto'
            ? penFactor(ev, 1, strokeProfile.pressureSensitivity) : (g.pressureFactor ?? 1);
          if (penSettings.gapRepair && !startsNewSegment && gapPx > 8) {
            const steps = Math.min(4, Math.max(1, Math.ceil(gapPx / 8)));
            for (let step = 1; step < steps; step++) {
              const ratio = step / steps;
              const between = {
                x: previousFiltered.x + (q.x - previousFiltered.x) * ratio,
                y: previousFiltered.y + (q.y - previousFiltered.y) * ratio,
              };
              append(between, (g.pressureFactor ?? factor) + (factor - (g.pressureFactor ?? factor)) * ratio);
            }
          }
          append(q, factor, startsNewSegment);
          g.fx = q.x; g.fy = q.y;
          g.lx = ev.clientX; g.ly = ev.clientY;
          g.lt = ev.timeStamp;
          g.pressureFactor = factor;
        }
        const nd: StrokeObj = {
          ...d,
          points: pts,
          ...(ws ? { widths: ws } : {}),
          ...(nibRotations ? { nibRotations } : {}),
          ...(tilts ? { tilts } : {}),
          ...(breaks.length ? { breaks } : {}),
        };
        draftRef.current = nd;
        const keepShapePreview = g.kind !== 'curve' && (nd.type === 'pen' || nd.type === 'highlight')
          && updateShapePreviewWhileInContact(nd, e.pointerId);
        if (!keepShapePreview) {
          // Visual-only tail: the newest raw sample plus a few predicted ones, so the
          // drawn line reaches the pen tip. draftRef (what gets saved) stays real-only.
          let preview: StrokeObj = nd;
          let livePreviewTailPoints: number[] | undefined;
          let livePreviewTailWidths: number[] | undefined;
          const lastRealEvent = list[list.length - 1];
          if (penSettings.predictStroke && g.pointerType === 'pen' && g.kind !== 'curve' && lastRealEvent
            && (nd.type === 'pen' || nd.type === 'highlight')) {
            const predictedEvents = (e.nativeEvent.getPredictedEvents?.() ?? []) as PointerEvent[];
            const tail = selectPredictedPoints(
              { x: lastRealEvent.clientX, y: lastRealEvent.clientY },
              predictedEvents.map((ev) => ({ x: ev.clientX, y: ev.clientY })),
            ).map((point) => toPage({ clientX: point.x, clientY: point.y }));
            const rawEnd = toPage(lastRealEvent);
            const extra = [rawEnd, ...tail];
            const lastX = nd.points[nd.points.length - 2];
            const lastY = nd.points[nd.points.length - 1];
            if (Number.isFinite(lastX) && Number.isFinite(lastY)
              && Math.hypot((extra[extra.length - 1].x - lastX) * scale, (extra[extra.length - 1].y - lastY) * scale) > 0.4) {
              if (canUseLiveStroke(nd)) {
                livePreviewTailPoints = [];
                for (const point of extra) livePreviewTailPoints.push(point.x, point.y);
                if (nd.widths) livePreviewTailWidths = Array(extra.length).fill(nd.widths.at(-1) ?? 1);
              } else {
                const points = nd.points.slice();
                const widths = nd.widths?.slice();
                const nib = nd.nibRotations?.slice();
                const tiltList = nd.tilts?.slice();
                for (const point of extra) {
                  points.push(point.x, point.y);
                  if (widths) widths.push(widths[widths.length - 1] ?? 1);
                  if (nib) nib.push(nib[nib.length - 1] ?? 0);
                  if (tiltList) tiltList.push(tiltList[tiltList.length - 1] ?? 0);
                }
                preview = {
                  ...nd, points,
                  ...(widths ? { widths } : {}),
                  ...(nib ? { nibRotations: nib } : {}),
                  ...(tiltList ? { tilts: tiltList } : {}),
                };
              }
            }
          }
          if (preview.type === 'pen' && canUseLiveStroke(preview)) {
            // Live stroke layer: paint the plain pen stroke directly, skip React entirely.
            cancelScheduledDraftRender();
            if (liveStrokeId !== preview.id) flushSync(() => setLiveStrokeId(preview.id));
            if (!paintLiveStroke(nd, nd.points.length / 2, livePreviewTailPoints, livePreviewTailWidths)) {
              flushSync(() => setDraft(preview));
            }
          } else if (nd.type === 'pen' || nd.type === 'highlight') {
            // Keep every input sample in draftRef, but coalesce complex SVG previews
            // to one update per display frame instead of blocking each pointer event.
            scheduleDraftRender(preview);
          } else scheduleDraftRender(preview);
        }
      }
    } else if (g.kind === 'geometry-handle' && g.resize && isEditableGeometry(g.resize.start)) {
      setResizePreview(resizeGeometryFromHandle(g.resize.start, g.resize.handle, p, e.shiftKey));
    } else if (g.kind === 'geometry-rotate' && g.rotation) {
      const currentAngle = Math.atan2(p.y - g.rotation.center.y, p.x - g.rotation.center.x);
      const rawDelta = (currentAngle - g.rotation.pointerAngle) * 180 / Math.PI;
      const delta = e.shiftKey ? Math.round(rawDelta / 15) * 15 : rawDelta;
      setResizePreview(rotateGeometry(g.rotation.start, delta));
    } else if (g.kind === 'geometry-3d-rotate' && g.spatialRotation) {
      const { start, pointerX, pointerY } = g.spatialRotation;
      setResizePreview(rotateCrystalCell(start, (p.x - pointerX) * 0.7, (p.y - pointerY) * 0.7));
    } else if (g.kind === 'curved-arrow' && draftRef.current?.type === 'polyline') {
      const points = [...draftRef.current.points];
      const minStep = 1.25 / Math.max(scale, 0.5);
      for (const ev of list) {
        const sample = toPage(ev);
        const lastX = points[points.length - 2]!, lastY = points[points.length - 1]!;
        if (Math.hypot(sample.x - lastX, sample.y - lastY) >= minStep) points.push(sample.x, sample.y);
      }
      const next = { ...draftRef.current, points };
      draftRef.current = next;
      setDraft(next);
    } else if (g.kind === 'triangle' && draftRef.current?.type === 'triangle') {
      const start = { x: g.sx, y: g.sy };
      const next: AnnObj = { ...draftRef.current, points: [(start.x + p.x) / 2, start.y, p.x, p.y, 2 * start.x - p.x, p.y] };
      draftRef.current = next;
      setDraft(next);
    } else if (isParametricShape(g.kind)) {
      const start = { x: g.sx, y: g.sy };
      const end = g.kind === 'square' || g.kind === 'cube'
        ? constrainCircleEndpoint(start, p)
        : p;
      const geometry = createParametricGeometry(g.kind, start, end);
      const current = draftRef.current;
      if (current?.type === 'polyline') {
        const next: AnnObj = { ...current, ...geometry };
        draftRef.current = next;
        setDraft(next);
      }
    } else if (['line', 'arrow', 'rect', 'ellipse', 'circle', 'angle-first', 'angle-second'].includes(g.kind)) {
      const d = draftRef.current;
      if (d && 'x2' in d) {
        let x2 = p.x, y2 = p.y;
          if (e.shiftKey || g.kind === 'circle') {
          if (d.type === 'rect' || d.type === 'ellipse') {
              const endpoint = constrainCircleEndpoint({ x: d.x1, y: d.y1 }, { x: x2, y: y2 });
              x2 = endpoint.x;
              y2 = endpoint.y;
          } else {
            const ang = Math.round(Math.atan2(y2 - d.y1, x2 - d.x1) / (Math.PI / 12)) * (Math.PI / 12);
            const len = Math.hypot(x2 - d.x1, y2 - d.y1);
            x2 = d.x1 + Math.cos(ang) * len; y2 = d.y1 + Math.sin(ang) * len;
          }
        }
        const nd = { ...d, x2, y2 };
        draftRef.current = nd;
        setDraft(nd);
      }
    } else if (g.kind === 'eraser') {
      for (const ev of list) {
        const q = toPage(ev);
        const radius = eraserRadiusFor(ev);
        setEraserCursor({ ...q, radius });
        eraseAt(q.x, q.y, radius);
      }
    } else if (g.kind === 'resize' && g.resize) {
      const { start, box, handle } = g.resize;
      const nextBox = resizeBoxFromHandle(box, handle, p, start.type === 'image' && !!start.lockAspectRatio, 12 / Math.max(scale, 0.5));
      setResizePreview(resizeTeacherObject(start, box, nextBox));
    } else if (g.kind === 'endpoint-resize' && g.resize && 'x1' in g.resize.start) {
      const start = g.resize.start;
      setResizePreview({
        ...start,
        ...(g.resize.handle === 'start' ? { x1: p.x, y1: p.y } : { x2: p.x, y2: p.y }),
      } as AnnObj);
    } else if (g.kind === 'move') {
      setDrag({ dx: p.x - g.sx, dy: p.y - g.sy });
      if (onMoveSelectionAcrossPages) scheduleSelectionAutoScroll(e.clientX, e.clientY);
    } else if (g.kind === 'lasso') {
      setLasso((l) => (l ? [...l, p.x, p.y] : l));
    }
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    stopSelectionAutoScroll();
    if (activePointer.current?.id !== e.pointerId) {
      scrollSelectionPointers.current.delete(e.pointerId);
      return;
    }
    scrollSelectionPointers.current.delete(e.pointerId);
    clearActiveShapeHoldTimer();
    cancelScheduledDraftRender();
    const heldShapePreview = recognizedShapePreview.current;
    recognizedShapePreview.current = null;
    activePointer.current = null;
    releaseInkRenderHold();
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    const strokeProfile = g.drawingProfileSnapshot ?? drawingProfile;
    if (g.kind === 'curve') {
      const d = draftRef.current;
      draftRef.current = null;
      setDraft(null);
      if (g.pointerType) {
        onPressureReport(pressureReportForInput(
          g.pointerType,
          [g.pressureMin, g.pressureMax].filter((value): value is number => typeof value === 'number'),
          Date.now(),
          { tiltObserved: g.tiltObserved },
        ));
      }
      if (g.pointerType === 'pen') onPressureCapability(hasVariablePressure(g) ? 'available' : 'undetected');
      if (d && (d.type === 'pen' || d.type === 'highlight')) {
        const completed = finalizeDrawingStroke(d, g, scale, penSettings, strokeProfile);
        const anchors = fitStrokeToCurve(completed.points, g.curveMode ?? 'freehand');
        if (anchors.length >= 2) {
          const pressureFactor = smartShapePressureWidth(1, completed.widths, hasVariablePressure(g));
          const curve: CurveObj = {
            id: completed.id, type: 'curve', ...(g.curveStyle ?? shapeStyleFor('curve')),
            color: completed.color, width: completed.width * pressureFactor,
            opacity: completed.opacity, anchors, mode: g.curveMode ?? 'freehand',
          };
          commitObjects([...objectsRef.current, curve]);
          onSelect([curve.id]);
          onToolChange('select');
        }
      }
    } else if (g.kind === 'pen' || g.kind === 'pencil' || g.kind === 'highlight') {
      const d = draftRef.current;
      draftRef.current = null;
      setDraft(null);
      if (g.pointerType) {
        const pressureReport = pressureReportForInput(
          g.pointerType,
          [g.pressureMin, g.pressureMax].filter((value): value is number => typeof value === 'number'),
          Date.now(),
          { tiltObserved: g.tiltObserved },
        );
        onPressureReport(pressureReport);
      }
      if (g.pointerType === 'pen') {
        onPressureCapability(hasVariablePressure(g) ? 'available' : 'undetected');
      }
      if (d && (d.type === 'pen' || d.type === 'highlight')) {
        const completed = finalizeDrawingStroke(d, g, scale, penSettings, strokeProfile);
        if (heldShapePreview?.stroke.id === completed.id) {
          commitRecognizedShape(heldShapePreview.stroke, heldShapePreview.shape, heldShapePreview.pressureWidthFactor, strokeProfile);
        } else commitObjects([...objectsRef.current, completed]);
      }
    } else if (g.kind === 'angle-first') {
      const d = draftRef.current;
      draftRef.current = null;
      setDraft(null);
      if (d && d.type === 'line' && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) > 2 / scale) {
         setAngleConstruction({
           vertex: { x: d.x1, y: d.y1 }, firstEnd: { x: d.x2, y: d.y2 },
           color: d.color, width: d.width, opacity: d.opacity ?? activeShapeOpacity,
           lineStyle: d.lineStyle ?? 'solid', strokeOpacity: d.strokeOpacity ?? 1,
         });
      }
    } else if (g.kind === 'angle-second') {
      const d = draftRef.current;
      draftRef.current = null;
      setDraft(null);
      const construction = angleConstructionRef.current;
      if (construction && d && d.type === 'line' && Math.hypot(d.x2 - construction.vertex.x, d.y2 - construction.vertex.y) > 2 / scale) {
        const angle: AnnObj = {
          id: uid(), type: 'angle', ...construction,
          vertex: construction.vertex, firstEnd: construction.firstEnd, secondEnd: { x: d.x2, y: d.y2 },
          showMeasurement: true,
        };
        commitObjects([...objectsRef.current, angle]);
        onSelect([angle.id]);
        onToolChange('select');
        setAngleConstruction(null);
      }
    } else if (g.kind === 'curved-arrow') {
      const d = draftRef.current;
      draftRef.current = null;
      setDraft(null);
      if (d?.type === 'polyline' && d.points.length >= 6) {
        const pointCount = Math.floor(d.points.length / 2);
        const maxPoints = 14;
        const points = pointCount <= maxPoints
          ? d.points
          : Array.from({ length: maxPoints }, (_, index) => {
            const sourceIndex = Math.round(index * (pointCount - 1) / (maxPoints - 1));
            return [d.points[sourceIndex * 2]!, d.points[sourceIndex * 2 + 1]!];
          }).flat();
        const arrow = { ...d, points };
        commitObjects([...objectsRef.current, arrow]);
        onSelect([arrow.id]);
        onToolChange('select');
      }
    } else if (g.kind === 'triangle') {
      const d = draftRef.current;
      draftRef.current = null;
      setDraft(null);
      if (d?.type === 'triangle' && d.points.length >= 6 && Math.abs((d.points[2]! - d.points[0]!) * (d.points[5]! - d.points[1]!)) > 4) {
        commitObjects([...objectsRef.current, d]);
        onSelect([d.id]);
        onToolChange('select');
      }
    } else if (isParametricShape(g.kind)) {
      const d = draftRef.current;
      draftRef.current = null;
      setDraft(null);
      if (d?.type === 'polyline' && d.points.length >= 4 && bbox(d).w * bbox(d).h > 4 / (scale * scale)) {
        commitObjects([...objectsRef.current, d]);
        onSelect([d.id]);
        onToolChange('select');
      }
    } else if (g.kind === 'polygon-point') {
      // Keep the polygon draft active until the user closes or finishes it.
    } else if (['line', 'arrow', 'rect', 'ellipse', 'circle'].includes(g.kind)) {
      const d = draftRef.current;
      draftRef.current = null;
      setDraft(null);
      if (d && 'x2' in d && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) > 2 / scale) {
        commitObjects([...objectsRef.current, d]);
        onSelect([d.id]);
        onToolChange('select');
      }
    } else if (g.kind === 'eraser') {
      const ids = erasingRef.current;
      erasingRef.current = new Set();
      setErasing(new Set());
      if (eraserMode === 'area') {
        areaErasePathRef.current = [];
        const finalObjects = erasePreviewRef.current;
        resetErasePreview();
        if (finalObjects && finalObjects !== objectsRef.current) commitObjects(finalObjects);
      } else if (ids.size) commitObjects(objectsRef.current.filter((o) => !ids.has(o.id)));
    } else if (g.kind === 'resize' || g.kind === 'geometry-handle' || g.kind === 'geometry-rotate' || g.kind === 'geometry-3d-rotate') {
      const preview = resizePreview;
      setResizePreview(null);
      if (preview) commitObjects(objectsRef.current.map((object) => object.id === preview.id ? preview : object));
    } else if (g.kind === 'move') {
      const finalPoint = toPage(e);
      const d = { dx: finalPoint.x - g.sx, dy: finalPoint.y - g.sy };
      setDrag(null);
      if (g.moved && (d.dx || d.dy)) {
        const movedObjects = objectsRef.current
          .filter((object) => selSet.has(object.id))
          .map((object) => translate(object, d.dx, d.dy));
        const movedAcrossPages = onMoveSelectionAcrossPages?.({
          sourcePage: pageNumber,
          objects: movedObjects,
          sourceAnchor: finalPoint,
          clientX: e.clientX,
          clientY: e.clientY,
        }) ?? false;
        if (!movedAcrossPages) {
          const movedIds = new Set(movedObjects.map((object) => object.id));
          commitObjects(objectsRef.current.map((object) =>
            movedIds.has(object.id) ? translate(object, d.dx, d.dy) : object,
          ));
        }
      }
    } else if (g.kind === 'lasso') {
      const poly = lasso ?? [];
      setLasso(null);
      if (!g.moved) {
        const hit = topHit(g.sx, g.sy);
        if (hit) selectHit(hit, e.shiftKey);
        else if (!(persistentSelectionMode && g.additive)) {
          if (persistentSelectionMode) onSelect([]);
          else clearSelectionAndReturnToInkTool(hit);
        }
      } else {
        const lassoIds = lassoSelect(objects.filter((object) => !object.hidden), poly);
        onSelect(g.additive ? [...new Set([...selected, ...lassoIds])] : lassoIds);
      }
    }
  };

  const cancelPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    stopSelectionAutoScroll();
    scrollSelectionPointers.current.delete(e.pointerId);
    if (activePointer.current?.id !== e.pointerId) return;
    clearActiveShapeHoldTimer();
    cancelScheduledDraftRender();
    recognizedShapePreview.current = null;
    activePointer.current = null;
    releaseInkRenderHold();
    if (gesture.current?.kind === 'angle-second') setAngleConstruction(null);
    gesture.current = null;
    draftRef.current = null;
    erasingRef.current = new Set();
    areaErasePathRef.current = [];
    resetErasePreview();
    setDraft(null);
    setErasing(new Set());
    setLasso(null);
    setDrag(null);
    setResizePreview(null);
  };

  useEffect(() => {
    if (!windowsDesktopInput) return;
    const resetInterruptedPointer = () => {
      const active = activePointer.current;
      if (!active) return;
      clearActiveShapeHoldTimer();
      recognizedShapePreview.current = null;
      const currentGesture = gesture.current;
    if (currentGesture?.kind === 'polygon-point') polygonPoints.current = [];
      const currentDraft = draftRef.current;
      if (currentGesture && currentDraft) {
        onPressureReport(pressureReportForInput(
          currentGesture.pointerType,
          [currentGesture.pressureMin, currentGesture.pressureMax].filter((value): value is number => typeof value === 'number'),
          Date.now(),
          { tiltObserved: currentGesture.tiltObserved },
        ));
        if (currentGesture.pointerType === 'pen') {
          onPressureCapability(hasVariablePressure(currentGesture) ? 'available' : 'undetected');
        }
        if (currentDraft.type === 'pen' || currentDraft.type === 'highlight') {
          commitObjects([...objectsRef.current, finalizeDrawingStroke(
            currentDraft, currentGesture, scale, penSettings,
            currentGesture.drawingProfileSnapshot ?? drawingProfile,
          )]);
        } else if (currentDraft.type === 'polyline' && currentDraft.arrowHead && currentDraft.points.length >= 6) {
          commitObjects([...objectsRef.current, currentDraft]);
        } else if ('x2' in currentDraft && Math.hypot(currentDraft.x2 - currentDraft.x1, currentDraft.y2 - currentDraft.y1) > 2 / scale) {
          commitObjects([...objectsRef.current, currentDraft]);
        }
      }
      try {
        if (svgRef.current?.hasPointerCapture(active.id)) svgRef.current.releasePointerCapture(active.id);
      } catch { /* The browser may already have released the capture. */ }
      activePointer.current = null;
      releaseInkRenderHold();
      gesture.current = null;
      draftRef.current = null;
      erasingRef.current = new Set();
      areaErasePathRef.current = [];
      setDraft(null);
      setErasing(new Set());
      setLasso(null);
      setDrag(null);
      setResizePreview(null);
      setEraserCursor(null);
    };
    window.addEventListener('aew:windows-input-reset', resetInterruptedPointer);
    return () => window.removeEventListener('aew:windows-input-reset', resetInterruptedPointer);
  }, [windowsDesktopInput, scale, penSettings, drawingProfile, onPressureCapability, onPressureReport]);

  // If the layer unmounts mid-gesture (scrolled away, layer switch, document change)
  // commit the in-flight stroke/shape/text so nothing is lost or written elsewhere.
  const latest = useRef({ objects, onCommit, scale, commitText, penSettings, drawingProfile, onPressureCapability, onPressureReport });
  latest.current = { objects, onCommit, scale, commitText, penSettings, drawingProfile, onPressureCapability, onPressureReport };
  useEffect(() => () => {
    clearRestoreTimer();
    clearActiveShapeHoldTimer();
    if (draftRenderFrame.current !== null) cancelAnimationFrame(draftRenderFrame.current);
    draftRenderFrame.current = null;
    pendingDraftRender.current = undefined;
    recognizedShapePreview.current = null;
    releaseInkRenderHold();
    const { objects: objs, onCommit: commitFn, scale: sc, commitText: ct, penSettings: settings, drawingProfile: profile, onPressureCapability: reportPressure, onPressureReport: reportInput } = latest.current;
    const d = draftRef.current;
    if (d && gesture.current) {
      const currentGesture = gesture.current;
      reportInput(pressureReportForInput(
        currentGesture.pointerType,
        [currentGesture.pressureMin, currentGesture.pressureMax].filter((value): value is number => typeof value === 'number'),
        Date.now(),
        { tiltObserved: currentGesture.tiltObserved },
      ));
      if (currentGesture.pointerType === 'pen') {
        reportPressure(hasVariablePressure(currentGesture) ? 'available' : 'undetected');
      }
      if (d.type === 'pen' || d.type === 'highlight') {
        commitFn([...objs, finalizeDrawingStroke(
          d, currentGesture, sc, settings, currentGesture.drawingProfileSnapshot ?? profile,
        )]);
      }
      else if (d.type === 'polyline' && d.arrowHead && d.points.length >= 6) commitFn([...objs, d]);
      else if ('x2' in d && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) > 2 / sc) commitFn([...objs, d]);
    } else if (erasingRef.current.size) {
      commitFn(objs.filter((o) => !erasingRef.current.has(o.id)));
    } else if (editingRef.current) ct(editingRef.current);
    draftRef.current = null;
    gesture.current = null;
    activePointer.current = null;
  }, []);

  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (tool === 'polygon' && interactive && polygonPoints.current.length >= 6) {
      e.preventDefault();
      finishPolygon();
      return;
    }
    if (tool !== 'select' || !interactive) return;
    const p = toPage(e);
    const hit = topHit(p.x, p.y);
    if (hit && hit.type === 'text') {
      onSelect([]);
      setEditing({ id: hit.id, x: hit.x, y: hit.y, value: hit.text, isNew: false, color: normalizeStoredColor(hit.color), size: hit.size });
    }
  };

  const editingId = editing?.id;
  const staticOrdered = useMemo(() => {
    const visibleStatic = (erasePreview ?? objects)
      .filter((o) => !erasing.has(o.id) && o.id !== editingId)
      .map((o) => resizePreview?.id === o.id ? resizePreview : o);
    return { visibleStatic, ordered: orderAnnotationsByInkLayer(visibleStatic, highlightBehindInk) };
  }, [objects, erasePreview, erasing, editingId, resizePreview, highlightBehindInk]);
  const visible = staticOrdered.visibleStatic;
  // A pen stroke in progress always lands after the ordered static list, so the
  // static ordering is reused while drawing. Other drafts keep the full ordering.
  const liveStrokeActive = draft?.type === 'pen' && liveStrokeId === draft.id && canUseLiveStroke(draft);
  // While live-painting, the stale draft stays in the list as the live group's placeholder,
  // so the stroke keeps the exact z-order it has in the normal render (and after pen-up).
  const renderObjects = !draft
    ? staticOrdered.ordered
    : draft.type === 'pen' && !draft.hidden
      ? [...staticOrdered.ordered.filter((o) => !(o.type === 'image' && o.placement === 'front')), draft,
        ...staticOrdered.ordered.filter((o) => o.type === 'image' && o.placement === 'front')]
      : orderAnnotationsByInkLayer([...visible, draft], highlightBehindInk);
  const activeSelectionBox = resizePreview
    ? unionBox(objects.map((object) => object.id === resizePreview.id ? resizePreview : object).filter((object) => selSet.has(object.id)))
    : selBox;
  const displaySelectedTeacher = resizePreview && resizePreview.id === selectedTeacher?.id ? resizePreview : selectedTeacher;
  const displaySelectedTeacherBox = teacherResizeBox(displaySelectedTeacher);
  const displaySelectedGeometry = isEditableGeometry(displaySelectedTeacher) ? displaySelectedTeacher : null;
  const [shapePanelOpen, setShapePanelOpen] = useState(false);
  const displaySelectedGeometryId = displaySelectedGeometry?.id ?? null;
  useEffect(() => { setShapePanelOpen(false); }, [displaySelectedGeometryId]);
  useEffect(() => {
    if (!shapePanelOpen) return undefined;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.('[data-testid="geometry-properties"], [data-testid="button-shape-properties-more"]')) return;
      setShapePanelOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [shapePanelOpen]);
  const selectedPolylineAngle = displaySelectedGeometry?.type === 'polyline' ? angleFromPolyline(displaySelectedGeometry) : null;
  const rotationHandlePoint = displaySelectedGeometry ? geometryRotationHandle(displaySelectedGeometry, scale) : null;
  const teacherToolbarBox = displaySelectedTeacher ? bbox(displaySelectedTeacher) : null;
  const teacherToolbarPosition = (() => {
    if (!teacherToolbarBox) return undefined;
    const sx = scaleX ?? scale;
    const sy = scaleY ?? scale;
    const pageWidth = pageW * sx;
    const pageHeight = pageH * sy;
    if (selectedTeacher?.type !== 'image') {
      return {
        left: Math.max(0, teacherToolbarBox.x * sx),
        top: Math.max(0, teacherToolbarBox.y * sy - 38),
      };
    }
    const toolbarHeight = imageCropPanelOpen ? 196 : 48;
    return {
      ...positionImageToolbar({
        box: {
          x: teacherToolbarBox.x * sx,
          y: teacherToolbarBox.y * sy,
          w: teacherToolbarBox.w * sx,
          h: teacherToolbarBox.h * sy,
        },
        pageWidth,
        pageHeight,
        toolbarWidth: showImageToolbarLabels ? 480 : 340,
        toolbarHeight,
      }),
    };
  })();
  const angleSecondRayDraft = angleConstruction && draft?.type === 'line' && gesture.current?.kind === 'angle-second'
    ? { vertex: angleConstruction.vertex, firstEnd: angleConstruction.firstEnd, secondEnd: { x: draft.x2, y: draft.y2 } }
    : null;
  const anglePreviewMetrics = angleSecondRayDraft && angleConstruction
    ? angleMetrics({
      id: 'angle-preview', type: 'angle', color: angleConstruction.color, width: angleConstruction.width,
      opacity: angleConstruction.opacity, lineStyle: angleConstruction.lineStyle, strokeOpacity: angleConstruction.strokeOpacity,
      ...angleSecondRayDraft,
    } satisfies AngleObj)
    : null;
  const cursor = !interactive && !androidAutoInputRouting ? 'grab' : tool === 'select' ? 'default' : tool === 'text' ? 'text' : tool === 'eraser' ? 'cell' : 'crosshair';

  return (
    <div className={androidAutoInputRouting ? 'absolute inset-0 z-[4]' : 'absolute inset-0'}>
      <svg
        ref={svgRef}
        data-annotation-key={annotationKey}
        data-testid="annotation-surface"
        data-interactive={interactive || androidAutoInputRouting ? 'true' : 'false'}
        data-tool={tool}
        className={inkFrame.extended ? 'absolute top-0 h-full touch-none select-none' : 'absolute inset-0 w-full h-full touch-none select-none'}
        tabIndex={tool === 'polygon' ? 0 : undefined}
        style={{ cursor, pointerEvents: 'all', ...(inkFrame.style ?? {}) }}
        viewBox={inkFrame.viewBox}
        preserveAspectRatio="none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={cancelPointer}
        onLostPointerCapture={cancelPointer}
        onPointerLeave={() => { if (!activePointer.current) setEraserCursor(null); }}
        onDoubleClick={onDoubleClick}
        onKeyDown={(event) => {
          if (tool === 'polygon' && event.key === 'Enter' && polygonPoints.current.length >= 6) { event.preventDefault(); finishPolygon(); }
          if (tool === 'polygon' && event.key === 'Escape') { event.preventDefault(); polygonPoints.current = []; draftRef.current = null; setDraft(null); }
        }}
      >
        {renderObjects.map((o) => (
          <g
            key={o.id}
            data-annotation-object-id={o.id}
            data-ink-dark={o.type === 'pen' && isDarkInkColor(normalizeStoredColor(o.color)) ? 'true' : undefined}
            transform={drag && selSet.has(o.id) ? `translate(${drag.dx} ${drag.dy})` : undefined}
          >
            {liveStrokeActive && draft && o.id === draft.id
              ? <g ref={liveGroupRef} data-testid="live-stroke-layer" pointerEvents="none" />
              : <AnnShape o={scaleInkStrokeForZoom(o, scale)} onExamChoice={onExamChoice} showTeacherControls />}
          </g>
        ))}
        {angleConstruction && (
          <line data-testid="angle-first-ray-preview" opacity={angleConstruction.opacity * angleConstruction.strokeOpacity} x1={angleConstruction.vertex.x} y1={angleConstruction.vertex.y}
            x2={angleConstruction.firstEnd.x} y2={angleConstruction.firstEnd.y}
            stroke={angleConstruction.color} strokeWidth={angleConstruction.width}
            strokeDasharray={angleConstruction.lineStyle === 'dotted' ? `0 ${Math.max(2, angleConstruction.width * 2.2) / scale}`
              : angleConstruction.lineStyle === 'dashed' ? `${angleConstruction.width * 3 / scale} ${angleConstruction.width * 2 / scale}` : undefined}
            strokeLinecap={angleConstruction.lineStyle === 'dotted' ? 'round' : undefined} pointerEvents="none" />
        )}
        {anglePreviewMetrics && angleConstruction && (
          <g opacity={angleConstruction.opacity} transform={`translate(${anglePreviewMetrics.labelPoint.x} ${anglePreviewMetrics.labelPoint.y})`} pointerEvents="none">
            <text data-testid="angle-live-measurement" x="0" y="0" textAnchor="middle" dominantBaseline="middle"
              fill={angleConstruction.color} fontSize={Math.max(7, anglePreviewMetrics.label.fontSize * 0.78)}
              fontWeight="500">{anglePreviewMetrics.label.text}</text>
          </g>
        )}
        {objects.filter((o) => erasing.has(o.id)).map((o) => <g key={o.id} opacity={0.18}><AnnShape o={o} /></g>)}
        {(interactive || androidAutoInputRouting) && tool === 'eraser' && eraserCursor && (
          <ellipse data-testid="eraser-cursor" cx={eraserCursor.x} cy={eraserCursor.y}
            rx={eraserCursor.radius / eraserScaleX} ry={eraserCursor.radius / eraserScaleY}
            fill="rgba(15, 110, 115, 0.10)" stroke="#0f6e73" strokeWidth={1.25 / Math.max(scale, 0.5)}
            strokeDasharray={`${3 / Math.max(scale, 0.5)} ${2 / Math.max(scale, 0.5)}`} pointerEvents="none" />
        )}
        {activeSelectionBox && tool === 'select' && (
          <g transform={drag ? `translate(${drag.dx} ${drag.dy})` : undefined} pointerEvents="none">
            {objects.filter((o) => !o.hidden && selSet.has(o.id)).map((o) => {
              const b = bbox(o);
              return <rect key={o.id} x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#0f6e73" strokeOpacity={0.35} strokeWidth={1 / scale} />;
            })}
            <rect x={activeSelectionBox.x - 4 / scale} y={activeSelectionBox.y - 4 / scale} width={activeSelectionBox.w + 8 / scale} height={activeSelectionBox.h + 8 / scale} fill="hsl(184 64% 33% / 0.05)" stroke="#c9a03f" strokeWidth={1.5 / scale} strokeDasharray={`${5 / scale} ${4 / scale}`} rx={3 / scale} />
            {displaySelectedTeacherBox && (displaySelectedTeacher?.type === 'image' || displaySelectedTeacher?.type === 'solution-cover')
              ? Object.entries(resizeHandlePositions(displaySelectedTeacherBox)).map(([name, point]) => (
                <rect key={name} x={point.x - 4 / scale} y={point.y - 4 / scale} width={8 / scale} height={8 / scale} rx={1.5 / scale}
                  fill="#fff" stroke="#0f6e73" strokeWidth={1.5 / scale} />
              ))
              : null}
            {selectedPolylineAngle && displaySelectedGeometry?.type === 'polyline' && (
              <AngleMeasurement
                angle={selectedPolylineAngle}
                color={displaySelectedGeometry.color}
                strokeOpacity={normalizeShapeOpacity(displaySelectedGeometry.opacity) * (displaySelectedGeometry.strokeOpacity ?? 1)}
                showArc={false}
                showRightAngleMarker
              />
            )}
            {displaySelectedGeometry && (
              <g data-testid="geometry-edit-handles" pointerEvents={displaySelectedGeometry.type === 'curve' ? 'auto' : 'none'}>
                {displaySelectedGeometry.type === 'curve' && <>
                  <path data-testid="curve-add-point-hit-area" data-annotation-object-id={displaySelectedGeometry.id}
                    d={curvePath(displaySelectedGeometry.anchors)} fill="none" stroke="transparent"
                    strokeWidth={18 / scale} pointerEvents="stroke"
                    onDoubleClick={(event) => {
                      event.stopPropagation();
                      const target = toPage(event);
                      const anchors = insertCurveAnchorAtPoint(displaySelectedGeometry.anchors, target);
                      if (anchors.length !== displaySelectedGeometry.anchors.length) {
                        commitObjects(objectsRef.current.map((object) => object.id === displaySelectedGeometry.id
                          ? { ...displaySelectedGeometry, anchors } : object));
                      }
                    }} />
                  {displaySelectedGeometry.anchors.map((anchor, index) => <g key={`curve-guides-${index}`}>
                    <line x1={anchor.x} y1={anchor.y} x2={anchor.handleIn.x} y2={anchor.handleIn.y}
                      stroke="#0f6e73" strokeOpacity={0.45} strokeWidth={1 / scale} />
                    <line x1={anchor.x} y1={anchor.y} x2={anchor.handleOut.x} y2={anchor.handleOut.y}
                      stroke="#0f6e73" strokeOpacity={0.45} strokeWidth={1 / scale} />
                  </g>)}
                </>}
                {geometryHandlePositions(displaySelectedGeometry).map((handle) => (
                  handle.kind === 'resize'
                    ? <rect key={handle.id} data-geometry-handle={handle.id} x={handle.x - 6 / scale} y={handle.y - 6 / scale}
                      width={12 / scale} height={12 / scale} rx={2 / scale} fill="#fff" stroke="#0f6e73" strokeWidth={1.5 / scale} />
                    : <circle key={handle.id} data-geometry-handle={handle.id} cx={handle.x} cy={handle.y}
                      r={(handle.kind === 'control' ? 5 : 7) / scale}
                      fill={handle.kind === 'vertex' ? '#f7ca63' : handle.kind === 'control' ? '#d9f1ed' : '#fff'}
                      stroke="#0f6e73" strokeWidth={1.75 / scale}
                      onDoubleClick={displaySelectedGeometry.type === 'curve' && handle.id.startsWith('curve-anchor-')
                        ? (event) => {
                          event.stopPropagation();
                          const index = Number(handle.id.slice('curve-anchor-'.length));
                          const anchors = removeCurveAnchor(displaySelectedGeometry.anchors, index);
                          if (anchors.length !== displaySelectedGeometry.anchors.length) {
                            commitObjects(objectsRef.current.map((object) => object.id === displaySelectedGeometry.id
                              ? { ...displaySelectedGeometry, anchors } : object));
                          }
                        }
                        : undefined} />
                ))}
                {rotationHandlePoint && (() => {
                  const box = bbox(displaySelectedGeometry);
                  const anchorY = box.y;
                  return <>
                    <line x1={box.x + box.w / 2} y1={anchorY} x2={rotationHandlePoint.x} y2={rotationHandlePoint.y}
                      stroke="#0f6e73" strokeOpacity={0.7} strokeWidth={1.2 / scale} />
                    <circle data-testid={displaySelectedGeometry.type === 'polyline' && displaySelectedGeometry.crystal
                      ? 'geometry-3d-rotation-handle' : 'geometry-rotation-handle'}
                      cx={rotationHandlePoint.x} cy={rotationHandlePoint.y}
                      r={8 / scale} fill="#fff" stroke="#0f6e73" strokeWidth={1.75 / scale} />
                    <text x={rotationHandlePoint.x} y={rotationHandlePoint.y + 3 / scale} textAnchor="middle"
                      fontSize={9 / scale} fontWeight="700" fill="#0f6e73" pointerEvents="none">
                      {displaySelectedGeometry.type === 'polyline' && displaySelectedGeometry.crystal ? '3D' : '↻'}
                    </text>
                  </>;
                })()}
                {gesture.current?.kind === 'geometry-3d-rotate' && displaySelectedGeometry?.type === 'polyline'
                  && displaySelectedGeometry.crystal && rotationHandlePoint && (
                    <g data-testid="geometry-3d-rotation-readout" pointerEvents="none">
                      <rect x={rotationHandlePoint.x - 45 / scale} y={rotationHandlePoint.y - 36 / scale}
                        width={90 / scale} height={22 / scale} rx={10 / scale} fill="#202124" />
                      <text x={rotationHandlePoint.x} y={rotationHandlePoint.y - 25 / scale} textAnchor="middle"
                        dominantBaseline="middle" fontSize={10 / scale} fontWeight="700" fill="#fff">
                        X {displaySelectedGeometry.crystal.rotationX.toFixed(0)}° · Y {displaySelectedGeometry.crystal.rotationY.toFixed(0)}°
                      </text>
                    </g>
                  )}
                {gesture.current?.kind === 'geometry-rotate' && rotationHandlePoint && 'x1' in displaySelectedGeometry
                  && (displaySelectedGeometry.type === 'rect' || displaySelectedGeometry.type === 'ellipse') && (
                    <g data-testid="geometry-rotation-readout" pointerEvents="none">
                      <rect x={rotationHandlePoint.x - 31 / scale} y={rotationHandlePoint.y - 34 / scale}
                        width={62 / scale} height={21 / scale} rx={10 / scale} fill="#202124" />
                      <text x={rotationHandlePoint.x} y={rotationHandlePoint.y - 20 / scale} textAnchor="middle"
                        dominantBaseline="middle" fontSize={12 / scale} fontWeight="700" fill="#fff">
                        {(displaySelectedGeometry.rotation ?? 0).toFixed(1)}°
                      </text>
                    </g>
                  )}
              </g>
            )}
          </g>
        )}
        {lasso && lasso.length > 2 && (
          <polygon points={lasso.join(' ')} fill="hsl(41 55% 57% / 0.08)" stroke="#c9a03f" strokeWidth={1.2 / scale} strokeDasharray={`${4 / scale} ${3 / scale}`} />
        )}
      </svg>

      <div className="pointer-events-none absolute inset-0">
        {objects.filter((object): object is SolutionCoverObj => object.type === 'solution-cover').filter((cover) => !(cover as AnnObj).hidden).map((cover) => (
          <SolutionCoverRevealControl
            key={cover.id}
            cover={cover}
            pageW={pageW}
            pageH={pageH}
            scaleX={scaleX ?? scale}
            scaleY={scaleY ?? scale}
            toPage={(clientX, clientY) => toPage({ clientX, clientY })}
            onProgressChange={updateSolutionCoverProgress}
            onToggle={toggleSolutionCover}
          />
        ))}
      </div>

      {tool === 'select' && selectedObjects.length > 0 && selBox && selectedTeacher?.type !== 'image' && (
        <div data-testid="selected-annotation-clipboard" dir="rtl"
          className="absolute z-30 flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-card/95 p-1 text-foreground shadow-lg backdrop-blur"
          style={{
            left: Math.max(4, Math.min(pageW * (scaleX ?? scale) - 112, selBox.x * (scaleX ?? scale))),
            top: Math.max(4, selBox.y * (scaleY ?? scale) - 40),
          }}
          onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" data-testid="button-copy-selected-annotations"
            onClick={() => onCopySelection(pageNumber, selectedObjects.map((object) => object.id))}
            aria-label="نسخ" title="نسخ"
            className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md px-2 hover:bg-secondary">
            <Copy className="size-4" />
          </button>
          {isCurrentPage && canPasteSelection && (
            <button type="button" data-testid="button-paste-annotations"
              onClick={() => onPasteSelection(pageNumber)}
              aria-label="لصق" title="لصق"
              className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md px-2 hover:bg-secondary">
              <ClipboardPaste className="size-4" />
            </button>
          )}
          <button type="button" data-testid="button-duplicate-selected-annotations" onClick={duplicateSelected}
            aria-label="تكرار" title="تكرار"
            className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md px-2 hover:bg-secondary">
            <CopyPlus className="size-4" />
          </button>
          <button type="button" data-testid="button-delete-selected-annotations" onClick={deleteSelectedDiagramObjects}
            aria-label="حذف" title="حذف"
            className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md px-2 text-destructive hover:bg-destructive/10">
            <Trash2 className="size-4" />
          </button>
          {displaySelectedGeometry && (
            <button type="button" data-testid="button-shape-properties-more" aria-label="خصائص الشكل" title="خصائص الشكل"
              aria-expanded={shapePanelOpen} onClick={() => setShapePanelOpen((open) => !open)}
              className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md px-2 hover:bg-secondary">
              <MoreHorizontal className="size-4" />
            </button>
          )}
          {selectedTeacher?.type === 'curve' && <span data-testid="curve-edit-help" className="max-w-52 px-2 text-[9px] leading-4 text-muted-foreground">
            دبل كليك على الخط لإضافة نقطة، وعلى نقطة داخلية لحذفها.
          </span>}
        </div>
      )}
      {isCurrentPage && canPasteSelection && !(tool === 'select' && selectedObjects.length > 0) && (
        <button type="button" data-testid="button-paste-annotations"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onPasteSelection(pageNumber)}
          className="absolute start-2 bottom-12 z-30 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border/80 bg-card/95 px-3 text-xs text-foreground shadow-lg backdrop-blur hover:bg-secondary">
          <ClipboardPaste className="size-4" />لصق
        </button>
      )}

      {scientificDiagramEditor && (
        <section data-testid="scientific-diagram-editor-panel" dir="rtl"
          className="absolute end-2 top-2 z-30 max-w-[min(94%,360px)] rounded-xl border border-border/80 bg-card/95 p-2 text-foreground shadow-lg backdrop-blur"
          onPointerDown={(event) => event.stopPropagation()}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <strong className="inline-flex items-center gap-1.5 text-xs"><Layers className="size-4" />طبقات الرسم العلمي</strong>
            <span className="text-[10px] text-muted-foreground">{scientificDiagramEditor === 'vector' ? 'عناصر متجهة' : 'صورة قابلة للتعليق'}</span>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {([
              ['drawing', 'الرسم الأساسي'],
              ['labels', 'التسميات'],
              ['arrows', 'الأسهم'],
              ['explanations', 'الشرح والإضافات'],
            ] as const).map(([layer, label]) => {
              const count = objects.filter((object) => (object.diagramLayer ?? 'explanations') === layer).length;
              const visible = diagramLayerVisible(layer);
              return <button key={layer} type="button" data-testid={`button-diagram-layer-${layer}`} aria-pressed={visible}
                onClick={() => setDiagramLayerVisible(layer, !visible)}
                className="flex min-h-9 items-center justify-between gap-2 rounded-lg border border-border/80 px-2 text-[11px] hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span>{label} <span className="text-muted-foreground">({count})</span></span>
                {visible ? <Eye className="size-4 shrink-0 text-primary" /> : <EyeOff className="size-4 shrink-0 text-muted-foreground" />}
              </button>;
            })}
          </div>
          {tool === 'select' && selectedObjects.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-1 border-t border-border/70 pt-1">
              <span className="me-auto text-[10px] text-muted-foreground">محدد: {selectedObjects.length}</span>
              {selectedObjects.length > 1 && <button type="button" data-testid="button-diagram-group"
                onClick={groupSelected} className="min-h-8 rounded-md border px-2 text-[11px] hover:bg-secondary">تجميع</button>}
              {selectedObjects.some((object) => object.groupId) && <button type="button" data-testid="button-diagram-ungroup"
                onClick={ungroupSelected} className="inline-flex min-h-8 items-center gap-1 rounded-md border px-2 text-[11px] hover:bg-secondary"><Ungroup className="size-3.5" />فك</button>}
              <button type="button" data-testid="button-diagram-duplicate" onClick={duplicateSelected}
                className="min-h-8 rounded-md border px-2 text-[11px] hover:bg-secondary">تكرار</button>
              <button type="button" data-testid="button-diagram-delete" onClick={deleteSelectedDiagramObjects}
                className="inline-flex min-h-8 items-center gap-1 rounded-md border border-destructive/30 px-2 text-[11px] text-destructive hover:bg-destructive/10"><Trash2 className="size-3.5" />حذف</button>
            </div>
          )}
          <div className="mt-1 flex flex-wrap gap-1 border-t border-border/70 pt-1">
            <button type="button" data-testid="button-diagram-export-copy" onClick={onExportScientificDiagram}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground hover:opacity-90">
              <Download className="size-4" />حفظ نسخة مشروحة
            </button>
            <button type="button" data-testid="button-diagram-restore-original" onClick={onRestoreScientificDiagram}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] hover:bg-secondary">
              <RotateCcw className="size-4" />استعادة الأصل
            </button>
          </div>
        </section>
      )}

      {tool === 'select' && displaySelectedGeometry && shapePanelOpen && (
        <GeometryPropertiesPanel
          key={displaySelectedGeometry.id}
          object={displaySelectedGeometry}
          onPreview={setResizePreview}
          onCancel={() => setResizePreview(null)}
          position={{
            left: Math.max(4, Math.min(pageW * (scaleX ?? scale) - 420, selBox!.x * (scaleX ?? scale))),
            top: Math.max(4, Math.min(pageH * (scaleY ?? scale) - 180, selBox!.y * (scaleY ?? scale) + selBox!.h * (scaleY ?? scale) + 8)),
          }}
          onSetDefault={onSetShapeDefault}
          onApply={(updated) => {
            setResizePreview(null);
            commitObjects(objectsRef.current.map((object) => object.id === updated.id ? updated : object));
          }}
        />
      )}
      {tool === 'select' && selectedEditableGeometries.length > 1 && selBox && (
        <MultiGeometryPropertiesPanel
          key={selectedEditableGeometries.map((object) => object.id).join(':')}
          objects={selectedEditableGeometries}
          position={{
            left: Math.max(4, Math.min(pageW * (scaleX ?? scale) - 390, selBox.x * (scaleX ?? scale))),
            top: Math.max(4, Math.min(pageH * (scaleY ?? scale) - 210, selBox.y * (scaleY ?? scale) + selBox.h * (scaleY ?? scale) + 8)),
          }}
          onApply={applySelectedGeometryStyle}
        />
      )}
      {tool === 'polygon' && polygonPoints.current.length > 0 && (
        <div data-testid="polygon-drawing-controls" dir="rtl" className="absolute z-20 start-2 bottom-2 flex items-center gap-2 rounded-lg border bg-card/95 p-2 shadow-lg"
          onPointerDown={(event) => event.stopPropagation()}>
          <span className="text-xs">أضف الرؤوس، ثم أنهِ المضلع</span>
          <button type="button" className="rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground" onClick={finishPolygon}>إنهاء</button>
          <button type="button" className="rounded-md border px-3 py-1.5 text-xs" onClick={() => { polygonPoints.current = []; draftRef.current = null; setDraft(null); }}>إلغاء</button>
        </div>
      )}
      {angleConstruction && tool === 'angle' && (
        <div data-testid="angle-drawing-hint" role="status" dir="rtl"
          className="absolute start-2 top-2 z-20 flex items-center gap-2 rounded-xl border border-[hsl(var(--gold)/.6)] bg-card/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
          <span>اسحب الضلع الثاني من الرأس؛ اضغط Shift لمحاذاة الزوايا كل 15°.</span>
          <button type="button" data-testid="button-cancel-angle" onPointerDown={(event) => event.stopPropagation()}
            onClick={() => { setAngleConstruction(null); draftRef.current = null; setDraft(null); }}
            className="rounded-md px-2 py-1 text-destructive hover:bg-destructive/10">إلغاء</button>
        </div>
      )}

      {selectedTeacher && teacherToolbarBox && (
        <div data-testid="teacher-object-controls" dir="rtl" className="absolute z-30 flex max-w-[min(96%,480px)] flex-wrap items-center gap-1 rounded-xl border border-border/80 bg-card/95 p-1 shadow-lg backdrop-blur"
          style={teacherToolbarPosition}
          onPointerDown={(event) => event.stopPropagation()}>
          {selectedTeacher.type === 'image' && <>
            <div role="group" aria-label={t('تعديل الصورة', 'Image editing')} className="flex items-center gap-0.5">
              <ImageToolbarButton icon={<Crop className="size-4" />} label={t('قص الصورة', 'Crop image')}
                testId="button-teacher-image-crop" showLabel={showImageToolbarLabels} pressed={imageCropPanelOpen}
                onActivate={() => setImageCropPanelOpen((open) => !open)} />
              <ImageToolbarButton icon={<RotateCw className="size-4" />} label={t('تدوير 90 درجة', 'Rotate 90 degrees')}
                testId="button-teacher-image-rotate" showLabel={showImageToolbarLabels}
                onActivate={() => updateSelectedTeacher({ rotation: ((selectedTeacher.rotation ?? 0) + 90) % 360 })} />
              <ImageToolbarButton icon={<Ratio className="size-4" />}
                label={selectedTeacher.lockAspectRatio ? t('تحرير نسبة الأبعاد', 'Unlock aspect ratio') : t('تثبيت نسبة الأبعاد', 'Lock aspect ratio')}
                testId="button-teacher-image-ratio" showLabel={showImageToolbarLabels} pressed={!!selectedTeacher.lockAspectRatio}
                onActivate={() => updateSelectedTeacher({ lockAspectRatio: !selectedTeacher.lockAspectRatio })} />
            </div>
            <span aria-hidden="true" className="mx-0.5 h-7 w-px shrink-0 bg-border/80" />
            <DropdownMenu dir="rtl">
              <DropdownMenuTrigger asChild>
                <button type="button" data-testid="button-teacher-image-layers" aria-label={t('أدوات إضافية للصورة', 'More image tools')}
                  title={t('أدوات إضافية للصورة', 'More image tools')}
                  className={`inline-flex min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-md border border-transparent px-1 transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${showImageToolbarLabels ? 'max-w-[84px] flex-col gap-0.5 py-1' : ''}`}>
                  <MoreVertical className="size-4" />
                  {showImageToolbarLabels && <span className="max-w-full truncate text-[9px] leading-none">{t('الطبقات', 'Layers')}</span>}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" sideOffset={5} className="theme-chrome min-w-56">
                <DropdownMenuLabel className="text-xs">{t('الطبقات والأدوات الإضافية', 'Layers and more tools')}</DropdownMenuLabel>
                <DropdownMenuItem data-testid="button-teacher-image-placement-behind" onSelect={() => updateSelectedTeacher({ placement: 'behind' })} className="min-h-11">
                  <SendToBack className="size-4" />{t('إرسال خلف الكتابة', 'Send behind writing')}
                </DropdownMenuItem>
                <DropdownMenuItem data-testid="button-teacher-image-placement-front" onSelect={() => updateSelectedTeacher({ placement: 'front' })} className="min-h-11">
                  <BringToFront className="size-4" />{t('تقديم أمام الكتابة', 'Bring in front of writing')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem data-testid="button-teacher-image-layer-up" onSelect={() => moveSelectedImageStack(1)} className="min-h-11">
                  <ArrowUp className="size-4" />{t('تقديم الصورة في طبقتها', 'Move image forward')}
                </DropdownMenuItem>
                <DropdownMenuItem data-testid="button-teacher-image-layer-down" onSelect={() => moveSelectedImageStack(-1)} className="min-h-11">
                  <ArrowDown className="size-4" />{t('تأخير الصورة في طبقتها', 'Move image backward')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem data-testid="button-teacher-image-duplicate" onSelect={duplicateSelectedImage} className="min-h-11">
                  <CopyPlus className="size-4" />{t('تكرار الصورة', 'Duplicate image')}
                </DropdownMenuItem>
                {isCurrentPage && canPasteSelection && (
                  <DropdownMenuItem data-testid="button-teacher-image-paste" onSelect={() => onPasteSelection(pageNumber)} className="min-h-11">
                    <ClipboardPaste className="size-4" />{t('لصق الصورة المنسوخة', 'Paste copied image')}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem checked={showImageToolbarLabels}
                  onCheckedChange={(checked) => {
                    const next = checked === true;
                    setShowImageToolbarLabels(next);
                    window.dispatchEvent(new CustomEvent(IMAGE_TOOLBAR_LABELS_CHANGE_EVENT, { detail: next }));
                  }}
                  className="min-h-11">
                  {t('إظهار أسماء الأدوات', 'Show tool labels')}
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <span aria-hidden="true" className="mx-0.5 h-7 w-px shrink-0 bg-border/80" />
            <ImageToolbarButton icon={<Copy className="size-4" />} label={t('نسخ الصورة', 'Copy image')}
              testId="button-teacher-image-copy" showLabel={showImageToolbarLabels}
              onActivate={() => onCopySelection(pageNumber, [selectedTeacher.id])} />
            <ImageToolbarButton icon={<Trash2 className="size-4" />} label={t('حذف القصاصة', 'Delete image')}
              testId="button-teacher-object-delete" showLabel={showImageToolbarLabels} destructive
              onActivate={removeSelectedTeacher} />
            {imageCropPanelOpen && (
              <ToolSettingsPanel asChild variant="body" className="basis-full space-y-1 border-t border-border/70 px-2 pt-2">
              <div data-testid="teacher-image-crop-controls">
                {([
                  ['left', 'قص من اليسار'],
                  ['top', 'قص من الأعلى'],
                  ['right', 'قص من اليمين'],
                  ['bottom', 'قص من الأسفل'],
                ] as const).map(([side, label]) => {
                  const crop = normalizeImageCrop(selectedTeacher.crop);
                  return <label key={side} className="grid grid-cols-[90px_1fr_32px] items-center gap-2 text-[10px] text-muted-foreground">
                    <span>{label}</span>
                    <input data-testid={`teacher-image-crop-${side}`} type="range" min={0} max={45} step={1}
                      value={Math.round(crop[side] * 100)}
                      onChange={(event) => updateSelectedTeacher({
                        crop: normalizeImageCrop({ ...crop, [side]: Number(event.currentTarget.value) / 100 }),
                      })}
                      className="w-full accent-[hsl(var(--petrol))]" />
                    <output>{Math.round(crop[side] * 100)}%</output>
                  </label>;
                })}
                <button type="button" data-testid="button-teacher-image-reset-crop"
                  onClick={() => updateSelectedTeacher({ crop: { left: 0, top: 0, right: 0, bottom: 0 } })}
                  className="min-h-8 rounded-md border border-border/70 px-2 text-[10px] hover:bg-secondary">إلغاء القص</button>
              </div>
              </ToolSettingsPanel>
            )}
          </>}
          {selectedTeacher.type === 'solution-cover' && <>
            <button type="button" data-testid="button-teacher-object-delete" aria-label="حذف الغطاء" title="حذف الغطاء"
              onClick={removeSelectedTeacher}
              className="grid size-11 shrink-0 place-items-center rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{ touchAction: 'manipulation' }}>
              <X className="size-5" aria-hidden="true" />
            </button>
          </>}
          {selectedTeacher.type === 'exam-question' && <>
            <button type="button" data-testid="button-toggle-exam-answer" aria-pressed={selectedTeacher.revealed}
              onClick={() => updateSelectedTeacher({ revealed: !selectedTeacher.revealed })}
              className="rounded-md px-2 py-1 text-[11px] hover:bg-secondary">{selectedTeacher.revealed ? 'إخفاء الإجابة' : 'إظهار الإجابة'}</button>
            <button type="button" data-testid="button-toggle-exam-original-solution"
              disabled={!objects.some((object) => object.type === 'solution-cover')}
              onClick={toggleOriginalSolution} className="rounded-md px-2 py-1 text-[11px] disabled:opacity-40 hover:bg-secondary">
              {objects.some((object) => object.type === 'solution-cover' && !object.revealed) ? 'إظهار الحل الأصلي' : 'إخفاء الحل الأصلي'}
            </button>
            <button type="button" data-testid="button-teacher-object-delete" onClick={removeSelectedTeacher} className="rounded-md px-2 py-1 text-[11px] text-destructive hover:bg-destructive/10">حذف السؤال</button>
          </>}
          {selectedTeacher.type === 'text' && !!selectedTeacher.handwritingSourceIds?.length && (
            <button type="button" data-testid="button-restore-handwriting-ink" onClick={() => restoreHandwritingInk(selectedTeacher)}
              className="rounded-md px-2 py-1 text-[11px] font-medium text-[hsl(var(--petrol))] hover:bg-secondary">
              {t('استعادة الحبر الأصلي', 'Restore original ink')}
            </button>
          )}
        </div>
      )}

      {tool === 'select' && penSettings.handwritingConversionMode === 'manual' && handwritingSelectionBox && selectedHandwritingStrokes.length > 0 && (
        <button
          type="button"
          data-testid="button-convert-selected-handwriting"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => {
            setHandwritingDialogStrokes(selectedHandwritingStrokes);
            setHandwritingDialogOpen(true);
          }}
          className="pointer-events-auto absolute z-30 flex min-h-10 items-center gap-2 rounded-lg border border-[hsl(var(--petrol)/.55)] bg-card/95 px-3 text-xs font-medium text-foreground shadow-lg backdrop-blur hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{
            left: Math.max(4, handwritingSelectionBox.x * (scaleX ?? scale)),
            top: Math.max(4, handwritingSelectionBox.y * (scaleY ?? scale) - 44),
          }}
        >
          <FileText className="size-4 text-[hsl(var(--petrol))]" aria-hidden="true" />
          {t('مراجعة النص من الحبر', 'Review text from ink')}
        </button>
      )}

      {handwritingDialogOpen && <Suspense fallback={null}>
        <HandwritingConversionDialog
          open={handwritingDialogOpen}
          strokes={handwritingDialogStrokes}
          onOpenChange={changeHandwritingDialogOpen}
          onConfirm={confirmHandwritingConversion}
        />
      </Suspense>}

      {restoreStroke && (
        <button
          type="button"
          data-testid="button-revert-smart-shape"
          aria-label="استعادة الخط الأصلي"
          title="إرجاع الشكل المتعرّف عليه إلى الخط الأصلي"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => {
            const candidate = restoreStroke;
            const next = objectsRef.current.map((object) => candidate.ids.includes(object.id) ? candidate.stroke : object);
            if (next.some((object, index) => object !== objectsRef.current[index])) commitObjects(next);
            setRestoreStroke(null);
            clearRestoreTimer();
            if (tool === 'select') {
              onSelect([]);
              const style = temporarySelectionReturnStyle ?? temporarySelectionReturnStyleRef.current;
              temporarySelectionReturnStyleRef.current = null;
              onTemporarySelectionReturnStyleChange?.(null);
              onToolChange(inkToolForTemporarySelection(style));
            }
          }}
          className="absolute bottom-2 start-2 z-20 rounded-full border border-[hsl(var(--gold)/.6)] bg-card px-3 py-1.5 text-xs font-medium text-gold-contrast shadow-lg hover:bg-secondary"
        >
          ↶ استعادة الخط الحر
        </button>
      )}

      {editing && (
        <textarea
          ref={textRef}
          data-testid="input-annotation-text"
          dir="auto"
          value={editing.value}
          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
          onBlur={() => commitText()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') { e.preventDefault(); setEditing(null); }
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commitText(); }
          }}
          placeholder="اكتب هنا…"
          rows={Math.max(1, editing.value.split('\n').length)}
          className="absolute bg-[hsl(41_80%_96%/0.85)] outline outline-1 outline-dashed outline-[#c9a03f] rounded-sm resize-none overflow-hidden p-0 m-0 border-0"
          style={{
            left: editing.x * (scaleX ?? scale),
            top: editing.y * (scaleY ?? scale),
            fontSize: editing.size * scale,
            lineHeight: LINE_HEIGHT,
            fontFamily: TEXT_FONT,
            color: editing.color,
            minWidth: 80 * (scaleX ?? scale),
            width: Math.max(80, measureText(editing.value || 'اكتب هنا', editing.size).w + editing.size) * (scaleX ?? scale),
          }}
        />
      )}
    </div>
  );
}

const CRYSTAL_MODEL_NAMES: Record<CrystalCellModel, string> = {
  'cubic-cell': 'المكعبي',
  'tetragonal-cell': 'الرباعي',
  'orthorhombic-cell': 'المعيني القائم',
  'monoclinic-cell': 'أحادي الميل',
  'triclinic-cell': 'ثلاثي الميل',
  'hexagonal-cell': 'السداسي',
  'trigonal-cell': 'الثلاثي',
};

const CRYSTAL_SYMMETRY_SUMMARIES: Record<CrystalCellModel, string> = {
  'cubic-cell': 'a=b=c · α=β=γ=90°',
  'tetragonal-cell': 'a=b · α=β=γ=90°',
  'orthorhombic-cell': 'α=β=γ=90°',
  'monoclinic-cell': 'α=γ=90°',
  'triclinic-cell': 'الأطوال والزوايا مستقلة',
  'hexagonal-cell': 'a=b · α=β=90° · γ=120°',
  'trigonal-cell': 'a=b=c · α=β=γ',
};

function MultiGeometryPropertiesPanel({ objects, position, onApply }: {
  objects: EditableGeometry[];
  position: { left: number; top: number };
  onApply: (patch: Partial<ShapeToolStyle>) => void;
}) {
  const first = objects[0]!;
  const [strokeColor, setStrokeColor] = useState(normalizeStoredColor(first.color));
  const [lineWidth, setLineWidth] = useState(first.width);
  const [lineStyle, setLineStyle] = useState<'solid' | 'dashed' | 'dotted'>(first.lineStyle ?? 'solid');
  const [strokeOpacity, setStrokeOpacity] = useState(Math.round((first.strokeOpacity ?? 1) * 100));
  const [filled, setFilled] = useState(!!first.fillColor);
  const [fillColor, setFillColor] = useState(first.fillColor ? normalizeStoredColor(first.fillColor) : '#ffffff');
  const [fillOpacity, setFillOpacity] = useState(Math.round((first.fillOpacity ?? 0.22) * 100));
  const [dirty, setDirty] = useState<Set<keyof ShapeToolStyle>>(() => new Set());
  const supportsFill = objects.some((object) => object.type === 'rect' || object.type === 'ellipse'
    || object.type === 'triangle' || (object.type === 'polyline' && !!object.closed));
  const mark = (key: keyof ShapeToolStyle) => setDirty((current) => new Set(current).add(key));
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const patch: Partial<ShapeToolStyle> = {};
    if (dirty.has('color')) patch.color = strokeColor;
    if (dirty.has('width')) patch.width = lineWidth;
    if (dirty.has('lineStyle')) patch.lineStyle = lineStyle;
    if (dirty.has('strokeOpacity')) patch.strokeOpacity = strokeOpacity / 100;
    if (dirty.has('filled')) {
      patch.filled = filled;
      if (filled) patch.fillColor = fillColor;
    }
    if (dirty.has('fillColor')) patch.fillColor = fillColor;
    if (dirty.has('fillOpacity')) patch.fillOpacity = fillOpacity / 100;
    if (Object.keys(patch).length) onApply(patch);
  };
  return <ToolSettingsPanel asChild variant="floating">
  <form data-testid="multi-geometry-properties" dir="rtl"
    className="absolute z-30 grid w-[min(390px,calc(100vw-1rem))] grid-cols-2 gap-1.5 rounded-xl border border-border/80 bg-card/95 text-xs text-foreground shadow-lg backdrop-blur"
    style={position} onPointerDown={(event) => event.stopPropagation()} onSubmit={submit}>
    <strong className="col-span-2 text-[11px]">خصائص {objects.length} أشكال محددة</strong>
    <label className="flex min-h-9 items-center justify-between gap-1 rounded-md border px-2 text-[10px]">
      <span>لون الحد</span>
      <input aria-label="لون الحد للأشكال المحددة" data-testid="multi-shape-stroke-color" type="color" value={strokeColor}
        onChange={(event) => { setStrokeColor(event.currentTarget.value); mark('color'); }}
        className="size-7 cursor-pointer rounded border-0 bg-transparent p-0" />
    </label>
    <label className="flex min-h-9 items-center justify-between gap-1 rounded-md border px-2 text-[10px]">
      <span>السُمك</span>
      <input aria-label="سمك الأشكال المحددة" data-testid="multi-shape-width" type="number" min="0.5" max="30" step="0.5" value={lineWidth}
        onChange={(event) => { setLineWidth(Number(event.currentTarget.value)); mark('width'); }}
        className="w-14 rounded bg-transparent text-center" />
    </label>
    <label className="col-span-2 flex min-h-9 items-center justify-between gap-2 rounded-md border px-2 text-[10px]">
      <span>نمط الحدود</span>
      <select aria-label="نمط حدود الأشكال المحددة" data-testid="multi-shape-line-style" value={lineStyle}
        onChange={(event) => { setLineStyle(event.currentTarget.value as typeof lineStyle); mark('lineStyle'); }}
        className="min-h-8 rounded bg-transparent px-1">
        <option value="solid">متصلة</option><option value="dashed">متقطعة</option><option value="dotted">منقطة</option>
      </select>
    </label>
    <label className="col-span-2 grid min-h-10 grid-cols-[auto_1fr_auto] items-center gap-2 rounded-md border px-2 text-[10px]">
      <span>شفافية الحد</span>
      <input aria-label="شفافية حدود الأشكال المحددة" data-testid="multi-shape-stroke-opacity" type="range" min="0" max="100" value={strokeOpacity}
        onChange={(event) => { setStrokeOpacity(Number(event.currentTarget.value)); mark('strokeOpacity'); }}
        className="w-full accent-primary" />
      <output>{strokeOpacity}%</output>
    </label>
    {supportsFill && <>
      <label className="col-span-2 flex min-h-9 items-center gap-2 rounded-md border px-2 text-[10px]">
        <input aria-label="تعبئة الأشكال المحددة" data-testid="multi-shape-filled" type="checkbox" checked={filled}
          onChange={(event) => { setFilled(event.currentTarget.checked); mark('filled'); }}
          className="size-4 accent-primary" />
        <span>تعبئة الأشكال</span>
      </label>
      {filled && <>
        <label className="flex min-h-9 items-center justify-between gap-1 rounded-md border px-2 text-[10px]">
          <span>لون التعبئة</span>
          <input aria-label="لون تعبئة الأشكال المحددة" data-testid="multi-shape-fill-color" type="color" value={fillColor}
            onChange={(event) => { setFillColor(event.currentTarget.value); mark('fillColor'); }}
            className="size-7 cursor-pointer rounded border-0 bg-transparent p-0" />
        </label>
        <label className="grid min-h-10 grid-cols-[auto_1fr_auto] items-center gap-1 rounded-md border px-2 text-[10px]">
          <span>شفافية التعبئة</span>
          <input aria-label="شفافية تعبئة الأشكال المحددة" data-testid="multi-shape-fill-opacity" type="range" min="0" max="100" value={fillOpacity}
            onChange={(event) => { setFillOpacity(Number(event.currentTarget.value)); mark('fillOpacity'); }}
            className="w-full accent-primary" />
          <output>{fillOpacity}%</output>
        </label>
      </>}
    </>}
    <button type="submit" data-testid="button-apply-multi-shape-properties" disabled={dirty.size === 0}
      className="col-span-2 min-h-9 rounded-md bg-primary px-3 text-[11px] font-semibold text-primary-foreground disabled:opacity-40">
      تطبيق الخصائص المختارة
    </button>
  </form>
  </ToolSettingsPanel>;
}

function GeometryPropertiesPanel({ object, onApply, onPreview, onCancel, onSetDefault, position }: {
  object: EditableGeometry;
  onApply: (next: EditableGeometry) => void;
  onPreview: (next: AnnObj) => void;
  onCancel: () => void;
  onSetDefault: (style: ShapeToolStyle) => void;
  position: { left: number; top: number };
}) {
  const [expanded, setExpanded] = useState(true);
  const [strokeColor, setStrokeColor] = useState(normalizeStoredColor(object.color));
  const [fillColor, setFillColor] = useState(object.fillColor ? normalizeStoredColor(object.fillColor) : '#ffffff');
  const [filled, setFilled] = useState(!!object.fillColor);
  const [strokeOpacity, setStrokeOpacity] = useState(Math.round((object.strokeOpacity ?? 1) * 100));
  const [fillOpacity, setFillOpacity] = useState(Math.round((object.fillOpacity ?? 0.22) * 100));
  const [lineWidth, setLineWidth] = useState(object.width);
  const [lineStyle, setLineStyle] = useState<'solid' | 'dashed' | 'dotted'>(object.lineStyle ?? 'solid');
  const [rotationDegrees, setRotationDegrees] = useState(String('x1' in object && (object.type === 'rect' || object.type === 'ellipse') ? object.rotation ?? 0 : 0));
  const [showMeasurement, setShowMeasurement] = useState(object.type !== 'angle' || object.showMeasurement !== false);
  const [angleDegrees, setAngleDegreesValue] = useState(object.type === 'angle' ? angleMetrics(object).degrees : 90);
  const [crystalParameters, setCrystalParameters] = useState<CrystalLatticeParameters | null>(
    object.type === 'polyline' && object.crystal ? crystalParametersForCell(object.crystal) : null,
  );
  const crystalModel = object.type === 'polyline' ? object.crystal?.model : undefined;
  const [showCrystalLabels, setShowCrystalLabels] = useState(
    object.type === 'polyline' && object.crystal?.showLatticeLabels === true,
  );
  const fillSupported = object.type === 'rect' || object.type === 'ellipse' || object.type === 'triangle' || (object.type === 'polyline' && !!object.closed);
  useEffect(() => {
    setStrokeColor(normalizeStoredColor(object.color));
    setFillColor(object.fillColor ? normalizeStoredColor(object.fillColor) : '#ffffff');
    setFilled(!!object.fillColor);
    setStrokeOpacity(Math.round((object.strokeOpacity ?? 1) * 100));
    setFillOpacity(Math.round((object.fillOpacity ?? 0.22) * 100));
    setLineWidth(object.width);
    setLineStyle(object.lineStyle ?? 'solid');
    setRotationDegrees(String('x1' in object && (object.type === 'rect' || object.type === 'ellipse') ? object.rotation ?? 0 : 0));
    if (object.type === 'angle') {
      setShowMeasurement(object.showMeasurement !== false);
      setAngleDegreesValue(angleMetrics(object).degrees);
    }
    setCrystalParameters(object.type === 'polyline' && object.crystal ? crystalParametersForCell(object.crystal) : null);
    setShowCrystalLabels(object.type === 'polyline' && object.crystal?.showLatticeLabels === true);
  }, [object]);
  const previewCrystalParameter = (key: keyof CrystalLatticeParameters, value: number) => {
    if (object.type !== 'polyline' || !object.crystal) return;
    const next = updateCrystalCellParameters(object, { [key]: value });
    if (next.crystal) setCrystalParameters(crystalParametersForCell(next.crystal));
    onPreview(next);
  };
  const previewCrystalLabels = (visible: boolean) => {
    if (object.type !== 'polyline' || !object.crystal) return;
    setShowCrystalLabels(visible);
    onPreview({ ...object, crystal: { ...object.crystal, showLatticeLabels: visible } });
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    let next: EditableGeometry = {
      ...object,
      color: strokeColor,
      width: Math.max(0.5, Math.min(30, Number(lineWidth) || 1)),
      strokeOpacity: Math.max(0, Math.min(1, strokeOpacity / 100)),
      lineStyle,
      ...(fillSupported ? { fillColor: filled ? fillColor : null, fillOpacity: Math.max(0, Math.min(1, fillOpacity / 100)) } : {}),
      ...(object.type === 'angle' ? { showMeasurement } : {}),
      ...('x1' in object && (object.type === 'rect' || object.type === 'ellipse') ? { rotation: Number(rotationDegrees) || 0 } : {}),
    } as EditableGeometry;
    if (next.type === 'angle') next = setAngleDegrees(next, angleDegrees);
    if (next.type === 'polyline' && next.crystal && crystalParameters) {
      next = updateCrystalCellParameters(next, crystalParameters);
    }
    onApply(next);
  };
  return (
    <ToolSettingsPanel asChild variant="floating">
    <form data-testid="geometry-properties" dir="rtl"
      className="absolute z-30 flex max-w-[min(96%,420px)] flex-wrap items-start gap-1.5 rounded-xl border border-border/80 bg-card/95 text-xs text-foreground shadow-lg backdrop-blur"
      style={position}
      onPointerDown={(event) => event.stopPropagation()} onSubmit={submit}>
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}
        className="rounded-md border px-2 py-1 font-semibold hover:bg-secondary">خصائص الشكل</button>
      {expanded && <>
        <label className="flex items-center gap-1 rounded-md border px-1.5 py-1" title="لون الحدود">
          الحد <input aria-label="لون الحد" type="color" value={strokeColor} onChange={(event) => setStrokeColor(event.target.value)} className="size-6 cursor-pointer border-0 bg-transparent p-0" />
        </label>
        <GeometryColorPalette value={strokeColor} onChange={setStrokeColor} label="لون الحد" />
        <label className="flex items-center gap-1 rounded-md border px-1.5 py-1">
          السمك <input aria-label="سمك الخط" type="number" min="0.5" max="30" step="0.5" value={lineWidth}
            onChange={(event) => setLineWidth(Number(event.target.value))} className="w-12 bg-transparent text-center" />
        </label>
        <label className="flex items-center gap-1 rounded-md border px-1.5 py-1">
          الحدود <select aria-label="نمط الحدود" value={lineStyle} onChange={(event) => setLineStyle(event.target.value as 'solid' | 'dashed' | 'dotted')} className="bg-transparent">
            <option value="solid">متصلة</option><option value="dashed">متقطعة</option><option value="dotted">منقطة</option>
          </select>
        </label>
        <label className="flex items-center gap-1 rounded-md border px-1.5 py-1">
          شفافية الحد <input aria-label="شفافية الحد" type="range" min="0" max="100" value={strokeOpacity}
            onChange={(event) => setStrokeOpacity(Number(event.target.value))} className="w-16" /> {strokeOpacity}%
        </label>
        {fillSupported && <>
          <label className="flex items-center gap-1 rounded-md border px-1.5 py-1">
            <input aria-label="تعبئة الشكل" type="checkbox" checked={filled} onChange={(event) => setFilled(event.target.checked)} /> تعبئة
          </label>
          {filled && <>
            <label className="flex items-center gap-1 rounded-md border px-1.5 py-1" title="لون التعبئة">
              اللون <input aria-label="لون التعبئة" type="color" value={fillColor} onChange={(event) => setFillColor(event.target.value)} className="size-6 cursor-pointer border-0 bg-transparent p-0" />
            </label>
            <GeometryColorPalette value={fillColor} onChange={setFillColor} label="لون التعبئة" />
            <label className="flex items-center gap-1 rounded-md border px-1.5 py-1">
              شفافية التعبئة <input aria-label="شفافية التعبئة" type="range" min="0" max="100" value={fillOpacity}
                onChange={(event) => setFillOpacity(Number(event.target.value))} className="w-16" /> {fillOpacity}%
            </label>
          </>}
        </>}
        {object.type === 'angle' && <>
          <label className="flex items-center gap-1 rounded-md border px-1.5 py-1">
            <input aria-label="إظهار قوس قياس الزاوية" type="checkbox" checked={showMeasurement} onChange={(event) => setShowMeasurement(event.target.checked)} /> إظهار القوس
          </label>
          <label className="flex items-center gap-1 rounded-md border px-1.5 py-1">
            الزاوية <input aria-label="قيمة الزاوية بالدرجات" type="number" min="0" max="180" step="1" value={angleDegrees}
              onChange={(event) => setAngleDegreesValue(Number(event.target.value))} className="w-14 bg-transparent text-center" /> °
          </label>
        </>}
        {'x1' in object && (object.type === 'rect' || object.type === 'ellipse') && (
          <label className="flex items-center gap-1 rounded-md border px-1.5 py-1">
            الدوران <input aria-label="زاوية دوران الشكل" type="number" step="0.1" value={rotationDegrees}
              onChange={(event) => setRotationDegrees(event.target.value)} className="w-14 bg-transparent text-center" /> °
          </label>
        )}
        {crystalModel && crystalParameters && <>
          <section data-testid="crystal-lattice-controls" className="w-full rounded-lg border border-primary/25 bg-primary/5 p-2">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2">
              <strong className="text-[11px]">أبعاد الخلية البلورية · {CRYSTAL_MODEL_NAMES[crystalModel]}</strong>
              <span data-testid="crystal-symmetry-summary" className="text-[10px] text-muted-foreground">
                {CRYSTAL_SYMMETRY_SUMMARIES[crystalModel]}
              </span>
            </div>
            <p className="mb-1 text-[10px] text-muted-foreground">الأطوال نسبية، والزوايا بالدرجات؛ تبقى علاقات النظام محفوظة.</p>
            <label className="mb-1 flex min-h-10 items-center gap-2 rounded-md border border-border/70 bg-background/70 px-2 text-[11px]">
              <input type="checkbox" aria-label="إظهار تسميات المحاور والزوايا" data-testid="checkbox-crystal-lattice-labels"
                checked={showCrystalLabels} onChange={(event) => previewCrystalLabels(event.target.checked)} className="size-4 accent-primary" />
              <span>إظهار تسميات المحاور والزوايا a / b / c و α / β / γ</span>
            </label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {crystalParameterControls(crystalModel).map(({ key, label, kind }) => {
                const min = kind === 'length' ? 0.35 : 30;
                const max = kind === 'length' ? 2.5 : 150;
                const step = kind === 'length' ? 0.01 : 1;
                const arLabel = kind === 'length' ? `طول ${label}` : `زاوية ${label}`;
                return <label key={key} className="grid min-h-12 grid-cols-[1fr_auto] items-center gap-x-2 rounded-md border border-border/70 bg-background/70 px-2 py-1">
                  <span className="text-[10px]">{arLabel}</span>
                  <output className="font-mono-num text-[10px] font-semibold" htmlFor={`crystal-${key}`}>{kind === 'length' ? crystalParameters[key].toFixed(2) : `${Math.round(crystalParameters[key])}°`}</output>
                  <input id={`crystal-${key}`} aria-label={arLabel} data-testid={`crystal-parameter-${key}`}
                    className="col-span-2 w-full accent-primary" type="range" min={min} max={max} step={step}
                    value={crystalParameters[key]}
                    onChange={(event) => previewCrystalParameter(key, Number(event.target.value))} />
                </label>;
              })}
            </div>
          </section>
        </>}
        <button type="submit" className="rounded-md bg-primary px-2.5 py-1.5 font-semibold text-primary-foreground">تطبيق</button>
        <button type="button" data-testid="button-set-selected-shape-as-default"
          onClick={() => onSetDefault({
            color: strokeColor,
            width: Math.max(0.5, Math.min(30, Number(lineWidth) || 1)),
            lineStyle,
            strokeOpacity: Math.max(0, Math.min(1, strokeOpacity / 100)),
            filled: fillSupported && filled,
            fillColor,
            fillOpacity: Math.max(0, Math.min(1, fillOpacity / 100)),
          })}
          className="min-h-9 rounded-md border border-[hsl(var(--gold)/.45)] px-2.5 text-[10px] font-semibold hover:bg-secondary">تعيين كإعداد افتراضي</button>
        {crystalModel && <button type="button" data-testid="button-cancel-crystal-preview" onClick={onCancel}
          className="rounded-md border px-2.5 py-1.5 hover:bg-secondary">تراجع عن المعاينة</button>}
      </>}
    </form>
    </ToolSettingsPanel>
  );
}

const GEOMETRY_PALETTE = ['#17212b', '#ffffff', '#e53935', '#1976d2', '#0f8b75', '#f4bd24'];
function GeometryColorPalette({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <div className="flex items-center gap-0.5" role="group" aria-label={`ألوان جاهزة: ${label}`}>
    {GEOMETRY_PALETTE.map((color) => (
      <button key={color} type="button" aria-label={`${label} ${color}`} aria-pressed={value.toLowerCase() === color}
        onClick={() => onChange(color)} className="size-4 rounded-full border border-black/30 shadow-sm"
        style={{ backgroundColor: color, outline: value.toLowerCase() === color ? '2px solid #c9a03f' : undefined, outlineOffset: 1 }} />
    ))}
  </div>;
}

function penFactor(e: PointerEvent, fallback: number, sensitivity = 100) {
  if (e.pointerType === 'pen' && e.pressure > 0 && Number.isFinite(e.pressure)) {
    return pressureWidthFactor(e.pressure, sensitivity);
  }
  return fallback;
}
