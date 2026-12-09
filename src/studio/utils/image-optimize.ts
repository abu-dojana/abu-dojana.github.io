export interface OptimizeImageOptions {
  enabled: boolean;
  maxDimension?: number;
  quality?: number;
}

const OPTIMIZABLE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Optionally resizes and compresses large raster photos client-side before upload.
 * Never touches PDFs, documents, SVGs, GIFs, or already-small files unless resized.
 */
export async function maybeOptimizeImage(
  file: File,
  options: OptimizeImageOptions,
): Promise<{ file: File; savedBytes: number }> {
  if (!options.enabled || !OPTIMIZABLE_TYPES.has(file.type)) {
    return { file, savedBytes: 0 };
  }
  const maxDim = options.maxDimension ?? 1920;
  const quality = options.quality ?? 0.84;

  // Skip small images under 220 KB
  if (file.size < 220 * 1024) {
    return { file, savedBytes: 0 };
  }

  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return { file, savedBytes: 0 };
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    const preferredMime = file.type === 'image/png' ? 'image/webp' : 'image/webp';
    const blob: Blob | null = await new Promise(resolve =>
      canvas.toBlob(b => resolve(b), preferredMime, quality),
    );
    if (!blob || blob.size >= file.size * 0.92) {
      return { file, savedBytes: 0 };
    }

    const newName = file.name.replace(/\.[^.]+$/, '') + '.webp';
    const optimized = new File([blob], newName, { type: preferredMime, lastModified: Date.now() });
    return { file: optimized, savedBytes: Math.max(0, file.size - optimized.size) };
  } catch {
    return { file, savedBytes: 0 };
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
