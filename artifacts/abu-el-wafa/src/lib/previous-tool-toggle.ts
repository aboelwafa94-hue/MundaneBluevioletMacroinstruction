export interface ToolSelectionPair<T extends string> {
  current: T;
  previous: T | null;
}

export function selectToolPair<T extends string>(
  pair: ToolSelectionPair<T>,
  nextTool: T,
): ToolSelectionPair<T> {
  if (pair.current === nextTool) return pair;
  return { current: nextTool, previous: pair.current };
}

export function toggleLastSelectedTool<T extends string>(current: T, previous: T | null) {
  if (!previous || previous === current) return { tool: current, lastTool: previous };
  return { tool: previous, lastTool: current };
}

export function toggleToolPair<T extends string>(pair: ToolSelectionPair<T>): ToolSelectionPair<T> {
  const next = toggleLastSelectedTool(pair.current, pair.previous);
  return { current: next.tool, previous: next.lastTool };
}
