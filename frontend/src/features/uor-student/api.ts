import { resolveApiRequestUrl } from "@/lib/runtime-config";

export type UorStudentProvider = {
  provider: "secretaria" | "moodle";
  status: "connected" | "connecting" | "credentials_required" | "unavailable" | "not_connected" | "degraded";
  connected: boolean;
  credentialStored: boolean;
  actionRequired: "none" | "provide_credentials" | "contact_support";
  retryable: boolean;
  lastAuthenticatedAt: string | null;
  lastSuccessfulSyncAt: string | null;
};

export type UorStudentDataBlock = {
  source: "secretaria_uor" | "moodle" | "uor_student";
  observedAt: string | null;
  coverage: "exact" | "partial" | "not_synced" | "unsupported" | "stale" | "failed";
  stale: boolean;
};

export type UorStudentToday = {
  identity: {
    institutionCode: string;
    studentNumber: string;
    displayName: string | null;
    course: string | null;
    classCode: string | null;
    academicYear: string | null;
    academicPeriod: string | null;
    provenance: UorStudentDataBlock;
  };
  priorities: Array<{
    id: string;
    kind: "provider_action" | "stale_data";
    severity: "info" | "warning";
    title: string;
    reason: string;
    source: "uor_student";
  }>;
  academic: { enrollments: number | null; grades: number | null; exams: number | null; attendance: number | null; provenance: UorStudentDataBlock };
  learning: { courses: number | null; materials: number | null; provenance: UorStudentDataBlock };
  finance: { charges: number | null; references: number | null; payments: number | null; receipts: number | null; provenance: UorStudentDataBlock };
  agenda: { officialExams: number | null; moodleDeadlines: null; provenance: UorStudentDataBlock };
  providers: UorStudentProvider[];
};

export type UorStudentProfileField = {
  value: string | null;
  source: "secretaria_uor" | "student" | "system" | "unknown";
  observedAt: string | null;
};

export type UorStudentProfile = {
  id: string;
  institutionCode: string;
  studentNumber: string;
  fields: Record<
    "displayName" | "course" | "classCode" | "academicYear" | "academicPeriod" | "email" | "phone" | "alternatePhone" | "bio" | "address",
    UorStudentProfileField
  >;
};

export type UorStudentOfficialDataset = {
  domain: string;
  items: Array<{ id: string; attributes: Record<string, unknown> }>;
  pagination: { limit: number; hasMore: boolean; nextCursor: string | null; total: number | null };
  provenance: UorStudentDataBlock;
  snapshotVersion: number | null;
};

export type UorStudentAverages = {
  subjects: Array<{ subjectKey: string; subjectName: string; period: string | null; average: string | null; considered: number; missing: number }>;
  overall: { average: string | null; consideredSubjects: number; missingSubjects: number };
  rule: { code: string; version: number; status: "derived_method"; formula: string };
  provenance: UorStudentDataBlock;
};

export class UorStudentApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "UorStudentApiError";
  }
}

function cookie(name: string) {
  if (typeof document === "undefined") return null;
  const value = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith(`${name}=`));
  return value ? decodeURIComponent(value.slice(name.length + 1)) : null;
}

type StudentResponseMeta = {
  syncedAt?: string | null;
  stale?: boolean;
  pagination?: { hasMore?: boolean; nextCursor?: string | null; total?: number | null };
};

async function requestEnvelope<T>(path: string, options: RequestInit = {}): Promise<{ data: T; meta?: StudentResponseMeta }> {
  const headers = new Headers(options.headers);
  headers.set("ngrok-skip-browser-warning", "true");
  const csrf = cookie("uor_csrf");
  if (csrf) headers.set("x-csrf-token", csrf);
  if (options.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  const response = await fetch(resolveApiRequestUrl(`/v1/student${path}`), {
    ...options,
    headers,
    credentials: "include",
  });
  const payload = await response.json().catch(() => null) as {
    data?: T;
    meta?: StudentResponseMeta;
    error?: { code?: string; message?: string };
    message?: string;
  } | null;
  if (!response.ok) {
    throw new UorStudentApiError(
      response.status,
      payload?.error?.code ?? "UOR_STUDENT_REQUEST_FAILED",
      payload?.error?.message ?? payload?.message ?? "Não foi possível concluir o pedido.",
    );
  }
  if (!payload || !("data" in payload)) throw new UorStudentApiError(502, "UOR_STUDENT_RESPONSE_INVALID", "A resposta do servidor é inválida.");
  return { data: payload.data as T, meta: payload.meta };
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  return (await requestEnvelope<T>(path, options)).data;
}

function pageQuery(limit: number, cursor?: string) {
  const query = new URLSearchParams({ limit: String(limit) });
  if (cursor) query.set("cursor", cursor);
  return query.toString();
}

/** Local, authenticated document endpoints; never follow URLs from record attributes. */
export function studentDocumentHref(domain: string, record: UorStudentOfficialDataset["items"][number]) {
  if (domain === "learning.materials"
    && record.attributes.available === true && record.attributes.downloadAvailable === true
    && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(record.id)) {
    return `/api/v1/student/learning/materials/${record.id}/content`;
  }
  if (domain === "finance.references" && typeof record.attributes.chargeRef === "string"
    && /^scr_[A-Za-z0-9_-]{43}$/.test(record.attributes.chargeRef)) {
    return `/api/v1/student/finance/references/${record.attributes.chargeRef}/document`;
  }
  return null;
}

export const uorStudentApi = {
  session: () => request<{ active: true; profileId: string; institutionCode: string; providers: UorStudentProvider[] }>("/session"),
  today: () => request<UorStudentToday>("/today"),
  profile: () => request<UorStudentProfile>("/me"),
  providers: () => request<UorStudentProvider[]>("/providers"),
  averages: () => request<UorStudentAverages>("/averages"),
  dataset: (path: string, limit = 25, cursor?: string) =>
    request<UorStudentOfficialDataset>(`${path}?${pageQuery(limit, cursor)}`),
  learningItems: (path: "/learning/courses" | "/learning/materials", limit = 25, cursor?: string) =>
    requestEnvelope<Array<Record<string, unknown>>>(`${path}?${pageQuery(limit, cursor)}`).then(({ data: items, meta }): UorStudentOfficialDataset => ({
      domain: path === "/learning/courses" ? "learning.courses" : "learning.materials",
      items: items.map((attributes, index) => ({ id: String(attributes.id ?? `${path}:${index}`), attributes })),
      pagination: {
        limit,
        hasMore: Boolean(meta?.pagination?.hasMore && meta.pagination.nextCursor),
        nextCursor: meta?.pagination?.nextCursor ?? null,
        total: meta?.pagination?.total ?? null,
      },
      provenance: { source: "moodle", observedAt: meta?.syncedAt ?? null, coverage: items.length ? "exact" : "not_synced", stale: Boolean(meta?.stale) },
      snapshotVersion: null,
    })),
  learningOverview: () => request<Record<string, unknown>>("/learning/overview"),
  terminateExternalSessions: () => request<{ externalSessionsTerminated: true; providers: UorStudentProvider[] }>("/session", { method: "DELETE" }),
};
