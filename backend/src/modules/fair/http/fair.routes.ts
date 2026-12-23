import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { type Env } from "../../../config/env";
import { prisma } from "../../../shared/prisma";
import { recordAdminAudit } from "../../audit/application/audit.service";
import { adminGuard, requireAdminPermission } from "../../auth/http/admin.middleware";
import { authGuard } from "../../auth/http/auth.middleware";
import { recordExhibitorScoreAdjustment } from "../../exhibitor-scoring/application/exhibitor-scoring.service";
import { storeMediaDataUrl } from "../../media/application/media-storage";

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const eventSchema = z.object({
  name: z.string().trim().min(3).max(120),
  edition: z.string().trim().max(60),
  date: dateOnly,
  opensAt: hour,
  closesAt: hour,
  place: z.string().trim().min(2).max(160),
  walletBalance: z.number().int().min(0).max(100_000_000),
  teacherWalletBalance: z.number().int().min(0).max(100_000_000).nullable(),
  walletOpen: z.boolean(),
  memoryPoints: z.number().int().min(0).max(500).nullable(),
  instagramUrl: z.string().url().max(300).nullable(),
});
const phasesSchema = z.object({
  phases: z.array(z.object({
    key: z.string().trim().min(1).max(40),
    title: z.string().trim().min(2).max(120),
    detail: z.string().trim().max(400),
    from: dateOnly.nullable(),
    to: dateOnly,
  })).max(20),
});

export type FairEvent = z.infer<typeof eventSchema>;

const DEFAULT_EVENT: FairEvent = {
  name: "Feira de Informática", edition: "2.ª edição", date: "2027-01-25", opensAt: "09:00", closesAt: "18:00",
  place: "Auditório da UOR", walletBalance: 10_000, teacherWalletBalance: null, walletOpen: true, memoryPoints: null,
  instagramUrl: null,
};
const DEFAULT_PHASES: z.infer<typeof phasesSchema>["phases"] = [
  { key: "inscricoes", title: "Inscrições abertas", detail: "Submete o teu projeto, negócio ou produto.", from: null, to: "2027-01-02" },
  { key: "aprovacao", title: "Aprovação", detail: "A organização analisa as candidaturas.", from: "2027-01-02", to: "2027-01-04" },
  { key: "formacao", title: "Formação", detail: "Sessões de preparação para os expositores aprovados.", from: "2027-01-05", to: "2027-01-15" },
];

async function readSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await prisma.fairSetting.findUnique({ where: { key } });
  return row ? JSON.parse(row.valueJson) as T : fallback;
}

export const getFairEvent = async (): Promise<FairEvent> => ({ ...DEFAULT_EVENT, ...await readSetting<Partial<FairEvent>>("event", {}) });

async function writeSetting(key: string, value: unknown, actor: string) {
  const data = { valueJson: JSON.stringify(value), updatedByStudentNumber: actor };
  await prisma.fairSetting.upsert({ where: { key }, update: data, create: { key, ...data } });
  await recordAdminAudit({
    actorStudentNumber: actor, action: `fair.${key}`, entityType: "FairSetting", entityId: key,
    summary: key === "event" ? "Dados da feira alterados" : "Fases até à feira alteradas",
  });
}

const actor = (request: FastifyRequest) => request.student?.studentNumber ?? `jury-${request.jury?.id ?? 0}`;
const idParams = z.object({ id: z.coerce.number().int().positive() });

const isTeamMember = async (submissionId: number, studentId: number) => Boolean(await prisma.submission.findFirst({
  where: {
    id: submissionId, deletedAt: null, status: "APPROVED",
    OR: [{ studentId }, { memberConfirmations: { some: { studentId, confirmedAt: { not: null } } } }],
  },
  select: { id: true },
}));

/** A bolsa fecha à hora de fecho da feira, em Luanda (UTC+1). */
export const walletIsOpen = (event: FairEvent, now = new Date()) =>
  event.walletOpen && now.getTime() < Date.parse(`${event.date}T${event.closesAt}:00+01:00`);

async function readWallet(studentId: number, event: FairEvent) {
  const [wallet, investments] = await Promise.all([
    prisma.fairWallet.findUnique({ where: { studentId } }),
    prisma.fairInvestment.findMany({ where: { studentId }, select: { submissionId: true, amount: true } }),
  ]);
  const balance = wallet?.balance ?? event.walletBalance;
  const invested = investments.reduce((sum, item) => sum + item.amount, 0);
  return { balance, invested, available: balance - invested, isTeacher: wallet?.isTeacher ?? false, isOpen: walletIsOpen(event), investments };
}

export async function fairRoutes(app: FastifyInstance, opts: { env: Env }) {
  const { env } = opts;

  /* Público: dados da feira, bolsa por projeto, memorial aprovado e respostas da equipa. */
  app.get("/", async () => {
    const [event, phases] = await Promise.all([getFairEvent(), readSetting("phases", DEFAULT_PHASES)]);
    return { event, phases };
  });

  app.get("/market", async () => {
    const rows = await prisma.fairInvestment.groupBy({ by: ["submissionId"], _sum: { amount: true }, _count: { studentId: true } });
    return rows
      .map((row) => ({ submissionId: row.submissionId, total: row._sum.amount ?? 0, investors: row._count.studentId }))
      .sort((a, b) => b.total - a.total);
  });

  app.get("/memories", async () => prisma.fairMemory.findMany({
    where: { status: "APPROVED" }, orderBy: { id: "desc" }, take: 500,
    select: { id: true, submissionId: true, moment: true, caption: true, mediaUrl: true, points: true, createdAt: true },
  }));

  app.get("/comment-replies", {
    schema: { querystring: z.object({ submissionId: z.coerce.number().int().positive() }) },
  }, async (request) => {
    const { submissionId } = request.query as { submissionId: number };
    const comments = await prisma.studentComment.findMany({ where: { submissionId }, select: { id: true } });
    return prisma.fairCommentReply.findMany({
      where: { commentId: { in: comments.map((comment) => comment.id) } },
      select: { commentId: true, content: true, createdAt: true },
    });
  });

  app.register(async (own) => {
    own.register(authGuard, { env });
    own.addHook("preHandler", async (request, reply) => {
      if (!request.student) return reply.code(401).send({ message: "Entra com a tua conta de estudante." });
    });

    own.get("/wallet", async (request) => readWallet(request.student!.id, await getFairEvent()));

    /* Põe, muda ou retira (0) o valor investido num projeto. */
    own.put("/wallet/:id", {
      schema: { params: idParams, body: z.object({ amount: z.number().int().min(0).max(100_000_000) }) },
    }, async (request, reply) => {
      const submissionId = (request.params as { id: number }).id;
      const { amount } = request.body as { amount: number };
      const studentId = request.student!.id;
      const event = await getFairEvent();
      if (!walletIsOpen(event)) return reply.code(409).send({ message: "A bolsa está fechada." });
      const project = await prisma.submission.findFirst({ where: { id: submissionId, status: "APPROVED", deletedAt: null }, select: { id: true } });
      if (!project) return reply.code(404).send({ message: "Projeto não encontrado." });
      if (await isTeamMember(submissionId, studentId)) return reply.code(403).send({ message: "Não podes investir no teu próprio projeto." });
      await prisma.fairWallet.upsert({ where: { studentId }, update: {}, create: { studentId, balance: event.walletBalance } });
      const accepted = await prisma.$transaction(async (tx) => {
        // Bloqueia a carteira: dois pedidos ao mesmo tempo não gastam o mesmo saldo.
        const wallet = await tx.fairWallet.update({ where: { studentId }, data: { updatedAt: new Date() } });
        const others = await tx.fairInvestment.aggregate({ where: { studentId, submissionId: { not: submissionId } }, _sum: { amount: true } });
        if ((others._sum.amount ?? 0) + amount > wallet.balance) return false;
        if (amount === 0) await tx.fairInvestment.deleteMany({ where: { studentId, submissionId } });
        else {
          await tx.fairInvestment.upsert({
            where: { studentId_submissionId: { studentId, submissionId } }, update: { amount }, create: { studentId, submissionId, amount },
          });
        }
        return true;
      });
      if (!accepted) return reply.code(409).send({ message: "Não tens saldo que chegue." });
      return readWallet(studentId, event);
    });

    own.get("/memories/mine", async (request) => prisma.fairMemory.findMany({
      where: { studentId: request.student!.id }, orderBy: { id: "desc" }, take: 100,
      select: { id: true, submissionId: true, moment: true, caption: true, mediaUrl: true, status: true, points: true, reviewNote: true, createdAt: true },
    }));

    own.post("/memories", {
      schema: { body: z.object({
        submissionId: z.number().int().positive(),
        moment: z.string().trim().min(2).max(80),
        caption: z.string().trim().max(280).default(""),
        dataUrl: z.string().regex(/^data:image\/(png|jpe?g|webp);base64,/).max(8_500_000),
      }) },
      bodyLimit: 10 * 1024 * 1024,
      config: { rateLimit: { max: 20, timeWindow: "10 minutes" } },
    }, async (request, reply) => {
      const body = request.body as { submissionId: number; moment: string; caption: string; dataUrl: string };
      const studentId = request.student!.id;
      if (!await isTeamMember(body.submissionId, studentId)) return reply.code(403).send({ message: "Só a equipa do projeto junta fotografias ao memorial." });
      const count = await prisma.fairMemory.count({ where: { submissionId: body.submissionId, status: { not: "REJECTED" } } });
      if (count >= 40) return reply.code(409).send({ message: "O memorial deste projeto já tem 40 fotografias." });
      let mediaUrl: string;
      try {
        mediaUrl = (await storeMediaDataUrl(env, body.dataUrl, { purpose: "fair-memories" })).url;
      } catch (error) {
        return reply.code(400).send({ message: error instanceof Error ? error.message : "Fotografia inválida." });
      }
      return reply.code(201).send(await prisma.fairMemory.create({
        data: { submissionId: body.submissionId, studentId, moment: body.moment, caption: body.caption, mediaUrl },
      }));
    });

    own.put("/comment-replies/:id", {
      schema: { params: idParams, body: z.object({ content: z.string().trim().min(1).max(600) }) },
      config: { rateLimit: { max: 30, timeWindow: "10 minutes" } },
    }, async (request, reply) => {
      const commentId = (request.params as { id: number }).id;
      const { content } = request.body as { content: string };
      const comment = await prisma.studentComment.findUnique({ where: { id: commentId }, select: { submissionId: true } });
      if (!comment) return reply.code(404).send({ message: "Comentário não encontrado." });
      if (!await isTeamMember(comment.submissionId, request.student!.id)) return reply.code(403).send({ message: "Só a equipa do projeto responde." });
      const data = { content, studentId: request.student!.id };
      return prisma.fairCommentReply.upsert({ where: { commentId }, update: data, create: { commentId, ...data } });
    });
  });

  app.register(async (admin) => {
    admin.register(authGuard, { env });
    admin.register(adminGuard);

    admin.put("/admin/event", { schema: { body: eventSchema }, config: requireAdminPermission(["EVENTO"]) }, async (request, reply) => {
      const body = request.body as FairEvent;
      if (body.opensAt >= body.closesAt) return reply.code(400).send({ message: "A feira tem de fechar depois de abrir." });
      await writeSetting("event", body, actor(request));
      return body;
    });

    admin.put("/admin/phases", { schema: { body: phasesSchema }, config: requireAdminPermission(["SCHEDULE"]) }, async (request, reply) => {
      const { phases } = request.body as z.infer<typeof phasesSchema>;
      if (phases.some((phase) => phase.from && phase.from > phase.to)) return reply.code(400).send({ message: "Uma fase acaba antes de começar." });
      await writeSetting("phases", phases, actor(request));
      return { phases };
    });

    admin.get("/admin/memories", { config: requireAdminPermission(["SUBMISSIONS"]) }, async () => {
      const memories = await prisma.fairMemory.findMany({ orderBy: { id: "desc" }, take: 500 });
      const projects = await prisma.submission.findMany({ where: { id: { in: memories.map((item) => item.submissionId) } }, select: { id: true, name: true } });
      return memories.map((item) => ({ ...item, projectName: projects.find((project) => project.id === item.submissionId)?.name ?? "Projeto removido" }));
    });

    admin.post("/admin/memories/:id/review", {
      schema: { params: idParams, body: z.object({ approve: z.boolean(), note: z.string().trim().max(300).optional() }) },
      config: requireAdminPermission(["SUBMISSIONS"]),
    }, async (request, reply) => {
      const { id } = request.params as { id: number };
      const { approve, note } = request.body as { approve: boolean; note?: string };
      const points = approve ? (await getFairEvent()).memoryPoints ?? 0 : 0;
      const changed = await prisma.fairMemory.updateMany({
        where: { id, status: "PENDING" },
        data: { status: approve ? "APPROVED" : "REJECTED", points, reviewNote: note || null, reviewedAt: new Date(), reviewedByStudentNumber: actor(request) },
      });
      if (!changed.count) return reply.code(409).send({ message: "Esta fotografia já foi decidida." });
      const memory = await prisma.fairMemory.findUniqueOrThrow({ where: { id } });
      if (points > 0) {
        try {
          await recordExhibitorScoreAdjustment({
            submissionId: memory.submissionId, action: "EXHIBITOR_MISSION", sourceType: "FAIR_MEMORY", sourceId: String(id), points,
            reason: "Fotografia aprovada no memorial", actorStudentId: request.student?.id ?? null, createdByStudentNumber: actor(request),
          });
        } catch (error) {
          // Projetos fora do concurso entram no memorial, mas sem pontos.
          request.log.warn({ err: error, memoryId: id }, "memory points not awarded");
          await prisma.fairMemory.update({ where: { id }, data: { points: 0 } });
          memory.points = 0;
        }
      }
      await recordAdminAudit({
        actorStudentNumber: actor(request), action: approve ? "fair.memory.approve" : "fair.memory.reject", entityType: "FairMemory",
        entityId: id, summary: approve ? `Fotografia do memorial aprovada, ${memory.points} pontos` : "Fotografia do memorial recusada",
      });
      return memory;
    });

    admin.put("/admin/wallets/:studentNumber", {
      schema: {
        params: z.object({ studentNumber: z.string().trim().min(1).max(40) }),
        body: z.object({ balance: z.number().int().min(0).max(100_000_000), isTeacher: z.boolean() }),
      },
      config: requireAdminPermission(["VOTES"]),
    }, async (request, reply) => {
      const { studentNumber } = request.params as { studentNumber: string };
      const body = request.body as { balance: number; isTeacher: boolean };
      const matches = await prisma.student.findMany({ where: { studentNumber, deletedAt: null }, select: { id: true }, take: 2 });
      if (matches.length !== 1) return reply.code(matches.length ? 409 : 404).send({ message: matches.length ? "Este número existe em mais de uma instituição." : "Conta não encontrada." });
      const studentId = matches[0].id;
      const wallet = await prisma.fairWallet.upsert({ where: { studentId }, update: body, create: { studentId, ...body } });
      await recordAdminAudit({
        actorStudentNumber: actor(request), action: "fair.wallet", entityType: "FairWallet", entityId: studentId,
        summary: `Saldo da bolsa mudado para ${body.balance} Kz fictícios`,
      });
      return wallet;
    });
  });
}
