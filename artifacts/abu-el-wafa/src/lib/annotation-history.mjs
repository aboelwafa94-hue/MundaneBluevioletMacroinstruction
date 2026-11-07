export function historyChanges(entry, direction) {
  const source = Array.isArray(entry?.grouped) ? entry.grouped : [entry];
  const changes = direction === 'undo' ? [...source].reverse() : source;
  return changes.map(({ key, before, after }) => ({
    key,
    objects: direction === 'undo' ? before : after,
  }));
}
