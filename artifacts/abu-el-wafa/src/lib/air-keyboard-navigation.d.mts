export type ArrowNavigationMode = 'smart' | 'page' | 'pan';
export type ArrowNavigationFlow = 'vertical' | 'horizontal';
export type ArrowNavigationAction =
  | 'previousPage'
  | 'nextPage'
  | 'scrollLeft'
  | 'scrollRight'
  | 'scrollUp'
  | 'scrollDown';

export function resolveArrowNavigation(
  key: string,
  mode?: ArrowNavigationMode,
  flow?: ArrowNavigationFlow,
): ArrowNavigationAction | null;
