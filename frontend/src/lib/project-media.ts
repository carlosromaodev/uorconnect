import { resolveAbsoluteAssetUrl } from "@/lib/runtime-config";

const DATA_IMAGE_URL_PATTERN = /^data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i;

type LocationLike = Pick<Location, "hostname" | "origin">;

export function getProjectBannerSource(
  value?: string | null,
  explicitBase?: string,
  currentLocation?: LocationLike,
) {
  const normalized = value?.trim();
  if (!normalized) return null;

  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }

  if (/^\/(?:api\/)?media\/files\//i.test(normalized)) {
    return resolveAbsoluteAssetUrl(normalized, explicitBase, currentLocation);
  }

  if (DATA_IMAGE_URL_PATTERN.test(normalized)) {
    return normalized;
  }

  return null;
}

export function readImageFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem selecionada."));
    reader.readAsDataURL(file);
  });
}

type ImageDataUrlOptions = {
  maxLength?: number;
  maxDimension?: number;
  minQuality?: number;
  lowMemory?: boolean;
};

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Não foi possível processar a imagem selecionada."));
    image.src = source;
  });
}

// Read only the JPEG/PNG header to choose a bounded decode dimension. No full-size
// pixel buffer is allocated here. Other supported formats use the compatible fallback.
async function imageHeaderDimensions(file: File): Promise<{ width: number; height: number } | null> {
  try {
    const bytes = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
    const view = new DataView(bytes.buffer);
    if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return { width: view.getUint32(16), height: view.getUint32(20) };
    }
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    let offset = 2;
    while (offset + 8 < bytes.length) {
      if (bytes[offset++] !== 0xff) return null;
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda || offset + 2 > bytes.length) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && length >= 7) {
        return { height: view.getUint16(offset + 3), width: view.getUint16(offset + 5) };
      }
      offset += length;
    }
  } catch { /* Header unavailable: use the compatible decoder below. */ }
  return null;
}

function encodeCanvas(canvas: HTMLCanvasElement, maxLength: number, minQuality: number) {
  let lo = minQuality;
  let hi = 0.82;
  let best: string | null = null;
  for (let i = 0; i < 4; i++) {
    const mid = (lo + hi) / 2;
    const result = canvas.toDataURL("image/jpeg", mid);
    if (result.length <= maxLength) { best = result; lo = mid; }
    else hi = mid;
  }
  if (best) return best;
  const last = canvas.toDataURL("image/jpeg", minQuality);
  if (last.length <= maxLength) return last;
  throw new Error("A fotografia é muito pesada. Escolhe uma imagem menor.");
}

export async function readCompressedImageFileAsDataUrl(file: File, options: ImageDataUrlOptions = {}) {
  const maxLength = options.maxLength ?? 460_000;
  const maxDimension = options.maxDimension ?? 512;
  const minQuality = options.minQuality ?? 0.4;
  let bitmap: ImageBitmap | null = null;
  let image: HTMLImageElement | null = null;
  let objectUrl: string | null = null;
  let canvas: HTMLCanvasElement | null = null;
  try {
    const dimensions = options.lowMemory ? await imageHeaderDimensions(file) : null;
    if (options.lowMemory && typeof createImageBitmap === "function") {
      if (dimensions?.width && dimensions.height && Math.max(dimensions.width, dimensions.height) > maxDimension) {
        const resize = dimensions.width >= dimensions.height ? { resizeWidth: maxDimension } : { resizeHeight: maxDimension };
        try {
          // Ask the browser for a reduced bitmap, preserving orientation and aspect ratio.
          bitmap = await createImageBitmap(file, { ...resize, resizeQuality: "medium", imageOrientation: "from-image" });
        } catch { /* Browsers lacking the resized-bitmap overload retain the previous decoder. */ }
      }
    }
    if (!bitmap) {
      if (options.lowMemory && dimensions && dimensions.width * dimensions.height > 20_000_000) {
        throw new Error("Escolhe uma fotografia de menor resolução para evitar falta de memória.");
      }
      objectUrl = URL.createObjectURL(file);
      image = await loadImage(objectUrl);
    }
    const originalWidth = bitmap?.width ?? image?.naturalWidth ?? 0;
    const originalHeight = bitmap?.height ?? image?.naturalHeight ?? 0;
    if (!originalWidth || !originalHeight) throw new Error("Não foi possível processar a fotografia.");
    const needsResize = originalWidth > maxDimension || originalHeight > maxDimension;
    if (!bitmap && file.size <= maxLength * 0.65 && !needsResize) {
      return await readImageFileAsDataUrl(file);
    }
    const scale = Math.min(1, maxDimension / Math.max(originalWidth, originalHeight));
    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(originalWidth * scale));
    canvas.height = Math.max(1, Math.round(originalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a imagem selecionada.");
    context.drawImage(bitmap ?? image!, 0, 0, canvas.width, canvas.height);
    return encodeCanvas(canvas, maxLength, minQuality);
  } finally {
    bitmap?.close();
    if (image) image.src = "";
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}
