import type { StrokeObj } from '@/lib/annotations';
import {
  fountainOutline, hasVariableWidthFactors, isDotSegment, inkNibWidthFactors, offsetStrokePoints, strokePath, sweptNibOutline,
} from '@/lib/annotations';
import { BrushStudioStrokeBody } from '@/components/brush-studio-stroke';
import { getBrushStudioPreset } from '@/lib/brush-studio';

export function PenStroke({ o }: { o: StrokeObj }) {
  const d = o.brush === 'fountain' || o.brush === 'brush' || o.brush === 'marker' || o.widths ? '' : strokePath(o.points, o.breaks);
  const centerPath = o.brush === 'pencil' || o.brush === 'pencil-2b' || o.brush === 'felt-tip'
    ? strokePath(o.points, o.breaks)
    : d;
  const pressureStroke = !!o.widths;
  const round = (o.roundness ?? (o.brush === 'marker' ? 0 : 100)) >= 50;
  let body;
  if (o.brushPresetId && getBrushStudioPreset(o.brushPresetId)) {
    body = <BrushStudioStrokeBody o={o} />;
  } else if (o.brush === 'fountain') {
    body = <path d={sweptNibOutline(o.points, o.widths, o.width, { kind: 'flat', angleDegrees: 45 }, o.breaks, o.nibRotations, o.tilts)}
      fill={o.color} fillOpacity={1} />;
  } else if (o.brush === 'brush') {
    const nibWidths = inkNibWidthFactors(o.points, o.widths, 'brush', o.breaks, undefined, o.nibRotations, o.tilts);
    const bristleOffset = Math.max(0.4, o.width * 0.28);
    body = <>
      <path d={fountainOutline(o.points, nibWidths, o.width, o.breaks)} fill={o.color} fillOpacity={0.88} />
      <path d={strokePath(offsetStrokePoints(o.points, -bristleOffset, o.breaks), o.breaks)} fill="none" stroke="#fff"
        strokeOpacity={0.2} strokeWidth={Math.max(0.35, o.width * 0.08)} strokeLinecap="round" strokeLinejoin="round" />
      <path d={strokePath(offsetStrokePoints(o.points, bristleOffset, o.breaks), o.breaks)} fill="none" stroke="#fff"
        strokeOpacity={0.13} strokeWidth={Math.max(0.3, o.width * 0.06)} strokeLinecap="round" strokeLinejoin="round" />
      <VariableStrokeCaps o={{ ...o, widths: nibWidths }} />
    </>;
  } else if (pressureStroke && (!o.brush || o.brush === 'pen')) {
    body = <>
      <path d={fountainOutline(o.points, o.widths, o.width, o.breaks, true)} fill={o.color}
        fillOpacity={1} />
      <VariableStrokeCaps o={o} dotFloor />
    </>;
  } else if (o.brush === 'pencil' || o.brush === 'pencil-2b') {
    const softGrade = o.brush === 'pencil';
    body = <>
      {pressureStroke && <path d={fountainOutline(o.points, o.widths, o.width, o.breaks)}
        fill={o.color} fillOpacity={softGrade ? 0.28 : 0.5} />}
      <path d={centerPath} fill="none" stroke={o.color} strokeOpacity={softGrade ? 0.62 : 0.86}
        strokeWidth={o.width * (softGrade ? 0.92 : 1.08)} strokeLinecap="round" strokeLinejoin="round" />
      <path d={centerPath} fill="none" stroke={o.color} strokeOpacity={softGrade ? 0.42 : 0.58}
        strokeWidth={Math.max(0.35, o.width * (softGrade ? 0.18 : 0.28))}
        strokeDasharray={softGrade ? `${o.width * 0.35} ${o.width * 0.72}` : `${o.width * 1.6} ${o.width * 0.38}`}
        transform={`translate(${o.width * (softGrade ? 0.18 : -0.16)} ${o.width * (softGrade ? 0.22 : -0.18)})`}
        strokeLinecap="round" strokeLinejoin="round" />
    </>;
  } else if (o.brush === 'felt-tip') {
    const lineCap = round ? 'round' : 'square';
    const lineJoin = round ? 'round' : 'bevel';
    const variablePressureStroke = hasVariableWidthFactors(o.widths);
    body = <>
      {variablePressureStroke && <>
        <path d={fountainOutline(o.points, o.widths, o.width * 1.42, o.breaks)} fill={o.color} fillOpacity={0.26} />
        <path d={fountainOutline(o.points, o.widths, o.width * 0.64, o.breaks)} fill={o.color} fillOpacity={0.92} />
        <VariableStrokeCaps o={o} />
      </>}
      <path d={centerPath} fill="none" stroke={o.color} strokeOpacity={variablePressureStroke ? 0.24 : 0.22}
        strokeWidth={o.width * 1.48} strokeLinecap={lineCap} strokeLinejoin={lineJoin} />
      <path d={centerPath} fill="none" stroke={o.color} strokeOpacity={0.94}
        strokeWidth={o.width * 0.62} strokeLinecap={lineCap} strokeLinejoin={lineJoin} />
    </>;
  } else if (o.brush === 'marker') {
    body = <path d={sweptNibOutline(o.points, o.widths, o.width, { kind: 'chisel', angleDegrees: 20 }, o.breaks, o.nibRotations, o.tilts)}
      fill={o.color} fillOpacity={0.94} />;
  } else {
    body = <path d={d} fill="none" stroke={o.color} strokeWidth={o.width} strokeLinecap="round" strokeLinejoin="round" />;
  }
  return <g opacity={Math.max(0, Math.min(1, o.opacity ?? 1))}>{body}</g>;
}

export function VariableStrokeCaps({ o, dotFloor = false }: { o: StrokeObj; dotFloor?: boolean }) {
  if ((o.roundness ?? 100) < 50 || !o.points.length) return null;
  const pointCount = Math.floor(o.points.length / 2);
  const boundaries = [0, ...(o.breaks ?? []), pointCount];
  const capIndexes = new Set<number>();
  const dotIndexes = new Set<number>();
  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i]!;
    const end = Math.max(start, boundaries[i + 1]! - 1);
    capIndexes.add(start);
    capIndexes.add(end);
    if (dotFloor && isDotSegment(o.points.slice(start * 2, (end + 1) * 2), o.width)) {
      for (let k = start; k <= end; k++) dotIndexes.add(k);
    }
  }
  return <>{[...capIndexes].map((index) => {
    const factor = o.widths?.[index] ?? 1;
    const radius = Math.max(0, o.width * (dotIndexes.has(index) ? Math.max(1, factor) : factor) / 2);
    return <circle key={index} cx={o.points[index * 2]} cy={o.points[index * 2 + 1]} r={radius} fill={o.color} />;
  })}</>;
}
