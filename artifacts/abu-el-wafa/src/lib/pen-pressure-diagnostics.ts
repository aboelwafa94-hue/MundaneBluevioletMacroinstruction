export const PEN_PRESSURE_REPORTS_KEY = 'aew:pen-pressure-input-reports:v1';

export type PointerInputKind = 'pen' | 'mouse' | 'touch' | 'unknown';
export type PressureInputStatus = 'variable' | 'not-variable' | 'not-applicable';
export interface PressureInputReport {
  pointerType: PointerInputKind;
  min: number | null;
  max: number | null;
  samples: number;
  status: PressureInputStatus;
  testedAt: number;
}
export type PressureInputReports = Partial<Record<PointerInputKind, PressureInputReport>>;

export function normalizePointerType(value: unknown): PointerInputKind {
  return value === 'pen' || value === 'mouse' || value === 'touch' ? value : 'unknown';
}

export function pressureReportForInput(pointerTypeValue: unknown, pressures: number[], testedAt = Date.now()): PressureInputReport {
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
  };
}

export function mergePressureInputReport(
  reports: PressureInputReports,
  report: PressureInputReport,
): PressureInputReports {
  return { ...reports, [report.pointerType]: report };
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
    };
  }
  return output;
}
