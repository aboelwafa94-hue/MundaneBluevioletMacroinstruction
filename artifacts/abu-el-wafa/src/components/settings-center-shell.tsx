import { useEffect, useState, type ReactNode } from 'react';
import { nextHeaderCompact } from '@/lib/settings-header-compact.mjs';
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Search, SlidersHorizontal } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSettings } from '@/lib/settings';

/**
 * Measured viewport height with a 100dvh fallback. On some Android/HarmonyOS
 * WebViews 100dvh collapses to zero after the native file picker returns and
 * never recovers, which blanked this page; the measured visual viewport height
 * stays correct. Where dvh already works this resolves to the same height, so
 * behavior on other platforms is unchanged.
 */
function useMeasuredViewportHeight(): number | null {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const measure = () => setHeight(Math.round(window.visualViewport?.height ?? window.innerHeight));
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, []);
  return height;
}

export interface SettingsNavigationItem {
  id: string;
  label: string;
  description?: string;
  icon?: LucideIcon;
}

export interface SettingsNavigationSection {
  id: string;
  title: string;
  items: SettingsNavigationItem[];
  icon?: LucideIcon;
}

export interface SettingsSearchResult {
  id: string;
  categoryId: string;
  title: string;
  description: string;
}

export interface SettingsCenterShellProps {
  /** Categories and their navigation items, grouped under visible section headings. */
  navigationSections: SettingsNavigationSection[];
  /** The currently selected navigation item ID. */
  activeSectionId: string;
  onActiveSectionChange: (sectionId: string) => void;
  /** Search is controlled by the parent; this shell never filters settings. */
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  /** Already-matched results supplied by the parent. */
  searchResults: SettingsSearchResult[];
  /** Selects the category and identifies the exact setting to focus. */
  onSearchResultSelect: (resultId: string, categoryId: string) => void;
  /** The actual setting panel, owned by the parent. */
  children: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  /** Optional workspace controls; their behavior remains owned by the parent. */
  quickControls?: ReactNode;
  /** A local-save indicator or status message. Rendered in a polite live region. */
  localSaveStatus?: ReactNode;
  title?: string;
  description?: string;
  searchLabel?: string;
  searchPlaceholder?: string;
  noResultsLabel?: string;
  resultsLabel?: string;
}

const buttonBase =
  'transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))] focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(var(--background))]';
const COLLAPSED_SETTINGS_GROUPS_KEY = 'aew:settings-sidebar-collapsed-groups:v2';
const SETTINGS_SIDEBAR_COLLAPSED_KEY = 'aew:settings-sidebar-collapsed:v1';
const SETTINGS_GROUP_LAST_ITEMS_KEY = 'aew:settings-sidebar-last-items:v1';

function readCollapsedSettingsGroups(sections: SettingsNavigationSection[]): Set<string> {
  try {
    const stored = localStorage.getItem(COLLAPSED_SETTINGS_GROUPS_KEY);
    if (stored === null) return new Set(sections.map((section) => section.id));
    const value = JSON.parse(stored);
    return Array.isArray(value) ? new Set(value.filter((id): id is string => typeof id === 'string')) : new Set(sections.map((section) => section.id));
  } catch {
    return new Set(sections.map((section) => section.id));
  }
}

function readSettingsSidebarCollapsed(): boolean {
  try { return localStorage.getItem(SETTINGS_SIDEBAR_COLLAPSED_KEY) === 'true'; }
  catch { return false; }
}

function readLastSettingsItems(): Record<string, string> {
  try {
    const value = JSON.parse(localStorage.getItem(SETTINGS_GROUP_LAST_ITEMS_KEY) ?? '{}');
    return value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
      : {};
  } catch {
    return {};
  }
}

export function SettingsCenterShell({
  navigationSections,
  activeSectionId,
  onActiveSectionChange,
  searchQuery,
  onSearchQueryChange,
  searchResults,
  onSearchResultSelect,
  children,
  onBack,
  backLabel = 'العودة إلى المكتبة',
  quickControls,
  localSaveStatus,
  title = 'الإعدادات',
  description = 'مساحة العمل وإعداداتها المحلية، في مكان واحد.',
  searchLabel = 'ابحث عن إعداد',
  searchPlaceholder = 'مثال: حجم القلم أو تمرير الصفحات…',
  noResultsLabel = 'لا توجد إعدادات مطابقة. جرّب كلمات أخرى.',
  resultsLabel = 'إعدادات مطابقة',
}: SettingsCenterShellProps) {
  const { t } = useSettings();
  const viewportHeight = useMeasuredViewportHeight();
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(() => readCollapsedSettingsGroups(navigationSections));
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSettingsSidebarCollapsed);
  const [lastSelectedByGroup, setLastSelectedByGroup] = useState<Record<string, string>>(readLastSettingsItems);
  const [headerCompact, setHeaderCompact] = useState(false);
  const activeItem = navigationSections
    .flatMap((section) => section.items)
    .find((item) => item.id === activeSectionId);
  const showResults = searchQuery.trim().length > 0;
  const activeGroupId = navigationSections.find((section) =>
    section.items.some((item) => item.id === activeSectionId))?.id;

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_SETTINGS_GROUPS_KEY, JSON.stringify([...collapsedSections]));
    } catch { /* Settings navigation remains usable when storage is unavailable. */ }
  }, [collapsedSections]);

  useEffect(() => {
    try { localStorage.setItem(SETTINGS_SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed)); }
    catch { /* The sidebar can still be toggled for this session. */ }
  }, [sidebarCollapsed]);

  useEffect(() => {
    try { localStorage.setItem(SETTINGS_GROUP_LAST_ITEMS_KEY, JSON.stringify(lastSelectedByGroup)); }
    catch { /* The current settings navigation remains available without storage. */ }
  }, [lastSelectedByGroup]);

  useEffect(() => {
    if (!activeGroupId || lastSelectedByGroup[activeGroupId] === activeSectionId) return;
    setLastSelectedByGroup((current) => ({ ...current, [activeGroupId]: activeSectionId }));
  }, [activeGroupId, activeSectionId, lastSelectedByGroup]);

  const openGroup = (sectionId: string) => {
    setCollapsedSections((current) => {
      if (!current.has(sectionId)) return current;
      const next = new Set(current);
      next.delete(sectionId);
      return next;
    });
  };

  const selectGroup = (section: SettingsNavigationSection) => {
    const targetId = section.items.find((item) => item.id === lastSelectedByGroup[section.id])?.id
      ?? section.items[0]?.id;
    if (!targetId) return;
    openGroup(section.id);
    setLastSelectedByGroup((current) => ({ ...current, [section.id]: targetId }));
    onActiveSectionChange(targetId);
  };

  const selectItem = (section: SettingsNavigationSection, itemId: string) => {
    openGroup(section.id);
    setLastSelectedByGroup((current) => ({ ...current, [section.id]: itemId }));
    onActiveSectionChange(itemId);
  };

  return (
    <div
      dir="rtl"
      data-testid="settings-center-shell"
      className="grain aew-app-wallpaper-surface flex min-h-0 flex-col overflow-hidden bg-background text-foreground"
      style={{ height: viewportHeight ? `${viewportHeight}px` : '100dvh' }}
    >
      <header className={cn(
        'relative z-30 flex shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar text-sidebar-foreground shadow-sm transition-[min-height,padding] duration-150',
        headerCompact ? 'min-h-12 px-3 py-1 sm:px-5' : 'min-h-[4.25rem] px-4 py-2.5 sm:px-6',
      )}>
        <div className="flex min-w-0 items-center gap-3">
          {onBack && (
            <button
              type="button"
              data-testid="button-settings-back"
              aria-label={backLabel}
              title={backLabel}
              onClick={onBack}
              className={cn(
                buttonBase,
                'inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-border text-sm text-muted-foreground hover:border-[hsl(var(--petrol)/.55)] hover:bg-secondary hover:text-foreground',
                headerCompact ? 'w-10 justify-center px-0' : 'px-3',
              )}
            >
              <ArrowRight aria-hidden="true" className="size-4" />
              <span className={cn('hidden sm:inline', headerCompact && 'sm:hidden')}>{backLabel}</span>
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[hsl(var(--gold)/.28)] bg-[hsl(var(--gold)/.10)] text-gold-contrast">
                <SlidersHorizontal aria-hidden="true" className="size-4" />
              </span>
              <div className="min-w-0">
                <h1 className={cn('truncate font-display leading-tight', headerCompact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl')}>
                  {headerCompact ? activeItem?.label ?? title : title}
                </h1>
                {!headerCompact && <p className="hidden text-xs text-muted-foreground sm:block">{t('استوديو ابوالوفا · إعدادات هذا الجهاز', 'Abu El Wafa Studio · Device settings')}</p>}
              </div>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {localSaveStatus !== undefined && (
            <div
              data-testid="status-settings-local-save"
              role="status"
              aria-live="polite"
              className="flex max-w-[40vw] min-w-0 items-center gap-2 rounded-full border border-border bg-background/60 px-2.5 py-1.5 text-xs text-muted-foreground sm:max-w-none sm:px-3"
            >
              <Check aria-hidden="true" className="size-3.5 text-[hsl(var(--petrol))]" />
              <span className="truncate">{localSaveStatus}</span>
            </div>
          )}
          {quickControls && (
            <div data-testid="settings-quick-controls" className="flex items-center gap-2">
              {quickControls}
            </div>
          )}
        </div>
      </header>

      <div className={cn(
        'relative z-[2] mx-auto grid min-h-0 w-full max-w-[1600px] flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] overflow-hidden transition-[grid-template-columns] duration-200 md:grid-rows-1',
        sidebarCollapsed
          ? 'md:grid-cols-[4.5rem_minmax(0,1fr)] lg:grid-cols-[4.5rem_minmax(0,1fr)]'
          : 'md:grid-cols-[16rem_minmax(0,1fr)] lg:grid-cols-[18rem_minmax(0,1fr)]',
      )}>
        <aside
          aria-label={t('فئات الإعدادات', 'Settings categories')}
          data-testid="settings-category-sidebar"
          className={cn(
            'min-h-0 min-w-0 border-b border-border bg-sidebar text-sidebar-foreground md:overflow-y-auto md:overscroll-contain md:touch-pan-y md:border-b-0 md:border-e',
            sidebarCollapsed && 'md:w-[4.5rem]',
          )}
        >
          <div className={sidebarCollapsed ? 'hidden md:flex md:flex-col md:items-center md:gap-2 md:px-2 md:py-3' : 'hidden'}>
            <button
              type="button"
              data-testid="button-expand-settings-sidebar"
              aria-label={t('توسيع شريط الإعدادات', 'Expand settings sidebar')}
              title={t('توسيع شريط الإعدادات', 'Expand settings sidebar')}
              aria-expanded="false"
              onClick={() => setSidebarCollapsed(false)}
              className={cn(buttonBase, 'grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-card/70 text-muted-foreground hover:bg-secondary hover:text-foreground')}
            >
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            {navigationSections.map((section) => {
              const Icon = section.icon ?? section.items.find((item) => item.icon)?.icon ?? SlidersHorizontal;
              const active = section.items.some((item) => item.id === activeSectionId);
              return (
                <button
                  key={section.id}
                  type="button"
                  data-testid={`settings-nav-group-icon-${section.id}`}
                  aria-label={section.title}
                  aria-current={active ? 'page' : undefined}
                  title={section.title}
                  onClick={() => selectGroup(section)}
                  className={cn(
                    buttonBase,
                    'grid size-11 shrink-0 place-items-center rounded-xl border',
                    active
                      ? 'border-[hsl(var(--petrol)/.24)] bg-[hsl(var(--petrol)/.10)] text-[hsl(var(--petrol))]'
                      : 'border-transparent bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground',
                  )}
                >
                  <Icon aria-hidden="true" className="size-[18px]" />
                </button>
              );
            })}
          </div>
          {!sidebarCollapsed && (
            <div className="hidden justify-end px-3 pt-3 md:flex">
              <button
                type="button"
                data-testid="button-collapse-settings-sidebar"
                aria-label={t('طي شريط الإعدادات', 'Collapse settings sidebar')}
                title={t('طي شريط الإعدادات', 'Collapse settings sidebar')}
                aria-expanded="true"
                onClick={() => setSidebarCollapsed(true)}
                className={cn(buttonBase, 'grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground')}
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          )}
          <nav
            aria-label={t('أقسام الإعدادات', 'Settings sections')}
            className={cn(
              'flex gap-2 overflow-x-auto p-3',
              sidebarCollapsed ? 'md:hidden' : 'md:block md:space-y-6 md:overflow-visible md:p-4 lg:p-5',
            )}
          >
            {navigationSections.map((section) => (
              <section key={section.id} className="shrink-0 md:shrink">
                <h2 className="mb-2 hidden px-1 text-xs font-semibold tracking-wide text-muted-foreground md:block">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      data-testid={`settings-nav-group-select-${section.id}`}
                      aria-label={t(`فتح مجموعة ${section.title}`, `Open ${section.title} group`)}
                      onClick={() => selectGroup(section)}
                      className={cn(buttonBase, 'min-h-9 min-w-0 flex-1 truncate rounded-lg px-1.5 text-start hover:bg-secondary/60')}
                    >
                      <span className="flex items-center gap-2">
                        {(() => {
                          const GroupIcon = section.icon ?? section.items.find((item) => item.icon)?.icon;
                          return GroupIcon ? <GroupIcon aria-hidden="true" className="size-4 shrink-0" /> : null;
                        })()}
                        <span className="truncate">{section.title}</span>
                      </span>
                    </button>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium">
                      {section.items.length}
                    </span>
                    <button
                      type="button"
                      data-testid={`settings-nav-group-toggle-${section.id}`}
                      aria-label={t(
                        collapsedSections.has(section.id) ? `فتح عناصر ${section.title}` : `طي عناصر ${section.title}`,
                        collapsedSections.has(section.id) ? `Expand ${section.title} settings` : `Collapse ${section.title} settings`,
                      )}
                      aria-expanded={!collapsedSections.has(section.id)}
                      aria-controls={`settings-nav-group-${section.id}`}
                      onClick={() => setCollapsedSections((current) => {
                        const next = new Set(current);
                        if (next.has(section.id)) next.delete(section.id);
                        else next.add(section.id);
                        return next;
                      })}
                      className={cn(buttonBase, 'grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground')}
                    >
                      <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', collapsedSections.has(section.id) && '-rotate-90')} />
                    </button>
                  </div>
                </h2>
                <div
                  id={`settings-nav-group-${section.id}`}
                  data-testid={`settings-nav-group-${section.id}`}
                  className={cn('flex gap-2 md:space-y-1.5', collapsedSections.has(section.id) ? 'md:hidden' : 'md:block')}
                >
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const active = item.id === activeSectionId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`settings-nav-${item.id}`}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => selectItem(section, item.id)}
                        title={item.description}
                        className={cn(
                          buttonBase,
                          'group relative flex min-h-10 items-center gap-3 whitespace-nowrap rounded-xl border border-transparent px-2.5 py-2 text-start text-sm transition-colors md:min-h-[4.25rem] md:w-full md:whitespace-normal md:px-3',
                          active
                            ? 'border-[hsl(var(--petrol)/.24)] bg-[hsl(var(--petrol)/.08)] text-foreground before:absolute before:inset-y-3 before:right-0 before:w-1 before:rounded-full before:bg-[hsl(var(--petrol))]'
                            : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground',
                        )}
                      >
                        {Icon ? (
                          <span className={cn(
                            'grid size-8 shrink-0 place-items-center rounded-xl transition-colors md:size-10',
                            active
                              ? 'bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]'
                              : 'bg-secondary/80 text-muted-foreground group-hover:bg-secondary group-hover:text-foreground',
                          )}>
                            <Icon aria-hidden="true" className="size-4 md:size-[18px]" />
                          </span>
                        ) : (
                          <span className={cn(
                            'grid size-8 shrink-0 place-items-center rounded-xl transition-colors md:size-10',
                            active ? 'bg-[hsl(var(--petrol)/.12)]' : 'bg-secondary/80',
                          )}>
                            <span aria-hidden="true" className={cn('size-1.5 rounded-full', active ? 'bg-[hsl(var(--petrol))]' : 'bg-muted-foreground/50')} />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className={cn('block text-[13px] leading-5 md:text-sm', active ? 'font-semibold' : 'font-medium')}>
                            {item.label}
                          </span>
                          {item.description && (
                            <span className="hidden text-[11px] leading-4 text-muted-foreground md:line-clamp-2 md:whitespace-normal">
                              {item.description}
                            </span>
                          )}
                        </span>
                        {active && <ChevronLeft aria-hidden="true" className="hidden size-3.5 shrink-0 opacity-70 md:block" />}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </nav>

        </aside>

        <main
          data-testid="settings-main-content"
          onScroll={(event) => {
            const el = event.currentTarget;
            setHeaderCompact((current) => nextHeaderCompact(current, el.scrollTop, el.scrollHeight, el.clientHeight));
          }}
          className="min-h-0 min-w-0 overflow-y-auto overscroll-contain touch-pan-y px-4 py-5 sm:px-6 sm:py-7 lg:px-10 lg:py-9"
        >
          <div className="mx-auto max-w-5xl">
            <div className="mb-6 flex flex-col gap-4 border-b border-border/80 pb-5 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <p className="mb-1 text-xs font-medium text-[hsl(var(--gold))]">{activeItem?.label ?? 'مساحة الإعدادات'}</p>
                <h2 className="font-display text-2xl leading-tight sm:text-[2rem]">{activeItem?.label ?? title}</h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
              </div>
              <div className="w-full shrink-0 sm:w-[min(100%,23rem)]">
                <label htmlFor="settings-center-search" className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  {searchLabel}
                </label>
                <div className="relative">
                  <Search aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[hsl(var(--petrol))]" />
                  <input
                    id="settings-center-search"
                    data-testid="input-settings-search"
                    type="search"
                    value={searchQuery}
                    onChange={(event) => onSearchQueryChange(event.target.value)}
                    placeholder={searchPlaceholder}
                    className="h-11 w-full rounded-xl border border-input bg-card pe-10 ps-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-[hsl(var(--ring))] focus:ring-2 focus:ring-[hsl(var(--ring)/.18)]"
                  />
                </div>
              </div>
            </div>

            {showResults && (
              <section aria-label={resultsLabel} data-testid="settings-search-results" className="mb-7">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold">{resultsLabel}</h3>
                  {searchResults.length > 0 && (
                    <span data-testid="text-settings-result-count" className="font-mono-num text-xs text-muted-foreground">
                      {searchResults.length}
                    </span>
                  )}
                </div>
                {searchResults.length ? (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {searchResults.map((result) => {
                      const category = navigationSections
                        .flatMap((section) => section.items.map((item) => ({ ...item, categoryTitle: section.title })))
                        .find((item) => item.id === result.categoryId);
                      return (
                        <li key={result.id}>
                          <button
                            type="button"
                            data-testid={`settings-result-${result.id}`}
                            onClick={() => {
                              const group = navigationSections.find((section) =>
                                section.items.some((item) => item.id === result.categoryId));
                              if (group) {
                                openGroup(group.id);
                                setLastSelectedByGroup((current) => ({ ...current, [group.id]: result.categoryId }));
                              }
                              onActiveSectionChange(result.categoryId);
                              onSearchResultSelect(result.id, result.categoryId);
                              setSidebarCollapsed(true);
                            }}
                            className={cn(
                              buttonBase,
                              'group flex min-h-[5.25rem] w-full items-start gap-3 rounded-xl border border-border bg-card/80 p-3.5 text-start hover:border-[hsl(var(--petrol)/.58)] hover:bg-secondary',
                            )}
                          >
                            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-[hsl(var(--petrol)/.10)] text-[hsl(var(--petrol))]">
                              <Search aria-hidden="true" className="size-3.5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-medium leading-snug">{result.title}</span>
                              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{result.description}</span>
                              <span className="mt-2 block text-[10px] text-[hsl(var(--gold))]">{category?.label ?? category?.categoryTitle ?? result.categoryId}</span>
                            </span>
                            <ChevronLeft aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-x-0.5 group-hover:text-foreground" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p data-testid="text-settings-no-results" className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                    {noResultsLabel}
                  </p>
                )}
              </section>
            )}

            <section aria-label={activeItem?.label ?? title} data-testid="settings-panel" className="min-w-0">
              {children}
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}

export default SettingsCenterShell;
