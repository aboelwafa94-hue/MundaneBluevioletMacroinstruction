export function hasVariablePenPressure(
  pointerType: string | undefined,
  pressureMin: number | undefined,
  pressureMax: number | undefined,
): boolean;

export function isSmartShapeHoldStable(input: {
  activePointerId: number | null | undefined;
  pointerId: number;
  gestureKind: string | undefined;
  strokeType: string | undefined;
  strokeId: string | undefined;
  currentStrokeId: string | undefined;
  endX: number | undefined;
  endY: number | undefined;
  holdX: number;
  holdY: number;
  tolerance: number;
}): boolean;

export function smartShapePressureWidth(
  baseWidth: number,
  widthFactors: number[] | undefined,
  variablePressureObserved: boolean,
): number;
