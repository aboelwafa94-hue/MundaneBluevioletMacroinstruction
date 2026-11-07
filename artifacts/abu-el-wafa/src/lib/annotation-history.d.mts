export interface HistoryChange<T = unknown> {
  key: string;
  before: T;
  after: T;
}

export interface HistoryEntry<T = unknown> extends HistoryChange<T> {
  grouped?: HistoryChange<T>[];
}

export function historyChanges<T>(entry: HistoryEntry<T>, direction: 'undo' | 'redo'): Array<{ key: string; objects: T }>;
