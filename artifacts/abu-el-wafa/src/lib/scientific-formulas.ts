import { evaluate, type CalcVars } from './calc';

export type FormulaLanguage = 'ar' | 'en';
export type FormulaSubject = 'physics' | 'chemistry';
export type FormulaLevel = 'preparatory' | 'secondary';
export type LocalizedText = { ar: string; en: string };

export interface FormulaVariable {
  id: string;
  symbol: string;
  name: LocalizedText;
  unit: LocalizedText;
  minimum?: number;
  minimumExclusive?: boolean;
  defaultValue?: number;
}

export interface FormulaSolution {
  /** Safe math expression evaluated by the existing parser with A, B, C, D, x bindings. */
  expression: string;
  /** The same expression in formula variable IDs, used for readable worked steps. */
  displayExpression: string;
  /** Values bound to A, B, C, D, x, in order. */
  args: string[];
}

export interface ScientificFormula {
  id: string;
  subject: FormulaSubject;
  topic: LocalizedText;
  levels: FormulaLevel[];
  title: LocalizedText;
  explanation: LocalizedText;
  relatedTopic: LocalizedText;
  equation: { left: string; right: string };
  variables: FormulaVariable[];
  solutions: Record<string, FormulaSolution>;
  example: { target: string; values: Record<string, number>; answer: number };
  source: { title: string; url: string };
  note?: LocalizedText;
}

const variable = (
  id: string,
  symbol: string,
  ar: string,
  en: string,
  unitAr: string,
  unitEn: string,
  minimum?: number,
  minimumExclusive = false,
  defaultValue?: number,
): FormulaVariable => ({
  id,
  symbol,
  name: { ar, en },
  unit: { ar: unitAr, en: unitEn },
  ...(minimum === undefined ? {} : { minimum, minimumExclusive }),
  ...(defaultValue === undefined ? {} : { defaultValue }),
});

const solution = (expression: string, displayExpression: string, ...args: string[]): FormulaSolution => ({
  expression,
  displayExpression,
  args,
});

const PHYSICS_LEVELS: FormulaLevel[] = ['preparatory', 'secondary'];
const SECONDARY: FormulaLevel[] = ['secondary'];

export const SCIENTIFIC_FORMULAS: ScientificFormula[] = [
  {
    id: 'average-speed',
    subject: 'physics',
    topic: { ar: 'الحركة', en: 'Motion' },
    levels: PHYSICS_LEVELS,
    title: { ar: 'السرعة المتوسطة', en: 'Average speed' },
    explanation: {
      ar: 'السرعة المتوسطة هي المسافة المقطوعة مقسومة على الزمن المستغرق. أدخل المسافة بالأمتار والزمن بالثواني.',
      en: 'Average speed is the distance traveled divided by the elapsed time. Enter distance in meters and time in seconds.',
    },
    relatedTopic: { ar: 'المسافة والزمن والسرعة', en: 'Distance, time, and speed' },
    equation: { left: 'speed', right: 'distance / time' },
    variables: [
      variable('speed', 'v', 'السرعة', 'Speed', 'م/ث', 'm/s', 0),
      variable('distance', 'd', 'المسافة', 'Distance', 'م', 'm', 0),
      variable('time', 't', 'الزمن', 'Time', 'ث', 's', 0, true),
    ],
    solutions: {
      speed: solution('A / B', 'distance / time', 'distance', 'time'),
      distance: solution('A * B', 'speed * time', 'speed', 'time'),
      time: solution('A / B', 'distance / speed', 'distance', 'speed'),
    },
    example: { target: 'speed', values: { distance: 100, time: 20 }, answer: 5 },
    source: {
      title: 'OpenStax College Physics 2e, §2.3',
      url: 'https://openstax.org/books/college-physics-2e/pages/2-3-time-velocity-and-speed',
    },
  },
  {
    id: 'acceleration',
    subject: 'physics',
    topic: { ar: 'الحركة', en: 'Motion' },
    levels: SECONDARY,
    title: { ar: 'التسارع المتوسط', en: 'Average acceleration' },
    explanation: {
      ar: 'التسارع هو التغيّر في السرعة مقسومًا على الزمن. يمكن أن تكون قيمة التسارع سالبة عندما تقل السرعة في الاتجاه الموجب المختار.',
      en: 'Acceleration is the change in velocity divided by elapsed time. It may be negative when velocity decreases in the chosen positive direction.',
    },
    relatedTopic: { ar: 'تغيّر السرعة مع الزمن', en: 'Change in velocity over time' },
    equation: { left: 'acceleration', right: '(finalVelocity - initialVelocity) / time' },
    variables: [
      variable('acceleration', 'a', 'التسارع', 'Acceleration', 'م/ث²', 'm/s²'),
      variable('finalVelocity', 'v', 'السرعة النهائية', 'Final velocity', 'م/ث', 'm/s'),
      variable('initialVelocity', 'v₀', 'السرعة الابتدائية', 'Initial velocity', 'م/ث', 'm/s'),
      variable('time', 't', 'الزمن', 'Time', 'ث', 's', 0, true),
    ],
    solutions: {
      acceleration: solution('(A - B) / C', '(finalVelocity - initialVelocity) / time', 'finalVelocity', 'initialVelocity', 'time'),
      finalVelocity: solution('A + B * C', 'initialVelocity + acceleration * time', 'initialVelocity', 'acceleration', 'time'),
      initialVelocity: solution('A - B * C', 'finalVelocity - acceleration * time', 'finalVelocity', 'acceleration', 'time'),
      time: solution('(A - B) / C', '(finalVelocity - initialVelocity) / acceleration', 'finalVelocity', 'initialVelocity', 'acceleration'),
    },
    example: { target: 'acceleration', values: { finalVelocity: 20, initialVelocity: 8, time: 4 }, answer: 3 },
    source: {
      title: 'OpenStax College Physics 2e, §2.4',
      url: 'https://openstax.org/books/college-physics-2e/pages/2-4-acceleration',
    },
  },
  {
    id: 'newtons-second-law',
    subject: 'physics',
    topic: { ar: 'القوى والحركة', en: 'Forces and motion' },
    levels: SECONDARY,
    title: { ar: 'قانون نيوتن الثاني', en: "Newton's second law" },
    explanation: {
      ar: 'محصلة القوة تساوي الكتلة مضروبة في التسارع. أدخل الكتلة بالكيلوغرام والتسارع بالمتر لكل ثانية مربعة.',
      en: 'The net force equals mass multiplied by acceleration. Enter mass in kilograms and acceleration in meters per second squared.',
    },
    relatedTopic: { ar: 'القوة والكتلة والتسارع', en: 'Force, mass, and acceleration' },
    equation: { left: 'force', right: 'mass * acceleration' },
    variables: [
      variable('force', 'F', 'القوة المحصلة', 'Net force', 'نيوتن (N)', 'newtons (N)'),
      variable('mass', 'm', 'الكتلة', 'Mass', 'كغ', 'kg', 0, true),
      variable('acceleration', 'a', 'التسارع', 'Acceleration', 'م/ث²', 'm/s²'),
    ],
    solutions: {
      force: solution('A * B', 'mass * acceleration', 'mass', 'acceleration'),
      mass: solution('A / B', 'force / acceleration', 'force', 'acceleration'),
      acceleration: solution('A / B', 'force / mass', 'force', 'mass'),
    },
    example: { target: 'force', values: { mass: 4, acceleration: 3 }, answer: 12 },
    source: {
      title: "OpenStax Physics, §4.3 Newton's Second Law",
      url: 'https://openstax.org/books/physics/pages/4-3-newtons-second-law-of-motion',
    },
  },
  {
    id: 'density',
    subject: 'physics',
    topic: { ar: 'خواص المادة', en: 'Properties of matter' },
    levels: PHYSICS_LEVELS,
    title: { ar: 'الكثافة', en: 'Density' },
    explanation: {
      ar: 'الكثافة هي كتلة المادة لكل وحدة حجم. استخدم وحدات الكتلة والحجم الموضحة حتى تظهر وحدة الكثافة الصحيحة.',
      en: 'Density is the mass of a substance per unit volume. Use the displayed mass and volume units to obtain the corresponding density unit.',
    },
    relatedTopic: { ar: 'الكتلة والحجم', en: 'Mass and volume' },
    equation: { left: 'density', right: 'mass / volume' },
    variables: [
      variable('density', 'ρ', 'الكثافة', 'Density', 'كغ/م³', 'kg/m³', 0),
      variable('mass', 'm', 'الكتلة', 'Mass', 'كغ', 'kg', 0, true),
      variable('volume', 'V', 'الحجم', 'Volume', 'م³', 'm³', 0, true),
    ],
    solutions: {
      density: solution('A / B', 'mass / volume', 'mass', 'volume'),
      mass: solution('A * B', 'density * volume', 'density', 'volume'),
      volume: solution('A / B', 'mass / density', 'mass', 'density'),
    },
    example: { target: 'density', values: { mass: 2, volume: 0.001 }, answer: 2000 },
    source: {
      title: 'OpenStax College Physics 2e, §11.2 Density',
      url: 'https://openstax.org/books/college-physics-2e/pages/11-2-density',
    },
  },
  {
    id: 'pressure',
    subject: 'physics',
    topic: { ar: 'الموائع والضغط', en: 'Fluids and pressure' },
    levels: SECONDARY,
    title: { ar: 'الضغط', en: 'Pressure' },
    explanation: {
      ar: 'الضغط يساوي القوة العمودية على السطح مقسومة على مساحة السطح. يُحسب هنا بوحدة الباسكال عندما تكون القوة بالنيوتن والمساحة بالمتر المربع.',
      en: 'Pressure is the perpendicular force on a surface divided by its area. The result is in pascals when force is in newtons and area is in square meters.',
    },
    relatedTopic: { ar: 'القوة والمساحة', en: 'Force and area' },
    equation: { left: 'pressure', right: 'force / area' },
    variables: [
      variable('pressure', 'p', 'الضغط', 'Pressure', 'باسكال (Pa)', 'pascals (Pa)', 0),
      variable('force', 'F', 'القوة العمودية', 'Perpendicular force', 'نيوتن (N)', 'newtons (N)', 0),
      variable('area', 'A', 'المساحة', 'Area', 'م²', 'm²', 0, true),
    ],
    solutions: {
      pressure: solution('A / B', 'force / area', 'force', 'area'),
      force: solution('A * B', 'pressure * area', 'pressure', 'area'),
      area: solution('A / B', 'force / pressure', 'force', 'pressure'),
    },
    example: { target: 'pressure', values: { force: 100, area: 2 }, answer: 50 },
    source: {
      title: 'OpenStax College Physics 2e, §11.3 Pressure',
      url: 'https://openstax.org/books/college-physics-2e/pages/11-3-pressure',
    },
  },
  {
    id: 'work',
    subject: 'physics',
    topic: { ar: 'الشغل والطاقة', en: 'Work and energy' },
    levels: SECONDARY,
    title: { ar: 'الشغل عندما تكون القوة في اتجاه الإزاحة', en: 'Work when force points along displacement' },
    explanation: {
      ar: 'عندما تكون القوة في اتجاه الإزاحة (زاوية صفر)، يساوي الشغل مقدار القوة مضروبًا في الإزاحة. إذا اختلف الاتجاه، فيلزم إدخال الزاوية واستخدام علاقة مختلفة.',
      en: 'When force points in the same direction as displacement (zero angle), work equals force magnitude times displacement. For other directions, the angle must be included in a different relation.',
    },
    relatedTopic: { ar: 'القوة والإزاحة والطاقة', en: 'Force, displacement, and energy' },
    equation: { left: 'work', right: 'force * distance' },
    variables: [
      variable('work', 'W', 'الشغل', 'Work', 'جول (J)', 'joules (J)', 0),
      variable('force', 'F', 'القوة الموازية للإزاحة', 'Force parallel to displacement', 'نيوتن (N)', 'newtons (N)', 0),
      variable('distance', 'd', 'الإزاحة', 'Displacement', 'م', 'm', 0),
    ],
    solutions: {
      work: solution('A * B', 'force * distance', 'force', 'distance'),
      force: solution('A / B', 'work / distance', 'work', 'distance'),
      distance: solution('A / B', 'work / force', 'work', 'force'),
    },
    example: { target: 'work', values: { force: 20, distance: 3 }, answer: 60 },
    source: {
      title: 'OpenStax Physics, §9.1 Work, Power, and the Work–Energy Theorem',
      url: 'https://openstax.org/books/physics/pages/9-1-work-power-and-the-work-energy-theorem',
    },
    note: {
      ar: 'الصيغة W = Fd هنا تفترض أن القوة والإزاحة في الاتجاه نفسه.',
      en: 'The formula W = Fd here assumes force and displacement point in the same direction.',
    },
  },
  {
    id: 'kinetic-energy',
    subject: 'physics',
    topic: { ar: 'الشغل والطاقة', en: 'Work and energy' },
    levels: SECONDARY,
    title: { ar: 'طاقة الحركة', en: 'Kinetic energy' },
    explanation: {
      ar: 'تعتمد طاقة الحركة على كتلة الجسم ومربع سرعته. مضاعفة السرعة تجعل طاقة الحركة أربعة أمثالها عند ثبات الكتلة.',
      en: 'Kinetic energy depends on an object’s mass and the square of its speed. Doubling speed quadruples kinetic energy when mass is unchanged.',
    },
    relatedTopic: { ar: 'الكتلة والسرعة والطاقة', en: 'Mass, speed, and energy' },
    equation: { left: 'kineticEnergy', right: '(mass * speed^2) / 2' },
    variables: [
      variable('kineticEnergy', 'Eₖ', 'طاقة الحركة', 'Kinetic energy', 'جول (J)', 'joules (J)', 0),
      variable('mass', 'm', 'الكتلة', 'Mass', 'كغ', 'kg', 0, true),
      variable('speed', 'v', 'السرعة', 'Speed', 'م/ث', 'm/s', 0),
    ],
    solutions: {
      kineticEnergy: solution('(A * B ^ 2) / 2', '(mass * speed^2) / 2', 'mass', 'speed'),
      mass: solution('(2 * A) / B ^ 2', '(2 * kineticEnergy) / speed^2', 'kineticEnergy', 'speed'),
      speed: solution('sqrt((2 * A) / B)', 'sqrt((2 * kineticEnergy) / mass)', 'kineticEnergy', 'mass'),
    },
    example: { target: 'kineticEnergy', values: { mass: 2, speed: 3 }, answer: 9 },
    source: {
      title: 'OpenStax University Physics Volume 1, §7.2 Kinetic Energy',
      url: 'https://openstax.org/books/university-physics-volume-1/pages/7-2-kinetic-energy',
    },
  },
  {
    id: 'gravitational-potential-energy',
    subject: 'physics',
    topic: { ar: 'الشغل والطاقة', en: 'Work and energy' },
    levels: SECONDARY,
    title: { ar: 'طاقة وضع الجاذبية قرب سطح الأرض', en: 'Gravitational potential energy near Earth’s surface' },
    explanation: {
      ar: 'قرب سطح الأرض، تساوي طاقة الوضع الكتلة مضروبة في تسارع الجاذبية والارتفاع عن مستوى مرجعي. قيمة g الافتراضية 9.81 م/ث².',
      en: 'Near Earth’s surface, gravitational potential energy is mass times gravitational acceleration times height above a reference level. The default value of g is 9.81 m/s².',
    },
    relatedTopic: { ar: 'الكتلة والجاذبية والارتفاع', en: 'Mass, gravity, and height' },
    equation: { left: 'potentialEnergy', right: 'mass * gravity * height' },
    variables: [
      variable('potentialEnergy', 'Eₚ', 'طاقة الوضع', 'Potential energy', 'جول (J)', 'joules (J)', 0),
      variable('mass', 'm', 'الكتلة', 'Mass', 'كغ', 'kg', 0, true),
      variable('gravity', 'g', 'تسارع الجاذبية', 'Gravitational acceleration', 'م/ث²', 'm/s²', 0, true, 9.81),
      variable('height', 'h', 'الارتفاع', 'Height', 'م', 'm', 0),
    ],
    solutions: {
      potentialEnergy: solution('A * B * C', 'mass * gravity * height', 'mass', 'gravity', 'height'),
      mass: solution('A / (B * C)', 'potentialEnergy / (gravity * height)', 'potentialEnergy', 'gravity', 'height'),
      gravity: solution('A / (B * C)', 'potentialEnergy / (mass * height)', 'potentialEnergy', 'mass', 'height'),
      height: solution('A / (B * C)', 'potentialEnergy / (mass * gravity)', 'potentialEnergy', 'mass', 'gravity'),
    },
    example: { target: 'potentialEnergy', values: { mass: 2, gravity: 9.81, height: 5 }, answer: 98.1 },
    source: {
      title: 'OpenStax College Physics 2e, §7.3 Gravitational Potential Energy',
      url: 'https://openstax.org/books/college-physics-2e/pages/7-3-gravitational-potential-energy',
    },
  },
  {
    id: 'ohms-law',
    subject: 'physics',
    topic: { ar: 'الكهرباء', en: 'Electricity' },
    levels: SECONDARY,
    title: { ar: 'قانون أوم', en: "Ohm's law" },
    explanation: {
      ar: 'في العنصر الأومي، يساوي فرق الجهد شدة التيار مضروبة في المقاومة. أدخل التيار بالأمبير والمقاومة بالأوم.',
      en: 'For an ohmic component, voltage equals current multiplied by resistance. Enter current in amperes and resistance in ohms.',
    },
    relatedTopic: { ar: 'فرق الجهد والتيار والمقاومة', en: 'Voltage, current, and resistance' },
    equation: { left: 'voltage', right: 'current * resistance' },
    variables: [
      variable('voltage', 'V', 'فرق الجهد', 'Voltage', 'فولت (V)', 'volts (V)'),
      variable('current', 'I', 'شدة التيار', 'Current', 'أمبير (A)', 'amperes (A)'),
      variable('resistance', 'R', 'المقاومة', 'Resistance', 'أوم (Ω)', 'ohms (Ω)', 0, true),
    ],
    solutions: {
      voltage: solution('A * B', 'current * resistance', 'current', 'resistance'),
      current: solution('A / B', 'voltage / resistance', 'voltage', 'resistance'),
      resistance: solution('A / B', 'voltage / current', 'voltage', 'current'),
    },
    example: { target: 'voltage', values: { current: 2, resistance: 6 }, answer: 12 },
    source: {
      title: "OpenStax Physics, §19.1 Ohm's Law",
      url: 'https://openstax.org/books/physics/pages/19-1-ohms-law',
    },
  },
  {
    id: 'electric-power',
    subject: 'physics',
    topic: { ar: 'الكهرباء', en: 'Electricity' },
    levels: SECONDARY,
    title: { ar: 'القدرة الكهربائية', en: 'Electric power' },
    explanation: {
      ar: 'في دائرة كهربائية، تساوي القدرة الكهربائية فرق الجهد مضروبًا في شدة التيار.',
      en: 'In an electric circuit, electric power equals voltage multiplied by current.',
    },
    relatedTopic: { ar: 'القدرة وفرق الجهد والتيار', en: 'Power, voltage, and current' },
    equation: { left: 'power', right: 'voltage * current' },
    variables: [
      variable('power', 'P', 'القدرة', 'Power', 'واط (W)', 'watts (W)'),
      variable('voltage', 'V', 'فرق الجهد', 'Voltage', 'فولت (V)', 'volts (V)'),
      variable('current', 'I', 'شدة التيار', 'Current', 'أمبير (A)', 'amperes (A)'),
    ],
    solutions: {
      power: solution('A * B', 'voltage * current', 'voltage', 'current'),
      voltage: solution('A / B', 'power / current', 'power', 'current'),
      current: solution('A / B', 'power / voltage', 'power', 'voltage'),
    },
    example: { target: 'power', values: { voltage: 12, current: 2 }, answer: 24 },
    source: {
      title: 'OpenStax Physics, §19.4 Electric Power',
      url: 'https://openstax.org/books/physics/pages/19-4-electric-power',
    },
  },
  {
    id: 'molarity',
    subject: 'chemistry',
    topic: { ar: 'المحاليل والتركيز', en: 'Solutions and concentration' },
    levels: SECONDARY,
    title: { ar: 'التركيز المولاري', en: 'Molarity' },
    explanation: {
      ar: 'المولارية هي كمية المادة المذابة بالمول مقسومة على حجم المحلول باللتر. أدخل الحجم باللتر لا بالمليلتر.',
      en: 'Molarity is the amount of dissolved substance in moles divided by solution volume in liters. Enter liters, not milliliters.',
    },
    relatedTopic: { ar: 'كمية المذاب وحجم المحلول', en: 'Amount of solute and solution volume' },
    equation: { left: 'molarity', right: 'moles / volume' },
    variables: [
      variable('molarity', 'M', 'التركيز المولاري', 'Molarity', 'مول/لتر (mol/L)', 'moles per liter (mol/L)', 0),
      variable('moles', 'n', 'كمية المادة', 'Amount of substance', 'مول (mol)', 'moles (mol)', 0),
      variable('volume', 'V', 'حجم المحلول', 'Solution volume', 'لتر (L)', 'liters (L)', 0, true),
    ],
    solutions: {
      molarity: solution('A / B', 'moles / volume', 'moles', 'volume'),
      moles: solution('A * B', 'molarity * volume', 'molarity', 'volume'),
      volume: solution('A / B', 'moles / molarity', 'moles', 'molarity'),
    },
    example: { target: 'molarity', values: { moles: 0.5, volume: 2 }, answer: 0.25 },
    source: {
      title: 'OpenStax Chemistry 2e, §3.3 Molarity',
      url: 'https://openstax.org/books/chemistry-2e/pages/3-3-molarity',
    },
  },
  {
    id: 'moles-from-mass',
    subject: 'chemistry',
    topic: { ar: 'كمية المادة', en: 'Amount of substance' },
    levels: SECONDARY,
    title: { ar: 'كمية المادة من الكتلة', en: 'Amount of substance from mass' },
    explanation: {
      ar: 'كمية المادة بالمول تساوي كتلة العينة مقسومة على كتلتها المولية. يجب أن تتطابق وحدات الكتلة في البسط والمقام.',
      en: 'The amount in moles equals sample mass divided by molar mass. The mass units in the numerator and denominator must match.',
    },
    relatedTopic: { ar: 'الكتلة المولية والمول', en: 'Molar mass and the mole' },
    equation: { left: 'moles', right: 'mass / molarMass' },
    variables: [
      variable('moles', 'n', 'كمية المادة', 'Amount of substance', 'مول (mol)', 'moles (mol)', 0),
      variable('mass', 'm', 'كتلة العينة', 'Sample mass', 'غرام (g)', 'grams (g)', 0, true),
      variable('molarMass', 'Mₘ', 'الكتلة المولية', 'Molar mass', 'غ/مول (g/mol)', 'grams per mole (g/mol)', 0, true),
    ],
    solutions: {
      moles: solution('A / B', 'mass / molarMass', 'mass', 'molarMass'),
      mass: solution('A * B', 'moles * molarMass', 'moles', 'molarMass'),
      molarMass: solution('A / B', 'mass / moles', 'mass', 'moles'),
    },
    example: { target: 'moles', values: { mass: 18, molarMass: 18 }, answer: 1 },
    source: {
      title: 'OpenStax Chemistry 2e, §3.1 Formula Mass and the Mole Concept',
      url: 'https://openstax.org/books/chemistry-2e/pages/3-1-formula-mass-and-the-mole-concept',
    },
  },
];

export type FormulaCalculationErrorCode =
  | 'formula-not-found'
  | 'unsupported-unknown'
  | 'missing-value'
  | 'invalid-value'
  | 'value-out-of-range'
  | 'undefined-result';

export class FormulaCalculationError extends Error {
  constructor(readonly code: FormulaCalculationErrorCode) {
    super(code);
    this.name = 'FormulaCalculationError';
  }
}

export type FormulaInputValues = Record<string, string | number | undefined>;

export interface FormulaCalculation {
  formula: ScientificFormula;
  target: FormulaVariable;
  value: number;
  rearrangedExpression: string;
  substitutionExpression: string;
  knownValues: Record<string, number>;
}

function parseFormulaNumber(value: string | number | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string' || !value.trim()) return NaN;
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  const normalized = value.trim()
    .replace(/[٠-٩]/g, (digit) => String(arabicDigits.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(persianDigits.indexOf(digit)))
    .replace(/[٫٬]/g, (separator) => separator === '٫' ? '.' : '');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) return NaN;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function replaceFormulaTokens(expression: string, formula: ScientificFormula, values?: Record<string, number>) {
  const replacements = formula.variables
    .map((entry) => ({
      token: entry.id,
      value: values && Object.prototype.hasOwnProperty.call(values, entry.id)
        ? String(values[entry.id])
        : entry.symbol,
    }))
    .sort((left, right) => right.token.length - left.token.length);
  return replacements.reduce((source, replacement) => (
    source.replace(new RegExp(`\\b${replacement.token}\\b`, 'g'), replacement.value)
  ), expression);
}

export function findScientificFormula(id: string) {
  return SCIENTIFIC_FORMULAS.find((formula) => formula.id === id) ?? null;
}

export function formatFormulaExpression(formula: ScientificFormula, expression: string, values?: Record<string, number>) {
  return replaceFormulaTokens(expression, formula, values);
}

export function calculateScientificFormula(
  formulaId: string,
  targetId: string,
  inputValues: FormulaInputValues,
): FormulaCalculation {
  const formula = findScientificFormula(formulaId);
  if (!formula) throw new FormulaCalculationError('formula-not-found');
  const target = formula.variables.find((entry) => entry.id === targetId);
  const solutionForTarget = formula.solutions[targetId];
  if (!target || !solutionForTarget) throw new FormulaCalculationError('unsupported-unknown');

  const knownValues: Record<string, number> = {};
  for (const entry of formula.variables) {
    if (entry.id === targetId) continue;
    if (!Object.prototype.hasOwnProperty.call(inputValues, entry.id)) {
      throw new FormulaCalculationError('missing-value');
    }
    const value = parseFormulaNumber(inputValues[entry.id]);
    if (!Number.isFinite(value)) throw new FormulaCalculationError('invalid-value');
    if (entry.minimum !== undefined
      && (value < entry.minimum || (entry.minimumExclusive && value === entry.minimum))) {
      throw new FormulaCalculationError('value-out-of-range');
    }
    knownValues[entry.id] = value;
  }

  const bindings = solutionForTarget.args.map((id) => {
    const value = knownValues[id];
    if (!Number.isFinite(value)) throw new FormulaCalculationError('missing-value');
    return value;
  });
  const variables: CalcVars = {
    Ans: 0,
    M: 0,
    A: bindings[0] ?? 0,
    B: bindings[1] ?? 0,
    C: bindings[2] ?? 0,
    D: bindings[3] ?? 0,
    x: bindings[4] ?? 0,
  };

  let value: number;
  try {
    value = evaluate(solutionForTarget.expression, 'rad', variables);
  } catch {
    throw new FormulaCalculationError('undefined-result');
  }
  if (!Number.isFinite(value)) throw new FormulaCalculationError('undefined-result');
  if (target.minimum !== undefined
    && (value < target.minimum || (target.minimumExclusive && value === target.minimum))) {
    throw new FormulaCalculationError('value-out-of-range');
  }

  return {
    formula,
    target,
    value,
    rearrangedExpression: formatFormulaExpression(formula, solutionForTarget.displayExpression),
    substitutionExpression: formatFormulaExpression(formula, solutionForTarget.displayExpression, knownValues),
    knownValues,
  };
}

export function formulaCalculationErrorMessage(code: FormulaCalculationErrorCode, language: FormulaLanguage) {
  const messages: Record<FormulaCalculationErrorCode, LocalizedText> = {
    'formula-not-found': { ar: 'لم يتم العثور على هذه الصيغة.', en: 'This formula could not be found.' },
    'unsupported-unknown': { ar: 'لا يمكن إيجاد هذا الرمز من هذه الصيغة.', en: 'This formula cannot solve for that symbol.' },
    'missing-value': { ar: 'أدخل قيمة صحيحة لكل خانة ظاهرة.', en: 'Enter a valid value in every visible field.' },
    'invalid-value': { ar: 'أدخل أرقامًا صحيحة فقط، مثل 12 أو 3.5.', en: 'Enter a valid number, such as 12 or 3.5.' },
    'value-out-of-range': { ar: 'القيمة خارج المجال المقبول لهذه الكمية.', en: 'That value is outside the allowed range for this quantity.' },
    'undefined-result': { ar: 'لا يمكن إيجاد نتيجة منتهية بهذه القيم؛ تحقق من القسمة على صفر ومجال الصيغة.', en: 'These values do not produce a finite result; check for division by zero and the formula domain.' },
  };
  return messages[code][language];
}
