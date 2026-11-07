import { useState, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eraser,
  EyeOff,
  GripVertical,
  Hand,
  Highlighter,
  Maximize2,
  Minus,
  MousePointer2,
  PanelRight,
  PanelTop,
  PenLine,
  Redo2,
  SlidersHorizontal,
  Type,
  Undo2,
} from "lucide-react";
import "./_group.css";

type Tool = "select" | "pen" | "highlight" | "eraser" | "shapes" | "text";
const paletteColors = ["#172a46", "#b84735", "#218b8c", "#d0a239", "#f0eee5", "#6f7db7"];

type ToolbarButtonProps = {
  children: ReactNode;
  label: string;
  active?: boolean;
  onClick: () => void;
  className?: string;
  testId: string;
};

function ToolbarButton({ children, label, active, onClick, className = "", testId }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={`toolbar-action relative shrink-0 size-8 grid place-items-center rounded-lg transition-[background-color,color,transform] duration-150 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[hsl(var(--gold))] ${
        active
          ? "bg-primary text-primary-foreground shadow-[inset_0_-2px_0_hsl(var(--gold))]"
          : "text-[hsl(216_16%_68%)] hover:text-foreground hover:bg-secondary"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Current() {
  const [tool, setTool] = useState<Tool>("pen");
  const [inputMode, setInputMode] = useState<"write" | "scroll">("write");
  const [pointerOn, setPointerOn] = useState(false);
  const [color, setColor] = useState(paletteColors[0]);
  const [quickColors, setQuickColors] = useState(["#172a46", "#b84735", "#218b8c"]);
  const [selectedWidth, setSelectedWidth] = useState(1);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [visible, setVisible] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [page, setPage] = useState(12);

  const toggleMenu = (menu: string) => setOpenMenu((current) => current === menu ? null : menu);
  const applyColor = (next: string) => setColor(next);

  return (
    <main className="annotation-toolbar-preview min-h-screen bg-[#0e1a2b]">
      <section className="annotation-toolbar-preview__workspace">
        <header className="absolute inset-x-0 top-0 z-10 flex h-10 items-center justify-between border-b border-white/5 bg-[#111d2e]/90 px-4 font-sans text-[11px] text-slate-400">
          <span>Algebra II · Functions and graphs.pdf</span>
          <span className="font-mono-num">{page} / 48</span>
        </header>
        <article className="annotation-toolbar-preview__page" aria-label="Sample PDF page">
          <div className="page-subtitle">CHAPTER 4 · ANALYTIC METHODS</div>
          <h2>Transformations of a Function</h2>
          <p>
            A transformation changes the position or shape of a graph while preserving
            its essential relationship between input and output. Begin with the parent
            function, then apply each change in sequence.
          </p>
          <p>
            For a function <span dir="ltr">f(x)</span>, a vertical translation by
            <span dir="ltr"> k</span> units is written as <span dir="ltr">g(x) = f(x) + k</span>.
            When <span dir="ltr">k &gt; 0</span>, the graph moves upward; when
            <span dir="ltr">k &lt; 0</span>, it moves downward.
          </p>
          <div className="equation">g(x) = a · f(x − h) + k</div>
          <p>
            The parameters <span dir="ltr">h</span> and <span dir="ltr">k</span>
            control horizontal and vertical translation. The factor
            <span dir="ltr"> a</span> controls reflection and vertical scale.
          </p>
          <div className="page-mark" aria-hidden="true" />
          <p>
            <strong>Worked example.</strong> Let <span dir="ltr">f(x) = x²</span>.
            Describe the graph of <span dir="ltr">g(x) = 2(x − 3)² − 1</span> relative
            to the parent parabola.
          </p>
          <p>
            The graph is stretched vertically by a factor of two, shifted three units
            to the right, and translated one unit down. Its vertex is therefore
            <span dir="ltr"> (3, −1)</span>.
          </p>
          <div className="page-number">{page}</div>
        </article>

        {visible && (
          <div
            data-testid="floating-toolbar"
            data-toolbar-style="compact"
            data-toolbar-theme="dark"
            data-toolbar-collapsed={collapsed}
            role="toolbar"
            aria-label="Annotation toolbar"
            className="floating-toolbar-root absolute left-1/2 top-3 z-30 -translate-x-1/2 select-none transition-[top,left,right,bottom] duration-200"
            style={{ "--toolbar-icon-size": "18px" } as React.CSSProperties}
          >
            <div
              className={`toolbar-surface toolbar-compact flex items-center gap-0.5 p-0.5 rounded-xl border border-[hsl(218_30%_22%/0.8)] bg-[hsl(221_46%_8%/0.78)] backdrop-blur-md shadow-[0_16px_40px_-14px_hsl(222_60%_2%/0.9),inset_0_1px_0_hsl(40_30%_92%/0.05)] flex-row flex-wrap justify-center max-w-[calc(100vw-24px)] min-[900px]:w-max min-[900px]:flex-nowrap ${collapsed ? "hidden" : ""}`}
              data-toolbar-style="compact"
              style={{ opacity: 0.9 }}
            >
              <button
                type="button"
                aria-label="Drag to move, or use arrow keys"
                title="Drag to move, or use arrow keys"
                className="grid place-items-center rounded-lg text-[hsl(216_16%_50%)] hover:text-[hsl(var(--gold))] cursor-grab active:cursor-grabbing touch-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))] w-4 h-8"
              >
                <GripVertical className="size-4" />
              </button>
              <ToolbarButton
                testId="input-mode-toggle"
                label={inputMode === "write" ? "Write mode — click for scroll" : "Scroll mode — click for write"}
                active={inputMode === "write"}
                onClick={() => setInputMode((mode) => mode === "write" ? "scroll" : "write")}
                className={inputMode === "scroll" ? "bg-[hsl(184_50%_15%)] text-[hsl(184_55%_75%)] shadow-[inset_0_-2px_0_hsl(var(--petrol))]" : ""}
              >
                {inputMode === "write"
                  ? <PenLine className="size-[18px] toolbar-scalable-icon" />
                  : <Hand className="size-[18px] toolbar-scalable-icon" />}
              </ToolbarButton>

              <div className="relative flex items-center">
                <ToolbarButton testId="button-presenter-pointer" label="Presenter pointer — never writes" active={pointerOn} onClick={() => setPointerOn((on) => !on)} className={pointerOn ? "bg-[hsl(5_70%_45%)] text-[hsl(40_40%_97%)] shadow-[inset_0_-2px_0_hsl(var(--gold))]" : ""}>
                  <Crosshair className="size-[18px] toolbar-scalable-icon" />
                </ToolbarButton>
                <button type="button" aria-label="Pointer options" aria-expanded={openMenu === "pointer"} onClick={() => toggleMenu("pointer")} className="grid size-5 place-items-center rounded-md text-muted-foreground hover:bg-secondary">
                  <ChevronDown className="size-3" />
                </button>
                {openMenu === "pointer" && <div className="absolute left-0 top-full z-40 mt-2 w-44 rounded-xl border border-[hsl(218_30%_27%)] bg-[hsl(219_40%_12%)] p-2 text-xs shadow-xl">Presenter pointer is {pointerOn ? "on" : "off"}.</div>}
              </div>
              <div aria-hidden className="toolbar-separator bg-[hsl(218_30%_24%)] shrink-0 w-px h-6 mx-1" />

              <ToolbarButton testId="tool-select" label="Select / lasso (S)" active={tool === "select"} onClick={() => setTool("select")}><MousePointer2 className="size-[18px] toolbar-scalable-icon" /></ToolbarButton>
              <div className="relative flex items-center">
              <ToolbarButton testId="tool-pen" label="Ballpoint pen (P)" active={tool === "pen"} onClick={() => setTool("pen")}><PenLine className="size-[18px] toolbar-scalable-icon" /></ToolbarButton>
                <button type="button" aria-label="Pen options" aria-expanded={openMenu === "pen"} onClick={() => toggleMenu("pen")} className="grid size-5 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronDown className="size-3" /></button>
                {openMenu === "pen" && <div className="absolute left-0 top-full z-40 mt-2 rounded-xl border border-[hsl(218_30%_27%)] bg-[hsl(219_40%_12%)] p-2 text-xs shadow-xl">Ballpoint pen · 2.4 px</div>}
              </div>
              <div className="relative flex items-center">
                <ToolbarButton testId="tool-highlight" label="Highlighter (H)" active={tool === "highlight"} onClick={() => setTool("highlight")}><Highlighter className="size-[18px] toolbar-scalable-icon" /></ToolbarButton>
                <button type="button" aria-label="Highlighter options" aria-expanded={openMenu === "highlight"} onClick={() => toggleMenu("highlight")} className="grid size-5 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronDown className="size-3" /></button>
                {openMenu === "highlight" && <div className="absolute left-0 top-full z-40 mt-2 rounded-xl border border-[hsl(218_30%_27%)] bg-[hsl(219_40%_12%)] p-2 text-xs shadow-xl">Highlighter · 40% opacity</div>}
              </div>
              <div className="relative flex items-center">
                <ToolbarButton testId="tool-eraser" label="Eraser (E)" active={tool === "eraser"} onClick={() => setTool("eraser")}><Eraser className="size-[18px] toolbar-scalable-icon" /></ToolbarButton>
                <button type="button" aria-label="Eraser options" aria-expanded={openMenu === "eraser"} onClick={() => toggleMenu("eraser")} className="grid size-5 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronDown className="size-3" /></button>
                {openMenu === "eraser" && <div className="absolute left-0 top-full z-40 mt-2 rounded-xl border border-[hsl(218_30%_27%)] bg-[hsl(219_40%_12%)] p-2 text-xs shadow-xl">Partial erase · 16 px</div>}
              </div>
              <div className="relative flex items-center">
                <ToolbarButton testId="tool-shape" label="Shapes: Line (L)" active={tool === "shapes"} onClick={() => setTool("shapes")}><Minus className="size-[18px] toolbar-scalable-icon" /></ToolbarButton>
                <button type="button" aria-label="Shape options" aria-expanded={openMenu === "shape"} onClick={() => toggleMenu("shape")} className="grid size-5 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronDown className="size-3" /></button>
                {openMenu === "shape" && <div className="absolute left-0 top-full z-40 flex gap-2 rounded-xl border border-[hsl(218_30%_27%)] bg-[hsl(219_40%_12%)] p-2 text-xs shadow-xl"><span>Line</span><span>Arrow</span><span>Rectangle</span><span>Ellipse</span></div>}
              </div>
              <ToolbarButton testId="tool-text" label="Text (T)" active={tool === "text"} onClick={() => setTool("text")}><Type className="size-[18px] toolbar-scalable-icon" /></ToolbarButton>
              <div aria-hidden className="toolbar-separator bg-[hsl(218_30%_24%)] shrink-0 w-px h-6 mx-1" />

              <div data-testid="toolbar-quick-colors" role="group" aria-label="Quick colors" className="relative flex shrink-0 items-center gap-1 rounded-full border border-[hsl(218_30%_30%/0.75)] bg-[hsl(221_46%_7%/0.76)] px-1.5 py-1 shadow-sm flex-row">
                {quickColors.map((quickColor, index) => (
                  <div className="relative flex items-center gap-px" key={`quick-${index}`}>
                    <button type="button" aria-label={`Apply quick color ${index + 1}`} aria-pressed={color.toLowerCase() === quickColor.toLowerCase()} onClick={() => applyColor(quickColor)} className={`size-6 rounded-full border border-white/40 shadow-sm transition-transform hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))] ${color.toLowerCase() === quickColor.toLowerCase() ? "ring-2 ring-[hsl(var(--gold))] ring-offset-1 ring-offset-[hsl(221_46%_8%)]" : ""}`} style={{ background: quickColor }} />
                    <button type="button" aria-label={`Edit quick color ${index + 1}`} aria-expanded={openMenu === `color-${index}`} onClick={() => toggleMenu(`color-${index}`)} className="grid size-4 shrink-0 place-items-center rounded-full bg-[hsl(221_46%_4%/0.85)] text-[hsl(var(--gold))] hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))]"><ChevronDown className="size-2.5" /></button>
                    {openMenu === `color-${index}` && <div className="absolute left-0 top-full z-[1300] mt-2 grid w-40 grid-cols-4 gap-2 rounded-xl border border-[hsl(218_30%_27%)] bg-[hsl(219_40%_12%)] p-2 shadow-xl">{paletteColors.map((choice) => <button key={choice} type="button" aria-label={`Choose ${choice}`} onClick={() => { const updated = [...quickColors]; updated[index] = choice; setQuickColors(updated); setColor(choice); setOpenMenu(null); }} className="size-6 rounded-full border border-white/20" style={{ background: choice }} />)}</div>}
                  </div>
                ))}
              </div>
              <div className="toolbar-compact-width hidden items-center gap-0.5 px-1" role="group" aria-label="Quick stroke widths">
                {[0, 1, 3].map((size) => (
                  <button key={size} type="button" aria-label={`Width ${[1, 2, 4, 8][size]}`} aria-pressed={selectedWidth === size} onClick={() => setSelectedWidth(size)} className={`size-6 grid place-items-center rounded-md hover:bg-secondary ${selectedWidth === size ? "bg-secondary ring-1 ring-[hsl(var(--gold))]" : ""}`}>
                    <span className="rounded-full" style={{ width: Math.min(18, 3 + [1, 2, 4, 8][size] * 1.2), height: Math.min(18, 3 + [1, 2, 4, 8][size] * 1.2), background: color }} />
                  </button>
                ))}
                <button type="button" aria-label="Set exact thickness" aria-expanded={openMenu === "width"} onClick={() => toggleMenu("width")} className={`toolbar-compact-width-toggle grid size-7 place-items-center rounded-md hover:bg-secondary ${openMenu === "width" ? "bg-secondary text-[hsl(var(--gold))]" : ""}`}><SlidersHorizontal className="size-4" /></button>
                {openMenu === "width" && <div className="absolute left-0 top-full z-40 mt-2 flex gap-2 rounded-xl border border-[hsl(218_30%_27%)] bg-[hsl(219_40%_12%)] p-2 text-xs shadow-xl">Fine thickness <input aria-label="Fine thickness" type="range" min="1" max="20" defaultValue="4" /></div>}
              </div>

              <div className="relative toolbar-classic-only">
                <ToolbarButton testId="button-color" label="Color" onClick={() => toggleMenu("color")}><span className="size-5 rounded-full ring-2 ring-[hsl(218_30%_30%)]" style={{ background: color }} /></ToolbarButton>
              </div>
              <div className="relative toolbar-classic-only">
                <ToolbarButton testId="button-width" label="Stroke width" onClick={() => toggleMenu("width")}><span className="rounded-full bg-current size-2" /></ToolbarButton>
              </div>
              <div aria-hidden className="toolbar-separator bg-[hsl(218_30%_24%)] shrink-0 w-px h-6 mx-1" />
              <ToolbarButton testId="button-undo" label="Undo" onClick={() => {}} className="toolbar-classic-only toolbar-classic-essential"><Undo2 className="size-[18px] toolbar-scalable-icon" /></ToolbarButton>
              <ToolbarButton testId="button-redo" label="Redo" onClick={() => {}} className="toolbar-classic-only toolbar-classic-essential"><Redo2 className="size-[18px] toolbar-scalable-icon" /></ToolbarButton>
              <div aria-hidden className="toolbar-separator bg-[hsl(218_30%_24%)] shrink-0 w-px h-6 mx-1" />
              <div className="relative toolbar-classic-only">
                <ToolbarButton testId="button-toolbar-dock" label="Toolbar position" onClick={() => toggleMenu("dock")}><PanelTop className="size-[17px] toolbar-scalable-icon" /></ToolbarButton>
              </div>
              <ToolbarButton testId="button-toolbar-fullscreen" label="Fullscreen" onClick={() => {}} className="toolbar-classic-only toolbar-classic-essential"><Maximize2 className="size-[17px] toolbar-scalable-icon" /></ToolbarButton>
              <ToolbarButton testId="button-toggle-files-sidebar" label="Show file sidebar" onClick={() => {}} className="toolbar-classic-only toolbar-classic-essential"><PanelRight className="size-[17px] toolbar-scalable-icon" /></ToolbarButton>
              <ToolbarButton testId="button-toolbar-style" label="Change toolbar layout" active onClick={() => {}}><PanelTop className="size-[17px] toolbar-scalable-icon" /></ToolbarButton>
              <ToolbarButton testId="button-toolbar-collapse" label="Collapse toolbar" onClick={() => setCollapsed(true)}><ChevronUp className="size-[17px] toolbar-scalable-icon" /></ToolbarButton>
              <ToolbarButton testId="button-hide-toolbar" label="Hide toolbar" onClick={() => setVisible(false)}><EyeOff className="size-[17px] toolbar-scalable-icon" /></ToolbarButton>
            </div>
            {collapsed && (
              <div className="flex items-center gap-1 rounded-xl border border-[hsl(218_30%_22%/0.8)] bg-[hsl(221_46%_8%/0.78)] p-1 shadow-[0_16px_40px_-14px_hsl(222_60%_2%/0.9)] backdrop-blur-md">
                <button type="button" aria-label="Drag to move toolbar" className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary touch-none cursor-grab active:cursor-grabbing"><GripVertical className="size-4" /></button>
                <button type="button" aria-label={inputMode === "scroll" ? "Switch to write mode" : "Switch to scroll mode"} aria-pressed={inputMode === "write"} onClick={() => setInputMode((mode) => mode === "write" ? "scroll" : "write")} className={`h-7 rounded-md px-2 text-[10px] font-bold tracking-wide ${inputMode === "write" ? "bg-[hsl(var(--petrol))] text-white" : "bg-secondary text-foreground"}`}>{inputMode === "write" ? "WRITE · كتابة" : "SCROLL · تمرير"}</button>
                <div className="flex items-center gap-1 rounded-full border border-[hsl(218_30%_30%/0.75)] bg-[hsl(221_46%_7%/0.76)] px-1.5 py-1">
                  {quickColors.map((quickColor, index) => <button key={`collapsed-${index}`} type="button" aria-label={`Apply quick color ${index + 1}`} onClick={() => applyColor(quickColor)} className="size-6 rounded-full border border-white/40" style={{ background: quickColor }} />)}
                </div>
                <button type="button" onClick={() => setCollapsed(false)} aria-label="Expand toolbar" className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronDown className="size-4" /></button>
              </div>
            )}
          </div>
        )}
        {!visible && <button type="button" aria-label="Show toolbar" title="Show toolbar" onClick={() => setVisible(true)} className="absolute left-1/2 top-3 z-30 grid size-10 -translate-x-1/2 place-items-center rounded-full border border-[hsl(var(--gold)/0.45)] bg-[hsl(221_46%_9%/0.94)] text-[hsl(var(--gold))] shadow-xl"><PanelTop className="size-[18px]" /></button>}
        <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-white/10 bg-[#111d2e]/90 px-3 py-1.5 text-xs text-slate-300">
          <button type="button" aria-label="Previous page" onClick={() => setPage((current) => Math.max(1, current - 1))}>‹</button>
          <span className="font-mono-num">{page} / 48</span>
          <button type="button" aria-label="Next page" onClick={() => setPage((current) => Math.min(48, current + 1))}>›</button>
        </div>
      </section>
    </main>
  );
}
