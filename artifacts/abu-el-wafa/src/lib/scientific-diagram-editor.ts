import type { AnnObj, ScientificDiagramLayer } from './annotations';

type Matrix = [number, number, number, number, number, number];
type SvgStyle = {
  fill: string;
  stroke: string;
  width: number;
  opacity: number;
  fillOpacity: number;
  strokeOpacity: number;
  dash: string;
  lineCap: string;
  fontSize: number;
  fontWeight: string;
};
type Subpath = { points: number[]; closed: boolean };

export type ScientificSvgParseResult = {
  width: number;
  height: number;
  objects: AnnObj[];
  fullySupported: boolean;
  unsupportedCount: number;
};

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const ignoredElements = new Set(['defs', 'title', 'desc', 'metadata', 'marker', 'clippath', 'mask', 'lineargradient', 'radialgradient', 'stop', 'pattern']);
const knownColors = new Set(['black', 'white', 'red', 'green', 'blue', 'yellow', 'orange', 'purple', 'gray', 'grey', 'teal', 'transparent', 'currentcolor']);

function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function transformPoint(matrix: Matrix, x: number, y: number): [number, number] {
  return [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
}

function number(value: string | null, fallback = 0): number {
  if (!value) return fallback;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseTransform(value: string | null): Matrix {
  if (!value) return IDENTITY;
  let result = IDENTITY;
  const operations = value.matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g);
  for (const [, name, raw] of operations) {
    const values = raw!.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    let operation: Matrix = IDENTITY;
    if (name === 'matrix' && values.length === 6) operation = values as Matrix;
    else if (name === 'translate') operation = [1, 0, 0, 1, values[0] ?? 0, values[1] ?? 0];
    else if (name === 'scale') operation = [values[0] ?? 1, 0, 0, values[1] ?? values[0] ?? 1, 0, 0];
    else if (name === 'rotate') {
      const angle = (values[0] ?? 0) * Math.PI / 180;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const rotation: Matrix = [cos, sin, -sin, cos, 0, 0];
      const cx = values[1] ?? 0, cy = values[2] ?? 0;
      operation = multiply(multiply([1, 0, 0, 1, cx, cy], rotation), [1, 0, 0, 1, -cx, -cy]);
    } else if (name === 'skewX') operation = [1, 0, Math.tan((values[0] ?? 0) * Math.PI / 180), 1, 0, 0];
    else if (name === 'skewY') operation = [1, Math.tan((values[0] ?? 0) * Math.PI / 180), 0, 1, 0, 0];
    else continue;
    result = multiply(result, operation);
  }
  return result;
}

function styleFor(element: Element, parent: SvgStyle): SvgStyle {
  const styleText = element.getAttribute('style') ?? '';
  const declarations = new Map(styleText.split(';').map((entry) => {
    const split = entry.indexOf(':');
    return split < 0 ? ['', ''] : [entry.slice(0, split).trim().toLowerCase(), entry.slice(split + 1).trim()];
  }));
  const value = (name: string, inherited: string) => declarations.get(name) || element.getAttribute(name) || inherited;
  return {
    fill: value('fill', parent.fill),
    stroke: value('stroke', parent.stroke),
    width: Math.max(0.1, Math.min(100, number(value('stroke-width', String(parent.width)), parent.width))),
    opacity: parent.opacity * clamp01(number(value('opacity', '1'), 1)),
    fillOpacity: parent.fillOpacity * clamp01(number(value('fill-opacity', '1'), 1)),
    strokeOpacity: parent.strokeOpacity * clamp01(number(value('stroke-opacity', '1'), 1)),
    dash: value('stroke-dasharray', parent.dash),
    lineCap: value('stroke-linecap', parent.lineCap),
    fontSize: Math.max(1, Math.min(256, number(value('font-size', String(parent.fontSize)), parent.fontSize))),
    fontWeight: value('font-weight', parent.fontWeight),
  };
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function safeColor(value: string): string | null {
  const color = value.trim().toLowerCase();
  if (!color || color === 'none' || color.startsWith('url(')) return null;
  if (/^#[0-9a-f]{3,8}$/i.test(color) || /^rgba?\([\d\s.,%+-]+\)$/i.test(color)
    || /^hsla?\([\d\s.,%+-]+\)$/i.test(color) || knownColors.has(color)) return color;
  return null;
}

function lineStyle(dash: string): 'solid' | 'dashed' | 'dotted' {
  if (!dash || dash === 'none') return 'solid';
  return /(?:^|[\s,])(?:1|2)(?:$|[\s,])/.test(dash) ? 'dotted' : 'dashed';
}

function classify(layer: ScientificDiagramLayer | undefined): ScientificDiagramLayer {
  return layer ?? 'drawing';
}

export function parseScientificPath(data: string): Subpath[] | null {
  const tokens = data.match(/[a-zA-Z]|[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi) ?? [];
  if (!tokens.length) return null;
  const paths: Subpath[] = [];
  let current: Subpath | null = null;
  let command = '';
  let x = 0, y = 0, startX = 0, startY = 0;
  let lastControlX = 0, lastControlY = 0;
  let previousCommand = '';
  let index = 0;
  const isCommand = (token: string | undefined) => !!token && /^[a-z]$/i.test(token);
  const take = () => {
    const value = Number(tokens[index++]);
    return Number.isFinite(value) ? value : 0;
  };
  const append = (nx: number, ny: number) => {
    if (!current) {
      current = { points: [x, y], closed: false };
      paths.push(current);
    }
    x = nx; y = ny;
    const last = current.points.length;
    if (last < 2 || current.points[last - 2] !== x || current.points[last - 1] !== y) current.points.push(x, y);
  };
  const cubic = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => {
    for (let step = 1; step <= 10; step++) {
      const t = step / 10, u = 1 - t;
      append(u ** 3 * x0 + 3 * u ** 2 * t * x1 + 3 * u * t ** 2 * x2 + t ** 3 * x3,
        u ** 3 * y0 + 3 * u ** 2 * t * y1 + 3 * u * t ** 2 * y2 + t ** 3 * y3);
    }
    lastControlX = x2; lastControlY = y2;
  };
  const quadratic = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) => {
    for (let step = 1; step <= 10; step++) {
      const t = step / 10, u = 1 - t;
      append(u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1);
    }
    lastControlX = cx; lastControlY = cy;
  };
  const arc = (rxValue: number, ryValue: number, rotation: number, largeArc: number, sweep: number, endX: number, endY: number) => {
    const rx = Math.abs(rxValue), ry = Math.abs(ryValue);
    if (!rx || !ry || (x === endX && y === endY)) { append(endX, endY); return; }
    const phi = rotation * Math.PI / 180, cosPhi = Math.cos(phi), sinPhi = Math.sin(phi);
    const dx = (x - endX) / 2, dy = (y - endY) / 2;
    const xp = cosPhi * dx + sinPhi * dy, yp = -sinPhi * dx + cosPhi * dy;
    const lambda = xp * xp / (rx * rx) + yp * yp / (ry * ry);
    const scale = lambda > 1 ? Math.sqrt(lambda) : 1;
    const fixedRx = rx * scale, fixedRy = ry * scale;
    const numerator = Math.max(0, fixedRx ** 2 * fixedRy ** 2 - fixedRx ** 2 * yp ** 2 - fixedRy ** 2 * xp ** 2);
    const denominator = fixedRx ** 2 * yp ** 2 + fixedRy ** 2 * xp ** 2;
    const sign = largeArc === sweep ? -1 : 1;
    const factor = denominator ? sign * Math.sqrt(numerator / denominator) : 0;
    const cxp = factor * fixedRx * yp / fixedRy, cyp = factor * -fixedRy * xp / fixedRx;
    const cx = cosPhi * cxp - sinPhi * cyp + (x + endX) / 2;
    const cy = sinPhi * cxp + cosPhi * cyp + (y + endY) / 2;
    const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const ux = (xp - cxp) / fixedRx, uy = (yp - cyp) / fixedRy;
    const vx = (-xp - cxp) / fixedRx, vy = (-yp - cyp) / fixedRy;
    const startAngle = Math.atan2(uy, ux);
    let delta = angle(ux, uy, vx, vy);
    if (!sweep && delta > 0) delta -= Math.PI * 2;
    if (sweep && delta < 0) delta += Math.PI * 2;
    const count = Math.max(8, Math.ceil(Math.abs(delta) / (Math.PI / 12)));
    for (let step = 1; step <= count; step++) {
      const theta = startAngle + delta * step / count;
      append(cx + cosPhi * fixedRx * Math.cos(theta) - sinPhi * fixedRy * Math.sin(theta),
        cy + sinPhi * fixedRx * Math.cos(theta) + cosPhi * fixedRy * Math.sin(theta));
    }
    if (current) current.points.splice(-2, 2, endX, endY);
  };
  while (index < tokens.length) {
    if (isCommand(tokens[index])) command = tokens[index++]!;
    if (!command) return null;
    const relative = command === command.toLowerCase();
    const upper = command.toUpperCase();
    if (upper === 'Z') {
      if (current) {
        current.closed = true;
        if (x !== startX || y !== startY) current.points.push(startX, startY);
      }
      x = startX; y = startY; previousCommand = command; command = '';
      continue;
    }
    if (index >= tokens.length || isCommand(tokens[index])) return null;
    if (upper === 'M') {
      const nx = take() + (relative ? x : 0), ny = take() + (relative ? y : 0);
      x = nx; y = ny; startX = x; startY = y;
      current = { points: [x, y], closed: false }; paths.push(current);
      command = relative ? 'l' : 'L';
    } else if (upper === 'L') {
      append(take() + (relative ? x : 0), take() + (relative ? y : 0));
    } else if (upper === 'H') {
      append(take() + (relative ? x : 0), y);
    } else if (upper === 'V') {
      append(x, take() + (relative ? y : 0));
    } else if (upper === 'C') {
      const x0 = x, y0 = y;
      const x1 = take() + (relative ? x : 0), y1 = take() + (relative ? y : 0);
      const x2 = take() + (relative ? x : 0), y2 = take() + (relative ? y : 0);
      const x3 = take() + (relative ? x : 0), y3 = take() + (relative ? y : 0);
      cubic(x0, y0, x1, y1, x2, y2, x3, y3);
    } else if (upper === 'S') {
      const x0 = x, y0 = y;
      const x1 = previousCommand.toUpperCase() === 'C' || previousCommand.toUpperCase() === 'S' ? 2 * x - lastControlX : x;
      const y1 = previousCommand.toUpperCase() === 'C' || previousCommand.toUpperCase() === 'S' ? 2 * y - lastControlY : y;
      const x2 = take() + (relative ? x : 0), y2 = take() + (relative ? y : 0);
      const x3 = take() + (relative ? x : 0), y3 = take() + (relative ? y : 0);
      cubic(x0, y0, x1, y1, x2, y2, x3, y3);
    } else if (upper === 'Q') {
      const x0 = x, y0 = y;
      const cx = take() + (relative ? x : 0), cy = take() + (relative ? y : 0);
      const nx = take() + (relative ? x : 0), ny = take() + (relative ? y : 0);
      quadratic(x0, y0, cx, cy, nx, ny);
    } else if (upper === 'T') {
      const x0 = x, y0 = y;
      const cx = previousCommand.toUpperCase() === 'Q' || previousCommand.toUpperCase() === 'T' ? 2 * x - lastControlX : x;
      const cy = previousCommand.toUpperCase() === 'Q' || previousCommand.toUpperCase() === 'T' ? 2 * y - lastControlY : y;
      quadratic(x0, y0, cx, cy, take() + (relative ? x : 0), take() + (relative ? y : 0));
    } else if (upper === 'A') {
      const rx = take(), ry = take(), rotation = take(), large = take(), sweep = take();
      arc(rx, ry, rotation, large, sweep, take() + (relative ? x : 0), take() + (relative ? y : 0));
    } else return null;
    previousCommand = upper === 'M' ? (relative ? 'l' : 'L') : command;
    if (tokens[index] && !isCommand(tokens[index]) && upper === 'M') command = relative ? 'l' : 'L';
  }
  return paths.filter((path) => path.points.length >= 4);
}

function pointsAttribute(value: string | null): number[] | null {
  if (!value) return null;
  const numbers = value.match(/[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi)?.map(Number) ?? [];
  return numbers.length >= 4 && numbers.length % 2 === 0 && numbers.every(Number.isFinite) ? numbers : null;
}

function sampledEllipse(cx: number, cy: number, rx: number, ry: number, matrix: Matrix) {
  const points: number[] = [];
  for (let i = 0; i < 48; i++) {
    const angle = 2 * Math.PI * i / 48;
    points.push(...transformPoint(matrix, cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)));
  }
  points.push(points[0]!, points[1]!);
  return points;
}

function roundedRect(x: number, y: number, width: number, height: number, rxValue: number, ryValue: number) {
  const rx = Math.min(Math.abs(rxValue), Math.abs(width) / 2);
  const ry = Math.min(Math.abs(ryValue || rxValue), Math.abs(height) / 2);
  const points: number[] = [];
  const corners: Array<[number, number, number, number]> = [
    [x + width - rx, y + ry, -Math.PI / 2, 0],
    [x + width - rx, y + height - ry, 0, Math.PI / 2],
    [x + rx, y + height - ry, Math.PI / 2, Math.PI],
    [x + rx, y + ry, Math.PI, Math.PI * 1.5],
  ];
  for (const [cx, cy, from, to] of corners) {
    for (let i = 0; i <= 5; i++) {
      const angle = from + (to - from) * i / 5;
      points.push(cx + rx * Math.cos(angle), cy + ry * Math.sin(angle));
    }
  }
  return points;
}

function layerFor(element: Element, arrow: boolean): ScientificDiagramLayer {
  if (element.localName.toLowerCase() === 'text') return 'labels';
  return arrow ? 'arrows' : classify(undefined);
}

/** Converts safe, supported SVG primitives into regular annotation objects. */
export function parseScientificSvg(source: string): ScientificSvgParseResult {
  if (typeof DOMParser === 'undefined') throw new Error('تحرير SVG غير متاح في هذا المتصفح.');
  if (source.length > 20 * 1024 * 1024) throw new Error('ملف SVG أكبر من الحد الآمن.');
  const document = new DOMParser().parseFromString(source, 'image/svg+xml');
  const root = document.documentElement;
  if (root.localName.toLowerCase() !== 'svg' || document.querySelector('parsererror')) {
    throw new Error('ملف SVG غير صالح.');
  }
  const viewBox = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  const width = viewBox.length === 4 && viewBox.every(Number.isFinite) && viewBox[2]! > 0 ? viewBox[2]! : number(root.getAttribute('width'), 800);
  const height = viewBox.length === 4 && viewBox.every(Number.isFinite) && viewBox[3]! > 0 ? viewBox[3]! : number(root.getAttribute('height'), 600);
  if (width > 12000 || height > 12000 || width <= 0 || height <= 0) throw new Error('أبعاد SVG خارج النطاق الآمن.');
  const originX = viewBox.length === 4 && Number.isFinite(viewBox[0]) ? viewBox[0]! : 0;
  const originY = viewBox.length === 4 && Number.isFinite(viewBox[1]) ? viewBox[1]! : 0;
  const baseMatrix: Matrix = [1, 0, 0, 1, -originX, -originY];
  const objects: AnnObj[] = [];
  let unsupportedCount = 0;
  let nextId = 1;
  const baseStyle: SvgStyle = {
    fill: 'black', stroke: 'none', width: 1, opacity: 1, fillOpacity: 1, strokeOpacity: 1,
    dash: 'none', lineCap: 'round', fontSize: 16, fontWeight: '400',
  };
  const addPolyline = (sourcePoints: number[], closed: boolean, element: Element, style: SvgStyle, matrix: Matrix, arrow = false) => {
    const fill = safeColor(style.fill);
    const stroke = safeColor(style.stroke);
    if (!fill && !stroke) return;
    const transformed: number[] = [];
    for (let i = 0; i + 1 < sourcePoints.length; i += 2) transformed.push(...transformPoint(matrix, sourcePoints[i]!, sourcePoints[i + 1]!));
    if (transformed.length < 4) return;
    const fillVisible = !!fill && style.fillOpacity * style.opacity > 0;
    const strokeVisible = !!stroke && style.strokeOpacity * style.opacity > 0;
    objects.push({
      id: `diagram-${nextId++}`,
      type: 'polyline',
      color: stroke ?? fill ?? '#000000',
      width: strokeVisible ? style.width : 0.5,
      points: transformed,
      closed,
      fillColor: fillVisible ? fill : null,
      fillOpacity: style.fillOpacity * style.opacity,
      strokeOpacity: style.strokeOpacity * style.opacity,
      lineStyle: lineStyle(style.dash),
      ...(arrow && !closed ? { arrowHead: true } : {}),
      diagramLayer: layerFor(element, arrow),
    });
  };
  const visit = (element: Element, parentMatrix: Matrix, parentStyle: SvgStyle) => {
    const tag = element.localName.toLowerCase();
    if (ignoredElements.has(tag)) return;
    if (tag === 'svg') {
      const style = styleFor(element, parentStyle);
      const matrix = multiply(parentMatrix, parseTransform(element.getAttribute('transform')));
      for (const child of Array.from(element.children)) visit(child, matrix, style);
      return;
    }
    if (tag === 'g') {
      const style = styleFor(element, parentStyle);
      const matrix = multiply(parentMatrix, parseTransform(element.getAttribute('transform')));
      for (const child of Array.from(element.children)) visit(child, matrix, style);
      return;
    }
    const style = styleFor(element, parentStyle);
    const matrix = multiply(parentMatrix, parseTransform(element.getAttribute('transform')));
    const arrow = !!element.getAttribute('marker-end') || !!element.getAttribute('marker-start');
    if (tag === 'rect') {
      const x = number(element.getAttribute('x')), y = number(element.getAttribute('y'));
      const w = number(element.getAttribute('width')), h = number(element.getAttribute('height'));
      if (x <= originX + 0.01 && y <= originY + 0.01 && w >= width && h >= height && style.fill.startsWith('url(')) {
        addPolyline([originX, originY, originX + width, originY, originX + width, originY + height, originX, originY + height],
          true, element, { ...style, fill: '#f6f7f1', stroke: 'none', opacity: 1, fillOpacity: 1, strokeOpacity: 0 }, matrix);
        return;
      }
      if (w <= 0 || h <= 0 || style.fill.startsWith('url(')) { unsupportedCount++; return; }
      const rx = number(element.getAttribute('rx')), ry = number(element.getAttribute('ry'), rx);
      const raw = rx || ry ? roundedRect(x, y, w, h, rx || ry, ry || rx) : [x, y, x + w, y, x + w, y + h, x, y + h];
      addPolyline(raw, true, element, style, matrix);
      return;
    }
    if (tag === 'circle' || tag === 'ellipse') {
      const cx = number(element.getAttribute('cx')), cy = number(element.getAttribute('cy'));
      const rx = tag === 'circle' ? number(element.getAttribute('r')) : number(element.getAttribute('rx'));
      const ry = tag === 'circle' ? rx : number(element.getAttribute('ry'));
      if (rx <= 0 || ry <= 0) { unsupportedCount++; return; }
      addPolyline(sampledEllipse(cx, cy, rx, ry, IDENTITY), true, element, style, matrix);
      return;
    }
    if (tag === 'line') {
      addPolyline([number(element.getAttribute('x1')), number(element.getAttribute('y1')), number(element.getAttribute('x2')), number(element.getAttribute('y2'))], false, element, style, matrix, arrow);
      return;
    }
    if (tag === 'polygon' || tag === 'polyline') {
      const points = pointsAttribute(element.getAttribute('points'));
      if (!points) { unsupportedCount++; return; }
      addPolyline(points, tag === 'polygon', element, style, matrix, arrow);
      return;
    }
    if (tag === 'path') {
      if (style.fill.startsWith('url(')) { unsupportedCount++; return; }
      const paths = parseScientificPath(element.getAttribute('d') ?? '');
      if (!paths) { unsupportedCount++; return; }
      for (const path of paths) addPolyline(path.points, path.closed, element, style, matrix, arrow);
      return;
    }
    if (tag === 'text') {
      const text = element.textContent?.trim();
      if (!text) return;
      const x = number(element.getAttribute('x')), y = number(element.getAttribute('y'));
      const rotation = Math.abs(matrix[1]) > 0.0001 || Math.abs(matrix[2]) > 0.0001;
      const color = safeColor(style.fill);
      if (rotation || !color || text.length > 400) { unsupportedCount++; return; }
      const [px, py] = transformPoint(matrix, x, y);
      const size = style.fontSize;
      const estimatedWidth = Math.max(size, ...text.split('\n').map((line) => line.length * size * 0.62));
      const anchor = element.getAttribute('text-anchor');
      const rtl = /[\u0590-\u08ff]/i.test(text);
      const left = anchor === 'middle' ? px - estimatedWidth / 2
        : (anchor === 'end') !== rtl ? px - estimatedWidth : px;
      objects.push({
        id: `diagram-${nextId++}`, type: 'text', color, size, x: left, y: py - size * 0.85,
        text, width: estimatedWidth, fontWeight: style.fontWeight, diagramLayer: 'labels',
      });
      return;
    }
    unsupportedCount++;
  };
  for (const child of Array.from(root.children)) visit(child, baseMatrix, baseStyle);
  return { width, height, objects, fullySupported: objects.length > 0 && unsupportedCount === 0, unsupportedCount };
}

