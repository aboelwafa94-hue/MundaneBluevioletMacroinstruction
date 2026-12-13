import type { DocMeta, Folder } from './db';
import { normalizeLibrarySearchText } from './library-search';

export interface LibraryIndex {
  foldersById: Map<string, Folder>;
  folderLabels: Map<string, string>;
  folderDepths: Map<string, number>;
  childFolders: Map<string | null, Folder[]>;
  folderCounts: Map<string, number>;
  folderPreviewDocs: Map<string, DocMeta[]>;
  searchableText: Map<string, string>;
  searchableFolderText: Map<string, string>;
}

/** Build the lookup tables used by library search, folder counts, and previews. */
export function buildLibraryIndex(docs: DocMeta[], folders: Folder[]): LibraryIndex {
  const foldersById = new Map(folders.map((folder) => [folder.id, folder]));
  const folderLabels = new Map<string, string>();
  const folderDepths = new Map<string, number>();
  const childFolders = new Map<string | null, Folder[]>();
  const folderCounts = new Map(folders.map((folder) => [folder.id, 0]));
  const folderPreviewDocs = new Map<string, DocMeta[]>();
  const searchableText = new Map<string, string>();
  const searchableFolderText = new Map<string, string>();

  for (const folder of folders) {
    const parentId = folder.parentId && foldersById.has(folder.parentId) ? folder.parentId : null;
    const children = childFolders.get(parentId) ?? [];
    children.push(folder);
    childFolders.set(parentId, children);
  }

  // Resolve each chain through the ID map rather than repeatedly scanning the
  // full folder array. The seen set also keeps malformed legacy cycles finite.
  for (const folder of folders) {
    if (!folderLabels.has(folder.id)) {
      const chain: Folder[] = [];
      const seen = new Set<string>();
      let current: Folder | undefined = folder;
      while (current && !folderLabels.has(current.id) && !seen.has(current.id)) {
        seen.add(current.id);
        chain.push(current);
        current = current.parentId ? foldersById.get(current.parentId) : undefined;
      }

      let label = current ? folderLabels.get(current.id) ?? '' : '';
      let depth = current ? folderDepths.get(current.id) ?? -1 : -1;
      for (let index = chain.length - 1; index >= 0; index--) {
        const item = chain[index];
        if (!item) continue;
        label = label ? `${label} / ${item.name}` : item.name;
        depth += 1;
        folderLabels.set(item.id, label);
        folderDepths.set(item.id, depth);
      }
    }
  }

  for (const folder of folders) {
    searchableFolderText.set(
      folder.id,
      normalizeLibrarySearchText(`${folder.name} ${folderLabels.get(folder.id) ?? ''}`),
    );
  }

  for (const doc of docs) {
    const path = doc.folderId ? folderLabels.get(doc.folderId) ?? '' : '';
    searchableText.set(doc.id, normalizeLibrarySearchText(`${doc.title} ${path}`));

    let parentId = doc.folderId;
    const seen = new Set<string>();
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId);
      const folder = foldersById.get(parentId);
      if (!folder) break;

      folderCounts.set(parentId, (folderCounts.get(parentId) ?? 0) + 1);
      const preview = folderPreviewDocs.get(parentId) ?? [];
      if (preview.length < 3) {
        preview.push(doc);
        folderPreviewDocs.set(parentId, preview);
      }
      parentId = folder.parentId ?? null;
    }
  }

  for (const children of childFolders.values()) {
    children.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }

  return {
    foldersById,
    folderLabels,
    folderDepths,
    childFolders,
    folderCounts,
    folderPreviewDocs,
    searchableText,
    searchableFolderText,
  };
}

export function getFolderPath(folderId: string | null, foldersById: Map<string, Folder>): Folder[] {
  const parts: Folder[] = [];
  const seen = new Set<string>();
  let current = folderId ? foldersById.get(folderId) : undefined;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    parts.unshift(current);
    current = current.parentId ? foldersById.get(current.parentId) : undefined;
  }
  return parts;
}
