import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { AlertTriangle, Clock3, FileText, FolderOpen, HardDrive, Pencil, Presentation, Save, Trash2 } from 'lucide-react';
import { ConfirmDialog, NameDialog } from '@/components/dialogs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getBlob, type DocMeta } from '@/lib/db';
import { useSettings } from '@/lib/settings';
import { useToast } from '@/hooks/use-toast';
import { useWorkspaceSnapshotSession } from '@/lib/workspace-snapshot-session';
import {
  captureWorkspaceSnapshot, deleteManualWorkspaceSnapshot, listManualWorkspaceSnapshots,
  renameManualWorkspaceSnapshot, restoreWorkspaceSnapshot,
  saveManualWorkspaceSnapshot, updateManualWorkspaceSnapshot,
  type WorkspaceSnapshot, type WorkspaceSnapshotDocument,
} from '@/lib/workspace-snapshots';

type Props = {
  active: boolean;
  ready: boolean;
  documents: DocMeta[];
  onImportReplacement: (file: File) => Promise<DocMeta | null>;
};

type RestoreSource = 'manual' | 'startup' | 'deferred';
type RestoreDraft = {
  snapshot: WorkspaceSnapshot;
  source: RestoreSource;
  availableIds: Set<string>;
  missing: WorkspaceSnapshotDocument[];
  replacements: Record<string, string>;
};

const actionClass = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-xs transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50';

export function WorkspaceSnapshotsView({ active, ready, documents, onImportReplacement }: Props) {
  const { t } = useSettings();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const session = useWorkspaceSnapshotSession();
  const [manualSnapshots, setManualSnapshots] = useState<WorkspaceSnapshot[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [saveNameOpen, setSaveNameOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<WorkspaceSnapshot | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceSnapshot | null>(null);
  const [updateTarget, setUpdateTarget] = useState<WorkspaceSnapshot | null>(null);
  const [restoreDraft, setRestoreDraft] = useState<RestoreDraft | null>(null);
  const [checking, setChecking] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const replacementTarget = useRef<string | null>(null);
  const replacementFileRef = useRef<HTMLInputElement>(null);
  const [importingFor, setImportingFor] = useState<string | null>(null);
  const [currentSnapshot, setCurrentSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const docById = useMemo(() => new Map(documents.map((document) => [document.id, document])), [documents]);

  const reloadManual = () => {
    try {
      setManualSnapshots(listManualWorkspaceSnapshots());
      setStorageError(null);
    } catch (error) {
      setStorageError((error as Error).message || 'تعذر قراءة مساحات العمل.');
    }
  };

  useEffect(() => { reloadManual(); }, []);

  const inspectAvailable = async (refs: WorkspaceSnapshotDocument[]) => {
    const available = new Set<string>();
    for (const reference of refs) {
      const doc = docById.get(reference.id);
      if (!doc) continue;
      if (doc.kind === 'note') {
        available.add(doc.id);
        continue;
      }
      if (await getBlob(doc.id)) available.add(doc.id);
    }
    return available;
  };

  const navigateToRestored = (snapshot: WorkspaceSnapshot, source: RestoreSource) => {
    if (source === 'startup') session.finishStartupRestore(snapshot);
    if (source === 'deferred') session.restoreDeferredSession(snapshot);
    navigate(`/document/${encodeURIComponent(snapshot.layout.primaryId)}`);
  };

  const performRestore = async (draft: RestoreDraft, persistReplacements = false, useReplacements = true) => {
    setRestoreError(null);
    setChecking(true);
    try {
      const selectedReplacementIds = useReplacements ? Object.values(draft.replacements) : [];
      const selectedRefs = selectedReplacementIds.flatMap((id) => {
        const doc = docById.get(id);
        return doc ? [{ id: doc.id, title: doc.title, kind: doc.kind }] : [];
      });
      const verifiedReplacementIds = await inspectAvailable(selectedRefs);
      if (selectedReplacementIds.some((id) => !verifiedReplacementIds.has(id))) {
        throw new Error('أحد الملفات البديلة غير متاح محليًا. اختر ملفًا موجودًا أو استورده من الجهاز.');
      }
      const allowed = new Set(draft.availableIds);
      for (const id of verifiedReplacementIds) allowed.add(id);
      const replacements = useReplacements ? draft.replacements : {};
      const restored = restoreWorkspaceSnapshot(draft.snapshot, {
        availableDocumentIds: allowed,
        replacements,
        documents,
      });
      if (persistReplacements && Object.keys(replacements).length) {
        try {
          updateManualWorkspaceSnapshot(draft.snapshot.id, {
            ...restored.snapshot,
            id: draft.snapshot.id,
            name: draft.snapshot.name,
            createdAt: draft.snapshot.createdAt,
            updatedAt: Date.now(),
          });
          reloadManual();
        } catch (error) {
          toast({
            title: t('تم فتح مساحة العمل، لكن لم يُحفظ الاستبدال', 'Workspace opened, but replacement was not saved'),
            description: (error as Error).message,
            variant: 'destructive',
          });
        }
      }
      if (draft.source !== 'manual') navigateToRestored(restored.snapshot, draft.source);
      else navigate(`/document/${encodeURIComponent(restored.primaryId)}`);
      setRestoreDraft(null);
    } catch (error) {
      setRestoreError((error as Error).message || 'تعذرت استعادة مساحة العمل.');
    } finally {
      setChecking(false);
    }
  };

  const beginRestore = async (snapshot: WorkspaceSnapshot, source: RestoreSource) => {
    setChecking(true);
    setRestoreError(null);
    try {
      const availableIds = await inspectAvailable(snapshot.documents);
      const missing = snapshot.documents.filter((reference) => !availableIds.has(reference.id));
      const draft: RestoreDraft = { snapshot, source, availableIds, missing, replacements: {} };
      if (missing.length) setRestoreDraft(draft);
      else await performRestore(draft, false, false);
    } catch (error) {
      setRestoreError((error as Error).message || 'تعذر التحقق من الملفات المحلية.');
    } finally {
      setChecking(false);
    }
  };

  const captureCurrent = (name: string, id: string) => {
    const snapshot = captureWorkspaceSnapshot(documents, name, id);
    if (!snapshot) throw new Error('لا توجد مساحة عمل مفتوحة لحفظها.');
    return snapshot;
  };

  const saveCurrent = (name: string) => {
    const snapshot = captureCurrent(name, `workspace-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    saveManualWorkspaceSnapshot(snapshot);
    reloadManual();
    toast({ title: t('تم حفظ مساحة العمل', 'Workspace saved'), description: name });
  };

  const renameSnapshot = (name: string) => {
    if (!renameTarget) return;
    renameManualWorkspaceSnapshot(renameTarget.id, name);
    reloadManual();
    setRenameTarget(null);
  };

  const removeSnapshot = () => {
    if (!deleteTarget) return;
    try {
      deleteManualWorkspaceSnapshot(deleteTarget.id);
      reloadManual();
      setDeleteTarget(null);
    } catch (error) {
      setStorageError((error as Error).message || 'تعذر حذف مساحة العمل.');
    }
  };

  const updateSnapshot = () => {
    if (!updateTarget) return;
    try {
      const snapshot = captureCurrent(updateTarget.name, updateTarget.id);
      updateManualWorkspaceSnapshot(updateTarget.id, snapshot);
      reloadManual();
      setUpdateTarget(null);
      toast({ title: t('تم تحديث مساحة العمل يدويًا', 'Workspace updated'), description: updateTarget.name });
    } catch (error) {
      setStorageError((error as Error).message || 'تعذر تحديث مساحة العمل.');
      setUpdateTarget(null);
    }
  };

  const chooseReplacementFile = async (file: File, oldDocumentId: string) => {
    setImportingFor(oldDocumentId);
    setRestoreError(null);
    try {
      const imported = await onImportReplacement(file);
      if (!imported) return;
      setRestoreDraft((current) => current
        ? { ...current, replacements: { ...current.replacements, [oldDocumentId]: imported.id } }
        : current);
    } catch (error) {
      setRestoreError((error as Error).message || 'تعذر استيراد الملف البديل.');
    } finally {
      setImportingFor(null);
    }
  };

  const selectReplacement = (oldId: string, newId: string) => {
    setRestoreDraft((current) => {
      if (!current) return current;
      const replacements = { ...current.replacements };
      if (newId) replacements[oldId] = newId;
      else delete replacements[oldId];
      return { ...current, replacements };
    });
  };

  const allMissingHaveReplacements = Boolean(restoreDraft?.missing.length)
    && restoreDraft!.missing.every((reference) => Boolean(restoreDraft!.replacements[reference.id]));
  const startupDialogOpen = Boolean(session.startupSnapshot && !session.startupPromptHandled && !restoreDraft);
  const deferredSession = session.deferredSnapshot;

  return (
    <>
      {active && (
        <section data-testid="workspace-snapshots-view" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl">{t('مساحات العمل المحفوظة', 'Saved workspaces')}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t('تحفظ ترتيب اللوحات ومواقع القراءة فقط. الملفات والتعليقات تبقى في المكتبة دون نسخ.', 'Saves pane layout and reading positions only. Files and annotations stay in the library without being copied.')}</p>
            </div>
            <button data-testid="button-save-workspace" type="button" disabled={!ready} onClick={() => {
              try {
                setCurrentSnapshot(captureCurrent('', `workspace-${Date.now()}`));
                setSaveNameOpen(true);
                setStorageError(null);
              } catch (error) {
                setStorageError((error as Error).message || 'تعذر قراءة مساحة العمل الحالية.');
              }
            }} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:brightness-95">
              <Save className="size-4" /><span>{t('حفظ مساحة العمل الحالية', 'Save current workspace')}</span>
            </button>
          </div>

          {session.initializationError && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">{session.initializationError}</p>}
          {storageError && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">{storageError}</p>}
          {deferredSession && (
            <article data-testid="card-deferred-workspace-session" className="rounded-xl border border-[hsl(var(--gold)/.45)] bg-[hsl(var(--gold)/.07)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-semibold"><Clock3 className="size-4 text-[hsl(var(--gold))]" />{t('جلسة سابقة مؤجلة', 'Deferred previous session')}</div>
                  <p className="mt-1 truncate text-sm text-muted-foreground">{deferredSession.documents.map((doc) => doc.title).join(' · ')}</p>
                </div>
                <button type="button" data-testid="button-restore-deferred-session" disabled={!ready || checking} onClick={() => void beginRestore(deferredSession, 'deferred')} className={actionClass}>
                  <FolderOpen className="size-4" />{t('استعادة الجلسة', 'Restore session')}
                </button>
              </div>
            </article>
          )}

          {manualSnapshots.length ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {manualSnapshots.map((snapshot) => {
                const previewDocs = snapshot.documents.slice(0, 3).map((reference) => docById.get(reference.id)).filter(Boolean) as DocMeta[];
                const missingCount = snapshot.documents.filter((reference) => !docById.has(reference.id)).length;
                return (
                  <article key={snapshot.id} data-testid={`card-workspace-snapshot-${snapshot.id}`} className="rounded-xl border border-border bg-card p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-14 min-w-14 items-center -space-x-3 space-x-reverse overflow-hidden">
                        {previewDocs.length ? previewDocs.map((doc) => (
                          <span key={doc.id} className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-secondary">
                            {doc.thumbnail ? <img src={doc.thumbnail} alt="" className="h-full w-full object-cover" /> : doc.kind === 'pptx' ? <Presentation className="size-5 text-muted-foreground" /> : <FileText className="size-5 text-muted-foreground" />}
                          </span>
                        )) : <span className="grid size-11 place-items-center rounded-lg bg-secondary"><HardDrive className="size-5 text-muted-foreground" /></span>}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-semibold">{snapshot.name}</h3>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t(`${snapshot.documents.length} ملفات`, `${snapshot.documents.length} files`)}
                          {' · '}{new Date(snapshot.updatedAt).toLocaleDateString()}
                          {missingCount ? <span className="text-destructive">{` · ${t(`${missingCount} مفقود`, `${missingCount} missing`)}`}</span> : null}
                        </p>
                        <p className="mt-1 truncate text-xs text-muted-foreground">{snapshot.documents.map((doc) => doc.title).join(' · ')}</p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button type="button" disabled={!ready || checking} onClick={() => void beginRestore(snapshot, 'manual')} className={actionClass}><FolderOpen className="size-3.5" />{t('استعادة', 'Restore')}</button>
                      <button type="button" onClick={() => setUpdateTarget(snapshot)} className={actionClass}><Save className="size-3.5" />{t('تحديث يدوي', 'Update')}</button>
                      <button type="button" onClick={() => setRenameTarget(snapshot)} className={actionClass}><Pencil className="size-3.5" />{t('إعادة تسمية', 'Rename')}</button>
                      <button type="button" onClick={() => setDeleteTarget(snapshot)} className={actionClass}><Trash2 className="size-3.5" />{t('حذف المساحة', 'Delete')}</button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border px-5 py-12 text-center">
              <HardDrive className="mx-auto size-7 text-muted-foreground" />
              <p className="mt-3 font-medium">{t('لا توجد مساحات عمل محفوظة بعد', 'No saved workspaces yet')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t('افتح مستندًا أو قسّم المساحة، ثم احفظ ترتيبك هنا.', 'Open a document or split the workspace, then save its layout here.')}</p>
            </div>
          )}
        </section>
      )}
      {!active && session.initializationError && <p role="alert" className="fixed bottom-4 start-4 z-50 max-w-md rounded-lg border border-destructive/40 bg-card px-4 py-3 text-sm text-destructive shadow-lg">{session.initializationError}</p>}

      <Dialog open={startupDialogOpen} onOpenChange={(open) => {
        // Esc, the X and a click outside all mean "Not now" so the library is never trapped behind this dialog.
        if (open || checking) return;
        session.deferStartupRestore();
      }}>
        <DialogContent dir="rtl" className="border-border bg-card text-card-foreground [&>button]:left-4 [&>button]:right-auto">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl">{t('استعادة مساحة العمل السابقة؟', 'Restore the previous workspace?')}</DialogTitle>
            <DialogDescription>{session.startupSnapshot?.documents.map((doc) => doc.title).join(' · ')}</DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t('سيُعاد فتح الملفات المحلية بنفس تقسيم اللوحات ومواقع القراءة. لن تُنسخ الملفات أو التعليقات.', 'Reopen local files with the same pane layout and reading positions. Files and annotations are not copied.')}</p>
          <DialogFooter className="gap-2 sm:justify-start">
              <button type="button" data-testid="button-restore-startup-session" disabled={!ready || checking} onClick={() => {
              if (session.startupSnapshot) void beginRestore(session.startupSnapshot, 'startup');
            }} className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">
              {t('استعادة الجلسة', 'Restore session')}
            </button>
            <button type="button" data-testid="button-defer-startup-session" onClick={() => {
              try { session.deferStartupRestore(); }
              catch (error) { setStorageError((error as Error).message || 'تعذر تأجيل الاستعادة.'); }
            }} className="h-10 rounded-lg bg-secondary px-4 text-sm">
              {t('ليس الآن', 'Not now')}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!restoreDraft} onOpenChange={(open) => { if (!open && !checking) { setRestoreDraft(null); setRestoreError(null); } }}>
        <DialogContent dir="rtl" className="max-h-[85dvh] overflow-y-auto border-border bg-card text-card-foreground [&>button]:left-4 [&>button]:right-auto">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl">{t('بعض الملفات غير متاحة محليًا', 'Some files are unavailable locally')}</DialogTitle>
            <DialogDescription>{t('يمكن فتح الملفات المتاحة فقط، أو اختيار بديل. لن يتغير الحفظ اليدوي إلا عند الضغط على زر تأكيد الاستبدال.', 'Open only available files or choose replacements. A saved workspace changes only when you confirm replacement.')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {restoreDraft?.missing.map((reference) => (
              <div key={reference.id} className="rounded-lg border border-border p-3">
                <div className="flex items-center gap-2 text-sm font-medium"><AlertTriangle className="size-4 text-[hsl(var(--gold))]" />{reference.title}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <select aria-label={t(`بديل للملف ${reference.title}`, `Replacement for ${reference.title}`)} value={restoreDraft.replacements[reference.id] ?? ''} onChange={(event) => selectReplacement(reference.id, event.target.value)} className="h-9 min-w-[180px] flex-1 rounded-lg border border-input bg-background px-2 text-xs">
                    <option value="">{t('اختر ملفًا من المكتبة…', 'Choose a library file…')}</option>
                    {documents.map((document) => <option key={document.id} value={document.id}>{document.title}</option>)}
                  </select>
                  <button type="button" className={actionClass} disabled={importingFor === reference.id} onClick={() => {
                    replacementTarget.current = reference.id;
                    replacementFileRef.current?.click();
                  }}>
                    {importingFor === reference.id ? t('جارٍ الاستيراد…', 'Importing…') : t('اختيار ملف من الجهاز', 'Choose a local file')}
                  </button>
                </div>
                {restoreDraft.replacements[reference.id] && <p className="mt-2 text-xs text-muted-foreground">{t('البديل المحدد:', 'Selected replacement:')} {docById.get(restoreDraft.replacements[reference.id])?.title ?? restoreDraft.replacements[reference.id]}</p>}
              </div>
            ))}
          </div>
          <input
            ref={replacementFileRef}
            type="file"
            accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            className="hidden"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              const oldId = replacementTarget.current;
              event.currentTarget.value = '';
              if (file && oldId) void chooseReplacementFile(file, oldId);
            }}
          />
          {restoreError && <p role="alert" className="text-sm text-destructive">{restoreError}</p>}
          <DialogFooter className="flex-wrap gap-2 sm:justify-start">
            <button type="button" disabled={checking || !restoreDraft?.availableIds.size} onClick={() => restoreDraft && void performRestore(restoreDraft, false, false)} className="h-10 rounded-lg bg-secondary px-3 text-xs disabled:opacity-50">
              {t('فتح الملفات المتاحة فقط', 'Open available files only')}
            </button>
            <button type="button" disabled={checking || !allMissingHaveReplacements} onClick={() => restoreDraft && void performRestore(restoreDraft, false, true)} className="h-10 rounded-lg border border-border px-3 text-xs disabled:opacity-50">
              {t('استخدام البدائل هذه المرة', 'Use replacements this time')}
            </button>
            {restoreDraft?.source === 'manual' && <button type="button" disabled={checking || !allMissingHaveReplacements} onClick={() => restoreDraft && void performRestore(restoreDraft, true, true)} className="h-10 rounded-lg bg-primary px-3 text-xs text-primary-foreground disabled:opacity-50">
              {t('تأكيد الاستبدال وحفظه', 'Confirm and save replacements')}
            </button>}
            <button type="button" disabled={checking} onClick={() => setRestoreDraft(null)} className="h-10 rounded-lg px-3 text-xs text-muted-foreground hover:bg-secondary disabled:opacity-50">
              {t('إلغاء', 'Cancel')}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NameDialog open={saveNameOpen} onOpenChange={setSaveNameOpen} title={t('حفظ مساحة العمل', 'Save workspace')} label={t('اسم المساحة', 'Workspace name')} initial={currentSnapshot?.documents.map((doc) => doc.title).join(' + ').slice(0, 100) ?? ''} confirmLabel={t('حفظ', 'Save')} onSubmit={(name) => saveCurrent(name)} />
      <NameDialog open={!!renameTarget} onOpenChange={(open) => !open && setRenameTarget(null)} title={t('إعادة تسمية مساحة العمل', 'Rename workspace')} label={t('اسم المساحة', 'Workspace name')} initial={renameTarget?.name ?? ''} confirmLabel={t('حفظ', 'Save')} onSubmit={renameSnapshot} />
      <ConfirmDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)} title={t('حذف مساحة العمل المحفوظة؟', 'Delete this saved workspace?')} description={t('سيُحذف ترتيب المساحة المحفوظ فقط. لن تُحذف الملفات أو التعليقات أو مواضع القراءة الأصلية.', 'Only this saved layout will be removed. Files, annotations, and original reading positions will remain untouched.')} confirmLabel={t('حذف المساحة', 'Delete workspace')} onConfirm={removeSnapshot} />
      <ConfirmDialog open={!!updateTarget} onOpenChange={(open) => !open && setUpdateTarget(null)} title={t('تحديث المساحة المحفوظة؟', 'Update this saved workspace?')} description={t('سيُستبدل ترتيب هذه المساحة ومواضع القراءة يدويًا بالحالة المفتوحة الآن. لن يتغير شيء قبل تأكيدك.', 'The saved layout and reading positions will be replaced with the current workspace only after you confirm.')} confirmLabel={t('تأكيد التحديث', 'Confirm update')} onConfirm={updateSnapshot} />
    </>
  );
}
