export const SMART_SHAPE_PRESSURE_VARIATION_THRESHOLD = 0.035;

export function hasVariablePenPressure(pointerType, pressureMin, pressureMax) {
  return pointerType === 'pen'
    && Number.isFinite(pressureMin)
    && Number.isFinite(pressureMax)
    && pressureMax - pressureMin >= SMART_SHAPE_PRESSURE_VARIATION_THRESHOLD;
}

export function isSmartShapeHoldStable({
  activePointerId,
  pointerId,
  gestureKind,
  strokeType,
  strokeId,
  currentStrokeId,
  endX,
  endY,
  holdX,
  holdY,
  tolerance,
}) {
  return activePointerId === pointerId
    && (gestureKind === 'pen' || gestureKind === 'pencil' || gestureKind === 'highlight')
    && (strokeType === 'pen' || strokeType === 'highlight')
    && strokeId === currentStrokeId
    && Number.isFinite(endX)
    && Number.isFinite(endY)
    && Number.isFinite(holdX)
    && Number.isFinite(holdY)
    && Number.isFinite(tolerance)
    && tolerance >= 0
    && Math.hypot(endX - holdX, endY - holdY) <= tolerance;
}

export function smartShapePressureWidth(baseWidth, widthFactors, variablePressureObserved) {
  if (!variablePressureObserved || !Array.isArray(widthFactors) || !widthFactors.length) return baseWidth;
  const factors = widthFactors.filter((factor) => Number.isFinite(factor) && factor > 0);
  if (!factors.length) return baseWidth;
  const middle = Math.floor(factors.length / 2);
  factors.sort((a, b) => a - b);
  const median = factors.length % 2
    ? factors[middle]
    : (factors[middle - 1] + factors[middle]) / 2;
  return baseWidth * median;
}
