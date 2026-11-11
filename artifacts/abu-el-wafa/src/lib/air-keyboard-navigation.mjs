const ARROW_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const ARROW_NAVIGATION_ACTIONS = new Set([
  'scrollUp', 'scrollDown', 'scrollLeft', 'scrollRight', 'nextPage', 'prevPage',
]);

/**
 * Bluetooth remotes often leave keyboard focus on the last toolbar button.
 * Let mapped arrow navigation win there, while preserving arrows in editors,
 * dialogs, menus, and controls that have their own arrow-key behavior.
 */
export function shouldRouteRemoteArrowFromFocusedButton({
  key,
  action,
  focusedButton = false,
  editableTarget = false,
  calculatorTarget = false,
  dialogOpen = false,
  menuItemTarget = false,
  sliderTarget = false,
} = {}) {
  return ARROW_KEYS.has(key)
    && ARROW_NAVIGATION_ACTIONS.has(action)
    && focusedButton
    && !editableTarget
    && !calculatorTarget
    && !dialogOpen
    && !menuItemTarget
    && !sliderTarget;
}

export function shouldIgnoreGlobalDocumentKeys({
  defaultPrevented = false,
  isComposing = false,
  editableTarget = false,
  interactiveTarget = false,
  calculatorTarget = false,
  dialogOpen = false,
  capturingShortcut = false,
  userShortcutMatches = false,
} = {}) {
  return defaultPrevented || isComposing || editableTarget || interactiveTarget
    || calculatorTarget || dialogOpen || capturingShortcut || userShortcutMatches;
}

/**
 * Resolve an arrow key from the user's selected viewer flow, not from the
 * physical dimensions of a PDF page. In smart horizontal flow, side arrows
 * turn pages while vertical arrows remain available for vertical panning.
 */
export function resolveArrowNavigation(key, mode = 'smart', flow = 'vertical') {
  if (!ARROW_KEYS.has(key)) return null;

  if (mode === 'page') {
    return key === 'ArrowLeft' || key === 'ArrowUp' ? 'previousPage' : 'nextPage';
  }

  if (mode === 'pan') {
    return {
      ArrowLeft: 'scrollLeft',
      ArrowRight: 'scrollRight',
      ArrowUp: 'scrollUp',
      ArrowDown: 'scrollDown',
    }[key];
  }

  if (flow === 'horizontal') {
    return {
      ArrowLeft: 'previousPage',
      ArrowRight: 'nextPage',
      ArrowUp: 'scrollUp',
      ArrowDown: 'scrollDown',
    }[key];
  }

  return {
    ArrowLeft: 'scrollLeft',
    ArrowRight: 'scrollRight',
    ArrowUp: 'scrollUp',
    ArrowDown: 'scrollDown',
  }[key];
}
