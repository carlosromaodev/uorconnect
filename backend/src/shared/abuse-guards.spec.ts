import { describe, it, expect } from "vitest";
import { createAttemptWindow, createLoginAbuseGuard, privateAbuseKey } from "./abuse-guards";

describe("limites de abuso", () => {
  it("não deixa tentativas concorrentes da mesma conta chegarem ao autenticador", () => {
    const guard = createLoginAbuseGuard(() => 1);
    const first = guard.start("conta");
    expect(first.allowed).toBe(true);
    expect(guard.start("conta")).toEqual({ allowed: false, retryAfter: 4 });
    expect(guard.start("outra").allowed).toBe(true);
    if (first.allowed) first.finish("unavailable");
    expect(guard.start("conta").allowed).toBe(true);
  });

  it("aplica uma pausa temporária após cinco falhas, mas não usa indisponibilidade como senha inválida", () => {
    let t = 1;
    const guard = createLoginAbuseGuard(() => t);
    for (let i = 0; i < 6; i++) {
      const start = guard.start("conta");
      expect(start.allowed).toBe(true);
      if (start.allowed) start.finish(i === 0 ? "unavailable" : "invalid");
    }
    const limited = guard.start("conta");
    expect(limited).toEqual({ allowed: false, retryAfter: 600 });
    t += 600_001;
    expect(guard.start("conta").allowed).toBe(true);
  });

  it("mantém a janela de voto por identidade separada de outros utilizadores", () => {
    let t = 1;
    const take = createAttemptWindow(2, 30_000, 10, () => t);
    expect(take("estudante-a")).toBe(0);
    expect(take("estudante-a")).toBe(0);
    expect(take("estudante-a")).toBe(30);
    expect(take("estudante-b")).toBe(0);
    t += 30_001;
    expect(take("estudante-a")).toBe(0);
  });

  it("não guarda o identificador académico nem mistura âmbitos", () => {
    const a = privateAbuseKey("test", "login", "20245555");
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(a).not.toBe(privateAbuseKey("test", "jury", "20245555"));
  });
});

