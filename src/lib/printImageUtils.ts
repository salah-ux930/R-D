import type { PrintBrandingSettings } from '../types/erp';

export const MAX_PRINT_SETTINGS_BYTES = 850_000;

export function estimateJsonBytes(value: unknown): number {
  try {
    return new Blob([JSON.stringify(value)]).size;
  } catch {
    return JSON.stringify(value).length;
  }
}

export function estimatePrintSettingsBytes(settings: PrintBrandingSettings): number {
  return estimateJsonBytes(settings);
}

export async function compressImageToDataUrl(
  file: File,
  options: {
    maxWidth: number;
    maxHeight: number;
    quality?: number;
    preserveAlpha?: boolean;
  }
): Promise<string> {
  const { maxWidth, maxHeight, quality = 0.74, preserveAlpha = false } = options;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('الملف المختار ليس صورة صالحة'));
    el.src = dataUrl;
  });

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) {
    throw new Error('أبعاد الصورة غير صالحة');
  }

  const scale = Math.min(1, maxWidth / srcW, maxHeight / srcH);
  const dstW = Math.max(1, Math.round(srcW * scale));
  const dstH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('المتصفح لا يدعم معالجة الصور');
  }

  if (!preserveAlpha) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dstW, dstH);
  }
  ctx.drawImage(img, 0, 0, dstW, dstH);

  // Prefer WebP for smaller Firestore footprint; fallback to JPEG / PNG
  const preferredMime = preserveAlpha ? 'image/webp' : 'image/jpeg';
  let output = canvas.toDataURL(preferredMime, quality);
  if (!output.startsWith(`data:${preferredMime}`)) {
    output = canvas.toDataURL(preserveAlpha ? 'image/png' : 'image/jpeg', quality);
  }
  return output;
}

export function formatBytesKb(bytes: number): string {
  const kb = Math.max(0, bytes / 1024);
  return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
}
