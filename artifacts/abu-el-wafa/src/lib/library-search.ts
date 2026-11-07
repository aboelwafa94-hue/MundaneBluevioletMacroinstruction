export function normalizeLibrarySearchText(value: string) {
  return value.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
}

export function matchesLibrarySearch(title: string, folderPath: string, query: string) {
  const normalizedQuery = normalizeLibrarySearchText(query.trim());
  if (!normalizedQuery) return true;
  return normalizeLibrarySearchText(`${title} ${folderPath}`).includes(normalizedQuery);
}
