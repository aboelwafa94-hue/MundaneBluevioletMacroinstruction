import { INPUT_DEVICE_PROFILE_VALUES, type InputDeviceProfile } from './input-adapters';

export const PEN_PRESSURE_REPORTS_KEY = 'aew:pen-pressure-input-reports:v1';
export const PEN_DEVICE_PRESSURE_REPORTS_KEY = 'aew:pen-pressure-device-reports:v1';

export type PointerInputKind = 'pen' | 'mouse' | 'touch' | 'unknown';
export type PressureInputStatus = 'variable' | 'not-variable' | 'not-applicable';
export interface PressureInputReport {
  pointerType: PointerInputKind;
  min: number | null;
  max: number | null;
  samples: number;
  status: PressureInputStatus;
  testedAt: number;
  tiltObserved?: boolean;
  hoverObserved?: boolean;
}
export type PressureInputReports = Partial<Record<PointerInputKind, PressureInputReport>>;
export type DevicePressureInputReports = Partial<Record<InputDeviceProfile, PressureInputReports>>;

export function normalizePointerType(value: unknown): PointerInputKind {
  return value === 'pen' || value === 'mouse' || value === 'touch' ? value : 'unknown';
}

export function pressureReportForInput(
  pointerTypeValue: unknown,
  pressures: number[],
  testedAt = Date.now(),
  observed?: { tiltObserved?: boolean; hoverObserved?: boolean },
): PressureInputReport {
  const pointerType = normalizePointerType(pointerTypeValue);
  const valid = pressures.filter((value) => Number.isFinite(value) && value >= 0 && value <= 1);
  const min = valid.length ? Math.min(...valid) : null;
  const max = valid.length ? Math.max(...valid) : null;
  const variable = pointerType === 'pen' && min != null && max != null && max - min >= 0.035;
  return {
    pointerType,
    min,
    max,
    samples: valid.length,
    status: pointerType !== 'pen' ? 'not-applicable' : variable ? 'variable' : 'not-variable',
    testedAt,
    ...(observed?.tiltObserved === true ? { tiltObserved: true } : {}),
    ...(observed?.hoverObserved === true ? { hoverObserved: true } : {}),
  };
}

export function mergePressureInputReport(
  reports: PressureInputReports,
  report: PressureInputReport,
): PressureInputReports {
  const previous = reports[report.pointerType];
  const min = report.min ?? previous?.min ?? null;
  const max = report.max ?? previous?.max ?? null;
  const samples = Math.max(report.samples, previous?.samples ?? 0);
  const variable = report.pointerType === 'pen' && min != null && max != null && max - min >= 0.035;
  return {
    ...reports,
    [report.pointerType]: {
      ...previous,
      ...report,
      min,
      max,
      samples,
      status: report.pointerType !== 'pen' ? 'not-applicable' : variable ? 'variable' : 'not-variable',
      ...(previous?.tiltObserved || report.tiltObserved ? { tiltObserved: true } : {}),
      ...(previous?.hoverObserved || report.hoverObserved ? { hoverObserved: true } : {}),
    },
  };
}

export function mergeDevicePressureInputReport(
  reports: DevicePressureInputReports,
  profile: InputDeviceProfile,
  report: PressureInputReport,
): DevicePressureInputReports {
  return {
    ...reports,
    [profile]: mergePressureInputReport(reports[profile] ?? {}, report),
  };
}

export function normalizePressureInputReports(value: unknown): PressureInputReports {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const input = value as Record<string, unknown>;
  const output: PressureInputReports = {};
  for (const pointerType of ['pen', 'mouse', 'touch', 'unknown'] as const) {
    const item = input[pointerType];
    if (!item || typeof item !== 'object') continue;
    const report = item as Record<string, unknown>;
    const min = typeof report.min === 'number' && Number.isFinite(report.min) ? Math.max(0, Math.min(1, report.min)) : null;
    const max = typeof report.max === 'number' && Number.isFinite(report.max) ? Math.max(0, Math.min(1, report.max)) : null;
    const status = pointerType !== 'pen'
      ? 'not-applicable'
      : min != null && max != null && max - min >= 0.035 ? 'variable' : 'not-variable';
    output[pointerType] = {
      pointerType,
      min,
      max,
      samples: typeof report.samples === 'number' && Number.isFinite(report.samples) ? Math.max(0, Math.floor(report.samples)) : 0,
      status,
      testedAt: typeof report.testedAt === 'number' && Number.isFinite(report.testedAt) ? report.testedAt : 0,
      ...(report.tiltObserved === true ? { tiltObserved: true } : {}),
      ...(report.hoverObserved === true ? { hoverObserved: true } : {}),
    };
  }
  return output;
}

export function normalizeDevicePressureInputReports(value: unknown, legacyValue?: unknown): DevicePressureInputReports {
  const input = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const output: DevicePressureInputReports = {};
  for (const profile of INPUT_DEVICE_PROFILE_VALUES) {
    if (input[profile] !== undefined) output[profile] = normalizePressureInputReports(input[profile]);
  }
  if (!Object.keys(output).length && legacyValue !== undefined) {
    const legacy = normalizePressureInputReports(legacyValue);
    if (Object.keys(legacy).length) output.auto = legacy;
  }
  return output;
}
