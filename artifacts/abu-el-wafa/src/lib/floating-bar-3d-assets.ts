import eraserUrl from '../assets/floating-bar-3d/eraser.png?url';
import fountainUrl from '../assets/floating-bar-3d/fountain.png?url';
import highlighterUrl from '../assets/floating-bar-3d/highlighter.png?url';
import markerUrl from '../assets/floating-bar-3d/marker.png?url';
import penUrl from '../assets/floating-bar-3d/pen.png?url';
import pencilUrl from '../assets/floating-bar-3d/pencil.png?url';
import { radialModern3DIconUrl } from './radial-modern-3d-assets';

const floatingBar3DAssets: Record<string, string> = {
  pen: penUrl,
  pencil: pencilUrl,
  fountain: fountainUrl,
  marker: markerUrl,
  highlight: highlighterUrl,
  eraser: eraserUrl,
};

export function floatingBar3DIconUrl(id: string): string {
  return floatingBar3DAssets[id] ?? radialModern3DIconUrl(id);
}
