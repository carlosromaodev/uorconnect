import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Env } from "../../../config/env";
import { prisma } from "../../../shared/prisma";
import { renderQrDataUri } from "../../../shared/qr";
import { escapeHtml, loadLogoDataUri, renderPdfFromHtml } from "../../reports/http/pdf-report.utils";
import { buildSubmissionSlug, normalizeTeamMembersInput } from "../domain/submission-format";
import { getSubmissionTypeLabel, isCompetitionEligible } from "../domain/submission-policy";
import { buildSubmissionTeamPayload, normalizeSubmissionMemberKey } from "./submission-team";
import { isSubmissionPaymentSatisfied } from "../../payments/payment-status";
import { categoryTheme } from "../../team-credentials/http/team-credentials.routes";
import { buildExhibitorPdfHtml } from "./exhibitor-pdf-template";
import { buildValidationUrl } from "../../validation/application/validation-links";

const DEFAULT_PUBLIC_APP_URL = "http://localhost:5173";
const EXHIBITOR_PDF_TEMPLATE_VERSION = "premium-exhibitor-v9-feira-informatica-gestao";

type ExhibitorPdfSubmission = Awaited<ReturnType<typeof loadSubmissionForExhibitorPdf>>;
export type ExhibitorPassTheme = ReturnType<typeof categoryTheme>;
type ExhibitorPdfPass = {
  name: string;
  role: "Representante" | "Membro";
  studentNumber: string | null;
  profileUrl: string;
};
type ExhibitorPdfPassDraft = Omit<ExhibitorPdfPass, "profileUrl">;
export type ExhibitorPdfPassRender = ExhibitorPdfPass;

export type ExhibitorPdfData = {
  nome: string;
  titulo: string;
  curso: string;
  numero: string;
  id: string;
  evento: string;
  dataEvento: string;
  localEvento: string;
  link: string;
  voteQrLink: string;
  challengeUrl: string;
  description: string;
  repoUrl: string | null;
  websiteUrl: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  email: string | null;
  area: string;
  tipo: string;
  submissionType: string;
  referencia: string;
  membros: string[];
  necessidades: string[];
  passes: ExhibitorPdfPass[];
  competitionEligible: boolean;
  coverEyebrow: string;
  approvedLabel: string;
  subjectLabel: string;
  subjectTitleLabel: string;
  publicPageLabel: string;
  qrLabel: string;
  qrPurpose: string;
  alertTitle: string;
  alertText: string;
  technicalIntro: string;
  technicalUsageAudience: string;
  technicalFooter: string;
};

export type ExhibitorPdfMetadata = {
  submissionId: number;
  referenceCode: string;
  version: number;
  fileName: string;
  storageFileName: string;
  fileSize: number;
  fingerprint: string;
  accessToken: string;
  qrValue: string;
  pdfPath: string;
  publicUrl: string | null;
  recipientEmail: string | null;
  generatedAt: string;
  event: {
    name: string;
    date: string;
    location: string;
  };
};

export type ExhibitorPdfGenerationResult = {
  metadata: ExhibitorPdfMetadata;
  buffer: Buffer;
  created: boolean;
};

function stripTrailingSlash(value: string) {
  return value.replace(/\/$/, "");
}

function getPublicAppUrl(env: Env) {
  return env.PUBLIC_APP_URL ? stripTrailingSlash(env.PUBLIC_APP_URL) : DEFAULT_PUBLIC_APP_URL;
}

function getPublicApiUrl(env: Env) {
  return env.PUBLIC_API_URL ? stripTrailingSlash(env.PUBLIC_API_URL) : null;
}

function getStorageRoot(env: Env) {
  return path.resolve(process.cwd(), env.EXHIBITOR_PDF_STORAGE_DIR);
}

function getSubmissionStorageDir(env: Env, submissionId: number) {
  return path.join(getStorageRoot(env), `submission-${submissionId}`);
}

function getLatestMetadataPath(env: Env, submissionId: number) {
  return path.join(getSubmissionStorageDir(env, submissionId), "latest.json");
}

function resolvePdfPath(env: Env, metadata: ExhibitorPdfMetadata) {
  return path.join(getSubmissionStorageDir(env, metadata.submissionId), metadata.storageFileName);
}

function sanitizeFilePart(value: string) {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 70);

  return normalized || "UOR_Connect";
}

function createDownloadFileName(data: Pick<ExhibitorPdfData, "nome" | "evento">) {
  return `Manual_Expositor_${sanitizeFilePart(data.nome)}_${sanitizeFilePart(data.evento)}.pdf`;
}

function createStorageFileName(version: number, fileName: string) {
  return `${version}-${fileName}`;
}

function isSyntheticEmail(value?: string | null) {
  return Boolean(value && /^submission-\d+@uor-connect\.local$/i.test(value));
}

function compact(value?: string | null, fallback = "Não informado") {
  const normalized = value?.replace(/\s+/g, " ").trim();
  return normalized && normalized.length > 0 ? normalized : fallback;
}

function buildProjectUrl(env: Env, submission: { id: number; name: string }) {
  return `${getPublicAppUrl(env)}/projeto/${buildSubmissionSlug(submission.name, submission.id)}`;
}

function buildProjectVoteQrUrl(projectUrl: string) {
  const url = new URL(projectUrl);
  url.searchParams.set("vote", "1");
  url.searchParams.set("source", "exhibitor_qr");
  return url.toString();
}

function createQrActionToken() {
  return `qra_${randomUUID().replace(/-/g, "")}`;
}

async function resolveExhibitorPdfChallengeUrl(
  env: Env,
  submission: { id: number; name: string; type: string; area: string | null },
) {
  const existing = await prisma.qrAction.findFirst({
    where: {
      type: "EXHIBITOR_CHALLENGE",
      targetId: submission.id,
    },
    orderBy: [{ createdAt: "asc" }],
  });
  if (existing) return buildValidationUrl(env, existing.token);

  const mission = await prisma.passportMission.findUnique({
    where: { key: "exhibitor-challenge" },
    select: { id: true },
  }).catch(() => null);

  const action = await prisma.qrAction.create({
    data: {
      token: createQrActionToken(),
      type: "EXHIBITOR_CHALLENGE",
      label: `Desafio: ${submission.name}`,
      description: "QR do expositor para liberar pergunta do Passaporte Digital.",
      targetId: submission.id,
      targetMeta: JSON.stringify({
        submissionId: submission.id,
        submissionName: submission.name,
        submissionType: submission.type,
        submissionArea: submission.area,
        source: "EXHIBITOR_MANUAL_PASS_BACK_QR",
      }),
      eventKey: `submission:${submission.id}:challenge`,
      eventLabel: submission.name,
      active: true,
      passportMissionId: mission?.id ?? null,
    },
  });

  return buildValidationUrl(env, action.token);
}

function buildPdfRoute(submissionId: number, accessToken?: string) {
  const token = accessToken ? `?token=${encodeURIComponent(accessToken)}` : "";
  return `/submissions/${submissionId}/exhibitor-pack.pdf${token}`;
}

function buildPublicPdfUrl(env: Env, submissionId: number, accessToken: string) {
  const publicApiUrl = getPublicApiUrl(env);
  return publicApiUrl ? `${publicApiUrl}${buildPdfRoute(submissionId, accessToken)}` : null;
}

function hashPdfData(data: ExhibitorPdfData, passTheme: ExhibitorPassTheme) {
  return createHash("sha256")
    .update(EXHIBITOR_PDF_TEMPLATE_VERSION)
    .update(JSON.stringify({ data, passTheme }))
    .digest("hex");
}

async function pathExists(filePath: string) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function loadLatestExhibitorPdfMetadata(env: Env, submissionId: number) {
  try {
    const payload = await readFile(getLatestMetadataPath(env, submissionId), "utf8");
    return JSON.parse(payload) as ExhibitorPdfMetadata;
  } catch {
    return null;
  }
}

export async function readExhibitorPdfFile(env: Env, metadata: ExhibitorPdfMetadata) {
  return readFile(resolvePdfPath(env, metadata));
}

async function loadExhibitorPassTheme(): Promise<ExhibitorPassTheme> {
  const base = categoryTheme("EXPOSITOR", "color");
  const row = await prisma.credentialPrintTemplate.findUnique({ where: { category: "EXPOSITOR" } });
  if (!row) return base;

  return {
    ...base,
    primary: row.primaryColor,
    accent: row.accentColor,
    light: row.lightColor,
    footerLabel: row.footerLabel?.trim() || base.footerLabel,
  };
}

async function loadSubmissionForExhibitorPdf(submissionId: number) {
  return prisma.submission.findFirst({
    where: { id: submissionId, deletedAt: null },
    include: {
      student: {
        select: {
          id: true,
          studentNumber: true,
          name: true,
          email: true,
          course: true,
          phone: true,
        },
      },
    },
  });
}

async function mapSubmissionToPdfData(
  env: Env,
  submission: NonNullable<ExhibitorPdfSubmission>,
  team: Awaited<ReturnType<typeof buildSubmissionTeamPayload>>,
): Promise<ExhibitorPdfData> {
  const members = normalizeTeamMembersInput(submission.members);
  const email = !isSyntheticEmail(submission.leaderEmail)
    ? submission.leaderEmail
    : submission.student?.email ?? null;
  const studentNumber = submission.student?.studentNumber ?? submission.studentNumberSnapshot ?? `EXP-${submission.id}`;
  const projectUrl = buildProjectUrl(env, submission);
  const voteQrLink = buildProjectVoteQrUrl(projectUrl);
  const challengeUrl = await resolveExhibitorPdfChallengeUrl(env, submission);
  const tipo = getSubmissionTypeLabel(submission.type, submission.area);
  const competitionEligible = isCompetitionEligible(submission.type, submission.area);
  const subjectLabel = competitionEligible ? "projeto" : "expositor";
  const subjectTitleLabel = competitionEligible ? "Projeto" : "Expositor";
  const seenPasses = new Set<string>();
  const passDrafts: ExhibitorPdfPassDraft[] = [];
  const addPass = (pass: ExhibitorPdfPassDraft) => {
    const key = pass.studentNumber ? `student:${pass.studentNumber}` : `name:${normalizeSubmissionMemberKey(pass.name)}`;
    if (seenPasses.has(key)) return;
    seenPasses.add(key);
    passDrafts.push(pass);
  };

  addPass({
    name: compact(submission.leaderName ?? submission.student?.name, `Expositor ${studentNumber}`),
    role: "Representante",
    studentNumber,
  });

  for (const member of team.members) {
    if (!member.confirmed) continue;
    addPass({
      name: compact(member.studentName ?? member.name, member.name),
      role: "Membro",
      studentNumber: member.studentNumber,
    });
  }

  const credentials = await prisma.eventTeamCredential.findMany({
    where: {
      category: "EXPOSITOR",
      sourceSubmissionId: submission.id,
      status: { in: ["INVITED", "ISSUED", "PROFILE_READY", "ACTIVE"] },
    },
    select: {
      publicSlug: true,
      status: true,
      teamMembership: { select: { studentNumber: true } },
    },
  });
  const profileUrlByStudentNumber = new Map<string, string>();
  const statusPriority = new Map([
    ["ACTIVE", 0],
    ["PROFILE_READY", 1],
    ["ISSUED", 2],
    ["INVITED", 3],
  ]);
  const sortedCredentials = [...credentials].sort((left, right) =>
    (statusPriority.get(left.status) ?? 99) - (statusPriority.get(right.status) ?? 99),
  );
  for (const credential of sortedCredentials) {
    const number = credential.teamMembership?.studentNumber;
    if (number && !profileUrlByStudentNumber.has(number)) {
      profileUrlByStudentNumber.set(number, `${getPublicAppUrl(env)}/equipa/perfil/${encodeURIComponent(credential.publicSlug)}`);
    }
  }
  const passes = passDrafts.map((pass): ExhibitorPdfPass => ({
    ...pass,
    profileUrl: profileUrlByStudentNumber.get(pass.studentNumber ?? "") ?? projectUrl,
  }));

  return {
    nome: compact(submission.leaderName ?? submission.student?.name, `Expositor ${studentNumber}`),
    titulo: compact(submission.name, "Projeto aprovado"),
    curso: compact(submission.course ?? submission.student?.course ?? submission.area),
    numero: studentNumber,
    id: submission.referenceCode,
    evento: env.UORCONNECT_EVENT_NAME,
    dataEvento: env.UORCONNECT_EVENT_DATE,
    localEvento: env.UORCONNECT_EVENT_LOCATION,
    link: projectUrl,
    voteQrLink,
    challengeUrl,
    description: compact(submission.description, "Descrição pública ainda não preenchida."),
    repoUrl: submission.repoUrl ?? null,
    websiteUrl: submission.websiteUrl ?? null,
    instagramUrl: submission.instagramUrl ?? null,
    facebookUrl: submission.facebookUrl ?? null,
    linkedinUrl: submission.linkedinUrl ?? null,
    githubUrl: submission.githubUrl ?? null,
    email,
    area: compact(submission.area, "Geral"),
    tipo,
    submissionType: submission.type,
    referencia: submission.referenceCode,
    membros: members,
    necessidades: normalizeTeamMembersInput(submission.needs),
    passes,
    competitionEligible,
    coverEyebrow: competitionEligible
      ? "Credencial técnica de exposição"
      : "Participação expositiva sem votação pública",
    approvedLabel: competitionEligible ? "Projeto aprovado" : `${tipo} aprovado`,
    subjectLabel,
    subjectTitleLabel,
    publicPageLabel: `Página pública do ${subjectLabel}`,
    qrLabel: competitionEligible ? "QR Code oficial do projeto" : "QR Code oficial do expositor",
    qrPurpose: competitionEligible
      ? "Escaneia para ver o projeto. Usa este cartão na bancada durante a exposição."
      : "Escaneia para conhecer este expositor. Esta participação é expositiva e não concorre à votação pública de projetos.",
    alertTitle: competitionEligible ? "Pontos críticos" : "Participação sem votação",
    alertText: competitionEligible
      ? "A aprovação confirma a participação, mas não substitui o check-in no evento. O cartão QR deve estar impresso em boa qualidade, sem cortes junto ao código e pronto para leitura por visitantes e avaliadores. A pergunta obrigatória transforma a visita em aprendizagem ativa: o estudante escaneia o QR do expositor, responde na aplicação e recebe pontos quando acertar dentro das tentativas definidas."
      : "Esta categoria é expositiva: apresenta produto ou negócio ao público, mas não concorre à votação pública de projetos. A pergunta obrigatória transforma a visita em aprendizagem ativa. Os pontos pertencem ao Passaporte Digital do estudante e não criam votos, ranking ou vantagem competitiva para o expositor.",
    technicalIntro: competitionEligible
      ? "O QR Code liga o espaço físico da exposição à página pública do projeto, aumentando rastreabilidade, interação e visibilidade dentro do UOR Connect."
      : "O QR Code liga o espaço físico da exposição à página pública do expositor, aumentando rastreabilidade, interação e visibilidade dentro do UOR Connect sem abrir votação pública para esta categoria.",
    technicalUsageAudience: competitionEligible ? "visitantes e avaliadores" : "visitantes e equipa de apoio",
    technicalFooter: competitionEligible
      ? "projeto físico conectado à visibilidade digital"
      : "participação expositiva conectada à visibilidade digital",
  };
}

async function writeMetadata(env: Env, metadata: ExhibitorPdfMetadata) {
  const dir = getSubmissionStorageDir(env, metadata.submissionId);
  await mkdir(dir, { recursive: true });
  await writeFile(getLatestMetadataPath(env, metadata.submissionId), `${JSON.stringify(metadata, null, 2)}\n`, "utf8");
}

export async function generateExhibitorPdfForSubmission(env: Env, submissionId: number, options?: { force?: boolean }): Promise<ExhibitorPdfGenerationResult> {
  const submission = await loadSubmissionForExhibitorPdf(submissionId);
  if (!submission) {
    throw new Error("Submission not found");
  }
  if (submission.status !== "APPROVED") {
    throw new Error("Submission not approved");
  }
  if (!isSubmissionPaymentSatisfied(submission.paymentStatus)) {
    throw new Error("Submission payment not confirmed by admin");
  }
  const team = await buildSubmissionTeamPayload(env, submission);
  if (team.totalMembers > 0 && !team.allConfirmed) {
    throw new Error("Manual do expositor disponível apenas depois de todos os membros confirmarem o convite de equipa.");
  }

  const data = await mapSubmissionToPdfData(env, submission, team);
  const passTheme = await loadExhibitorPassTheme();
  const fingerprint = hashPdfData(data, passTheme);
  const latest = await loadLatestExhibitorPdfMetadata(env, submissionId);
  const latestFileExists = latest ? await pathExists(resolvePdfPath(env, latest)) : false;

  if (!options?.force && latest && latest.fingerprint === fingerprint && latestFileExists) {
    return {
      metadata: latest,
      buffer: await readExhibitorPdfFile(env, latest),
      created: false,
    };
  }

  const version = Date.now();
  const accessToken = latest?.accessToken ?? `expdf_${randomUUID().replace(/-/g, "")}`;
  const fileName = createDownloadFileName(data);
  const storageFileName = createStorageFileName(version, fileName);
  const generatedAt = new Date();
  const publicUrl = buildPublicPdfUrl(env, submissionId, accessToken);
  const [qrDataUri, projectQrDataUri, challengeQrDataUri, logoDataUri] = await Promise.all([
    renderQrDataUri(data.link, 720),
    renderQrDataUri(data.link, 720, { transparentBackground: true }),
    renderQrDataUri(data.challengeUrl, 720, { transparentBackground: true }),
    loadLogoDataUri(),
  ]);
  const html = buildExhibitorPdfHtml({
    submissionId,
    data,
    passRenderItems: data.passes,
    passTheme,
    qrDataUri,
    voteQrDataUri: await renderQrDataUri(data.voteQrLink, 720, { transparentBackground: true }),
    projectQrDataUri,
    challengeQrDataUri,
    logoDataUri,
    generatedAt,
    pdfUrl: publicUrl,
  });
  const buffer = await renderPdfFromHtml(html, {
    preferCssPageSize: true,
    displayHeaderFooter: false,
    margin: {
      top: "0",
      right: "0",
      bottom: "0",
      left: "0",
    },
  });
  const dir = getSubmissionStorageDir(env, submissionId);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, storageFileName), buffer);

  const metadata: ExhibitorPdfMetadata = {
    submissionId,
    referenceCode: submission.referenceCode,
    version,
    fileName,
    storageFileName,
    fileSize: buffer.byteLength,
    fingerprint,
    accessToken,
    qrValue: data.link,
    pdfPath: buildPdfRoute(submissionId),
    publicUrl,
    recipientEmail: data.email,
    generatedAt: generatedAt.toISOString(),
    event: {
      name: data.evento,
      date: data.dataEvento,
      location: data.localEvento,
    },
  };

  await writeMetadata(env, metadata);

  return { metadata, buffer, created: true };
}

export async function notifyExhibitorPdfReady(env: Env, result: ExhibitorPdfGenerationResult) {
  if (!env.EXHIBITOR_PDF_EMAIL_WEBHOOK_URL || !result.metadata.recipientEmail) {
    return { sent: false, reason: "email webhook or recipient missing" };
  }

  const subject = `${result.metadata.event.name}: manual oficial do expositor`;
  const payload = {
    to: result.metadata.recipientEmail,
    subject,
    fileName: result.metadata.fileName,
    pdfUrl: result.metadata.publicUrl,
    submissionId: result.metadata.submissionId,
    referenceCode: result.metadata.referenceCode,
    event: result.metadata.event,
    text: [
      "A tua candidatura foi aprovada e o manual oficial do expositor já está disponível.",
      result.metadata.publicUrl ? `Manual: ${result.metadata.publicUrl}` : "Entra na Minha Área para baixar o manual.",
      "Imprime o material em boa qualidade e mantém o QR Code visível durante a exposição.",
    ].join("\n\n"),
    html: `
      <p>A tua candidatura foi aprovada e o manual oficial do expositor já está disponível.</p>
      ${result.metadata.publicUrl ? `<p><a href="${escapeHtml(result.metadata.publicUrl)}">Baixar manual do expositor</a></p>` : "<p>Entra na Minha Área para baixar o manual.</p>"}
      <p>Imprime o material em boa qualidade e mantém o QR Code visível durante a exposição.</p>
    `,
  };

  const response = await fetch(env.EXHIBITOR_PDF_EMAIL_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Exhibitor PDF email webhook failed: ${response.status} ${text}`.trim());
  }

  return { sent: true };
}
