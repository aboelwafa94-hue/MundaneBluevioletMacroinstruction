export type CircuitPartKind = 'cell' | 'bulb' | 'switch' | 'resistor' | 'ammeter' | 'voltmeter' | 'terminal';
export type CircuitPresetId = 'closed' | 'open' | 'series' | 'parallel' | 'battery-count' | 'resistance';
export type CircuitRotation = 0 | 90 | 180 | 270;
export type CircuitLanguage = 'ar' | 'en';

export interface CircuitPart {
  id: string;
  kind: CircuitPartKind;
  x: number;
  y: number;
  rotation: CircuitRotation;
  voltage: number;
  resistance: number;
  closed: boolean;
}

export interface CircuitWire {
  id: string;
  fromPort: string;
  toPort: string;
}

export interface CircuitModel {
  parts: CircuitPart[];
  wires: CircuitWire[];
}

export interface CircuitPreset {
  id: CircuitPresetId;
  title: { ar: string; en: string };
  description: { ar: string; en: string };
}

export interface CircuitComponentResult {
  current: number;
  voltage: number;
  resistance: number;
  power: number;
}

export interface CircuitSolution {
  isClosed: boolean;
  current: number;
  voltage: number;
  equivalentResistance: number;
  componentResults: Record<string, CircuitComponentResult>;
  explanation: string[];
  warnings: string[];
}

const CELL_INTERNAL_RESISTANCE = 0.15;
const SWITCH_CLOSED_RESISTANCE = 0.001;
const AMMETER_RESISTANCE = 0.01;
const VOLTMETER_RESISTANCE = 1e8;
const MIN_LOAD_RESISTANCE = 0.1;
const MAX_LOAD_RESISTANCE = 1e6;
const PIVOT_EPSILON = 1e-13;
const CURRENT_EPSILON = 1e-9;
export const MAX_CIRCUIT_PARTS = 32;
export const MAX_CIRCUIT_WIRES = 64;

export const CIRCUIT_PRESETS: CircuitPreset[] = [
  {
    id: 'closed',
    title: { ar: 'دائرة مغلقة', en: 'Closed circuit' },
    description: { ar: 'خلية ومصباح ومفتاح مغلق.', en: 'A cell, bulb, and closed switch.' },
  },
  {
    id: 'open',
    title: { ar: 'دائرة مفتوحة', en: 'Open circuit' },
    description: { ar: 'افتح المفتاح لتلاحظ توقف التيار.', en: 'An open switch interrupts current.' },
  },
  {
    id: 'series',
    title: { ar: 'مصباحان على التوالي', en: 'Bulbs in series' },
    description: { ar: 'مسار واحد ومقاومة كلية أكبر.', en: 'One path with greater total resistance.' },
  },
  {
    id: 'parallel',
    title: { ar: 'مصباحان على التوازي', en: 'Bulbs in parallel' },
    description: { ar: 'فرعان مستقلان بين قطبي الخلية.', en: 'Two independent branches across the cell.' },
  },
  {
    id: 'battery-count',
    title: { ar: 'تغيير عدد الخلايا', en: 'Change cell count' },
    description: { ar: 'ثلاث خلايا موصلة على التوالي.', en: 'Three cells connected in series.' },
  },
  {
    id: 'resistance',
    title: { ar: 'تغيير المقاومة', en: 'Change resistance' },
    description: { ar: 'راقب أثر المقاومة الإضافية على التيار.', en: 'See how added resistance changes current.' },
  },
];

function makePart(
  id: string,
  kind: CircuitPartKind,
  x: number,
  y: number,
  patch: Partial<Omit<CircuitPart, 'id' | 'kind' | 'x' | 'y'>> = {},
): CircuitPart {
  return {
    id, kind, x, y, rotation: 0, voltage: kind === 'cell' ? 1.5 : 0,
    resistance: kind === 'bulb' ? 10
      : kind === 'resistor' ? 20
        : kind === 'cell' ? CELL_INTERNAL_RESISTANCE
          : kind === 'switch' ? SWITCH_CLOSED_RESISTANCE
            : kind === 'ammeter' ? AMMETER_RESISTANCE
              : kind === 'voltmeter' ? VOLTMETER_RESISTANCE : 0,
    closed: kind === 'switch',
    ...patch,
  };
}

const port = (partId: string, end: 'a' | 'b') => `${partId}:${end}`;

function wire(id: string, fromPart: string, fromEnd: 'a' | 'b', toPart: string, toEnd: 'a' | 'b') {
  return { id, fromPort: port(fromPart, fromEnd), toPort: port(toPart, toEnd) };
}

function closedPreset(): CircuitModel {
  const parts = [
    makePart('cell-1', 'cell', 130, 300, { rotation: 90 }),
    makePart('bulb-1', 'bulb', 510, 160),
    makePart('switch-1', 'switch', 510, 440, { closed: true }),
  ];
  const wires = [
    wire('wire-1', 'cell-1', 'a', 'bulb-1', 'a'),
    wire('wire-2', 'bulb-1', 'b', 'switch-1', 'a'),
    wire('wire-3', 'switch-1', 'b', 'cell-1', 'b'),
  ];
  return { parts, wires };
}

function twoBulbPreset(parallel: boolean): CircuitModel {
  const parts = [
    makePart('cell-1', 'cell', 120, 300, { rotation: 90, voltage: 1.5 }),
    makePart('bulb-1', 'bulb', 500, 200, { resistance: 10 }),
    makePart('bulb-2', 'bulb', 500, 400, { resistance: 10 }),
  ];
  const wires = parallel
    ? [
      wire('wire-1', 'cell-1', 'a', 'bulb-1', 'a'),
      wire('wire-2', 'cell-1', 'a', 'bulb-2', 'a'),
      wire('wire-3', 'bulb-1', 'b', 'cell-1', 'b'),
      wire('wire-4', 'bulb-2', 'b', 'cell-1', 'b'),
    ]
    : [
      wire('wire-1', 'cell-1', 'a', 'bulb-1', 'a'),
      wire('wire-2', 'bulb-1', 'b', 'bulb-2', 'a'),
      wire('wire-3', 'bulb-2', 'b', 'cell-1', 'b'),
    ];
  return { parts, wires };
}

export function createCircuitPreset(id: CircuitPresetId): CircuitModel {
  if (id === 'closed') return closedPreset();
  if (id === 'open') {
    const model = closedPreset();
    model.parts = model.parts.map((part) => part.id === 'switch-1' ? { ...part, closed: false } : part);
    return model;
  }
  if (id === 'series') return twoBulbPreset(false);
  if (id === 'parallel') return twoBulbPreset(true);
  if (id === 'battery-count') {
    const parts = [
      makePart('cell-1', 'cell', 260, 150, { voltage: 1.5 }),
      makePart('cell-2', 'cell', 500, 150, { voltage: 1.5 }),
      makePart('cell-3', 'cell', 740, 150, { voltage: 1.5 }),
      makePart('bulb-1', 'bulb', 500, 420, { resistance: 10 }),
    ];
    return {
      parts,
      wires: [
        wire('wire-1', 'cell-1', 'b', 'cell-2', 'a'),
        wire('wire-2', 'cell-2', 'b', 'cell-3', 'a'),
        wire('wire-3', 'cell-1', 'a', 'bulb-1', 'a'),
        wire('wire-4', 'bulb-1', 'b', 'cell-3', 'b'),
      ],
    };
  }
  const parts = [
    makePart('cell-1', 'cell', 130, 300, { rotation: 90, voltage: 6 }),
    makePart('resistor-1', 'resistor', 500, 160, { resistance: 22 }),
    makePart('bulb-1', 'bulb', 500, 440, { resistance: 10 }),
  ];
  return {
    parts,
    wires: [
      wire('wire-1', 'cell-1', 'a', 'resistor-1', 'a'),
      wire('wire-2', 'resistor-1', 'b', 'bulb-1', 'a'),
      wire('wire-3', 'bulb-1', 'b', 'cell-1', 'b'),
    ],
  };
}

export function getCircuitPortIds(part: CircuitPart): string[] {
  return part.kind === 'terminal' ? [port(part.id, 'a')] : [port(part.id, 'a'), port(part.id, 'b')];
}

export function getCircuitPortPosition(part: CircuitPart, portId: string): { x: number; y: number } | null {
  if (!getCircuitPortIds(part).includes(portId)) return null;
  if (part.kind === 'terminal') return { x: part.x, y: part.y };
  const distance = portId.endsWith(':a') ? -34 : 34;
  const radians = (part.rotation * Math.PI) / 180;
  return {
    x: part.x + distance * Math.cos(radians),
    y: part.y + distance * Math.sin(radians),
  };
}

class UnionFind {
  private parent = new Map<string, string>();

  add(item: string) {
    if (!this.parent.has(item)) this.parent.set(item, item);
  }

  find(item: string): string {
    this.add(item);
    const parent = this.parent.get(item)!;
    if (parent === item) return item;
    const root = this.find(parent);
    this.parent.set(item, root);
    return root;
  }

  union(left: string, right: string) {
    const leftRoot = this.find(left);
    const rightRoot = this.find(right);
    if (leftRoot !== rightRoot) this.parent.set(rightRoot, leftRoot);
  }
}

interface ResistorBranch {
  id: string;
  partId: string;
  a: string;
  b: string;
  resistance: number;
  role: 'load' | 'ammeter' | 'voltmeter' | 'internal' | 'switch';
}

interface VoltageSource {
  id: string;
  partId: string;
  positive: string;
  negative: string;
  voltage: number;
}

interface ElectricalGroup {
  nodes: string[];
  resistors: ResistorBranch[];
  sources: VoltageSource[];
}

function boundedResistance(value: number): number {
  if (!Number.isFinite(value)) return MAX_LOAD_RESISTANCE;
  return Math.max(MIN_LOAD_RESISTANCE, Math.min(MAX_LOAD_RESISTANCE, value));
}

function resistorValue(part: CircuitPart): number {
  if (part.kind === 'switch') return SWITCH_CLOSED_RESISTANCE;
  if (part.kind === 'ammeter') return AMMETER_RESISTANCE;
  if (part.kind === 'voltmeter') return VOLTMETER_RESISTANCE;
  return boundedResistance(part.resistance);
}

function solveLinearSystem(matrix: number[][], right: number[]): number[] | null {
  const size = right.length;
  const rows = matrix.map((row, index) => [...row, right[index]]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    }
    if (Math.abs(rows[pivot][column]) < PIVOT_EPSILON) return null;
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    const divisor = rows[column][column];
    for (let entry = column; entry <= size; entry += 1) rows[column][entry] /= divisor;
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = rows[row][column];
      if (Math.abs(factor) < PIVOT_EPSILON) continue;
      for (let entry = column; entry <= size; entry += 1) rows[row][entry] -= factor * rows[column][entry];
    }
  }
  const answer = rows.map((row) => row[size]);
  return answer.every(Number.isFinite) ? answer : null;
}

function connectedGroups(resistors: ResistorBranch[], sources: VoltageSource[]): ElectricalGroup[] {
  const adjacency = new Map<string, Set<string>>();
  const addEdge = (a: string, b: string) => {
    if (a === b) return;
    const aLinks = adjacency.get(a) ?? new Set<string>();
    const bLinks = adjacency.get(b) ?? new Set<string>();
    aLinks.add(b);
    bLinks.add(a);
    adjacency.set(a, aLinks);
    adjacency.set(b, bLinks);
  };
  resistors.forEach((branch) => addEdge(branch.a, branch.b));
  sources.forEach((source) => addEdge(source.positive, source.negative));
  const visited = new Set<string>();
  const groups: ElectricalGroup[] = [];
  for (const start of adjacency.keys()) {
    if (visited.has(start)) continue;
    const stack = [start];
    const nodes: string[] = [];
    visited.add(start);
    while (stack.length) {
      const current = stack.pop()!;
      nodes.push(current);
      for (const neighbor of adjacency.get(current) ?? []) {
        if (visited.has(neighbor)) continue;
        visited.add(neighbor);
        stack.push(neighbor);
      }
    }
    const nodeSet = new Set(nodes);
    groups.push({
      nodes,
      resistors: resistors.filter((branch) => nodeSet.has(branch.a) && nodeSet.has(branch.b)),
      sources: sources.filter((source) => nodeSet.has(source.positive) && nodeSet.has(source.negative)),
    });
  }
  return groups;
}

function solveGroup(group: ElectricalGroup): { voltages: Map<string, number>; resistorCurrents: Map<string, number>; sourceCurrents: Map<string, number> } | null {
  const ground = group.nodes[0];
  const unknownNodes = group.nodes.filter((node) => node !== ground);
  const sourceOffset = unknownNodes.length;
  const size = unknownNodes.length + group.sources.length;
  const matrix = Array.from({ length: size }, () => Array<number>(size).fill(0));
  const right = Array<number>(size).fill(0);
  const nodeIndex = new Map(unknownNodes.map((node, index) => [node, index]));
  const addConductance = (a: string, b: string, conductance: number) => {
    const ai = nodeIndex.get(a);
    const bi = nodeIndex.get(b);
    if (ai !== undefined) matrix[ai][ai] += conductance;
    if (bi !== undefined) matrix[bi][bi] += conductance;
    if (ai !== undefined && bi !== undefined) {
      matrix[ai][bi] -= conductance;
      matrix[bi][ai] -= conductance;
    }
  };
  for (const branch of group.resistors) {
    if (branch.a === branch.b) continue;
    addConductance(branch.a, branch.b, 1 / branch.resistance);
  }
  group.sources.forEach((source, index) => {
    const column = sourceOffset + index;
    const positiveIndex = nodeIndex.get(source.positive);
    const negativeIndex = nodeIndex.get(source.negative);
    if (positiveIndex !== undefined) {
      matrix[positiveIndex][column] += 1;
      matrix[column][positiveIndex] += 1;
    }
    if (negativeIndex !== undefined) {
      matrix[negativeIndex][column] -= 1;
      matrix[column][negativeIndex] -= 1;
    }
    right[column] = source.voltage;
  });
  const values = solveLinearSystem(matrix, right);
  if (!values) return null;
  const voltages = new Map<string, number>([[ground, 0]]);
  unknownNodes.forEach((node, index) => voltages.set(node, values[index]));
  const resistorCurrents = new Map<string, number>();
  for (const branch of group.resistors) {
    const voltage = (voltages.get(branch.a) ?? 0) - (voltages.get(branch.b) ?? 0);
    const current = branch.a === branch.b ? 0 : voltage / branch.resistance;
    resistorCurrents.set(branch.id, Math.abs(current) < CURRENT_EPSILON ? 0 : current);
  }
  const sourceCurrents = new Map<string, number>();
  group.sources.forEach((source, index) => sourceCurrents.set(source.id, values[sourceOffset + index]));
  return { voltages, resistorCurrents, sourceCurrents };
}

function hasConductivePath(start: string, end: string, branches: ResistorBranch[]): boolean {
  if (start === end) return true;
  const adjacency = new Map<string, Set<string>>();
  for (const branch of branches) {
    if (branch.role === 'voltmeter' || branch.role === 'internal') continue;
    const aLinks = adjacency.get(branch.a) ?? new Set<string>();
    const bLinks = adjacency.get(branch.b) ?? new Set<string>();
    aLinks.add(branch.b);
    bLinks.add(branch.a);
    adjacency.set(branch.a, aLinks);
    adjacency.set(branch.b, bLinks);
  }
  const pending = [start];
  const visited = new Set(pending);
  while (pending.length) {
    const node = pending.shift()!;
    for (const neighbor of adjacency.get(node) ?? []) {
      if (neighbor === end) return true;
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      pending.push(neighbor);
    }
  }
  return false;
}

function hasClosedCircuit(cellNets: { positive: string; negative: string }[], branches: ResistorBranch[]): boolean {
  if (cellNets.some((cell) => cell.positive && cell.positive === cell.negative)) return true;
  const adjacency = new Map<string, Set<string>>();
  const degree = new Map<string, number>();
  for (const cell of cellNets) {
    if (!cell.positive || !cell.negative) continue;
    const positiveLinks = adjacency.get(cell.positive) ?? new Set<string>();
    const negativeLinks = adjacency.get(cell.negative) ?? new Set<string>();
    positiveLinks.add(cell.negative);
    negativeLinks.add(cell.positive);
    adjacency.set(cell.positive, positiveLinks);
    adjacency.set(cell.negative, negativeLinks);
    degree.set(cell.positive, (degree.get(cell.positive) ?? 0) + 1);
    degree.set(cell.negative, (degree.get(cell.negative) ?? 0) + 1);
  }
  const visited = new Set<string>();
  for (const start of adjacency.keys()) {
    if (visited.has(start)) continue;
    const stack = [start];
    const group: string[] = [];
    visited.add(start);
    while (stack.length) {
      const current = stack.pop()!;
      group.push(current);
      for (const neighbor of adjacency.get(current) ?? []) {
        if (visited.has(neighbor)) continue;
        visited.add(neighbor);
        stack.push(neighbor);
      }
    }
    const ends = group.filter((node) => degree.get(node) === 1);
    const terminals = ends.length >= 2 ? ends : group;
    for (let left = 0; left < terminals.length; left += 1) {
      for (let right = left + 1; right < terminals.length; right += 1) {
        if (hasConductivePath(terminals[left], terminals[right], branches)) return true;
      }
    }
  }
  return false;
}

function bulbTopology(
  bulbParts: CircuitPart[],
  branches: ResistorBranch[],
): 'parallel' | 'series' | 'mixed' {
  const bulbs = bulbParts
    .map((part) => branches.find((branch) => branch.partId === part.id))
    .filter((branch): branch is ResistorBranch => !!branch);
  if (bulbs.length < 2) return 'mixed';
  const first = bulbs[0];
  const samePair = bulbs.every((branch) =>
    (branch.a === first.a && branch.b === first.b) || (branch.a === first.b && branch.b === first.a));
  if (samePair) return 'parallel';

  const conductive = branches.filter((branch) => branch.role !== 'internal' && branch.role !== 'voltmeter');
  const adjacency = new Map<string, Set<string>>();
  const degree = new Map<string, number>();
  for (const branch of conductive) {
    if (branch.a === branch.b) continue;
    const aLinks = adjacency.get(branch.a) ?? new Set<string>();
    const bLinks = adjacency.get(branch.b) ?? new Set<string>();
    aLinks.add(branch.b);
    bLinks.add(branch.a);
    adjacency.set(branch.a, aLinks);
    adjacency.set(branch.b, bLinks);
    degree.set(branch.a, (degree.get(branch.a) ?? 0) + 1);
    degree.set(branch.b, (degree.get(branch.b) ?? 0) + 1);
  }
  const connected = new Set<string>([first.a]);
  const pending = [first.a];
  while (pending.length) {
    for (const neighbor of adjacency.get(pending.pop()!) ?? []) {
      if (connected.has(neighbor)) continue;
      connected.add(neighbor);
      pending.push(neighbor);
    }
  }
  const allBulbsShareOnePath = bulbs.every((branch) => connected.has(branch.a) && connected.has(branch.b));
  const pathDegrees = [...connected].map((node) => degree.get(node) ?? 0);
  const ends = pathDegrees.filter((value) => value === 1).length;
  return allBulbsShareOnePath && ends === 2 && pathDegrees.every((value) => value <= 2) ? 'series' : 'mixed';
}

function localize(language: CircuitLanguage, ar: string, en: string) {
  return language === 'en' ? en : ar;
}

export function calculateCircuit(model: CircuitModel, language: CircuitLanguage = 'ar'): CircuitSolution {
  const warnings: string[] = [];
  const availableParts = model.parts.filter((part) => part && typeof part.id === 'string');
  const parts = availableParts.slice(0, MAX_CIRCUIT_PARTS);
  if (availableParts.length > MAX_CIRCUIT_PARTS) {
    warnings.push(localize(language, 'يقتصر الحساب على أول 32 مكوّناً للحفاظ على سرعة المحاكاة.', 'Calculations are limited to the first 32 components to keep the simulator responsive.'));
  }
  const availableWires = model.wires.slice(0, MAX_CIRCUIT_WIRES);
  if (model.wires.length > MAX_CIRCUIT_WIRES) {
    warnings.push(localize(language, 'يقتصر الحساب على أول 64 سلكاً للحفاظ على سرعة المحاكاة.', 'Calculations are limited to the first 64 wires to keep the simulator responsive.'));
  }
  const portIds = new Set(parts.flatMap(getCircuitPortIds));
  const union = new UnionFind();
  portIds.forEach((id) => union.add(id));
  for (const connection of availableWires) {
    if (!portIds.has(connection.fromPort) || !portIds.has(connection.toPort) || connection.fromPort === connection.toPort) {
      warnings.push(localize(language, 'تم تجاهل سلك غير صالح لأن أحد طرفيه غير موجود.', 'A wire was ignored because one of its endpoints is missing or invalid.'));
      continue;
    }
    union.union(connection.fromPort, connection.toPort);
  }

  const net = new Map<string, string>();
  for (const id of portIds) net.set(id, union.find(id));
  const resistors: ResistorBranch[] = [];
  const sources: VoltageSource[] = [];
  for (const part of parts) {
    if (part.kind === 'terminal') continue;
    const a = net.get(port(part.id, 'a'));
    const b = net.get(port(part.id, 'b'));
    if (!a || !b) continue;
    if (part.kind === 'cell') {
      const internal = `internal:${part.id}`;
      resistors.push({
        id: `internal-resistance:${part.id}`,
        partId: part.id,
        a,
        b: internal,
        resistance: CELL_INTERNAL_RESISTANCE,
        role: 'internal',
      });
      sources.push({
        id: `source:${part.id}`,
        partId: part.id,
        positive: internal,
        negative: b,
        voltage: Number.isFinite(part.voltage) ? Math.max(0, Math.min(48, part.voltage)) : 0,
      });
      continue;
    }
    if (part.kind === 'switch' && !part.closed) continue;
    const role: ResistorBranch['role'] = part.kind === 'switch' ? 'switch'
      : part.kind === 'ammeter' ? 'ammeter'
        : part.kind === 'voltmeter' ? 'voltmeter' : 'load';
    resistors.push({
      id: `part:${part.id}`,
      partId: part.id,
      a,
      b,
      resistance: resistorValue(part),
      role,
    });
  }

  const componentResults: Record<string, CircuitComponentResult> = Object.fromEntries(parts.map((part) => [
    part.id,
    {
      current: 0,
      voltage: 0,
      resistance: part.kind === 'cell' ? CELL_INTERNAL_RESISTANCE
        : part.kind === 'switch' && !part.closed ? Infinity
          : part.kind === 'terminal' ? Infinity : resistorValue(part),
      power: 0,
    },
  ]));
  const solvedVoltageByNet = new Map<string, number>();
  const resistorCurrent = new Map<string, number>();
  const sourceCurrent = new Map<string, number>();
  let solveFailed = false;
  const networkGroups = connectedGroups(resistors, sources);
  for (const group of networkGroups) {
    if (!group.sources.length) continue;
    const solved = solveGroup(group);
    if (!solved) {
      solveFailed = true;
      continue;
    }
    solved.voltages.forEach((voltage, node) => solvedVoltageByNet.set(node, voltage));
    solved.resistorCurrents.forEach((current, id) => resistorCurrent.set(id, current));
    solved.sourceCurrents.forEach((current, id) => sourceCurrent.set(id, current));
  }
  if (solveFailed) {
    warnings.push(localize(
      language,
      'تعذر حل هذه التوصيلات؛ افحص وجود خلايا متعارضة أو أسلاك مكررة.',
      'These connections could not be solved; check for conflicting cells or duplicate wires.',
    ));
  }

  for (const part of parts) {
    if (part.kind === 'terminal') continue;
    const a = net.get(port(part.id, 'a'));
    const b = net.get(port(part.id, 'b'));
    const voltageA = a ? solvedVoltageByNet.get(a) ?? 0 : 0;
    const voltageB = b ? solvedVoltageByNet.get(b) ?? 0 : 0;
    const voltage = voltageA - voltageB;
    const result = componentResults[part.id];
    result.voltage = Math.abs(voltage) < CURRENT_EPSILON ? 0 : voltage;
    if (part.kind === 'cell') {
      const current = -(sourceCurrent.get(`source:${part.id}`) ?? 0);
      result.current = Math.abs(current) < CURRENT_EPSILON ? 0 : current;
      result.power = Math.max(0, current * Math.max(0, part.voltage));
      continue;
    }
    if (part.kind === 'switch' && !part.closed) continue;
    const current = resistorCurrent.get(`part:${part.id}`) ?? 0;
    result.current = Math.abs(current) < CURRENT_EPSILON ? 0 : current;
    result.power = current * current * result.resistance;
  }

  const cells = parts.filter((part) => part.kind === 'cell');
  const cellNets = cells.map((cell) => ({
    positive: net.get(port(cell.id, 'a')) ?? '',
    negative: net.get(port(cell.id, 'b')) ?? '',
    delivered: componentResults[cell.id]?.current ?? 0,
  }));
  const isClosed = hasClosedCircuit(cellNets, resistors);
  const sourceGroups = networkGroups.filter((group) => group.sources.length > 0);
  const groupMetrics = sourceGroups.map((group) => {
    const groupCells = cells.filter((cell) => {
      const a = net.get(port(cell.id, 'a'));
      const b = net.get(port(cell.id, 'b'));
      return !!a && !!b && (group.nodes.includes(a) || group.nodes.includes(b) || group.nodes.includes(`internal:${cell.id}`));
    });
    const nodePotentials = groupCells.flatMap((cell) => [
      solvedVoltageByNet.get(net.get(port(cell.id, 'a')) ?? '') ?? 0,
      solvedVoltageByNet.get(net.get(port(cell.id, 'b')) ?? '') ?? 0,
    ]);
    const groupNets = groupCells.map((cell) => ({
      positive: net.get(port(cell.id, 'a')) ?? '',
      negative: net.get(port(cell.id, 'b')) ?? '',
      delivered: componentResults[cell.id]?.current ?? 0,
    }));
    const currents = groupNets.map((cell) => Math.abs(cell.delivered)).filter((value) => value > CURRENT_EPSILON);
    let groupCurrent = 0;
    if (currents.length === 1) groupCurrent = currents[0];
    else if (currents.length > 1) {
      const samePolarityNets = groupNets.every((cell) =>
        cell.positive === groupNets[0].positive && cell.negative === groupNets[0].negative);
      const sameSeriesCurrent = currents.every((value) => Math.abs(value - currents[0]) < Math.max(0.001, currents[0] * 0.03));
      groupCurrent = samePolarityNets || !sameSeriesCurrent ? currents.reduce((sum, value) => sum + value, 0) : Math.max(...currents);
    }
    return {
      current: groupCurrent,
      voltage: nodePotentials.length ? Math.max(...nodePotentials) - Math.min(...nodePotentials) : 0,
    };
  });
  const primaryGroup = groupMetrics.reduce<(typeof groupMetrics)[number] | null>((best, candidate) =>
    !best || candidate.current * candidate.voltage > best.current * best.voltage ? candidate : best, null);
  const current = primaryGroup?.current ?? 0;
  const voltage = primaryGroup?.voltage ?? 0;
  const hasMultipleCircuits = groupMetrics.length > 1;
  const equivalentResistance = !hasMultipleCircuits && current > CURRENT_EPSILON ? voltage / current : Infinity;
  const openSwitch = parts.some((part) => part.kind === 'switch' && !part.closed);
  const bulbCount = parts.filter((part) => part.kind === 'bulb').length;
  const hasAmmeter = parts.some((part) => part.kind === 'ammeter');
  const hasVoltmeter = parts.some((part) => part.kind === 'voltmeter');
  const explanation: string[] = [];

  if (!cells.length) {
    explanation.push(localize(language, 'أضف خلية لتوفير مصدر للجهد.', 'Add a cell to provide a voltage source.'));
  } else if (!isClosed) {
    explanation.push(openSwitch
      ? localize(language, 'المفتاح المفتوح يقطع المسار؛ لا يمر تيار في المصباح.', 'The open switch breaks the path, so no current flows through the bulb.')
      : localize(language, 'المسار بين قطبي الخلية غير مكتمل؛ أكمل التوصيلات ليمر التيار.', 'The path between the cell terminals is incomplete; finish the connections to allow current.'));
  } else if (solveFailed) {
    explanation.push(localize(language, 'يوجد مسار موصل، لكن تعذر حساب قيمه بهذه التوصيلات.', 'A conducting path exists, but its values could not be calculated for these connections.'));
  } else {
    explanation.push(localize(language, 'المسار مغلق؛ يُحسب التيار من جهد المصدر ومقاومة الدائرة.', 'The path is closed; current follows the source voltage and circuit resistance.'));
    if (hasMultipleCircuits) {
      explanation.push(localize(
        language,
        'توجد دوائر مستقلة متعددة؛ تعرض القراءة الرئيسية الدائرة ذات القدرة الأعلى، والمقاومة المكافئة الإجمالية غير معرّفة.',
        'There are multiple independent circuits; the main readout shows the highest-power circuit, so no single combined equivalent resistance is defined.',
      ));
    }
    if (bulbCount > 1) {
      const topology = bulbTopology(parts.filter((part) => part.kind === 'bulb'), resistors);
      explanation.push(topology === 'parallel'
        ? localize(language, 'المصابيح على التوازي: الجهد متساوٍ عبر الفروع، ويتوزع التيار بينها.', 'Parallel bulbs have the same branch voltage, and the total current divides between branches.')
        : topology === 'series'
          ? localize(language, 'المصابيح على التوالي: يمر التيار نفسه عبرها وتزداد المقاومة الكلية.', 'Series bulbs carry the same current, and their total resistance increases.')
          : localize(language, 'تتحدد قراءة كل مصباح بحسب مساره ومقاومته؛ راجع قراءات العناصر.', 'Each bulb’s reading depends on its path and resistance; see the component readings.'));
    }
    if (current > CURRENT_EPSILON) {
      explanation.push(localize(language, 'المصابيح المتصلة بمسار كامل تستقبل تياراً وتضيء.', 'Bulbs on a complete conducting path receive current and light.'));
    }
  }
  if (hasAmmeter) explanation.push(localize(language, 'الأميتر ذو مقاومة صغيرة؛ يفضل إدخاله على التوالي.', 'The ammeter has low resistance and belongs in series.'));
  if (hasVoltmeter) explanation.push(localize(language, 'الفولتميتر ذو مقاومة كبيرة؛ يفضل توصيله على التوازي.', 'The voltmeter has high resistance and belongs in parallel.'));
  if (cells.some((cell) => (net.get(port(cell.id, 'a')) ?? '') === (net.get(port(cell.id, 'b')) ?? ''))) {
    warnings.push(localize(language, 'يوجد قصر بين قطبي خلية؛ تم احتساب مقاومة داخلية للحد من التيار.', 'A cell is shorted; internal resistance limits the modeled current.'));
  }
  if (hasMultipleCircuits) {
    warnings.push(localize(language, 'تم فصل القراءات الرئيسية لأكثر من دائرة مستقلة؛ راجع جدول العناصر لكل قراءة.', 'The main readout is limited to the strongest of multiple independent circuits; use the component table for individual readings.'));
  }
  if (parts.some((part) => (part.kind === 'bulb' || part.kind === 'resistor') && part.resistance < MIN_LOAD_RESISTANCE)) {
    warnings.push(localize(language, 'المقاومة الأقل من 0.1 أوم حُدّت إلى 0.1 أوم في الحساب.', 'Values below 0.1 Ω are bounded to 0.1 Ω in the calculation.'));
  }
  if (parts.some((part) => part.kind === 'cell' && part.voltage > 48)) {
    warnings.push(localize(language, 'جهد الخلية حُدّ إلى 48 فولت في الحساب التعليمي.', 'Cell voltage is bounded to 48 V in this educational model.'));
  }

  return {
    isClosed,
    current,
    voltage,
    equivalentResistance,
    componentResults,
    explanation,
    warnings: [...new Set(warnings)],
  };
}
