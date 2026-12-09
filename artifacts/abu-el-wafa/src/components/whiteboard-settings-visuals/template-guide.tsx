import type { CSSProperties } from 'react';

export type TemplateKind =
  | 'blank'
  | 'ruled'
  | 'grid'
  | 'columns-2'
  | 'columns-3'
  | 'halves-horizontal'
  | 'quadrants'
  | 'split-custom'
  | 'thirds-vertical'
  | 'thirds-horizontal'
  | 'margin';

type TemplateGuideProps = {
  kind: TemplateKind;
  className?: string;
  style?: CSSProperties;
  splitAxis?: 'vertical' | 'horizontal';
  splitRatio?: number;
  backgroundColor?: string;
  lineColor?: string;
  lineOpacity?: number;
};

function GuideLines({ kind, splitAxis = 'vertical', splitRatio = 0.5 }: Pick<TemplateGuideProps, 'kind' | 'splitAxis' | 'splitRatio'>) {
  if (kind === 'blank') return null;

  if (kind === 'ruled') {
    return (
      <>
        {Array.from({ length: 8 }, (_, index) => {
          const y = 20 + index * 13;
          return <line key={y} x1="12" y1={y} x2="88" y2={y} />;
        })}
      </>
    );
  }

  if (kind === 'grid') {
    return (
      <>
        {Array.from({ length: 7 }, (_, index) => {
          const point = 18 + index * 11;
          return (
            <g key={point}>
              <line x1={point} y1="14" x2={point} y2="116" />
              <line x1="12" y1={point + 2} x2="88" y2={point + 2} />
            </g>
          );
        })}
      </>
    );
  }

  const lines: Array<[number, number, number, number]> = [];
  if (kind === 'columns-2') lines.push([50, 12, 50, 118]);
  if (kind === 'columns-3') lines.push([37, 12, 37, 118], [63, 12, 63, 118]);
  if (kind === 'halves-horizontal') lines.push([12, 65, 88, 65]);
  if (kind === 'quadrants') lines.push([50, 12, 50, 118], [12, 65, 88, 65]);
  if (kind === 'thirds-vertical') lines.push([67, 12, 67, 118]);
  if (kind === 'thirds-horizontal') lines.push([12, 67, 88, 67]);
  if (kind === 'split-custom') {
    const position = Math.max(15, Math.min(85, splitRatio * 100));
    if (splitAxis === 'vertical') lines.push([position, 12, position, 118]);
    else lines.push([12, 130 * position / 100, 88, 130 * position / 100]);
  }
  if (kind === 'margin') lines.push([27, 12, 27, 118]);

  return (
    <>
      {lines.map(([x1, y1, x2, y2], index) => (
        <line key={`${x1}-${y1}-${x2}-${y2}-${index}`} x1={x1} y1={y1} x2={x2} y2={y2} />
      ))}
    </>
  );
}

export function TemplateGuide({
  kind, className, style, splitAxis, splitRatio, backgroundColor = 'hsl(42 33% 97%)',
  lineColor = 'hsl(184 42% 49%)', lineOpacity = 72,
}: TemplateGuideProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 130"
      preserveAspectRatio="none"
      className={className}
      style={style}
    >
      <rect x="1" y="1" width="98" height="128" rx="3" fill={backgroundColor} />
      <g
        fill="none"
        stroke={lineColor}
        opacity={Math.max(0, Math.min(100, lineOpacity)) / 100}
        strokeWidth="1.15"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      >
        <GuideLines kind={kind} splitAxis={splitAxis} splitRatio={splitRatio} />
      </g>
      <rect
        x="1"
        y="1"
        width="98"
        height="128"
        rx="3"
        fill="none"
        stroke="hsl(218 26% 66% / 0.8)"
        strokeWidth="1.25"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
