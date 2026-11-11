export type ArrowNavigationMode = 'smart' | 'page' | 'pan';
export type ArrowNavigationFlow = 'vertical' | 'horizontal';
export type ArrowNavigationAction =
  | 'previousPage'
  | 'nextPage'
  | 'scrollLeft'
  | 'scrollRight'
  | 'scrollUp'
  | 'scrollDown';

export function shouldRouteRemoteArrowFromFocusedButton(options: {
  key?: string;
  action?: string;
  focusedButton?: boolean;
  editableTarget?: boolean;
  calculatorTarget?: boolean;
  dialogOpen?: boolean;
  menuItemTarget?: boolean;
  sliderTarget?: boolean;
}): boolean;

export function shouldIgnoreGlobalDocumentKeys(options?: {
  defaultPrevented?: boolean;
  isComposing?: boolean;
  editableTarget?: boolean;
  interactiveTarget?: boolean;
  calculatorTarget?: boolean;
  dialogOpen?: boolean;
  capturingShortcut?: boolean;
  userShortcutMatches?: boolean;
}): boolean;

export function resolveArrowNavigation(
  key: string,
  mode?: ArrowNavigationMode,
  flow?: ArrowNavigationFlow,
): ArrowNavigationAction | null;
