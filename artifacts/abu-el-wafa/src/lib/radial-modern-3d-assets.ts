import angleUrl from '../assets/radial-modern-3d/angle.png?url';
import calculatorUrl from '../assets/radial-modern-3d/calculator.png?url';
import circleUrl from '../assets/radial-modern-3d/circle.png?url';
import colorEditUrl from '../assets/radial-modern-3d/color-edit.png?url';
import ellipseUrl from '../assets/radial-modern-3d/ellipse.png?url';
import eraserUrl from '../assets/radial-modern-3d/eraser.png?url';
import eyeClosedUrl from '../assets/radial-modern-3d/eye-closed.png?url';
import eyeOpenUrl from '../assets/radial-modern-3d/eye-open.png?url';
import filesUrl from '../assets/radial-modern-3d/files.png?url';
import brushUrl from '../assets/radial-modern-3d/brush.png?url';
import feltTipUrl from '../assets/radial-modern-3d/felt-tip.png?url';
import fountainUrl from '../assets/radial-modern-3d/fountain.png?url';
import handUrl from '../assets/radial-modern-3d/hand.png?url';
import highlighterUrl from '../assets/radial-modern-3d/highlighter.png?url';
import historyArrowUrl from '../assets/radial-modern-3d/history-arrow.png?url';
import lineUrl from '../assets/radial-modern-3d/line.png?url';
import moreDotsUrl from '../assets/radial-modern-3d/more-dots.png?url';
import pageArrowUrl from '../assets/radial-modern-3d/page-arrow.png?url';
import penUrl from '../assets/radial-modern-3d/pen.png?url';
import pencilUrl from '../assets/radial-modern-3d/pencil.png?url';
import pointerUrl from '../assets/radial-modern-3d/pointer.png?url';
import rectangleUrl from '../assets/radial-modern-3d/rectangle.png?url';
import selectUrl from '../assets/radial-modern-3d/select.png?url';
import shapeArrowUrl from '../assets/radial-modern-3d/shape-arrow.png?url';
import shapesUrl from '../assets/radial-modern-3d/shapes.png?url';
import slidersUrl from '../assets/radial-modern-3d/sliders.png?url';
import teacherToolsUrl from '../assets/radial-modern-3d/teacher-tools.png?url';
import textUrl from '../assets/radial-modern-3d/text.png?url';
import whiteboardUrl from '../assets/radial-modern-3d/whiteboard.png?url';

const radial3dUrlByName = {
  angle: angleUrl,
  brush: brushUrl,
  calculator: calculatorUrl,
  circle: circleUrl,
  'color-edit': colorEditUrl,
  ellipse: ellipseUrl,
  eraser: eraserUrl,
  'eye-closed': eyeClosedUrl,
  'eye-open': eyeOpenUrl,
  files: filesUrl,
  'felt-tip': feltTipUrl,
  fountain: fountainUrl,
  hand: handUrl,
  highlighter: highlighterUrl,
  'history-arrow': historyArrowUrl,
  line: lineUrl,
  'more-dots': moreDotsUrl,
  'page-arrow': pageArrowUrl,
  pen: penUrl,
  pencil: pencilUrl,
  pointer: pointerUrl,
  rectangle: rectangleUrl,
  select: selectUrl,
  'shape-arrow': shapeArrowUrl,
  shapes: shapesUrl,
  sliders: slidersUrl,
  'teacher-tools': teacherToolsUrl,
  text: textUrl,
  whiteboard: whiteboardUrl,
} as const;

const assetNameByIconId = {
  select: 'select',
  pen: 'pen',
  pencil: 'pencil',
  brush: 'brush',
  'felt-tip': 'felt-tip',
  marker: 'highlighter',
  fountain: 'fountain',
  highlight: 'highlighter',
  eraser: 'eraser',
  shapes: 'shapes',
  text: 'text',
  'teacher-tools': 'teacher-tools',
  line: 'line',
  'shape-line': 'line',
  arrow: 'shape-arrow',
  'shape-arrow': 'shape-arrow',
  rect: 'rectangle',
  'shape-rect': 'rectangle',
  ellipse: 'ellipse',
  'shape-ellipse': 'ellipse',
  circle: 'circle',
  'shape-circle': 'circle',
  triangle: 'shapes',
  'shape-triangle': 'shapes',
  polygon: 'shapes',
  'shape-polygon': 'shapes',
  angle: 'angle',
  'shape-angle': 'angle',
  pointer: 'pointer',
  'previous-page': 'page-arrow',
  'next-page': 'page-arrow',
  calculator: 'calculator',
  whiteboard: 'whiteboard',
  files: 'files',
  undo: 'history-arrow',
  redo: 'history-arrow',
  'quick-colors-edit': 'color-edit',
  'input-mode-write': 'pen',
  'input-mode-scroll': 'hand',
  'tool-arc-visible': 'eye-open',
  'tool-arc-hidden': 'eye-closed',
  'width-settings': 'sliders',
  more: 'more-dots',
} as const;

export type RadialModern3DIconId = keyof typeof assetNameByIconId;
export const RADIAL_MODERN_3D_ASSET_NAMES = assetNameByIconId;

const mirroredIconIds = new Set(['previous-page', 'redo']);

export function radialModern3DIconUrl(id: string): string {
  const assetName = assetNameByIconId[id as RadialModern3DIconId] ?? 'shapes';
  return radial3dUrlByName[assetName];
}

export function radialModern3DIconIsMirrored(id: string): boolean {
  return mirroredIconIds.has(id);
}
