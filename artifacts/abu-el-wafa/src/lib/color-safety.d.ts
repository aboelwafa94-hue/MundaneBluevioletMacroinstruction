export const COLOR_RECOVERY_KEY: string;

export function isSupportedStoredColor(value: unknown): boolean;
export function normalizeStoredColor(value: unknown, fallback?: string): string;
export function colorValueType(value: unknown): string;
export function preserveInvalidColorSnapshot(input: {
  source: string;
  field: string;
  value: unknown;
  settingsJson: string;
  storage?: Storage;
}): boolean;
export function inspectAndPreserveInvalidColors(input: {
  storageKey: string;
  source: string;
  fields: string[];
  storage?: Storage;
}): Array<{ source: string; field: string; valueType: string }>;
