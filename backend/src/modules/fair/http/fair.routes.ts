import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { type Env } from "../../../config/env";
import { prisma } from "../../../shared/prisma";
import { recordAdminAudit } from "../../audit/application/audit.service";
import { adminGuard, requireAdminPermission } from "../../auth/http/admin.middleware";
import { authGuard } from "../../auth/http/auth.middleware";
import { recordExhibitorScoreAdjustment } from "../../exhibitor-scoring/application/exhibitor-scoring.service";
import { parseStoredExhibitorScoreConfig } from "../../exhibitor-scoring/application/exhibitor-scoring.config";
import { storeMediaDataUrl } from "../../media/application/media-storage";
import { getMarket, getMarketRanking, readWallet, setWalletInitial, tradeStock } from "../application/fair-market";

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
  walletState: z.enum(["OPEN", "PAUSED", "CLOSED"]),
  memoryPoints: z.number().int().min(0).max(500).nullable(),
  instagramUrl: z.string().url().startsWith("https://").max(300).nullable(),
  instagramPoints: z.number().int().min(0).max(100),
  theme: z.string().trim().max(200),
  address: z.string().trim().max(200),
  entry: z.string().trim().max(200),
  highlights: z.array(z.string().trim().min(1).max(120)).max(12),
  winnersPublished: z.boolean(),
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
  place: "Auditório da UOR", walletBalance: 10_000, teacherWalletBalance: null, walletState: "OPEN", memoryPoints: null,
  instagramUrl: "https://www.instagram.com/neic__uor/", instagramPoints: 10,
  theme: "Mesa de Debate e Feira de Informática Aplicada à Gestão", address: "Universidade Óscar Ribas, Campus Central",
  entry: "Gratuita, aberta a estudantes universitários",
  highlights: ["Debates sobre inovação, dados e gestão", "Feira de soluções tecnológicas", "Networking e workshops"], winnersPublished: false,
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
export const walletState = (event: FairEvent, now = new Date()) =>
  now.getTime() >= Date.parse(`${event.date}T${event.closesAt}:00+01:00`) ? "CLOSED" as const : event.walletState;

const luandaDay = (iso: string) => new Date(Date.parse(iso) + 3_600_000).toISOString().slice(0, 10);

/** Rondas que o motor de pontos aplica no dia da feira. */
async function readRounds(event: FairEvent) {
  const stored = await prisma.exhibitorScoreConfig.findFirst({ where: { eventKey: "main-event", active: true }, orderBy: { version: "desc" } });
  return (parseStoredExhibitorScoreConfig(stored).rounds ?? [])
    .filter((round) => round.status !== "DRAFT" && luandaDay(round.startsAt) === event.date)
    .map(({ key, label, multiplier, startsAt, endsAt }) => ({ key, label, multiplier, startsAt, endsAt }));
}

export async function fairRoutes(app: FastifyInstance, opts: { env: Env }) {
  const { env } = opts;

  /* Público: dados da feira, bolsa por projeto, memorial aprovado e respostas da equipa. */
  app.get("/", async () => {
    const [event, phases, voting] = await Promise.all([
      getFairEvent(), readSetting("phases", DEFAULT_PHASES),
      prisma.submissionConfig.findUnique({ where: { key: "default" }, select: { votingPaused: true } }),
    ]);
    return {
      event: { ...event, walletState: walletState(event) }, phases, rounds: await readRounds(event),
      votingPaused: voting?.votingPaused ?? true,
    };
  });

  /* Candidaturas desta edição. Só dados do grupo, sem nomes nem contactos de pessoas. */
  app.get("/entrants", async () => {
    const rows = await prisma.submission.findMany({
      where: { deletedAt: null, status: { in: ["PENDING", "APPROVED"] } }, orderBy: { id: "desc" }, take: 300,
      select: {
        id: true, type: true, status: true, name: true, description: true, area: true, course: true, stage: true, category: true,
        productType: true, teamSize: true, createdAt: true, bannerUrl: true, memberConfirmations: { select: { confirmedAt: true } },
      },
    });
    return rows.map(({ memberConfirmations, bannerUrl, ...row }) => ({
      ...row,
      // A imagem de quem ainda não foi aprovado não se mostra.
      bannerUrl: row.status === "APPROVED" ? bannerUrl : null,
      teamSize: Math.max(row.teamSize ?? 0, memberConfirmations.length, 1),
      confirmed: memberConfirmations.filter((member) => member.confirmedAt).length,
    }));
  });

  app.get("/market", async () => getMarket());
  app.get("/market/ranking", async () => getMarketRanking());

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

    /* O que esta conta já fez: votos com a ronda em que caíram, gostos e comentários. */
    own.get("/activity", async (request) => {
      const studentId = request.student!.id;
      const [votes, likes, comments, events] = await Promise.all([
        prisma.studentVote.findMany({ where: { studentId }, orderBy: { id: "asc" }, select: { submissionId: true, createdAt: true } }),
        prisma.studentLike.findMany({ where: { studentId }, select: { submissionId: true } }),
        prisma.studentComment.findMany({ where: { studentId }, select: { id: true, submissionId: true, createdAt: true } }),
        prisma.exhibitorScoreEvent.findMany({ where: { studentId, roundKey: { not: null } }, select: { submissionId: true, multiplier: true } }),
      ]);
      const multiplier = new Map(events.map((event) => [event.submissionId, event.multiplier]));
      return {
        votes: votes.map((vote) => ({ ...vote, multiplier: multiplier.get(vote.submissionId) ?? 1 })),
        likes: likes.map((like) => like.submissionId),
        comments,
      };
    });

    const wallet = async (studentId: number) => {
      const event = await getFairEvent();
      return { ...await readWallet(studentId, event.walletBalance), state: walletState(event) };
    };
    own.get("/wallet", async (request) => wallet(request.student!.id));

    /* Compra ou vende partes de um projeto. Sem valor, a venda é de tudo. */
    own.post("/wallet/:id/trade", {
      schema: { params: idParams, body: z.object({ side: z.enum(["BUY", "SELL"]), amount: z.number().int().min(1).max(100_000_000).optional() }) },
      config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
    }, async (request, reply) => {
      const submissionId = (request.params as { id: number }).id;
      const { side, amount } = request.body as { side: "BUY" | "SELL"; amount?: number };
      const studentId = request.student!.id;
      const event = await getFairEvent();
      const state = walletState(event);
      if (state !== "OPEN") return reply.code(409).send({ message: state === "PAUSED" ? "A bolsa está em pausa." : "A bolsa está fechada." });
      if (side === "BUY" && !amount) return reply.code(400).send({ message: "Escolhe quanto queres investir." });
      const project = await prisma.submission.findFirst({ where: { id: submissionId, status: "APPROVED", deletedAt: null }, select: { id: true } });
      if (!project && side === "BUY") return reply.code(404).send({ message: "Projeto não encontrado." });
      if (side === "BUY" && await isTeamMember(submissionId, studentId)) return reply.code(403).send({ message: "Não podes investir no teu próprio projeto." });
      const problem = await tradeStock({ studentId, submissionId, side, amount, initial: event.walletBalance });
      if (problem) return reply.code(409).send({ message: problem });
      return wallet(studentId);
    });

    /* Seguir o Instagram: conta uma vez, pela palavra da pessoa. */
    own.get("/instagram", async (request) => ({
      done: Boolean(await prisma.passportPointLedger.findUnique({ where: { businessKey: `fair-instagram:${request.student!.id}` }, select: { id: true } })),
    }));
    own.post("/instagram", async (request, reply) => {
      const event = await getFairEvent();
      if (!event.instagramUrl) return reply.code(409).send({ message: "Esta tarefa ainda não está aberta." });
      const student = await prisma.student.findUniqueOrThrow({ where: { id: request.student!.id }, select: { id: true, studentNumber: true, name: true, course: true } });
      const businessKey = `fair-instagram:${student.id}`;
      if (await prisma.passportPointLedger.findUnique({ where: { businessKey } })) return { done: true, points: 0 };
      // Inativa no catálogo: o site antigo não tem este ecrã.
      const mission = await prisma.passportMission.upsert({
        where: { key: "instagram-follow" }, update: {},
        create: { key: "instagram-follow", type: "SOCIAL", title: "Seguir o Instagram da feira", points: event.instagramPoints, active: false },
      });
      await prisma.passportPointLedger.create({ data: {
        businessKey, studentId: student.id, studentNumber: student.studentNumber, studentName: student.name, studentCourse: student.course,
        missionId: mission.id, sourceType: "SOCIAL", sourceId: "instagram", points: event.instagramPoints, reason: "Seguiu o Instagram da feira",
      } });
      return { done: true, points: event.instagramPoints };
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
      const wallet = await setWalletInitial(studentId, body.balance, body.isTeacher);
      if (!wallet) return reply.code(409).send({ message: "Esta pessoa já investiu mais do que esse saldo." });
      await recordAdminAudit({
        actorStudentNumber: actor(request), action: "fair.wallet", entityType: "FairWallet", entityId: studentId,
        summary: `Saldo da bolsa mudado para ${body.balance} Kz fictícios`,
      });
      return wallet;
    });

    admin.put("/admin/market/:id", {
      schema: { params: idParams, body: z.object({ suspended: z.boolean() }) }, config: requireAdminPermission(["VOTES"]),
    }, async (request) => {
      const submissionId = (request.params as { id: number }).id;
      const { suspended } = request.body as { suspended: boolean };
      const stock = await prisma.fairStock.upsert({ where: { submissionId }, update: { suspended }, create: { submissionId, suspended } });
      await recordAdminAudit({
        actorStudentNumber: actor(request), action: "fair.market", entityType: "FairStock", entityId: submissionId,
        summary: suspended ? "Projeto suspenso na bolsa" : "Projeto de volta à bolsa",
      });
      return stock;
    });
  });
}
