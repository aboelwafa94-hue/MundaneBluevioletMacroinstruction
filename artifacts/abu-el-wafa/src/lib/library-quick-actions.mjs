const SUPPORTED_LIBRARY_ACTIONS = new Set(['pdf', 'pptx', 'folder', 'note', 'image']);

export function isLibraryQuickActionAvailable(actionId) {
  return SUPPORTED_LIBRARY_ACTIONS.has(actionId);
}

export function runLibraryQuickAction(actionId, handlers) {
  if (!isLibraryQuickActionAvailable(actionId)) return false;
  const handler = handlers[actionId];
  if (typeof handler !== 'function') return false;
  handler();
  return true;
}
