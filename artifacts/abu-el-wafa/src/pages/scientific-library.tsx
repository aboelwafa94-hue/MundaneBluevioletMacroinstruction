import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { ArrowLeft, Box, BookOpen, Check, Clock3, Copy, Download, Heart, ImagePlus, Loader2, Pencil, Plus, Search, Sigma, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Form } from '@/components/ui/form';
import { readJSON, useSettings } from '@/lib/settings';
import {
  SCIENTIFIC_CATEGORIES, SCIENTIFIC_CATEGORY_LABELS, SCIENTIFIC_GRADES_BY_STAGE, SCIENTIFIC_STAGES, SCIENTIFIC_TERMS,
  type ScientificCategory, type ScientificDiagramEntry, type ScientificDiagramMetadata, type ScientificLesson,
} from '@/lib/scientific-library-types';
import {
  createScientificLesson, exportScientificLibraryBackup, getScientificDiagramBlob, importScientificLibraryBackup, listScientificLessons,
  inspectScientificLibraryBackup, useScientificLibrary,
  type ScientificLibraryTransferSummary,
} from '@/lib/scientific-library-store';
import { saveScientificLibraryBackupFile } from '@/lib/scientific-library-backup-file';
import { scientificDiagramDataUri } from '@/lib/scientific-diagram-assets';
import { useToast } from '@/hooks/use-toast';
import { annKey, createDoc, uid, type DocMeta } from '@/lib/db';
import { parseScientificSvg } from '@/lib/scientific-diagram-editor';
import { WORKSPACE_LAYOUT_STORAGE_KEY } from '@/lib/workspace-snapshots';
import {
  scientificDiagramInsertHref, scientificLibraryActiveWorkspace, scientificLibraryReturnPath, scientificLibraryTarget,
} from '@/lib/scientific-library-navigation';

type Scope = 'all' | 'favorites' | 'recent';
type MetadataForm = Omit<ScientificDiagramMetadata, 'keywords'> & { keywords: string };

const emptyMetadata: MetadataForm = {
  title: { ar: '', en: '' }, description: { ar: '', en: '' }, category: 'general-science',
  stage: '', grade: '', term: '', curriculumYear: '', chapter: '', lesson: '', topic: '', keywords: '',
};

function DiagramArtwork({ entry, language, className = '' }: { entry: ScientificDiagramEntry; language: 'ar' | 'en'; className?: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    if (!entry.isCustom || entry.basedOnId) {
      setSrc(scientificDiagramDataUri({ id: entry.basedOnId ?? entry.id, title: entry.title, keyPoints: entry.keyPoints }, language));
    } else {
      setSrc('');
      void getScientificDiagramBlob(entry).then((blob) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      }).catch(() => { if (active) setSrc(''); });
    }
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [entry, language]);
  return src ? <img data-testid={`img-diagram-${entry.id}`} src={src} alt={entry.title[language]} className={className} /> :
    <div data-testid={`status-artwork-loading-${entry.id}`} className={`grid place-items-center bg-secondary text-muted-foreground ${className}`} aria-label="Loading diagram"><span className="size-6 rounded-full border-2 border-primary/25 border-t-primary animate-spin" /></div>;
}

function metadataFromEntry(entry?: ScientificDiagramEntry): MetadataForm {
  if (!entry) return { ...emptyMetadata, title: { ...emptyMetadata.title }, description: { ...emptyMetadata.description } };
  return {
    title: { ...entry.title }, description: { ...entry.description }, category: entry.category,
    stage: entry.stage, grade: entry.grade, term: entry.term, curriculumYear: entry.curriculumYear,
    chapter: entry.chapter, lesson: entry.lesson, topic: entry.topic, keywords: entry.keywords.join(', '),
  };
}

export default function ScientificLibrary() {
  const { entries, loading, error, refresh, updateMetadata, toggleFavorite, markOpened, createCustom, duplicate, remove } = useScientificLibrary();
  const { language, t } = useSettings();
  const english = language === 'en';
  const direction = english ? 'ltr' : 'rtl';
  const [, navigate] = useLocation();
  const libraryLocation = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const returnPath = scientificLibraryReturnPath(libraryLocation);
  const insertionTarget = scientificLibraryTarget(libraryLocation);
  const returnLabel = returnPath.startsWith('/document/')
    ? t('العودة إلى المستند', 'Back to document')
    : t('العودة إلى مكتبتي', 'Back to my library');
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ScientificCategory | 'all'>('all');
  const [scope, setScope] = useState<Scope>('all');
  const [selectedExportIds, setSelectedExportIds] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<ScientificDiagramEntry | null>(null);
  const [editEntry, setEditEntry] = useState<ScientificDiagramEntry | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [libraryBackupFile, setLibraryBackupFile] = useState<File | null>(null);
  const [libraryBackupSummary, setLibraryBackupSummary] = useState<ScientificLibraryTransferSummary | null>(null);
  const [deleteEntry, setDeleteEntry] = useState<ScientificDiagramEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);
  const [lessonCatalog, setLessonCatalog] = useState<ScientificLesson[]>([]);
  const [lessonCatalogError, setLessonCatalogError] = useState<string | null>(null);
  const [lessonDraft, setLessonDraft] = useState('');
  const [lessonComposerOpen, setLessonComposerOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const libraryBackupInput = useRef<HTMLInputElement>(null);
  const form = useForm<MetadataForm>({ defaultValues: emptyMetadata });
  const selectedCategory = form.watch('category');
  const selectedStage = form.watch('stage');
  const selectedGrade = form.watch('grade');
  const selectedTerm = form.watch('term');
  const selectedLesson = form.watch('lesson');
  useEffect(() => {
    const refreshLessons = () => {
      try {
        setLessonCatalog(listScientificLessons());
        setLessonCatalogError(null);
      } catch (reason) {
        setLessonCatalogError((reason as Error).message);
      }
    };
    refreshLessons();
    window.addEventListener('aew:scientific-library-change', refreshLessons);
    window.addEventListener('storage', refreshLessons);
    return () => {
      window.removeEventListener('aew:scientific-library-change', refreshLessons);
      window.removeEventListener('storage', refreshLessons);
    };
  }, []);
  const predefinedGrades = Object.prototype.hasOwnProperty.call(SCIENTIFIC_GRADES_BY_STAGE, selectedStage)
    ? SCIENTIFIC_GRADES_BY_STAGE[selectedStage as keyof typeof SCIENTIFIC_GRADES_BY_STAGE]
    : [];
  const stageOptions: Array<{ value: string; ar: string; en: string }> = [...SCIENTIFIC_STAGES];
  if (selectedStage && !stageOptions.some((stage) => stage.value === selectedStage)) {
    stageOptions.push({ value: selectedStage, ar: selectedStage, en: selectedStage });
  }
  const gradeOptions: Array<{ value: string; ar: string; en: string }> = [...predefinedGrades];
  if (selectedGrade && !gradeOptions.some((grade) => grade.value === selectedGrade)) {
    gradeOptions.push({ value: selectedGrade, ar: selectedGrade, en: selectedGrade });
  }
  const termOptions: Array<{ value: string; ar: string; en: string }> = [...SCIENTIFIC_TERMS];
  if (selectedTerm && !termOptions.some((term) => term.value === selectedTerm)) {
    termOptions.push({ value: selectedTerm, ar: selectedTerm, en: selectedTerm });
  }
  const lessonOptions = Array.from(new Set([
    ...lessonCatalog
      .filter((lesson) => lesson.category === selectedCategory && lesson.stage === selectedStage && lesson.grade === selectedGrade && lesson.term === selectedTerm)
      .map((lesson) => lesson.name),
    ...entries
      .filter((entry) => entry.category === selectedCategory && entry.stage === selectedStage && entry.grade === selectedGrade && entry.term === selectedTerm)
      .map((entry) => entry.lesson)
      .filter((lesson): lesson is string => Boolean(lesson)),
  ]));
  const lessonCreationReady = SCIENTIFIC_STAGES.some((stage) => stage.value === selectedStage)
    && (predefinedGrades as readonly { value: string }[]).some((grade) => grade.value === selectedGrade)
    && SCIENTIFIC_TERMS.some((term) => term.value === selectedTerm);
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return entries.filter((entry) => {
      if (scope === 'favorites' && !entry.favorite) return false;
      if (scope === 'recent' && !entry.lastOpenedAt) return false;
      if (category !== 'all' && entry.category !== category) return false;
      if (!needle) return true;
      const haystack = [
        entry.title.ar, entry.title.en, entry.description.ar, entry.description.en, entry.topic,
        entry.chapter, entry.lesson, entry.grade, entry.term, ...entry.keywords,
      ].join(' ').toLocaleLowerCase();
      return haystack.includes(needle);
    }).sort((a, b) => {
      if (scope === 'recent') return (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0);
      return a.title[language].localeCompare(b.title[language], language === 'ar' ? 'ar' : 'en');
    });
  }, [entries, query, category, scope, language]);
  const visibleCustomEntries = visible.filter((entry) => entry.isCustom);
  const selectedExportEntries = entries.filter((entry) => entry.isCustom && selectedExportIds.has(entry.id));
  const visibleSelectedCount = visibleCustomEntries.filter((entry) => selectedExportIds.has(entry.id)).length;
  const allVisibleCustomSelected = visibleCustomEntries.length > 0 && visibleSelectedCount === visibleCustomEntries.length;

  useEffect(() => {
    const customIds = new Set(entries.filter((entry) => entry.isCustom).map((entry) => entry.id));
    setSelectedExportIds((current) => {
      const next = new Set([...current].filter((id) => customIds.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [entries]);

  const openEntry = (entry: ScientificDiagramEntry) => {
    try { markOpened(entry.id); setSelected(entry); }
    catch (reason) { toast({ title: (reason as Error).message, variant: 'destructive' }); }
  };
  const edit = (entry?: ScientificDiagramEntry) => {
    setEditEntry(entry ?? null);
    form.reset(metadataFromEntry(entry));
    setLessonDraft('');
    setLessonComposerOpen(false);
    setSelected(null);
  };
  const saveMetadata = form.handleSubmit((values) => {
    const metadata: ScientificDiagramMetadata = { ...values, keywords: values.keywords.split(',').map((word: string) => word.trim()).filter(Boolean) };
    if (importFile) {
      setBusy(true);
      void createCustom(importFile, metadata).then(() => {
        toast({ title: t('أضيف الرسم إلى مكتبتك المحلية', 'Diagram added to your local library') });
        setImportFile(null); setEditEntry(null); refresh();
      }).catch((reason) => toast({ title: (reason as Error).message, variant: 'destructive' })).finally(() => setBusy(false));
      return;
    }
    if (!editEntry) return;
    try {
      updateMetadata(editEntry.id, metadata);
      toast({ title: t('تم حفظ بيانات الرسم', 'Diagram details saved') });
      setEditEntry(null); refresh();
    } catch (reason) { toast({ title: (reason as Error).message, variant: 'destructive' }); }
  });

  const saveNewLesson = () => {
    const name = lessonDraft.trim();
    if (!name) {
      toast({ title: t('اكتب اسم الدرس أولًا', 'Enter a lesson name first'), variant: 'destructive' });
      return;
    }
    if (!lessonCreationReady || !SCIENTIFIC_CATEGORIES.includes(selectedCategory)) {
      toast({ title: t('اختر المرحلة والصف والترم أولًا', 'Choose a stage, grade, and term first'), variant: 'destructive' });
      return;
    }
    try {
      const created = createScientificLesson({
        category: selectedCategory,
        stage: selectedStage as ScientificLesson['stage'],
        grade: selectedGrade,
        term: selectedTerm as ScientificLesson['term'],
        name,
      });
      setLessonCatalog(listScientificLessons());
      form.setValue('lesson', name, { shouldDirty: true, shouldValidate: true });
      setLessonDraft('');
      setLessonComposerOpen(false);
      toast({
        title: created
          ? t('تم إنشاء الدرس وإضافته للقائمة', 'Lesson created and added to the list')
          : t('الدرس موجود بالفعل وتم اختياره', 'Lesson already exists and was selected'),
      });
    } catch (reason) {
      toast({ title: (reason as Error).message, variant: 'destructive' });
    }
  };

  const importSelected = (file?: File) => {
    if (!file) return;
    setImportFile(file);
    setEditEntry(null);
    setLessonDraft('');
    setLessonComposerOpen(false);
    form.reset({ ...emptyMetadata, title: { ar: file.name.replace(/\.[^.]+$/, ''), en: file.name.replace(/\.[^.]+$/, '') } });
  };
  const duplicateEntry = (entry: ScientificDiagramEntry) => {
    try {
      duplicate(entry.id);
      refresh();
      toast({ title: t('تم إنشاء نسخة محلية', 'Local copy created') });
    } catch (reason) { toast({ title: (reason as Error).message, variant: 'destructive' }); }
  };
  const confirmRemove = () => {
    if (!deleteEntry?.isCustom) return;
    setBusy(true);
    void remove(deleteEntry.id).then(() => {
      toast({ title: t('تمت إزالة الرسم المضاف', 'Added diagram removed') });
      setDeleteEntry(null); setSelected(null); refresh();
    }).catch((reason) => toast({ title: (reason as Error).message, variant: 'destructive' })).finally(() => setBusy(false));
  };
  const openDiagramEditor = async (entry: ScientificDiagramEntry) => {
    setBusy(true);
    try {
      const blob = await getScientificDiagramBlob(entry, language);
      if (!blob) throw new Error('ملف الرسم غير موجود في المكتبة المحلية.');
      let pageWidth = 0;
      let pageHeight = 0;
      let mode: DocMeta['scientificDiagramEditor'] = 'raster';
      let svgUsesImageFallback = false;
      let initialObjects = [] as Awaited<ReturnType<typeof parseScientificSvg>>['objects'];
      if (blob.type === 'image/svg+xml') {
        try {
          const parsed = parseScientificSvg(await blob.text());
          pageWidth = parsed.width;
          pageHeight = parsed.height;
          if (parsed.fullySupported) {
            mode = 'vector';
            initialObjects = parsed.objects;
          } else svgUsesImageFallback = true;
        } catch {
          // A valid SVG can still be annotated as an image if this browser cannot parse its vector elements.
          svgUsesImageFallback = true;
        }
      }
      if (!pageWidth || !pageHeight) {
        const url = URL.createObjectURL(blob);
        try {
          const image = new Image();
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error('تعذر فتح صورة الرسم على هذا الجهاز.'));
            image.src = url;
          });
          pageWidth = image.naturalWidth;
          pageHeight = image.naturalHeight;
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      if (!Number.isFinite(pageWidth) || !Number.isFinite(pageHeight) || pageWidth <= 0 || pageHeight <= 0
        || pageWidth > 12000 || pageHeight > 12000) {
        throw new Error('أبعاد الرسم لا يمكن فتحها بأمان في مساحة الشرح.');
      }
      const now = Date.now();
      const id = uid();
      const meta: DocMeta = {
        id,
        kind: 'note',
        title: `${entry.title[language]} — نسخة شرح`,
        createdAt: now,
        updatedAt: now,
        openedAt: now,
        favorite: false,
        folderId: null,
        pageCount: 1,
        size: blob.size,
        thumbnail: null,
        lastPage: 1,
        paper: 'plain',
        pageWidth,
        pageHeight,
        imageNote: true,
        scientificDiagramEditor: mode,
      };
      await createDoc(meta, blob, mode === 'vector' ? [[annKey(id, 'page', 1), initialObjects]] : []);
      setSelected(null);
      toast({
        title: t('فُتحت نسخة مستقلة للتحرير', 'An independent editing copy is ready'),
        description: mode === 'vector'
          ? t('مكوّنات الرسم قابلة للتحرير، والأصل في المكتبة لم يتغير.', 'Diagram components are editable; the library original is unchanged.')
          : svgUsesImageFallback
            ? t('بعض عناصر SVG لا تدعم التحرير المنفصل؛ فُتح الرسم كصورة مع بقاء الأصل في المكتبة دون تغيير.', 'Some SVG elements cannot be separated for editing; opened as an image, with the library original unchanged.')
            : t('يمكنك التحريك والتكبير وإضافة الشرح. الأصل في المكتبة لم يتغير.', 'You can pan, zoom, and annotate. The library original is unchanged.'),
      });
      navigate(`/document/${encodeURIComponent(id)}`);
    } catch (reason) {
      toast({ title: t('تعذر فتح الرسم للتحرير', 'Could not open the diagram for editing'), description: (reason as Error).message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };
  const addDiagramToBoard = async (entry: ScientificDiagramEntry) => {
    setBusy(true);
    try {
      const blob = await getScientificDiagramBlob(entry, language);
      if (!blob) throw new Error(t('الرسم غير موجود في المكتبة المحلية.', 'This diagram is missing from the local library.'));

      const savedWorkspace = readJSON<unknown>(WORKSPACE_LAYOUT_STORAGE_KEY, null);
      const activeWorkspace = scientificLibraryActiveWorkspace(savedWorkspace);
      const targetDocument = returnPath.startsWith('/document/')
        ? { location: returnPath, target: insertionTarget }
        : activeWorkspace
          ? activeWorkspace
          : null;
      if (!targetDocument) {
        throw new Error(t(
          'افتح السبورة أو الملف الذي تريد الإضافة إليه أولًا، ثم افتح المكتبة العلمية.',
          'Open the whiteboard or document you want to add to, then open the scientific library.',
        ));
      }
      const destination = scientificDiagramInsertHref(targetDocument.location, entry.id, targetDocument.target);

      markOpened(entry.id);
      setSelected(null);
      navigate(destination);
    } catch (reason) {
      toast({
        title: t('تعذر إضافة الرسم إلى السبورة', 'Could not add the diagram to the whiteboard'),
        description: (reason as Error).message,
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };
  const downloadLibraryBackup = () => {
    setTransferBusy(true);
    void exportScientificLibraryBackup().then(async (blob) => {
      const outcome = await saveScientificLibraryBackupFile(blob);
      if (outcome === 'cancelled') return;
      toast({
        title: outcome === 'shared'
          ? t('اختيرت وجهة مشاركة النسخة', 'Backup share destination selected')
          : outcome === 'downloaded'
            ? t('تم تنزيل نسخة المكتبة العلمية', 'Scientific library backup downloaded')
            : t('تم حفظ نسخة المكتبة العلمية', 'Scientific library backup saved'),
        description: outcome === 'shared'
          ? t('اختر تطبيقًا أو مكانًا لحفظ ملف النسخة.', 'Choose an app or destination to keep the backup file.')
          : undefined,
      });
    }).catch((reason) => toast({ title: (reason as Error).message, variant: 'destructive' }))
      .finally(() => setTransferBusy(false));
  };
  const toggleExportSelection = (id: string) => {
    setSelectedExportIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const toggleVisibleExportSelection = () => {
    const visibleIds = visibleCustomEntries.map((entry) => entry.id);
    setSelectedExportIds((current) => {
      const next = new Set(current);
      if (allVisibleCustomSelected) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  };
  const downloadSelectedDiagrams = () => {
    const ids = selectedExportEntries.map((entry) => entry.id);
    if (!ids.length) return;
    setTransferBusy(true);
    void exportScientificLibraryBackup(ids).then(async (blob) => {
      const outcome = await saveScientificLibraryBackupFile(blob);
      if (outcome === 'cancelled') return;
      toast({
        title: outcome === 'shared'
          ? t('اختيرت وجهة مشاركة الرسوم المحددة', 'Share destination selected for chosen diagrams')
          : outcome === 'downloaded'
            ? t('تم تنزيل الرسوم المحددة', 'Selected diagrams downloaded')
            : t('تم حفظ الرسوم المحددة', 'Selected diagrams saved'),
        description: outcome === 'shared'
          ? t(`اختر مكانًا لحفظ ${ids.length} رسوم محددة.`, `Choose a destination for ${ids.length} selected diagrams.`)
          : t(`تم تضمين ${ids.length} رسوم وصورها فقط.`, `Only ${ids.length} selected diagrams and their images were included.`),
      });
    }).catch((reason) => toast({
      title: t('تعذر تصدير الرسوم المحددة', 'Could not export selected diagrams'),
      description: (reason as Error).message,
      variant: 'destructive',
    })).finally(() => setTransferBusy(false));
  };
  const inspectLibraryBackupFile = (file?: File) => {
    if (!file) return;
    setTransferBusy(true);
    setLibraryBackupFile(null);
    setLibraryBackupSummary(null);
    void inspectScientificLibraryBackup(file).then((summary) => {
      setLibraryBackupFile(file);
      setLibraryBackupSummary(summary);
    }).catch((reason) => toast({
      title: t('تعذر فحص نسخة المكتبة', 'Could not inspect library backup'),
      description: (reason as Error).message,
      variant: 'destructive',
    })).finally(() => setTransferBusy(false));
  };
  const confirmLibraryImport = () => {
    if (!libraryBackupFile) return;
    setTransferBusy(true);
    void importScientificLibraryBackup(libraryBackupFile).then((result) => {
      const description = [
        t(`رسوم جديدة: ${result.importedDiagrams}`, `New diagrams: ${result.importedDiagrams}`),
        t(`تعديلات مدمجة: ${result.mergedOverrides}`, `Merged edits: ${result.mergedOverrides}`),
        t(`دروس جديدة: ${result.lessonsAdded}`, `New lessons: ${result.lessonsAdded}`),
        t(`تعارضات محفوظة دون استبدال: ${result.conflictingDiagrams + result.conflictingOverrides}`, `Conflicts kept unchanged: ${result.conflictingDiagrams + result.conflictingOverrides}`),
      ].join(' · ');
      toast({ title: t('اكتمل دمج نسخة المكتبة', 'Library backup merged'), description });
      setLibraryBackupFile(null);
      setLibraryBackupSummary(null);
      refresh();
    }).catch((reason) => toast({
      title: t('تعذر استيراد نسخة المكتبة', 'Could not import library backup'),
      description: (reason as Error).message,
      variant: 'destructive',
    })).finally(() => setTransferBusy(false));
  };

  const field = (name: keyof MetadataForm, label: string, bilingual = false) => {
    if (bilingual) {
      return <div className="grid sm:grid-cols-2 gap-3">
        {(['ar', 'en'] as const).map((locale) => <label key={`${name}-${locale}`} className="grid gap-1.5 text-sm">
          <span className="text-muted-foreground">{label} · {locale === 'ar' ? 'العربية' : 'English'}</span>
          <textarea data-testid={`input-${String(name)}-${locale}`} dir={locale === 'ar' ? 'rtl' : 'ltr'} rows={name === 'description' ? 2 : 1}
            className="w-full rounded-lg border border-input bg-background px-3 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            {...form.register(`${name}.${locale}` as 'title.ar' | 'description.ar')} />
        </label>)}
      </div>;
    }
    return <label className="grid gap-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <input data-testid={`input-${String(name)}`} className="h-11 rounded-lg border border-input bg-background px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        {...form.register(name as 'stage')} />
    </label>;
  };
  const categoryRegistration = form.register('category');
  const stageRegistration = form.register('stage');
  const gradeRegistration = form.register('grade');
  const termRegistration = form.register('term');
  const lessonRegistration = form.register('lesson');

  return <main dir={direction} className="aew-app-wallpaper-surface min-h-[100dvh] bg-background text-foreground">
    <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-3 md:px-8">
        <Button data-testid="button-back-library" variant="ghost" size="icon" onClick={() => navigate(returnPath)} aria-label={returnLabel} title={returnLabel}><ArrowLeft className="rtl:rotate-180" /></Button>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-[.18em] text-muted-foreground">Abu El Wafa Studio</div>
          <h1 data-testid="text-scientific-library-title" className="font-display text-xl leading-tight md:text-2xl">{t('المكتبة العلمية', 'Scientific library')}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button data-testid="button-open-astronomy-simulator" aria-label={t('فتح مختبر الفلك', 'Open astronomy lab')} title={t('فتح مختبر الفلك', 'Open astronomy lab')} variant="outline" onClick={() => navigate('/astronomy-simulator?from=%2Fscientific-library')} className="min-h-11 px-2 md:px-3">
            <Sparkles className="size-4 text-accent" /><span className="hidden sm:inline">{t('مختبر الفلك', 'Astronomy lab')}</span>
          </Button>
          <Button data-testid="button-open-scientific-models" aria-label={t('المجسمات ثلاثية الأبعاد', '3D models')} title={t('المجسمات ثلاثية الأبعاد', '3D models')} variant="outline" onClick={() => navigate(`/scientific-models${window.location.search}`)}>
            <Box className="size-4 text-accent" /><span className="hidden sm:inline">{t('المجسمات ثلاثية الأبعاد', '3D models')}</span>
          </Button>
          <Button data-testid="button-open-scientific-formulas" aria-label={t('فتح مكتبة الصيغ', 'Open formula library')} title={t('فتح مكتبة الصيغ', 'Open formula library')} variant="outline" onClick={() => navigate('/scientific-formulas')} className="min-h-11 px-2 md:px-3">
            <Sigma className="size-4 text-accent" /><span className="hidden sm:inline">{t('مكتبة الصيغ', 'Formula library')}</span>
          </Button>
          <Button data-testid="button-import-diagram" aria-label={t('إضافة رسم', 'Add diagram')} title={t('إضافة رسم', 'Add diagram')} onClick={() => fileInput.current?.click()} className="min-h-11 px-3 md:px-4"><ImagePlus /><span className="hidden xl:inline">{t('إضافة رسم', 'Add diagram')}</span></Button>
          <Button data-testid="button-export-scientific-backup" variant="outline" aria-label={t('تصدير المكتبة كاملة', 'Export full library')} title={t('تصدير المكتبة كاملة', 'Export full library')} disabled={busy || transferBusy} onClick={downloadLibraryBackup} className="min-h-11 min-w-11 shrink-0 px-2 md:px-3"><Download /><span className="hidden xl:inline">{t('تصدير الكل', 'Export all')}</span></Button>
          <Button data-testid="button-import-scientific-backup" variant="outline" aria-label={t('استيراد نسخة المكتبة', 'Import library backup')} title={t('استيراد نسخة المكتبة', 'Import library backup')} disabled={busy || transferBusy} onClick={() => libraryBackupInput.current?.click()} className="min-h-11 min-w-11 shrink-0 px-2 md:px-3"><Upload /><span className="hidden xl:inline">{t('استيراد', 'Import')}</span></Button>
        </div>
        <input ref={fileInput} data-testid="input-diagram-file" type="file" accept=".svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { importSelected(event.target.files?.[0]); event.currentTarget.value = ''; }} />
        <input ref={libraryBackupInput} data-testid="input-scientific-backup" type="file" accept=".aewlibrary,application/vnd.abu-el-wafa.scientific-library,application/octet-stream" className="hidden" onChange={(event) => { inspectLibraryBackupFile(event.target.files?.[0]); event.currentTarget.value = ''; }} />
      </div>
    </header>
    <div className="mx-auto max-w-[1440px] px-4 pb-16 pt-7 md:px-8 md:pt-10">
      {transferBusy && !libraryBackupFile && <div data-testid="status-scientific-backup-progress" role="status" aria-live="polite" className="mb-4 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-foreground">{t('جارٍ تجهيز نسخة المكتبة أو فحص الملف…', 'Preparing the library backup or checking the file…')}</div>}
      <section className="mb-8 grid gap-6 rounded-2xl border border-border bg-card p-5 md:grid-cols-[1fr_auto] md:items-end md:p-8">
        <div>
          <div className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[.16em] text-[hsl(var(--gold))]"><BookOpen className="size-4" />{t('رفّ المراجع الصفية', 'Classroom reference shelf')}</div>
          <h2 className="max-w-3xl font-display text-3xl leading-tight md:text-5xl">{t('رسوم علمية جاهزة لتدخل درسك.', 'Clear diagrams, ready for your lesson.')}</h2>
          <p data-testid="text-library-intro" className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{t('تصفّح الرسوم الأصلية، أضف مراجعك المحلية، ثم افتح الرسم أو انسخه لتخصيص بياناته.', 'Browse original diagrams, add local references, then open or duplicate a figure to adapt its metadata.')}</p>
        </div>
        <div className="flex gap-4 border-t border-border pt-4 md:border-s- border-t-0 md:border-t-0 md:border-s md:border-border md:ps-6 md:pt-0">
          <div><div data-testid="status-diagram-count" className="font-mono-num text-3xl">{entries.length}</div><div className="text-xs text-muted-foreground">{t('رسم في المكتبة', 'diagrams')}</div></div>
          <div><div data-testid="status-custom-count" className="font-mono-num text-3xl">{entries.filter((entry) => entry.isCustom).length}</div><div className="text-xs text-muted-foreground">{t('إضافاتك المحلية', 'your local additions')}</div></div>
        </div>
      </section>
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="relative flex-1">
          <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input data-testid="input-scientific-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('ابحث بالاسم أو الموضوع أو الكلمات المفتاحية', 'Search title, topic, or keywords')}
            className="h-12 w-full rounded-xl border border-input bg-card ps-10 pe-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </label>
        <div className="flex gap-2 overflow-x-auto pb-1" aria-label={t('نطاق العرض', 'Library scope')}>
          {([['all', t('الكل', 'All')], ['favorites', t('المفضلة', 'Favorites')], ['recent', t('الأخيرة', 'Recent')]] as const).map(([id, label]) =>
            <button key={id} data-testid={`button-scope-${id}`} aria-pressed={scope === id} onClick={() => setScope(id)}
              className={`min-h-11 shrink-0 rounded-xl border px-4 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${scope === id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-secondary'}`}>{label}</button>)}
        </div>
      </div>
      <div className="mb-6 flex gap-2 overflow-x-auto pb-1" aria-label={t('تصفية حسب المادة', 'Filter by subject')}>
        <button data-testid="button-category-all" aria-pressed={category === 'all'} onClick={() => setCategory('all')} className={`min-h-10 shrink-0 rounded-full border px-4 text-sm ${category === 'all' ? 'border-foreground bg-foreground text-background' : 'border-border bg-card hover:bg-secondary'}`}>{t('كل المواد', 'All subjects')}</button>
        {SCIENTIFIC_CATEGORIES.map((id) => {
          const count = entries.filter((entry) => entry.category === id).length;
          return <button key={id} data-testid={`button-category-${id}`} aria-pressed={category === id}
            aria-label={`${SCIENTIFIC_CATEGORY_LABELS[id][language]} (${count})`}
            onClick={() => setCategory(id)}
            className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm ${category === id ? 'border-foreground bg-foreground text-background' : 'border-border bg-card hover:bg-secondary'}`}>
            <span>{SCIENTIFIC_CATEGORY_LABELS[id][language]}</span>
            <span aria-hidden="true" className="rounded-full bg-background/70 px-1.5 py-0.5 font-mono-num text-[10px] text-muted-foreground">{count}</span>
          </button>;
        })}
      </div>
      <section data-testid="panel-selected-diagram-export" aria-label={t('تحديد رسوم للتصدير', 'Select diagrams to export')}
        className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/80 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{t('تصدير رسوم تختارها', 'Export chosen diagrams')}</p>
          <p data-testid="status-selected-diagram-count" className="text-xs text-muted-foreground">
            {t(`المحدد: ${selectedExportEntries.length} · الرسوم المحلية الظاهرة: ${visibleCustomEntries.length}`, `Selected: ${selectedExportEntries.length} · visible local diagrams: ${visibleCustomEntries.length}`)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button data-testid="button-select-visible-diagrams" type="button" variant="outline" disabled={!visibleCustomEntries.length || busy || transferBusy}
            aria-pressed={allVisibleCustomSelected} onClick={toggleVisibleExportSelection} className="min-h-10">
            {allVisibleCustomSelected ? t('إلغاء تحديد الظاهر', 'Clear visible selection') : t('تحديد الرسوم الظاهرة', 'Select visible diagrams')}
          </Button>
          <Button data-testid="button-export-selected-diagrams" type="button" disabled={!selectedExportEntries.length || busy || transferBusy}
            onClick={downloadSelectedDiagrams} className="min-h-10">
            {transferBusy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            {t('تصدير المحدد', 'Export selected')}{selectedExportEntries.length ? ` (${selectedExportEntries.length})` : ''}
          </Button>
        </div>
      </section>
      {loading && <div data-testid="status-library-loading" aria-live="polite" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((item) => <div key={item} className="overflow-hidden rounded-2xl border border-border bg-card"><div className="h-48 shimmer bg-secondary" /><div className="space-y-3 p-4"><div className="h-4 w-2/3 rounded bg-secondary" /><div className="h-3 w-1/2 rounded bg-secondary" /></div></div>)}</div>}
      {error && !loading && <div data-testid="status-library-error" role="alert" className="mx-auto max-w-xl rounded-2xl border border-destructive/40 bg-destructive/5 p-8 text-center"><h2 className="font-display text-2xl">{t('تعذر فتح الرف المحلي', 'Could not open the local shelf')}</h2><p className="mt-2 text-sm text-muted-foreground">{error}</p><Button data-testid="button-retry-library" onClick={refresh} variant="outline" className="mt-5">{t('إعادة المحاولة', 'Try again')}</Button></div>}
      {!loading && !error && visible.length === 0 && <div data-testid="status-library-empty" className="mx-auto max-w-xl rounded-2xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-secondary text-primary"><Search className="size-6" /></div>
        <h2 className="mt-4 font-display text-2xl">{t('لا توجد رسوم هنا بعد', 'No diagrams found here')}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t('غيّر التصفية أو جرّب كلمة بحث أخرى. يمكنك إضافة رسم من جهازك.', 'Adjust the filters or try another search. You can also add a diagram from this device.')}</p>
        <Button data-testid="button-empty-import" onClick={() => fileInput.current?.click()} variant="outline" className="mt-5 min-h-11"><ImagePlus />{t('إضافة رسم محلي', 'Add a local diagram')}</Button>
      </div>}
      {!loading && !error && visible.length > 0 && <div data-testid="grid-scientific-diagrams" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((entry, index) => <article data-testid={`card-diagram-${entry.id}`} key={entry.id} className="group overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/45">
          <button data-testid={`button-open-diagram-${entry.id}`} onClick={() => openEntry(entry)} className="block w-full text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            <div className="relative grid h-52 place-items-center overflow-hidden border-b border-border bg-[hsl(var(--paper))] p-5">
              <DiagramArtwork entry={entry} language={language} className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-[1.025]" />
              <span className="absolute start-3 top-3 rounded-full border border-border/70 bg-background/90 px-2.5 py-1 text-[11px] text-muted-foreground">{SCIENTIFIC_CATEGORY_LABELS[entry.category][language]}</span>
              {entry.isCustom && <span className="absolute end-3 top-3 rounded-full bg-background/90 px-2.5 py-1 text-[11px] text-muted-foreground">{t('محلي', 'Local')}</span>}
            </div>
            <div className="p-4">
              <h3 data-testid={`text-diagram-title-${entry.id}`} className="font-display text-xl">{entry.title[language] || entry.title[english ? 'ar' : 'en']}</h3>
              <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-muted-foreground">{entry.description[language]}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {entry.grade && <span data-testid={`text-diagram-grade-${entry.id}`}>{entry.grade}</span>}
                {entry.term && <span data-testid={`text-diagram-term-${entry.id}`} className="before:content-['·'] before:me-2">{entry.term}</span>}
                {entry.topic && <span className="before:content-['·'] before:me-2">{entry.topic}</span>}
                {entry.lastOpenedAt && <span className="ms-auto inline-flex items-center gap-1"><Clock3 className="size-3" />{t('تمت المراجعة', 'Viewed')}</span>}
              </div>
            </div>
          </button>
          <div className="flex items-center justify-between border-t border-border px-3 py-2">
            <span data-testid={`status-source-${entry.id}`} className="truncate pe-2 text-[11px] text-muted-foreground">{entry.source.title}</span>
            <div className="flex shrink-0">
              {entry.isCustom && <label title={t('تحديد هذا الرسم للتصدير', 'Select this diagram for export')}
                className="me-1 inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[11px] text-muted-foreground hover:bg-secondary focus-within:ring-2 focus-within:ring-ring">
                <input type="checkbox" data-testid={`checkbox-export-diagram-${entry.id}`} checked={selectedExportIds.has(entry.id)}
                  onChange={() => toggleExportSelection(entry.id)} className="size-4 accent-primary" />
                <span>{t('تصدير', 'Export')}</span>
              </label>}
              <button data-testid={`button-favorite-${entry.id}`} aria-label={entry.favorite ? t('إزالة من المفضلة', 'Remove from favorites') : t('إضافة إلى المفضلة', 'Add to favorites')} aria-pressed={entry.favorite} onClick={() => { try { toggleFavorite(entry.id); } catch (reason) { toast({ title: (reason as Error).message, variant: 'destructive' }); } }} className="grid size-10 place-items-center rounded-lg hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Heart className={`size-4 ${entry.favorite ? 'fill-[hsl(var(--gold))] text-[hsl(var(--gold))]' : ''}`} /></button>
              <button data-testid={`button-duplicate-${entry.id}`} aria-label={t('إنشاء نسخة', 'Duplicate')} onClick={() => duplicateEntry(entry)} className="grid size-10 place-items-center rounded-lg hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Copy className="size-4" /></button>
            </div>
          </div>
          <span className="sr-only" data-testid={`text-card-order-${entry.id}`}>{index + 1}</span>
        </article>)}
      </div>}
      <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-xs text-muted-foreground">
        <span data-testid="status-offline-library">{t('المكتبة محفوظة محليًا؛ صدّر نسخة لنقلها بين الأجهزة', 'Stored locally; export a backup to move it between devices')}</span>
        <span>{t('تُحفظ تعديلاتك دون اتصال، والاستيراد يدمج ولا يحذف كتبك', 'Changes stay offline; import merges without deleting your documents')}</span>
      </footer>
    </div>

    <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
      {selected && <DialogContent data-testid="dialog-diagram-preview" className="max-w-4xl p-0">
        <DialogHeader className="px-5 pt-6 pe-12 md:px-7">
          <div className="text-xs text-[hsl(var(--gold))]">{SCIENTIFIC_CATEGORY_LABELS[selected.category][language]} · {[selected.stage, selected.grade, selected.term].filter(Boolean).join(' · ')}</div>
          <DialogTitle data-testid="text-preview-title" className="font-display text-2xl md:text-3xl">{selected.title[language]}</DialogTitle>
          <DialogDescription>{selected.description[language]}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 px-5 pb-6 md:grid-cols-[1.2fr_.8fr] md:px-7">
          <div className="grid min-h-64 place-items-center rounded-xl border border-border bg-[hsl(var(--paper))] p-5"><DiagramArtwork entry={selected} language={language} className="max-h-[360px] max-w-full object-contain" /></div>
          <div className="space-y-4">
            <section><h3 className="text-sm font-semibold">{t('نقاط الدرس', 'Key points')}</h3><ul data-testid="list-key-points" className="mt-2 space-y-2 text-sm text-muted-foreground">{selected.keyPoints.map((point, i) => <li data-testid={`text-key-point-${i}`} key={`${i}-${point.en}`} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span>{point[language]}</span></li>)}</ul></section>
            <section className="rounded-xl border border-border bg-secondary/40 p-3 text-xs leading-5">
              <h3 className="mb-1 font-semibold">{t('المصدر والترخيص', 'Source & license')}</h3>
              <p data-testid="text-source-title">{selected.source.title}</p>
              <p data-testid="text-source-license" className="text-muted-foreground">{selected.source.license}</p>
              <p data-testid="text-source-attribution" className="mt-1 text-muted-foreground">{selected.source.attribution}</p>
              {selected.source.url && <a data-testid="link-source-url" href={selected.source.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-primary underline underline-offset-2">{selected.source.url}</a>}
            </section>
            <div className="flex flex-wrap gap-2">
              <Button data-testid="button-add-diagram-to-board" disabled={busy} onClick={() => { void addDiagramToBoard(selected); }} className="min-h-11">
                {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                {busy ? t('جارٍ تجهيز السبورة…', 'Preparing the whiteboard…') : t('إضافة إلى السبورة', 'Add to whiteboard')}
              </Button>
              <Button data-testid="button-open-diagram-editor" disabled={busy} onClick={() => { void openDiagramEditor(selected); }} className="min-h-11">
                {busy ? <Loader2 className="animate-spin" /> : <Pencil />}
                {busy ? t('جارٍ فتح نسخة الشرح…', 'Opening editing copy…') : t('فتح للتحرير والشرح', 'Open to edit and annotate')}
              </Button>
              <Button data-testid="button-edit-metadata" variant="outline" onClick={() => edit(selected)} className="min-h-11"><Pencil />{t('تعديل البيانات', 'Edit details')}</Button>
              <Button data-testid="button-preview-duplicate" variant="secondary" onClick={() => duplicateEntry(selected)} className="min-h-11"><Copy />{t('إنشاء نسخة', 'Duplicate')}</Button>
              {selected.isCustom && <Button data-testid="button-request-remove" variant="destructive" onClick={() => setDeleteEntry(selected)} className="min-h-11"><Trash2 />{t('إزالة', 'Remove')}</Button>}
            </div>
          </div>
        </div>
      </DialogContent>}
    </Dialog>

    <Dialog open={!!editEntry || !!importFile} onOpenChange={(open) => { if (!open) { setEditEntry(null); setImportFile(null); } }}>
      <DialogContent data-testid="dialog-edit-metadata" className="max-w-2xl">
        <DialogHeader><DialogTitle className="font-display text-2xl">{importFile ? t('إضافة رسم إلى الرف', 'Add a diagram to the shelf') : t('بيانات الرسم', 'Diagram details')}</DialogTitle><DialogDescription>{t('تُحفظ هذه البيانات محليًا على جهازك.', 'These details are stored locally on this device.')}</DialogDescription></DialogHeader>
        <Form {...form}>
          <form data-testid="form-diagram-metadata" onSubmit={saveMetadata} className="space-y-4">
            {field('title', t('الاسم', 'Title'), true)}
            {field('description', t('الوصف', 'Description'), true)}
            <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">{t('المادة', 'Subject')}</span>
              <select data-testid="select-diagram-category" className="h-11 rounded-lg border border-input bg-background px-3" {...categoryRegistration}
                onChange={(event) => { categoryRegistration.onChange(event); form.setValue('lesson', '', { shouldDirty: true }); }}>
                {SCIENTIFIC_CATEGORIES.map((id) => <option value={id} key={id}>{SCIENTIFIC_CATEGORY_LABELS[id][language]}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">{t('المرحلة', 'Stage')}</span>
                <select data-testid="select-diagram-stage" className="h-11 rounded-lg border border-input bg-background px-3" {...stageRegistration}
                  onChange={(event) => {
                    stageRegistration.onChange(event);
                    form.setValue('grade', '', { shouldDirty: true });
                    form.setValue('term', '', { shouldDirty: true });
                    form.setValue('lesson', '', { shouldDirty: true });
                  }}>
                  <option value="">{t('اختر المرحلة', 'Choose a stage')}</option>
                  {stageOptions.map((stage) => <option value={stage.value} key={stage.value}>{english ? stage.en : stage.ar}</option>)}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">{t('الصف', 'Grade')}</span>
                <select data-testid="select-diagram-grade" disabled={!selectedStage} className="h-11 rounded-lg border border-input bg-background px-3 disabled:opacity-60" {...gradeRegistration}
                  onChange={(event) => {
                    gradeRegistration.onChange(event);
                    form.setValue('term', '', { shouldDirty: true });
                    form.setValue('lesson', '', { shouldDirty: true });
                  }}>
                  <option value="">{t('اختر الصف', 'Choose a grade')}</option>
                  {gradeOptions.map((grade) => <option value={grade.value} key={grade.value}>{english ? grade.en : grade.ar}</option>)}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">{t('الترم', 'Term')}</span>
                <select data-testid="select-diagram-term" disabled={!selectedGrade} className="h-11 rounded-lg border border-input bg-background px-3 disabled:opacity-60" {...termRegistration}
                  onChange={(event) => { termRegistration.onChange(event); form.setValue('lesson', '', { shouldDirty: true }); }}>
                  <option value="">{t('بدون تحديد ترم', 'Choose a term')}</option>
                  {termOptions.map((term) => <option value={term.value} key={term.value}>{english ? term.en : term.ar}</option>)}
                </select>
              </label>
              {field('curriculumYear', t('السنة الدراسية', 'Curriculum year'))}{field('chapter', t('الباب', 'Chapter'))}
              {field('topic', t('الموضوع', 'Topic'))}
            </div>
            <div className="grid gap-1.5 text-sm">
              <label htmlFor="select-diagram-lesson" className="text-muted-foreground">{t('الدرس (اختياري)', 'Lesson (optional)')}</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select id="select-diagram-lesson" data-testid="select-diagram-lesson" disabled={!selectedTerm} className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 disabled:opacity-60" {...lessonRegistration}>
                  <option value="">{t('بدون ربط بدرس', 'No lesson selected')}</option>
                  {lessonOptions.map((name) => <option value={name} key={name}>{name}</option>)}
                  {selectedLesson && !lessonOptions.includes(selectedLesson) && <option value={selectedLesson}>{selectedLesson}</option>}
                </select>
                <Button data-testid="button-create-lesson" type="button" variant="outline" disabled={!lessonCreationReady}
                  aria-expanded={lessonComposerOpen} aria-controls="scientific-lesson-composer"
                  onClick={() => { setLessonComposerOpen((open) => !open); setLessonDraft(''); }} className="min-h-11 shrink-0">
                  <Plus />{t('إنشاء درس', 'Create lesson')}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t('اختيار الدرس اختياري. اختر المادة والمرحلة والصف والترم لإضافة درس محفوظ.', 'Lesson selection is optional. Choose a subject, stage, grade, and term to save a reusable lesson.')}</p>
              {lessonComposerOpen && <div id="scientific-lesson-composer" className="flex flex-col gap-2 rounded-lg border border-border bg-secondary/30 p-3 sm:flex-row">
                <input data-testid="input-new-scientific-lesson" aria-label={t('اسم الدرس الجديد', 'New lesson name')} value={lessonDraft} onChange={(event) => setLessonDraft(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); saveNewLesson(); } }}
                  maxLength={120} placeholder={t('اكتب اسم الدرس', 'Enter a lesson name')}
                  className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                <Button data-testid="button-save-new-lesson" type="button" onClick={saveNewLesson} className="min-h-11"><Check />{t('حفظ الدرس', 'Save lesson')}</Button>
              </div>}
              {lessonCatalogError && <p data-testid="status-lesson-catalog-error" role="alert" className="text-xs text-destructive">{lessonCatalogError}</p>}
            </div>
            <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">{t('كلمات مفتاحية (افصل بينها بفاصلة)', 'Keywords (comma separated)')}</span>
              <input data-testid="input-keywords" className="h-11 rounded-lg border border-input bg-background px-3" {...form.register('keywords')} />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button data-testid="button-cancel-metadata" type="button" variant="outline" onClick={() => { setEditEntry(null); setImportFile(null); }} className="min-h-11"><X />{t('إلغاء', 'Cancel')}</Button>
              <Button data-testid="button-save-metadata" type="submit" disabled={busy} className="min-h-11">{busy ? t('جارٍ الحفظ…', 'Saving…') : t('حفظ', 'Save')}</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>

    <Dialog open={!!libraryBackupFile && !!libraryBackupSummary} onOpenChange={(open) => {
      if (!open && !busy && !transferBusy) { setLibraryBackupFile(null); setLibraryBackupSummary(null); }
    }}>
      <DialogContent data-testid="dialog-scientific-backup" className="max-h-[85dvh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{t('استيراد نسخة المكتبة العلمية', 'Import scientific library backup')}</DialogTitle>
          <DialogDescription>{t('ستُدمج الرسوم والتعديلات الجديدة فقط. لن تُحذف الكتب أو التعليقات أو الإعدادات على هذا الجهاز.', 'Only new diagrams and edits are merged. Books, annotations, and settings on this device will not be deleted.')}</DialogDescription>
        </DialogHeader>
        {libraryBackupSummary && <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {[
              [t('إجمالي الرسوم', 'Diagrams in file'), libraryBackupSummary.diagramCount],
              [t('رسوم جديدة', 'New diagrams'), libraryBackupSummary.newDiagrams],
              [t('موجودة بالفعل', 'Already present'), libraryBackupSummary.alreadyPresent],
              [t('تعديلات ستُدمج', 'Edits to merge'), libraryBackupSummary.overridesToMerge],
              [t('مفضلة أو فتحات ستُدمج', 'Favorite/recent updates'), libraryBackupSummary.customUpdates],
              [t('دروس جديدة', 'New lessons'), libraryBackupSummary.lessonsAdded],
              [t('ملفات صور', 'Image files'), libraryBackupSummary.assetCount],
            ].map(([label, count]) => <div key={String(label)} className="rounded-lg border border-border bg-secondary/40 px-3 py-2">
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className="mt-1 font-mono-num text-lg">{count}</div>
            </div>)}
          </div>
          <p className="text-xs text-muted-foreground">
            {t('حجم الصور: ', 'Image data: ')}
            {libraryBackupSummary.assetBytes >= 1024 * 1024
              ? `${(libraryBackupSummary.assetBytes / (1024 * 1024)).toFixed(1)} MB`
              : `${Math.ceil(libraryBackupSummary.assetBytes / 1024)} KB`}
          </p>
          {(libraryBackupSummary.conflictingDiagrams > 0 || libraryBackupSummary.conflictingOverrides > 0) && <div data-testid="status-scientific-backup-conflicts" role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm leading-6">
            {t(
              `هناك ${libraryBackupSummary.conflictingDiagrams + libraryBackupSummary.conflictingOverrides} تعارض. سيبقى المحتوى الموجود دون تغيير، وستُستورد العناصر غير المتعارضة فقط.`,
              `${libraryBackupSummary.conflictingDiagrams + libraryBackupSummary.conflictingOverrides} conflicts were found. Existing content stays unchanged; only non-conflicting items will be imported.`,
            )}
            {libraryBackupSummary.conflictingItems.length > 0 && <ul data-testid="list-scientific-backup-conflict-items" className="mt-2 max-h-40 space-y-1 overflow-y-auto border-t border-amber-500/20 pt-2">
              {libraryBackupSummary.conflictingItems.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-x-2">
                <span className="font-medium">{item.title[language] || item.title.ar || item.title.en}</span>
                <span className="text-xs text-muted-foreground">
                  {[
                    item.diagramConflict ? t('الرسم محفوظ كما هو', 'Diagram kept unchanged') : null,
                    item.metadataConflict ? t('تعديل البيانات لم يُدمج', 'Metadata edit not merged') : null,
                  ].filter(Boolean).join(' · ')}
                </span>
              </li>)}
            </ul>}
            {libraryBackupSummary.conflictingItemsTruncated && <p className="mt-2 text-xs text-muted-foreground">
              {t(
                `عُرضت أول ${libraryBackupSummary.conflictingItems.length} أسماء من أصل ${libraryBackupSummary.conflictingItemCount}.`,
                `Showing the first ${libraryBackupSummary.conflictingItems.length} names out of ${libraryBackupSummary.conflictingItemCount}.`,
              )}
            </p>}
          </div>}
          {libraryBackupSummary.unsupportedOverrides > 0 && <p className="rounded-lg border border-border bg-secondary/40 p-3 text-sm leading-6">
            {t(
              `سيتم تخطي ${libraryBackupSummary.unsupportedOverrides} تعديل لا يقابله رسم في إصدار التطبيق الحالي.`,
              `${libraryBackupSummary.unsupportedOverrides} edits have no matching diagram in this app version and will be skipped.`,
            )}
          </p>}
          {transferBusy && <p data-testid="status-scientific-backup-progress" role="status" aria-live="polite" className="text-sm text-muted-foreground">{t('جارٍ دمج نسخة المكتبة…', 'Merging library backup…')}</p>}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button data-testid="button-cancel-scientific-backup" type="button" variant="outline" disabled={busy || transferBusy} onClick={() => { setLibraryBackupFile(null); setLibraryBackupSummary(null); }} className="min-h-11">{t('إلغاء', 'Cancel')}</Button>
            <Button data-testid="button-confirm-scientific-backup" type="button" disabled={busy || transferBusy || (libraryBackupSummary.newDiagrams === 0 && libraryBackupSummary.overridesToMerge === 0 && libraryBackupSummary.customUpdates === 0 && libraryBackupSummary.lessonsAdded === 0)} onClick={confirmLibraryImport} className="min-h-11">
              <Upload />{transferBusy ? t('جارٍ الدمج…', 'Merging…') : t('دمج النسخة', 'Merge backup')}
            </Button>
          </div>
        </div>}
      </DialogContent>
    </Dialog>

    <Dialog open={!!deleteEntry} onOpenChange={(open) => { if (!open) setDeleteEntry(null); }}>
      <DialogContent data-testid="dialog-confirm-remove" className="max-w-md">
        <DialogHeader><DialogTitle className="font-display text-2xl">{t('إزالة هذا الرسم؟', 'Remove this diagram?')}</DialogTitle><DialogDescription>{t('سيُحذف الرسم المضاف وملفه من هذا الجهاز. لا يمكن التراجع عن ذلك.', 'The added diagram and its file will be removed from this device. This cannot be undone.')}</DialogDescription></DialogHeader>
        <div className="flex justify-end gap-2"><Button data-testid="button-cancel-remove" variant="outline" onClick={() => setDeleteEntry(null)} className="min-h-11">{t('إبقاء الرسم', 'Keep diagram')}</Button><Button data-testid="button-confirm-remove" variant="destructive" disabled={busy} onClick={confirmRemove} className="min-h-11"><Trash2 />{t('إزالة نهائيًا', 'Remove permanently')}</Button></div>
      </DialogContent>
    </Dialog>
  </main>;
}
