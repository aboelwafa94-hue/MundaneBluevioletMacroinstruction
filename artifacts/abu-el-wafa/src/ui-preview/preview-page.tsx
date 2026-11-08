import { useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  ArrowRight, BookOpen, Calculator, ChevronLeft, ChevronRight, Clock3, CloudOff,
  FilePlus2, FileText, Folder, FolderOpen, Highlighter, Home, Image, Minus,
  Maximize2, MoreHorizontal, MousePointer2, Move, PenLine, Plus, Search, Settings2, Shapes,
  ShieldCheck, SlidersHorizontal, Star, Sun, Moon, StickyNote, Type, Undo2, Redo2, X,
  ZoomIn, ZoomOut, Presentation, PanelRight, ArrowUpDown,
} from "lucide-react";
import "./preview-page.css";

type DocumentItem = {
  id: string;
  title: string;
  category: string;
  updated: string;
  size: string;
  pages: number;
  favorite: boolean;
  kind: "ملف PDF" | "مذكرة";
};

const startingDocuments: DocumentItem[] = [
  { id: "fractions", title: "مراجعة الكسور والأعداد النسبية", category: "الصف الأول الإعدادي", updated: "منذ ١٨ دقيقة", size: "2.4 م.ب", pages: 18, favorite: true, kind: "ملف PDF" },
  { id: "geometry", title: "الهندسة — الزوايا والمثلثات", category: "الصف الثاني الإعدادي", updated: "أمس، ٨:٤٠ م", size: "4.8 م.ب", pages: 32, favorite: false, kind: "ملف PDF" },
  { id: "algebra", title: "تمارين الجبر — الوحدة الثالثة", category: "الصف الأول الإعدادي", updated: "أمس، ١:١٥ م", size: "1.7 م.ب", pages: 12, favorite: true, kind: "ملف PDF" },
  { id: "lesson-notes", title: "تحضير درس النسبة والتناسب", category: "ملاحظاتي", updated: "١٢ مايو، ٩:٢٢ ص", size: "مذكرة", pages: 3, favorite: false, kind: "مذكرة" },
  { id: "measurement", title: "وحدات القياس والتحويل بينها", category: "الصف الثاني الإعدادي", updated: "١٠ مايو، ٤:٠٥ م", size: "3.1 م.ب", pages: 24, favorite: false, kind: "ملف PDF" },
];

const folders = [
  { name: "الصف الأول الإعدادي", count: "١٢", color: "#78aaa3" },
  { name: "الصف الثاني الإعدادي", count: "٨", color: "#d4b36f" },
  { name: "ملاحظاتي", count: "٦", color: "#a89ac1" },
];

const toolDetails: Record<string, { title: string; mode: string }> = {
  pointer: { title: "تحديد", mode: "النقر والسحب للتحديد" },
  hand: { title: "تحريك الصفحة", mode: "سحب الصفحة داخل مساحة العمل" },
  pen: { title: "قلم", mode: "سُمك الخط" },
  marker: { title: "تمييز", mode: "شفافية التمييز" },
  text: { title: "إضافة نص", mode: "حجم الخط" },
  note: { title: "ملاحظة", mode: "نمط الملاحظة" },
  shape: { title: "أشكال", mode: "الشكل" },
  image: { title: "صورة", mode: "إطار الصورة" },
  eraser: { title: "ممحاة", mode: "حجم الممحاة" },
  measure: { title: "قياس", mode: "نوع القياس" },
};

function ToolButton({
  id, label, icon, active, onClick, testId, swatch,
}: {
  id: string; label: string; icon: ReactNode; active: boolean;
  onClick: () => void; testId: string; swatch?: string;
}) {
  return (
    <button
      type="button"
      className={`tool-button${active ? " is-selected" : ""}`}
      data-testid={testId}
      data-tool={id}
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {swatch ? <i className="tool-color" style={{ background: swatch }} /> : icon}
      <span>{label}</span>
    </button>
  );
}

export default function AbuElWafaPreviewPage() {
  const [documents, setDocuments] = useState(startingDocuments);
  const [activeFilter, setActiveFilter] = useState("الكل");
  const [query, setQuery] = useState("");
  const [openedDocument, setOpenedDocument] = useState<DocumentItem | null>(startingDocuments[0]);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeTool, setActiveTool] = useState("pen");
  const [toolColor, setToolColor] = useState("#d4b36f");
  const [lineWidth, setLineWidth] = useState(3);
  const [pageNumber, setPageNumber] = useState(4);
  const [railTab, setRailTab] = useState("المحتويات");
  const [toast, setToast] = useState("");
  const [inputMode, setInputMode] = useState<"write" | "scroll">("write");
  const [workspaceMode, setWorkspaceMode] = useState<"pdf" | "board">("pdf");
  const [zoom, setZoom] = useState(100);
  const [railVisible, setRailVisible] = useState(false);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2300);
  };
  const visibleDocuments = useMemo(() => {
    const normalized = query.trim();
    return documents.filter((doc) => {
      const matchesQuery = !normalized || `${doc.title} ${doc.category}`.includes(normalized);
      const matchesFilter =
        activeFilter === "الكل" ||
        (activeFilter === "المفضلة" && doc.favorite) ||
        (activeFilter === "الأخيرة" && ["fractions", "geometry", "algebra"].includes(doc.id)) ||
        activeFilter === doc.category;
      return matchesQuery && matchesFilter;
    });
  }, [activeFilter, documents, query]);

  const openDocument = (doc: DocumentItem) => {
    setOpenedDocument(doc);
    setPageNumber(4);
  };
  const toggleFavorite = (id: string) => {
    setDocuments((current) => current.map((doc) => doc.id === id ? { ...doc, favorite: !doc.favorite } : doc));
  };
  const settingsButton = (
    <button
      type="button"
      className="icon-button settings-trigger"
      data-testid="button-global-settings"
      aria-label="الإعدادات العامة"
      title="الإعدادات"
      onClick={() => setSettingsOpen(true)}
    >
      <Settings2 />
    </button>
  );

  const renderFavorite = (doc: DocumentItem, placement: "card" | "row") => (
    <button
      type="button"
      className={`favorite-button${doc.favorite ? " is-favorite" : ""}`}
      data-testid={`button-favorite-${placement}-${doc.id}`}
      aria-label={doc.favorite ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}
      aria-pressed={doc.favorite}
      onClick={(event) => {
        event.stopPropagation();
        toggleFavorite(doc.id);
      }}
    >
      <Star fill={doc.favorite ? "currentColor" : "none"} />
    </button>
  );

  const renderFileMark = (doc: DocumentItem) => (
    <span className="file-mark" aria-hidden="true">
      {doc.kind === "مذكرة" ? <StickyNote /> : <FileText />}
    </span>
  );

  const toolGroups = [
    {
      name: "التنقل",
      tools: [
        { id: "pointer", label: "تحديد", icon: <MousePointer2 /> },
        { id: "hand", label: "تحريك", icon: <Move /> },
      ],
    },
    {
      name: "الكتابة والرسم",
      tools: [
        { id: "pen", label: "قلم", icon: <PenLine /> },
        { id: "marker", label: "تمييز", icon: <Highlighter /> },
        { id: "eraser", label: "ممحاة", icon: <X /> },
      ],
    },
    {
      name: "إضافات",
      tools: [
        { id: "text", label: "نص", icon: <Type /> },
        { id: "note", label: "ملاحظة", icon: <StickyNote /> },
        { id: "shape", label: "شكل", icon: <Shapes /> },
        { id: "image", label: "صورة", icon: <Image /> },
      ],
    },
    {
      name: "أدوات الدرس",
      tools: [
        { id: "measure", label: "قياس", icon: <Calculator /> },
        { id: "line", label: "خط", icon: <Minus /> },
      ],
    },
  ];

  const toggleTheme = (value: "dark" | "light") => setTheme(value);

  return (
    <div className="aew-preview" data-theme={theme} dir="rtl">
      <main className="preview-frame">
        <div className="preview-notice" data-testid="notice-design-preview">معاينة تصميمية فقط</div>

        {!openedDocument ? (
          <>
            <header className="app-bar" data-testid="library-topbar">
              <div className="brand-lockup">
                <div className="brand-seal"><BookOpen /></div>
                <div>
                  <div className="brand-name">ابوالوفا</div>
                  <div className="brand-subtitle">استوديو الدراسة</div>
                </div>
              </div>
              <div className="bar-divider" />
              <div className="bar-context">
                <div className="context-kicker">مكتبتك المحلية</div>
                <div className="context-title">مكان واحد لملفات الدروس وملاحظاتك</div>
              </div>
              <div className="bar-actions">
                <button
                  type="button"
                  className="secondary-button"
                  data-testid="button-demo-import"
                  onClick={() => notify("هذه معاينة — لا يتم فتح ملفات أو استيرادها")}
                >
                  <FilePlus2 /> <span>استيراد تجريبي</span>
                </button>
                {settingsButton}
              </div>
            </header>

            <div className="library-layout">
              <aside className="library-sidebar" aria-label="التنقل في المكتبة">
                <p className="side-label">المكتبة</p>
                <nav className="nav-list">
                  {[
                    { label: "الكل", icon: <Home />, count: "٢٦" },
                    { label: "الأخيرة", icon: <Clock3 />, count: "٥" },
                    { label: "المفضلة", icon: <Star />, count: String(documents.filter((doc) => doc.favorite).length) },
                  ].map((item) => (
                    <button
                      type="button"
                      key={item.label}
                      className={`nav-item${activeFilter === item.label ? " is-active" : ""}`}
                      data-testid={`filter-${item.label}`}
                      aria-pressed={activeFilter === item.label}
                      onClick={() => setActiveFilter(item.label)}
                    >
                      {item.icon}<span>{item.label}</span><span className="nav-count">{item.count}</span>
                    </button>
                  ))}
                </nav>
                <div className="folder-heading">
                  <p className="side-label">مجلدات الصفوف</p>
                  <button type="button" className="mini-add" data-testid="button-demo-folder" aria-label="مجلد تجريبي جديد" onClick={() => notify("إضافة المجلدات غير متاحة في هذه المعاينة")}><Plus /></button>
                </div>
                <div className="nav-list">
                  {folders.map((folder) => (
                    <button
                      type="button"
                      className={`nav-item${activeFilter === folder.name ? " is-active" : ""}`}
                      data-testid={`filter-folder-${folder.name}`}
                      aria-pressed={activeFilter === folder.name}
                      key={folder.name}
                      onClick={() => setActiveFilter(folder.name)}
                    >
                      <Folder style={{ color: folder.color }} /><span>{folder.name}</span><span className="nav-count">{folder.count}</span>
                    </button>
                  ))}
                </div>
                <div className="storage-note">
                  <div className="storage-line"><strong>المساحة المحلية</strong><span>٢٫٨ / ٨ جيجابايت</span></div>
                  <div className="storage-track"><div className="storage-fill" /></div>
                  <div className="storage-caption">ملفاتك تبقى على هذا الجهاز</div>
                </div>
              </aside>

              <section className="library-main" aria-label="محتوى المكتبة">
                <div className="library-heading">
                  <div>
                    <div className="eyebrow">مكتبة ابوالوفا</div>
                    <h1>{activeFilter === "الكل" ? "أهلاً بعودتك" : activeFilter}</h1>
                    <p className="heading-sub">ملفاتك مرتبة لتصل إلى الدرس الذي تحتاجه بسرعة.</p>
                  </div>
                  <button
                    type="button"
                    className="primary-button"
                    data-testid="button-open-sample"
                    onClick={() => openDocument(documents[0])}
                  >
                    <FolderOpen /> فتح مستند تجريبي
                  </button>
                </div>

                <div className="search-row">
                  <label className="search-box">
                    <Search />
                    <input
                      type="search"
                      value={query}
                      data-testid="input-library-search"
                      aria-label="ابحث في المكتبة"
                      placeholder="ابحث عن مستند أو مجلد..."
                      onChange={(event) => setQuery(event.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="secondary-button filter-button"
                    data-testid="button-sort-files"
                    onClick={() => notify("الترتيب الحالي: الأحدث أولاً")}
                  >
                    <SlidersHorizontal /> ترتيب
                  </button>
                </div>

                <div className="section-heading">
                  <h2>تابع من حيث توقفت</h2>
                  <span className="section-meta">آخر ما فتحته</span>
                </div>
                <div className="recent-strip">
                  {documents.slice(0, 3).map((doc, index) => (
                    <article
                      key={doc.id}
                      className="recent-card"
                      style={{ "--card-accent": index === 1 ? "#d4b36f" : "#318b85" } as CSSProperties}
                      data-testid={`card-recent-${doc.id}`}
                      tabIndex={0}
                      role="button"
                      onClick={() => openDocument(doc)}
                      onKeyDown={(event) => { if (event.key === "Enter") openDocument(doc); }}
                    >
                      {renderFileMark(doc)}
                      <div className="recent-copy">
                        <span className="file-title">{doc.title}</span>
                        <div className="file-meta"><span>{doc.category}</span><span>·</span><span>{doc.pages} صفحة</span></div>
                        <div className="recent-page">آخر صفحة: {index === 0 ? "٤" : index === 1 ? "١٢" : "٧"}</div>
                      </div>
                      {renderFavorite(doc, "card")}
                    </article>
                  ))}
                </div>

                <div className="section-heading">
                  <h2>{query || activeFilter !== "الكل" ? "نتائج المكتبة" : "ملفاتك"}</h2>
                  <span className="section-meta">{visibleDocuments.length} مستندات</span>
                </div>
                <div className="files-panel">
                  {visibleDocuments.length ? (
                    <>
                      <div className="file-list-head"><span>اسم المستند</span><span>المجلد</span><span>آخر فتح</span><span /></div>
                      {visibleDocuments.map((doc) => (
                        <div
                          key={doc.id}
                          className="file-row"
                          data-testid={`row-document-${doc.id}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => openDocument(doc)}
                          onKeyDown={(event) => { if (event.key === "Enter") openDocument(doc); }}
                        >
                          <div className="file-info">
                            {renderFileMark(doc)}
                            <div className="file-copy">
                              <span className="file-title">{doc.title}</span>
                              <span className="file-meta">{doc.size} <span>·</span> {doc.pages} صفحات</span>
                            </div>
                          </div>
                          <span className="type-chip">{doc.category}</span>
                          <span className="updated">{doc.updated}</span>
                          <span className="row-actions">{renderFavorite(doc, "row")}</span>
                        </div>
                      ))}
                    </>
                  ) : (
                    <div className="empty-state" data-testid="empty-library-results">
                      <Search /><strong>لم نعثر على مستند مطابق</strong><span>جرّب كلمة أخرى أو اختر مجلداً مختلفاً.</span>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </>
        ) : (
          <div className="workspace-wrap">
            <header className="app-bar workspace-bar" data-testid="document-topbar">
              <button type="button" className="back-button" data-testid="button-back-library" onClick={() => setOpenedDocument(null)}>
                <ArrowRight /> <span>المكتبة</span>
              </button>
              <div className="bar-divider" />
              <div className="doc-crumb">
                <span className="crumb-icon"><FileText /></span>
                <div className="bar-context">
                  <div className="context-kicker">مكتبة ابوالوفا <span aria-hidden="true">/</span> {openedDocument.category}</div>
                  <div className="context-title doc-title" data-testid="text-open-document-title">{openedDocument.title}</div>
                </div>
              </div>
              <div className="bar-actions">
                <button type="button" className="icon-button" data-testid="button-document-bookmark" aria-label="إضافة المستند للمفضلة" onClick={() => toggleFavorite(openedDocument.id)}>
                  <Star fill={documents.find((doc) => doc.id === openedDocument.id)?.favorite ? "currentColor" : "none"} />
                </button>
                {settingsButton}
              </div>
            </header>

            <section className="toolbar-shell" aria-label="شريط أدوات التعليق">
              <div className="toolbar-scroll" data-testid="toolbar-scroll">
                {toolGroups.map((group) => (
                  <div className="tool-group" key={group.name} role="group" aria-label={group.name}>
                    {group.tools.map((tool) => (
                      <ToolButton
                        key={tool.id}
                        id={tool.id}
                        label={tool.label}
                        icon={tool.icon}
                        active={activeTool === tool.id}
                        onClick={() => setActiveTool(tool.id)}
                        testId={`tool-${tool.id}`}
                      />
                    ))}
                    {group.name === "الكتابة والرسم" && (
                      <>
                        <span className="tool-group-label">لون</span>
                        <ToolButton id="color-gold" label="ذهبي" icon={null} active={toolColor === "#d4b36f"} onClick={() => setToolColor("#d4b36f")} testId="tool-color-gold" swatch="#d4b36f" />
                        <ToolButton id="color-petrol" label="بترولي" icon={null} active={toolColor === "#3e9991"} onClick={() => setToolColor("#3e9991")} testId="tool-color-petrol" swatch="#3e9991" />
                        <ToolButton id="color-rose" label="قرمزي" icon={null} active={toolColor === "#bd6d62"} onClick={() => setToolColor("#bd6d62")} testId="tool-color-rose" swatch="#bd6d62" />
                      </>
                    )}
                    <span className="tool-group-label">{group.name}</span>
                  </div>
                ))}
                <div className="tool-group" role="group" aria-label="تراجع وإعادة">
                  <button type="button" className="tool-button" data-testid="button-undo" aria-label="تراجع" onClick={() => notify("لا توجد تعديلات في المعاينة")}><Undo2 /><span>تراجع</span></button>
                  <button type="button" className="tool-button" data-testid="button-redo" aria-label="إعادة" onClick={() => notify("لا توجد تعديلات لإعادتها")}><Redo2 /><span>إعادة</span></button>
                  <span className="tool-group-label">السجل</span>
                </div>
              </div>
            </section>

            <div className="settings-row" data-testid="contextual-tool-settings">
              <div className="setting-context">
                <span className="active-tool-tag"><PenLine />{toolDetails[activeTool]?.title ?? "أداة"}</span>
              </div>
              <div className="settings-controls">
                <span className="setting-label">{toolDetails[activeTool]?.mode ?? "إعدادات الأداة"}</span>
                {activeTool === "pen" || activeTool === "marker" || activeTool === "eraser" ? (
                  <label className="size-control">
                    <span className="setting-label">الحجم</span>
                    <input type="range" min="1" max="10" value={lineWidth} data-testid="input-tool-size" aria-label="حجم الأداة" onChange={(event) => setLineWidth(Number(event.target.value))} />
                    <span className="size-value">{lineWidth}px</span>
                  </label>
                ) : (
                  <select className="setting-select" data-testid="select-tool-style" defaultValue="الافتراضي" aria-label="نمط الأداة">
                    <option>الافتراضي</option><option>رفيع</option><option>واضح</option>
                  </select>
                )}
                <div className="color-picker" aria-label="لون الأداة">
                  {["#d4b36f", "#3e9991", "#bd6d62"].map((color) => (
                    <button key={color} type="button" className={`color-dot${toolColor === color ? " is-chosen" : ""}`} style={{ background: color }} data-testid={`button-context-color-${color.slice(1)}`} aria-label={`اختيار اللون ${color}`} onClick={() => setToolColor(color)} />
                  ))}
                </div>
                <button type="button" className="icon-button" style={{ width: 30, height: 30 }} data-testid="button-tool-more" aria-label="خيارات الأداة" onClick={() => notify("إعدادات الأداة للمعاينة فقط")}><MoreHorizontal /></button>
              </div>
            </div>

            <div className="document-stage">
              <section className={`page-well${workspaceMode === "board" ? " is-board" : ""}`} aria-label={workspaceMode === "pdf" ? "معاينة صفحة PDF" : "معاينة السبورة البيضاء"}>
                <button type="button" className="page-nav prev" data-testid="button-page-previous" aria-label="الصفحة السابقة" onClick={() => setPageNumber((page) => Math.max(1, page - 1))}><ChevronRight /></button>
                {workspaceMode === "pdf" ? <article className="page-paper" data-testid="mock-document-page" style={{ transform: `scale(${zoom / 100})` }}>
                  <div className="paper-topline">
                    <span className="paper-emblem"><BookOpen /> ابوالوفا · الرياضيات</span>
                    <span>الصف الأول الإعدادي</span>
                  </div>
                  <h2 className="paper-title">الكسور والأعداد النسبية</h2>
                  <p className="paper-subtitle">مراجعة مركّزة — الفصل الدراسي الثاني</p>
                  <div className="lesson-band">١. مقارنة الكسور وترتيبها</div>
                  <p className="paper-paragraph">
                    عند مقارنة كسرين لهما المقام نفسه، يكون الكسر الأكبر هو الذي بسطه أكبر.
                    أمّا إذا اختلف المقامان، فنحوّل إلى كسور متكافئة لها مقام مشترك.
                  </p>
                  <div className="formula-box">⅔ &gt; ⅗ &nbsp; because &nbsp; 10/15 &gt; 9/15</div>
                  <div className="lesson-band">تذكّر</div>
                  <p className="paper-paragraph">
                    لإيجاد مقام مشترك نستخدم المضاعف المشترك الأصغر للمقامين، ثم نضرب
                    البسط والمقام في العدد نفسه حتى نحافظ على قيمة الكسر.
                  </p>
                  <p className="paper-paragraph">
                    مثال: رتّب الكسور ١/٢ ، ٣/٤ ، ٢/٣ تصاعدياً. المقام المشترك هو ١٢،
                    فتكون الكسور المكافئة ٦/١٢ ، ٩/١٢ ، ٨/١٢.
                  </p>
                  <div className="formula-box">١/٢ &lt; ٢/٣ &lt; ٣/٤</div>
                  <div className="paper-footer"><span>مادة الرياضيات</span><span>مراجعة وتدريب</span></div>
                  <span className="page-number">{pageNumber}</span>
                </article> : <article className="board-paper" data-testid="mock-whiteboard">
                  <div className="board-heading"><span className="board-mark"><Presentation /></span><div><strong>سبورة الشرح</strong><span>مساحة بيضاء للدرس الحالي</span></div></div>
                  <div className="board-grid" aria-hidden="true" />
                  <div className="board-note">اكتب فكرتك هنا</div>
                  <span className="board-caption">مساحة نموذجية — لا يتم حفظ أي تغييرات</span>
                </article>}
                <button type="button" className="page-nav next" data-testid="button-page-next" aria-label="الصفحة التالية" onClick={() => setPageNumber((page) => Math.min(openedDocument.pages, page + 1))}><ChevronLeft /></button>
                <div className="input-mode-switch" role="group" aria-label="وضع الإدخال">
                  <button type="button" className={inputMode === "write" ? "active" : ""} data-testid="input-mode-write" aria-pressed={inputMode === "write"} onClick={() => setInputMode("write")}><PenLine /><span>كتابة</span></button>
                  <button type="button" className={inputMode === "scroll" ? "active" : ""} data-testid="input-mode-scroll" aria-pressed={inputMode === "scroll"} onClick={() => setInputMode("scroll")}><ArrowUpDown /><span>تمرير</span></button>
                </div>
              </section>

              {railVisible && <aside className="workspace-rail" aria-label="لوحة المستند">
                <div className="rail-tabs">
                  {["المحتويات", "الصفحات"].map((tab) => (
                    <button type="button" key={tab} className={`rail-tab${railTab === tab ? " active" : ""}`} data-testid={`tab-${tab}`} aria-pressed={railTab === tab} onClick={() => setRailTab(tab)}>{tab}</button>
                  ))}
                </div>
                {railTab === "المحتويات" ? (
                  <div className="rail-content">
                    <h3>موضوعات الدرس</h3>
                    <div className="outline-item active"><span>٠١</span>مقارنة الكسور وترتيبها</div>
                    <div className="outline-item"><span>٠٢</span>الكسور المتكافئة</div>
                    <div className="outline-item"><span>٠٣</span>تمارين تطبيقية</div>
                    <div className="page-preview">
                      <div className="mini-page">٠٤</div>
                      <div><strong>الصفحة الحالية</strong><span>صفحة {pageNumber} من {openedDocument.pages}</span></div>
                    </div>
                  </div>
                ) : (
                  <div className="rail-content">
                    <h3>صفحات المستند</h3>
                    {[1, 2, 3, 4, 5].map((page) => (
                      <button type="button" key={page} className={`page-preview${pageNumber === page ? " active" : ""}`} data-testid={`thumbnail-page-${page}`} onClick={() => setPageNumber(page)}>
                        <div className="mini-page">{String(page).padStart(2, "٠")}</div>
                        <div><strong>صفحة {page}</strong><span>{page === 4 ? "الكسور النسبية" : "مراجعة الدرس"}</span></div>
                      </button>
                    ))}
                  </div>
                )}
              </aside>}
            </div>
            <nav className="workspace-controls" aria-label="عناصر التحكم في مساحة العمل">
              <div className="workspace-control-group" role="group" aria-label="التكبير">
                <button type="button" data-testid="button-zoom-out" aria-label="تصغير الصفحة" onClick={() => setZoom((value) => Math.max(60, value - 10))}><ZoomOut /></button>
                <output data-testid="text-zoom-level">{zoom}٪</output>
                <button type="button" data-testid="button-zoom-in" aria-label="تكبير الصفحة" onClick={() => setZoom((value) => Math.min(150, value + 10))}><ZoomIn /></button>
              </div>
              <span className="workspace-control-divider" />
              <button type="button" className={`workspace-view-toggle${workspaceMode === "board" ? " selected" : ""}`} data-testid="button-toggle-board" aria-pressed={workspaceMode === "board"} onClick={() => setWorkspaceMode((mode) => mode === "pdf" ? "board" : "pdf")}><Presentation /><span>{workspaceMode === "pdf" ? "السبورة البيضاء" : "العودة إلى PDF"}</span></button>
              <button type="button" className="workspace-icon-control" data-testid="button-toggle-rail" aria-label={railVisible ? "إخفاء لوحة المستند" : "إظهار لوحة المستند"} aria-pressed={railVisible} onClick={() => setRailVisible((visible) => !visible)}><PanelRight /></button>
              <button type="button" className="workspace-icon-control" data-testid="button-preview-fullscreen" aria-label="معاينة ملء الشاشة" onClick={() => notify("ملء الشاشة غير مفعّل في المعاينة")}><Maximize2 /></button>
              <span className="workspace-page-status" data-testid="text-page-status">صفحة {pageNumber} من {openedDocument.pages}</span>
            </nav>
            <footer className="preview-footer">
              <span><ShieldCheck size={14} /> معاينة محلية ببيانات نموذجية — لا يتم حفظ أي تغييرات</span>
              <div className="theme-toggle" role="group" aria-label="مظهر المعاينة">
                <button type="button" className={`theme-choice${theme === "dark" ? " active" : ""}`} data-testid="theme-dark" aria-pressed={theme === "dark"} onClick={() => toggleTheme("dark")}><Moon /> داكن</button>
                <button type="button" className={`theme-choice${theme === "light" ? " active" : ""}`} data-testid="theme-light" aria-pressed={theme === "light"} onClick={() => toggleTheme("light")}><Sun /> فاتح</button>
              </div>
            </footer>
          </div>
        )}

        {!openedDocument && (
          <footer className="preview-footer">
            <span><CloudOff size={14} /> مكتبتك محلية وخاصة — لا اتصال بخدمة خارجية</span>
            <div className="theme-toggle" role="group" aria-label="مظهر المعاينة">
              <button type="button" className={`theme-choice${theme === "dark" ? " active" : ""}`} data-testid="theme-dark" aria-pressed={theme === "dark"} onClick={() => toggleTheme("dark")}><Moon /> داكن</button>
              <button type="button" className={`theme-choice${theme === "light" ? " active" : ""}`} data-testid="theme-light" aria-pressed={theme === "light"} onClick={() => toggleTheme("light")}><Sun /> فاتح</button>
            </div>
          </footer>
        )}
      </main>

      {settingsOpen && (
        <div className="settings-backdrop" data-testid="settings-overlay" onClick={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}>
          <section className="settings-panel" role="dialog" aria-modal="true" aria-labelledby="preview-settings-title">
            <div className="panel-heading">
              <h2 id="preview-settings-title">الإعدادات</h2>
              <button type="button" className="icon-button" data-testid="button-close-settings" aria-label="إغلاق الإعدادات" onClick={() => setSettingsOpen(false)}><X /></button>
            </div>
            <div className="panel-section">
              <h3>مظهر مساحة العمل</h3>
              <p>اختيار محلي للمعاينة فقط؛ لا يؤثر على إعدادات التطبيق.</p>
              <div className="panel-option">
                <span className="setting-label">السمة</span>
                <div className="panel-switch">
                  <button type="button" className={theme === "dark" ? "active" : ""} data-testid="settings-theme-dark" onClick={() => setTheme("dark")}>داكن</button>
                  <button type="button" className={theme === "light" ? "active" : ""} data-testid="settings-theme-light" onClick={() => setTheme("light")}>فاتح</button>
                </div>
              </div>
            </div>
            <div className="panel-section">
              <h3>الخصوصية</h3>
              <p>هذه الشاشة تستخدم بيانات عرض نموذجية فقط. لا ملفات حقيقية، ولا حفظ أو رفع.</p>
            </div>
            <div className="panel-section">
              <h3>ابوالوفا ستوديو</h3>
              <p>واجهة عربية للدراسة والتركيز — إصدار المعاينة ٠٫١</p>
            </div>
          </section>
        </div>
      )}
      {toast && <div className="demo-toast" role="status" data-testid="status-demo-message">{toast}</div>}
    </div>
  );
}
