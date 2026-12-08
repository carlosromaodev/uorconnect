import { describe, expect, it } from "vitest";
import { countBySex, estimateSexFromName } from "./estimated-sex";

describe("estimateSexFromName", () => {
  it("reads common Portuguese and Angolan first names", () => {
    expect(estimateSexFromName("Maria Teresa")).toBe("F");
    expect(estimateSexFromName("Juelma Vanda")).toBe("F");
    expect(estimateSexFromName("Isabel Pedro")).toBe("F");
    expect(estimateSexFromName("Ruth Costa")).toBe("F");
    expect(estimateSexFromName("Eliane Gomes")).toBe("F");
    expect(estimateSexFromName("Carlos Romão")).toBe("M");
    expect(estimateSexFromName("José Ntezolo")).toBe("M");
    expect(estimateSexFromName("Luca Neto")).toBe("M");
  });

  it("does not guess without a name", () => {
    expect(estimateSexFromName(null)).toBeNull();
    expect(estimateSexFromName("  ")).toBeNull();
    expect(estimateSexFromName("J.")).toBeNull();
  });

  it("counts a list", () => {
    expect(countBySex(["Ana Silva", "Pedro Costa", null, "Ester Lopes"])).toEqual({ female: 2, male: 1, unknown: 1 });
  });
});
