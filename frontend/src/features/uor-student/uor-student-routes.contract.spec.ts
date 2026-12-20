import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("UOR Student route boundary", () => {
  it("keeps the retired academic area unmounted and preserves active sign-in and submission routes", () => {
    const app = readFileSync(join(__dirname, "../../App.tsx"), "utf8");
    expect(app).not.toMatch(/<Route\s+path=["']\/estudante(?:-login|\/[^"']*)?["']/);
    expect(app).not.toContain('product="student"');
    expect(app).toContain('<Route path="/login" element={<Login />} />');
    expect(app).toContain('<Route path="/admin/login" element={<AdminLoginPage />} />');
    expect(app).toContain('<Route path="/submeter" element={<Submeter />} />');
  });
});
