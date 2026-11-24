import { useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { getBlob } from '@/lib/db';
import { cn } from '@/lib/utils';

const ADVICE_IMAGE_CACHE_LIMIT = 12;
const adviceImageUrls = new Map<string, string>();

function touchCachedUrl(id: string): string | null {
  const url = adviceImageUrls.get(id);
  if (!url) return null;
  adviceImageUrls.delete(id);
  adviceImageUrls.set(id, url);
  return url;
}

function cacheAdviceImageUrl(id: string, url: string): string {
  const existing = adviceImageUrls.get(id);
  if (existing) {
    URL.revokeObjectURL(url);
    touchCachedUrl(id);
    return existing;
  }
  adviceImageUrls.delete(id);
  adviceImageUrls.set(id, url);
  while (adviceImageUrls.size > ADVICE_IMAGE_CACHE_LIMIT) {
    const oldestId = adviceImageUrls.keys().next().value as string | undefined;
    if (!oldestId) break;
    const oldUrl = adviceImageUrls.get(oldestId);
    adviceImageUrls.delete(oldestId);
    if (oldUrl) URL.revokeObjectURL(oldUrl);
  }
  return url;
}

export function AdviceImage({ id, alt, fit = 'contain', className, eager = false, preventUpscale = false }: {
  id: string;
  alt: string;
  fit?: 'contain' | 'cover';
  className?: string;
  eager?: boolean;
  preventUpscale?: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [shouldLoad, setShouldLoad] = useState(eager);
  const placeholderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setShouldLoad(eager);
    setUrl(null);
    if (eager || typeof IntersectionObserver === 'undefined' || !placeholderRef.current) {
      setShouldLoad(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setShouldLoad(true);
        observer.disconnect();
      }
    }, { rootMargin: '240px' });
    observer.observe(placeholderRef.current);
    return () => observer.disconnect();
  }, [eager, id]);

  useEffect(() => {
    if (!shouldLoad) return;
    let current = true;
    const cached = touchCachedUrl(id);
    if (cached) {
      setUrl(cached);
      return () => { current = false; };
    }
    void getBlob(id).then((blob) => {
      if (!current || !blob) return;
      const objectUrl = URL.createObjectURL(blob);
      setUrl(cacheAdviceImageUrl(id, objectUrl));
    }).catch(() => setUrl(null));
    return () => { current = false; };
  }, [id, shouldLoad]);

  if (!url) {
    return <div ref={placeholderRef} className={cn('grid place-items-center rounded-xl bg-secondary/70 text-muted-foreground', className)} aria-label="الصورة غير متاحة">
      <ImageOff className="size-6" />
    </div>;
  }
  return <img src={url} alt={alt} loading="lazy"
    className={cn('block rounded-xl', fit === 'cover' ? 'object-cover' : 'object-contain', className)}
    style={preventUpscale && fit === 'contain' ? { width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: '100%' } : undefined} />;
}
