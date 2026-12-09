import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cleanModelName, inspectModelBytes, ModelRejectedError, type ModelInspection } from '@/lib/model-library/gltf-validate';
import { importModel } from '@/lib/model-library/model-store';
import { MODEL_CATEGORIES, type ModelCategoryId, type ModelRecord } from '@/lib/model-library/model-types';
import { rejectionMessage } from '@/lib/model-library/import-files';

export type PreparedModel = { fileName: string; bytes: Uint8Array; source?: string };

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * The permission step: nothing is stored until the user presses import here.
 * The file is validated first, so a corrupt or unsupported file shows its reason and cannot be saved.
 */
export function ModelImportDialog({ prepared, onClose, onImported }: { prepared: PreparedModel | null; onClose: () => void; onImported: (record: ModelRecord) => void }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ModelCategoryId>('biology');
  const [source, setSource] = useState('');
  const [license, setLicense] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inspection = useMemo<{ ok: true; value: ModelInspection } | { ok: false; message: string } | null>(() => {
    if (!prepared) return null;
    try {
      return { ok: true, value: inspectModelBytes(prepared.bytes, prepared.fileName) };
    } catch (failure) {
      return { ok: false, message: rejectionMessage(failure) };
    }
  }, [prepared]);

  useEffect(() => {
    if (!prepared) return;
    setName(cleanModelName(prepared.fileName));
    setSource(prepared.source ?? '');
    setLicense('');
    setCategory('biology');
    setError(null);
    setBusy(false);
  }, [prepared]);

  const confirm = async () => {
    if (!prepared || !inspection?.ok) return;
    setBusy(true);
    setError(null);
    try {
      const record = await importModel({ fileName: prepared.fileName, bytes: prepared.bytes, name, category, source, license });
      onImported(record);
    } catch (failure) {
      setError(failure instanceof ModelRejectedError ? failure.message : 'تعذر حفظ المجسم على الجهاز');
      setBusy(false);
    }
  };

  const fieldClass = 'h-9 w-full rounded-md border border-border bg-card px-2 text-sm outline-none focus:ring-2 focus:ring-primary';
  return (
    <Dialog open={!!prepared} onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent dir="rtl" className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-md overflow-y-auto overflow-x-hidden" data-testid="dialog-model-import">
        <DialogHeader>
          <DialogTitle>استيراد مجسم ثلاثي الأبعاد</DialogTitle>
          <DialogDescription>مش هيتحفظ حاجة على الجهاز غير لما تضغط استيراد.</DialogDescription>
        </DialogHeader>
        {inspection && !inspection.ok ? (
          <div role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{inspection.message}</div>
        ) : inspection ? (
          <div className="space-y-3 text-sm">
            <div className="rounded-md border border-border bg-muted/40 p-2 text-xs leading-6" dir="rtl">
              <div><b dir="ltr">{prepared?.fileName}</b> · {formatBytes(inspection.value.byteSize)} · {inspection.value.format.toUpperCase()}</div>
              <div>{inspection.value.triangles.toLocaleString('ar-EG')} مثلث · {inspection.value.textureCount} خامة · {inspection.value.partNames.length} جزء مسمى</div>
              {inspection.value.heavy && <div className="text-amber-500">المجسم ثقيل، ممكن يتحرك ببطء على الأجهزة الضعيفة.</div>}
            </div>
            <label className="block"><span className="mb-1 block text-xs">الاسم</span><input className={fieldClass} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
            <label className="block"><span className="mb-1 block text-xs">التصنيف</span>
              <select className={fieldClass} value={category} onChange={(e) => setCategory(e.target.value as ModelCategoryId)}>
                {MODEL_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <label className="block"><span className="mb-1 block text-xs">المصدر</span><input className={fieldClass} dir="ltr" value={source} maxLength={300} placeholder="مثال: NIH 3D أو اسم الموقع" onChange={(e) => setSource(e.target.value)} /></label>
            <label className="block"><span className="mb-1 block text-xs">الترخيص (مهم قبل استخدامه تجاريًا)</span><input className={fieldClass} dir="ltr" value={license} maxLength={300} placeholder="مثال: CC0 أو CC BY 4.0" onChange={(e) => setLicense(e.target.value)} /></label>
            {error && <div role="alert" className="text-xs text-destructive">{error}</div>}
          </div>
        ) : null}
        <div className="flex justify-start gap-2 pt-2">
          {inspection?.ok && <Button data-testid="button-confirm-model-import" disabled={busy || !name.trim()} onClick={() => void confirm()}>{busy && <Loader2 className="animate-spin" />}استيراد</Button>}
          <Button variant="outline" disabled={busy} onClick={onClose}>{inspection?.ok ? 'إلغاء' : 'إغلاق'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
