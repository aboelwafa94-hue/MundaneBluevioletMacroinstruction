export const EDGE_SWIPE_DIAGNOSTIC_KEY = 'aew:edge-swipe:last-session';
export const EDGE_SWIPE_DIAGNOSTIC_EVENT = 'aew:edge-swipe-diagnostic-updated';

export type EdgeSwipeDiagnosticOutcome =
  | 'outside-zone'
  | 'overlay-blocked'
  | 'handler-not-started'
  | 'pointer-cancelled'
  | 'wrong-direction'
  | 'too-short'
  | 'diagonal'
  | 'condition-met-not-dispatched'
  | 'action-dispatched';

export type EdgeSwipeDiagnostic = {
  capturedAt: number;
  pointerType: string;
  side: 'left' | 'right';
  inConfiguredZone: boolean;
  zoneTargeted: boolean;
  zoneHandlerStarted: boolean;
  target: string;
  startX: number;
  startY: number;
  distanceFromScreenEdge: number;
  dx: number;
  dy: number;
  maxInwardDistance: number;
  verticalAtMaxInward: number;
  triggerDistance: number;
  horizontalDominance: number;
  movementConditionMet: boolean;
  action: string;
  actionDispatched: boolean;
  cancelled: boolean;
  outcome: EdgeSwipeDiagnosticOutcome;
};

export function classifyEdgeSwipeDiagnostic(
  sample: Pick<EdgeSwipeDiagnostic,
    | 'inConfiguredZone'
    | 'zoneTargeted'
    | 'zoneHandlerStarted'
    | 'side'
    | 'dx'
    | 'dy'
    | 'maxInwardDistance'
    | 'verticalAtMaxInward'
    | 'triggerDistance'
    | 'horizontalDominance'
    | 'movementConditionMet'
    | 'actionDispatched'
    | 'cancelled'
  >,
): EdgeSwipeDiagnosticOutcome {
  if (sample.actionDispatched) return 'action-dispatched';
  if (sample.cancelled) return 'pointer-cancelled';
  if (!sample.inConfiguredZone) return 'outside-zone';
  if (!sample.zoneTargeted) return 'overlay-blocked';
  if (!sample.zoneHandlerStarted) return 'handler-not-started';
  if (sample.movementConditionMet) return 'condition-met-not-dispatched';
  const inwardDx = sample.side === 'left' ? sample.dx : -sample.dx;
  if (Math.abs(sample.dx) > 0 && inwardDx <= 0) return 'wrong-direction';
  if (sample.maxInwardDistance < sample.triggerDistance) return 'too-short';
  if (sample.maxInwardDistance < Math.abs(sample.verticalAtMaxInward) * sample.horizontalDominance) {
    return 'diagonal';
  }
  return 'condition-met-not-dispatched';
}

export function readEdgeSwipeDiagnostic(): EdgeSwipeDiagnostic | null {
  try {
    const value = sessionStorage.getItem(EDGE_SWIPE_DIAGNOSTIC_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<EdgeSwipeDiagnostic>;
    if (
      typeof parsed.capturedAt !== 'number'
      || (parsed.side !== 'left' && parsed.side !== 'right')
      || typeof parsed.outcome !== 'string'
    ) return null;
    return parsed as EdgeSwipeDiagnostic;
  } catch {
    return null;
  }
}

export function writeEdgeSwipeDiagnostic(report: EdgeSwipeDiagnostic) {
  try {
    sessionStorage.setItem(EDGE_SWIPE_DIAGNOSTIC_KEY, JSON.stringify(report));
    window.dispatchEvent(new Event(EDGE_SWIPE_DIAGNOSTIC_EVENT));
  } catch {
    // Keep the gesture path usable if session storage is unavailable.
  }
}

export function clearEdgeSwipeDiagnostic() {
  try {
    sessionStorage.removeItem(EDGE_SWIPE_DIAGNOSTIC_KEY);
    window.dispatchEvent(new Event(EDGE_SWIPE_DIAGNOSTIC_EVENT));
  } catch {
    // Clearing a temporary diagnostic must not affect workspace gestures.
  }
}
