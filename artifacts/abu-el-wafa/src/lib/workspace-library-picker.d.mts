export type WorkspaceOpenMode = 'single' | 'split' | 'floating' | 'compare';
export type WorkspaceLibraryPickRequest = {
  mode: WorkspaceOpenMode;
  anchorDocId: string;
  selectedDocId: string;
};

export function applyWorkspaceLibraryPickToLayout<T extends object>(
  layout: T,
  request: WorkspaceLibraryPickRequest,
): T | null;
