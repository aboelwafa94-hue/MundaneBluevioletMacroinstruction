import { Link } from 'wouter';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-[100dvh] grid place-items-center p-6">
      <div className="text-center rise">
        <Compass className="mx-auto size-10 text-[hsl(var(--gold))] mb-4" />
        <h1 className="font-display text-3xl mb-2">هذه الصفحة غير موجودة</h1>
        <p className="text-muted-foreground mb-6">ربما حُذف الملف أو تغيّر الرابط.</p>
        <Link href="/" data-testid="link-home" className="inline-flex h-10 px-5 items-center rounded-lg bg-primary text-primary-foreground">العودة إلى المكتبة</Link>
      </div>
    </div>
  );
}
