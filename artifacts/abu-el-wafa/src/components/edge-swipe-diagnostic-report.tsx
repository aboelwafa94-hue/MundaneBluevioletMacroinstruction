import { useEffect, useState } from 'react';
import {
  clearEdgeSwipeDiagnostic, EDGE_SWIPE_DIAGNOSTIC_EVENT, readEdgeSwipeDiagnostic,
  type EdgeSwipeDiagnostic, type EdgeSwipeDiagnosticOutcome,
} from '@/lib/edge-swipe-diagnostics';

const outcomeLabels: Record<EdgeSwipeDiagnosticOutcome, string> = {
  'outside-zone': 'اللمس بدأ خارج الشريط الفعلي.',
  'overlay-blocked': 'بدأ داخل الشريط، لكن عنصرًا أعلى منه استقبل اللمس.',
  'handler-not-started': 'وصل اللمس إلى الشريط، لكن معالج السحب لم يبدأ.',
  'pointer-cancelled': 'النظام ألغى الإيماءة قبل اكتمالها.',
  'wrong-direction': 'الحركة لم تكن للداخل.',
  'too-short': 'مسافة السحب أقل من المطلوب.',
  diagonal: 'السحب كان مائلًا أكثر من الحد المسموح.',
  'condition-met-not-dispatched': 'تحقق شرط الحركة لكن الإجراء لم يُرسل.',
  'action-dispatched': 'تحقق شرط السحب وأُرسل الإجراء.',
};

function targetLabel(target: string) {
  if (!target) return 'غير معروف';
  if (target.startsWith('testid:')) return target.slice('testid:'.length);
  return target;
}

export function EdgeSwipeDiagnosticReport() {
  const [report, setReport] = useState<EdgeSwipeDiagnostic | null>(() => readEdgeSwipeDiagnostic());

  useEffect(() => {
    const refresh = () => setReport(readEdgeSwipeDiagnostic());
    window.addEventListener(EDGE_SWIPE_DIAGNOSTIC_EVENT, refresh);
    return () => window.removeEventListener(EDGE_SWIPE_DIAGNOSTIC_EVENT, refresh);
  }, []);

  return (
    <section data-testid="edge-swipe-diagnostic-report" className="space-y-2 rounded-lg border border-border bg-background/50 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">تشخيص مؤقت لآخر سحبة حافة</p>
        {report && (
          <button type="button" data-testid="button-clear-edge-swipe-diagnostic"
            onClick={() => { clearEdgeSwipeDiagnostic(); setReport(null); }}
            className="rounded-md border border-border px-2 py-1 text-muted-foreground hover:bg-secondary">
            مسح السجل
          </button>
        )}
      </div>
      {!report ? (
        <p className="text-muted-foreground">لا يوجد سجل بعد. ارجع إلى قارئ PDF وجرّب السحب بإصبعك مرة واحدة.</p>
      ) : (
        <>
          <p data-testid="text-edge-swipe-outcome" className="font-medium">{outcomeLabels[report.outcome]}</p>
          <div className="grid gap-x-4 gap-y-1 text-muted-foreground sm:grid-cols-2">
            <p>الجهة: {report.side === 'left' ? 'اليسار' : 'اليمين'} · الإدخال: {report.pointerType === 'touch' ? 'لمس' : report.pointerType}</p>
            <p>منطقة البداية: {report.inConfiguredZone ? 'داخل الشريط' : 'خارج الشريط'}</p>
            <p className="break-all">العنصر الذي استقبل اللمس: {targetLabel(report.target)}</p>
            <p>بدأ معالج الشريط: {report.zoneHandlerStarted ? 'نعم' : 'لا'}</p>
            <p>بُعد البداية عن حافة الشاشة: {report.distanceFromScreenEdge}px</p>
            <p dir="ltr">start=({report.startX}, {report.startY}) · dx={report.dx} · dy={report.dy}</p>
            <p dir="ltr">أقصى حركة للداخل={report.maxInwardDistance}px · المطلوب={report.triggerDistance}px</p>
            <p>الإجراء: {report.action} · وصل الإجراء: {report.actionDispatched ? 'نعم' : 'لا'}</p>
            <p>{new Date(report.capturedAt).toLocaleTimeString('ar-EG')}</p>
          </div>
          <p className="text-[11px] text-muted-foreground">هذا سجل آخر محاولة قرب الحافة في الجلسة الحالية؛ لا يسجل صفحات PDF أو محتواها.</p>
        </>
      )}
    </section>
  );
}
