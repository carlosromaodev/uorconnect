/**
 * Percorre as mensagens pagas, a bolsa, o memorial e os dados da feira numa base Postgres descartável em memória.
 * Correr: node node_modules/tsx/dist/cli.mjs test/fair-app.integration.ts
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

let failures = 0;
let checks = 0;
function check(name: string, ok: boolean, extra?: unknown) {
  checks += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? "ok  " : "FALHA"} ${name}${ok ? "" : ` ${JSON.stringify(extra)}`}`);
}

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

async function main() {
  const port = 54329;
  const db = await PGlite.create();
  await db.exec("CREATE ROLE uor_runtime;");
  const sql = (from: string[], to: string[]) => execFileSync(process.execPath, [
    "node_modules/prisma/build/index.js", "migrate", "diff", ...from, ...to, "--script",
  ], { encoding: "utf8", maxBuffer: 50_000_000, stdio: ["ignore", "pipe", "ignore"] });
  const full = readFileSync("prisma/schema.deploy.prisma", "utf8");
  const cut = full.indexOf("/// Preço, referência e estado");
  const dir = mkdtempSync(path.join(tmpdir(), "uor-fair-"));
  const { writeFileSync } = await import("node:fs");
  const oldSchema = path.join(dir, "old.prisma");
  writeFileSync(oldSchema, full.slice(0, cut));
  await db.exec(sql(["--from-empty"], ["--to-schema", oldSchema]));
  const migration = readFileSync("prisma/migrations/20261223110000_fair_app/migration.sql", "utf8");
  await db.exec(migration);
  await db.exec(migration); // correr duas vezes não estraga nada
  check("a migração corre e pode repetir-se", true);

  // Colunas criadas pela migração contra as que o Prisma espera.
  const expected = sql(["--from-schema", oldSchema], ["--to-schema", "prisma/schema.deploy.prisma"]);
  const wanted = [...expected.matchAll(/CREATE TABLE "(\w+)" \(([\s\S]*?)\n\);/g)].flatMap(([, table, body]) =>
    [...body.matchAll(/^\s+"(\w+)" (DOUBLE PRECISION|\S+)( NOT NULL)?/gm)].map(([, column, , notNull]) => `${table}.${column}.${notNull ? "NO" : "YES"}`));
  const real = await db.query<{ k: string }>("select table_name||'.'||column_name||'.'||is_nullable as k from information_schema.columns where table_schema='public'");
  const have = new Set(real.rows.map((row) => row.k));
  check("as tabelas são iguais às do esquema", wanted.length > 50 && wanted.every((item) => have.has(item)), wanted.filter((item) => !have.has(item)));

  const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1" });
  await server.start();
  Object.assign(process.env, {
    DATABASE_PROVIDER: "postgresql", DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`,
    PGPOOL_MAX: "1", PGPOOL_MIN: "0", JWT_SECRET: "segredo-de-teste-com-mais-de-32-caracteres", MEDIA_STORAGE_DIR: dir, NODE_ENV: "test",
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

  const student = (studentNumber: string, extra: object = {}, consent = { consentSms: true, consentWhatsapp: true }) => prisma.student.create({
    data: { studentNumber, name: `Pessoa ${studentNumber}`, course: "Direito", classCode: "TDM", phone: `92300${studentNumber}`, ...extra, profileExtra: { create: consent } } as never,
  });
  const owner = await student("1001");
  const visitor = await student("1002");
  await student("1003", { classCode: "TDN" });
  await student("1004", {}, { consentSms: false, consentWhatsapp: false });
  await student("1005", { phone: "923001002" }); // mesmo telefone que 1002
  const boss = await student("1009", { phone: null });
  await prisma.adminAuthorizedStudent.create({ data: { studentNumber: "1009", team: "Direção", role: "SUPER_ADMIN", permissions: "ALL" } as never });
  const project = await prisma.submission.create({
    data: { name: "Projeto de teste", type: "PROJECT", status: "APPROVED", leader: { create: { email: "teste@example.test" } }, student: { connect: { id: owner.id } }, area: "Informática", course: "Engenharia Informática", description: "x", members: "[]", referenceCode: "TESTE-1", teamSize: 1, leaderName: "x", leaderPhone: "923001001", leaderEmail: "teste@example.test", stage: "x", needs: "", paymentProof: "", agreeRules: true } as never,
  });

  const call = async (who: { id: number; studentNumber: string } | null, method: string, url: string, payload?: object) => {
    const response = await app.inject({
      method: method as "GET", url, payload,
      headers: who ? { authorization: `Bearer ${signStudentToken(who.id, who.studentNumber, env)}` } : {},
    });
    let body: any = null;
    try { body = response.json(); } catch { body = response.rawPayload; }
    return { status: response.statusCode, body, headers: response.headers };
  };
  const M = "/exhibitor-messages";
  const draft = { submissionId: project.id, channel: "SMS", message: "Olá {nome}, visita a nossa banca na feira.", filter: { courses: ["Direito"] }, sendWhen: "NOW" };

  check("sem sessão não entra", (await call(null, "GET", `${M}/config`)).status === 401);
  let r = await call(owner, "GET", `${M}/config`);
  check("começa fechado, com a referência certa", r.body.isOpen === false && r.body.paymentReference === "10.116" && r.body.paymentPhone === "937624785", r.body);
  r = await call(owner, "POST", `${M}/orders`, draft);
  check("sem preço não se pede", r.status === 409, r);
  check("um estudante não muda preços", (await call(owner, "PUT", `${M}/admin/config`, { isOpen: true, smsUnitPrice: 1, whatsappUnitPrice: 1, paymentReference: "x1", paymentPhone: "937624785" })).status === 403);
  r = await call(boss, "PUT", `${M}/admin/config`, { isOpen: true, smsUnitPrice: 10, whatsappUnitPrice: null, paymentReference: "10.116", paymentPhone: "937624785" });
  check("a administração define o preço", r.status === 200, r);
  r = await call(owner, "GET", `${M}/audience?submissionId=${project.id}`);
  const tdm = r.body.cells?.find((cell: any) => cell.classCode === "TDM");
  check("grupos só com totais", tdm?.registered === 5 && tdm?.reachable === 3 && !JSON.stringify(r.body).includes("Pessoa") && !JSON.stringify(r.body).includes("92300"), r.body);
  check("quem não é da equipa não vê grupos", (await call(visitor, "GET", `${M}/audience?submissionId=${project.id}`)).status === 403);
  check("quem não é da equipa não pede", (await call(visitor, "POST", `${M}/orders`, draft)).status === 404);
  r = await call(owner, "POST", `${M}/quote`, draft);
  check("orçamento: 4 pessoas, 40 Kz, sem exigir autorização", r.body.recipients === 4 && r.body.total === 40, r.body);
  r = await call(owner, "POST", `${M}/quote`, { ...draft, filter: { institutions: ["UOR"], courses: ["Direito"], years: [""], classCodes: ["TDN"] } });
  check("o filtro cruza curso, ano e turma", r.body.recipients === 1, r.body);
  check("cruzamento sem ninguém é recusado", (await call(owner, "POST", `${M}/quote`, { ...draft, filter: { courses: ["Direito"], years: ["4"] } })).status === 400);
  check("só a administração vê o filtro da organização", (await call(owner, "GET", `${M}/admin/audience`)).status === 403 && (await call(boss, "GET", `${M}/admin/audience`)).body.cells.length > 0);
  r = await call(boss, "POST", "/sms/admin/preview", { audience: { type: "STUDENT_FILTER", studentFilter: { courses: ["Direito"], classCodes: ["TDN"] } } });
  const found = await call(boss, "POST", "/auth/students/search", { filter: { classCodes: ["TDN"] }, search: "pessoa 100" });
  check("a procura de estudantes cruza texto e filtro", found.body.total === 1 && found.body.items[0].studentNumber === "1003", found.body);
  check("um estudante não procura outros", (await call(owner, "POST", "/auth/students/search", {})).status === 403);
  check("as mensagens da organização usam o mesmo filtro", r.body.totalRecipients === 1, r.body);
  check("WhatsApp sem preço fica fechado", (await call(owner, "POST", `${M}/quote`, { ...draft, channel: "WHATSAPP" })).status === 409);
  r = await call(owner, "POST", `${M}/orders`, { ...draft, totalAmount: 1 });
  const order = r.body;
  check("pedido criado, o preço é do servidor", r.status === 201 && order.totalAmount === 40 && order.status === "AWAITING_PROOF", r);
  check("sem comprovativo não se aprova", (await call(boss, "POST", `${M}/admin/orders/${order.id}/approve`)).status === 409);
  check("outra pessoa não envia comprovativo", (await call(visitor, "POST", `${M}/orders/${order.id}/proof`, { name: "a.png", dataUrl: PNG })).status === 404);
  check("ficheiro de outro tipo é recusado", (await call(owner, "POST", `${M}/orders/${order.id}/proof`, { name: "a.html", dataUrl: "data:text/html;base64,PGI+" })).status === 400);
  r = await call(owner, "POST", `${M}/orders/${order.id}/proof`, { name: "comprovativo.png", dataUrl: PNG });
  check("comprovativo entra na lista de espera", r.status === 200 && r.body.status === "PENDING_REVIEW" && r.body.hasProof && !("proofUrl" in r.body), r);
  check("não se cancela depois de pagar", (await call(owner, "DELETE", `${M}/orders/${order.id}`)).status === 409);
  r = await call(boss, "GET", `${M}/admin/orders`);
  check("a administração vê quem pagou", r.body[0]?.projectName === "Projeto de teste" && r.body[0]?.requestedBy === "Pessoa 1001", r.body);
  r = await call(boss, "GET", `${M}/admin/orders/${order.id}/proof`);
  check("a administração abre o comprovativo", r.status === 200 && String(r.headers["content-type"]).startsWith("image/"), r.status);
  check("um estudante não abre o comprovativo da administração", (await call(visitor, "GET", `${M}/admin/orders/${order.id}/proof`)).status === 403);
  const stored = await prisma.exhibitorMessageOrder.findUniqueOrThrow({ where: { id: order.id } });
  const direct = await call(null, "GET", stored.proofUrl!.replace(/^\/api/, ""));
  check("o ficheiro não abre pela ligação pública", direct.status >= 400, direct.status);
  r = await call(boss, "POST", `${M}/admin/orders/${order.id}/reject`, { reason: "Valor diferente", about: "PAYMENT" });
  check("recusa do pagamento com motivo", r.body.status === "PROOF_REJECTED" && r.body.reviewNote === "Valor diferente", r.body);
  await call(owner, "POST", `${M}/orders/${order.id}/proof`, { name: "c2.png", dataUrl: PNG });
  r = await call(boss, "POST", `${M}/admin/orders/${order.id}/reject`, { reason: "Muda o texto", about: "MESSAGE" });
  check("recusa do texto mantém o pagamento", r.body.status === "MESSAGE_REJECTED" && r.body.paymentConfirmedAt, r.body);
  check("texto mais caro é recusado", (await call(owner, "PATCH", `${M}/orders/${order.id}/message`, { message: "palavra ".repeat(40) })).status === 400);
  r = await call(owner, "PATCH", `${M}/orders/${order.id}/message`, { message: "Olá {nome}, passa pela nossa banca." });
  check("texto corrigido volta à espera", r.body.status === "PENDING_REVIEW", r.body);
  r = await call(boss, "POST", `${M}/admin/orders/${order.id}/approve`);
  check("aprovação", r.status === 200, r);
  check("não se aprova duas vezes", (await call(boss, "POST", `${M}/admin/orders/${order.id}/approve`)).status === 409);
  await new Promise((resolve) => setTimeout(resolve, 600));
  let now = await prisma.exhibitorMessageOrder.findUniqueOrThrow({ where: { id: order.id } });
  check("sem serviço de SMS fica aprovado e explica", now.status === "APPROVED" && now.sendError === "O serviço de SMS ainda não está ligado.", now);

  // Serviço de SMS simulado: nenhuma mensagem sai da máquina.
  const sent: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    sent.push(String(init?.body));
    return new Response(JSON.stringify({ id: "x" }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  env.OMBALA_API_TOKEN = "teste";
  env.OMBALA_SMS_DEFAULT_SENDER = "UOR";
  await prisma.studentProfileExtra.updateMany({ where: { student: { studentNumber: "1003" } }, data: { consentSms: false } });
  await Promise.all([1, 2, 3].map(() => call(boss, "POST", `${M}/admin/orders/${order.id}/send`)));
  await new Promise((resolve) => setTimeout(resolve, 7_000));
  now = await prisma.exhibitorMessageOrder.findUniqueOrThrow({ where: { id: order.id } });
  check("envia uma vez a cada pessoa do filtro", sent.length === 4 && now.status === "SENT" && now.successCount === 4, { sent, now });
  globalThis.fetch = realFetch;

  r = await call(null, "GET", "/fair");
  check("dados da feira por defeito", r.body.event?.date === "2027-01-25" && r.body.phases?.[0]?.to === "2027-01-02", r.body);
  check("um estudante não muda a feira", (await call(owner, "PUT", "/fair/admin/event", r.body.event)).status === 403);
  const event = { ...r.body.event, memoryPoints: 5 };
  check("horário trocado é recusado", (await call(boss, "PUT", "/fair/admin/event", { ...event, opensAt: "19:00" })).status === 400);
  check("a administração muda a feira", (await call(boss, "PUT", "/fair/admin/event", event)).status === 200);
  check("a administração muda as fases", (await call(boss, "PUT", "/fair/admin/phases", { phases: r.body.phases })).status === 200);

  r = await call(null, "GET", "/fair/entrants");
  check("lista de inscritos sem dados de pessoas", r.body.length >= 1 && r.body[0].confirmed >= 0 && !/leader|members|phone|student/i.test(JSON.stringify(Object.keys(r.body[0]))), r.body);

  const W = `/fair/wallet/${project.id}/trade`;
  r = await call(visitor, "GET", "/fair/wallet");
  check("carteira com 10 000", r.body.cash === 10_000 && r.body.value === 10_000 && r.body.state === "OPEN", r.body);
  r = await call(visitor, "POST", W, { side: "BUY", amount: 6_000 });
  check("investir desconta e não cria dinheiro", r.body.cash === 4_000 && Math.abs(r.body.value - 10_000) <= 1, r.body);
  check("não passa do saldo", (await call(visitor, "POST", W, { side: "BUY", amount: 4_001 })).status === 409);
  check("a equipa não investe em si", (await call(owner, "POST", W, { side: "BUY", amount: 10 })).status === 403);
  const third = await prisma.student.findFirstOrThrow({ where: { studentNumber: "1003" } });
  await call(third, "POST", W, { side: "BUY", amount: 10_000 });
  r = await call(visitor, "GET", "/fair/wallet");
  check("sobe quando outros investem", r.body.value > 10_010, r.body);
  r = await call(null, "GET", "/fair/market");
  check("a bolsa mostra preço e subida", r.body[0]?.price > 100 && r.body[0]?.growth > 0 && r.body[0]?.investors === 2 && r.body[0]?.history.length === 2, r.body);
  r = await call(null, "GET", "/fair/market/ranking");
  check("a classificação esconde quem não autorizou", r.body[0]?.growth > 0 && r.body.every((row: any) => row.name === null), r.body);
  await prisma.studentProfileExtra.updateMany({ where: { studentId: visitor.id }, data: { consentPublicProfile: true } });
  check("e mostra quem autorizou", (await call(null, "GET", "/fair/market/ranking")).body[0]?.name === "Pessoa 1002");
  r = await call(visitor, "POST", W, { side: "SELL", amount: 1_000 });
  check("vende uma parte", r.body.cash === 5_000 && r.body.positions.length === 1, r.body);
  r = await call(visitor, "POST", W, { side: "SELL" });
  check("vende tudo", r.body.positions.length === 0 && r.body.cash > 10_000 && r.body.movements.length === 3, r.body);
  const before = r.body.cash;
  for (let turn = 0; turn < 5; turn += 1) {
    await call(visitor, "POST", W, { side: "BUY", amount: 9_000 });
    r = await call(visitor, "POST", W, { side: "SELL" });
  }
  check("comprar e vender sozinho não dá lucro", r.body.cash <= before && r.body.cash >= before - 5, { before, after: r.body.cash });
  const both = await Promise.all([1, 2].map(() => call(visitor, "POST", W, { side: "BUY", amount: 9_000 })));
  check("dois pedidos ao mesmo tempo não gastam o mesmo saldo", both.filter((item) => item.status === 200).length === 1, both.map((item) => item.status));
  check("um estudante não suspende", (await call(visitor, "PUT", `/fair/admin/market/${project.id}`, { suspended: true })).status === 403);
  await call(boss, "PUT", `/fair/admin/market/${project.id}`, { suspended: true });
  check("projeto suspenso não se negoceia", (await call(visitor, "POST", W, { side: "SELL" })).status === 409);
  await call(boss, "PUT", `/fair/admin/market/${project.id}`, { suspended: false });
  await call(boss, "PUT", "/fair/admin/event", { ...event, walletState: "PAUSED" });
  check("a pausa trava tudo", (await call(visitor, "POST", W, { side: "SELL" })).body.message === "A bolsa está em pausa.");
  await call(boss, "PUT", "/fair/admin/event", { ...event, instagramUrl: "https://www.instagram.com/feira" });
  check("a administração dá saldo maior a um professor", (await call(boss, "PUT", "/fair/admin/wallets/1002", { balance: 50_000, isTeacher: true })).status === 200);
  r = await call(visitor, "GET", "/fair/wallet");
  check("o professor vê o saldo maior", r.body.initial === 50_000 && r.body.value > 49_000 && r.body.isTeacher, r.body);
  check("não baixa o saldo abaixo do investido", (await call(boss, "PUT", "/fair/admin/wallets/1002", { balance: 100, isTeacher: true })).status === 409);

  r = await call(visitor, "POST", "/fair/instagram", {});
  check("seguir o Instagram dá pontos", r.body.points === 10, r.body);
  check("mas só uma vez", (await call(visitor, "POST", "/fair/instagram", {})).body.points === 0);

  check("só a equipa junta fotografias", (await call(visitor, "POST", "/fair/memories", { submissionId: project.id, moment: "Montagem", dataUrl: PNG })).status === 403);
  r = await call(owner, "POST", "/fair/memories", { submissionId: project.id, moment: "Montagem", caption: "A banca", dataUrl: PNG });
  check("fotografia espera aprovação", r.status === 201 && r.body.status === "PENDING", r);
  check("não aparece antes de aprovada", (await call(null, "GET", "/fair/memories")).body.length === 0);
  r = await call(boss, "POST", `/fair/admin/memories/${r.body.id}/review`, { approve: true });
  const score = await prisma.exhibitorScoreEvent.findMany({ where: { sourceType: "FAIR_MEMORY" } });
  check("aprovada dá os pontos definidos", r.body.status === "APPROVED" && r.body.points === 5 && score.length === 1 && score[0].points === 5, { r: r.body, score });
  check("aparece depois de aprovada", (await call(null, "GET", "/fair/memories")).body.length === 1);
  const comment = await prisma.studentComment.create({ data: { studentId: visitor.id, submissionId: project.id, content: "Gostei" } });
  check("só a equipa responde", (await call(visitor, "PUT", `/fair/comment-replies/${comment.id}`, { content: "Olá" })).status === 403);
  check("a equipa responde", (await call(owner, "PUT", `/fair/comment-replies/${comment.id}`, { content: "Obrigado" })).status === 200);
  check("a resposta aparece", (await call(null, "GET", `/fair/comment-replies?submissionId=${project.id}`)).body[0]?.content === "Obrigado");
  await prisma.studentVote.create({ data: { studentId: visitor.id, submissionId: project.id } });
  r = await call(visitor, "GET", "/fair/activity");
  check("a conta recorda votos e comentários", r.body.votes?.[0]?.submissionId === project.id && r.body.votes[0].multiplier === 1 && r.body.comments.length === 1, r.body);
  check("cada decisão fica na auditoria", await prisma.adminAuditLog.count({ where: { action: { startsWith: "exhibitor_messages." } } }) >= 4);

  console.log(`\n${checks - failures} de ${checks} certas`);
  await app.close();
  process.exit(failures ? 1 : 0);
}

main().catch((error) => { console.error(error); process.exit(1); });
