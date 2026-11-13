import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { evaluate, formatDms } from "../../../../../abu-el-wafa/src/lib/calc.ts";
import {
  ALPHA_MAP, CURRENT_ALPHA_MAP, CURRENT_ROWS, CURRENT_SHIFT_MAP, MODE_AUDIT, MODE_MENU, PAD, REFERENCE_PAD, ROWS, SHIFT_MAP, consumeOneShotModifiers,
  copyPreviewExpression, evaluatePreviewExpression, numericDerivative,
  pastePreviewExpression, resolveKeyAction,
} from "./calculator-preview-logic.ts";

const vars = { Ans: 0, M: 0, A: 0, B: 0, C: 0, D: 0 };
const near = (actual: number, expected: number, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} not within ${tolerance} of ${expected}`);

test("reference SHIFT shortcuts resolve to their displayed actions", () => {
  assert.equal(resolveKeyAction("0", "shift"), "copy");
  assert.equal(resolveKeyAction(".", "shift"), "paste");
  assert.equal(resolveKeyAction("=", "shift"), "history");
  assert.equal(resolveKeyAction("pi", "shift"), "constants");
  assert.equal(resolveKeyAction("7", "shift"), "constants");
  assert.equal(resolveKeyAction("integral", "shift"), "derivative");
  assert.equal(resolveKeyAction("calc", "shift"), "solve");
  assert.equal(resolveKeyAction("exp", "shift"), "pi");
  assert.equal(resolveKeyAction("inv", "shift"), "fact");
  assert.equal(resolveKeyAction("logBase", "shift"), "statistics");
  assert.equal(resolveKeyAction("mr", "shift"), "sto");
  assert.equal(resolveKeyAction("m+", "shift"), "m-");
  assert.equal(resolveKeyAction("mr", "alpha"), "mc");
  assert.equal(resolveKeyAction("negate", "alpha"), "A");
  assert.equal(resolveKeyAction("sin", "alpha"), "D");
  for (const key of [...ROWS.flat(), ...REFERENCE_PAD.flat()]) {
    assert.equal(resolveKeyAction(key.id, "primary"), key.id);
    if (key.shift) assert.ok(SHIFT_MAP[key.id], `${key.id} displays SHIFT ${key.shift} without a mapping`);
    if (key.alpha) assert.ok(ALPHA_MAP[key.id], `${key.id} displays ALPHA ${key.alpha} without a mapping`);
  }
});

test("proposed keypad matches the reference row-by-row without changing Current", async () => {
  const ids = (rows: { id: string }[][]) => rows.map((row) => row.map((key) => key.id));
  assert.deepEqual(ids(ROWS), [
    ["calc", "integral", "up", "down", "inv", "logBase"],
    ["fraction", "sqrt", "sq", "pow", "log", "ln"],
    ["negate", "dms", "hyp", "sin", "cos", "tan"],
    ["mr", "eng", "(", ")", "sd", "m+"],
  ]);
  assert.deepEqual(ids(REFERENCE_PAD), [
    ["7", "8", "9", "del", "ac"],
    ["4", "5", "6", "*", "/"],
    ["1", "2", "3", "+", "-"],
    ["0", ".", "exp", "ans", "="],
  ]);
  assert.deepEqual(ROWS.map((row) => row.map((key) => key.label)), [
    ["CALC", "∫dx", "↑", "↓", "x⁻¹", "Logₓy"],
    ["x/y", "√x", "x²", "xʸ", "Log", "Ln"],
    ["(−)", "° ′ ″", "hyp", "Sin", "Cos", "Tan"],
    ["RCL", "ENG", "(", ")", "S⇔D", "M+"],
  ]);
  assert.deepEqual(ROWS.map((row) => row.map((key) => key.shift ?? "")), [
    ["SOLVE", "d/dx", "", "", "x!", "Σ"],
    ["xᶻ", "³√x", "x³", "ʸ√x", "10ˣ", "eˣ"],
    ["", "", "", "Sin⁻¹", "Cos⁻¹", "Tan⁻¹"],
    ["STO", "", "", "", "", "M−"],
  ]);
  assert.deepEqual(ROWS[2].map((key) => key.alpha), ["a", "b", "c", "d", "e", "f"]);
  assert.deepEqual(REFERENCE_PAD.map((row) => row.map((key) => key.shift ?? "")), [
    ["CONST", "CONV", "SI", "Limit", "∞"],
    ["MATRIX", "VECTOR", "FUNC", "nPr", "nCr"],
    ["STAT", "CMPLX", "DISTR", "Pol", "Rec"],
    ["COPY", "PASTE", "π", "PreAns", "History"],
  ]);
  assert.deepEqual(ids(CURRENT_ROWS)[0], ["calc", "integral", "inv", "logBase", "fraction", "sqrt"]);
  assert.equal(resolveKeyAction("7", "alpha", false, { shift: CURRENT_SHIFT_MAP, alpha: CURRENT_ALPHA_MAP }), "matrix");
  assert.equal(resolveKeyAction("8", "alpha", false, { shift: CURRENT_SHIFT_MAP, alpha: CURRENT_ALPHA_MAP }), "vector");
  assert.equal(resolveKeyAction("inv", "shift", false, { shift: CURRENT_SHIFT_MAP, alpha: CURRENT_ALPHA_MAP }), "inv");

  const component = await readFile(new URL("./_CalculatorPreview.tsx", import.meta.url), "utf8");
  assert.match(component, /label: "MODE"/);
  assert.match(component, /label: "2nd"/);
  assert.match(component, /variant === "proposed" \? ROWS : CURRENT_ROWS/);
  assert.match(component, /variant === "proposed" \? REFERENCE_PAD : PAD/);
  assert.match(component, /variant === "current" && \(/);
  assert.match(component, /variant === "proposed" \? SHIFT_MAP : CURRENT_SHIFT_MAP/);
});

test("SHIFT and ALPHA mappings are one-shot and preserve the reference arrows", async () => {
  assert.deepEqual(consumeOneShotModifiers(true, false), { mode: "shift", shift: false, alpha: false });
  assert.deepEqual(consumeOneShotModifiers(false, true), { mode: "alpha", shift: false, alpha: false });
  assert.deepEqual(consumeOneShotModifiers(false, false), { mode: "primary", shift: false, alpha: false });
  for (const [key, action] of Object.entries(SHIFT_MAP)) assert.equal(resolveKeyAction(key, "shift"), action);
  for (const [key, action] of Object.entries(ALPHA_MAP)) assert.equal(resolveKeyAction(key, "alpha"), action);

  const component = await readFile(new URL("./_CalculatorPreview.tsx", import.meta.url), "utf8");
  for (const direction of ["left", "right"]) {
    assert.ok(component.includes(`moveCaret("${direction}")`), `missing ${direction} navigation`);
  }
  assert.match(component, /id: "left", label: <ArrowLeft \/>/);
  assert.match(component, /id: "right", label: <ArrowRight \/>/);
  assert.match(component, /id: "up", label: <ArrowUp \/>/);
  assert.match(component, /id: "down", label: <ArrowDown \/>/);
  assert.match(component, /id === "up" \|\| id === "down"/);
  assert.equal(resolveKeyAction("up", "primary"), "up");
  assert.equal(resolveKeyAction("down", "primary"), "down");
});

test("primary keypad supports common scientific expressions", () => {
  const deg = "deg";
  near(evaluate("sin(30)", deg, vars), 0.5);
  near(evaluate("sqrt(9)", deg, vars), 3);
  near(evaluate("2^3", deg, vars), 8);
  near(evaluate("log(100)", deg, vars), 2);
  near(evaluate("nPr(5,2)", deg, vars), 20);
  near(evaluate("nCr(5,2)", deg, vars), 10);
  near(evaluate("gcd(24,18)", deg, vars), 6);
  near(evaluate("lcm(6,8)", deg, vars), 24);
  near(evaluate("root(27,3)", deg, vars), 3);
  near(evaluate("cbrt(-8)", deg, vars), -2);
  near(evaluate("abs(-3)", deg, vars), 3);
  near(evaluate("log(100,10)", deg, vars), 2);
  near(evaluate("solve(x^2-4,3)", deg, vars), 2);
  near(evaluate("integral(x^2,0,1)", deg, vars), 1 / 3, 1e-5);
  near(evaluate("3/4", deg, vars), 0.75);
  near(evaluate("pi", deg, vars), Math.PI);
  assert.equal(formatDms(30.5, "deg"), "30°30′00.0″");
  assert.ok(ROWS.flat().some((key) => key.id === "integral"));
  assert.ok(PAD.flat().some((key) => key.id === "="));
});

test("derivative template evaluates correct numerical derivatives and reports bad input", () => {
  near(evaluatePreviewExpression("d/dx(x^2, 3)", "rad", vars).value, 6);
  near(evaluatePreviewExpression("d/dx(x^3, 2)", "rad", vars).value, 12);
  near(evaluatePreviewExpression("d/dx(ln(x), 2)", "rad", vars).value, 0.5);
  near(evaluatePreviewExpression("d/dx(sin(x), 0)", "deg", vars).value, Math.PI / 180, 1e-7);
  assert.throws(() => evaluatePreviewExpression("d/dx(x^2)", "rad", vars), /d\/dx/);
  assert.throws(() => numericDerivative("ln(x)", -1, "rad", vars));
});

test("advanced menu samples are audited and engine-backed samples calculate", () => {
  const examples: Record<string, number[]> = {
    matrix: [-2, 5],
    vector: [11, 5],
    statistics: [2.5, 2.5, Math.sqrt(5 / 3)],
    complex: [5, 3, 4],
    distribution: [0.9750021738917761, 0.24609375],
    conversion: [Math.PI, 180, 1, 2.54],
    constants: [Math.PI, Math.E],
    functions: [6, 24, 20, 10],
  };
  for (const [category, expected] of Object.entries(examples)) {
    const samples = MODE_MENU[category];
    assert.ok(samples.length > 0, `${category} should have a documented example`);
    assert.match(MODE_AUDIT[category], /مثال|تعمل|يعملان|ثابت|مدعوم/);
    samples.forEach((sample, index) => near(evaluate(sample, "rad", vars), expected[index], 2e-5));
  }
  assert.match(MODE_AUDIT.si, /توضيحية فقط/);
  assert.match(MODE_AUDIT.help, /أمثلة جاهزة فقط/);
  assert.ok(MODE_MENU.si[0].includes("ENG"));
});

test("preview copy and paste use the supplied clipboard port", async () => {
  let clipboardValue = "";
  const fakeClipboard = {
    async writeText(value: string) { clipboardValue = value; },
    async readText() { return clipboardValue; },
  };
  await copyPreviewExpression("x^2 + 1", fakeClipboard);
  assert.equal(await pastePreviewExpression(fakeClipboard), "x^2 + 1");
  await assert.rejects(copyPreviewExpression("x", undefined), /الحافظة/);
  await assert.rejects(pastePreviewExpression(undefined), /الحافظة/);
});
