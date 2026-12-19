import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { prisma } from "../../../shared/prisma";
import type { Env } from "../../../config/env";
import { authGuard } from "../../auth/http/auth.middleware";
import {
  MAX_NUMBERED_VACANCIES, NumberedInviteError, confirmNumberedSlot, createNumberedDraft,
  getAvailableNumberedSlots, getNumberedDraft, getNumberedInvitePreview, reopenNumberedSlot,
  updateNumberedDraft,
} from "./numbered-submission-invite";

const count = z.number().int().min(1).max(MAX_NUMBERED_VACANCIES);
const number = z.coerce.number().int().min(1).max(MAX_NUMBERED_VACANCIES);
const id = z.string().uuid();
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const form = z.object({
  name: z.string().max(100).optional(),
  description: z.string().max(500).optional(),
  type: z.string().max(30).optional(),
  area: z.string().max(120).optional(),
  course: z.string().max(120).optional(),
  stage: z.string().max(120).optional(),
  category: z.string().max(120).optional(),
  productType: z.string().max(120).optional(),
  observations: z.string().max(500).optional(),
  needs: z.array(z.string().max(100)).max(12).optional(),
}).strict();
const draftInput = z.object({ draftId: id.optional(), vacancyCount: count, form: form.optional() }).strict();
const draftUpdate = draftInput.omit({ draftId: true }).partial().strict().refine((data) =>
  data.vacancyCount !== undefined || data.form !== undefined, "Indica o que pretendes guardar.");
const notAuthenticated = { message: "Sessão inválida ou expirada. Inicia sessão novamente." };

export function sendNumberedInviteError(reply: FastifyReply, error: unknown) {
  if (error instanceof NumberedInviteError) {
    return reply.code(error.status).send({ message: error.message });
  }
  throw error;
}

async function findStudent(id: number) {
  return prisma.student.findUnique({
    where: { id, deletedAt: null },
    select: { id: true, studentNumber: true, name: true, course: true, phone: true, academicSyncedAt: true },
  });
}

export async function numberedSubmissionInviteRoutes(
  app: FastifyInstance,
  { env, submissionsAreOpen }: { env: Env; submissionsAreOpen: () => Promise<boolean> },
) {
  app.get("/numbered-invitations/:token", { schema: { params: z.object({ token }) } }, async (request, reply) => {
    reply.header("Cache-Control", "private, no-store").header("Referrer-Policy", "no-referrer");
    try {
      return reply.send(await getNumberedInvitePreview((request.params as { token: string }).token));
    } catch (error) { return sendNumberedInviteError(reply, error); }
  });

  app.register(async (privateApp) => {
    privateApp.register(authGuard, { env });
    privateApp.addHook("onRequest", async (_request, reply) => {
      reply.header("Cache-Control", "private, no-store").header("Referrer-Policy", "no-referrer");
    });

    privateApp.post("/numbered-invite-drafts", {
      schema: { body: draftInput },
      config: { rateLimit: { max: 12, timeWindow: "1 minute" } },
    }, async (request, reply) => {
      if (!request.student?.id) return reply.code(401).send(notAuthenticated);
      if (!(await submissionsAreOpen())) {
        return reply.code(403).send({ message: "As candidaturas estão fechadas neste momento." });
      }
      try {
        const body = request.body as z.infer<typeof draftInput>;
        return reply.code(201).send(await createNumberedDraft({ ownerStudentId: request.student.id, ...body }));
      } catch (error) { return sendNumberedInviteError(reply, error); }
    });

    privateApp.get("/numbered-invite-drafts/:id", { schema: { params: z.object({ id }) } }, async (request, reply) => {
      if (!request.student?.id) return reply.code(401).send(notAuthenticated);
      try {
        return reply.send(await getNumberedDraft(request.student.id, (request.params as { id: string }).id));
      } catch (error) { return sendNumberedInviteError(reply, error); }
    });

    privateApp.patch("/numbered-invite-drafts/:id", {
      schema: { params: z.object({ id }), body: draftUpdate },
    }, async (request, reply) => {
      if (!request.student?.id) return reply.code(401).send(notAuthenticated);
      try {
        return reply.send(await updateNumberedDraft({
          ownerStudentId: request.student.id, id: (request.params as { id: string }).id,
          ...(request.body as z.infer<typeof draftUpdate>),
        }));
      } catch (error) { return sendNumberedInviteError(reply, error); }
    });

    privateApp.delete("/numbered-invite-drafts/:id", { schema: { params: z.object({ id }) } }, async (request, reply) => {
      if (!request.student?.id) return reply.code(401).send(notAuthenticated);
      try {
        return reply.send(await updateNumberedDraft({
          ownerStudentId: request.student.id, id: (request.params as { id: string }).id, cancel: true,
        }));
      } catch (error) { return sendNumberedInviteError(reply, error); }
    });

    privateApp.get("/numbered-invitations/:token/vacancies", {
      schema: { params: z.object({ token }) },
    }, async (request, reply) => {
      if (!request.student?.id) return reply.code(401).send(notAuthenticated);
      const student = await findStudent(request.student.id);
      if (!student) return reply.code(401).send(notAuthenticated);
      try {
        return reply.send(await getAvailableNumberedSlots((request.params as { token: string }).token, student));
      } catch (error) { return sendNumberedInviteError(reply, error); }
    });

    privateApp.post("/numbered-invitations/:token/confirm", {
      schema: { params: z.object({ token }), body: z.object({ number: z.number().int().min(1).max(MAX_NUMBERED_VACANCIES) }).strict() },
      config: { rateLimit: { max: 25, timeWindow: "1 minute" } },
    }, async (request, reply) => {
      if (!request.student?.id) return reply.code(401).send(notAuthenticated);
      const student = await findStudent(request.student.id);
      if (!student) return reply.code(401).send(notAuthenticated);
      try {
        return reply.send(await confirmNumberedSlot(
          (request.params as { token: string }).token, (request.body as { number: number }).number, student,
        ));
      } catch (error) { return sendNumberedInviteError(reply, error); }
    });

    privateApp.post("/:id/team/numbered-vacancies/:number/reopen", {
      schema: { params: z.object({ id: z.coerce.number().int().positive(), number }) },
    }, async (request, reply) => {
      if (!request.student?.id) return reply.code(401).send(notAuthenticated);
      try {
        const params = request.params as { id: number; number: number };
        return reply.send(await reopenNumberedSlot(params.id, request.student.id, params.number));
      } catch (error) { return sendNumberedInviteError(reply, error); }
    });
  });
}
