import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { delegateClassOf, isDelegateInvitationToken } from "./team-credentials.routes";

describe("class delegate invitation", () => {
  it("recognises the delegate collective link", () => {
    expect(isDelegateInvitationToken("bulk_delegado_abc123")).toBe(true);
    expect(isDelegateInvitationToken("bulk_nucleo_abc123")).toBe(false);
  });

  it("reads the class from the Secretaria fields", () => {
    expect(delegateClassOf({ classCode: "TINFM", curricularYear: "2", academicYear: "2025-26" })).toEqual({
      classCode: "TINFM", curricularYear: "2", academicYear: "2025-26", label: "TINFM · 2.º ano · 2025-26",
    });
    expect(delegateClassOf({ classCode: " ", curricularYear: "1", academicYear: null })).toBeNull();
    expect(delegateClassOf(null)).toBeNull();
  });

  it("caps delegates per class both on request and on approval", () => {
    const routes = readFileSync(path.resolve(process.cwd(), "src/modules/team-credentials/http/team-credentials.routes.ts"), "utf8");
    expect(routes).toContain("const DELEGATES_PER_CLASS = 2;");
    expect(routes.match(/countClassDelegates\(turma, /g)?.length).toBeGreaterThanOrEqual(3);
    expect(routes).toContain("if (counts.active >= DELEGATES_PER_CLASS)");
    expect(routes).toContain("if (counts.active + counts.pending >= DELEGATES_PER_CLASS)");
  });
});
