export const STARTUP_IMAGE_MAX_BYTES = 6 * 1024 * 1024;
export const STARTUP_IMAGE_MAX_PIXELS = 24_000_000;

export function isSupportedStartupImage(file: Pick<File, 'name' | 'type'>) {
  const mimeType = file.type.toLowerCase();
  const extensionMatches = /\.(png|jpe?g|webp)$/i.test(file.name);
  return ['image/png', 'image/jpeg', 'image/webp'].includes(mimeType) || extensionMatches;
}

function readImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error('تعذر قراءة أبعاد الصورة.'));
    image.src = url;
  });
}

export async function createStartupImagePreviewUrl(file: File): Promise<string> {
  if (file.size <= 0) throw new Error('ملف الصورة فارغ أو غير صالح.');
  if (file.size > STARTUP_IMAGE_MAX_BYTES) throw new Error('حجم صورة شاشة البداية أكبر من 6 ميجابايت.');

  const previewUrl = URL.createObjectURL(file);
  try {
    let dimensions: { width: number; height: number } | null = null;
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        dimensions = { width: bitmap.width, height: bitmap.height };
        bitmap.close();
      } catch {
        // Some Android WebViews cannot decode picker-provided files as ImageBitmap.
        // Fall back to an HTML image using the same local object URL.
      }
    }
    dimensions ??= await readImageDimensions(previewUrl);
    if (!dimensions.width || !dimensions.height) throw new Error('تعذر قراءة أبعاد الصورة.');
    if (dimensions.width * dimensions.height > STARTUP_IMAGE_MAX_PIXELS) {
      throw new Error('أبعاد الصورة كبيرة جدًا. اختر صورة أصغر من 24 ميجابكسل.');
    }
    return previewUrl;
  } catch (error) {
    URL.revokeObjectURL(previewUrl);
    throw error;
  }
}
