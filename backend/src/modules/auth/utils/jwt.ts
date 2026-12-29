import jwt from "jsonwebtoken";
import { type Env } from "../../../config/env";

type StudentJwtPayload = {
  sub: number;
  studentNumber: string;
  role: "student";
};

type JuryJwtPayload = {
  sub: number;
  juryPhone: string;
  role: "jury";
};

type TrainerJwtPayload = {
  sub: number;
  trainerPhone: string;
  role: "trainer";
};

type JwtPayload = StudentJwtPayload | JuryJwtPayload | TrainerJwtPayload;

type StudentSessionCutoffs = ReadonlyMap<string, number>;

// Per-account cutoff. Stored as deployment configuration, not in Git or in student data.
function parseStudentSessionCutoffs(raw: string | undefined): StudentSessionCutoffs {
  if (!raw?.trim()) return new Map();
  const config: unknown = JSON.parse(raw);
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("UOR_STUDENT_SESSION_CUTOFFS must map student numbers to epoch seconds");
  }

  const cutoffs = new Map<string, number>();
  for (const [studentNumber, issuedAfter] of Object.entries(config)) {
    if (!/^\d{8,12}$/.test(studentNumber) || typeof issuedAfter !== "number"
      || !Number.isSafeInteger(issuedAfter) || issuedAfter <= 0) {
      throw new Error("Invalid student session cutoff configuration");
    }
    cutoffs.set(studentNumber, issuedAfter);
  }
  return cutoffs;
}

const studentSessionCutoffs = parseStudentSessionCutoffs(process.env.UOR_STUDENT_SESSION_CUTOFFS);

export function signStudentToken(studentId: number, studentNumber: string, env: Env) {
  const payload: StudentJwtPayload = { sub: studentId, studentNumber, role: "student" };
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: "7d" });
}

export function signJuryToken(juryMemberId: number, juryPhone: string, env: Env) {
  const payload: JuryJwtPayload = { sub: juryMemberId, juryPhone, role: "jury" };
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: "7d" });
}

export function signTrainerToken(trainerRequestId: number, trainerPhone: string, env: Env) {
  const payload: TrainerJwtPayload = { sub: trainerRequestId, trainerPhone, role: "trainer" };
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: "7d" });
}

// JSON Web Tokens are untrusted input even after signature verification.
function isAuthPayload(payload: unknown): payload is JwtPayload & { iat?: unknown } {
  if (!payload || typeof payload !== "object" || !("sub" in payload)
    || typeof payload.sub !== "number" || !Number.isSafeInteger(payload.sub)
    || !("role" in payload)) return false;
  switch (payload.role) {
    case "student":
      return "studentNumber" in payload && typeof payload.studentNumber === "string";
    case "jury":
      return "juryPhone" in payload && typeof payload.juryPhone === "string";
    case "trainer":
      return "trainerPhone" in payload && typeof payload.trainerPhone === "string";
    default:
      return false;
  }
}

export function verifyAuthToken(token: string, env: Env): JwtPayload {
  const verified: unknown = jwt.verify(token, env.JWT_SECRET);
  if (!isAuthPayload(verified)) throw new Error("Invalid authentication token");
  if (verified.role === "student") {
    const cutoff = studentSessionCutoffs.get(verified.studentNumber);
    if (cutoff !== undefined && (typeof verified.iat !== "number" || verified.iat <= cutoff)) {
      throw new Error("Student session has been revoked");
    }
  }
  return verified;
}

export function verifyStudentToken(token: string, env: Env): StudentJwtPayload {
  const payload = verifyAuthToken(token, env);
  if (payload.role !== "student" || !("studentNumber" in payload)) {
    throw new Error("Invalid student token");
  }
  return payload;
}

export function verifyJuryToken(token: string, env: Env): JuryJwtPayload {
  const payload = verifyAuthToken(token, env);
  if (payload.role !== "jury" || !("juryPhone" in payload)) {
    throw new Error("Invalid jury token");
  }
  return payload;
}

export function verifyTrainerToken(token: string, env: Env): TrainerJwtPayload {
  const payload = verifyAuthToken(token, env);
  if (payload.role !== "trainer" || !("trainerPhone" in payload)) {
    throw new Error("Invalid trainer token");
  }
  return payload;
}

