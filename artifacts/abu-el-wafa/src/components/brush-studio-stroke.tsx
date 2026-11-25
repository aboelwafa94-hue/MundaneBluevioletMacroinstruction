import React from 'react';
import type { StrokeObj } from '@/lib/annotations';
import {
  fountainOutline, hasVariableWidthFactors, inkNibWidthFactors,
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
  const opacity = style === 'pencil-hb' ? 0.52 : style === 'pencil-2b' ? 0.82 : style === 'pencil-6b' ? 0.94 : style === 'charcoal' ? 0.56 : 0.68;
  const lineWidth = o.width * (style === 'pencil-hb' ? 0.78 : style === 'pencil-2b' ? 1.05 : style === 'pencil-6b' ? 1.38 : style === 'charcoal' ? 1.62 : 1.1);
  const dash = style === 'pencil-hb' ? `${o.width * 0.22} ${o.width * 1.2}`
    : style === 'pencil-2b' ? `${o.width * 1.1} ${o.width * 0.24}`
      : style === 'pencil-6b' ? `${o.width * 1.5} ${o.width * 0.16}` : `${o.width * 0.4} ${o.width * 0.55}`;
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
      strokeWidth={lineWidth} strokeDasharray={style === 'charcoal' ? undefined : dash}
      strokeLinecap="round" strokeLinejoin="round" />
    {style === 'charcoal' && <>
      <path d={dryFragments(o.points, o.breaks, 0)} fill="none" stroke={o.color} strokeOpacity={0.42}
        strokeWidth={Math.max(0.4, o.width * 0.35)} strokeLinecap="round" />
      <path d={offsetPath(o, o.width * 0.22)} fill="none" stroke={o.color} strokeOpacity={0.3}
        strokeWidth={Math.max(0.4, o.width * 0.24)} strokeDasharray={`${o.width * 0.4} ${o.width * 0.32}`}
        strokeLinecap="round" />
    </>}
    {style === 'art-pencil' && textureTracks(o, [-o.width * 0.18, o.width * 0.18], 0.09, 0.44, dash)}
    {style === 'pencil-6b' && textureTracks(o, [-o.width * 0.22, o.width * 0.22], 0.18, 0.4, `${o.width * 0.8} ${o.width * 0.22}`)}
    {style === 'pencil-2b' && <path d={offsetPath(o, -o.width * 0.12)} fill="none" stroke={o.color} strokeOpacity={0.48}
      strokeWidth={Math.max(0.35, o.width * 0.19)} strokeDasharray={dash} strokeLinecap="round" />}
    {style === 'pencil-hb' && <path d={offsetPath(o, o.width * 0.2)} fill="none" stroke={o.color} strokeOpacity={0.3}
      strokeWidth={Math.max(0.35, o.width * 0.12)} strokeDasharray={dash} strokeLinecap="round" />}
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
    || style === 'arabic-powder' || style === 'chalk'
      ? 'brush' : 'fountain';
  const factors = inkNibWidthFactors(o.points, o.widths, nibStyle, o.breaks, preset.nibAngle);
  const pressureOutline = o.widths && hasVariableWidthFactors(o.widths);
  const pressureFactors = pressureOutline ? o.widths! : factors;
  const angleSensitive = ['writing', 'fountain', 'marker', 'marker-rotation', 'arabic-ruqah', 'arabic-diwani',
    'arabic-thuluth', 'arabic-naskh', 'arabic-nastaliq', 'arabic-ends', 'arabic-retouch'];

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
  if (angleSensitive.includes(style)) return <VariableOutline o={o} factors={factors} />;

  switch (style) {
    case 'gradient-line':
      return <>
        <VariableOutline o={o} factors={factors} width={width * 1.65} opacity={0.32} />
        <VariableOutline o={o} factors={factors} width={width * 0.62} opacity={0.92} />
      </>;
    case 'hard-edge':
      return <VariableOutline o={o} factors={pressureOutline ? o.widths! : factors} />;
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
        <path d={path} fill="none" stroke={o.color} strokeOpacity={0.36} strokeWidth={width * 1.5}
          strokeLinecap="square" strokeLinejoin="bevel" />
        <path d={path} fill="none" stroke={o.color} strokeOpacity={0.84} strokeWidth={width * 0.78}
          strokeLinecap="square" strokeLinejoin="bevel" />
      </>;
    case 'chalk':
    case 'charcoal':
    case 'arabic-powder':
      return <>
        <VariableOutline o={o} factors={factors} opacity={0.42} />
        <path d={dryFragments(o.points, o.breaks)} fill="none" stroke={o.color} strokeOpacity={0.78}
          strokeWidth={Math.max(0.35, width * 0.24)} strokeLinecap="round" />
        {textureTracks(o, [-width * 0.32, width * 0.32], 0.16, 0.55, `${width * 0.55} ${width * 0.35}`)}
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
