import { describe, expect, it } from "vitest";
import { getShareProofFields, PUBLIC_FAIR_REGISTRATION, registrationInviteMessage, whatsappRegistrationShare } from "./submission-receipt-share";

describe("partilha da inscrição", () => {
  it("deixa pronta uma mensagem para colegas com o link público, sem recibos privados", () => {
    const link = new URL(whatsappRegistrationShare);
    expect(link.origin).toBe("https://wa.me");
    expect(link.searchParams.get("text")).toBe(registrationInviteMessage);
    expect(registrationInviteMessage).toContain(PUBLIC_FAIR_REGISTRATION);
    expect(registrationInviteMessage).not.toMatch(/submissoes|boarding-pass|[?&]token/);
  });

  it("separa uma imagem de partilha dos dados pessoais do comprovativo oficial", () => {
    const privateReceipt = {
      name: "Projecto de teste", referenceCode: "EX-501", typeLabel: "Projecto", createdAt: "2026-12-15",
      leaderPhone: "900000000", membersList: ["Colega"], teamInviteUrl: "/equipa/token", paymentProofPath: "/api/media/privado",
    };
    expect(getShareProofFields(privateReceipt)).toEqual({
      name: "Projecto de teste", referenceCode: "EX-501", typeLabel: "Projecto", createdAt: "2026-12-15",
    });
  });
});

