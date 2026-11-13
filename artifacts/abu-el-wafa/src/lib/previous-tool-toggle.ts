export function toggleLastSelectedTool<T extends string>(current: T, previous: T | null) {
  if (!previous || previous === current) return { tool: current, lastTool: previous };
  return { tool: previous, lastTool: current };
}
