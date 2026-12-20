import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NumberedInvitePanel, getNumberedInviteUrl } from "./NumberedInvitePanel";
import NumberedTeamInvitation from "./NumberedTeamInvitation";
import { numberedProjectInviteLink, projectInviteLink } from "@/features/feira/project-invite";
import type { NumberedInviteDraft } from "@/lib/api";

const mocks = vi.hoisted(() => ({ status: vi.fn(), vacancies: vi.fn(), confirm: vi.fn(), token: vi.fn(), student: vi.fn() }));
vi.mock("@/lib/api", () => ({
  ApiError: class extends Error { constructor(public status: number, message: string) { super(message); } },
  getToken: mocks.token,
  getSessionStudent: mocks.student,
  api: { submissions: {
    getNumberedInvitationStatus: mocks.status,
    getNumberedInvitationVacancies: mocks.vacancies,
    confirmNumberedInvitationSlot: mocks.confirm,
  } },
}));
vi.mock("@/components/auth/StudentLoginForm", () => ({
  StudentLoginForm: ({ secretaryOnly, onSuccess }: { secretaryOnly: boolean; onSuccess: () => void }) =>
    <button onClick={onSuccess}>{secretaryOnly ? "Iniciar sessão da Secretaria (fixture)" : "Sessão errada"}</button>,
}));

const draft: NumberedInviteDraft = {
  draftId: "c2de2cc6-84a3-4eb0-a534-6b4c11efa66b", state: "PENDING", form: null, submissionId: null,
  vacancyCount: 38, expiresAt: "2099-01-01T23:00:00.000Z", invitePath: "/equipa/vagas/teste128bits_abcdefghijklmnopqrstuv123456789",
};

function panel(overrides: Partial<Parameters<typeof NumberedInvitePanel>[0]> = {}) {
  return <NumberedInvitePanel draft={null} recovering={false} recoveryError={null} namedCount={0}
    savingChanges={false} saveError={null} onGenerate={vi.fn().mockResolvedValue(undefined)}
    onCancel={vi.fn().mockResolvedValue(undefined)} onRetry={vi.fn()} {...overrides} />;
}

function invite() {
  return render(<MemoryRouter initialEntries={[draft.invitePath]}>
    <Routes><Route path="/equipa/vagas/:token" element={<NumberedTeamInvitation />} /></Routes>
  </MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.token.mockReturnValue(null);
  mocks.student.mockReturnValue(null);
});

describe("convites numerados", () => {
  it("só usa caminhos relativos do servidor, no domínio atual", () => {
    expect(getNumberedInviteUrl(draft.invitePath, "https://uorconnect.space")).toBe("https://uorconnect.space/equipa/vagas/teste128bits_abcdefghijklmnopqrstuv123456789");
    expect(getNumberedInviteUrl("//outro.test/equipa/vagas/x", "https://uorconnect.space")).toBeNull();
    expect(getNumberedInviteUrl("/equipa/vagas/teste?redirect=foo", "https://uorconnect.space")).toBeNull();
  });

  it("permite 38 colegas, bloqueia 39 e só disponibiliza a cópia após gerar", async () => {
    const generate = vi.fn().mockResolvedValue(undefined);
    render(panel({ onGenerate: generate }));
    fireEvent.click(screen.getByRole("button", { name: /Não sabes o nome/ }));
    const input = screen.getByLabelText("Quantos colegas vais convidar?");
    const button = screen.getByRole("button", { name: "Gerar link de participação" }) as HTMLButtonElement;
    fireEvent.change(input, { target: { value: "39" } });
    expect(button.disabled).toBe(true);
    expect(screen.queryByText("Copiar link")).toBeNull();
    fireEvent.change(input, { target: { value: "38" } });
    await act(async () => fireEvent.click(button));
    expect(generate).toHaveBeenCalledWith(38);
  });

  it("copia o link pendente, mantém o aviso e a expiração", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(panel({ draft }));
    fireEvent.click(screen.getByRole("button", { name: "Ver link de participação" }));
    expect(screen.getByText("Ainda não aceita confirmações.")).toBeTruthy();
    expect(screen.getByText("24 h para submeter")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copiar link" })));
    expect(writeText).toHaveBeenCalledWith(new URL(draft.invitePath, window.location.origin).href);
    expect(screen.getByRole("button", { name: "Copiado" })).toBeTruthy();
  });

  it("não mostra cópia para um rascunho expirado", () => {
    render(panel({ draft: { ...draft, state: "EXPIRED" } }));
    fireEvent.click(screen.getByRole("button", { name: /Convite expirado/ }));
    expect(screen.queryByText("Copiar link")).toBeNull();
  });

  it.each([["PENDING", "Convite ainda não ativo"], ["EXPIRED", "Convite expirado"]])(
    "abre diretamente o convite %s sem carregar dados privados", async (state, title) => {
      mocks.status.mockResolvedValue({ state });
      invite();
      await screen.findByRole("heading", { name: title });
      expect(mocks.vacancies).not.toHaveBeenCalled();
      expect(mocks.status).toHaveBeenCalledWith("teste128bits_abcdefghijklmnopqrstuv123456789");
    },
  );

  it("pede Secretaria e confirma o nome oficial; uma conta não recebe outra vaga", async () => {
    mocks.status.mockResolvedValue({ state: "ACTIVE" });
    mocks.confirm.mockResolvedValue({ number: 1, name: "Estudante de Teste", confirmed: true });
    mocks.vacancies.mockResolvedValueOnce({ state: "ACTIVE", projectName: "Projeto fictício", isResponsible: false, slots: [{ number: 1, available: true, isYours: false }] });
    mocks.vacancies.mockImplementationOnce(() => {
      mocks.token.mockReturnValue("synthetic-session");
      return Promise.resolve({ state: "ACTIVE", projectName: "Projeto fictício", isResponsible: false, slots: [{ number: 1, available: false, isYours: true }] });
    });
    invite();
    await screen.findByRole("heading", { name: "Confirma com a Secretaria" });
    mocks.token.mockReturnValue("synthetic-session");
    fireEvent.click(screen.getByRole("button", { name: "Iniciar sessão da Secretaria (fixture)" }));
    fireEvent.click(await screen.findByRole("radio", { name: /Vaga 1/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar vaga 1" }));
    await waitFor(() => expect(screen.getByText("Participação confirmada na vaga 1.")).toBeTruthy());
    expect(screen.getByText(/Estudante de Teste/)).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("separa o link de participação do convite nominal existente", () => {
    const legacy = "/equipa/team_exampleoldlink123456";
    expect(numberedProjectInviteLink(draft.invitePath, "https://uorconnect.space")).toBe("https://uorconnect.space" + draft.invitePath);
    expect(projectInviteLink(draft.invitePath, "https://uorconnect.space")).toBeNull();
    expect(numberedProjectInviteLink(legacy, "https://uorconnect.space")).toBeNull();
    expect(projectInviteLink(legacy, "https://uorconnect.space", 2)).toBe("https://uorconnect.space" + legacy + "?membro=2");
  });
});
