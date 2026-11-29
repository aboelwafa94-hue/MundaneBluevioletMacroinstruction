import { useEffect, useState } from 'react';
import { Database, HardDrive, Monitor, ShieldCheck, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Switch } from '@/components/ui/switch';
import { clearAllData, formatBytes, requestPersistence, storageEstimate, type PaperStyle } from '@/lib/db';
import { L, useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { ShortcutSettingsPanel } from '@/components/shortcut-settings';

export const dialogRtl = 'border-border bg-card text-card-foreground [&>button]:left-4 [&>button]:right-auto';
const inputCls = 'w-full h-11 rounded-lg bg-background border border-input px-3 outline-none focus:border-ring focus:ring-2 focus:ring-ring/30 transition-shadow';
const btnPrimary = 'h-10 px-4 rounded-lg bg-primary text-primary-foreground font-medium hover:brightness-95 disabled:opacity-50 transition-colors';
const btnGhost = 'h-10 px-4 rounded-lg bg-secondary hover:bg-secondary/75 transition-colors';

export function NameDialog({ open, onOpenChange, title, label, initial, confirmLabel, onSubmit }: {
  open: boolean; onOpenChange: (v: boolean) => void; title: string; label: string; initial: string; confirmLabel: string; onSubmit: (name: string) => Promise<void> | void;
}) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setValue(initial); setErr(null); } }, [open, initial]);
  const { t } = useSettings();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className={dialogRtl}>
        <DialogHeader className="text-start"><DialogTitle className="font-display text-xl">{title}</DialogTitle></DialogHeader>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const v = value.trim();
            if (!v) { setErr(t('الاسم مطلوب', 'Name is required')); return; }
            setBusy(true);
            try { await onSubmit(v); onOpenChange(false); } catch (ex) { setErr((ex as Error).message); } finally { setBusy(false); }
          }}
          className="space-y-4"
        >
          <label className="block space-y-1.5">
            <span className="text-sm text-muted-foreground">{label}</span>
            <input data-testid="input-name" autoFocus value={value} maxLength={120} onChange={(e) => setValue(e.target.value)} className={inputCls} />
          </label>
          {err && <p className="text-sm text-destructive">{err}</p>}
          <DialogFooter className="gap-2 sm:justify-start">
            <button data-testid="button-confirm-name" type="submit" disabled={busy} className={btnPrimary}>{confirmLabel}</button>
            <button type="button" onClick={() => onOpenChange(false)} className={btnGhost}>{t('إلغاء', 'Cancel')}</button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const PAPERS: Array<{ id: PaperStyle; ar: string; en: string }> = [
  { id: 'grid', ar: 'مربعات', en: 'Grid' },
  { id: 'lined', ar: 'مسطّر', en: 'Lined' },
  { id: 'plain', ar: 'سادة', en: 'Plain' },
];

export function NewNoteDialog({ open, onOpenChange, onCreate }: { open: boolean; onOpenChange: (v: boolean) => void; onCreate: (title: string, paper: PaperStyle) => Promise<void> }) {
  const { t } = useSettings();
  const [title, setTitle] = useState('');
  const [paper, setPaper] = useState<PaperStyle>('grid');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setTitle(''); setErr(null); } }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className={dialogRtl}>
        <DialogHeader className="text-start">
          <DialogTitle className="font-display text-xl">{t('دفتر ملاحظات جديد', 'New note')}</DialogTitle>
          <DialogDescription>{t('صفحات فارغة للحل والكتابة. يمكنك إضافة صفحات لاحقاً.', 'Blank pages for working out problems.')}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try { await onCreate(title.trim() || t('ملاحظة بدون عنوان', 'Untitled note'), paper); onOpenChange(false); }
            catch (ex) { setErr((ex as Error).message); }
            finally { setBusy(false); }
          }}
        >
          <label className="block space-y-1.5">
            <span className="text-sm text-muted-foreground">{t('العنوان', 'Title')}</span>
            <input data-testid="input-note-title" autoFocus value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={t('مثال: تمارين التفاضل — الوحدة الثالثة', 'e.g. Calculus exercises')} className={inputCls} />
          </label>
          <div className="space-y-2">
            <span className="text-sm text-muted-foreground">{t('نوع الورق', 'Paper')}</span>
            <div className="grid grid-cols-3 gap-3">
              {PAPERS.map((p) => (
                <button key={p.id} type="button" data-testid={`paper-${p.id}`} onClick={() => setPaper(p.id)}
                  className={cn('rounded-lg p-2 border transition-all text-sm', paper === p.id ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.10)]' : 'border-border hover:border-input')}>
                  <div className={cn('h-16 rounded-sm mb-2', `paper-${p.id}`)} style={{ ['--rule' as string]: '10px' }} />
                  <L ar={p.ar} en={p.en} />
                </button>
              ))}
            </div>
          </div>
          {err && <p className="text-sm text-destructive">{err}</p>}
          <DialogFooter className="gap-2 sm:justify-start">
            <button data-testid="button-create-note" type="submit" disabled={busy} className={btnPrimary}>{t('إنشاء وفتح', 'Create & open')}</button>
            <button type="button" onClick={() => onOpenChange(false)} className={btnGhost}>{t('إلغاء', 'Cancel')}</button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm }: {
  open: boolean; onOpenChange: (v: boolean) => void; title: string; description: string; confirmLabel: string; onConfirm: () => void;
}) {
  const { t } = useSettings();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent dir="rtl" className={dialogRtl}>
        <AlertDialogHeader className="text-start">
          <AlertDialogTitle className="font-display text-xl">{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:justify-start">
          <AlertDialogAction data-testid="button-confirm" onClick={onConfirm} className="bg-destructive text-destructive-foreground hover:bg-[hsl(5_64%_46%)]">{confirmLabel}</AlertDialogAction>
          <AlertDialogCancel className="bg-secondary border-0">{t('إلغاء', 'Cancel')}</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}


export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { english, setEnglish, boardBackground, boardCustomColor, setBoardBackground, setValue, t } = useSettings();
  const { toast } = useToast();
  const [est, setEst] = useState<Awaited<ReturnType<typeof storageEstimate>>>(null);
  const [confirm, setConfirm] = useState(false);
  const refresh = () => storageEstimate().then(setEst).catch(() => setEst(null));
  useEffect(() => { if (open) refresh(); }, [open]);
  const pct = est && est.quota ? Math.min(100, (est.usage / est.quota) * 100) : 0;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent dir="rtl" className={cn(dialogRtl, 'max-w-2xl max-h-[88dvh] overflow-y-auto')}>
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-2xl">{t('الإعدادات', 'Settings')}</DialogTitle>
            <DialogDescription>{t('كل شيء هنا يخص هذا الجهاز وحده.', 'Everything here belongs to this device only.')}</DialogDescription>
          </DialogHeader>

          <section className="rounded-xl border border-border p-4 flex items-center gap-4">
            <div className="flex-1">
              <h3 className="font-semibold">{t('تسميات إنجليزية مساعدة', 'English helper labels')}</h3>
              <p className="text-sm text-muted-foreground">{t('تبقى الواجهة عربية، مع سطر إنجليزي صغير تحت العناوين والأزرار.', 'Arabic stays primary; English appears as a secondary line.')}</p>
            </div>
            <Switch data-testid="switch-english" checked={english} onCheckedChange={setEnglish} dir="ltr" />
          </section>

          <section className="rounded-xl border border-border p-4 space-y-3">
            <div>
              <h3 className="font-semibold">{t('خلفية السبورة', 'Whiteboard background')}</h3>
              <p className="text-sm text-muted-foreground">{t('اختار خلفية بيضاء أو سوداء أو لونًا مخصصًا؛ يتغير لون السبورة فقط.', 'Choose white, black, or a custom background; only the whiteboard changes.')}</p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {(['light', 'dark', 'custom'] as const).map((choice) => (
                <button key={choice} type="button" data-testid={`setting-board-background-${choice}`} aria-pressed={boardBackground === choice}
                  onClick={() => setBoardBackground(choice)}
                  className={cn('flex items-center gap-3 rounded-xl border p-3 text-start transition-colors', boardBackground === choice ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.10)]' : 'border-border hover:bg-secondary/70')}>
                  <span className="grid size-12 shrink-0 place-items-center rounded-lg border border-border/70"
                    style={{ background: choice === 'light' ? '#fffdf8' : choice === 'dark' ? '#111820' : boardCustomColor }}>
                    <span className="h-5 w-7 rounded-sm border" style={{ borderColor: choice === 'dark' ? '#526173' : '#cbd5e1', background: choice === 'dark' ? '#1e293b' : '#f8fafc' }} />
                  </span>
                  <span className="font-medium">{choice === 'light' ? t('بيضاء', 'White') : choice === 'dark' ? t('سوداء', 'Black') : t('مخصصة', 'Custom')}</span>
                </button>
              ))}
            </div>
            {boardBackground === 'custom' && (
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>{t('لون الخلفية المخصص', 'Custom background color')}</span>
                <input data-testid="dialog-board-custom-color" type="color" value={boardCustomColor}
                  onChange={(event) => setValue('boardCustomColor', event.currentTarget.value)}
                  aria-label={t('لون خلفية السبورة المخصص', 'Custom whiteboard background')} className="size-10 cursor-pointer rounded-md border border-border bg-transparent p-1" />
              </label>
            )}
          </section>

          <section className="rounded-xl border border-border p-4 space-y-3">
            <h3 className="font-semibold flex items-center gap-2"><Database className="size-4 text-[hsl(var(--gold))]" />{t('أين تُحفظ بياناتك؟', 'Where is your data?')}</h3>
            <ul className="text-sm text-muted-foreground space-y-1.5 list-disc ps-5 leading-relaxed">
              <li>{t('ملفات PDF والملاحظات والتعليقات تُحفظ في قاعدة IndexedDB داخل هذا المتصفح على هذا الجهاز.', 'PDFs, notes and marks live in this browser’s IndexedDB on this device.')}</li>
              <li>{t('لا يتم رفع أي ملف ولا توجد حسابات ولا تحليلات ولا خوادم. التطبيق لا يرسل بياناتك لأي جهة.', 'Nothing is uploaded. No accounts, analytics or servers.')}</li>
              <li>{t('مسح بيانات المتصفح أو استخدام نافذة خاصة سيحذف المكتبة. احتفظ بنسخ من ملفاتك الأصلية.', 'Clearing browser data or private windows will erase the library. Keep your original files.')}</li>
              <li>{t('المكتبة لا تتزامن بين الأجهزة أو المتصفحات المختلفة.', 'The library does not sync between devices or browsers.')}</li>
            </ul>
            <div className="rounded-lg bg-background/60 p-3 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5"><HardDrive className="size-4" />{t('المساحة المستخدمة', 'Storage used')}</span>
                <span data-testid="text-storage-usage" className="font-mono-num text-xs" dir="ltr">{est ? `${formatBytes(est.usage)} / ${formatBytes(est.quota)}` : t('غير متاح', 'Unavailable')}</span>
              </div>
              <div className="h-1.5 rounded-full bg-secondary overflow-hidden"><div className="h-full bg-primary origin-right transition-transform duration-500" style={{ transform: `scaleX(${Math.max(pct / 100, 0.01)})` }} /></div>
              <div className="flex items-center justify-between gap-3 text-sm pt-1">
                <span className="flex items-center gap-1.5 text-muted-foreground"><ShieldCheck className="size-4" />{est?.persisted ? t('التخزين الدائم مفعّل: لن يحذفه المتصفح تلقائياً', 'Persistent storage granted') : t('التخزين غير دائم: قد يحذفه المتصفح عند امتلاء القرص', 'Storage is best-effort')}</span>
                {!est?.persisted && (
                  <button data-testid="button-persist" onClick={async () => { const ok = await requestPersistence(); toast({ title: ok ? t('تم تفعيل التخزين الدائم', 'Persistence granted') : t('رفض المتصفح الطلب', 'Browser declined'), description: ok ? undefined : t('قد يقبل المتصفح لاحقاً بعد استخدام التطبيق أكثر.', 'Browsers may grant it after more use.') }); refresh(); }} className="shrink-0 h-8 px-3 rounded-md bg-secondary text-xs hover:bg-secondary/75">{t('طلب تخزين دائم', 'Request')}</button>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[hsl(41_40%_30%)] bg-[hsl(41_40%_10%/0.5)] p-4 space-y-2">
            <h3 className="font-semibold flex items-center gap-2"><Monitor className="size-4 text-[hsl(var(--gold))]" />{t('حالة هذا الإصدار', 'About this build')}</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t('هذه نسخة ويب تجريبية تعمل داخل المتصفح. ليست تطبيق Windows (EXE) مثبتاً، ولم تُجهَّز بعد للعمل كتطبيق مثبت دون اتصال. الشيفرة منظمة لتغليفها لاحقاً عبر Tauri كتطبيق سطح مكتب.',
                'Browser prototype. Not an installed Windows EXE and not an installed offline app yet. Structured for a future Tauri desktop wrapper.')}</p>
            <p className="text-xs text-muted-foreground">{t('كل الخطوط ومكتبة PDF.js ومحركها مضمّنة داخل التطبيق ولا تُحمَّل من الإنترنت.', 'Fonts, PDF.js and its worker are bundled locally.')}</p>
          </section>

          <ShortcutSettingsPanel />

          <section className="rounded-xl border border-[hsl(5_50%_30%)] p-4 flex items-center gap-4">
            <div className="flex-1">
              <h3 className="font-semibold text-[hsl(5_70%_72%)]">{t('حذف كل البيانات المحلية', 'Erase all local data')}</h3>
              <p className="text-sm text-muted-foreground">{t('يحذف كل الملفات والملاحظات والمجلدات والتعليقات من هذا المتصفح نهائياً.', 'Permanently removes every file, note, folder and mark.')}</p>
            </div>
            <button data-testid="button-clear-all" onClick={() => setConfirm(true)} className="h-9 px-3 rounded-lg bg-destructive text-destructive-foreground text-sm flex items-center gap-1.5"><Trash2 className="size-4" />{t('حذف الكل', 'Erase')}</button>
          </section>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('حذف كل البيانات؟', 'Erase everything?')}
        description={t('لا يمكن التراجع عن هذا، وتُفرّغ سلة المحذوفات أيضًا. لن تتأثر ملفاتك الأصلية الموجودة خارج التطبيق.', 'This cannot be undone, and the trash is emptied too. Your original files outside the app are untouched.')}
        confirmLabel={t('نعم، احذف الكل', 'Yes, erase')}
        onConfirm={async () => {
          try { await clearAllData(); toast({ title: t('تم حذف البيانات المحلية', 'Local data erased') }); refresh(); }
          catch (e) { toast({ title: t('تعذر الحذف', 'Could not erase'), description: (e as Error).message, variant: 'destructive' }); }
        }}
      />
    </>
  );
}
