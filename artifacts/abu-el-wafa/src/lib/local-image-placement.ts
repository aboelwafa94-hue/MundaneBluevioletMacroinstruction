export const MAX_LOCAL_IMAGE_BYTES = 30 * 1024 * 1024;
export const MAX_LOCAL_IMAGE_DIMENSION = 12_000;
export const MAX_LOCAL_IMAGE_PIXELS = 48_000_000;

const supportedImageExtensions = /\.(png|jpe?g|webp|gif|svg|bmp|avif|tif?f)$/i;

export type ImageSize = { width: number; height: number };

export function localImageFileError(file: { type: string; size: number; name?: string }): string | null {
  if (!file.type.toLowerCase().startsWith('image/') && !supportedImageExtensions.test(file.name ?? '')) {
    return 'اختر ملف صورة صالحًا.';
  }
  if (!Number.isFinite(file.size) || file.size <= 0) return 'ملف الصورة فارغ أو غير صالح.';
  if (file.size > MAX_LOCAL_IMAGE_BYTES) return 'حجم الصورة أكبر من 30 ميجابايت.';
  return null;
}

export function localImageDimensionsError(image: ImageSize): string | null {
  if (!Number.isFinite(image.width) || !Number.isFinite(image.height) || image.width <= 0 || image.height <= 0) {
    return 'تعذر قراءة أبعاد الصورة.';
  }
  if (image.width > MAX_LOCAL_IMAGE_DIMENSION || image.height > MAX_LOCAL_IMAGE_DIMENSION
    || image.width * image.height > MAX_LOCAL_IMAGE_PIXELS) {
    return 'أبعاد الصورة أكبر من الحد الآمن للإدراج.';
  }
  return null;
}

export function fitImageToPage(
  image: ImageSize,
  page: ImageSize,
  maxPageFraction = 0.55,
): { x: number; y: number; width: number; height: number } {
  if ([image.width, image.height, page.width, page.height].some((value) => !Number.isFinite(value) || value <= 0)) {
    throw new Error('أبعاد الصورة أو الصفحة غير صالحة.');
  }
  const fraction = Math.max(0.1, Math.min(0.9, maxPageFraction));
  const scale = Math.min(
    1,
    (page.width * fraction) / image.width,
    (page.height * fraction) / image.height,
  );
  const width = Math.max(1, image.width * scale);
  const height = Math.max(1, image.height * scale);
  return {
    x: Math.max(0, (page.width - width) / 2),
    y: Math.max(0, (page.height - height) / 2),
    width,
    height,
  };
}
