const OPEN_MODES = new Set(['single', 'split', 'floating', 'compare']);

export function applyWorkspaceLibraryPickToLayout(layout, request) {
  if (!layout || !request || !OPEN_MODES.has(request.mode)
    || typeof request.anchorDocId !== 'string' || !request.anchorDocId
    || typeof request.selectedDocId !== 'string' || !request.selectedDocId
    || !Array.isArray(layout.openIds)) return null;
  const selectedDocId = request.selectedDocId;
  const anchorDocId = layout.openIds.includes(request.anchorDocId) ? request.anchorDocId : layout.primaryId;
  const duplicatePdfSplit = request.mode === 'split'
    && request.allowDuplicatePdf === true
    && selectedDocId === anchorDocId;
  if (request.mode !== 'single' && (!anchorDocId || (selectedDocId === anchorDocId && !duplicatePdfSplit))) return null;
  const openIds = layout.openIds.includes(selectedDocId) ? layout.openIds : [...layout.openIds, selectedDocId];
  if (request.mode === 'single') {
    const primaryViewSource = (layout.mode === 'split' || layout.mode === 'compare')
      && layout.primaryId === layout.secondaryId
      && layout.activePane === 'secondary'
      && layout.secondaryId === selectedDocId
      ? 'secondary'
      : null;
    return {
      ...layout,
      openIds,
      primaryId: selectedDocId,
      secondaryId: null,
      mode: 'single',
      activePane: 'primary',
      maximizedPane: null,
      primaryViewSource,
    };
  }
  const primaryViewSource = (layout.mode === 'split' || layout.mode === 'compare')
    && layout.primaryId === layout.secondaryId
    && layout.activePane === 'secondary'
    ? 'secondary'
    : null;
  return {
    ...layout,
    openIds,
    primaryId: anchorDocId,
    secondaryId: selectedDocId,
    mode: request.mode,
    activePane: request.mode === 'floating' ? 'secondary' : 'primary',
    maximizedPane: null,
    primaryViewSource,
    ...(request.mode === 'floating' ? { floating: { ...layout.floating, hidden: false } } : {}),
  };
}
