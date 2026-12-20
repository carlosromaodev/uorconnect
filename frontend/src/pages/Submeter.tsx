import FeiraOptionPicker from "@/features/feira/FeiraOptionPicker";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileBadge2,
  Lightbulb,
  Loader2,
  Package,
  Paperclip,
  Plus,
  Store,
  Trash2,
} from "lucide-react";
import { toast } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveDocumentViewer } from "@/components/documents/ResponsiveDocumentViewer";
import {
  api,
  type CreateSubmissionInput,
  type StudentProfile,
  type StudentSubmissionReceipt,
  type SubmissionConfig,
  isAuthError,
  setToken,
} from "@/lib/api";
import { buildSubmeterSchema } from "./submeter.schema";
import { NumberedInvitePanel } from "./NumberedInvitePanel";
import "./submeter-desktop.css";
import { useNumberedInviteDraft } from "./useNumberedInviteDraft";
import {
  buildSubmissionMembers,
  getAdditionalMemberInputPlaceholder,
  getAdditionalSubmissionMembers,
  isSubmittingStudentMember,
  MAX_ADDITIONAL_TEAM_MEMBERS,
  MAX_SUBMISSION_TEAM_MEMBERS,
} from "./submeter-team";
import { buildRoutePath, redirectToStudentLogin } from "@/lib/auth-routing";
import { getOfficialCourseFieldValue, getOfficialCourseSelectOptions } from "@/lib/official-courses";
import { syncStudentProfileIfNeeded } from "@/lib/student-profile";
import { toAbsoluteAssetUrl } from "@/lib/student-documents";

type SubmissionKind = "projeto" | "negocio" | "produto";

type SubmissionFormState = {
  leaderName: string;
  phoneDigits: string;
  academicCourse: string;
  name: string;
  description: string;
  area: string;
  advisor: string;
  organizationName: string;
  stage: string;
  category: string;
  productType: string;
  priceAverage: string;
  repoUrl: string;
  websiteUrl: string;
  observations: string;
  agreeRules: boolean;
  paymentConfirmed: boolean;
  paymentProof: string;
  paymentProofName: string;
  members: string[];
  needs: string[];
};

type SubmissionFieldKey = keyof SubmissionFormState;

const submissionKinds: Array<{
  id: SubmissionKind;
  label: string;
  description: string;
  icon: typeof Lightbulb;
}> = [
  {
    id: "projeto",
    label: "Expor Projeto",
    description: "Investigação, protótipo ou solução tecnológica.",
    icon: Lightbulb,
  },
  {
    id: "negocio",
    label: "Expor Negócio",
    description: "Empresa, startup ou proposta de serviço.",
    icon: Store,
  },
  {
    id: "produto",
    label: "Expor Produto",
    description: "Produto físico, digital ou híbrido.",
    icon: Package,
  },
];

const appliedAreas = ["Contabilidade e Finanças", "Gestão e Negócios", "Software e Sistemas Digitais"];
const projectAreas = [...appliedAreas, "Engenharia", "Tecnologia", "Sustentabilidade", "Inovação", "Ciências Aplicadas", "Outra"];
const businessAreas = [...appliedAreas, "Tecnologia", "Comércio", "Serviços", "Alimentação", "Educação", "Saúde", "Outra"];
const productAreas = ["Hardware", "Software", "Alimentar", "Artesanato", "Vestuário", "Outro"];
const businessStages = ["Ideia", "Protótipo", "MVP", "Funcionando", "Já no Mercado"];
const productTypes = ["Físico", "Digital", "Híbrido"];
const needsOptions = ["Tomada elétrica", "Projetor multimédia", "Ligação à internet", "Mesa de exposição", "Espaço extra"];

function getSubmissionCopy(kind: SubmissionKind | null) {
  if (kind === "negocio") {
    return {
      nameLabel: "Nome do negócio",
      descriptionLabel: "Descrição do negócio",
      nameNote: "Escreve o nome público que deve aparecer no recibo, votação e materiais da exposição.",
      descriptionNote: "Resume o problema, a proposta e o que será demonstrado na exposição.",
      areaNote: "Escolhe a área que melhor representa o negócio, por exemplo Gestão e Negócios ou Contabilidade e Finanças.",
      responsibleNote: "Indica a startup, empresa ou grupo responsável.",
    };
  }

  if (kind === "produto") {
    return {
      nameLabel: "Nome do produto",
      descriptionLabel: "Descrição do produto",
      nameNote: "Escreve o nome público que deve aparecer no recibo, votação e materiais da exposição.",
      descriptionNote: "Resume a utilidade, o público-alvo e como o produto será apresentado.",
      areaNote: "Escolhe a categoria geral onde o produto se encaixa melhor.",
      responsibleNote: "Indica a marca, equipa ou entidade responsável.",
    };
  }

  return {
    nameLabel: "Nome do projecto",
    descriptionLabel: "Descrição do projecto",
    nameNote: "Escreve o nome público que deve aparecer no recibo, votação e materiais da exposição.",
    descriptionNote: "Resume o problema, a solução e o que será mostrado na exposição.",
    areaNote: "Escolhe o foco do projecto. Para sites, aplicações ou jogos, podes usar Software e Sistemas Digitais.",
    responsibleNote: "Indica o docente que acompanha ou orienta o projecto.",
  };
}

const defaultConfig: SubmissionConfig = {
  key: "default",
  isOpen: false,
  iban: "",
  accountName: "",
  paymentAmount: "",
  paymentInstructions: "",
  projectCommunityUrl: null,
  businessCommunityUrl: null,
  productCommunityUrl: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const emptyFormState: SubmissionFormState = {
  leaderName: "",
  phoneDigits: "",
  academicCourse: "",
  name: "",
  description: "",
  area: "",
  advisor: "",
  organizationName: "",
  stage: "",
  category: "",
  productType: "",
  priceAverage: "",
  repoUrl: "",
  websiteUrl: "",
  observations: "",
  agreeRules: false,
  paymentConfirmed: false,
  paymentProof: "",
  paymentProofName: "",
  members: [],
  needs: [],
};



function normalizeSubmissionPhoneDigits(value?: string | null) {
  const digits = (value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("2449")) return digits.slice(4, 12);
  if (digits.startsWith("9")) return digits.slice(1, 9);
  return digits.slice(-8);
}

function formatSubmissionPhone(digits: string) {
  return `+244 9${digits}`;
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Não foi possível ler o ficheiro selecionado."));
    reader.readAsDataURL(file);
  });
}

function normalizeText(value?: string | null) {
  return value?.trim().toLowerCase() ?? "";
}

/**
 * Renders an animated error message for a form field.
 * Uses AnimatePresence for smooth mount/unmount. Accessible via role+aria-live.
 */
function errorId(key: SubmissionFieldKey) {
  return `${String(key)}-error`;
}

function fieldError(
  errors: Record<string, string>,
  key: SubmissionFieldKey,
  touched = true,
  id?: string
) {
  const message = errors[key];
  const shouldShow = Boolean(touched && message);
  if (!shouldShow) return null;

  const text = message.startsWith("⚠") ? message : `⚠ ${message}`;
  return (
    <AnimatePresence>
      {shouldShow ? (
        <motion.p
          key={`err-${key}`}
          id={id || errorId(key)}
          role="alert"
          aria-live="polite"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15 }}
          className="mt-1.5 flex items-center gap-1 font-mono text-xs text-red-400"
        >
          {text}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}

/** Returns Tailwind classes for an input based on its validation state */
function inputCls(
  errors: Record<string, string>,
  key: SubmissionFieldKey,
  value: string | boolean | string[],
  base = "h-11 rounded-xl px-4 text-base md:text-sm",
  touched = false
) {
  const hasError = Boolean(errors[key]);
  const hasValue = Array.isArray(value) ? value.length > 0 : Boolean(value);
  if (hasError) return `${base} input-invalid`;
  if (touched && hasValue) return `${base} input-valid`;
  return base;
}

function extractObservationValue(observations: string | null, prefix: string) {
  if (!observations) return "";
  const line = observations.split("\n").find((entry) => entry.startsWith(prefix));
  return line ? line.slice(prefix.length).trim() : "";
}

function cleanEditableObservations(observations: string | null) {
  if (!observations) return "";

  return observations
    .split("\n")
    .filter((line) => ![
      "Docente orientador:",
      "Entidade:",
      "Média de preço estimado:",
    ].some((prefix) => line.startsWith(prefix)))
    .join("\n")
    .trim();
}

function typeFromReceipt(receiptType: string): SubmissionKind {
  if (receiptType === "BUSINESS") return "negocio";
  if (receiptType === "PRODUCT") return "produto";
  return "projeto";
}

function mapReceiptToForm(receipt: StudentSubmissionReceipt): SubmissionFormState {
  const leaderName = receipt.leaderName ?? "";

  return {
    leaderName,
    phoneDigits: normalizeSubmissionPhoneDigits(receipt.leaderPhone),
    academicCourse: getOfficialCourseFieldValue(receipt.course),
    name: receipt.name,
    description: receipt.description,
    area: receipt.area,
    advisor: extractObservationValue(receipt.observations, "Docente orientador: "),
    organizationName: extractObservationValue(receipt.observations, "Entidade: "),
    stage: receipt.stage ?? "",
    category: receipt.category ?? "",
    productType: receipt.productType ?? "",
    priceAverage: extractObservationValue(receipt.observations, "Média de preço estimado: "),
    repoUrl: receipt.repoUrl ?? "",
    websiteUrl: receipt.websiteUrl ?? "",
    observations: cleanEditableObservations(receipt.observations),
    agreeRules: true,
    paymentConfirmed: true,
    paymentProof: toAbsoluteAssetUrl(receipt.paymentProofPath) ?? "",
    paymentProofName: receipt.paymentProofPath ? "Comprovativo atual" : "",
    members: getAdditionalSubmissionMembers({
      leaderName,
      members: receipt.membersList,
    }),
    needs: receipt.needs,
  };
}

function hydrateFromStudent(form: SubmissionFormState, student: StudentProfile | null) {
  if (!student) return form;

  return {
    ...form,
    leaderName: form.leaderName || student.name || "",
    academicCourse: form.academicCourse || getOfficialCourseFieldValue(student.course),
    phoneDigits: form.phoneDigits || normalizeSubmissionPhoneDigits(student.phone),
  };
}

function withCurrentOption(options: readonly string[], value?: string | null) {
  const trimmedValue = value?.trim();

  if (!trimmedValue || options.includes(trimmedValue)) {
    return [...options];
  }

  return [trimmedValue, ...options];
}

function submissionTypeToApi(kind: SubmissionKind): CreateSubmissionInput["type"] {
  if (kind === "negocio") return "BUSINESS";
  if (kind === "produto") return "PRODUCT";
  return "PROJECT";
}

export default function Submeter() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const editId = Number(searchParams.get("editar"));
  const isEditMode = Number.isFinite(editId) && editId > 0;

  const requestedKind = submissionKinds.find(({ id }) => id === searchParams.get("tipo"))?.id ?? null;
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<SubmissionConfig>(defaultConfig);
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<StudentSubmissionReceipt | null>(null);
  const [kind, setKind] = useState<SubmissionKind | null>(null);
  const [form, setForm] = useState<SubmissionFormState>(emptyFormState);
  const [memberInput, setMemberInput] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touchedFields, setTouchedFields] = useState<Partial<Record<SubmissionFieldKey, boolean>>>({});
  const [isDragging, setIsDragging] = useState(false);
  const [proofReading, setProofReading] = useState(false);
  const latestPaymentProofRef = useRef("");
  const selectedPaymentProofFileRef = useRef<File | null>(null);

  const numberedDraft = useNumberedInviteDraft({
    studentId: isEditMode ? null : student?.id ?? null,
    form: {
      name: form.name.trim(),
      description: form.description.trim(),
      type: kind ? submissionTypeToApi(kind) : undefined,
      area: form.area,
      course: form.academicCourse,
      stage: form.stage,
      category: form.category,
      productType: form.productType,
      observations: form.observations,
      needs: form.needs,
    },
    onRecover: ({ form: restored }) => {
      if (!restored) return;
      if (restored.type) setKind(typeFromReceipt(restored.type));
      setForm((current) => ({
        ...current,
        name: restored.name ?? current.name,
        description: restored.description ?? current.description,
        area: restored.area ?? current.area,
        academicCourse: restored.course || current.academicCourse,
        stage: restored.stage ?? current.stage,
        category: restored.category ?? current.category,
        productType: restored.productType ?? current.productType,
        observations: restored.observations ?? current.observations,
        needs: restored.needs ?? current.needs,
      }));
    },
  });
  const numberedMode = !isEditMode && numberedDraft.draft !== null;


  useEffect(() => {
    const previousTitle = document.title;
    document.title = isEditMode ? "UOR Connect | Editar Submissão" : "UOR Connect | Submeter Exposição";
    return () => {
      document.title = previousTitle;
    };
  }, [isEditMode]);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setLoadFailed(false);

    // This choice is public. Never infer open registration or payment details
    // when the administration's configuration cannot be loaded.
    async function prepare() {
      const submissionConfig = await api.submissions.config();
      if (!active) return;
      if (typeof submissionConfig.isOpen !== "boolean") throw new Error("Estado indisponível");
      setConfig(submissionConfig);
      if (!isEditMode && (!requestedKind || !submissionConfig.isOpen)) {
        setKind(null);
        return;
      }
      const [currentStudent, receipt] = await Promise.all([
        api.auth.me(),
        isEditMode ? api.submissions.receipt(editId) : Promise.resolve(null),
      ]);
      if (!active) return;
      if (isEditMode && !receipt) throw new Error("Recibo indisponível");
      setStudent(currentStudent);
      setEditingReceipt(receipt);

      if (receipt) {
        const nextKind = typeFromReceipt(receipt.type);
        const nextForm = hydrateFromStudent(mapReceiptToForm(receipt), currentStudent);
        setKind(nextKind);
        latestPaymentProofRef.current = nextForm.paymentProof;
        selectedPaymentProofFileRef.current = null;
        setForm(nextForm);
        setTouchedFields({});
        setErrors({});
        return;
      }

      setKind(requestedKind);
      setMemberInput("");
      setForm(() => {
        const nextForm = hydrateFromStudent(emptyFormState, currentStudent);
        latestPaymentProofRef.current = nextForm.paymentProof;
        selectedPaymentProofFileRef.current = null;
        return nextForm;
      });
      setTouchedFields({});
      setErrors({});
    }

    prepare()
      .catch((error) => {
        if (!active) return;

        if (isAuthError(error)) {
          setToken(null);
          redirectToStudentLogin(
            navigate,
            buildRoutePath(location.pathname, location.search, location.hash),
            { replace: true, state: { from: location } }
          );
          return;
        }

        setLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [editId, isEditMode, location, navigate, requestedKind, retry]);

  const selectedKind = useMemo(() => submissionKinds.find((entry) => entry.id === kind) ?? null, [kind]);
  const paymentRequired = editingReceipt
    ? editingReceipt.paymentStatus !== "NOT_REQUIRED"
    : config.paymentRequired !== false;
  const previewDocumentSource = form.paymentProof || toAbsoluteAssetUrl(editingReceipt?.paymentProofPath);
  const editingLocked = Boolean(isEditMode && editingReceipt && !editingReceipt.canEdit);
  const submissionCopy = useMemo(() => getSubmissionCopy(kind), [kind]);
  const responsibleMemberName = form.leaderName || student?.name || "";
  const visibleTeamMembers = useMemo(
    () => buildSubmissionMembers({
      leaderName: responsibleMemberName,
      members: form.members,
    }),
    [form.members, responsibleMemberName]
  );
  const memberInputPlaceholder = getAdditionalMemberInputPlaceholder(form.members.length);
  const availableAreas = useMemo(
    () => withCurrentOption(kind === "projeto" ? projectAreas : kind === "negocio" ? businessAreas : productAreas, form.area),
    [form.area, kind]
  );
  const availableBusinessStages = useMemo(() => withCurrentOption(businessStages, form.stage), [form.stage]);
  const availableProductAreas = useMemo(() => withCurrentOption(productAreas, form.category), [form.category]);
  const availableProductTypes = useMemo(() => withCurrentOption(productTypes, form.productType), [form.productType]);

  const validateField = (key: SubmissionFieldKey, nextForm: SubmissionFormState, nextKind: SubmissionKind | null = kind) => {
    if (!nextKind) return null;

    // The responsible student is part of the team even when there are no extra names.
    const values = key === "members"
      ? { ...nextForm, members: buildSubmissionMembers(nextForm) }
      : nextForm;
    const parsed = buildSubmeterSchema(nextKind, paymentRequired).safeParse(values);
    if (parsed.success) return null;
    return parsed.error.issues.find((issue) => String(issue.path[0] ?? "form") === key)?.message ?? null;
  };

  const updateField = <K extends SubmissionFieldKey>(key: K, value: SubmissionFormState[K]) => {
    if (key === "paymentProof") {
      latestPaymentProofRef.current = typeof value === "string" ? value : "";
    }

    setForm((current) => {
      const nextForm = { ...current, [key]: value };
      const fieldError = validateField(key, nextForm);

      setTouchedFields((touched) => ({ ...touched, [key]: true }));
      setErrors((errs) => {
        if (!fieldError) {
          if (!errs[key]) return errs;
          const next = { ...errs };
          delete next[key];
          return next;
        }
        return { ...errs, [key]: fieldError };
      });

      return nextForm;
    });
  };

  const isTouched = (key: SubmissionFieldKey) => Boolean(touchedFields[key]);

  const toggleNeed = (value: string) => {
    updateField(
      "needs",
      form.needs.includes(value)
        ? form.needs.filter((entry) => entry !== value)
        : [...form.needs, value]
    );
  };

  const handlePickKind = (nextKind: SubmissionKind) => {
    if (!config.isOpen && !isEditMode) {
      toast.error("As candidaturas estão fechadas neste momento.");
      return;
    }

    navigate("/submeter?tipo=" + nextKind);
    setTouchedFields({});
    setErrors({});
    setForm((current) => hydrateFromStudent(current, student));
  };

  const handleProofSelected = async (file?: File | null) => {
    if (!file) {
      selectedPaymentProofFileRef.current = null;
      updateField("paymentProof", "");
      updateField("paymentProofName", "");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      selectedPaymentProofFileRef.current = null;
      toast.error("O comprovativo deve ter no máximo 5 MB.");
      return;
    }

    selectedPaymentProofFileRef.current = file;

    try {
      setProofReading(true);
      const dataUrl = await readFileAsDataUrl(file);
      if (!dataUrl.startsWith("data:")) {
        throw new Error("O ficheiro selecionado não gerou um comprovativo válido.");
      }
      const uploaded = await api.media.uploadDataUrl(dataUrl, "submission-payment-proofs", { allowDocuments: true });
      updateField("paymentProof", uploaded.url);
      updateField("paymentProofName", file.name);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao ler o comprovativo.");
    } finally {
      setProofReading(false);
    }
  };

  const resolvePaymentProofForSubmit = async () => {
    const currentProof = form.paymentProof || latestPaymentProofRef.current;
    if (currentProof) return currentProof;

    const selectedFile = selectedPaymentProofFileRef.current;
    if (!selectedFile) return "";

    try {
      setProofReading(true);
      const dataUrl = await readFileAsDataUrl(selectedFile);
      if (!dataUrl.startsWith("data:")) {
        throw new Error("O ficheiro selecionado não gerou um comprovativo válido.");
      }
      const uploaded = await api.media.uploadDataUrl(dataUrl, "submission-payment-proofs", { allowDocuments: true });
      updateField("paymentProof", uploaded.url);
      updateField("paymentProofName", selectedFile.name);
      return uploaded.url;
    } finally {
      setProofReading(false);
    }
  };

  const handleProofDrop: React.DragEventHandler<HTMLLabelElement> = async (event) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      await handleProofSelected(file);
    }
  };

  const handleDragOver: React.DragEventHandler<HTMLLabelElement> = (event) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave: React.DragEventHandler<HTMLLabelElement> = () => setIsDragging(false);

  const handleAddMember = () => {
    const cleaned = memberInput.trim();
    if (!cleaned) return;

    if (form.members.length >= MAX_ADDITIONAL_TEAM_MEMBERS) {
      toast.error(`Máximo de ${MAX_SUBMISSION_TEAM_MEMBERS} membros por candidatura.`);
      return;
    }

    if (isSubmittingStudentMember({ leaderName: responsibleMemberName, memberName: cleaned })) {
      toast.info("O teu nome já entra automaticamente como 1.º membro.");
      return;
    }

    if (form.members.some((member) => normalizeText(member) === normalizeText(cleaned))) {
      toast.info("Este membro já foi adicionado.");
      return;
    }

    updateField("members", [...form.members, cleaned]);
    setMemberInput("");
  };

  const handleRemoveMember = (member: string) => {
    updateField("members", form.members.filter((entry) => entry !== member));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!kind || saving) return;
    if (numberedDraft.recovering || numberedDraft.recoveryError) {
      toast.error("Recupera o convite antes de submeter o projeto.");
      return;
    }
    if (numberedDraft.draft && (numberedDraft.draft.state !== "PENDING" || Date.parse(numberedDraft.draft.expiresAt) <= Date.now())) {
      toast.error("O convite expirou. Abre o painel e gera um novo antes de submeter.");
      return;
    }

    if (paymentRequired && proofReading) {
      toast.info("Aguarda o carregamento do comprovativo terminar.");
      return;
    }

    let resolvedPaymentProof = paymentRequired ? (form.paymentProof || latestPaymentProofRef.current) : "";
    if (paymentRequired && !resolvedPaymentProof && selectedPaymentProofFileRef.current) {
      try {
        resolvedPaymentProof = await resolvePaymentProofForSubmit();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Falha ao ler o comprovativo.");
        return;
      }
    }

    const hydratedSubmissionForm = { ...form, paymentProof: resolvedPaymentProof };
    const submissionForm = {
      ...hydratedSubmissionForm,
      members: buildSubmissionMembers({
        leaderName: hydratedSubmissionForm.leaderName,
        members: numberedMode ? [] : hydratedSubmissionForm.members,
      }),
    };
    const parsed = buildSubmeterSchema(kind, paymentRequired).safeParse(submissionForm);
    if (!parsed.success) {
      const nextErrors = parsed.error.issues.reduce<Record<string, string>>((acc, issue) => {
        const key = String(issue.path[0] ?? "form");
        if (!acc[key]) acc[key] = issue.message;
        return acc;
      }, {});
      setErrors(nextErrors);
      setTouchedFields(Object.fromEntries(Object.keys(nextErrors).map((key) => [key, true])));
      const formElement = event.currentTarget;
      requestAnimationFrame(() => formElement?.querySelector('[role="alert"]')?.scrollIntoView?.({ block: "center" }));
      toast.error("Revê os campos destacados antes de continuar.");
      return;
    }

    if (!config.isOpen && !isEditMode) {
      toast.error("As candidaturas estão fechadas neste momento.");
      return;
    }

    if (editingLocked) {
      toast.error("Esta submissão já não pode ser editada.");
      return;
    }

    try {
      setSaving(true);
      const normalizedCourse = getOfficialCourseFieldValue(submissionForm.academicCourse);

      const syncedStudent = await syncStudentProfileIfNeeded(student, {
        name: submissionForm.leaderName,
        course: normalizedCourse || undefined,
        phone: formatSubmissionPhone(submissionForm.phoneDigits),
      });
      setStudent(syncedStudent ?? student);

      const observations = [
        submissionForm.observations.trim(),
        kind === "projeto" && submissionForm.advisor.trim() ? `Docente orientador: ${submissionForm.advisor.trim()}` : "",
        kind !== "projeto" && submissionForm.organizationName.trim() ? `Entidade: ${submissionForm.organizationName.trim()}` : "",
        kind === "produto" && submissionForm.priceAverage.trim() ? `Média de preço estimado: ${submissionForm.priceAverage.trim()}` : "",
      ].filter(Boolean).join("\n");

      const payload: CreateSubmissionInput = {
        name: submissionForm.name.trim(),
        description: submissionForm.description.trim() || undefined,
        members: submissionForm.members,
        numberedInviteDraftId: numberedDraft.draft?.draftId,
        leaderName: submissionForm.leaderName.trim(),
        leaderPhone: formatSubmissionPhone(submissionForm.phoneDigits),
        needs: submissionForm.needs,
        ...(paymentRequired ? { paymentProof: submissionForm.paymentProof, paymentConfirmed: true as const } : {}),
        repoUrl: submissionForm.repoUrl.trim() || undefined,
        websiteUrl: submissionForm.websiteUrl.trim() || undefined,
        observations: observations || undefined,
        agreeRules: true,
        type: submissionTypeToApi(kind),
        area: submissionForm.area,
        course: kind === "projeto" ? normalizedCourse : undefined,
        stage: kind === "negocio" ? submissionForm.stage : undefined,
        category: kind === "produto" ? submissionForm.category : undefined,
        productType: kind === "produto" ? submissionForm.productType : undefined,
      };

      if (isEditMode) {
        const updated = await api.submissions.updateOwn(editId, payload);
        toast.success("Submissão atualizada com sucesso.");
        navigate(updated.receiptPath);
        return;
      }

      await numberedDraft.waitForSaves();
      const created = await api.submissions.create(payload);
      if (numberedDraft.draft) numberedDraft.clear();
      toast.success("Submissão registada com sucesso.");
      navigate(created.receiptPath);
    } catch (error) {
      if (isAuthError(error)) {
        setToken(null);
        redirectToStudentLogin(
          navigate,
          buildRoutePath(location.pathname, location.search, location.hash),
          { replace: true, state: { from: location } }
        );
        return;
      }

      toast.error(error instanceof Error ? error.message : "Não foi possível guardar a submissão.");
    } finally {
      setSaving(false);
    }
  };

  if (loadFailed) {
    return (
      <div className="feira-list" role="alert">
        <h1>Inscrição indisponível</h1>
        <p>Não foi possível carregar os dados da candidatura. Confirma a ligação e tenta novamente.</p>
        <button className="feira-nav mt-5" onClick={() => setRetry((n) => n + 1)}>Tentar novamente</button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page-section">
        <div className="page-shell flex min-h-[60vh] items-center justify-center">
          <div className="surface-card flex items-center gap-3 px-6 py-5">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="text-sm font-medium text-muted-foreground">A preparar o formulário de submissão...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!kind) {
    return (
      <section className="feira-start" aria-labelledby="feira-title">
        <div className="feira-intro">
          <Link className="feira-back" to="/"><ArrowLeft size={16} /> Voltar ao início</Link>
          <div className="feira-kicker">Expositores</div>
          <h1 id="feira-title">Inscrição na feira</h1>
          <p>{config.isOpen
            ? paymentRequired
              ? "Escolhe o que vais apresentar. Entra com a tua conta de estudante, indica a equipa e anexa o comprovativo."
              : "Escolhe o que vais apresentar. Entra com a tua conta de estudante e indica a equipa. A inscrição é gratuita."
            : "Aqui poderás inscrever a tua equipa e escolher o que vais apresentar na próxima feira."}</p>
          <div className="feira-state" data-open={config.isOpen} role="status">
            <span>{config.isOpen ? "Inscrições abertas" : "Inscrições encerradas"}</span>
            {config.isOpen && config.paymentAmount ? <b>{config.paymentAmount}</b> : null}
          </div>
        </div>
        <div>
          <FeiraOptionPicker
            options={submissionKinds}
            disabled={!config.isOpen && !isEditMode}
            onPick={handlePickKind}
          />
          <p className="feira-tip">{config.isOpen
            ? "O recibo fica disponível em Minhas inscrições após o envio."
            : "As opções ficam disponíveis assim que a organização abrir as inscrições."}</p>
        </div>
      </section>
    );
  }

  return (
    <div className="feira-form" data-feira-theme={kind}>
      <div className="page-shell-narrow">
        <div className="feira-form-heading">
          <Link className="feira-back" to={isEditMode ? editingReceipt?.receiptPath || "/inscricoes" : "/inscricao"}>
            <ArrowLeft size={16} />{isEditMode ? "Voltar ao recibo" : "Voltar à seleção"}
          </Link>
          {selectedKind && <span className="feira-form-mark" aria-hidden><selectedKind.icon size={32} strokeWidth={1.6} /></span>}
          <div className="feira-kicker">{isEditMode ? "Editar inscrição" : "Inscrição na feira"}</div>
          <h1>{selectedKind?.label}</h1>
        </div>

        {editingLocked ? (
          <div className="surface-card border-rose-500/20 bg-rose-500/[0.05] p-5 text-sm leading-7 text-rose-700">
            Esta submissão já não pode ser editada porque saiu do estado pendente. O recibo continua acessível em <Link to={`/submissoes/${editingReceipt?.id}`} className="font-semibold underline">/submissoes/{editingReceipt?.id}</Link>.
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="responsive-two-col items-start">
          <section className="space-y-6">
            <div id="feira-responsavel" tabIndex={-1} className="surface-card space-y-5 p-6">
              <div>
                <h2 className="text-xl font-semibold">Responsável</h2>
                <p className="field-note mt-1">Confirma os teus dados. As alterações também actualizam o teu perfil de estudante.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="leaderName">Nome completo</Label>
                <Input id="leaderName" autoComplete="name" value={form.leaderName}
                  aria-invalid={Boolean(errors.leaderName)} aria-describedby={errors.leaderName ? errorId("leaderName") : undefined}
                  onChange={(e) => updateField("leaderName", e.target.value)}
                  className={inputCls(errors, "leaderName", form.leaderName, undefined, isTouched("leaderName"))} />
                {fieldError(errors, "leaderName")}
              </div>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="phoneDigits">Telemóvel</Label>
                  <div className="feira-phone">
                    <span>+244 9</span>
                    <Input id="phoneDigits" type="tel" inputMode="numeric" placeholder="XX XXX XXX"
                      aria-invalid={Boolean(errors.phoneDigits)} aria-describedby={errors.phoneDigits ? errorId("phoneDigits") : undefined}
                      value={form.phoneDigits}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "");
                        updateField("phoneDigits", digits.length > 8 ? normalizeSubmissionPhoneDigits(digits) : digits);
                      }}
                      className={inputCls(errors, "phoneDigits", form.phoneDigits)} />
                  </div>
                  {fieldError(errors, "phoneDigits")}
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="academicCourse">Curso académico</Label>
                  <Select value={form.academicCourse} onValueChange={(value) => updateField("academicCourse", value)}>
                    <SelectTrigger id="academicCourse" aria-invalid={Boolean(errors.academicCourse)}
                      className={inputCls(errors, "academicCourse", form.academicCourse)}>
                      <SelectValue placeholder="Seleciona o curso" />
                    </SelectTrigger>
                    <SelectContent>
                      {getOfficialCourseSelectOptions(form.academicCourse).map((course) => (
                        <SelectItem key={course} value={course}>{course}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldError(errors, "academicCourse")}
                </div>
              </div>
            </div>
            <div id="feira-candidatura" tabIndex={-1} className="surface-card space-y-5 p-6">
              <div>
                <h2 className="text-xl font-semibold">Dados da candidatura</h2>
              </div>

              <div className="space-y-2">
                <Label htmlFor="submissionName">{submissionCopy.nameLabel}</Label>
                <p className="field-note">{submissionCopy.nameNote}</p>
                <Input id="submissionName" value={form.name} onChange={(event) => updateField("name", event.target.value)} className={inputCls(errors, "name", form.name)} />
                {fieldError(errors, "name")}
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">{submissionCopy.descriptionLabel}</Label>
                <p className="field-note">{submissionCopy.descriptionNote}</p>
                <Textarea id="description" value={form.description} onChange={(event) => updateField("description", event.target.value.slice(0, 500))} className={`min-h-[140px] rounded-xl px-4 py-3 text-base md:text-sm ${errors.description ? 'input-invalid' : form.description.length >= 20 ? 'input-valid' : ''}`} />
                <div className="field-note flex items-center justify-between">
                  <span>Opcional</span>
                  <span className={form.description.length > 450 ? 'text-[hsl(var(--warning))]' : ''}>{form.description.length}/500</span>
                </div>
                {fieldError(errors, "description")}
              </div>

              <div className="responsive-two-col">
                <div className="space-y-2">
                  <Label htmlFor="area">Área principal</Label>
                  <p className="field-note">{submissionCopy.areaNote}</p>
                  <Select value={form.area} onValueChange={(value) => updateField("area", value)}>
                    <SelectTrigger
                      id="area"
                      aria-required="true"
                      aria-invalid={Boolean(errors.area)}
                      aria-describedby={errors.area ? errorId("area") : undefined}
                      className="h-11 rounded-xl px-4 text-base md:text-sm"
                    >
                      <SelectValue placeholder="Seleciona a área" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableAreas.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldError(errors, "area", isTouched("area"), errorId("area"))}
                </div>

                {kind === "projeto" ? (
                  <div className="space-y-2">
                    <Label htmlFor="advisor">Docente orientador</Label>
                    <p className="field-note">{submissionCopy.responsibleNote}</p>
                    <Input id="advisor" value={form.advisor} onChange={(event) => updateField("advisor", event.target.value)} className={inputCls(errors, "advisor", form.advisor)} />
                    {fieldError(errors, "advisor")}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="organizationName">Entidade responsável</Label>
                    <p className="field-note">{submissionCopy.responsibleNote}</p>
                    <Input id="organizationName" value={form.organizationName} onChange={(event) => updateField("organizationName", event.target.value)} className={inputCls(errors, "organizationName", form.organizationName)} />
                    {fieldError(errors, "organizationName")}
                  </div>
                )}
              </div>

              {kind === "negocio" ? (
                <div className="space-y-2">
                  <Label htmlFor="stage">Estágio do negócio</Label>
                  <p className="field-note">Indica se a ideia ainda está em validação, protótipo, MVP ou já em operação.</p>
                  <Select value={form.stage} onValueChange={(value) => updateField("stage", value)}>
                      <SelectTrigger
                        id="stage"
                        aria-required="true"
                        aria-invalid={Boolean(errors.stage)}
                        aria-describedby={errors.stage ? errorId("stage") : undefined}
                        className="h-11 rounded-xl px-4 text-base md:text-sm"
                      >
                        <SelectValue placeholder="Seleciona o estágio" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableBusinessStages.map((option) => (
                          <SelectItem key={option} value={option}>{option}</SelectItem>
                        ))}
                      </SelectContent>
                  </Select>
                  {fieldError(errors, "stage", isTouched("stage"), errorId("stage"))}
                </div>
              ) : null}

              {kind === "produto" ? (
                <div className="responsive-two-col">
                  <div className="space-y-2">
                    <Label htmlFor="category">Categoria do produto</Label>
                    <p className="field-note">Escolhe a família onde o produto será mais fácil de encontrar.</p>
                    <Select value={form.category} onValueChange={(value) => updateField("category", value)}>
                      <SelectTrigger
                        id="category"
                        aria-required="true"
                        aria-invalid={Boolean(errors.category)}
                        aria-describedby={errors.category ? errorId("category") : undefined}
                        className="h-11 rounded-xl px-4 text-base md:text-sm"
                      >
                        <SelectValue placeholder="Seleciona a categoria" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableProductAreas.map((option) => (
                          <SelectItem key={option} value={option}>{option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {fieldError(errors, "category", isTouched("category"), errorId("category"))}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="productType">Tipo do produto</Label>
                    <p className="field-note">Define se o produto será apresentado como físico, digital ou híbrido.</p>
                    <Select value={form.productType} onValueChange={(value) => updateField("productType", value)}>
                      <SelectTrigger
                        id="productType"
                        aria-required="true"
                        aria-invalid={Boolean(errors.productType)}
                        aria-describedby={errors.productType ? errorId("productType") : undefined}
                        className="h-11 rounded-xl px-4 text-base md:text-sm"
                      >
                        <SelectValue placeholder="Seleciona o formato" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableProductTypes.map((option) => (
                          <SelectItem key={option} value={option}>{option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {fieldError(errors, "productType", isTouched("productType"), errorId("productType"))}
                  </div>
                </div>
              ) : null}

              {kind === "produto" ? (
                <div className="space-y-2">
                  <Label htmlFor="priceAverage">Média de preço estimado</Label>
                  <p className="field-note">Usa apenas números para indicar uma referência simples de preço.</p>
                  <Input
                    id="priceAverage"
                    value={form.priceAverage}
                    onChange={(event) => updateField("priceAverage", event.target.value)}
                    aria-invalid={Boolean(errors.priceAverage)}
                    aria-describedby={errors.priceAverage ? errorId("priceAverage") : undefined}
                    className={inputCls(errors, "priceAverage", form.priceAverage, undefined, isTouched("priceAverage"))}
                  />
                  {fieldError(errors, "priceAverage", isTouched("priceAverage"), errorId("priceAverage"))}
                </div>
              ) : null}

              <div className="responsive-two-col">
                <div className="space-y-2">
                  <Label htmlFor="repoUrl">Repositório (opcional)</Label>
                  <p className="field-note">Cola o link do código ou protótipo técnico, se existir.</p>
                  <Input id="repoUrl" value={form.repoUrl} onChange={(event) => updateField("repoUrl", event.target.value)} placeholder="https://github.com/..." className={inputCls(errors, "repoUrl", form.repoUrl)} />
                  {fieldError(errors, "repoUrl")}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="websiteUrl">Website / Link (opcional)</Label>
                  <p className="field-note">Cola uma página, demonstração, portefólio ou vídeo de apoio.</p>
                  <Input id="websiteUrl" value={form.websiteUrl} onChange={(event) => updateField("websiteUrl", event.target.value)} placeholder="https://..." className={inputCls(errors, "websiteUrl", form.websiteUrl)} />
                  {fieldError(errors, "websiteUrl")}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="observations">Observações (opcional)</Label>
                <p className="field-note">Acrescenta detalhes logísticos ou informações que a organização deve saber.</p>
                <Textarea id="observations" value={form.observations} onChange={(event) => updateField("observations", event.target.value.slice(0, 500))} className="min-h-[120px] rounded-xl px-4 py-3 text-base md:text-sm" />
                {fieldError(errors, "observations")}
              </div>
            </div>

            <div id="feira-equipa" tabIndex={-1} className="surface-card space-y-5 p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold">Equipa</h2>
                  <p className="field-note mt-1">Tu és o 1.º membro automaticamente. Adiciona os restantes nomes. Até {MAX_SUBMISSION_TEAM_MEMBERS} membros no total.</p>
                </div>
                <span className="shrink-0 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold text-primary">
                  {numberedMode && numberedDraft.draft ? numberedDraft.draft.vacancyCount + (numberedDraft.draft.vacancyCount === 1 ? " vaga" : " vagas") : visibleTeamMembers.length + (visibleTeamMembers.length === 1 ? " membro" : " membros")}
                </span>
              </div>

              <div className="feira-add-member flex flex-col gap-3 sm:flex-row">
                <Input aria-label="Nome do membro a adicionar" value={memberInput} disabled={numberedMode} onChange={(event) => setMemberInput(event.target.value)} placeholder={memberInputPlaceholder} className="h-11 flex-1 rounded-xl px-4 text-base md:text-sm" />
                <Button type="button" disabled={numberedMode} onClick={handleAddMember} className="h-11 rounded-xl">
                  <Plus className="mr-2 h-4 w-4" />
                  Adicionar
                </Button>
              </div>
              {!isEditMode && student && (
                <NumberedInvitePanel
                  theme={kind}
                  draft={numberedDraft.draft}
                  recovering={numberedDraft.recovering}
                  recoveryError={numberedDraft.recoveryError}
                  namedCount={form.members.length}
                  disabled={saving || !config.isOpen}
                  savingChanges={numberedDraft.savingChanges}
                  saveError={numberedDraft.saveError}
                  onGenerate={numberedDraft.generate}
                  onCancel={numberedDraft.cancel}
                  onRetry={numberedDraft.retryRecovery}
                />
              )}
              {fieldError(errors, "members", !numberedMode)}

              <div className="surface-scroll-y max-h-[32dvh] rounded-3xl border border-border/60 bg-background/80 p-4">
                {numberedMode ? (
                  <p className="text-sm text-muted-foreground">{responsibleMemberName || "Tu"} · responsável. Os colegas entram pelo link de participação.</p>
                ) : visibleTeamMembers.length === 0 ? (
                  <p className="text-sm text-muted-foreground">O teu nome entra automaticamente como primeiro membro.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {visibleTeamMembers.map((member, index) => {
                      const isResponsible = index === 0 && isSubmittingStudentMember({
                        leaderName: responsibleMemberName,
                        memberName: member,
                      });

                      return (
                        <div key={`${member}-${index}`} className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-muted/20 p-4">
                          <span className="min-w-0 break-words text-sm font-medium">{member}</span>
                          {isResponsible ? (
                            <span className="h-9 shrink-0 rounded-xl px-3 py-2 text-xs font-semibold text-muted-foreground">1.º</span>
                          ) : (
                            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0 rounded-xl" aria-label={`Remover ${member}`} onClick={() => handleRemoveMember(member)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div id="feira-necessidades" tabIndex={-1} className="surface-card space-y-5 p-6">
              <div>
                <h2 className="text-xl font-semibold">{paymentRequired ? "Pagamento e necessidades" : "Necessidades da exposição"}</h2>
                {paymentRequired ? <div className="feira-payment">
                  <strong>{config.paymentAmount} · {config.accountName}</strong>
                  <span>IBAN: {config.iban}</span>
                  {config.paymentInstructions && <span>{config.paymentInstructions}</span>}
                </div> : <p className="mt-2 text-sm">Inscrição gratuita. Não é necessário anexar comprovativo.</p>}
              </div>

              {paymentRequired && <>
              <label
                className={`feira-proof grid cursor-pointer gap-4 rounded-[18px] border border-dashed p-5 transition-all ${
                  isDragging ? "border-primary bg-primary/10 shadow-[0_18px_36px_rgba(255,94,0,0.14)]" : "border-primary/30 bg-[linear-gradient(135deg,rgba(255,94,0,0.05),rgba(0,184,148,0.06))] hover:border-primary/50 hover:bg-primary/5"
                }`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleProofDrop}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{form.paymentProofName || "Selecionar PDF ou imagem do comprovativo"}</p>
                  <p className="mt-1 text-xs leading-6 text-muted-foreground">PDF, PNG, JPG ou WEBP, até 5 MB.</p>
                </div>
                <div className="inline-flex h-11 w-fit items-center justify-center rounded-xl bg-primary/10 px-4 text-sm font-semibold text-primary">
                  <Paperclip className="mr-2 h-4 w-4" />
                  Escolher ficheiro
                </div>
                <input
                  type="file"
                  aria-label="Comprovativo de pagamento"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(event) => {
                    const input = event.currentTarget;
                    const file = input.files?.[0] ?? null;
                    void handleProofSelected(file).finally(() => {
                      input.value = "";
                    });
                  }}
                />
              </label>
              {fieldError(errors, "paymentProof")}
              {proofReading ? (
                <p className="text-xs font-medium text-primary">A carregar o comprovativo selecionado...</p>
              ) : form.paymentProof ? (
                <p className="text-xs font-medium text-emerald-600">Comprovativo carregado e pronto para envio.</p>
              ) : null}

              {form.paymentProof ? (
                <div className="flex justify-end">
                  <Button type="button" variant="ghost" size="sm" onClick={() => void handleProofSelected(null)}>
                    Remover ficheiro
                  </Button>
                </div>
              ) : null}

              <ResponsiveDocumentViewer
                title="Comprovativo anexado"
                source={previewDocumentSource}
                fileName={form.paymentProofName || (editingReceipt?.paymentProofPath ? "Comprovativo atual" : null)}
              />
              </>}

              <div className="responsive-grid">
                {needsOptions.map((option) => (
                  <label key={option} className="premium-check-card">
                    <Checkbox checked={form.needs.includes(option)} onCheckedChange={() => toggleNeed(option)} className="mt-1" />
                    <span className="text-sm leading-6">{option}</span>
                  </label>
                ))}
              </div>

              {paymentRequired && <>
              <label className="premium-check-card">
                <Checkbox checked={form.paymentConfirmed} onCheckedChange={(value) => updateField("paymentConfirmed", Boolean(value) as true)} className="mt-1" />
                <span className="text-sm leading-6">Confirmo que já fiz a transferência e anexei o respetivo comprovativo.</span>
              </label>
              {fieldError(errors, "paymentConfirmed")}
              </>}

              <label className="premium-check-card">
                <Checkbox checked={form.agreeRules} onCheckedChange={(value) => updateField("agreeRules", Boolean(value) as true)} className="mt-1" />
                <span className="text-sm leading-6">Li as regras da exposição e aceito que a submissão fique associada à minha conta de estudante.</span>
              </label>
              {fieldError(errors, "agreeRules")}
            </div>
          </section>

          <aside className="feira-summary space-y-6" aria-label="Resumo da inscrição">
            <div className="surface-card space-y-4 p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <FileBadge2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-lg font-semibold">Resumo</p>
                </div>
              </div>

              <div className="feira-summary-details space-y-3">
                <div className="feira-summary-type rounded-2xl border border-border/60 bg-muted/20 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Tipo</p>
                  <p className="mt-2 text-sm font-semibold">{selectedKind?.label}</p>
                </div>
                {paymentRequired && <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">IBAN</p>
                  <p className="mt-2 break-words text-sm font-semibold">{config.iban}</p>
                </div>}
                <div className="feira-summary-cost rounded-2xl border border-border/60 bg-muted/20 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{paymentRequired ? "Montante" : "Inscrição"}</p>
                  <p className="mt-2 text-sm font-semibold">{paymentRequired ? config.paymentAmount : "Gratuita"}</p>
                </div>
                {editingReceipt ? (
                  <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Estado atual</p>
                    <p className="mt-2 text-sm font-semibold">{editingReceipt.statusLabel}</p>
                    <Button asChild variant="link" className="mt-2 h-auto p-0">
                      <Link to={editingReceipt.receiptPath}>
                        Abrir recibo atual
                        <ExternalLink className="ml-2 h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                ) : null}
              </div>
              <nav className="feira-summary-sections" aria-label="Ir para a secção">
                {[
                  { id: "responsavel", label: "Responsável", detail: form.leaderName || "Nome e contacto" },
                  { id: "candidatura", label: "Dados da candidatura", detail: form.name || submissionCopy.nameLabel },
                  { id: "equipa", label: "Equipa", detail: numberedMode && numberedDraft.draft
                    ? numberedDraft.draft.vacancyCount + (numberedDraft.draft.vacancyCount === 1 ? " vaga" : " vagas")
                    : visibleTeamMembers.length + (visibleTeamMembers.length === 1 ? " membro" : " membros") },
                  { id: "necessidades", label: paymentRequired ? "Pagamento e necessidades" : "Necessidades da exposição",
                    detail: form.needs.join(", ") || "Recursos e regras" },
                ].map(({ id, label, detail }) => (
                  <button key={id} type="button" aria-controls={`feira-${id}`}
                    onClick={() => {
                      // A route change would reload the form and discard unsaved values.
                      const section = document.getElementById(`feira-${id}`);
                      section?.focus({ preventScroll: true });
                      section?.scrollIntoView({ block: "start" });
                    }}>
                    <span><strong>{label}</strong><small>{detail}</small></span>
                    <ArrowLeft size={16} aria-hidden />
                  </button>
                ))}
              </nav>
            </div>

            <div className="surface-card p-6">
              <div className="flex flex-col gap-3">
                <Button type="submit" disabled={saving || proofReading || editingLocked || numberedDraft.recovering || Boolean(numberedDraft.recoveryError) || (!config.isOpen && !isEditMode)} className="h-11 rounded-xl">
                  {saving || proofReading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                  {proofReading ? "A carregar comprovativo" : isEditMode ? "Atualizar e voltar ao recibo" : "Submeter e abrir recibo"}
                </Button>
                <Button asChild variant="outline" className="h-11 rounded-xl">
                  <Link to="/inscricoes">Minhas inscrições</Link>
                </Button>
              </div>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}
