import "./_group.css";
import { CalculatorMock } from "./_CalculatorMock";

export function Current() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#0e1a2b] p-3">
      <CalculatorMock />
    </main>
  );
}
