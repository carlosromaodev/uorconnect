import { randomInt } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { type Env } from "../../../config/env";
import { prisma } from "../../../shared/prisma";
import { recordAdminAudit } from "../../audit/application/audit.service";
import { adminGuard, setDefaultAdminPermission } from "../../auth/http/admin.middleware";
import { authGuard } from "../../auth/http/auth.middleware";
import { resolveStoredMediaFile, storeMediaDataUrl } from "../../media/application/media-storage";
import { normalizeSender, OmbalaClient, sendWithBackoff, validateSmsMessagePolicy } from "../../sms/http/sms.routes";
import { sendOperationalWhatsApp } from "../../whatsapp/http/whatsapp.routes";
import {
  type AudienceGroup,
  matchesAudience,
  type MessageChannel,
  normalizeAngolanPhone,
  quoteMessage,
  renderExhibitorMessage,
} from "../application/message-cost";

const idParams = z.object({ id: z.coerce.number().int().positive() });
const projectQuery = z.object({ submissionId: z.coerce.number().int().positive() });
const groupSchema = z.object({ course: z.string().min(1).max(200), classCode: z.string().max(80).nullable().optional() });
const draftSchema = z.object({
  submissionId: z.number().int().positive(),
  channel: z.enum(["SMS", "WHATSAPP"]),
  message: z.string().trim().min(10).max(480),
  groups: z.array(groupSchema).min(1).max(400),
  sendWhen: z.enum(["NOW", "TOMORROW"]).default("NOW"),
});
const proofSchema = z.object({
  name: z.string().trim().min(1).max(160),
  dataUrl: z.string().regex(/^data:(image\/(png|jpe?g|webp)|application\/pdf);base64,/).max(9_000_000),
});
const configSchema = z.object({
  isOpen: z.boolean(),
  smsUnitPrice: z.number().int().min(1).max(10_000).nullable(),
  whatsappUnitPrice: z.number().int().min(1).max(10_000).nullable(),
  paymentReference: z.string().trim().min(2).max(40),
  paymentPhone: z.string().trim().min(6).max(20),
});

const OPEN_FOR_PROOF = ["AWAITING_PROOF", "PROOF_REJECTED"];
const sending = new Set<number>();
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getConfig() {
  return prisma.exhibitorMessageConfig.upsert({ where: { key: "default" }, update: {}, create: { key: "default" } });
}

/** Só o responsável e os membros confirmados do projeto usam as mensagens. */
async function exhibitorProject(submissionId: number, student: { id: number }) {
  return prisma.submission.findFirst({
    where: {
      id: submissionId,
      deletedAt: null,
      OR: [
        { studentId: student.id },
        { memberConfirmations: { some: { studentId: student.id, confirmedAt: { not: null } } } },
      ],
    },
    select: { id: true, name: true, status: true, projectFrozen: true },
  });
}

/** Quem autorizou este canal no perfil e tem telemóvel válido. Um telefone conta uma vez. */
async function consentingPeople(channel: MessageChannel) {
  const students = await prisma.student.findMany({
    where: {
      deletedAt: null,
      phone: { not: null },
      profileExtra: channel === "SMS" ? { consentSms: true } : { consentWhatsapp: true },
    },
    select: { id: true, studentNumber: true, name: true, course: true, classCode: true, phone: true },
    orderBy: { id: "asc" },
  });
  const seen = new Set<string>();
  return students.flatMap((student) => {
    const phone = normalizeAngolanPhone(student.phone);
    if (!phone || seen.has(phone)) return [];
    seen.add(phone);
    return [{ ...student, phone }];
  });
}

const audienceFor = async (channel: MessageChannel, groups: AudienceGroup[]) =>
  (await consentingPeople(channel)).filter((person) => matchesAudience(person, groups));

const loadOrder = (id: number) => prisma.exhibitorMessageOrder.findUniqueOrThrow({ where: { id } });
type Order = Awaited<ReturnType<typeof loadOrder>>;

function serialize(order: Order) {
  const { proofUrl, audienceJson, studentId: _studentId, studentNumber: _number, reviewedByStudentNumber: _reviewer, ...rest } = order;
  return { ...rest, hasProof: Boolean(proofUrl), groups: JSON.parse(audienceJson) as AudienceGroup[] };
}

const actor = (request: FastifyRequest) => request.student?.studentNumber ?? `jury-${request.jury?.id ?? 0}`;

/** Amanhã às 9h de Luanda (UTC+1). */
export function tomorrowAtNine(now = new Date()) {
  const luanda = new Date(now.getTime() + 3_600_000);
  return new Date(Date.UTC(luanda.getUTCFullYear(), luanda.getUTCMonth(), luanda.getUTCDate() + 1, 8));
}

/**
 * Envia um pedido aprovado. A passagem APPROVED → SENDING é atómica, por isso só um processo envia,
 * e cada pessoa fica registada, por isso uma repetição não envia duas vezes à mesma.
 */
export async function deliverOrder(env: Env, id: number, log: FastifyInstance["log"]) {
  if (sending.has(id)) return;
  const claimed = await prisma.exhibitorMessageOrder.updateMany({
    where: { id, status: "APPROVED" },
    data: { status: "SENDING", sendError: null },
  });
  if (!claimed.count) return;
  sending.add(id);
  const stop = (sendError: string) => prisma.exhibitorMessageOrder.update({ where: { id }, data: { status: "APPROVED", sendError } });
  try {
    const order = await prisma.exhibitorMessageOrder.findUniqueOrThrow({ where: { id }, include: { deliveries: true } });
    const channel = order.channel as MessageChannel;
    const ombala = new OmbalaClient(env);
    if (channel === "SMS" && !ombala.isConfigured) {
      await stop("O serviço de SMS ainda não está ligado.");
      return;
    }
    const done = new Set(order.deliveries.map((delivery) => delivery.studentId));
    // Volta a ler as autorizações: quem as retirou entretanto não recebe.
    const people = (await audienceFor(channel, JSON.parse(order.audienceJson)))
      .filter((person) => !done.has(person.id))
      .slice(0, Math.max(0, order.recipientCount - done.size));
    for (const person of people) {
      const text = renderExhibitorMessage(order.message, person);
      let error: string | null = null;
      if (channel === "SMS") {
        const result = await sendWithBackoff(() => ombala.sendMessage({
          from: normalizeSender(env.OMBALA_SMS_DEFAULT_SENDER ?? ""), message: text, to: person.phone,
        })).catch(() => null);
        if (!result?.ok) error = `Falha no serviço de SMS${result?.status ? ` (${result.status})` : ""}.`;
      } else {
        const result = await sendOperationalWhatsApp(env, {
          title: `Mensagem de expositor ${order.code}`, message: text, phone: person.phone, studentId: person.id,
          studentNumber: person.studentNumber, recipientName: person.name, recipientCourse: person.course,
        }).catch(() => ({ ok: false, skipped: false, reason: "Falha no serviço de WhatsApp." }));
        if (!result.ok) {
          error = ("reason" in result && result.reason) || "Falha no serviço de WhatsApp.";
          if (result.skipped) {
            await stop(error);
            return;
          }
        }
      }
      await prisma.exhibitorMessageDelivery.create({
        data: { orderId: id, studentId: person.id, status: error ? "FAILED" : "SENT", errorMessage: error },
      });
      await prisma.exhibitorMessageOrder.update({
        where: { id },
        data: error ? { failedCount: { increment: 1 } } : { successCount: { increment: 1 } },
      });
      await wait(1_100);
    }
    const final = await loadOrder(id);
    await prisma.exhibitorMessageOrder.update({
      where: { id },
      data: { status: final.successCount === 0 ? "FAILED" : final.failedCount ? "PARTIAL" : "SENT", sentAt: new Date() },
    });
  } catch (error) {
    log.error({ err: error, orderId: id }, "exhibitor message delivery failed");
    await stop("O envio parou a meio. Quem já recebeu não volta a receber.").catch(() => undefined);
  } finally {
    sending.delete(id);
  }
}

export async function exhibitorMessagesRoutes(app: FastifyInstance, opts: { env: Env }) {
  const { env } = opts;

  app.register(async (own) => {
    own.register(authGuard, { env });
    own.addHook("preHandler", async (request, reply) => {
      if (!request.student) return reply.code(401).send({ message: "Entra com a tua conta de estudante." });
    });

    own.get("/config", async () => {
      const { isOpen, smsUnitPrice, whatsappUnitPrice, paymentReference, paymentPhone } = await getConfig();
      return { isOpen: isOpen && (smsUnitPrice !== null || whatsappUnitPrice !== null), smsUnitPrice, whatsappUnitPrice, paymentReference, paymentPhone };
    });

    /* Totais por curso e turma. Nunca saem nomes, números nem telefones. */
    own.get("/audience", { schema: { querystring: projectQuery } }, async (request, reply) => {
      const { submissionId } = request.query as z.infer<typeof projectQuery>;
      const project = await exhibitorProject(submissionId, request.student!);
      if (project?.status !== "APPROVED") return reply.code(403).send({ message: "As mensagens abrem quando o projeto for aprovado." });
      const [students, sms, whatsapp] = await Promise.all([
        prisma.student.findMany({
          where: { deletedAt: null, course: { not: null } },
          select: { course: true, classCode: true, phone: true, institutionCode: true },
        }),
        consentingPeople("SMS"),
        consentingPeople("WHATSAPP"),
      ]);
      const key = (person: { course: string | null; classCode: string | null }) => `${person.course?.trim()}|${person.classCode?.trim() ?? ""}`;
      const groups = new Map<string, { course: string; classCode: string; institution: string; registered: number; phones: number; sms: number; whatsapp: number }>();
      for (const student of students) {
        const course = student.course?.trim();
        if (!course) continue;
        const group = groups.get(key(student))
          ?? { course, classCode: student.classCode?.trim() ?? "", institution: student.institutionCode, registered: 0, phones: 0, sms: 0, whatsapp: 0 };
        group.registered += 1;
        if (normalizeAngolanPhone(student.phone)) group.phones += 1;
        groups.set(key(student), group);
      }
      for (const [people, field] of [[sms, "sms"], [whatsapp, "whatsapp"]] as const) {
        for (const person of people) {
          const group = groups.get(key(person));
          if (group) group[field] += 1;
        }
      }
      return { groups: [...groups.values()].sort((a, b) => a.course.localeCompare(b.course, "pt") || a.classCode.localeCompare(b.classCode, "pt")) };
    });

    const prepare = async (request: FastifyRequest) => {
      const fail = (code: 400 | 403 | 404 | 409, message: string) => ({ ok: false as const, code, message });
      const body = request.body as z.infer<typeof draftSchema>;
      const project = await exhibitorProject(body.submissionId, request.student!);
      if (!project) return fail(404, "Projeto não encontrado.");
      if (project.status !== "APPROVED" || project.projectFrozen) return fail(403, "As mensagens abrem quando o projeto for aprovado.");
      const config = await getConfig();
      const unitPrice = body.channel === "SMS" ? config.smsUnitPrice : config.whatsappUnitPrice;
      if (!config.isOpen || unitPrice === null) return fail(409, "Este canal ainda não está aberto.");
      const policy = validateSmsMessagePolicy(body.message);
      if (policy) return fail(400, policy);
      const people = await audienceFor(body.channel, body.groups);
      if (!people.length) return fail(400, "Ninguém deste grupo autorizou mensagens por este canal.");
      return { ok: true as const, body, config, unitPrice, quote: quoteMessage({ channel: body.channel, message: body.message, people, unitPrice }) };
    };

    own.post("/quote", { schema: { body: draftSchema } }, async (request, reply) => {
      const ready = await prepare(request);
      if (!ready.ok) return reply.code(ready.code).send({ message: ready.message });
      return { ...ready.quote, unitPrice: ready.unitPrice };
    });

    own.post("/orders", {
      schema: { body: draftSchema },
      config: { rateLimit: { max: 12, timeWindow: "10 minutes" } },
    }, async (request, reply) => {
      const ready = await prepare(request);
      if (!ready.ok) return reply.code(ready.code).send({ message: ready.message });
      const { body, config, quote, unitPrice } = ready;
      const waiting = await prisma.exhibitorMessageOrder.count({ where: { submissionId: body.submissionId, status: "AWAITING_PROOF" } });
      if (waiting >= 5) return reply.code(409).send({ message: "Já tens cinco mensagens por pagar. Paga ou cancela uma delas." });
      const order = await prisma.exhibitorMessageOrder.create({
        data: {
          code: `MSG-${randomInt(10_000_000, 100_000_000)}`,
          submissionId: body.submissionId, studentId: request.student!.id, studentNumber: request.student!.studentNumber,
          channel: body.channel, message: body.message, audienceJson: JSON.stringify(body.groups), sendWhen: body.sendWhen,
          recipientCount: quote.recipients, unitCount: quote.units, unitPrice, totalAmount: quote.total,
          paymentReference: config.paymentReference, paymentPhone: config.paymentPhone,
        },
      });
      return reply.code(201).send(serialize(order));
    });

    own.get("/orders", { schema: { querystring: projectQuery } }, async (request, reply) => {
      const { submissionId } = request.query as z.infer<typeof projectQuery>;
      if (!await exhibitorProject(submissionId, request.student!)) return reply.code(404).send({ message: "Projeto não encontrado." });
      const orders = await prisma.exhibitorMessageOrder.findMany({
        where: { submissionId, status: { not: "CANCELLED" } }, orderBy: { id: "desc" }, take: 100,
      });
      return orders.map(serialize);
    });

    const ownOrder = async (request: FastifyRequest) => {
      const order = await prisma.exhibitorMessageOrder.findUnique({ where: { id: (request.params as { id: number }).id } });
      return order && await exhibitorProject(order.submissionId, request.student!) ? order : null;
    };

    own.post("/orders/:id/proof", {
      schema: { params: idParams, body: proofSchema },
      bodyLimit: 10 * 1024 * 1024,
      config: { rateLimit: { max: 15, timeWindow: "10 minutes" } },
    }, async (request, reply) => {
      const order = await ownOrder(request);
      if (!order) return reply.code(404).send({ message: "Pedido não encontrado." });
      const closed = { message: "Este pedido já não espera comprovativo." };
      if (!OPEN_FOR_PROOF.includes(order.status)) return reply.code(409).send(closed);
      const body = request.body as z.infer<typeof proofSchema>;
      let proofUrl: string;
      try {
        proofUrl = (await storeMediaDataUrl(env, body.dataUrl, { purpose: "exhibitor-message-proofs", allowDocuments: true })).url;
      } catch (error) {
        return reply.code(400).send({ message: error instanceof Error ? error.message : "Ficheiro inválido." });
      }
      const changed = await prisma.exhibitorMessageOrder.updateMany({
        where: { id: order.id, status: { in: OPEN_FOR_PROOF } },
        data: { status: "PENDING_REVIEW", proofUrl, proofName: body.name, proofSubmittedAt: new Date(), reviewNote: null },
      });
      if (!changed.count) return reply.code(409).send(closed);
      return serialize(await loadOrder(order.id));
    });

    /* O pagamento continua válido; só o texto muda e não pode custar mais do que o já pago. */
    own.patch("/orders/:id/message", {
      schema: { params: idParams, body: z.object({ message: z.string().trim().min(10).max(480) }) },
    }, async (request, reply) => {
      const order = await ownOrder(request);
      if (!order) return reply.code(404).send({ message: "Pedido não encontrado." });
      const { message } = request.body as { message: string };
      const policy = validateSmsMessagePolicy(message);
      if (policy) return reply.code(400).send({ message: policy });
      const channel = order.channel as MessageChannel;
      const people = (await audienceFor(channel, JSON.parse(order.audienceJson))).slice(0, order.recipientCount);
      if (quoteMessage({ channel, message, people, unitPrice: order.unitPrice }).total > order.totalAmount) {
        return reply.code(400).send({ message: "O novo texto custa mais do que pagaste. Encurta-o." });
      }
      const changed = await prisma.exhibitorMessageOrder.updateMany({
        where: { id: order.id, status: "MESSAGE_REJECTED" },
        data: { message, status: "PENDING_REVIEW", reviewNote: null },
      });
      if (!changed.count) return reply.code(409).send({ message: "Esta mensagem já não pode ser alterada." });
      return serialize(await loadOrder(order.id));
    });

    own.delete("/orders/:id", { schema: { params: idParams } }, async (request, reply) => {
      const order = await ownOrder(request);
      if (!order) return reply.code(404).send({ message: "Pedido não encontrado." });
      const changed = await prisma.exhibitorMessageOrder.updateMany({ where: { id: order.id, status: "AWAITING_PROOF" }, data: { status: "CANCELLED" } });
      return changed.count ? { ok: true } : reply.code(409).send({ message: "Só se cancela um pedido que ainda não foi pago." });
    });
  });

  app.register(async (admin) => {
    setDefaultAdminPermission(admin, ["SMS"]);
    admin.register(authGuard, { env });
    admin.register(adminGuard);

    const decided = { message: "Este pedido já foi decidido ou não tem comprovativo." };
    const adminOrder = (request: FastifyRequest) =>
      prisma.exhibitorMessageOrder.findUnique({ where: { id: (request.params as { id: number }).id } });

    admin.get("/admin/config", async () => ({
      ...await getConfig(), smsReady: new OmbalaClient(env).isConfigured, whatsappReady: Boolean(env.EVOLUTION_API_KEY),
    }));

    admin.put("/admin/config", { schema: { body: configSchema } }, async (request) => {
      const body = request.body as z.infer<typeof configSchema>;
      await getConfig();
      const config = await prisma.exhibitorMessageConfig.update({
        where: { key: "default" }, data: { ...body, updatedByStudentNumber: actor(request) },
      });
      await recordAdminAudit({
        actorStudentNumber: actor(request), action: "exhibitor_messages.config", entityType: "ExhibitorMessageConfig",
        entityId: "default", summary: "Preços ou pagamento das mensagens de expositores alterados", metadata: body,
      });
      return config;
    });

    admin.get("/admin/orders", async () => {
      const orders = await prisma.exhibitorMessageOrder.findMany({
        where: { status: { not: "CANCELLED" } }, orderBy: { id: "desc" }, take: 500,
      });
      const [projects, students] = await Promise.all([
        prisma.submission.findMany({ where: { id: { in: orders.map((order) => order.submissionId) } }, select: { id: true, name: true } }),
        prisma.student.findMany({ where: { id: { in: orders.map((order) => order.studentId) } }, select: { id: true, name: true } }),
      ]);
      return orders.map((order) => ({
        ...serialize(order),
        projectName: projects.find((project) => project.id === order.submissionId)?.name ?? "Projeto removido",
        requestedBy: students.find((student) => student.id === order.studentId)?.name ?? order.studentNumber,
        reviewedBy: order.reviewedByStudentNumber,
      }));
    });

    admin.get("/admin/orders/:id/proof", { schema: { params: idParams } }, async (request, reply) => {
      const order = await adminOrder(request);
      const media = order?.proofUrl ? await resolveStoredMediaFile(env, order.proofUrl).catch(() => null) : null;
      if (!order || !media) return reply.code(404).send({ message: "Comprovativo não encontrado." });
      reply.header("Content-Type", media.mimeType);
      reply.header("Cache-Control", "private, no-store");
      reply.header("X-Content-Type-Options", "nosniff");
      reply.header("Content-Disposition", `inline; filename="${order.code}.${media.mimeType.includes("pdf") ? "pdf" : "webp"}"`);
      return reply.send(media.stream);
    });

    admin.post("/admin/orders/:id/approve", { schema: { params: idParams } }, async (request, reply) => {
      const order = await adminOrder(request);
      if (!order) return reply.code(404).send({ message: "Pedido não encontrado." });
      const now = new Date();
      const sendAt = order.sendWhen === "TOMORROW" ? tomorrowAtNine(now) : null;
      const changed = await prisma.exhibitorMessageOrder.updateMany({
        where: { id: order.id, status: "PENDING_REVIEW", proofUrl: { not: null } },
        data: {
          status: "APPROVED", sendAt, paymentConfirmedAt: order.paymentConfirmedAt ?? now,
          reviewedAt: now, reviewedByStudentNumber: actor(request), reviewNote: null,
        },
      });
      if (!changed.count) return reply.code(409).send(decided);
      await recordAdminAudit({
        actorStudentNumber: actor(request), action: "exhibitor_messages.approve", entityType: "ExhibitorMessageOrder",
        entityId: order.id, summary: `Mensagem ${order.code} aprovada e pagamento de ${order.totalAmount} Kz confirmado`,
      });
      if (!sendAt) void deliverOrder(env, order.id, app.log);
      return serialize(await loadOrder(order.id));
    });

    admin.post("/admin/orders/:id/reject", {
      schema: { params: idParams, body: z.object({ reason: z.string().trim().min(3).max(300), about: z.enum(["PAYMENT", "MESSAGE"]) }) },
    }, async (request, reply) => {
      const order = await adminOrder(request);
      if (!order) return reply.code(404).send({ message: "Pedido não encontrado." });
      const { reason, about } = request.body as { reason: string; about: "PAYMENT" | "MESSAGE" };
      const now = new Date();
      const changed = await prisma.exhibitorMessageOrder.updateMany({
        where: { id: order.id, status: "PENDING_REVIEW" },
        data: {
          status: about === "PAYMENT" ? "PROOF_REJECTED" : "MESSAGE_REJECTED",
          paymentConfirmedAt: about === "PAYMENT" ? null : order.paymentConfirmedAt ?? now,
          reviewNote: reason, reviewedAt: now, reviewedByStudentNumber: actor(request),
        },
      });
      if (!changed.count) return reply.code(409).send(decided);
      await recordAdminAudit({
        actorStudentNumber: actor(request), action: "exhibitor_messages.reject", entityType: "ExhibitorMessageOrder",
        entityId: order.id, summary: `Mensagem ${order.code} recusada: ${reason}`, metadata: { about },
      });
      return serialize(await loadOrder(order.id));
    });

    admin.post("/admin/orders/:id/send", { schema: { params: idParams } }, async (request, reply) => {
      const order = await adminOrder(request);
      if (order?.status !== "APPROVED") return reply.code(409).send({ message: "Só se envia um pedido aprovado." });
      void deliverOrder(env, order.id, app.log);
      return { ok: true };
    });
  });

  /* Envia os pedidos marcados para o dia seguinte. */
  const timer = setInterval(() => {
    void prisma.exhibitorMessageOrder
      .findMany({ where: { status: "APPROVED", sendError: null, sendAt: { lte: new Date() } }, select: { id: true }, take: 5 })
      .then(async (due) => {
        for (const order of due) await deliverOrder(env, order.id, app.log);
      })
      .catch((error) => app.log.error({ err: error }, "scheduled exhibitor messages failed"));
  }, 60_000);
  timer.unref();
  app.addHook("onClose", async () => clearInterval(timer));
}
