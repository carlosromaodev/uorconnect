import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Admin from "./Admin";

const mocks = vi.hoisted(() => ({ compress: vi.fn(), error: vi.fn(), updateMe: vi.fn(), completeProfile: vi.fn() }));
vi.mock("@/lib/project-media", () => ({ readCompressedImageFileAsDataUrl: mocks.compress }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: mocks.error, info: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/api", () => ({
  getToken: () => "fixture-token", getSessionStudent: () => null, setToken: vi.fn(), isAuthError: () => false, isForbiddenError: () => false,
  api: { students: { adminAccess: async () => ({}) }, teamCredentials: { adminSessionProfile: async () => ({ requiresCompletion: true, student: { name: "Utilizador Teste", phone: "900000000" }, member: { team: "Teste", role: "Teste", accessLevel: "Teste" } }) }, auth: { updateMe: mocks.updateMe, completeProfile: mocks.completeProfile } },
}));
vi.mock("@/features/nucleus/NucleusLayout", () => ({ NucleusLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, NucleusLoader: () => <div>A preparar</div>, NucleusArrow: () => <span/> }));

async function gate() { render(<MemoryRouter><Admin/></MemoryRouter>); return screen.findByLabelText("Escolher da galeria"); }
const image = new File(["fixture"], "test.jpg", { type: "image/jpeg" });

describe("NEIC photo options", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.compress.mockResolvedValue("data:image/jpeg;base64,AAAA"); });
  it("offers independent camera and gallery controls, with capture on camera only", async () => {
    const gallery = await gate(); const camera = screen.getByLabelText("Tirar fotografia");
    expect(camera).toHaveAttribute("capture", "user"); expect(gallery).not.toHaveAttribute("capture");
    fireEvent.change(gallery, { target: { files: [image] } });
    await waitFor(() => expect(mocks.compress).toHaveBeenCalledWith(image, { maxLength: 460_000, maxDimension: 512, lowMemory: true }));
    expect(screen.getByRole("button", { name: /Guardar e entrar/ })).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Autorizar uso da fotografia na credencial"));
    await waitFor(() => expect(screen.getByRole("button", { name: /Guardar e entrar/ })).toBeEnabled());
    expect(mocks.updateMe).not.toHaveBeenCalled(); expect(mocks.completeProfile).not.toHaveBeenCalled();
  });
  it("keeps camera and gallery available after a failed photo decode", async () => {
    mocks.compress.mockRejectedValue(new Error("decoder failed"));
    const gallery = await gate(); fireEvent.change(screen.getByLabelText("Tirar fotografia"), { target: { files: [image] } });
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining("galeria")));
    expect(gallery).toBeEnabled(); expect(screen.getByLabelText("Tirar fotografia")).toBeEnabled();
  });
});
