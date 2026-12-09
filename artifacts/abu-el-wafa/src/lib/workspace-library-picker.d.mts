export type WorkspaceOpenMode = 'single' | 'split' | 'floating' | 'compare';
export type WorkspaceLibraryPickRequest = {
  mode: WorkspaceOpenMode;
  anchorDocId: string;
  selectedDocId: string;
  allowDuplicatePdf?: boolean;
};

export function applyWorkspaceLibraryPickToLayout<T extends object>(
  layout: T,
  request: WorkspaceLibraryPickRequest,
): T | null;
