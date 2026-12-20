import { randomBytes, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../../shared/prisma";
import { MAX_TEAM_MEMBERS } from "../domain/submission-format";
import type { Submission } from "../domain/submission";
import { isStudentEligibleForTeamConfirmation, normalizeSubmissionMemberKey } from "./submission-team";

export const NUMBERED_DRAFT_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const MAX_NUMBERED_VACANCIES = MAX_TEAM_MEMBERS - 1;
export const numberedInvitationPath = (token: string) => `/equipa/vagas/${token}`;

export class NumberedInviteError extends Error {
  constructor(readonly status: 400 | 403 | 404 | 409 | 410, message: string) {
    super(message);
  }
}

const draftNotFound = () => new NumberedInviteError(404, "Pré-submissão não encontrada.");
const draftExpired = () => new NumberedInviteError(410, "A pré-submissão expirou. Cria um novo link para continuar.");
const occupied = () => new NumberedInviteError(409, "Esta vaga já foi ocupada. Escolhe outra vaga livre.");
function slotName(slot: number) { return `Vaga ${slot}`; }

type Draft = {
  id: string; token: string; vacancyCount: number; expiresAt: Date;
  submissionId: number | null; cancelledAt: Date | null; formJson: string | null;
};

export function getNumberedDraftState(draft: Pick<Draft, "submissionId" | "expiresAt" | "cancelledAt">, now = new Date()): "PENDING" | "EXPIRED" | "ACTIVE" {
  if (draft.cancelledAt) return "EXPIRED";
  if (draft.submissionId !== null) return "ACTIVE";
  return draft.expiresAt <= now ? "EXPIRED" : "PENDING";
}

function ownerDraft(draft: Draft) {
  return {
    draftId: draft.id, vacancyCount: draft.vacancyCount, invitePath: numberedInvitationPath(draft.token),
    expiresAt: draft.expiresAt.toISOString(), state: getNumberedDraftState(draft),
    submissionId: draft.submissionId, form: draft.formJson ? JSON.parse(draft.formJson) as Record<string, unknown> : null,
  };
}

export async function createNumberedDraft(input: {
  ownerStudentId: number; vacancyCount: number; draftId?: string; form?: Record<string, unknown>;
}) {
  if (!Number.isInteger(input.vacancyCount) || input.vacancyCount < 1 || input.vacancyCount > MAX_NUMBERED_VACANCIES) {
    throw new NumberedInviteError(400, "Quantidade de vagas inválida.");
  }
  const id = input.draftId ?? randomUUID();
  const draft = await prisma.numberedSubmissionInvite.upsert({
    where: { id }, update: {},
    create: {
      id, token: randomBytes(32).toString("base64url"),
      ownerStudentId: input.ownerStudentId, vacancyCount: input.vacancyCount,
      expiresAt: new Date(Date.now() + NUMBERED_DRAFT_LIFETIME_MS),
      formJson: input.form ? JSON.stringify(input.form) : null,
    },
  });
  if (draft.ownerStudentId !== input.ownerStudentId) throw draftNotFound();
  return ownerDraft(draft);
}

export async function getNumberedDraft(ownerStudentId: number, id: string) {
  const draft = await prisma.numberedSubmissionInvite.findFirst({ where: { id, ownerStudentId } });
  if (!draft) throw draftNotFound();
  return ownerDraft(draft);
}

export async function updateNumberedDraft(input: {
  ownerStudentId: number; id: string; vacancyCount?: number; form?: Record<string, unknown>; cancel?: boolean;
}) {
  return prisma.$transaction(async (tx) => {
    const draft = await tx.numberedSubmissionInvite.findFirst({ where: { id: input.id, ownerStudentId: input.ownerStudentId } });
    if (!draft) throw draftNotFound();
    const state = getNumberedDraftState(draft);
    if (state === "EXPIRED") throw draftExpired();
    if (state === "ACTIVE") throw new NumberedInviteError(409, "O projeto já foi submetido.");
    const updated = await tx.numberedSubmissionInvite.updateMany({
      where: { id: input.id, ownerStudentId: input.ownerStudentId, submissionId: null, cancelledAt: null, expiresAt: { gt: new Date() } },
      data: {
        vacancyCount: input.vacancyCount,
        formJson: input.cancel ? null : input.form === undefined ? undefined : JSON.stringify(input.form),
        cancelledAt: input.cancel ? new Date() : undefined,
        revision: { increment: 1 },
      },
    });
    if (updated.count !== 1) throw new NumberedInviteError(409, "A pré-submissão já não está disponível.");
    return ownerDraft(await tx.numberedSubmissionInvite.findUniqueOrThrow({ where: { id: input.id } }));
  });
}

export async function finalizeNumberedDraft(input: {
  id: string; owner: { id: number; studentNumber: string; name: string | null; course: string | null; phone: string | null };
  create: (tx: Prisma.TransactionClient, leaderName: string, members: string[]) => Promise<Submission>;
}) {
  const ownerName = input.owner.name?.trim();
  if (!ownerName) throw new NumberedInviteError(400, "Atualiza o teu nome na conta da Secretaria antes de submeter.");
  return prisma.$transaction(async (tx) => {
    // Obtain the row lock before any related writes, including final project creation.
    const locked = await tx.numberedSubmissionInvite.updateMany({
      where: { id: input.id, ownerStudentId: input.owner.id, submissionId: null, cancelledAt: null, expiresAt: { gt: new Date() } },
      data: { revision: { increment: 1 } },
    });
    const draft = await tx.numberedSubmissionInvite.findFirst({ where: { id: input.id, ownerStudentId: input.owner.id } });
    if (!draft) throw draftNotFound();
    if (getNumberedDraftState(draft) === "EXPIRED") throw draftExpired();
    if (locked.count !== 1) {
      throw new NumberedInviteError(409, "Esta pré-submissão já foi enviada.");
    }
    const placeholders = Array.from({ length: draft.vacancyCount }, (_, n) => slotName(n + 1));
    // A normal project row and its vacancies appear together, or neither is committed.
    const project = await input.create(tx, ownerName, [ownerName, ...placeholders]);
    await tx.submissionMember.createMany({ data: [
      {
        submissionId: project.id, name: ownerName, normalizedName: normalizeSubmissionMemberKey(ownerName),
        studentId: input.owner.id, expectedStudentNumber: input.owner.studentNumber,
        studentNumber: input.owner.studentNumber, studentName: ownerName,
        studentCourse: input.owner.course, studentPhone: input.owner.phone, confirmedAt: new Date(),
      },
      ...placeholders.map((name, index) => ({
        submissionId: project.id, name, normalizedName: `#numbered-slot:${index + 1}`, numberedSlot: index + 1,
      })),
    ] });
    await tx.numberedSubmissionInvite.update({
      where: { id: input.id },
      data: { submissionId: project.id, activatedAt: new Date(), formJson: null },
    });
    return project;
  });
}

async function getInvite(client: Prisma.TransactionClient, token: string) {
  const invite = await client.numberedSubmissionInvite.findUnique({
    where: { token },
    include: { submission: { select: { id: true, name: true, status: true, deletedAt: true, projectFrozen: true } } },
  });
  if (!invite) throw new NumberedInviteError(404, "Link de participação não encontrado.");
  const state = getNumberedDraftState(invite);
  if (state !== "ACTIVE") return { invite, state } as const;
  if (!invite.submission || invite.submission.deletedAt || invite.submission.status === "REJECTED") {
    return { invite, state: "EXPIRED" as const };
  }
  return { invite, state } as const;
}

export async function getNumberedInvitePreview(token: string) {
  const { state } = await getInvite(prisma, token);
  // No project or student data is exposed to a visitor with a not-yet-active link.
  return { state };
}

type InviteStudent = NonNullable<Parameters<typeof isStudentEligibleForTeamConfirmation>[0]> & {
  id: number; name: string | null; studentNumber: string; course: string | null; phone: string | null;
};

function requireAcademicStudent(student: InviteStudent) {
  if (!isStudentEligibleForTeamConfirmation(student)) {
    throw new NumberedInviteError(403, "Entra com a tua conta da Secretaria antes de escolheres uma vaga.");
  }
}

function requireActive(state: "EXPIRED" | "PENDING" | "ACTIVE") {
  if (state === "PENDING") throw new NumberedInviteError(409, "O responsável ainda não submeteu o projeto.");
  if (state === "EXPIRED") throw new NumberedInviteError(410, "Este link de participação já não está disponível.");
}

export async function getAvailableNumberedSlots(token: string, student: InviteStudent) {
  requireAcademicStudent(student);
  const { invite, state } = await getInvite(prisma, token);
  requireActive(state);
  const slots = await prisma.submissionMember.findMany({
    where: { submissionId: invite.submissionId!, numberedSlot: { not: null } },
    select: { numberedSlot: true, studentId: true, confirmedAt: true },
    orderBy: { numberedSlot: "asc" },
  });
  return {
    state, projectName: invite.submission!.name, isResponsible: student.id === invite.ownerStudentId,
    slots: slots.map((slot) => ({
      number: slot.numberedSlot!, available: !slot.confirmedAt && slot.studentId === null,
      isYours: slot.studentId === student.id,
    })),
  };
}

async function lockActiveInvite(client: Prisma.TransactionClient, token: string) {
  await client.numberedSubmissionInvite.updateMany({
    where: { token, submissionId: { not: null }, cancelledAt: null },
    data: { revision: { increment: 1 } },
  });
  const { invite, state } = await getInvite(client, token);
  requireActive(state);
  if (invite.submission!.projectFrozen) throw new NumberedInviteError(409, "O projeto está bloqueado para alterações.");
  return invite;
}

async function syncNumberedLabels(client: Prisma.TransactionClient, submissionId: number) {
  const roster = await client.submissionMember.findMany({
    where: { submissionId },
    orderBy: [{ numberedSlot: "asc" }, { id: "asc" }],
    select: { numberedSlot: true, name: true },
  });
  const order = [...roster.filter((row) => row.numberedSlot === null), ...roster.filter((row) => row.numberedSlot !== null)];
  await client.submission.update({
    where: { id: submissionId },
    data: { members: JSON.stringify(order.map((row) => row.name)), teamSize: roster.length },
  });
}

export async function confirmNumberedSlot(token: string, number: number, student: InviteStudent) {
  requireAcademicStudent(student);
  const officialName = student.name?.trim();
  if (!officialName) throw new NumberedInviteError(403, "A conta da Secretaria ainda não tem um nome confirmado.");
  try {
    return await prisma.$transaction(async (tx) => {
      const invite = await lockActiveInvite(tx, token);
      const submissionId = invite.submissionId!;
      const existing = await tx.submissionMember.findFirst({
        where: { submissionId, studentId: student.id },
      });
      if (existing?.numberedSlot === number && existing.confirmedAt) {
        return { number, name: existing.name, confirmed: true as const };
      }
      if (existing || student.id === invite.ownerStudentId) {
        throw new NumberedInviteError(409, "Já fazes parte deste projeto.");
      }
      if (number < 1 || number > invite.vacancyCount) throw new NumberedInviteError(404, "Vaga não encontrada.");
      const changed = await tx.submissionMember.updateMany({
        where: { submissionId, numberedSlot: number, confirmedAt: null, studentId: null },
        data: {
          name: officialName, studentId: student.id, studentName: officialName,
          studentNumber: student.studentNumber, studentCourse: student.course,
          studentPhone: student.phone, confirmedAt: new Date(),
        },
      });
      if (changed.count !== 1) throw occupied();
      await syncNumberedLabels(tx, submissionId);
      return { number, name: officialName, confirmed: true as const };
    });
  } catch (error) {
    // The existing DB uniqueness constraint guarantees one student per project even across writers.
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new NumberedInviteError(409, "Já fazes parte deste projeto.");
    }
    throw error;
  }
}

export async function reopenNumberedSlot(submissionId: number, ownerStudentId: number, number: number) {
  return prisma.$transaction(async (tx) => {
    const pre = await tx.numberedSubmissionInvite.findFirst({ where: { submissionId, ownerStudentId } });
    if (!pre) throw new NumberedInviteError(404, "Projeto não encontrado.");
    const invite = await lockActiveInvite(tx, pre.token);
    const changed = await tx.submissionMember.updateMany({
      where: { submissionId: invite.submissionId!, numberedSlot: number, confirmedAt: { not: null } },
      data: {
        name: slotName(number), studentId: null, studentName: null, studentNumber: null,
        studentCourse: null, studentPhone: null, confirmedAt: null,
      },
    });
    if (changed.count !== 1) throw new NumberedInviteError(409, "Esta vaga já está livre ou não existe.");
    await syncNumberedLabels(tx, submissionId);
    return { number, available: true as const };
  });
}

type NumberedRosterRow = {
  id: number; name: string; numberedSlot: number | null;
  confirmedAt: Date | null; studentId: number | null;
};

function isOpenSlot(row: NumberedRosterRow) {
  return row.numberedSlot !== null && row.confirmedAt === null && row.studentId === null;
}

/**
 * Plans an administration edit of a numbered team from the edited list of names.
 * Only open vacancies ("Vaga N") may be removed; the responsible student and members
 * who already confirmed are always kept. Remaining vacancies are renumbered 1..N so the
 * invite's vacancyCount stays equal to the number of numbered rows.
 */
export function planNumberedTeamResize(rows: NumberedRosterRow[], requestedNames: string[]) {
  const pending = new Map<string, number>();
  for (const name of requestedNames) {
    const key = normalizeSubmissionMemberKey(name);
    if (key) pending.set(key, (pending.get(key) ?? 0) + 1);
  }
  const take = (name: string) => {
    const key = normalizeSubmissionMemberKey(name);
    const left = pending.get(key) ?? 0;
    if (left === 0) return false;
    pending.set(key, left - 1);
    return true;
  };

  const fixed = rows.filter((row) => !isOpenSlot(row));
  const removedFixed = fixed.filter((row) => !take(row.name));
  if (removedFixed.some((row) => row.numberedSlot === null)) {
    throw new NumberedInviteError(400, "O responsável não pode ser removido da equipa.");
  }
  if (removedFixed.length > 0) {
    throw new NumberedInviteError(400, `Membros que já confirmaram não podem ser removidos por esta lista: ${removedFixed.map((row) => row.name).join(", ")}.`);
  }

  const open = rows.filter(isOpenSlot);
  const removedOpen = open.filter((row) => !take(row.name));
  const unknown = Array.from(pending.entries()).filter(([, left]) => left > 0);
  if (unknown.length > 0) {
    const sample = requestedNames.filter((name) => (pending.get(normalizeSubmissionMemberKey(name)) ?? 0) > 0);
    throw new NumberedInviteError(400, `Nesta equipa com vagas numeradas só é possível retirar vagas em aberto. Remove da lista: ${Array.from(new Set(sample)).join(", ")}.`);
  }

  const removedIds = new Set(removedOpen.map((row) => row.id));
  const keptSlots = rows
    .filter((row) => row.numberedSlot !== null && !removedIds.has(row.id))
    .sort((a, b) => a.numberedSlot! - b.numberedSlot!);
  if (keptSlots.length === 0) {
    throw new NumberedInviteError(400, "A equipa precisa manter pelo menos uma vaga.");
  }

  return {
    deleteIds: removedOpen.map((row) => row.id),
    slots: keptSlots.map((row, index) => ({
      id: row.id, from: row.numberedSlot!, to: index + 1, open: isOpenSlot(row),
    })),
  };
}

export async function adminResizeNumberedTeam(submissionId: number, requestedNames: string[]) {
  const names = requestedNames.map((name) => name.replace(/\s+/g, " ").trim()).filter(Boolean);
  return prisma.$transaction(async (tx) => {
    // Row lock on the invite serialises this edit with confirmations and reopenings.
    const locked = await tx.numberedSubmissionInvite.updateMany({
      where: { submissionId }, data: { revision: { increment: 1 } },
    });
    if (locked.count !== 1) throw new NumberedInviteError(404, "Esta equipa não usa vagas numeradas.");

    const rows = await tx.submissionMember.findMany({
      where: { submissionId },
      select: { id: true, name: true, numberedSlot: true, confirmedAt: true, studentId: true },
    });
    const plan = planNumberedTeamResize(rows, names);

    if (plan.deleteIds.length > 0) {
      await tx.submissionMember.deleteMany({
        where: { id: { in: plan.deleteIds }, submissionId, confirmedAt: null, studentId: null },
      });
    }
    const moving = plan.slots.filter((slot) => slot.from !== slot.to);
    // Two passes keep the (submissionId, numberedSlot) and normalizedName unique indexes valid.
    for (const slot of moving) {
      await tx.submissionMember.update({
        where: { id: slot.id },
        data: { numberedSlot: -slot.to, normalizedName: `#numbered-slot:moving:${slot.id}` },
      });
    }
    for (const slot of moving) {
      await tx.submissionMember.update({
        where: { id: slot.id },
        data: {
          numberedSlot: slot.to,
          normalizedName: `#numbered-slot:${slot.to}`,
          ...(slot.open ? { name: slotName(slot.to) } : {}),
        },
      });
    }
    await tx.numberedSubmissionInvite.update({
      where: { submissionId }, data: { vacancyCount: plan.slots.length },
    });
    await syncNumberedLabels(tx, submissionId);
    return { vacancyCount: plan.slots.length, removedVacancies: plan.deleteIds.length };
  });
}
