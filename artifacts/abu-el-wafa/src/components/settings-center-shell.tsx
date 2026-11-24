import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronLeft, Search, SlidersHorizontal } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSettings } from '@/lib/settings';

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
const COLLAPSED_SETTINGS_GROUPS_KEY = 'aew:settings-sidebar-collapsed-groups:v1';

function readCollapsedSettingsGroups(): Set<string> {
  try {
    const value = JSON.parse(localStorage.getItem(COLLAPSED_SETTINGS_GROUPS_KEY) ?? '[]');
    return Array.isArray(value) ? new Set(value.filter((id): id is string => typeof id === 'string')) : new Set();
  } catch {
    return new Set();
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
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(readCollapsedSettingsGroups);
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
    if (!activeGroupId) return;
    setCollapsedSections((current) => {
      if (!current.has(activeGroupId)) return current;
      const next = new Set(current);
      next.delete(activeGroupId);
      return next;
    });
  }, [activeGroupId]);

  return (
    <div
      dir="rtl"
      data-testid="settings-center-shell"
      className="grain aew-app-wallpaper-surface min-h-[100dvh] bg-background text-foreground"
    >
      <header className="relative z-[2] flex min-h-[4.25rem] items-center justify-between gap-3 border-b border-border bg-sidebar px-4 py-2.5 text-sidebar-foreground sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {onBack && (
            <button
              type="button"
              data-testid="button-settings-back"
              onClick={onBack}
              className={cn(
                buttonBase,
                'inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted-foreground hover:border-[hsl(var(--petrol)/.55)] hover:bg-secondary hover:text-foreground',
              )}
            >
              <ArrowRight aria-hidden="true" className="size-4" />
              <span className="hidden sm:inline">{backLabel}</span>
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[hsl(var(--gold)/.28)] bg-[hsl(var(--gold)/.10)] text-gold-contrast">
                <SlidersHorizontal aria-hidden="true" className="size-4" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate font-display text-xl leading-tight sm:text-2xl">{title}</h1>
                <p className="hidden text-xs text-muted-foreground sm:block">{t('استوديو ابوالوفا · إعدادات هذا الجهاز', 'Abu El Wafa Studio · Device settings')}</p>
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

      <div className="relative z-[2] mx-auto grid min-h-[calc(100dvh-4.25rem)] max-w-[1600px] grid-cols-1 md:grid-cols-[16rem_minmax(0,1fr)] lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside
          aria-label={t('فئات الإعدادات', 'Settings categories')}
          data-testid="settings-category-sidebar"
          className="border-b border-border bg-sidebar text-sidebar-foreground md:border-b-0 md:border-e"
        >
          <nav aria-label={t('أقسام الإعدادات', 'Settings sections')} className="flex gap-2 overflow-x-auto p-3 md:sticky md:top-0 md:block md:space-y-6 md:overflow-visible md:p-4 lg:p-5">
            {navigationSections.map((section) => (
              <section key={section.id} className="shrink-0 md:shrink">
                <h2 className="mb-2 hidden px-1 text-xs font-semibold tracking-wide text-muted-foreground md:block">
                  <button
                    type="button"
                    data-testid={`settings-nav-group-toggle-${section.id}`}
                    aria-expanded={!collapsedSections.has(section.id)}
                    aria-controls={`settings-nav-group-${section.id}`}
                    onClick={() => setCollapsedSections((current) => {
                      const next = new Set(current);
                      if (next.has(section.id)) next.delete(section.id);
                      else next.add(section.id);
                      return next;
                    })}
                    className={cn(buttonBase, 'flex min-h-9 w-full items-center gap-2 rounded-lg px-1.5 text-start hover:bg-secondary/60')}
                  >
                    <span className="min-w-0 flex-1">{section.title}</span>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium">
                      {section.items.length}
                    </span>
                    <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0 transition-transform', collapsedSections.has(section.id) && '-rotate-90')} />
                  </button>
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
                        onClick={() => onActiveSectionChange(item.id)}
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

        <main data-testid="settings-main-content" className="min-w-0 px-4 py-5 sm:px-6 sm:py-7 lg:px-10 lg:py-9">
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
                              onActiveSectionChange(result.categoryId);
                              onSearchResultSelect(result.id, result.categoryId);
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
