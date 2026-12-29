import { Suspense, lazy, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Ban,
  Camera,
  ImagePlus,
  Check,
  Lock,
} from "lucide-react";
import { toast } from "@/components/ui/sonner";
import { api, getSessionStudent, getToken, isAuthError, isForbiddenError, setToken, type AdminAccessProfile, type TeamCredentialAdminSessionProfile, type TeamCredentialPublicSubmission, type TeamCredentialRequirement } from "@/lib/api";
import { readCompressedImageFileAsDataUrl } from "@/lib/project-media";
import { NucleusArrow, NucleusLayout, NucleusLoader } from "@/features/nucleus/NucleusLayout";

const AdminWorkspace = lazy(() => import("@/features/admin/AdminWorkspace"));

type AdminProfileForm = TeamCredentialPublicSubmission;

function normalizeSocialUrl(value?: string | null) {
  const trimmed = value?.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function buildInitialProfileForm(profile: TeamCredentialAdminSessionProfile): AdminProfileForm {
  return {
    name: profile.student?.name ?? profile.member?.name ?? "",
    email: profile.student?.email ?? profile.member?.email ?? "",
    phone: profile.student?.phone ?? profile.member?.phone ?? "",
    course: profile.student?.course ?? profile.member?.course ?? "",
    organization: profile.member?.organization ?? "Universidade Oscar Ribas",
    bio: profile.student?.bio ?? profile.member?.bio ?? "",
    photoUrl: profile.student?.avatarUrl ?? profile.member?.photoUrl ?? "",
    address: profile.student?.address ?? "",
    instagramUrl: profile.student?.instagramUrl ?? "",
    facebookUrl: profile.student?.facebookUrl ?? "",
    linkedinUrl: profile.student?.linkedinUrl ?? "",
    githubUrl: profile.student?.githubUrl ?? "",
    websiteUrl: profile.student?.websiteUrl ?? "",
    consentPhotoCredential: false,
    consentPublicProfile: false,
    consentSocialLinks: false,
    consentSms: false,
    consentWhatsapp: false,
  };
}

function buildAdminProfileMissingFields(form: AdminProfileForm, profile: TeamCredentialAdminSessionProfile): TeamCredentialRequirement[] {
  return [
    { key: "name", label: "Nome completo", required: true, ready: Boolean(form.name.trim()) },
    { key: "photoUrl", label: "Fotografia", required: true, ready: Boolean(form.photoUrl?.trim()) },
    { key: "consentPhotoCredential", label: "Consentimento da fotografia", required: true, ready: form.consentPhotoCredential === true },
    { key: "team", label: "Equipa ou área", required: true, ready: Boolean(profile.member?.team?.trim()) },
    { key: "role", label: "Cargo", required: true, ready: Boolean(profile.member?.role?.trim()) },
    { key: "accessLevel", label: "Nível de acesso", required: true, ready: Boolean(profile.member?.accessLevel?.trim()) },
    { key: "phone", label: "Telefone", required: false, ready: Boolean(form.phone?.trim()) },
    { key: "email", label: "Email", required: false, ready: Boolean(form.email?.trim()) },
  ]
    .filter((item) => !item.ready)
    .map(({ key, label, required }) => ({ key, label, required }));
}

function getAdminProfileCompletionScore(missingFields: TeamCredentialRequirement[]) {
  const requiredTotal = 6;
  const missingRequired = missingFields.filter((item) => item.required).length;
  return Math.max(0, Math.round(((requiredTotal - missingRequired) / requiredTotal) * 100));
}

function AdminAccessFallback({ message = "A preparar a consola" }: { message?: string }) {
  const firstName = getSessionStudent()?.name?.trim().split(/\s+/)[0];
  return (
    <NucleusLayout screen="A06" header="hidden">
      <NucleusLoader label="Consola NEIC" title={firstName ? `Olá de novo, ${firstName}` : "Consola NEIC"} subtitle={message} />
    </NucleusLayout>
  );
}

function AdminAccessDenied({ forbidden }: { forbidden: boolean }) {
  const student = forbidden ? getSessionStudent() : null;
  return (
    <NucleusLayout screen={forbidden ? "A08" : "A01"}>
      <section className="nucleus-outcome nucleus-screen nucleus-outcome-left">
        <div className="nucleus-denied-message">
        <span className={`nucleus-symbol${forbidden ? " nucleus-symbol-error" : ""}`}>
          {forbidden ? <Ban size={22} /> : <Lock size={22} />}
        </span>
        <h1>{forbidden ? "Esta conta não tem acesso" : "Área reservada ao Núcleo"}</h1>
        <p className="nucleus-muted">{forbidden
          ? student?.studentNumber ? `A conta ${student.studentNumber} não está autorizada a entrar na consola.` : "A tua conta não tem permissões para aceder à consola administrativa."
          : "Inicia sessão com uma conta autorizada para abrir a consola administrativa."}</p>
        </div>
        {student && <dl className="nucleus-denied-account">
          <div><dt>Conta</dt><dd>{student.name ?? student.studentNumber}</dd></div>
          <div><dt>Perfil</dt><dd>Estudante</dd></div>
        </dl>}
        <div className="nucleus-bottom">
          <Link className="nucleus-button" to="/admin/login" onClick={() => setToken(null)}>
            {forbidden ? "Entrar com outra conta" : "Entrar com conta autorizada"}
          </Link>
          <Link className="nucleus-text-link" to={forbidden ? "/sobre" : "/"}>{forbidden ? "Pedir acesso ao Núcleo" : "Voltar ao portal público"}</Link>
        </div>
      </section>
    </NucleusLayout>
  );
}

function AdminProfileCompletionGate({
  profile,
  onCompleted,
}: {
  profile: TeamCredentialAdminSessionProfile;
  onCompleted: () => void;
}) {
  const [form, setForm] = useState<AdminProfileForm>(() => buildInitialProfileForm(profile));
  const [saving, setSaving] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);

  const updateForm = <Key extends keyof AdminProfileForm>(key: Key, value: AdminProfileForm[Key]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handlePhoto = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Seleciona uma imagem válida.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 5 MB.");
      return;
    }

    setReadingPhoto(true);
    try {
      updateForm("photoUrl", await readCompressedImageFileAsDataUrl(file, { maxLength: 460_000, maxDimension: 512, lowMemory: true }));
    } catch {
      toast.error("Não foi possível preparar a fotografia. Tenta escolher uma imagem menor da galeria ou fecha outras aplicações e tenta novamente.");
    } finally {
      setReadingPhoto(false);
    }
  };

  const missingFields = buildAdminProfileMissingFields(form, profile);
  const missingRequiredFields = missingFields.filter((item) => item.required);
  const completionScore = getAdminProfileCompletionScore(missingFields);
  const allRequiredDone = missingRequiredFields.length === 0;

  const handleSubmit = async () => {
    if (readingPhoto || saving) return;
    if (!allRequiredDone) {
      toast.info(`Completa: ${missingRequiredFields.map((field) => field.label).join(", ")}.`);
      return;
    }

    setSaving(true);
    try {
      const normalizedForm = {
        ...form,
        name: form.name.trim(),
        instagramUrl: normalizeSocialUrl(form.instagramUrl),
        facebookUrl: normalizeSocialUrl(form.facebookUrl),
        linkedinUrl: normalizeSocialUrl(form.linkedinUrl),
        githubUrl: normalizeSocialUrl(form.githubUrl),
        websiteUrl: normalizeSocialUrl(form.websiteUrl),
      };

      if (!profile.student?.profileCompletedAt) {
        await api.auth.completeProfile({
          name: normalizedForm.name,
          avatarUrl: normalizedForm.photoUrl ?? "",
          bio: normalizedForm.bio ?? "",
          address: normalizedForm.address ?? "",
          instagramUrl: normalizedForm.instagramUrl,
          facebookUrl: normalizedForm.facebookUrl,
          linkedinUrl: normalizedForm.linkedinUrl,
          githubUrl: normalizedForm.githubUrl,
          websiteUrl: normalizedForm.websiteUrl,
          consentPhotoCredential: normalizedForm.consentPhotoCredential,
          consentPublicProfile: normalizedForm.consentPublicProfile,
          consentSocialLinks: normalizedForm.consentSocialLinks,
          consentSms: normalizedForm.consentSms,
          consentWhatsapp: normalizedForm.consentWhatsapp,
        });
      }

      await api.auth.updateMe({
        name: normalizedForm.name,
        email: normalizedForm.email ?? undefined,
        phone: normalizedForm.phone ?? undefined,
        course: normalizedForm.course ?? undefined,
        avatarUrl: normalizedForm.photoUrl ?? null,
        bio: normalizedForm.bio ?? null,
        address: normalizedForm.address ?? null,
        instagramUrl: normalizedForm.instagramUrl,
        facebookUrl: normalizedForm.facebookUrl,
        linkedinUrl: normalizedForm.linkedinUrl,
        githubUrl: normalizedForm.githubUrl,
        websiteUrl: normalizedForm.websiteUrl,
        consentPhotoCredential: normalizedForm.consentPhotoCredential,
        consentPublicProfile: normalizedForm.consentPublicProfile,
        consentSocialLinks: normalizedForm.consentSocialLinks,
        consentSms: normalizedForm.consentSms,
        consentWhatsapp: normalizedForm.consentWhatsapp,
      });

      await api.teamCredentials.adminSessionProfile();
      toast.success("Perfil UOR Connect atualizado e sincronizado com as credenciais.");
      onCompleted();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar o perfil.");
    } finally {
      setSaving(false);
    }
  };

  const details = [
    { title: "Nome completo", text: form.name || "Por preencher", ready: Boolean(form.name) },
    { title: "Telefone", text: form.phone || "Por preencher", ready: Boolean(form.phone) },
    { title: "Fotografia", text: "Usada na credencial administrativa", ready: Boolean(form.photoUrl) },
    { title: "Consentimento", text: "Usar a fotografia na credencial", ready: form.consentPhotoCredential === true },
  ];
  const firstName = form.name.trim().split(/\s+/)[0];

  return (
    <NucleusLayout screen="A07" title="Consola NEIC">
      <section className="nucleus-flow-stack nucleus-screen">
        <div className="nucleus-completion">
          <span className="nucleus-score" aria-label={`Perfil ${completionScore}% completo`}>
            <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r="28" className="nucleus-score-track" />
              <circle cx="32" cy="32" r="28" pathLength="100" strokeDasharray={`${completionScore} 100`} className="nucleus-score-progress" />
            </svg>
            <strong>{completionScore}%</strong>
          </span>
          <div className="nucleus-heading">
            <h1>{firstName ? `Falta pouco, ${firstName}` : "Completa o teu perfil"}</h1>
            <p>Completa o perfil para abrir a consola.</p>
          </div>
        </div>

        <div className="nucleus-profile-upload">
          <span className="nucleus-profile-photo">
            {form.photoUrl ? <img src={form.photoUrl} alt="" /> : <Camera size={24} />}
          </span>
          <div className="nucleus-flow-stack">
            <strong>{form.photoUrl ? "Fotografia da credencial" : "Adiciona a tua fotografia"}</strong>
            <div className="nucleus-photo-options nucleus-profile-photo-options">
              <label className="nucleus-button"><Camera size={16} /> {form.photoUrl ? "Tirar nova fotografia" : "Tirar fotografia"}
                <input type="file" accept="image/*" capture="user" className="sr-only" aria-label="Tirar fotografia" disabled={saving || readingPhoto}
                  onChange={event => { const file = event.currentTarget.files?.[0] ?? null; event.currentTarget.value = ""; void handlePhoto(file); }} />
              </label>
              <label className="nucleus-secondary"><ImagePlus size={16} /> Escolher da galeria
                <input type="file" accept="image/*" className="sr-only" aria-label="Escolher da galeria" disabled={saving || readingPhoto}
                  onChange={event => { const file = event.currentTarget.files?.[0] ?? null; event.currentTarget.value = ""; void handlePhoto(file); }} />
              </label>
            </div>
            {readingPhoto && <p className="nucleus-muted" role="status">A preparar a fotografia…</p>}
          </div>
        </div>

        <ul className="nucleus-timeline nucleus-profile-checks">
          {details.map(item => (
            <li key={item.title} data-ready={item.ready}>
              <span>{item.ready ? <Check size={15} /> : <span className="nucleus-status-dot" />}</span>
              <div><strong>{item.title}</strong><p>{item.text}</p></div>
              {item.title === "Consentimento" && <label className="nucleus-switch">
                <input aria-label="Autorizar uso da fotografia na credencial" type="checkbox"
                  checked={form.consentPhotoCredential === true}
                  onChange={event => updateForm("consentPhotoCredential", event.target.checked)} />
                <span aria-hidden="true" />
              </label>}
            </li>
          ))}
        </ul>
        {missingRequiredFields.some(field => ["team", "role", "accessLevel"].includes(field.key)) && (
          <p className="nucleus-message">Confirma a equipa, a função e o nível de acesso com o responsável pelo Núcleo.</p>
        )}

        <details className="nucleus-details">
          <summary>Rever dados do perfil</summary>
          <div className="nucleus-flow-stack">
            {([
              ["name", "Nome completo", "text"], ["email", "E-mail", "email"], ["phone", "Telefone", "tel"],
              ["course", "Área ou curso", "text"], ["address", "Morada opcional", "text"],
              ["instagramUrl", "Instagram", "text"], ["facebookUrl", "Facebook", "text"], ["linkedinUrl", "LinkedIn", "text"],
              ["githubUrl", "GitHub", "text"], ["websiteUrl", "Site ou portfólio", "text"],
            ] as const).map(([key, title, type]) => (
              <label className="nucleus-field" key={key}>{title}
                <input className="nucleus-input" type={type} value={form[key] ?? ""}
                  onChange={event => updateForm(key, event.target.value)} />
              </label>
            ))}
            <label className="nucleus-field">Resumo do perfil
              <textarea className="nucleus-input" rows={3} value={form.bio ?? ""} onChange={event => updateForm("bio", event.target.value)} />
            </label>
            <label className="nucleus-check">
              <input type="checkbox" checked={form.consentPublicProfile === true}
                onChange={event => updateForm("consentPublicProfile", event.target.checked)} />
              Autorizo mostrar a minha bio e fotografia no perfil público da equipa.
            </label>
            <label className="nucleus-check">
              <input type="checkbox" checked={form.consentSocialLinks === true}
                onChange={event => updateForm("consentSocialLinks", event.target.checked)} />
              Autorizo mostrar as minhas redes sociais no perfil público.
            </label>
          </div>
        </details>
        <div className="nucleus-bottom">
          <button className="nucleus-button nucleus-primary-action" disabled={readingPhoto || saving || !allRequiredDone} onClick={() => void handleSubmit()}>
            {saving ? <>A guardar… <span className="nucleus-spinner" /></> : <>Guardar e entrar <NucleusArrow /></>}
          </button>
        </div>
      </section>
    </NucleusLayout>
  );
}

export default function Admin() {
  const [state, setState] = useState<"checking" | "allowed" | "profile-incomplete" | "unauthenticated" | "forbidden">("checking");
  const [adminAccess, setAdminAccess] = useState<AdminAccessProfile | null>(null);
  const [adminProfileGate, setAdminProfileGate] = useState<TeamCredentialAdminSessionProfile | null>(null);

  useEffect(() => {
    let active = true;

    if (!getToken()) {
      setState("unauthenticated");
      return;
    }

    Promise.all([
      api.students.adminAccess(),
      api.teamCredentials.adminSessionProfile(),
    ])
      .then(([profile, sessionProfile]) => {
        if (active) {
          setAdminAccess(profile);
          setAdminProfileGate(sessionProfile);
          setState(sessionProfile.requiresCompletion ? "profile-incomplete" : "allowed");
        }
      })
      .catch((error) => {
        if (!active) return;
        if (isAuthError(error)) {
          setToken(null);
          setAdminAccess(null);
          setAdminProfileGate(null);
          setState("unauthenticated");
          return;
        }
        if (isForbiddenError(error)) {
          setAdminAccess(null);
          setAdminProfileGate(null);
          setState("forbidden");
          return;
        }
        setAdminAccess(null);
        setAdminProfileGate(null);
        setState("forbidden");
      });

    return () => {
      active = false;
    };
  }, []);

  if (state === "checking") return <AdminAccessFallback />;
  if (state === "profile-incomplete" && adminProfileGate) {
    return <AdminProfileCompletionGate profile={adminProfileGate} onCompleted={() => setState("allowed")} />;
  }
  if (state === "unauthenticated" || state === "forbidden") {
    return <AdminAccessDenied forbidden={state === "forbidden"} />;
  }

  return (
    <Suspense fallback={<AdminAccessFallback message="A carregar módulos administrativos..." />}>
      <AdminWorkspace adminAccess={adminAccess} />
    </Suspense>
  );
}
