import { useRef, useState } from 'react';
import { FileText, FolderOpen, ImagePlus, Loader2, PenLine, Presentation } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { NewNoteDialog } from '@/components/dialogs';
import { useSettings } from '@/lib/settings';
import { useToast } from '@/hooks/use-toast';
import type { DocMeta } from '@/lib/db';
import { createNoteDocument, importDocumentFromDevice, importImageFromDevice } from '@/lib/workspace-import';

/**
 * The "+" chooser at the end of the workspace tabs: new note, open from the library, or add a file from the device.
 * Every path ends in onOpenDocument(doc) so the workspace can open it as a new tab.
 */
export function WorkspaceAddChooser({ open, onOpenChange, onOpenFromLibrary, onOpenDocument }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenFromLibrary: () => void;
  onOpenDocument: (doc: DocMeta) => void | Promise<void>;
}) {
  const { t } = useSettings();
  const { toast } = useToast();
  const pdfRef = useRef<HTMLInputElement>(null);
  const pptxRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (task: () => Promise<DocMeta>) => {
    setBusy(true);
    try {
      const doc = await task();
      onOpenChange(false);
      await onOpenDocument(doc);
    } catch (error) {
      toast({ title: t('تعذر إضافة الملف', 'Could not add the file'), description: (error as Error).message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };
  const fromInput = (importer: (file: File, tr: typeof t) => Promise<DocMeta>) => (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void run(() => importer(file, t));
  };
  const row = 'flex min-h-12 w-full touch-manipulation items-center gap-3 rounded-lg border border-border/60 px-3 text-start text-sm transition-colors hover:bg-secondary disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))]';

  return <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="workspace-add-chooser" className="theme-chrome w-[min(24rem,calc(100vw-2rem))] border-border bg-[hsl(220_38%_10%)] text-foreground">
        <DialogHeader><DialogTitle>{t('ملف جديد', 'New file')}</DialogTitle></DialogHeader>
        <div className="grid gap-1.5">
          <button type="button" data-testid="workspace-add-new-note" disabled={busy} className={row}
            onClick={() => { onOpenChange(false); setNoteOpen(true); }}>
            <PenLine className="size-4 shrink-0 text-[hsl(var(--petrol))]" /><span>{t('ملاحظة جديدة', 'New note')}</span>
          </button>
          <button type="button" data-testid="workspace-add-from-library" disabled={busy} className={row}
            onClick={() => { onOpenChange(false); onOpenFromLibrary(); }}>
            <FolderOpen className="size-4 shrink-0 text-[hsl(var(--petrol))]" /><span>{t('فتح من المكتبة', 'Open from library')}</span>
          </button>
          <button type="button" data-testid="workspace-add-pdf" disabled={busy} className={row} onClick={() => pdfRef.current?.click()}>
            <FileText className="size-4 shrink-0 text-[hsl(var(--petrol))]" /><span>{t('استيراد PDF من الجهاز', 'Import PDF from device')}</span>
          </button>
          <button type="button" data-testid="workspace-add-pptx" disabled={busy} className={row} onClick={() => pptxRef.current?.click()}>
            <Presentation className="size-4 shrink-0 text-[hsl(var(--petrol))]" /><span>{t('استيراد PPTX من الجهاز', 'Import PPTX from device')}</span>
          </button>
          <button type="button" data-testid="workspace-add-image" disabled={busy} className={row} onClick={() => imageRef.current?.click()}>
            <ImagePlus className="size-4 shrink-0 text-[hsl(var(--petrol))]" /><span>{t('استيراد صورة', 'Import image')}</span>
          </button>
          {busy && <p className="flex items-center justify-center gap-2 py-1 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" />{t('جارٍ الإضافة…', 'Adding…')}</p>}
        </div>
        <input ref={pdfRef} data-testid="workspace-add-input-pdf" type="file" accept="application/pdf,.pdf" className="hidden" onChange={fromInput(importDocumentFromDevice)} />
        <input ref={pptxRef} data-testid="workspace-add-input-pptx" type="file" accept="application/vnd.openxmlformats-officedocument.presentationml.presentation,.pptx" className="hidden" onChange={fromInput(importDocumentFromDevice)} />
        <input ref={imageRef} data-testid="workspace-add-input-image" type="file" accept="image/*" className="hidden" onChange={fromInput(importImageFromDevice)} />
      </DialogContent>
    </Dialog>
    <NewNoteDialog open={noteOpen} onOpenChange={setNoteOpen}
      onCreate={async (title, paper) => { const doc = await createNoteDocument(title, paper); setNoteOpen(false); await onOpenDocument(doc); }} />
  </>;
}
