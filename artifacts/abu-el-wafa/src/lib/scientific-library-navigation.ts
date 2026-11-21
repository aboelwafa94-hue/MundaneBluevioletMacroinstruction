export const SCIENTIFIC_LIBRARY_SHORTCUT_KEY = 'aew:show-scientific-library-shortcut';

function safeDocumentLocation(location: string | null | undefined): string {
  if (!location || !location.startsWith('/document/') || location.startsWith('//') || location.includes('\\')) {
    return '/';
  }
  return location;
}

export function scientificLibraryHref(fromLocation: string): string {
  return `/scientific-library?from=${encodeURIComponent(safeDocumentLocation(fromLocation))}`;
}

export function scientificLibraryReturnPath(libraryLocation: string): string {
  const queryStart = libraryLocation.indexOf('?');
  if (queryStart < 0) return '/';
  const params = new URLSearchParams(libraryLocation.slice(queryStart + 1).split('#', 1)[0]);
  return safeDocumentLocation(params.get('from'));
}
