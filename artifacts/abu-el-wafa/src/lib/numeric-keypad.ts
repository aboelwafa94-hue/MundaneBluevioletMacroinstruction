export type NumericEntryMode = 'digits' | 'decimal' | 'page-list';
export type NumericEntryKey = string | 'clear' | 'backspace' | 'toggle-sign';

export function numericEntryMode(input: {
  type: string;
  inputMode?: string;
  pageList?: boolean;
}) : NumericEntryMode | null {
  if (input.pageList) return 'page-list';
  if (input.inputMode === 'numeric') return 'digits';
  if (input.type === 'number' || input.inputMode === 'decimal') return 'decimal';
  return null;
}

export function updateNumericDraft(
  current: string,
  key: NumericEntryKey,
  mode: NumericEntryMode,
  replace = false,
): string {
  const value = replace ? '' : current;
  if (key === 'clear') return '';
  if (key === 'backspace') return value.slice(0, -1);
  if (key === 'toggle-sign') {
    if (mode !== 'decimal') return value;
    return value.startsWith('-') ? value.slice(1) : `-${value}`;
  }
  if (/^\d$/.test(key)) return `${value}${key}`;
  if (key === '.' && mode === 'decimal' && !value.includes('.')) return value ? `${value}.` : '0.';
  if (key === ',' && mode === 'page-list') return value && !/[,-]$/.test(value) ? `${value},` : value;
  if (key === '-' && mode === 'page-list') return value && !/[,-]$/.test(value) ? `${value}-` : value;
  return value;
}

export function isCompleteNumericValue(value: string) {
  return value === '' || /^-?(?:\d+|\d*\.\d+)$/.test(value);
}
