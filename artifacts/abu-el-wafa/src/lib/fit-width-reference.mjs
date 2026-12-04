// Normal-mode "fit width" for a vertical continuous PDF should size to the reference page
// (like fullscreen does), not to the widest page of the whole document, which leaves
// side margins on narrower pages such as the cover. Spread, horizontal and board keep the
// document-wide widest width.
export function fitWidthReferenceWidth({ layer, spread, horizontal, maxPtW, referencePageWidth }) {
  const usable = Number.isFinite(referencePageWidth) && referencePageWidth > 0;
  if (layer === 'page' && !spread && !horizontal && usable) return referencePageWidth;
  return maxPtW;
}
