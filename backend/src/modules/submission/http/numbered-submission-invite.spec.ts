import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../../../shared/prisma";
import type { Env } from "../../../config/env";
import { CreateSubmission } from "../use-cases/create-submission";
import { PrismaSubmissionRepository } from "../infra/prisma/prisma.submission.repository";
import { buildSubmissionTeamPayload } from "./submission-team";
import {
  MAX_NUMBERED_VACANCIES, NUMBERED_DRAFT_LIFETIME_MS, confirmNumberedSlot, createNumberedDraft,
  finalizeNumberedDraft, getAvailableNumberedSlots, getNumberedDraft, getNumberedDraftState,
  getNumberedInvitePreview, reopenNumberedSlot, updateNumberedDraft,
} from "./numbered-submission-invite";

describe("expiry and team boundaries", () => {
  it("counts a maximum of 38 vacancies plus the responsible student", () => {
    expect(MAX_NUMBERED_VACANCIES).toBe(38);
  });

  it("expires at exactly 24 hours only if final submission has not succeeded", () => {
    const expiresAt = new Date(NUMBERED_DRAFT_LIFETIME_MS);
    const draft = { expiresAt, submissionId: null, cancelledAt: null };
    expect(getNumberedDraftState(draft, new Date(NUMBERED_DRAFT_LIFETIME_MS - 1))).toBe("PENDING");
    expect(getNumberedDraftState(draft, expiresAt)).toBe("EXPIRED");
    expect(getNumberedDraftState({ ...draft, submissionId: 1 }, new Date(NUMBERED_DRAFT_LIFETIME_MS + 1))).toBe("ACTIVE");
  });
});

// This suite is intentionally restricted to a disposable local SQLite file.
const enabled = process.env.UOR_NUMBERED_INVITE_TEST === "1"
  && process.env.DATABASE_PROVIDER === "sqlite"
  && /^file:\.\/numbered-invite-test-[a-z0-9-]+\.db$/.test(process.env.DATABASE_URL ?? "");

describe.runIf(enabled)("numbered invitations in a real Prisma database", () => {
  afterAll(() => prisma.$disconnect());

  async function student(name: string, synced = true) {
    return prisma.student.create({ data: { name, studentNumber: randomUUID().replace(/[^0-9]/g, "").slice(0, 12), academicSyncedAt: synced ? new Date() : null } });
  }

  function finalize(owner: Awaited<ReturnType<typeof student>>, draftId: string) {
    return finalizeNumberedDraft({
      id: draftId, owner,
      create: (tx, leaderName, members) => new CreateSubmission(new PrismaSubmissionRepository(tx)).execute({
        type: "PROJECT", studentId: owner.id, studentNumberSnapshot: owner.studentNumber,
        name: "Projeto teste " + randomUUID(), description: "Descrição simulada.",
        leaderName, members, leaderPhone: "+244900000001", needs: [],
        area: "Engenharia", paymentProof: "https://example.invalid/recibo",
        paymentConfirmed: true, agreeRules: true,
      }),
    });
  }

  function token(path: string) { return path.substring(path.lastIndexOf("/") + 1); }

  it("accepts 38 vacancies, rejects 39, and makes retries and draft edits deadline-stable and owner-only", async () => {
    const owner = await student("Dona da Equipa");
    const stranger = await student("Outra Estudante");
    const draftId = randomUUID();
    const draft = await createNumberedDraft({ ownerStudentId: owner.id, draftId, vacancyCount: 38, form: { name: "Rascunho" } });
    await expect(createNumberedDraft({ ownerStudentId: owner.id, vacancyCount: 39 })).rejects.toMatchObject({ status: 400 });
    await expect(getNumberedDraft(stranger.id, draftId)).rejects.toMatchObject({ status: 404 });
    await expect(createNumberedDraft({ ownerStudentId: stranger.id, draftId, vacancyCount: 38 })).rejects.toMatchObject({ status: 404 });
    await expect(createNumberedDraft({ ownerStudentId: owner.id, draftId, vacancyCount: 38 })).resolves.toEqual(draft);
    const patched = await updateNumberedDraft({ id: draftId, ownerStudentId: owner.id, vacancyCount: 37 });
    expect(patched.vacancyCount).toBe(37);
    expect(patched.expiresAt).toBe(draft.expiresAt);
    expect(patched.invitePath).toBe(draft.invitePath);
    expect(await getNumberedInvitePreview(token(draft.invitePath))).toEqual({ state: "PENDING" });
    await expect(getAvailableNumberedSlots(token(draft.invitePath), stranger)).rejects.toMatchObject({ status: 409 });
    await expect(confirmNumberedSlot(token(draft.invitePath), 1, stranger)).rejects.toMatchObject({ status: 409 });
    await expect(finalize(stranger, draftId)).rejects.toMatchObject({ status: 404 });
  });

  it("leaves the link pending after a failed final submission and activates the same link after success", async () => {
    const owner = await student("Responsável Inicial");
    const draft = await createNumberedDraft({ ownerStudentId: owner.id, vacancyCount: 38 });
    const key = token(draft.invitePath);
    await expect(finalizeNumberedDraft({ id: draft.draftId, owner, create: async () => { throw new Error("failed create"); } })).rejects.toThrow("failed create");
    expect(await getNumberedInvitePreview(key)).toEqual({ state: "PENDING" });
    const project = await finalize(owner, draft.draftId);
    expect(await getNumberedInvitePreview(key)).toEqual({ state: "ACTIVE" });
    expect((await getAvailableNumberedSlots(key, owner)).slots).toHaveLength(38);
    expect(await prisma.submissionMember.count({ where: { submissionId: project.id } })).toBe(39);
    await expect(finalize(owner, draft.draftId)).rejects.toMatchObject({ status: 409 });
    expect((await getNumberedDraft(owner.id, draft.draftId)).form).toBeNull();
  });

  it("expires untouched drafts and cancels them without writing a final project", async () => {
    const owner = await student("Responsável do Prazo");
    const draft = await createNumberedDraft({ ownerStudentId: owner.id, vacancyCount: 1 });
    const key = token(draft.invitePath);
    await prisma.numberedSubmissionInvite.update({ where: { id: draft.draftId }, data: { expiresAt: new Date(Date.now() - 1) } });
    expect(await getNumberedInvitePreview(key)).toEqual({ state: "EXPIRED" });
    await expect(finalize(owner, draft.draftId)).rejects.toMatchObject({ status: 410 });
    await expect(confirmNumberedSlot(key, 1, owner)).rejects.toMatchObject({ status: 410 });
    const cancelled = await createNumberedDraft({ ownerStudentId: owner.id, vacancyCount: 1 });
    await updateNumberedDraft({ id: cancelled.draftId, ownerStudentId: owner.id, cancel: true });
    expect(await getNumberedInvitePreview(token(cancelled.invitePath))).toEqual({ state: "EXPIRED" });
    expect(await prisma.submission.count({ where: { studentId: owner.id } })).toBe(0);
  });

  it("blocks the same student claiming different free slots concurrently", async () => {
    const owner = await student("Outra Responsável");
    const guest = await student("Mesmo Estudante");
    const draft = await createNumberedDraft({ ownerStudentId: owner.id, vacancyCount: 2 });
    await finalize(owner, draft.draftId);
    const key = token(draft.invitePath);
    const race = await Promise.allSettled([confirmNumberedSlot(key, 1, guest), confirmNumberedSlot(key, 2, guest)]);
    expect(race.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(race.find((x) => x.status === "rejected")).toMatchObject({ reason: { status: 409 } });
    const { slots } = await getAvailableNumberedSlots(key, guest);
    expect(slots.filter((slot) => slot.isYours)).toHaveLength(1);
    expect(slots.filter((slot) => slot.available)).toHaveLength(1);
  });
  it("requires a Secretaria profile, serializes competing claims, displays official names, and lets only the owner reopen a slot", async () => {
    const owner = await student("Autora do Projeto");
    const unsynced = await student("Convidado sem Secretaria", false);
    const first = await student("Estudante Oficial A");
    const second = await student("Estudante Oficial B");
    const draft = await createNumberedDraft({ ownerStudentId: owner.id, vacancyCount: 2 });
    const key = token(draft.invitePath);
    const project = await finalize(owner, draft.draftId);
    await expect(confirmNumberedSlot(key, 1, unsynced)).rejects.toMatchObject({ status: 403 });
    await expect(confirmNumberedSlot(key, 1, owner)).rejects.toMatchObject({ status: 409 });
    const race = await Promise.allSettled([confirmNumberedSlot(key, 1, first), confirmNumberedSlot(key, 1, second)]);
    expect(race.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(race.find((x) => x.status === "rejected")).toMatchObject({ reason: { status: 409 } });
    const winner = race[0].status === "fulfilled" ? first : second;
    const loser = race[0].status === "fulfilled" ? second : first;
    await expect(confirmNumberedSlot(key, 1, winner)).resolves.toMatchObject({ name: winner.name, confirmed: true });
    await expect(confirmNumberedSlot(key, 2, winner)).rejects.toMatchObject({ status: 409 });
    await expect(confirmNumberedSlot(key, 2, loser)).resolves.toMatchObject({ name: loser.name, confirmed: true });
    const current = await prisma.submission.findUniqueOrThrow({ where: { id: project.id } });
    const team = await buildSubmissionTeamPayload({ PUBLIC_APP_URL: "https://example.invalid" } as Env, current);
    expect(team).toMatchObject({ allConfirmed: true, totalMembers: 3, confirmedMembers: 3 });
    expect(team.inviteUrl).toBe("https://example.invalid" + draft.invitePath);
    expect(team.members.map((member) => member.name)).toEqual(expect.arrayContaining([winner.name, loser.name, owner.name]));
    await expect(reopenNumberedSlot(project.id, winner.id, 1)).rejects.toMatchObject({ status: 404 });
    await expect(reopenNumberedSlot(project.id, owner.id, 1)).resolves.toMatchObject({ available: true });
    const refreshed = await prisma.submission.findUniqueOrThrow({ where: { id: project.id } });
    const reopened = await buildSubmissionTeamPayload({ PUBLIC_APP_URL: "https://example.invalid" } as Env, refreshed);
    expect(reopened).toMatchObject({ allConfirmed: false, totalMembers: 3, confirmedMembers: 2 });
    expect(reopened.members.map((member) => member.name)).toContain("Vaga 1");
  });
});
