/**
 * Automatic, invisible image compression before upload (saves server disk space).
 *
 * - JPG / PNG / WEBP scans are resized so their longest side is at most MAX_DIMENSION px
 *   (still easily readable for diplomas / transcripts) and re-encoded as JPEG.
 * - Small files are sent untouched; if compression would not make the file smaller,
 *   the original file is sent.
 * - Any failure (old browser, unreadable image…) silently falls back to the original file,
 *   so an upload is never blocked by this step.
 */

const MAX_DIMENSION = 2200; // px, longest side
const JPEG_QUALITY = 0.82;
const SKIP_BELOW_BYTES = 400 * 1024; // files under 400 KB are sent as-is

const COMPRESSIBLE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

function isCompressible(file: File): boolean {
  if (COMPRESSIBLE_TYPES.has(file.type.toLowerCase())) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

async function loadBitmap(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  // createImageBitmap applies the EXIF orientation (phone photos come out upright)
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall back to <img> below */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image load failed'));
      el.src = url;
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

export async function compressImageForUpload(file: File): Promise<File> {
  try {
    if (typeof document === 'undefined' || !isCompressible(file) || file.size < SKIP_BELOW_BYTES) {
      return file;
    }

    const bitmap = await loadBitmap(file);
    try {
      const { width, height } = bitmap;
      if (!width || !height) return file;

      const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      // White background: transparent PNG areas must not turn black in JPEG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap.source, 0, 0, targetW, targetH);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
      if (!blob || blob.size >= file.size) return file;

      const baseName = file.name.replace(/\.[^.]+$/, '') || 'document';
      return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}
