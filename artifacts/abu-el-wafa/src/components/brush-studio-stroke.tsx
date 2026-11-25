import React from 'react';
import type { StrokeObj } from '@/lib/annotations';
import {
  fountainOutline, hasVariableWidthFactors, inkNibWidthFactors, sweptNibOutline, type TipGeometrySpec,
  offsetStrokePoints, strokePath,
} from '@/lib/annotations';
import { getBrushStudioPreset, type BrushStudioPreset } from '@/lib/brush-studio';

function endpointCaps(o: StrokeObj, widths: number[]) {
  if ((o.roundness ?? 100) < 50 || o.points.length < 2) return null;
  const count = Math.floor(o.points.length / 2);
  const ends = [0, ...(o.breaks ?? []), count];
  const indices = new Set<number>();
  for (let index = 0; index < ends.length - 1; index++) {
    indices.add(ends[index]!);
    indices.add(Math.max(ends[index]!, ends[index + 1]! - 1));
  }
  return <>{[...indices].map((index) => (
    <circle key={index} cx={o.points[index * 2]} cy={o.points[index * 2 + 1]}
      r={o.width * (widths[index] ?? 1) / 2} fill={o.color} />
  ))}</>;
}

function hatchMarks(points: number[], width: number, breaks: number[] = []) {
  const count = Math.floor(points.length / 2);
  const starts = [0, ...breaks, count];
  const segments: string[] = [];
  for (let range = 0; range < starts.length - 1; range++) {
    const start = starts[range]!;
    const end = starts[range + 1]!;
    const stride = Math.max(3, Math.floor(8 / Math.max(1, width)));
    for (let i = start + 1; i < end - 1 && segments.length < 180; i += stride) {
      const previous = i - 1;
      const next = i + 1;
      const dx = points[next * 2]! - points[previous * 2]!;
      const dy = points[next * 2 + 1]! - points[previous * 2 + 1]!;
      const length = Math.hypot(dx, dy);
      if (length < 0.001) continue;
      const nx = -dy / length * width * 0.32;
      const ny = dx / length * width * 0.32;
      const x = points[i * 2]!;
      const y = points[i * 2 + 1]!;
      segments.push(`M${(x - nx).toFixed(2)} ${(y - ny).toFixed(2)}L${(x + nx).toFixed(2)} ${(y + ny).toFixed(2)}`);
    }
  }
  return segments.join('');
}

function dryFragments(points: number[], breaks: number[] = [], offset = 0) {
  const count = Math.floor(points.length / 2);
  const starts = [0, ...breaks, count];
  const fragments: string[] = [];
  for (let range = 0; range < starts.length - 1; range++) {
    const start = starts[range]!;
    const end = starts[range + 1]!;
    for (let i = start + offset; i + 1 < end && fragments.length < 420; i += 3) {
      if (((i + offset * 7) % 11) < 3) continue;
      const x1 = points[i * 2]!;
      const y1 = points[i * 2 + 1]!;
      const x2 = points[(i + 1) * 2]!;
      const y2 = points[(i + 1) * 2 + 1]!;
      fragments.push(`M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`);
    }
  }
  return fragments.join('');
}

function brushGrain(o: StrokeObj, mode: 'fine' | 'graphite' | 'charcoal' | 'crayon' | 'dry' | 'fleck') {
  const count = Math.floor(o.points.length / 2);
  if (count < 2) return '';
  const hashText = `${o.id}:${mode}`;
  let seed = 2166136261;
  for (let i = 0; i < hashText.length; i++) seed = Math.imul(seed ^ hashText.charCodeAt(i), 16777619);
  const random = () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 1 | seed) + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 7), 61 | seed) ^ seed;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const maxMarks = mode === 'fine' ? 96 : mode === 'fleck' ? 112 : 144;
  const stride = Math.max(1, Math.floor(count / maxMarks));
  const paths: string[] = [];
  for (let i = 0; i < count && paths.length < maxMarks; i += stride) {
    if (random() < (mode === 'charcoal' ? 0.12 : mode === 'fleck' ? 0.24 : 0.08)) continue;
    const before = Math.max(0, i - 1), after = Math.min(count - 1, i + 1);
    const dx = o.points[after * 2]! - o.points[before * 2]!;
    const dy = o.points[after * 2 + 1]! - o.points[before * 2 + 1]!;
    const length = Math.hypot(dx, dy);
    if (length < 0.001) continue;
    const tx = dx / length, ty = dy / length;
    const nx = -ty, ny = tx;
    const x = o.points[i * 2]!, y = o.points[i * 2 + 1]!;
    const spread = o.width * (mode === 'fine' ? 0.18 : mode === 'charcoal' ? 0.58 : mode === 'crayon' ? 0.46 : mode === 'dry' ? 0.4 : 0.32);
    const offset = (random() * 2 - 1) * spread;
    const along = o.width * (0.04 + random() * (mode === 'fine' ? 0.13 : 0.27));
    const jitter = (random() * 2 - 1) * (mode === 'charcoal' || mode === 'crayon' ? 0.45 : 0.2);
    const ax = tx * Math.cos(jitter) - ty * Math.sin(jitter);
    const ay = tx * Math.sin(jitter) + ty * Math.cos(jitter);
    const sx = x + nx * offset - ax * along;
    const sy = y + ny * offset - ay * along;
    const ex = x + nx * offset + ax * along;
    const ey = y + ny * offset + ay * along;
    if (mode === 'fleck' || (mode === 'charcoal' && random() < 0.38)) {
      const radius = Math.max(0.12, o.width * (0.018 + random() * 0.045));
      paths.push(`M${(sx + radius).toFixed(2)} ${sy.toFixed(2)}a${radius.toFixed(2)} ${radius.toFixed(2)} 0 1 0 ${(-2 * radius).toFixed(2)} 0a${radius.toFixed(2)} ${radius.toFixed(2)} 0 1 0 ${(2 * radius).toFixed(2)} 0`);
    } else {
      paths.push(`M${sx.toFixed(2)} ${sy.toFixed(2)}L${ex.toFixed(2)} ${ey.toFixed(2)}`);
    }
  }
  return paths.join('');
}

function offsetPath(o: StrokeObj, distance: number) {
  return strokePath(offsetStrokePoints(o.points, distance, o.breaks), o.breaks);
}

function VariableOutline({ o, factors, width = o.width, opacity = 1 }: {
  o: StrokeObj; factors: number[]; width?: number; opacity?: number;
}) {
  return <>
    <path d={fountainOutline(o.points, factors, width, o.breaks)} fill={o.color} fillOpacity={opacity} />
    {endpointCaps(o, factors)}
  </>;
}

function textureTracks(o: StrokeObj, offsets: number[], widthFactor: number, opacity: number, dash?: string) {
  return offsets.map((offset, index) => <path key={`${offset}-${index}`} d={offsetPath(o, offset)} fill="none" stroke={o.color}
    strokeOpacity={opacity} strokeWidth={Math.max(0.35, o.width * widthFactor)}
    strokeDasharray={dash} strokeLinecap="round" strokeLinejoin="round" />);
}

function PencilBody({ o, preset }: { o: StrokeObj; preset: BrushStudioPreset }) {
  const style = preset.renderStyle;
  const opacity = style === 'pencil-hb' ? 0.56 : style === 'pencil-2b' ? 0.76 : style === 'pencil-6b' ? 0.86 : style === 'charcoal' ? 0.5 : 0.68;
  const lineWidth = o.width * (style === 'pencil-hb' ? 0.72 : style === 'pencil-2b' ? 0.92 : style === 'pencil-6b' ? 1.22 : style === 'charcoal' ? 1.48 : 1.02);
  const grain = style === 'pencil-hb' ? brushGrain(o, 'fine')
    : style === 'pencil-2b' ? brushGrain(o, 'graphite')
      : style === 'pencil-6b' ? brushGrain(o, 'charcoal')
        : style === 'charcoal' ? brushGrain(o, 'fleck')
          : brushGrain(o, 'dry');
  const factors = o.widths && hasVariableWidthFactors(o.widths) ? o.widths : undefined;
  if (style === 'hatching') {
    return <>
      <path d={strokePath(o.points, o.breaks)} fill="none" stroke={o.color} strokeOpacity={0.28}
        strokeWidth={lineWidth} strokeLinecap="round" strokeLinejoin="round" />
      <path d={hatchMarks(o.points, o.width, o.breaks)} fill="none" stroke={o.color} strokeOpacity={0.82}
        strokeWidth={Math.max(0.35, o.width * 0.11)} strokeLinecap="round" />
    </>;
  }
  return <>
    {factors && <VariableOutline o={o} factors={factors} opacity={opacity * 0.62} />}
    <path d={strokePath(o.points, o.breaks)} fill="none" stroke={o.color} strokeOpacity={opacity}
      strokeWidth={lineWidth}
      strokeLinecap="round" strokeLinejoin="round" />
    <path d={grain} fill={style === 'pencil-hb' || style === 'charcoal' ? 'none' : o.color}
      stroke={o.color} strokeOpacity={style === 'pencil-hb' ? 0.16 : style === 'pencil-2b' ? 0.26 : 0.38}
      strokeWidth={Math.max(0.2, o.width * (style === 'pencil-hb' ? 0.055 : 0.09))}
      strokeLinecap="round" />
    {style === 'charcoal' && <>
      <path d={dryFragments(o.points, o.breaks, 0)} fill="none" stroke={o.color} strokeOpacity={0.42}
        strokeWidth={Math.max(0.4, o.width * 0.35)} strokeLinecap="round" />
      <path d={offsetPath(o, o.width * 0.22)} fill="none" stroke={o.color} strokeOpacity={0.3}
        strokeWidth={Math.max(0.4, o.width * 0.24)} strokeDasharray={`${o.width * 0.4} ${o.width * 0.32}`}
        strokeLinecap="round" />
    </>}
    {style === 'art-pencil' && textureTracks(o, [-o.width * 0.18, o.width * 0.18], 0.09, 0.32)}
    {style === 'pencil-6b' && textureTracks(o, [-o.width * 0.2, o.width * 0.2], 0.13, 0.28, `${o.width * 0.38} ${o.width * 0.18}`)}
    {style === 'pencil-2b' && <path d={offsetPath(o, -o.width * 0.12)} fill="none" stroke={o.color} strokeOpacity={0.28}
      strokeWidth={Math.max(0.35, o.width * 0.14)} strokeLinecap="round" />}
    {style === 'pencil-hb' && <path d={offsetPath(o, o.width * 0.16)} fill="none" stroke={o.color} strokeOpacity={0.22}
      strokeWidth={Math.max(0.35, o.width * 0.1)} strokeLinecap="round" />}
  </>;
}

export function BrushStudioStrokeBody({ o }: { o: StrokeObj }) {
  const preset = getBrushStudioPreset(o.brushPresetId);
  if (!preset) return null;
  const style = preset.renderStyle;
  const width = Math.max(0.3, o.width);
  const path = strokePath(o.points, o.breaks);
  const nibStyle = style === 'marker' || style === 'marker-rotation' ? 'marker' : style === 'round-brush' || style === 'hard-edge'
    || style === 'soft-edge' || style === 'round-paint' || style === 'flat-paint' || style === 'square-gradient'
    || style.startsWith('blend-') || style === 'watercolor-paint' || style === 'dry-streak' || style === 'worn-brush'
    || style === 'watermark-outline' || style === 'saturated' || style === 'shallow-watercolor' || style === 'fluffy'
    || style === 'synthetic' || style.startsWith('hair-') || style === 'arabic-free' || style === 'arabic-smudge'
    || style === 'arabic-powder' || style === 'chalk' || style === 'crayon' || style === 'texture' || style === 'grain'
      ? 'brush' : 'fountain';
  const factors = inkNibWidthFactors(o.points, o.widths, nibStyle, o.breaks, preset.nibAngle, o.nibRotations, o.tilts);
  const pressureOutline = o.widths && hasVariableWidthFactors(o.widths);
  // Keep device pressure, nib bearing, and reported tilt in one derived width profile.
  const pressureFactors = factors;
  const angleSensitive = ['writing', 'fountain', 'marker', 'marker-rotation', 'arabic-ruqah', 'arabic-diwani',
    'arabic-thuluth', 'arabic-naskh', 'arabic-nastaliq', 'arabic-ends', 'arabic-retouch'];
  const chiselTip = style === 'marker' || style === 'marker-rotation';
  const directionalTip: TipGeometrySpec = {
    kind: chiselTip ? 'chisel' : 'flat',
    angleDegrees: preset.nibAngle ?? (chiselTip ? 30 : 45),
  };
  const directionalOutline = (lineWidth = width, opacity = 1) => (
    <path d={sweptNibOutline(o.points, o.widths, lineWidth, directionalTip, o.breaks, o.nibRotations, o.tilts)}
      fill={o.color} fillOpacity={opacity} />
  );

  if (['pencil-hb', 'pencil-2b', 'pencil-6b', 'art-pencil', 'charcoal', 'hatching'].includes(style)) {
    return <PencilBody o={o} preset={preset} />;
  }
  if (style === 'solid') {
    return pressureOutline ? <VariableOutline o={o} factors={o.widths!} /> : <path d={path} fill="none" stroke={o.color}
      strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
  }
  if (style === 'fine' || style === 'arabic-retouch') {
    const fineWidth = width * (style === 'fine' ? 0.62 : 0.48);
    return pressureOutline ? <VariableOutline o={o} factors={o.widths!} width={fineWidth} /> : <path d={path} fill="none" stroke={o.color}
      strokeWidth={fineWidth} strokeLinecap="round" strokeLinejoin="round" />;
  }
  if (angleSensitive.includes(style)) return directionalOutline();

  switch (style) {
    case 'ballpoint':
      return <>
        {pressureOutline
          ? <VariableOutline o={o} factors={o.widths!} width={width * 0.78} opacity={0.92} />
          : <path d={path} fill="none" stroke={o.color} strokeWidth={width * 0.78} strokeOpacity={0.92}
              strokeLinecap="round" strokeLinejoin="round" />}
        <path d={path} fill="none" stroke={o.color} strokeWidth={Math.max(0.28, width * 0.11)}
          strokeOpacity={0.34} strokeLinecap="round" strokeLinejoin="round" />
      </>;
    case 'rollerball':
      return <>
        <VariableOutline o={o} factors={pressureFactors} width={width * 1.14} opacity={0.22} />
        <VariableOutline o={o} factors={pressureFactors} width={width * 0.82} opacity={0.86} />
      </>;
    case 'gel':
      return <>
        {pressureOutline ? <VariableOutline o={o} factors={o.widths!} width={width * 0.96} opacity={0.98} />
          : <path d={path} fill="none" stroke={o.color} strokeWidth={width * 0.96} strokeOpacity={0.98}
              strokeLinecap="round" strokeLinejoin="round" />}
        <path d={path} fill="none" stroke={o.color} strokeWidth={Math.max(0.35, width * 0.32)}
          strokeOpacity={0.32} strokeLinecap="round" strokeLinejoin="round" />
      </>;
    case 'brush-pen':
      return <>
        {directionalOutline(width * 1.08, 0.86)}
        {textureTracks(o, [-width * 0.17, width * 0.17], 0.07, 0.3)}
      </>;
    case 'crayon':
      return <>
        <VariableOutline o={o} factors={pressureFactors} width={width * 1.25} opacity={0.42} />
        <path d={brushGrain(o, 'crayon')} fill={o.color} stroke={o.color} strokeWidth={Math.max(0.35, width * 0.16)}
          strokeOpacity={0.58} strokeLinecap="round" />
        {textureTracks(o, [-width * 0.28, width * 0.28], 0.14, 0.36)}
      </>;
    case 'texture':
      return <>
        <VariableOutline o={o} factors={pressureFactors} width={width * 1.18} opacity={0.32} />
        <path d={brushGrain(o, 'fleck')} fill={o.color} stroke={o.color} strokeWidth={Math.max(0.35, width * 0.13)}
          strokeOpacity={0.64} strokeLinecap="round" />
        {textureTracks(o, [-width * 0.36, 0, width * 0.36], 0.11, 0.31)}
      </>;
    case 'grain':
      return <>
        <VariableOutline o={o} factors={pressureFactors} width={width * 0.9} opacity={0.18} />
        <path d={brushGrain(o, 'fine')} fill={o.color} stroke={o.color} strokeWidth={Math.max(0.3, width * 0.075)}
          strokeOpacity={0.72} strokeLinecap="round" />
      </>;
    case 'gradient-line':
      return <>
        <VariableOutline o={o} factors={factors} width={width * 1.65} opacity={0.32} />
        <VariableOutline o={o} factors={factors} width={width * 0.62} opacity={0.92} />
      </>;
    case 'hard-edge':
      return directionalOutline();
    case 'soft-edge':
      return <>
        <VariableOutline o={o} factors={pressureFactors} width={width * 1.55} opacity={0.18} />
        <VariableOutline o={o} factors={pressureFactors} width={width * 1.2} opacity={0.28} />
        <VariableOutline o={o} factors={pressureFactors} width={width * 0.75} opacity={0.55} />
      </>;
    case 'round-brush':
    case 'round-paint':
    case 'arabic-free':
      return <>
        <VariableOutline o={o} factors={factors} opacity={0.88} />
        {textureTracks(o, [-width * 0.28, width * 0.28], 0.07, 0.24)}
      </>;
    case 'square-gradient':
    case 'flat-paint':
      return <>
        {directionalOutline(width * 1.5, 0.36)}
        {directionalOutline(width * 0.78, 0.84)}
      </>;
    case 'chalk':
    case 'charcoal':
    case 'arabic-powder':
      return <>
        <VariableOutline o={o} factors={factors} opacity={0.42} />
        <path d={dryFragments(o.points, o.breaks)} fill="none" stroke={o.color} strokeOpacity={0.78}
          strokeWidth={Math.max(0.35, width * 0.24)} strokeLinecap="round" />
        {textureTracks(o, [-width * 0.32, width * 0.32], 0.16, 0.55, `${width * 0.55} ${width * 0.35}`)}
        <path d={brushGrain(o, 'fleck')} fill={o.color} stroke={o.color} strokeOpacity={0.38}
          strokeWidth={Math.max(0.3, width * 0.1)} strokeLinecap="round" />
      </>;
    case 'dry-streak':
    case 'worn-brush':
      return <>
        <VariableOutline o={o} factors={factors} opacity={style === 'dry-streak' ? 0.5 : 0.6} />
        <path d={dryFragments(o.points, o.breaks, style === 'dry-streak' ? 1 : 2)} fill="none" stroke={o.color}
          strokeOpacity={0.8} strokeWidth={Math.max(0.35, width * 0.22)} strokeLinecap="round" />
        {textureTracks(o, [-width * 0.36, width * 0.36], 0.12, 0.42, `${width * 0.7} ${width * 0.42}`)}
      </>;
    case 'watermark-outline':
      return <>
        <VariableOutline o={o} factors={factors} width={width * 1.35} opacity={0.17} />
        <VariableOutline o={o} factors={factors} width={width * 0.72} opacity={0.35} />
        <path d={path} fill="none" stroke={o.color} strokeOpacity={0.62} strokeWidth={Math.max(0.35, width * 0.12)}
          strokeDasharray={`${width * 0.7} ${width * 0.28}`} strokeLinecap="round" />
      </>;
    case 'watercolor-paint':
    case 'shallow-watercolor':
    case 'saturated':
    case 'blend-1':
    case 'blend-2':
    case 'blend-3':
    case 'arabic-smudge': {
      const baseOpacity = style === 'shallow-watercolor' ? 0.22 : style === 'saturated' ? 0.78 : style === 'blend-1' ? 0.25 : style === 'blend-2' ? 0.36 : 0.42;
      const softWidth = style === 'arabic-smudge' ? 1.85 : style === 'blend-3' ? 1.5 : 1.3;
      return <>
        <VariableOutline o={o} factors={pressureFactors} width={width * softWidth} opacity={baseOpacity} />
        <VariableOutline o={o} factors={pressureFactors} width={width * 0.8} opacity={style === 'saturated' ? 0.5 : 0.24} />
        {style !== 'shallow-watercolor' && textureTracks(o, [-width * 0.18, width * 0.18], 0.12,
          style === 'saturated' ? 0.35 : 0.22, `${width * 0.5} ${width * 0.55}`)}
      </>;
    }
    case 'fluffy':
      return <>
        <VariableOutline o={o} factors={factors} width={width * 1.9} opacity={0.12} />
        <VariableOutline o={o} factors={factors} width={width * 1.35} opacity={0.18} />
        {textureTracks(o, [-width * 0.5, 0, width * 0.5], 0.16, 0.22)}
      </>;
    case 'synthetic':
    case 'hair-1':
    case 'hair-2':
    case 'hair-strands': {
      const count = style === 'hair-1' ? [-0.18, 0.18] : style === 'hair-2' ? [-0.34, 0, 0.34] : [-0.42, -0.21, 0, 0.21, 0.42];
      const factor = style === 'hair-1' ? 0.1 : style === 'hair-2' ? 0.075 : 0.055;
      return <>
        <VariableOutline o={o} factors={factors} opacity={style === 'synthetic' ? 0.52 : 0.18} />
        {textureTracks(o, count.map((v) => v * width), factor, style === 'synthetic' ? 0.62 : 0.7)}
      </>;
    }
    default:
      return <VariableOutline o={o} factors={factors} />;
  }
}
