import { useState } from "react";
import { Eraser, X } from "lucide-react";
import "./_group.css";

type EraserMode = "area" | "stroke" | "object";

function SizeControl({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/50 p-2">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-xs font-medium">قطر الممحاة بدقة</span>
        <span className="grid h-6 w-7 shrink-0 place-items-center">
          <span className="block w-full rounded-full bg-[#ed3e49]" style={{ height: Math.max(1, Math.min(18, value * 1.2)) }} />
        </span>
        <input
          type="number"
          min={1}
          max={40}
          step="0.1"
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-8 w-[4.5rem] rounded-md border border-input bg-background px-2 text-center text-xs tabular-nums"
          aria-label="قطر الممحاة بقيمة دقيقة"
        />
      </div>
      <input
        type="range"
        min={1}
        max={40}
        step="0.1"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-[#168c89]"
        aria-label="قطر الممحاة"
      />
    </div>
  );
}

export function Current() {
  const [mode, setMode] = useState<EraserMode>("area");
  const [size, setSize] = useState(12);
  const [onlyHighlighter, setOnlyHighlighter] = useState(false);
  const [sensitivity, setSensitivity] = useState(90);
  const [closed, setClosed] = useState(false);

  if (closed) {
    return (
      <main className="flex min-h-screen items-start justify-center bg-[#f5f5f3] p-3" dir="rtl">
        <button onClick={() => setClosed(false)} className="rounded-full border bg-white p-3 shadow" aria-label="فتح إعدادات الممحاة">
          <Eraser className="size-5" />
        </button>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-start justify-center bg-[#f5f5f3] p-2 text-foreground" dir="rtl">
      <section className="eraser-panel-preview p-3">
        <header className="mb-3 flex min-h-9 items-center justify-between gap-2 border-b border-border/70 pb-2">
          <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[#168c89]" />
          <h2 className="flex-1 text-sm font-semibold">الممحاة</h2>
          <button onClick={() => setClosed(true)} className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-secondary" aria-label="إغلاق">
            <X className="size-4" />
          </button>
        </header>

        <div data-testid="eraser-options-panel" className="space-y-2.5">
          <section data-testid="eraser-mode-section" className="space-y-1.5">
            <h3 className="text-[11px] font-semibold text-muted-foreground">أوضاع المسح</h3>
            <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="وضع الممحاة">
              {([
                ["area", "جزئي"],
                ["stroke", "ضربة كاملة"],
                ["object", "عنصر كامل"],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={mode === value}
                  onClick={() => setMode(value)}
                  className={`min-h-10 min-w-0 whitespace-normal rounded-lg border px-1.5 py-1 text-[11px] leading-tight ${mode === value ? "border-[#bd9947] bg-secondary text-foreground" : "border-border text-muted-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {mode === "area" ? "يمسح الجزء الواقع داخل الدائرة فقط من ضربة القلم أو الماركر." : mode === "stroke" ? "يلمس ضربة قلم أو ماركر فيحذفها كاملة دون حذف العناصر المجاورة." : "يحذف العنصر المضاف كاملًا عند لمسه، مثل شكل أو نص أو قصاصة."}
          </p>

          <section data-testid="eraser-page-clear-section" className="space-y-1 rounded-lg border border-red-300/70 bg-red-50/70 p-2">
            <h3 className="text-[11px] font-semibold text-muted-foreground">الصفحة الحالية</h3>
            <p className="text-[11px] leading-relaxed text-muted-foreground">يمسح التعليقات المضافة هنا فقط، دون محتوى PDF.</p>
            <button className="min-h-9 w-full whitespace-normal rounded-md border border-red-400/70 bg-red-100/70 px-2 py-1 text-start text-[11px] font-semibold leading-relaxed text-red-700">
              مسح كل تعليقات الصفحة الحالية…
            </button>
          </section>

          <section data-testid="eraser-size-section" className="space-y-1.5 rounded-lg border border-border/70 bg-background/35 p-2">
            <h3 className="text-[11px] font-semibold text-muted-foreground">الحجم والاستجابة</h3>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 gap-1">
                {[4, 8, 12, 20, 32].map((value) => (
                  <button key={value} onClick={() => setSize(value)} aria-label={`حجم الممحاة ${value}`} aria-pressed={size === value} className="grid size-7 shrink-0 place-items-center rounded-md hover:bg-secondary">
                    <span className="rounded-full bg-current" style={{ width: 3 + value / 2, height: 3 + value / 2 }} />
                  </button>
                ))}
              </div>
              <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-background/70">
                <span className="rounded-full border border-[#168c89] bg-[#168c89]/10" style={{ width: Math.max(18, Math.min(44, size * 1.2)), height: Math.max(18, Math.min(44, size * 1.2)) }} />
              </div>
            </div>
            <SizeControl value={size} onChange={setSize} />
          </section>

          <section data-testid="eraser-scope-section" className="space-y-1.5">
            <h3 className="text-[11px] font-semibold text-muted-foreground">نطاق الممحاة</h3>
            <label className="flex min-h-8 items-center gap-2 rounded-md px-1 text-xs">
              <input type="checkbox" checked={onlyHighlighter} onChange={(event) => setOnlyHighlighter(event.target.checked)} />
              <span>مسح الماركر فقط</span>
            </label>
            <label className="block space-y-1 rounded-md border border-border/70 p-2 text-[10px]">
              <span className="flex items-center justify-between gap-2">
                <span>استجابة تتبّع الحركة</span>
                <output className="tabular-nums">{sensitivity}%</output>
              </span>
              <input type="range" min="50" max="200" step="10" value={sensitivity} onChange={(event) => setSensitivity(Number(event.target.value))} className="w-full accent-[#168c89]" />
              <span className="block leading-relaxed text-muted-foreground">تؤثر على كثافة تتبّع الحركة فقط، ولا تغيّر قطر الدائرة.</span>
            </label>
            <p className="rounded-md bg-secondary/60 px-2 py-1.5 text-[10px] leading-relaxed text-muted-foreground">
              حساسية الضغط غير مفعّلة: لم تُرصد بيانات ضغط متغيرة وموثوقة من القلم.
            </p>
          </section>

          <section data-testid="eraser-document-section" className="grid gap-1 border-t border-border/70 pt-2">
            <h3 className="mb-0.5 text-[11px] font-semibold text-muted-foreground">تعليقات المستند</h3>
            <button className="min-h-8 rounded-md border border-red-300/70 px-2 text-start text-xs text-red-700">مسح تعليقات كل صفحات PDF…</button>
            <button className="min-h-8 rounded-md border border-[#bd9947] px-2 text-start text-xs">استعادة آخر مسح شامل</button>
            <button className="min-h-8 rounded-md bg-[#168c89] px-2 text-start text-xs text-white">تصدير PDF مع التعليقات…</button>
          </section>
        </div>
      </section>
    </main>
  );
}
