import { useEffect, useState, type FormEvent } from 'react';
import { Star, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useSettings } from '@/lib/settings';
import { AiAssistantSiteIcon } from '@/components/ai-assistant-site-icon';
import { clearAiAssistantSiteData } from '@/lib/ai-assistant-launcher';
import {
  AI_ASSISTANT_SETTINGS_CHANGED_EVENT,
  AI_ASSISTANT_SITE_LIMIT,
  AI_ASSISTANT_URL_ERROR_TEXT,
  DEFAULT_AI_ASSISTANT_SITES,
  readAiAssistantSettings,
  validateAiAssistantUrl,
  writeAiAssistantSettings,
  type AiAssistantSettings,
  type AiAssistantSite,
  type AiAssistantUrlError,
} from '@/lib/ai-assistant-sites';
import { assistantWebsiteStorageSupported, scientificBrowserPlatform } from '@/lib/staged-downloads';

export function AiAssistantSettingsPanel() {
  const { toast } = useToast();
  const { t } = useSettings();
  const [settings, setSettings] = useState<AiAssistantSettings>(() => readAiAssistantSettings());
  const [siteName, setSiteName] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [siteUrlError, setSiteUrlError] = useState<AiAssistantUrlError | null>(null);
  const [clearConfirmation, setClearConfirmation] = useState(false);
  const [clearing, setClearing] = useState(false);
  const platform = scientificBrowserPlatform();
  const persistentStorageSupported = assistantWebsiteStorageSupported();

  useEffect(() => {
    const refresh = () => setSettings(readAiAssistantSettings());
    window.addEventListener(AI_ASSISTANT_SETTINGS_CHANGED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(AI_ASSISTANT_SETTINGS_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const save = (next: AiAssistantSettings) => {
    try {
      setSettings(writeAiAssistantSettings(next));
      toast({ title: t('حُفظت إعدادات المساعدين على هذا الجهاز', 'Assistant settings saved on this device') });
    } catch {
      toast({ title: t('تعذر حفظ الإعدادات محليًا', 'Could not save settings locally'), variant: 'destructive' });
    }
  };

  const toggleSite = (site: AiAssistantSite) => {
    const enabledCount = settings.sites.filter((item) => item.enabled).length;
    if (site.enabled && enabledCount <= 1) {
      toast({ title: t('اترك مساعدًا واحدًا على الأقل مفعّلًا', 'Keep at least one assistant enabled'), variant: 'destructive' });
      return;
    }
    const enabled = !site.enabled;
    const sites = settings.sites.map((item) => item.id === site.id ? { ...item, enabled } : item);
    const defaultSiteId = !enabled && settings.defaultSiteId === site.id
      ? sites.find((item) => item.enabled)?.id ?? DEFAULT_AI_ASSISTANT_SITES[0].id
      : settings.defaultSiteId;
    save({ sites, defaultSiteId });
  };

  const addSite = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = siteName.trim().slice(0, 40);
    const result = validateAiAssistantUrl(siteUrl);
    if (!name) {
      toast({ title: t('اكتب اسم الموقع أولًا', 'Enter a website name first'), variant: 'destructive' });
      return;
    }
    if (!result.ok) {
      setSiteUrlError(result.error);
      return;
    }
    if (settings.sites.length >= AI_ASSISTANT_SITE_LIMIT) {
      toast({ title: t(`الحد الأقصى ${AI_ASSISTANT_SITE_LIMIT} مواقع`, `Maximum ${AI_ASSISTANT_SITE_LIMIT} sites`), variant: 'destructive' });
      return;
    }
    const customCount = settings.sites.filter((item) => !item.builtIn).length;
    const id = `custom-${Date.now().toString(36)}-${customCount + 1}`;
    const newSite: AiAssistantSite = {
      id,
      name,
      url: result.url,
      icon: 'custom',
      enabled: true,
      builtIn: false,
    };
    save({ sites: [...settings.sites, newSite], defaultSiteId: settings.defaultSiteId });
    setSiteName('');
    setSiteUrl('');
    setSiteUrlError(null);
  };

  const removeSite = (site: AiAssistantSite) => {
    const sites = settings.sites.filter((item) => item.id !== site.id);
    const defaultSiteId = settings.defaultSiteId === site.id
      ? sites.find((item) => item.enabled)?.id ?? DEFAULT_AI_ASSISTANT_SITES[0].id
      : settings.defaultSiteId;
    save({ sites, defaultSiteId });
  };

  const clearWebsiteData = async () => {
    setClearing(true);
    try {
      await clearAiAssistantSiteData();
      toast({ title: t('بدأ مسح بيانات مواقع المساعدين', 'Assistant website data clearing started'), description: t('ستحتاج إلى تسجيل الدخول مرة أخرى عند فتح المواقع.', 'You will need to sign in again when you open these sites.') });
      setClearConfirmation(false);
    } catch {
      toast({ title: t('تعذر مسح بيانات المواقع', 'Could not clear website data'), variant: 'destructive' });
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-3">
      <section id="ai-assistant-sites" data-testid="setting-ai-assistant-sites" className="rounded-xl border border-border bg-card p-4">
        <div className="mb-3">
          <h3 className="text-sm font-semibold">{t('اختصار المساعدين الموحد', 'Unified assistant shortcut')}</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t('فعّل المواقع التي تريدها واختر المساعد الأساسي. ضغطة الاختصار تفتح المساعد الأساسي مباشرةً إذا كان وحده مفعّلًا، أو تعرض قائمة الاختيار عند وجود أكثر من موقع.', 'Enable the sites you want and choose a default. The shortcut opens it directly when it is the only enabled site, or shows a chooser when multiple sites are enabled.')}
          </p>
        </div>
        <div className="space-y-2">
          {settings.sites.map((site) => (
            <div key={site.id} data-testid={`assistant-site-${site.id}`}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-border/80 bg-background/40 p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary/70 text-foreground">
                <AiAssistantSiteIcon icon={site.icon} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  {site.name}
                  {settings.defaultSiteId === site.id && <span className="inline-flex items-center gap-1 text-[10px] text-amber-400"><Star className="size-3 fill-current" />{t('أساسي', 'Default')}</span>}
                </span>
                <span dir="ltr" className="mt-0.5 block truncate text-left text-[11px] text-muted-foreground">{site.url}</span>
              </span>
              <button type="button" data-testid={`button-default-assistant-${site.id}`}
                disabled={!site.enabled || settings.defaultSiteId === site.id}
                onClick={() => save({ ...settings, defaultSiteId: site.id })}
                className="min-h-9 rounded-md border border-border px-2.5 text-xs hover:bg-secondary disabled:cursor-default disabled:opacity-50">
                {settings.defaultSiteId === site.id ? t('الأساسي', 'Default') : t('جعله أساسيًا', 'Set as default')}
              </button>
              <button type="button" role="switch" aria-checked={site.enabled} data-testid={`toggle-assistant-${site.id}`}
                aria-label={`${site.enabled ? t('إيقاف', 'Disable') : t('تفعيل', 'Enable')} ${site.name}`} onClick={() => toggleSite(site)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${site.enabled ? 'bg-primary' : 'bg-muted'}`}>
                <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform ${site.enabled ? 'right-0.5' : 'right-[22px]'}`} />
              </button>
              {!site.builtIn && (
                <button type="button" data-testid={`button-remove-assistant-${site.id}`} aria-label={`إزالة ${site.name}`}
                  onClick={() => removeSite(site)} className="grid size-9 place-items-center rounded-md text-destructive hover:bg-destructive/10">
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold">{t('إضافة موقع مساعد', 'Add an assistant website')}</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t('أضف رابط HTTPS عامًا مثل موقع ذكاء اصطناعي آخر. لا يُرسل التطبيق إليه أي نص تلقائيًا.', 'Add a public HTTPS link, such as another AI site. The app will not send it any text automatically.')}
        </p>
        <form onSubmit={addSite} className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.5fr)_auto]">
          <input data-testid="input-assistant-site-name" value={siteName} onChange={(event) => setSiteName(event.target.value)}
            maxLength={40} placeholder={t('اسم الموقع', 'Website name')} aria-label={t('اسم الموقع', 'Website name')}
            className="min-h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <input data-testid="input-assistant-site-url" value={siteUrl} onChange={(event) => { setSiteUrl(event.target.value); setSiteUrlError(null); }}
            type="url" inputMode="url" autoComplete="url" dir="ltr" aria-label={t('رابط الموقع', 'Website URL')} aria-invalid={Boolean(siteUrlError)}
            placeholder="https://example.com" className="min-h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <button type="submit" data-testid="button-add-assistant-site" disabled={settings.sites.length >= AI_ASSISTANT_SITE_LIMIT}
            className="min-h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50">
            {t('إضافة', 'Add')}
          </button>
        </form>
        {siteUrlError && <p role="alert" data-testid="text-assistant-site-error" className="mt-2 text-xs text-destructive">{t(...AI_ASSISTANT_URL_ERROR_TEXT[siteUrlError])}</p>}
      </section>

      <section id="assistant-site-data" data-testid="setting-assistant-site-data" className="rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold">{t('الاحتفاظ بتسجيل الدخول', 'Keep website sign-ins')}</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t('يحفظ Android وWindows ملفات تعريف الارتباط وبيانات الموقع داخل ملف منفصل عن ملفات التطبيق. تبقى جلسات الدخول بعد إغلاق التطبيق، ولا تُشارك بيانات الموقع مع صفحات التطبيق. من لديه وصول إلى الجهاز قد يستخدم الحسابات المسجّلة.', 'Android and Windows keep cookies and website data in a profile separate from app data. Sign-ins remain after closing the app and are isolated from app pages. Anyone with access to this device may use accounts that remain signed in.')}
        </p>
        {platform === 'android' && !persistentStorageSupported ? (
          <p className="mt-2 text-xs text-amber-400">{t('حفظ جلسات المواقع على Android يحتاج الإصدار 9 أو أحدث.', 'Persistent website sessions on Android require version 9 or later.')}</p>
        ) : platform === 'android' || platform === 'windows' ? (
          <div className="mt-3">
            {!clearConfirmation ? (
              <button type="button" data-testid="button-clear-assistant-site-data" onClick={() => setClearConfirmation(true)}
                className="min-h-9 rounded-lg border border-destructive/60 px-3 text-xs text-destructive hover:bg-destructive/10">
                {t('مسح بيانات تسجيل الدخول للمواقع', 'Clear website sign-in data')}
              </button>
            ) : (
              <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/50 bg-destructive/5 p-3 text-xs">
                <span className="min-w-0 flex-1">{t('سيتم تسجيل خروجك من مواقع المساعدين على هذا الجهاز. هل تريد المتابعة؟', 'This will sign you out of assistant websites on this device. Continue?')}</span>
                <button type="button" data-testid="button-confirm-clear-assistant-site-data" disabled={clearing} onClick={() => void clearWebsiteData()}
                  className="min-h-8 rounded-md bg-destructive px-3 text-destructive-foreground disabled:opacity-60">{clearing ? t('جارٍ المسح…', 'Clearing…') : t('مسح البيانات', 'Clear data')}</button>
                <button type="button" disabled={clearing} onClick={() => setClearConfirmation(false)} className="min-h-8 rounded-md border border-border px-3">{t('إلغاء', 'Cancel')}</button>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">{t('في نسخة الويب، يحفظ المتصفح الخارجي جلسة الموقع ويتحكم في مسحها.', 'On the web, the external browser stores the session and controls clearing it.')}</p>
        )}
      </section>
    </div>
  );
}
