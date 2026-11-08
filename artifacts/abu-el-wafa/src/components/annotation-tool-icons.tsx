import type { SVGProps } from 'react';

/**
 * Small, theme-neutral annotation glyphs. These intentionally remain simple
 * SVG strokes so they inherit the surrounding toolbar's currentColor.
 */
export function AnnotationPenIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
      className={`annotation-tool-icon ${props.className ?? ''}`}
    >
      <path d="m14.4 5.1 4.5 4.5" />
      <path d="m4.4 19.6 4.1-.9L19 8.2a2.3 2.3 0 0 0-3.2-3.2L5.3 15.5l-.9 4.1Z" />
      <path d="m7.2 13.7 3.1 3.1" />
      <path d="m4.4 19.6 2.8-2.8" />
    </svg>
  );
}

export function AnnotationEraserIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
      className={`annotation-tool-icon ${props.className ?? ''}`}
    >
      <path d="m7.4 19.2-3.1-3.1a2 2 0 0 1 0-2.8l8.3-8.3a2 2 0 0 1 2.8 0l4.4 4.4a2 2 0 0 1 0 2.8l-7 7H7.4Z" />
      <path d="m9.5 9.2 6.3 6.3" />
      <path d="M12.8 19.2h6.8" />
    </svg>
  );
}
