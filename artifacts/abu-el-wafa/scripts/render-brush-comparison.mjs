import React from 'react';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { AnnShape } from '../src/components/annotation-layer.tsx';

globalThis.React = React;
const outputPath = resolve(process.argv[2] ?? 'generated-artifacts/brush-comparison.svg');
const width = 1440;
const rowHeight = 78;
const headerHeight = 98;
const height = headerHeight + 8 * rowHeight + 18;
const ink = '#253648';
const strokeWidth = 5.5;
const points = Array.from({ length: 96 }, (_, index) => {
  const t = index / 95;
  return [t * 485, 21 + Math.sin(t * Math.PI * 4) * 10 + Math.sin(t * Math.PI * 10) * 2.5];
});
const flatPoints = points.flat();
const variablePressure = points.map((_, index) => {
  const t = index / (points.length - 1);
  return 0.48 + (Math.sin(t * Math.PI * 3) + 1) * 0.42;
});
const brushes = [
  { id: 'ballpoint', label: 'Ballpoint / ink pen', brush: 'pen', type: 'pen' },
  { id: 'fountain', label: 'Fountain nib', brush: 'fountain', type: 'pen' },
  { id: 'felt-tip', label: 'Fine felt tip', brush: 'felt-tip', type: 'pen' },
  { id: 'brush', label: 'Ink brush', brush: 'brush', type: 'pen' },
  { id: 'pencil', label: 'Graphite HB', brush: 'pencil', type: 'pen' },
  { id: 'pencil-2b', label: 'Graphite 2B', brush: 'pencil-2b', type: 'pen' },
  { id: 'marker', label: 'Marker', brush: 'marker', type: 'pen' },
  { id: 'highlighter', label: 'Highlighter', brush: undefined, type: 'highlight' },
];

function renderStroke(brush, id, widths) {
  const object = {
    id,
    type: brush.type,
    color: ink,
    width: strokeWidth,
    points: flatPoints,
    opacity: 0.88,
    roundness: 100,
    ...(brush.brush ? { brush: brush.brush } : {}),
    ...(widths ? { widths } : {}),
  };
  return renderToStaticMarkup(React.createElement(AnnShape, { o: object }));
}

const rows = brushes.map((brush, row) => {
  const y = headerHeight + row * rowHeight;
  const fixed = renderStroke(brush, `${brush.id}-fixed`, undefined);
  const variable = renderStroke(brush, `${brush.id}-variable`, variablePressure);
  return `<g>
    <line x1="16" y1="${y + rowHeight - 1}" x2="${width - 16}" y2="${y + rowHeight - 1}" stroke="#dfe5e9"/>
    <text x="24" y="${y + 31}" font-family="Arial,sans-serif" font-size="18" fill="#21323e">${brush.label}</text>
    <g transform="translate(265 ${y + 8})">${fixed}</g>
    <g transform="translate(855 ${y + 8})">${variable}</g>
  </g>`;
}).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#fbfcfd"/>
  <text x="24" y="34" font-family="Arial,sans-serif" font-size="21" font-weight="700" fill="#102b3d">Abu El Wafa Studio — real renderer comparison</text>
  <text x="24" y="70" font-family="Arial,sans-serif" font-size="15" fill="#53616b">Same path · color ${ink} · width ${strokeWidth} · opacity 88% · same synthetic movement speed</text>
  <text x="265" y="91" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#0f6e73">No variable pressure (TACT-style input)</text>
  <text x="855" y="91" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#0f6e73">Varying reported pressure</text>
  <line x1="810" y1="80" x2="810" y2="${height - 16}" stroke="#cbd5da" stroke-dasharray="4 5"/>
  ${rows}
</svg>`;

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, svg);
console.log(outputPath);
