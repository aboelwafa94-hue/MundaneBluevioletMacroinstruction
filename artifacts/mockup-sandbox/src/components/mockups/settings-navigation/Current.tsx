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

const buttonBase =
  "transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))] focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(var(--background))]";

export function Current() {
  const [activeSectionId, setActiveSectionId] = useState("radial");

  return (
    <div dir="rtl" className="settings-preview settings-preview-desktop min-h-screen bg-background p-5 text-foreground">
      <aside
        aria-label="فئات الإعدادات"
        data-testid="settings-category-sidebar"
        className="mx-auto w-full max-w-[390px] border-b border-border bg-sidebar md:border-b-0 md:border-e"
      >
        <nav aria-label="أقسام الإعدادات" className="settings-preview-nav flex gap-2 overflow-x-auto p-3 md:sticky md:top-0 md:block md:space-y-6 md:overflow-visible md:p-4 lg:p-5">
          <section className="settings-preview-group shrink-0 md:shrink">
            <h2 className="settings-preview-heading mb-2 hidden px-2 text-[11px] font-semibold tracking-wide text-muted-foreground md:block">
              القراءة والشرح
            </h2>
            <div className="settings-preview-items flex gap-1.5 md:block md:space-y-1">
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
                    className={`${buttonBase} group flex min-h-10 items-center gap-2.5 whitespace-nowrap rounded-lg border px-3 text-start text-sm md:w-full md:whitespace-normal md:border-transparent md:px-3 ${
                      active
                        ? "border-[hsl(var(--petrol)/.42)] bg-[hsl(var(--petrol)/.12)] text-foreground md:border-s-[3px] md:border-s-[hsl(var(--gold))] md:bg-[hsl(var(--petrol)/.10)]"
                        : "border-border/70 text-muted-foreground hover:border-[hsl(var(--petrol)/.35)] hover:bg-secondary/70 hover:text-foreground md:hover:border-transparent"
                    }`}
                  >
                    <Icon aria-hidden="true" className={`size-4 shrink-0 ${active ? "text-[hsl(var(--gold))]" : "opacity-75"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{item.label}</span>
                      <span className="settings-preview-description hidden truncate text-[11px] text-muted-foreground md:block">
                        {item.description}
                      </span>
                    </span>
                    {active && <ChevronLeft aria-hidden="true" className="settings-preview-chevron hidden size-3.5 shrink-0 opacity-70 md:block" />}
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
