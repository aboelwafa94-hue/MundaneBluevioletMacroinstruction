export const CALCULATOR_THEMES = [
  { id: 'neutral', ar: 'محايد فاتح', en: 'Neutral light' },
  { id: 'violet', ar: 'بنفسجي', en: 'Violet' },
  { id: 'clear-teal', ar: 'تركواز صافي', en: 'Clear teal' },
  { id: 'indigo-charcoal', ar: 'نيلي فحمي', en: 'Indigo charcoal' },
] as const;

export type CalculatorTheme = (typeof CALCULATOR_THEMES)[number]['id'];

export function normalizeCalculatorTheme(value: unknown): CalculatorTheme {
  return CALCULATOR_THEMES.some((theme) => theme.id === value)
    ? value as CalculatorTheme
    : 'neutral';
}
