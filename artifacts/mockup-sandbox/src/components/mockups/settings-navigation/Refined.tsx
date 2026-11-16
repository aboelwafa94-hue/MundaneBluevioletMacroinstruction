import { useState } from "react";
import {
  ChevronLeft,
  FileText,
  LayoutGrid,
  PenLine,
  SlidersHorizontal,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import "./_group.css";

const items: Array<{ id: string; label: string; description: string; icon: LucideIcon }> = [
  { id: "pdf", label: "عارض PDF", description: "التكبير والتمرير وعرض الصفحات", icon: FileText },
  { id: "annotation", label: "أدوات التعليق", description: "أقلام وألوان وسماكة وأشكال", icon: PenLine },
  { id: "radial", label: "الشريط العائم والراديال", description: "التخطيط والحجم والشفافية وترتيب الراديال", icon: SlidersHorizontal },
  { id: "toolbar-customize", label: "تخصيص Smart Dock", description: "تثبيت الحواف وإدارة الأدوات والترتيب", icon: LayoutGrid },
  { id: "tact", label: "قلم TACT", description: "السرعة والتنعيم واختبار القلم", icon: WandSparkles },
];

export function Refined() {
  const [activeSectionId, setActiveSectionId] = useState("radial");

  return (
    <div dir="rtl" className="settings-preview min-h-screen bg-background p-5 text-foreground">
      <aside
        aria-label="فئات الإعدادات"
        data-testid="settings-category-sidebar"
        className="mx-auto w-full max-w-[390px] rounded-2xl border border-sidebar-border bg-sidebar p-3 shadow-sm"
      >
        <nav aria-label="أقسام الإعدادات">
          <section>
            <header className="mb-2 flex items-center justify-between border-b border-border/80 px-2 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">القراءة والشرح</h2>
                <p className="mt-0.5 text-[11px] text-muted-foreground">إعدادات القراءة وأدوات الشرح</p>
              </div>
              <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                {items.length} أقسام
              </span>
            </header>
            <div className="space-y-1.5">
              {items.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeSectionId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`settings-nav-${item.id}`}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setActiveSectionId(item.id)}
                    title={item.description}
                    className={`group relative flex min-h-[4.25rem] w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-start transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))] focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(var(--background))] ${
                      active
                        ? "border-[hsl(var(--petrol)/.24)] bg-[hsl(var(--petrol)/.08)] text-foreground before:absolute before:inset-y-3 before:right-0 before:w-1 before:rounded-full before:bg-[hsl(var(--petrol))]"
                        : "border-transparent text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                    }`}
                  >
                    <span className={`grid size-10 shrink-0 place-items-center rounded-xl transition-colors ${
                      active
                        ? "bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]"
                        : "bg-secondary/80 text-muted-foreground group-hover:bg-secondary group-hover:text-foreground"
                    }`}>
                      <Icon aria-hidden="true" className="size-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[13px] leading-5 ${active ? "font-semibold" : "font-medium"}`}>
                        {item.label}
                      </span>
                      <span className="mt-0.5 block whitespace-normal text-[11px] leading-[1.45] text-muted-foreground">
                        {item.description}
                      </span>
                    </span>
                    {active && <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-[hsl(var(--petrol))]" />}
                  </button>
                );
              })}
            </div>
          </section>
        </nav>
      </aside>
    </div>
  );
}
