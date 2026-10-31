export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-label="Abu El Wafa Studio">
      <rect width="64" height="64" rx="14" fill="hsl(219 40% 13%)" stroke="hsl(218 30% 22%)" />
      <circle cx="32" cy="32" r="17" fill="none" stroke="hsl(184 64% 40%)" strokeWidth="2.6" />
      <path d="M32 15 46.7 40.5H17.3Z" fill="none" stroke="hsl(41 55% 57%)" strokeWidth="2.6" strokeLinejoin="round" />
      <circle cx="32" cy="32" r="2.8" fill="hsl(41 55% 57%)" />
    </svg>
  );
}
