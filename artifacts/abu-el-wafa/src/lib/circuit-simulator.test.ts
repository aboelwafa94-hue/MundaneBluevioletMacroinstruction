import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateCircuit,
  CIRCUIT_PRESETS,
  createCircuitPreset,
  getCircuitPortPosition,
  type CircuitModel,
} from './circuit-simulator';

test('the simulator provides every planned teaching preset', () => {
  assert.deepEqual(CIRCUIT_PRESETS.map((preset) => preset.id), [
    'closed', 'open', 'series', 'parallel', 'battery-count', 'resistance',
  ]);
});

test('a completed closed circuit has measurable current and lights its bulb', () => {
  const model = createCircuitPreset('closed');
  const result = calculateCircuit(model);
  assert.equal(result.isClosed, true);
  assert.ok(result.current > 0);
  assert.ok(result.voltage > 0);
  assert.ok(Number.isFinite(result.equivalentResistance));
  assert.ok(result.componentResults['bulb-1'].current > 0);
  assert.ok(result.componentResults['bulb-1'].power > 0);
  assert.match(result.explanation.join(' '), /المسار مغلق/);
});

test('an open switch interrupts the path and keeps bulb current at zero', () => {
  const result = calculateCircuit(createCircuitPreset('open'));
  assert.equal(result.isClosed, false);
  assert.equal(result.current, 0);
  assert.equal(result.componentResults['bulb-1'].current, 0);
  assert.match(result.explanation.join(' '), /المفتاح المفتوح/);
});

test('series and parallel bulbs have different total current and equivalent resistance', () => {
  const series = calculateCircuit(createCircuitPreset('series'));
  const parallel = calculateCircuit(createCircuitPreset('parallel'));
  assert.equal(series.isClosed, true);
  assert.equal(parallel.isClosed, true);
  assert.ok(parallel.current > series.current * 1.8);
  assert.ok(parallel.equivalentResistance < series.equivalentResistance);
  assert.equal(series.componentResults['bulb-1'].current.toFixed(3), series.componentResults['bulb-2'].current.toFixed(3));
  assert.ok(parallel.componentResults['bulb-1'].current > 0);
  assert.ok(parallel.componentResults['bulb-2'].current > 0);
  assert.match(series.explanation.join(' '), /يمر التيار نفسه/);
  assert.match(parallel.explanation.join(' '), /على التوازي/);
});

test('three series cells provide more voltage and current than one cell', () => {
  const oneCell = calculateCircuit(createCircuitPreset('closed'));
  const threeCells = calculateCircuit(createCircuitPreset('battery-count'));
  assert.equal(threeCells.isClosed, true);
  assert.ok(threeCells.voltage > oneCell.voltage * 2.5);
  assert.ok(threeCells.current > oneCell.current * 2.5);
});

test('increasing a series resistor lowers current and bulb power', () => {
  const model = createCircuitPreset('resistance');
  const first = calculateCircuit(model);
  const changed: CircuitModel = {
    ...model,
    parts: model.parts.map((part) => part.id === 'resistor-1' ? { ...part, resistance: 44 } : part),
  };
  const second = calculateCircuit(changed);
  assert.ok(second.current < first.current);
  assert.ok(second.componentResults['bulb-1'].power < first.componentResults['bulb-1'].power);
});

test('removing a connecting wire opens the circuit', () => {
  const model = createCircuitPreset('closed');
  const broken = { ...model, wires: model.wires.slice(1) };
  const result = calculateCircuit(broken);
  assert.equal(result.isClosed, false);
  assert.equal(result.componentResults['bulb-1'].current, 0);
});

test('an ammeter in series measures current and a voltmeter adds negligible current', () => {
  const model = createCircuitPreset('closed');
  const withMeters: CircuitModel = {
    parts: [
      ...model.parts,
      { id: 'ammeter-1', kind: 'ammeter', x: 700, y: 300, rotation: 0, voltage: 0, resistance: 0.01, closed: false },
      { id: 'voltmeter-1', kind: 'voltmeter', x: 820, y: 300, rotation: 0, voltage: 0, resistance: 1e8, closed: false },
    ],
    wires: [
      ...model.wires.filter((wire) => wire.id !== 'wire-3'),
      { id: 'wire-meter-a', fromPort: 'switch-1:b', toPort: 'ammeter-1:a' },
      { id: 'wire-meter-b', fromPort: 'ammeter-1:b', toPort: 'cell-1:b' },
      { id: 'wire-voltage-a', fromPort: 'voltmeter-1:a', toPort: 'cell-1:a' },
      { id: 'wire-voltage-b', fromPort: 'voltmeter-1:b', toPort: 'cell-1:b' },
    ],
  };
  const result = calculateCircuit(withMeters);
  assert.equal(result.isClosed, true);
  assert.ok(Math.abs(result.componentResults['ammeter-1'].current) > 0);
  assert.ok(Math.abs(result.componentResults['voltmeter-1'].current) < 1e-6);
  assert.ok(result.explanation.some((line) => line.includes('الأميتر')));
  assert.ok(result.explanation.some((line) => line.includes('الفولتميتر')));
});

test('rotated component ports remain attached to the part and legacy malformed wires are ignored', () => {
  const model = createCircuitPreset('closed');
  const cell = model.parts.find((part) => part.id === 'cell-1')!;
  const top = getCircuitPortPosition(cell, 'cell-1:a')!;
  const bottom = getCircuitPortPosition(cell, 'cell-1:b')!;
  assert.ok(Math.abs(top.y - (cell.y - 34)) < 1e-9);
  assert.ok(Math.abs(bottom.y - (cell.y + 34)) < 1e-9);

  const result = calculateCircuit({
    ...model,
    wires: [...model.wires, { id: 'invalid', fromPort: 'missing:a', toPort: 'bulb-1:a' }],
  });
  assert.equal(result.isClosed, true);
  assert.ok(result.warnings.some((warning) => warning.includes('سلك غير صالح')));
});

test('zero-ohm user resistance is bounded and explained instead of creating an unbounded current', () => {
  const model = createCircuitPreset('resistance');
  const zero = { ...model, parts: model.parts.map((part) => part.id === 'resistor-1' ? { ...part, resistance: 0 } : part) };
  const result = calculateCircuit(zero);
  assert.ok(Number.isFinite(result.current));
  assert.ok(result.warnings.some((warning) => warning.includes('0.1 أوم')));
});

test('the result explanation follows the requested app language', () => {
  const model = createCircuitPreset('open');
  assert.match(calculateCircuit(model, 'en').explanation.join(' '), /open switch/);
});

test('calculation bounds malformed oversized drawings', () => {
  const model = createCircuitPreset('closed');
  const oversized: CircuitModel = {
    parts: [
      ...model.parts,
      ...Array.from({ length: 40 }, (_, index) => ({
        id: `extra-terminal-${index}`, kind: 'terminal' as const,
        x: index * 3, y: index * 3, rotation: 0 as const, voltage: 0, resistance: 0, closed: false,
      })),
    ],
    wires: [
      ...model.wires,
      ...Array.from({ length: 70 }, (_, index) => ({
        id: `extra-wire-${index}`, fromPort: `missing-${index}:a`, toPort: 'cell-1:a',
      })),
    ],
  };
  const result = calculateCircuit(oversized);
  assert.equal(result.isClosed, true);
  assert.ok(result.warnings.some((warning) => warning.includes('أول 32')));
  assert.ok(result.warnings.some((warning) => warning.includes('أول 64')));
});

test('separate circuits are not reported as one equivalent resistance', () => {
  const first = createCircuitPreset('closed');
  const second = createCircuitPreset('closed');
  const renamedParts = second.parts.map((part) => ({ ...part, id: `second-${part.id}`, x: part.x + 100 }));
  const renamedWires = second.wires.map((wire) => ({
    ...wire,
    id: `second-${wire.id}`,
    fromPort: wire.fromPort.replace(/^([^:]+)/, 'second-$1'),
    toPort: wire.toPort.replace(/^([^:]+)/, 'second-$1'),
  }));
  const result = calculateCircuit({
    parts: [...first.parts, ...renamedParts],
    wires: [...first.wires, ...renamedWires],
  });
  assert.equal(result.isClosed, true);
  assert.equal(result.equivalentResistance, Infinity);
  assert.ok(result.warnings.some((warning) => warning.includes('دائرة مستقلة')));
  assert.ok(result.componentResults['second-bulb-1'].current > 0);
});
