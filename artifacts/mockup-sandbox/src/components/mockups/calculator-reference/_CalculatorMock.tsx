import { useState } from "react";

type Kind = "function" | "memory" | "number" | "operator" | "action" | "equal";
type Key = { label: string; hint?: string; kind?: Kind };

const functionRows: Key[][] = [
  [{ label: "CALC", hint: "SOLVE" }, { label: "∫dx" }, { label: "x⁻¹" }, { label: "logᵧ" }, { label: "x/y" }, { label: "√x", hint: "∛x" }],
  [{ label: "x²", hint: "x³" }, { label: "xʸ", hint: "ʸ√x" }, { label: "log", hint: "10ˣ" }, { label: "ln", hint: "eˣ" }, { label: "x!", hint: "|x|" }, { label: "DMS" }],
  [{ label: "HYP" }, { label: "sin", hint: "sin⁻¹" }, { label: "cos", hint: "cos⁻¹" }, { label: "tan", hint: "tan⁻¹" }, { label: "nPr", hint: "GCD" }, { label: "nCr", hint: "LCM" }],
  [{ label: "π", hint: "CONST" }, { label: "e" }, { label: "(" }, { label: ")" }, { label: "x" }, { label: "Ans", hint: "PreAns" }],
];
const memoryKeys = ["MC", "RCL", "M+", "M−", "STO", "ENG"];
const numberRows: Key[][] = [
  [{ label: "7", kind: "number", hint: "CONST" }, { label: "8", kind: "number", hint: "CONV" }, { label: "9", kind: "number", hint: "SI" }, { label: "⌫", kind: "action" }, { label: "AC", kind: "action" }],
  [{ label: "4", kind: "number" }, { label: "5", kind: "number" }, { label: "6", kind: "number" }, { label: "×", kind: "operator" }, { label: "÷", kind: "operator" }],
  [{ label: "1", kind: "number" }, { label: "2", kind: "number" }, { label: "3", kind: "number" }, { label: "+", kind: "operator" }, { label: "−", kind: "operator" }],
  [{ label: "0", kind: "number" }, { label: ".", kind: "number" }, { label: "Exp", kind: "operator", hint: "π" }, { label: "Ans", kind: "operator" }, { label: "=", kind: "equal" }],
];

export function CalculatorMock({ reference = false }: { reference?: boolean }) {
  const [expression, setExpression] = useState("2");
  const [result, setResult] = useState("2");
  const controls = reference
    ? ["SHIFT", "ALPHA", "◀", "▶", "↑", "↓", "DEG", "MODE", "S⇔D"]
    : ["SHIFT", "ALPHA", "◀", "▶", "DEG", "MODE", "S⇔D"];
  const press = (key: Key) => {
    if (key.label === "=") {
      setResult(expression || "0");
      return;
    }
    if (key.label === "AC") {
      setExpression("");
      setResult("0");
      return;
    }
    setExpression((current) => `${current}${key.label}`);
  };

  return (
    <section className={`calc-preview${reference ? " calc-preview--reference" : ""}`} aria-label="Scientific calculator">
      <header className="calc-preview__header">
        <strong>Scientific Calculator</strong>
        <div className="calc-preview__header-actions" aria-hidden="true"><span /><span /><span /></div>
      </header>
      <div className="calc-preview__body">
        <div className="calc-preview__display">
          <div className="calc-preview__status">
            <span className="calc-preview__status-pill">NORM</span>
            <span className="calc-preview__status-pill">MATH</span>
            <span className="calc-preview__status-pill is-active">FRAC</span>
            <span style={{ marginInlineStart: "auto" }}>DEG</span>
          </div>
          <div className="calc-preview__expression">{expression || "2(3+4)² · sin(30)"}</div>
          <div className="calc-preview__result">{result}</div>
        </div>
        <div className={`calc-preview__controls${reference ? " calc-preview__controls--reference" : ""}`}>
          {controls.map((label, index) => (
            <button key={label} type="button" className={index < 2 ? "calc-preview__control calc-preview__special" : "calc-preview__control"}>{label}</button>
          ))}
        </div>
        <div className="calc-preview__science">
          {functionRows.map((row, rowIndex) => (
            <div className="calc-preview__science-row" key={rowIndex}>
              {row.map((key) => (
                <button type="button" key={key.label} onClick={() => press(key)}>
                  <span className="calc-preview__key-label">{key.hint}</span>{key.label}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="calc-preview__memory">
          {memoryKeys.map((key) => <button type="button" className="calc-preview__memory-label" key={key} onClick={() => press({ label: key })}>{key}</button>)}
        </div>
        <div className="calc-preview__divider" />
        <div className="calc-preview__number">
          {numberRows.map((row, rowIndex) => (
            <div className="calc-preview__number-row" key={rowIndex}>
              {row.map((key) => (
                <button
                  type="button"
                  key={key.label}
                  className={key.kind === "equal" ? "is-equal" : key.kind === "action" ? "is-action" : ""}
                  onClick={() => press(key)}
                >
                  <span className="calc-preview__key-label">{key.hint}</span>{key.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
