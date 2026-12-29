import { afterEach, describe, expect, it, vi } from "vitest";
import { getProjectBannerSource, readCompressedImageFileAsDataUrl } from "./project-media";

describe("project media", () => {
  const remoteLocation = {
    hostname: "www.uorconnect.ao",
    origin: "https://www.uorconnect.ao",
  } as const;

  const localLocation = {
    hostname: "127.0.0.1",
    origin: "http://127.0.0.1:4173",
  } as const;

  it("resolves stored project banners against the configured API host without duplicating the /api prefix", () => {
    expect(
      getProjectBannerSource(
        "/api/media/files/submission-banners/2026/05/capa.webp",
        "https://api.uorconnect.ao",
        remoteLocation,
      ),
    ).toBe("https://api.uorconnect.ao/media/files/submission-banners/2026/05/capa.webp");
  });

  it("keeps local previews on the local proxy", () => {
    expect(
      getProjectBannerSource(
        "/api/media/files/submission-banners/2026/05/capa.webp",
        "https://api.uorconnect.ao",
        localLocation,
      ),
    ).toBe("http://127.0.0.1:4173/api/media/files/submission-banners/2026/05/capa.webp");
  });

  it("rejects non-media relative paths", () => {
    expect(getProjectBannerSource("/uploads/capa.webp", undefined, remoteLocation)).toBeNull();
  });
});


describe("low-memory credential photographs", () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  function pngHeader(width: number, height: number) {
    const buffer = new ArrayBuffer(24);
    const bytes = new Uint8Array(buffer);
    bytes.set([0x89, 0x50, 0x4e, 0x47]);
    const view = new DataView(buffer);
    view.setUint32(16, width); view.setUint32(20, height);
    const file = new File([bytes], "credential.png", { type: "image/png" });
    vi.spyOn(file, "slice").mockReturnValue({ arrayBuffer: async () => buffer } as Blob);
    return file;
  }

  it("requests a resized bitmap and closes it, without loading the full object URL", async () => {
    const close = vi.fn(); const drawImage = vi.fn();
    const create = vi.fn().mockResolvedValue({ width: 384, height: 512, close });
    vi.stubGlobal("createImageBitmap", create);
    const url = vi.fn(); vi.stubGlobal("URL", { createObjectURL: url, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/jpeg;base64,AAAA");
    const file = pngHeader(3000, 4000);
    expect(await readCompressedImageFileAsDataUrl(file, { lowMemory: true })).toBe("data:image/jpeg;base64,AAAA");
    expect(create).toHaveBeenCalledWith(file, expect.objectContaining({ resizeHeight: 512, imageOrientation: "from-image" }));
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 384, 512);
    expect(close).toHaveBeenCalledOnce(); expect(url).not.toHaveBeenCalled();
  });

  it("does not fall back to a full 48-megapixel decode when the reduced decoder fails", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("decoder failed")));
    const url = vi.fn(); vi.stubGlobal("URL", { createObjectURL: url, revokeObjectURL: vi.fn() });
    await expect(readCompressedImageFileAsDataUrl(pngHeader(8000, 6000), { lowMemory: true })).rejects.toThrow(/menor resolução/);
    expect(url).not.toHaveBeenCalled();
  });

  it("releases the bitmap when canvas initialization fails", async () => {
    const close = vi.fn(); vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 512, height: 384, close }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    await expect(readCompressedImageFileAsDataUrl(pngHeader(4000, 3000), { lowMemory: true })).rejects.toThrow(/preparar/);
    expect(close).toHaveBeenCalledOnce();
  });
});
