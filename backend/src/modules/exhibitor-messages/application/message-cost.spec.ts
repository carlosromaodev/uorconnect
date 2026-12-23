import { describe, expect, it } from "vitest";
import { matchesAudience, normalizeAngolanPhone, quoteMessage, renderExhibitorMessage, smsParts } from "./message-cost";

describe("mensagens pagas dos expositores", () => {
  it("troca os campos e usa só o primeiro nome", () => {
    expect(renderExhibitorMessage("Olá {nome}, de {curso}", { name: "Ana Domingos", course: "Direito" })).toBe("Olá Ana, de Direito");
    expect(renderExhibitorMessage("Olá {nome}", {})).toBe("Olá estudante");
  });
  it("conta as partes com e sem acentos fora do GSM", () => {
    expect(smsParts("a".repeat(160))).toBe(1);
    expect(smsParts("a".repeat(161))).toBe(2);
    expect(smsParts("ã".repeat(70))).toBe(1);
    expect(smsParts("ã".repeat(71))).toBe(2);
  });
  it("cobra por parte e por pessoa", () => {
    const people = [{ name: "Ana" }, { name: "Rui" }];
    expect(quoteMessage({ channel: "SMS", message: "x".repeat(200), people, unitPrice: 10 })).toEqual({ recipients: 2, units: 4, total: 40 });
    expect(quoteMessage({ channel: "WHATSAPP", message: "x".repeat(200), people, unitPrice: 10 }).total).toBe(20);
  });
  it("só aceita telemóveis angolanos", () => {
    expect(normalizeAngolanPhone("+244 923 000 118")).toBe("923000118");
    expect(normalizeAngolanPhone("222 000 000")).toBeNull();
    expect(normalizeAngolanPhone(null)).toBeNull();
  });
  it("escolhe por curso inteiro ou por turma", () => {
    const person = { course: "Direito", classCode: "TDM" };
    expect(matchesAudience(person, [{ course: "Direito" }])).toBe(true);
    expect(matchesAudience(person, [{ course: "Direito", classCode: "TDN" }])).toBe(false);
    expect(matchesAudience({ course: "Direito", classCode: null }, [{ course: "Direito", classCode: "" }])).toBe(true);
  });
});
