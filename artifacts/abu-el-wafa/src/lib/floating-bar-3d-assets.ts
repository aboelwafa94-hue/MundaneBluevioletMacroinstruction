import eraserUrl from '../assets/floating-bar-3d/eraser.png?url';
import fountainUrl from '../assets/floating-bar-3d/fountain.png?url';
import highlighterUrl from '../assets/floating-bar-3d/highlighter.png?url';
import markerUrl from '../assets/floating-bar-3d/marker.png?url';
import penUrl from '../assets/floating-bar-3d/pen.png?url';
import pencilUrl from '../assets/floating-bar-3d/pencil.png?url';
import { radialModern3DIconUrl } from './radial-modern-3d-assets';
import referenceEraserUrl from '../assets/floating-bar-reference/eraser.png?url';
import referenceFountainUrl from '../assets/floating-bar-reference/fountain.png?url';
import referenceHighlighterUrl from '../assets/floating-bar-reference/highlighter.png?url';
import referenceMarkerUrl from '../assets/floating-bar-reference/marker.png?url';
import referencePenUrl from '../assets/floating-bar-reference/pen.png?url';
import referencePencilUrl from '../assets/floating-bar-reference/pencil.png?url';

const floatingBar3DAssets: Record<string, string> = {
  pen: penUrl,
  pencil: pencilUrl,
  fountain: fountainUrl,
  marker: markerUrl,
  highlight: highlighterUrl,
  eraser: eraserUrl,
};

const floatingBarReferenceAssets: Record<string, string> = {
  pen: referencePenUrl,
  pencil: referencePencilUrl,
  fountain: referenceFountainUrl,
  marker: referenceMarkerUrl,
  highlight: referenceHighlighterUrl,
  eraser: referenceEraserUrl,
};

export function floatingBar3DIconUrl(id: string): string {
  return floatingBar3DAssets[id] ?? radialModern3DIconUrl(id);
}

export function floatingBarReference3DIconUrl(id: string): string | null {
  return floatingBarReferenceAssets[id] ?? null;
}
