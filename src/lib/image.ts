// Client-side photo compression: longest edge ≤ 1600px, WebP, target ≤ ~300KB.
// Keeps Supabase free-tier storage (1 GB) lasting for years of daily photos.

const MAX_EDGE = 1600;
const TARGET_BYTES = 300 * 1024;

export async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);

  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const qualities = [0.82, 0.7, 0.58, 0.45];
  let blob: Blob | null = null;
  for (const q of qualities) {
    blob = await toBlob(canvas, "image/webp", q);
    if (blob && blob.size <= TARGET_BYTES) return blob;
  }
  if (blob) return blob; // best effort
  const fallback = await toBlob(canvas, "image/jpeg", 0.7);
  if (!fallback) throw new Error("Image encoding failed");
  return fallback;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}
