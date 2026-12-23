/** Servidor descartável para experimentar a app nova com o back-end verdadeiro e uma base vazia em memória. Só para testes locais. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const APP = path.resolve("../app");
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".mp4": "video/mp4" };

async function main() {
  const port = 54331;
  const db = await PGlite.create();
  await db.exec("CREATE ROLE uor_runtime;");
  await db.exec(execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "diff", "--from-empty", "--to-schema", "prisma/schema.deploy.prisma", "--script"], { encoding: "utf8", maxBuffer: 50_000_000, stdio: ["ignore", "pipe", "ignore"] }));
  await new PGLiteSocketServer({ db, port, host: "127.0.0.1" }).start();
  Object.assign(process.env, {
    DATABASE_PROVIDER: "postgresql", DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`,
    PGPOOL_MAX: "1", PGPOOL_MIN: "0", JWT_SECRET: "segredo-de-teste-com-mais-de-32-caracteres", MEDIA_STORAGE_DIR: mkdtempSync(path.join(tmpdir(), "uor-app-")), NODE_ENV: "test", RATE_LIMIT_MAX: "5000",
  });
  const { loadEnv } = await import("../src/config/env");
  const { buildApp } = await import("../src/app");
  const { prisma } = await import("../src/shared/prisma");
  const { signStudentToken } = await import("../src/modules/auth/utils/jwt");
  const env = loadEnv();
  env.OMBALA_API_TOKEN = undefined;
  env.EVOLUTION_API_KEY = undefined;
  const app = buildApp(env);
  await app.ready();

  const names: Record<string, string> = { 10010001: "Marta Exemplo", 10010002: "Rui Visitante", 10010003: "Ana Teste", 10010009: "Chefe Organização" };
  for (const [studentNumber, name] of Object.entries(names)) {
    await prisma.student.create({ data: { studentNumber, name, course: studentNumber === "10010002" ? "Direito" : "Engenharia Informática e Comunicações", classCode: "TDM", phone: `9230${studentNumber.slice(3)}`, profileExtra: { create: { consentSms: true, consentWhatsapp: true } } } as never });
  }
  // pessoas inventadas, para o filtro por curso, ano e turma ter o que cruzar
  const courses = ["Engenharia Informática", "Direito", "Gestão de Empresas", "Psicologia", "Arquitetura e Urbanismo", "Contabilidade e Auditoria", "Enfermagem", "Economia", "Ciência da Computação"];
  await prisma.student.createMany({ data: Array.from({ length: 180 }, (_, i) => ({
    studentNumber: String(20250000 + i), name: `Estudante Inventado ${i + 1}`, course: i % 23 === 0 ? null : courses[(i * i) % courses.length],
    classCode: i % 17 === 0 ? null : `T${"ABCD"[i % 4]}${(i % 5) + 1}`, curricularYear: i % 9 === 0 ? null : String((i % 5) + 1),
    institutionCode: i % 7 === 0 ? "ISPTEC" : "UOR", phone: i % 6 === 0 ? null : `92${String(4000000 + i)}`,
  })) as never });
  await prisma.adminAuthorizedStudent.create({ data: { studentNumber: "10010009", team: "Direção", role: "SUPER_ADMIN", permissions: "ALL" } as never });

  http.createServer(async (request, response) => {
    const url = request.url ?? "/";
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    if (url === "/api/auth/login") {
      const { studentNumber, password } = JSON.parse(body.toString());
      const student = await prisma.student.findFirst({ where: { studentNumber } });
      if (!student || password !== "teste") {
        response.writeHead(401, { "Content-Type": "application/json" });
        return response.end(JSON.stringify({ success: false, message: "Credenciais inválidas." }));
      }
      response.writeHead(200, { "Content-Type": "application/json", "Set-Cookie": [`uor_auth=${signStudentToken(student.id, studentNumber, env)}; Path=/; HttpOnly`, "uor_csrf=abc123; Path=/"] });
      return response.end(JSON.stringify({ success: true }));
    }
    if (url.startsWith("/api/")) {
      const result = await app.inject({ method: request.method as "GET", url: url.slice(4), headers: request.headers as Record<string, string>, payload: body.length ? body : undefined });
      if (result.statusCode >= 400) console.log(result.statusCode, request.method, url, result.payload.slice(0, 300));
      response.writeHead(result.statusCode, result.headers as http.OutgoingHttpHeaders);
      return response.end(result.rawPayload);
    }
    const file = path.join(APP, url === "/" ? "index.html" : decodeURIComponent(url.split("?")[0]));
    if (!file.startsWith(APP) || !existsSync(file)) { response.writeHead(404); return response.end(); }
    response.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    response.end(readFileSync(file));
  }).listen(5199, "127.0.0.1", () => console.log("pronto"));
}
main().catch((error) => { console.error(error); process.exit(1); });
