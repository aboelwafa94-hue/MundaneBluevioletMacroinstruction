import { ArrowUpLeft, Star } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useSettings } from '@/lib/settings';
import { AiAssistantSiteIcon } from '@/components/ai-assistant-site-icon';
import { enabledAiAssistantSites, readAiAssistantSettings, type AiAssistantSite } from '@/lib/ai-assistant-sites';

type AiAssistantPickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (site: AiAssistantSite) => void;
  onManage: () => void;
};

export function AiAssistantPicker({ open, onOpenChange, onSelect, onManage }: AiAssistantPickerProps) {
  const { t, language } = useSettings();
  const settings = readAiAssistantSettings();
  const sites = enabledAiAssistantSites(settings);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir={language === 'en' ? 'ltr' : 'rtl'} data-testid="dialog-ai-assistant-picker"
        className="theme-chrome max-h-[min(82dvh,44rem)] w-[min(94vw,27rem)] overflow-y-auto border-border bg-[hsl(220_38%_10%)] p-4 text-foreground sm:p-5">
        <DialogHeader className="text-right">
          <DialogTitle>{t('اختر مساعدًا', 'Choose an assistant')}</DialogTitle>
          <DialogDescription className={language === 'en' ? 'text-left text-muted-foreground' : 'text-right text-muted-foreground'}>
            {t('ستفتح صفحة الموقع داخل التطبيق على Android وWindows، وفي علامة تبويب جديدة على الويب. لن نرسل إليه نصًا تلقائيًا.', 'The site opens in the app on Android and Windows, and in a new browser tab on the web. We will not send text automatically.')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {sites.map((site) => (
            <button key={site.id} type="button" data-testid={`button-open-assistant-${site.id}`}
              onClick={() => { onOpenChange(false); onSelect(site); }}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-border bg-background/50 p-3 text-right transition-colors hover:border-primary/70 hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-foreground">
                <AiAssistantSiteIcon icon={site.icon} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  {site.name}
                  {site.id === settings.defaultSiteId && <span className="inline-flex items-center gap-1 text-[10px] font-normal text-amber-400"><Star className="size-3 fill-current" />{t('الأساسي', 'Default')}</span>}
                </span>
                <span dir="ltr" className="mt-0.5 block truncate text-left text-[11px] text-muted-foreground">{new URL(site.url).hostname}</span>
              </span>
              <ArrowUpLeft className="size-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
          {sites.length === 0 && <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{t('لا توجد مواقع مفعّلة.', 'No enabled sites.')}</p>}
        </div>
        <button type="button" data-testid="button-manage-ai-assistants" onClick={() => { onOpenChange(false); onManage(); }}
          className="min-h-10 rounded-lg border border-border px-3 text-sm hover:bg-secondary">
          {t('إدارة المواقع والمساعد الأساسي', 'Manage sites and default assistant')}
        </button>
      </DialogContent>
    </Dialog>
  );
}
