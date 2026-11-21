import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Calculator, ExternalLink, FlaskConical, Search, Sigma } from 'lucide-react';
import { useLocation } from 'wouter';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { renderMathExpression } from '@/components/calculator-expression';
import { useSettings } from '@/lib/settings';
import {
  calculateScientificFormula,
  formatFormulaExpression,
  FormulaCalculationError,
  formulaCalculationErrorMessage,
  SCIENTIFIC_FORMULAS,
  type FormulaLevel,
  type ScientificFormula,
} from '@/lib/scientific-formulas';

type CalculationResult = ReturnType<typeof calculateScientificFormula>;

export default function ScientificFormulaLibrary() {
  const { language, t } = useSettings();
  const [, navigate] = useLocation();
  const isArabic = language === 'ar';
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('all');
  const [topic, setTopic] = useState('all');
  const [level, setLevel] = useState('all');
  const [selectedId, setSelectedId] = useState(SCIENTIFIC_FORMULAS[0]?.id ?? '');
  const [targetId, setTargetId] = useState('');
  const calculationForm = useForm<Record<string, string>>({ defaultValues: {} });
  const values = calculationForm.watch();
  const [result, setResult] = useState<CalculationResult | null>(null);
  const [error, setError] = useState('');

  const topics = useMemo(() => Array.from(new Map(
    SCIENTIFIC_FORMULAS.map((formula) => [formula.topic.en, formula.topic]),
  ).values()), []);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return SCIENTIFIC_FORMULAS.filter((formula) => {
      const matchesSubject = subject === 'all' || formula.subject === subject;
      const matchesTopic = topic === 'all' || formula.topic.en === topic;
      const matchesLevel = level === 'all' || formula.levels.includes(level as FormulaLevel);
      const searchable = [
        formula.title.ar, formula.title.en, formula.topic.ar, formula.topic.en,
        formula.explanation.ar, formula.explanation.en,
        ...formula.variables.flatMap((variable) => [variable.symbol, variable.name.ar, variable.name.en]),
      ].join(' ').toLocaleLowerCase();
      return matchesSubject && matchesTopic && matchesLevel && (!query || searchable.includes(query));
    });
  }, [level, search, subject, topic]);

  const formula = useMemo(
    () => filtered.find((entry) => entry.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  const defaultInputValues = (entry: ScientificFormula, unknownId: string) => Object.fromEntries(
    entry.variables
      .filter((variable) => variable.id !== unknownId && variable.defaultValue !== undefined)
      .map((variable) => [variable.id, String(variable.defaultValue)]),
  );

  useEffect(() => {
    if (!formula) {
      setResult(null);
      setError('');
      return;
    }
    if (formula.id !== selectedId) {
      setSelectedId(formula.id);
      setTargetId(formula.example.target);
      calculationForm.reset(defaultInputValues(formula, formula.example.target));
      setResult(null);
      setError('');
    }
  }, [formula?.id, selectedId]);

  const target = formula?.variables.find((variable) => variable.id === targetId)
    ?? formula?.variables.find((variable) => variable.id === formula.example.target)
    ?? formula?.variables[0];
  const knownVariables = formula?.variables.filter((variable) => variable.id !== target?.id) ?? [];

  const chooseFormula = (entry: ScientificFormula) => {
    setSelectedId(entry.id);
    setTargetId(entry.example.target);
    calculationForm.reset(defaultInputValues(entry, entry.example.target));
    setResult(null);
    setError('');
  };

  const chooseTarget = (id: string) => {
    setTargetId(id);
    setResult(null);
    setError('');
  };

  const calculate = () => {
    if (!formula || !target) return;
    try {
      const calculation = calculateScientificFormula(formula.id, target.id, values);
      setResult(calculation);
      setError('');
    } catch (caught) {
      if (caught instanceof FormulaCalculationError) {
        setError(formulaCalculationErrorMessage(caught.code, language));
      } else {
        setError(t('تعذر إتمام الحساب. تحقق من القيم وحاول مجددًا.', 'The calculation could not be completed. Check the values and try again.'));
      }
      setResult(null);
    }
  };

  const equationLeft = formula
    ? formatFormulaExpression(formula, formula.equation.left)
    : '';
  const equationRight = formula
    ? formatFormulaExpression(formula, formula.equation.right)
    : '';
  const label = (value: { ar: string; en: string }) => value[language];
  const formatNumber = (value: number) => new Intl.NumberFormat(isArabic ? 'ar' : 'en', { maximumSignificantDigits: 10 }).format(value);

  return (
    <main dir={isArabic ? 'rtl' : 'ltr'} className="aew-app-wallpaper-surface min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1480px] items-center gap-3 px-4 py-3 md:px-8">
          <Button data-testid="button-back-library" variant="ghost" size="icon" onClick={() => navigate('/scientific-library')} aria-label={t('العودة إلى المكتبة العلمية', 'Back to scientific library')}>
            <ArrowLeft className="rtl:rotate-180" />
          </Button>
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
            <Sigma className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] uppercase tracking-[.2em] text-muted-foreground">Abu El Wafa Studio</div>
            <h1 data-testid="text-formula-library-title" className="font-display text-xl leading-tight md:text-2xl">
              {t('مرجع الصيغ العلمية', 'Scientific formula library')}
            </h1>
          </div>
          <span className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground sm:flex">
            <span className="size-2 rounded-full bg-primary" />
            {t('يعمل دون اتصال', 'Works offline')}
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-[1480px] px-4 pb-12 pt-6 md:px-8 md:pt-9">
        <section className="mb-7 grid gap-6 border-b border-border pb-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-gold-contrast">
              {t('دليل الصف', 'Classroom reference')}
            </p>
            <h2 className="max-w-3xl font-display text-3xl leading-[1.2] md:text-5xl">
              {t('ابحث عن العلاقة. افهم رموزها. احسب بثقة.', 'Find the relation. Understand its symbols. Calculate with confidence.')}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground md:text-base">
              {t('صيغ موثوقة في الفيزياء والكيمياء، مع شرح واضح ووحدات وحل فوري مبني على القيم التي تدخلها.', 'Reliable physics and chemistry formulas, with clear explanations, units, and calculations based on the values you enter.')}
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
            <BookOpen className="size-5 text-primary" />
            <div>
              <div data-testid="text-formula-count" className="font-mono-num text-xl font-semibold">{SCIENTIFIC_FORMULAS.length}</div>
              <div className="text-xs text-muted-foreground">{t('صيغة في الدليل', 'formulas in this guide')}</div>
            </div>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-[minmax(270px,340px)_minmax(0,1fr)]">
          <aside className="self-start rounded-2xl border border-border bg-card/80 p-4 md:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl">{t('تصفّح الصيغ', 'Browse formulas')}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{t('رشّح الدليل للوصول إلى العلاقة المناسبة.', 'Narrow the guide to find the right relation.')}</p>
              </div>
              <FlaskConical className="size-5 text-primary" />
            </div>
            <label className="relative mb-3 block">
              <Search className={`absolute top-1/2 size-4 -translate-y-1/2 text-muted-foreground ${isArabic ? 'right-3' : 'left-3'}`} />
              <Input data-testid="input-formula-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('ابحث بالاسم أو الرمز…', 'Search by name or symbol…')} className={isArabic ? 'h-11 pr-9' : 'h-11 pl-9'} />
            </label>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
              <Select value={subject} onValueChange={setSubject}>
                <SelectTrigger data-testid="select-formula-subject" className="h-10"><SelectValue placeholder={t('المادة', 'Subject')} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('كل المواد', 'All subjects')}</SelectItem>
                  <SelectItem value="physics">{t('الفيزياء', 'Physics')}</SelectItem>
                  <SelectItem value="chemistry">{t('الكيمياء', 'Chemistry')}</SelectItem>
                </SelectContent>
              </Select>
              <Select value={topic} onValueChange={setTopic}>
                <SelectTrigger data-testid="select-formula-topic" className="h-10"><SelectValue placeholder={t('الموضوع', 'Topic')} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('كل الموضوعات', 'All topics')}</SelectItem>
                  {topics.map((item) => <SelectItem key={item.en} value={item.en}>{label(item)}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={level} onValueChange={setLevel}>
                <SelectTrigger data-testid="select-formula-level" className="h-10"><SelectValue placeholder={t('المرحلة الدراسية', 'Educational level')} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('كل المراحل', 'All levels')}</SelectItem>
                  <SelectItem value="preparatory">{t('الإعدادية', 'Preparatory')}</SelectItem>
                  <SelectItem value="secondary">{t('الثانوية', 'Secondary')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="mb-2 mt-5 flex items-center justify-between text-xs text-muted-foreground">
              <span>{t('النتائج', 'Results')}</span>
              <span data-testid="text-filtered-formula-count">{filtered.length}</span>
            </div>
            <div className="max-h-[min(56vh,620px)] space-y-1.5 overflow-y-auto pr-1">
              {filtered.map((entry) => {
                const active = formula?.id === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    data-testid={`button-select-formula-${entry.id}`}
                    aria-pressed={active}
                    onClick={() => chooseFormula(entry)}
                    className={`w-full rounded-xl border px-3 py-3 text-start transition-colors ${active ? 'border-primary/50 bg-primary/10' : 'border-transparent bg-background/45 hover:border-border hover:bg-secondary/70'}`}
                  >
                    <span className="mb-1 flex items-center justify-between gap-2">
                      <span className="line-clamp-2 text-sm font-semibold">{label(entry.title)}</span>
                      <span className={`shrink-0 rounded-md px-2 py-1 text-[10px] uppercase tracking-wide ${entry.subject === 'physics' ? 'bg-primary/10 text-primary' : 'bg-accent/15 text-gold-contrast'}`}>
                        {entry.subject === 'physics' ? t('فيزياء', 'Physics') : t('كيمياء', 'Chemistry')}
                      </span>
                    </span>
                    <span className="block text-xs text-muted-foreground">{label(entry.topic)}</span>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <div data-testid="empty-formula-results" className="rounded-xl border border-dashed border-border bg-background/50 px-4 py-8 text-center">
                  <Search className="mx-auto mb-3 size-5 text-muted-foreground" />
                  <p className="text-sm font-medium">{t('لا توجد صيغ مطابقة', 'No matching formulas')}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t('جرّب تغيير البحث أو عوامل التصفية.', 'Try changing your search or filters.')}</p>
                </div>
              )}
            </div>
          </aside>

          {formula ? (
            <article data-testid={`panel-formula-${formula.id}`} className="min-w-0 space-y-5">
              <section className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="border-b border-border px-5 py-5 md:px-7">
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="rounded-full bg-primary/10 px-2.5 py-1 text-primary">{label(formula.topic)}</span>
                    <span>{formula.levels.map((item) => item === 'preparatory' ? t('إعدادي', 'Preparatory') : t('ثانوي', 'Secondary')).join(' · ')}</span>
                  </div>
                  <h3 data-testid="text-selected-formula-title" className="font-display text-2xl leading-snug md:text-3xl">{label(formula.title)}</h3>
                  <p data-testid="text-formula-explanation" className="mt-3 max-w-4xl text-sm leading-7 text-muted-foreground md:text-base">{label(formula.explanation)}</p>
                  {formula.note && <p data-testid="text-formula-note" className="mt-3 border-s-2 border-accent ps-3 text-sm leading-6 text-gold-contrast">{label(formula.note)}</p>}
                </div>
                <div className="grid gap-5 p-5 md:grid-cols-[minmax(0,1fr)_minmax(220px,.8fr)] md:px-7 md:py-6">
                  <div>
                    <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.14em] text-muted-foreground">
                      <Sigma className="size-4 text-primary" /> {t('العلاقة الأساسية', 'Core relation')}
                    </div>
                    <div data-testid="display-formula-equation" className="flex min-h-24 flex-wrap items-center justify-center gap-4 rounded-xl border border-border bg-background/65 px-4 py-5 text-center font-mono-num text-xl md:text-2xl" dir="ltr">
                      <span data-testid="text-formula-equation-left">{renderMathExpression(equationLeft)}</span>
                      <span className="text-primary">=</span>
                      <span data-testid="text-formula-equation-right">{renderMathExpression(equationRight)}</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-border bg-secondary/45 p-4">
                    <h4 className="mb-3 text-sm font-semibold">{t('الرموز والوحدات', 'Symbols & units')}</h4>
                    <dl className="space-y-2.5">
                      {formula.variables.map((variable) => (
                        <div key={variable.id} data-testid={`row-formula-variable-${variable.id}`} className="flex items-baseline justify-between gap-3 border-b border-border/70 pb-2 last:border-0 last:pb-0">
                          <dt className="min-w-0 text-sm">
                            <span dir="ltr" className="me-2 inline-block font-mono-num font-semibold text-primary">{variable.symbol}</span>
                            <span>{label(variable.name)}</span>
                          </dt>
                          <dd className="shrink-0 text-xs text-muted-foreground">{label(variable.unit)}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              </section>

              <section className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(260px,.9fr)]">
                <div className="rounded-2xl border border-border bg-card p-5 md:p-6">
                  <div className="mb-5 flex items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Calculator className="size-5" /></div>
                    <div>
                      <h3 className="font-display text-xl">{t('احسب كمية مجهولة', 'Solve for an unknown')}</h3>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{t('اختر الرمز المطلوب، ثم أدخل بقية القيم بوحداتها الموضحة.', 'Choose the symbol to find, then enter the remaining values in the displayed units.')}</p>
                    </div>
                  </div>
                  <Form {...calculationForm}>
                  <form onSubmit={calculationForm.handleSubmit(() => calculate())}>
                  <div className="mb-4">
                    <label htmlFor="formula-target" className="mb-1.5 block text-sm font-medium">{t('أوجد', 'Solve for')}</label>
                    <Select value={target?.id ?? ''} onValueChange={chooseTarget}>
                      <SelectTrigger id="formula-target" data-testid="select-formula-target" className="h-11"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {formula.variables.filter((variable) => Boolean(formula.solutions[variable.id])).map((variable) => (
                          <SelectItem key={variable.id} value={variable.id}>{variable.symbol} — {label(variable.name)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {knownVariables.map((variable) => (
                      <FormField
                        key={variable.id}
                        control={calculationForm.control}
                        name={variable.id}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="flex min-h-5 items-baseline justify-between gap-2 text-sm font-medium">
                              <span><b dir="ltr" className="me-1.5 font-mono-num text-primary">{variable.symbol}</b>{label(variable.name)}</span>
                              <span className="text-[11px] font-normal text-muted-foreground">{label(variable.unit)}</span>
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                data-testid={`input-formula-value-${variable.id}`}
                                type="text"
                                inputMode="decimal"
                                value={field.value ?? ''}
                                onChange={(event) => {
                                  field.onChange(event);
                                  setError('');
                                  setResult(null);
                                }}
                                placeholder={t('أدخل قيمة', 'Enter a value')}
                                className="h-11 font-mono-num"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    ))}
                  </div>
                  {error && <div data-testid="status-formula-error" role="alert" className="mt-4 rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2.5 text-sm leading-6 text-destructive">{error}</div>}
                  <Button data-testid="button-calculate-formula" type="submit" className="mt-5 h-11 w-full gap-2">
                    <Calculator className="size-4" /> {t('احسب النتيجة', 'Calculate result')}
                  </Button>
                  </form>
                  </Form>

                  {result && (
                    <div data-testid="result-formula-calculation" aria-live="polite" className="mt-5 overflow-hidden rounded-xl border border-primary/30 bg-primary/5">
                      <div className="flex items-center justify-between gap-3 border-b border-primary/20 px-4 py-3">
                        <span className="text-sm font-semibold">{t('النتيجة', 'Result')}</span>
                        <span data-testid="text-formula-result-target" className="font-mono-num text-sm text-primary">{result.target.symbol} · {label(result.target.name)}</span>
                      </div>
                      <div className="space-y-3 px-4 py-4">
                        <div>
                          <div className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">{t('بعد إعادة ترتيب العلاقة', 'Rearranged relation')}</div>
                          <div data-testid="text-formula-rearranged" dir="ltr" className="flex flex-wrap items-center gap-2 font-mono-num text-sm">
                            <span>{result.target.symbol}</span><span className="text-primary">=</span><span>{renderMathExpression(result.rearrangedExpression)}</span>
                          </div>
                        </div>
                        <div>
                          <div className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">{t('بالتعويض بالقيم', 'Substitute known values')}</div>
                          <div data-testid="text-formula-substitution" dir="ltr" className="flex flex-wrap items-center gap-2 font-mono-num text-sm">
                            <span>{result.target.symbol}</span><span className="text-primary">=</span><span>{renderMathExpression(result.substitutionExpression)}</span>
                          </div>
                        </div>
                        <div className="flex items-baseline gap-2 border-t border-primary/20 pt-3">
                          <span className="font-mono-num text-3xl font-semibold text-primary" data-testid="text-formula-result-value">{formatNumber(result.value)}</span>
                          <span data-testid="text-formula-result-unit" className="text-sm text-muted-foreground">{label(result.target.unit)}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <aside className="space-y-4">
                  <section className="rounded-2xl border border-border bg-card p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-accent/15 font-mono-num text-sm text-gold-contrast">01</span>
                      <h3 className="font-display text-lg">{t('مثال محلول', 'Worked example')}</h3>
                    </div>
                    {(() => {
                      const exampleTarget = formula.variables.find((item) => item.id === formula.example.target);
                      const example = calculateScientificFormula(formula.id, formula.example.target, formula.example.values);
                      const exampleKnownVariables = formula.variables.filter((item) => item.id !== formula.example.target);
                      return (
                        <>
                          <p className="mb-3 text-xs leading-5 text-muted-foreground">{t('قيم المثال الواردة في الدليل:', 'Example values from the catalog:')}</p>
                          <div className="space-y-2">
                            {exampleKnownVariables.map((variable) => (
                              <div key={variable.id} className="flex justify-between gap-3 text-sm">
                                <span className="text-muted-foreground">{variable.symbol} · {label(variable.name)}</span>
                                <span className="font-mono-num">{formatNumber(formula.example.values[variable.id])} <span className="text-xs text-muted-foreground">{label(variable.unit)}</span></span>
                              </div>
                            ))}
                          </div>
                           <div data-testid="text-formula-example-answer" className="mt-4 rounded-lg bg-secondary/70 px-3 py-2.5 text-sm">
                             {t('الناتج', 'Result')}: <b className="font-mono-num text-primary">{formatNumber(example.value)} {label(example.target.unit)}</b>
                            <span className="ms-1 text-xs text-muted-foreground">({exampleTarget?.symbol})</span>
                          </div>
                        </>
                      );
                    })()}
                  </section>
                  <section className="rounded-2xl border border-border bg-card p-5">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-[.14em] text-muted-foreground">{t('للمتابعة', 'Continue learning')}</div>
                    <h3 className="font-display text-lg">{label(formula.relatedTopic)}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{t('موضوع مرتبط بهذه العلاقة.', 'A topic connected to this relation.')}</p>
                  </section>
                  <section className="rounded-2xl border border-border bg-card p-5">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-[.14em] text-muted-foreground">{t('المصدر التعليمي', 'Learning source')}</div>
                    <a data-testid="link-formula-source" href={formula.source.url} target="_blank" rel="noreferrer" className="group flex items-start justify-between gap-3 text-sm leading-6 text-primary underline-offset-4 hover:underline">
                      <span>{formula.source.title}</span><ExternalLink className="mt-1 size-4 shrink-0" />
                    </a>
                    <p className="mt-2 break-all text-[11px] leading-5 text-muted-foreground">{formula.source.url}</p>
                  </section>
                </aside>
              </section>
            </article>
          ) : (
            <div data-testid="empty-formula-library" className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
              <BookOpen className="mb-4 size-8 text-muted-foreground" />
              <h3 className="font-display text-xl">{t('لا توجد صيغ في الدليل بعد', 'No formulas are available')}</h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">{t('تأكد من تحميل فهرس الصيغ العلمية ثم أعد المحاولة.', 'Check that the scientific formula catalog is available, then try again.')}</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
