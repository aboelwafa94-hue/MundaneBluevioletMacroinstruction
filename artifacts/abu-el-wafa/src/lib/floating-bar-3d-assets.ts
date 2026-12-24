import eraserUrl from '../assets/floating-bar-uploaded-tools/eraser.png?url';
import fountainUrl from '../assets/floating-bar-uploaded-tools/fountain.png?url';
import highlighterUrl from '../assets/floating-bar-uploaded-tools/highlighter.png?url';
import laserPenUrl from '../assets/floating-bar-uploaded-tools/laser-pen.png?url';
import lassoUrl from '../assets/floating-bar-uploaded-tools/lasso.png?url';
import ballpointUrl from '../assets/floating-bar-uploaded-tools/ballpoint.png?url';
import markerUrl from '../assets/floating-bar-3d/marker.png?url';
import pencilUrl from '../assets/floating-bar-uploaded-tools/pencil.png?url';
import shapeLibraryUrl from '../assets/floating-bar-uploaded-tools/shapes-library.png?url';
import { radialModern3DIconUrl } from './radial-modern-3d-assets';
import type { Brush } from './annotations';

const floatingBar3DAssets: Record<string, string> = {
  pen: ballpointUrl,
  pencil: pencilUrl,
  fountain: fountainUrl,
  marker: markerUrl,
  highlight: highlighterUrl,
  eraser: eraserUrl,
  select: lassoUrl,
  shapes: shapeLibraryUrl,
  pointer: laserPenUrl,
  laser: laserPenUrl,
  'laser-pen': laserPenUrl,
  'input-mode-write': fountainUrl,
};

// The masking-tape cutout has no matching action in the current toolbar, so it is not exposed as a fake tool.
export function floatingBar3DIconUrl(id: string): string {
  return floatingBar3DAssets[id] ?? radialModern3DIconUrl(id);
}

export function drawingTipIconId(brush: Brush): string {
  switch (brush) {
    case 'pencil':
    case 'pencil-2b':
      return 'pencil';
    case 'fountain':
    case 'felt-tip':
    case 'brush':
    case 'marker':
      return brush;
    default:
      return 'pen';
  }
}
