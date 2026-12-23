import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(path.join(__dirname, "exhibitor-pdf.ts"), "utf8");
const template = readFileSync(path.join(__dirname, "exhibitor-pdf-template.ts"), "utf8");

describe("exhibitor manual pass print contract", () => {
  it("renders exhibitor manual passes in CR-80 format, front and back on consecutive pages", () => {
    expect(template).toContain("Formato CR-80");
    expect(template).toContain('side: "front"');
    expect(template).toContain('side: "back"');
    expect(template).not.toContain("Passe 9x14 cm");
    expect(template).not.toContain("Molde 10x15 cm");
    expect(template).not.toContain("WORKSHOP 2026");
  });

  it("uses the project QR on the front and the exhibitor challenge QR on the back", () => {
    expect(source).toContain("challengeUrl: string");
    expect(source).toContain("resolveExhibitorPdfChallengeUrl");
    expect(source).toContain("renderQrDataUri(data.link, 720, { transparentBackground: true })");
    expect(source).toContain("renderQrDataUri(data.challengeUrl, 720, { transparentBackground: true })");
    expect(template).toContain("build.projectQrDataUri");
    expect(template).toContain("build.challengeQrDataUri");
    expect(template).toContain("Desafio do expositor");
  });

  it("documents the mandatory exhibitor challenge question", () => {
    expect(template).toContain("Criar a pergunta do desafio");
    expect(template).toContain("Boa pergunta de desafio");
    expect(template).toContain("Passaporte Digital");
    expect(source).toContain("transforma a visita em aprendizagem ativa");
    expect(source).toContain("recebe pontos quando acertar dentro das tentativas definidas");
  });
});
