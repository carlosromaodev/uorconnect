import jwt from "jsonwebtoken";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadEnv } from "../../../config/env";
import {
  signStudentToken, signJuryToken, signTrainerToken,
  verifyAuthToken, verifyStudentToken, verifyJuryToken, verifyTrainerToken,
} from "./jwt";

const env = loadEnv({ NODE_ENV: "test", JWT_SECRET: "test-secret-with-at-least-32-characters" });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("authentication JWT validation", () => {
  it("accepts valid signed payloads for each role, and preserves role isolation", () => {
    const student = signStudentToken(1, "20260001", env);
    const jury = signJuryToken(2, "900000001", env);
    const trainer = signTrainerToken(3, "900000002", env);
    expect(verifyStudentToken(student, env)).toMatchObject({sub:1, studentNumber:"20260001", role:"student"});
    expect(verifyJuryToken(jury, env)).toMatchObject({sub:2, juryPhone:"900000001", role:"jury"});
    expect(verifyTrainerToken(trainer, env)).toMatchObject({sub:3, trainerPhone:"900000002", role:"trainer"});
    expect(() => verifyStudentToken(jury, env)).toThrow("Invalid student token");
  });

  it("rejects signed payloads that lack the fields required for their role", () => {
    const payloads: object[] = [
      { sub: 1, role: "student" },
      { sub: "1", role: "student", studentNumber: "20260001" },
      { sub: 1, role: "jury", juryPhone: 900000001 },
      { sub: 1, role: "trainer", trainerPhone: null },
      { sub: 1, role: "administrator" },
    ];
    for (const payload of payloads) {
      expect(() => verifyAuthToken(jwt.sign(payload, env.JWT_SECRET), env)).toThrow("Invalid authentication token");
    }
    expect(() => verifyAuthToken(jwt.sign("invalid", env.JWT_SECRET), env)).toThrow("Invalid authentication token");
    expect(() => verifyAuthToken(jwt.sign({sub:1,role:"student",studentNumber:"20260001"}, "another-test-secret"), env)).toThrow();
  });

  it("preserves account-specific revocation and rejects missing issue time for revoked sessions", async () => {
    const now = Math.floor(Date.now() / 1000);
    vi.stubEnv("UOR_STUDENT_SESSION_CUTOFFS", JSON.stringify({"20260001":now-30}));
    vi.resetModules();
    const { verifyAuthToken: verify } = await import("./jwt");
    const payload = {sub:1, role:"student", studentNumber:"20260001"};
    expect(() => verify(jwt.sign({...payload,iat:now-60}, env.JWT_SECRET),env)).toThrow("Student session has been revoked");
    expect(() => verify(jwt.sign(payload, env.JWT_SECRET, {noTimestamp:true}),env)).toThrow("Student session has been revoked");
    expect(verify(jwt.sign({...payload,iat:now}, env.JWT_SECRET),env)).toMatchObject(payload);
    expect(() => verify(jwt.sign({sub:2,role:"student",studentNumber:"20260002",iat:now-60}, env.JWT_SECRET),env)).not.toThrow();
  });
});
