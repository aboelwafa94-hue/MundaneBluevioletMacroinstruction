import { useState, type FormEvent } from 'react';
import { LoaderCircle, ShieldCheck, Smartphone, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { connectLocalSyncBridge } from '@/lib/local-sync-browser-bridge';

interface Props {
  onConnected: () => void;
}

export function LocalSyncBrowserConnect({ onConnected }: Props) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const connect = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || code.trim().length !== 8) return;
    setBusy(true);
    setError(undefined);
    try {
      await connectLocalSyncBridge(code);
      onConnected();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذر الاتصال بالتطبيق المثبّت.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main dir="rtl" className="grain min-h-[100dvh] bg-background px-4 py-8 text-foreground sm:px-7">
      <section className="mx-auto max-w-2xl rounded-2xl border border-border bg-card p-5 shadow-lg sm:p-7">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl border border-[hsl(var(--gold)/.28)] bg-[hsl(var(--gold)/.10)] text-gold-contrast"><Wifi className="size-5" aria-hidden="true" /></span>
          <div><h1 className="font-display text-2xl">ربط Chrome بالتطبيق المثبّت</h1><p dir="ltr" className="mt-1 text-[10px] tracking-[.12em] text-muted-foreground">LOCAL BROWSER BRIDGE</p></div>
        </div>
        <div className="space-y-3 rounded-xl border border-border bg-secondary/30 p-4 text-sm leading-6 text-muted-foreground">
          <p className="flex gap-2"><Smartphone className="mt-1 size-4 shrink-0 text-[hsl(var(--petrol))]" aria-hidden="true" />افتح التطبيق المثبّت على هذا الجهاز، واضغط «إتاحة هذا الجهاز». أبقه مفتوحاً أثناء استخدام Chrome.</p>
          <p className="flex gap-2"><ShieldCheck className="mt-1 size-4 shrink-0 text-[hsl(var(--gold))]" aria-hidden="true" />أدخل رمز الربط المؤقت الظاهر في التطبيق. سيبقى تبادل الملفات بين الأجهزة محلياً، ويطلب Chrome إذن الموقع عند أول اتصال.</p>
        </div>
        <form onSubmit={(event) => void connect(event)} className="mt-5 space-y-3">
          <label htmlFor="input-browser-bridge-code" className="block text-sm font-medium">رمز الربط الظاهر في التطبيق</label>
          <input
            id="input-browser-bridge-code"
            data-testid="input-browser-bridge-code"
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={8}
            dir="ltr"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 8))}
            placeholder="12345678"
            className="h-12 w-full rounded-xl border border-input bg-background px-3 text-center font-mono-num text-xl tracking-[.3em] outline-none focus:border-ring"
          />
          {error && <p role="alert" data-testid="text-browser-bridge-error" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm leading-6 text-destructive">{error}</p>}
          <Button type="submit" data-testid="button-connect-browser-bridge" disabled={busy || code.length !== 8} className="min-h-11 w-full rounded-xl">
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Wifi className="size-4" aria-hidden="true" />}
            اتصال بالتطبيق المثبّت
          </Button>
        </form>
      </section>
    </main>
  );
}
