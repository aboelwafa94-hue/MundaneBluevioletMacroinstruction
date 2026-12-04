export function matepadToolArcOffset(
  angleRadians: number,
  radius: number,
  toolArcOnRight: boolean,
): { x: number; y: number } {
  const horizontalDirection = toolArcOnRight ? -1 : 1;
  return {
    x: Math.cos(angleRadians) * radius * horizontalDirection,
    y: Math.sin(angleRadians) * radius,
  };
}
