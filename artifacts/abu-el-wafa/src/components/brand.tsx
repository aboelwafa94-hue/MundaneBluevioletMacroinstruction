export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}branding/brand-mark.png`}
      alt="Abu El Wafa Studio"
      className={`rounded-xl object-cover shadow-sm ring-1 ring-[hsl(var(--gold)/.55)] ${className ?? ''}`}
    />
  );
}
