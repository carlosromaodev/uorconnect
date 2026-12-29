import { lazy, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  Award, BadgeCheck, Camera, Check, ChevronDown, CircleAlert, Clock3, Database, Download,
  FileText, Globe2, GraduationCap, ImagePlus, Landmark, Lightbulb, Megaphone, MessageSquare,
  Link as ChainLink, Share2, TriangleAlert, Truck, Users, Wallet, Wrench,
} from "lucide-react";
import { StudentLoginForm } from "@/components/auth/StudentLoginForm";
import { getSessionStudent, getToken, setToken, api, ApiError, isAuthError, isForbiddenError, type StudentProfile, type TeamCredentialMember, type TeamCredentialNucleusContext, type TeamCredentialPublicSubmission, type TeamMembershipClaim } from "@/lib/api";
import { readCompressedImageFileAsDataUrl } from "@/lib/project-media";
import { downloadBlobFile } from "@/lib/student-documents";
import { NucleusArrow, NucleusDrift, NucleusHandoff, NucleusLayout, NucleusLoader, NucleusLogo, NucleusQR, NucleusRisingLogo, NucleusWipe, nucleusName } from "./NucleusLayout";
import { formatNucleusDay, formatNucleusMoment } from "./nucleus-format";
import { nucleusConfetti } from "./nucleus-confetti";
import { DelegateClassArea, DelegateConfirmed, DelegateInvite, DelegateNoMandate, DelegateRequestSent } from "./DelegateScreens";

function greetingWord(now = new Date()) {
  const hour = (now.getUTCHours() + 1) % 24; // Luanda
  return hour < 12 ? "Bom dia" : hour < 19 ? "Boa tarde" : "Boa noite";
}

const LegacyInvitation = lazy(() => import("@/pages/TeamCredentialInvitation"));

const areaThemes = {
  SECRETARIA_GERAL: { color: "#3e5c76", Icon: FileText },
  TESOURARIA: { color: "#2f7a55", Icon: Wallet },
  ACADEMICA_FORMACAO: { color: "#6a4c93", Icon: GraduationCap },
  TECNOLOGIA_DADOS: { color: "#1f6f8b", Icon: Database },
  MARKETING: { color: "#c9502f", Icon: Megaphone },
  EVENTOS_PROJETOS: { color: "#c96017", Icon: Lightbulb },
  RELACOES_INTERNAS: { color: "#a8436f", Icon: Users },
  RELACOES_EXTERNAS: { color: "#2f6e9e", Icon: Globe2 },
  LOGISTICA: { color: "#8a6a36", Icon: Truck },
  PROTOCOLO: { color: "#4a4e69", Icon: Award },
  APOIO_OPERACIONAL: { color: "#4c7150", Icon: Wrench },
};

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function areaTheme(key?: string) {
  return areaThemes[key as keyof typeof areaThemes] ?? { color: "#a8530c", Icon: Users };
}

const teamKeywords: [RegExp, keyof typeof areaThemes][] = [
  [/secretaria/, "SECRETARIA_GERAL"], [/tesour/, "TESOURARIA"], [/academ|forma/, "ACADEMICA_FORMACAO"],
  [/tecnolog|dados|sistema/, "TECNOLOGIA_DADOS"], [/marketing|comunica|media/, "MARKETING"], [/evento|projeto|inova/, "EVENTOS_PROJETOS"],
  [/relacoes internas/, "RELACOES_INTERNAS"], [/rela/, "RELACOES_EXTERNAS"], [/logist/, "LOGISTICA"],
  [/protocol/, "PROTOCOLO"], [/apoio|operac/, "APOIO_OPERACIONAL"],
];

/** Best-effort colour for a team label before the area catalogue is loaded (it needs a session). */
function teamAreaKey(team: string) {
  const text = team.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return teamKeywords.find(([pattern]) => pattern.test(text))?.[1];
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
}

type AcademicDetails = Pick<StudentProfile, "studentNumber" | "academicYear" | "curricularYear">;

function formatCurricularYear(year?: string | null) {
  return year && /^\d+$/.test(year) ? `${year}.º ano` : year;
}

function initialProfile(student: TeamCredentialNucleusContext["student"]): TeamCredentialPublicSubmission {
  return {
    name: student.name ?? "", email: student.email ?? "", course: student.course ?? "",
    organization: "Universidade Óscar Ribas", photoUrl: student.avatarUrl ?? "", consentPhotoCredential: false,
  };
}

function Problem({ title, description, onRetry, retryLabel = "Tentar outra conta" }: {
  title: string; description: string; onRetry?: () => void; retryLabel?: string;
}) {
  return <section className="nucleus-outcome nucleus-screen nucleus-outcome-left">
    <div className="nucleus-denied-message">
      <span className="nucleus-symbol">{onRetry ? <TriangleAlert size={24} strokeWidth={1.7} /> : <ChainLink size={24} strokeWidth={1.7} />}</span>
      <h1>{title}</h1><p className="nucleus-muted">{description}</p>
    </div>
    <div className="nucleus-bottom">
      {onRetry && <button className="nucleus-button nucleus-primary-action" onClick={onRetry}>{retryLabel} <NucleusArrow /></button>}
      <Link className={onRetry ? "nucleus-text-link" : "nucleus-button nucleus-primary-action"} to="/">
        {onRetry ? "Voltar ao início" : "Voltar ao UOR Connect"}{!onRetry && <NucleusArrow />}
      </Link>
    </div>
  </section>;
}

function Photo({ name, url, className }: { name: string; url?: string | null; className?: string }) {
  return <span className={`nucleus-avatar ${className ?? ""}`}>{url ? <img src={url} alt="" /> : initials(name) || <Camera size={23} />}</span>;
}

function Pass({ name, area, role, photo, number, course, phone, email, academic, credential, declined = false, onChoosePhoto }: {
  name: string; area: string; role: string; photo?: string | null; number: string; course?: string | null;
  phone?: string | null; email?: string | null; academic?: AcademicDetails | null;
  credential?: TeamCredentialMember | null; declined?: boolean; onChoosePhoto?: () => void;
}) {
  const profileUrl = credential ? new URL(`/equipa/perfil/${encodeURIComponent(credential.publicSlug)}`, window.location.origin).href : undefined;
  return <article className={`nucleus-pass ${credential ? "nucleus-pass-active nucleus-flip" : ""}`} aria-label={credential ? "Passe ativo do Núcleo" : "Pré-visualização do passe"}>
    <div className="nucleus-pass-cover">
      {credential && <span className="nucleus-pass-glint" aria-hidden="true" />}
      <header><NucleusLogo light /><span className="nucleus-pass-state"><i />{credential ? "Ativo" : declined ? "Recusado" : "Pendente"}</span></header>
      <p className="nucleus-eyebrow">NEIC · Área</p><h2>{area}</h2>
      {onChoosePhoto ? <button className="nucleus-pass-avatar nucleus-photo-pulse" type="button" onClick={onChoosePhoto}
        aria-label={photo ? "Alterar fotografia da credencial" : "Adicionar fotografia à credencial"}>
        {photo ? <Photo name={name} url={photo} /> : <span className="nucleus-avatar nucleus-photo-empty"><ImagePlus size={22} /><small>Fotografia</small></span>}
      </button> : <Photo className="nucleus-pass-avatar" name={name} url={photo} />}
    </div>
    <div className="nucleus-pass-body">
      <div className="nucleus-pass-person"><strong>{name}</strong><span>{role} · {area}</span></div>
      <dl>
        <div><dt>N.º de estudante</dt><dd>{number}</dd></div>
        {course && <div><dt>Curso</dt><dd>{[course, formatCurricularYear(academic?.curricularYear)].filter(Boolean).join(" · ")}</dd></div>}
        {phone && <div><dt>Telefone</dt><dd>{phone}</dd></div>}
        {academic?.academicYear && <div><dt>Ano letivo</dt><dd>{academic.academicYear}</dd></div>}
        {email && <div className="nucleus-pass-email"><dt>E-mail</dt><dd>{email}</dd></div>}
      </dl>
      <footer>
        <div><span>{credential?.expiresAt ? `Válido até ${formatNucleusDay(credential.expiresAt)}` : credential ? "Membro do Núcleo" : declined ? "Aguarda reenvio" : "Aguarda aprovação"}</span><strong>NEIC · UOR</strong></div>
        {profileUrl ? <NucleusQR value={profileUrl} label="Código QR do perfil público do membro" /> : <span className="nucleus-pass-clock"><Clock3 size={19} /></span>}
      </footer>
    </div>
  </article>;
}

function Celebration() {
  return <div className="nucleus-confetti" aria-hidden="true">
    {nucleusConfetti.map(([left, width, height, round, color, rotate, duration, delay], index) =>
      <i key={index} style={{
        left: `${left}%`, width, height, borderRadius: round ? "50%" : 2, background: color,
        "--confetti-rotate": `${rotate}deg`, animationDuration: `${duration}s`, animationDelay: `${delay}s`,
      } as CSSProperties} />)}
  </div>;
}

function WelcomeMedal({ name, photo }: { name: string; photo?: string | null }) {
  return <div className="nucleus-medal">
    <svg viewBox="0 0 128 128" aria-hidden="true">
      <circle cx="64" cy="64" r="60" className="nucleus-medal-track" />
      <circle cx="64" cy="64" r="60" className="nucleus-medal-ring" pathLength={1} transform="rotate(-90 64 64)" />
    </svg>
    <Photo name={name} url={photo} className="nucleus-medal-photo" />
    <span className="nucleus-medal-badge"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} /></svg></span>
  </div>;
}

function ClaimOutcome({ context, claim, credential: existingCredential, academic, retry }: {
  context: TeamCredentialNucleusContext;
  claim?: TeamMembershipClaim | null;
  credential?: TeamCredentialMember | null;
  academic?: AcademicDetails | null;
  retry: () => void;
}) {
  const [credential, setCredential] = useState(existingCredential);
  const [showPass, setShowPass] = useState(!claim && Boolean(existingCredential));
  const [downloading, setDownloading] = useState(false);
  const [action, setAction] = useState("");
  const student = context.student;
  const name = claim?.officialName ?? student.name ?? "Estudante";
  const area = credential?.team ?? claim?.requestedTeam ?? "Núcleo";
  const role = credential?.role ?? claim?.requestedRole ?? "Membro";
  const theme = areaTheme(context.claimOptions.areas.find(item => item.team === area)?.key);
  const approved = Boolean(credential) || claim?.status === "APPROVED";
  const rejected = claim?.status === "REJECTED";
  const [firstName] = name.split(" ");

  useEffect(() => {
    if (existingCredential || claim?.status !== "APPROVED") return;
    let active = true;
    api.teamCredentials.myCredential().then(response => {
      const match = response.credentials?.find(item => item.id === claim.credentialId)
        ?? (response.credential?.id === claim.credentialId ? response.credential : null);
      if (active && match) setCredential(match);
    }).catch(() => {
      if (active) setAction("Pode consultar o passe na sua área.");
    });
    return () => { active = false; };
  }, [existingCredential, claim?.credentialId, claim?.status]);

  async function download() {
    if (!credential) return;
    setDownloading(true);
    setAction("");
    try {
      downloadBlobFile(await api.teamCredentials.downloadPass(credential.publicSlug), "Passe-NEIC.pdf");
    } catch (error) {
      setAction(error instanceof Error ? error.message : "Não foi possível descarregar o passe.");
    } finally {
      setDownloading(false);
    }
  }

  async function share() {
    if (!credential) return;
    const url = new URL(`/equipa/perfil/${encodeURIComponent(credential.publicSlug)}`, window.location.origin).href;
    try {
      if (navigator.share) await navigator.share({ title: "Passe do Núcleo", url });
      else {
        await navigator.clipboard.writeText(url);
        setAction("Link do perfil copiado.");
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setAction("Não foi possível partilhar o passe.");
    }
  }

  const screen = showPass ? "B14" : approved ? "B12" : rejected ? "B13" : "B11";
  return <NucleusLayout screen={screen} title={showPass ? "O meu passe" : undefined}
    header={screen === "B12" ? "hidden" : "standard"} step={screen === "B11" ? 3 : undefined} accent={theme.color}>
    <section className={`nucleus-flow-stack nucleus-screen${screen === "B12" ? " nucleus-approved" : ""}`} key={screen}>
      {showPass && credential ? <>
        <Pass name={name} role={role} area={area} photo={credential.photoUrl ?? student.avatarUrl} number={student.studentNumber}
          course={credential.course ?? student.course} phone={credential.phone ?? student.phone} email={credential.email ?? student.email} academic={academic} credential={credential} />
        <div className="nucleus-actions">
          <button className="nucleus-secondary" disabled={downloading} onClick={() => void download()}><Download size={18} /> {downloading ? "A descarregar…" : "Descarregar"}</button>
          <button className="nucleus-secondary" onClick={() => void share()}><Share2 size={18} /> Partilhar</button>
        </div>
      </> : <>
        {approved && <Celebration />}
        <div className={`nucleus-outcome-title${screen === "B11" ? " nucleus-outcome-left" : ""}`}>
          {rejected && <p className="nucleus-outcome-chip"><CircleAlert size={14} /> Pedido recusado</p>}
          {approved && <>
            <WelcomeMedal name={name} photo={credential?.photoUrl ?? claim?.photoUrl ?? student.avatarUrl} />
            <p className="nucleus-eyebrow">Tomada de posse aprovada</p>
          </>}
          <h1>{rejected ? "Tomada de posse recusada" : approved ? `Boas-vindas ao Núcleo, ${firstName}` : "Pedido enviado"}</h1>
          <p className="nucleus-muted">{rejected ? claim?.reviewNote ?? "Reveja a área e a fotografia e envie de novo." : approved ? "A partir de hoje faz parte da equipa do NEIC." : "A administração vai rever o seu pedido."}</p>
        </div>
        {approved ? <dl className="nucleus-approval-data">
          <div><dt>Área</dt><dd>{area}</dd></div><div><dt>Função</dt><dd>{role}</dd></div>
          {(claim?.reviewedAt ?? credential?.createdAt) && <div><dt>Desde</dt><dd>{formatNucleusDay((claim?.reviewedAt ?? credential?.createdAt)!)}</dd></div>}
        </dl> : rejected ? <Pass name={name} role={role} area={area} photo={claim?.photoUrl ?? student.avatarUrl}
          number={student.studentNumber} course={student.course} phone={student.phone} email={student.email} academic={academic} declined /> :
        <div className="nucleus-summary">
          <Photo name={name} url={claim?.photoUrl ?? student.avatarUrl} /><div><strong>{name}</strong><span>{area} · {role}</span></div>
          <span className="nucleus-chip">Em análise</span>
        </div>}
        {!rejected && !approved && <ol className="nucleus-timeline">
          <li><span><Check size={14} /></span><div><strong>Identidade confirmada</strong><p>Conta da Secretaria{claim?.createdAt ? ` · ${formatNucleusMoment(claim.createdAt)}` : ""}</p></div></li>
          <li><span><Check size={14} /></span><div><strong>Pedido enviado</strong><p>{area} · {role}</p></div></li>
          <li><span><i className="nucleus-status-dot" /></span><div><strong>Aprovação da administração</strong><p>A administração está a rever</p></div></li>
        </ol>}
        {!rejected && !approved && <div className="nucleus-notice"><MessageSquare size={15} /> Volte a abrir este convite para ver a aprovação.</div>}
      </>}
      {action && <p role="status" className="nucleus-muted">{action}</p>}
      {screen === "B12" ? <div className="nucleus-bottom nucleus-welcome-bottom">
        <button type="button" className="nucleus-welcome-notice" disabled={!credential} onClick={() => setShowPass(true)}>
          <span className="nucleus-welcome-icon"><MessageSquare size={20} /><i /></span>
          <span><strong>O seu passe já está activo</strong>
            <span>{credential ? "Toque aqui para o ver. Também o encontra ao entrar na UOR Connect com a conta da Secretaria." : "Encontra-o ao entrar na UOR Connect com a conta da Secretaria."}</span></span>
        </button>
        <p>Pode fechar esta página.</p>
      </div> : <div className="nucleus-bottom">
        {rejected && <button className="nucleus-button nucleus-primary-action" onClick={retry}>Rever e reenviar <NucleusArrow /></button>}
        <Link className={showPass ? "nucleus-button nucleus-primary-action" : "nucleus-secondary"} to={approved ? "/minha-area" : "/"}>
          {approved ? "Ir para a minha área" : "Fechar"}{showPass && <NucleusArrow />}
        </Link>
      </div>}
    </section>
  </NucleusLayout>;
}

function AppointmentForm({ context, token, academic, onClaim }: {
  context: TeamCredentialNucleusContext; token: string; academic?: AcademicDetails | null; onClaim: (claim: TeamMembershipClaim) => void;
}) {
  const student = context.student;
  const areas = context.claimOptions.areas;
  const firstName = student.name?.trim().split(/\s+/)[0];
  const previousArea = areas.find(item => item.team === context.pendingClaim?.requestedTeam);
  const [areaKey, setAreaKey] = useState(previousArea?.key ?? "");
  const [section, setSection] = useState<"area" | "profile">("area");
  const [form, setForm] = useState(() => ({ ...initialProfile(student), photoUrl: context.pendingClaim?.photoUrl ?? student.avatarUrl ?? "" }));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusAfterNavigation = useRef(false);
  const area = areas.find(item => item.key === areaKey);
  const roleLabel = "Membro";
  const theme = areaTheme(areaKey);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  useEffect(() => {
    if (focusAfterNavigation.current) headingRef.current?.focus({ preventScroll: true });
    focusAfterNavigation.current = false;
  }, [section]);

  function updateField<K extends keyof TeamCredentialPublicSubmission>(key: K, value: TeamCredentialPublicSubmission[K]) {
    setForm(current => ({ ...current, [key]: value }));
    setError("");
  }

  async function loadPhoto(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setError("Escolha uma imagem com até 5 MB.");
      return;
    }
    setReadingPhoto(true);
    try {
      updateField("photoUrl", await readCompressedImageFileAsDataUrl(file, { maxLength: 460_000, maxDimension: 512, lowMemory: true }));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível abrir a fotografia.");
    } finally {
      setReadingPhoto(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!area || saving || readingPhoto) return;
    if (!form.name.trim() || !form.photoUrl || !form.consentPhotoCredential) {
      setError("Confirme o nome, adicione uma fotografia e autorize o seu uso no passe.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const normalizeUrl = (value?: string | null) => value?.trim() && (/^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
      const claim = await api.teamCredentials.requestNucleusClaim(token, {
        ...form,
        name: form.name.trim(),
        instagramUrl: normalizeUrl(form.instagramUrl),
        facebookUrl: normalizeUrl(form.facebookUrl),
        linkedinUrl: normalizeUrl(form.linkedinUrl),
        githubUrl: normalizeUrl(form.githubUrl),
        websiteUrl: normalizeUrl(form.websiteUrl),
        areaKey,
        functionKey: null,
      });
      onClaim(claim);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível enviar a inscrição.");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => { changeSection("profile"); setConfirming(false); }, 1500);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  function confirmArea() {
    if (!area || confirming) return;
    if (prefersReducedMotion()) changeSection("profile");
    else setConfirming(true);
  }

  function changeSection(next: "area" | "profile") {
    focusAfterNavigation.current = true;
    setSection(next);
    setError("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  const title = section === "profile" ? form.photoUrl ? "Perfil e passe" : "Falta a fotografia"
    : <span className="nucleus-title-verified"><Check size={14} />{firstName ? `${firstName} · ${student.studentNumber}` : student.studentNumber}</span>;

  return <NucleusLayout screen={section === "area" ? "B09" : "B10"} title={title} step={2} accent={theme.color}
    onBack={section === "profile" && !saving ? () => changeSection("area") : undefined}>
    <section className="nucleus-flow-stack nucleus-screen" key={section}>
      {section === "area" ? <>
        <div className="nucleus-heading">
          <h1 ref={headingRef} tabIndex={-1}>Em que área vai trabalhar?</h1>
          <p>Cada área tem a sua cor. O seu passe sai com ela.</p>
        </div>
        <div className="nucleus-area-grid" aria-label="Áreas do Núcleo">
          {areas.map((item, index) => {
            const { color, Icon } = areaTheme(item.key);
            return <button key={item.key} type="button" className="nucleus-area" aria-pressed={areaKey === item.key}
              style={{ "--area-color": color, "--area-order": index } as CSSProperties}
              onClick={() => setAreaKey(item.key)}>
              <span><Icon size={19} /></span>{item.label}{areaKey === item.key && <Check className="nucleus-area-check" size={14} />}
            </button>;
          })}
        </div>
        {area && <div className="nucleus-area-detail" key={area.key}>
          <span><theme.Icon size={23} /></span><div><strong>{area.label}</strong><p>{area.description}</p></div>
        </div>}
        <div className="nucleus-bottom">
          <button className={`nucleus-button nucleus-primary-action nucleus-area-continue${area ? " nucleus-area-themed" : ""}`} disabled={!area || confirming} onClick={confirmArea}>
            {area && <span className="nucleus-area-continue-icon" aria-hidden="true"><theme.Icon size={18} /></span>}
            <span>{area ? `Continuar com ${area.label.split(",")[0]}` : "Continuar para o perfil"}</span><NucleusArrow />
          </button>
        </div>
      </> : area && <form className="nucleus-flow-stack nucleus-profile-form" onSubmit={event => void submit(event)}>
        <h1 className="sr-only" ref={headingRef} tabIndex={-1}>Confirme o seu perfil</h1>
        <Pass name={form.name || "Estudante"} area={area.label} role={roleLabel} number={student.studentNumber}
          course={form.course} phone={student.phone} email={form.email} photo={form.photoUrl} academic={academic}
          onChoosePhoto={saving ? undefined : () => inputRef.current?.click()} />
        <fieldset className="nucleus-flow-stack" disabled={saving}>
          <label className="nucleus-check"><input type="checkbox" checked={form.consentPhotoCredential === true} onChange={event => updateField("consentPhotoCredential", event.target.checked)} /> Autorizo usar a minha fotografia neste passe.</label>
          <details className="nucleus-details">
            <summary>Rever dados e informações opcionais <ChevronDown size={17} /></summary>
            <div className="nucleus-flow-stack">
              {([
                ["name", "Nome completo", "text"], ["email", "E-mail", "email"], ["course", "Curso ou área", "text"],
                ["phone", "Telefone adicional", "tel"], ["organization", "Instituição", "text"], ["address", "Morada opcional", "text"],
                ["instagramUrl", "Instagram", "text"], ["facebookUrl", "Facebook", "text"], ["linkedinUrl", "LinkedIn", "text"],
                ["githubUrl", "GitHub", "text"], ["websiteUrl", "Site ou portfólio", "text"],
              ] as const).map(([key, label, type]) => <label className="nucleus-field" key={key}>{label}
                <input className="nucleus-input" type={type} value={form[key] ?? ""} onChange={event => updateField(key, event.target.value)} />
              </label>)}
              <label className="nucleus-field">Resumo do perfil<textarea className="nucleus-input" rows={3} value={form.bio ?? ""} onChange={event => updateField("bio", event.target.value)} /></label>
              <label className="nucleus-check"><input type="checkbox" checked={form.consentPublicProfile === true} onChange={event => updateField("consentPublicProfile", event.target.checked)} /> Autorizo mostrar a minha fotografia e bio no perfil público.</label>
              <label className="nucleus-check"><input type="checkbox" checked={form.consentSocialLinks === true} onChange={event => updateField("consentSocialLinks", event.target.checked)} /> Autorizo mostrar as minhas redes sociais no perfil público.</label>
            </div>
          </details>
        </fieldset>
        {error && <p className="nucleus-message" role="alert" tabIndex={-1} ref={errorRef}>{error}</p>}
        <div className="nucleus-bottom">
          <div className="nucleus-photo-options">
            <label className={`nucleus-button${form.photoUrl ? " nucleus-retake" : ""}`}><Camera size={17} /> Tirar fotografia
              <input className="sr-only" type="file" accept="image/*" capture="user" disabled={saving || readingPhoto}
                onChange={event => void loadPhoto(event.target.files?.[0])} />
            </label>
            <label className="nucleus-secondary"><ImagePlus size={17} /> Escolher foto
              <input className="sr-only" type="file" accept="image/*" ref={inputRef} disabled={saving || readingPhoto}
                onChange={event => void loadPhoto(event.target.files?.[0])} />
            </label>
          </div>
          {readingPhoto && <p className="nucleus-muted" role="status">A preparar a fotografia…</p>}
          {form.photoUrl && <button className="nucleus-button nucleus-primary-action" type="submit" disabled={saving || readingPhoto}>
            {saving ? <>A enviar… <span className="nucleus-spinner" /></> : <>Enviar candidatura <NucleusArrow /></>}
          </button>}
        </div>
      </form>}
    </section>
    {confirming && area && <NucleusWipe color={theme.color} className="nucleus-wipe-confirm">
      <span className="nucleus-confirm-icon"><theme.Icon size={36} /><span><Check size={15} strokeWidth={2.6} /></span></span>
      <span className="nucleus-confirm-copy"><span>Área confirmada</span><strong>{area.label}</strong></span>
    </NucleusWipe>}
  </NucleusLayout>;
}

function InvitationFlow({ token, member }: { token: string; member: TeamCredentialMember }) {
  const isDelegateInvite = token.startsWith("bulk_delegado_");
  const location = useLocation();
  const url = new URL(location.pathname, window.location.origin);
  const [handoff, setHandoff] = useState(true);
  const [signedIn, setSignedIn] = useState(() => Boolean(getToken()));
  const [accepted, setAccepted] = useState(signedIn);
  const [context, setContext] = useState<TeamCredentialNucleusContext | null>(null);
  const [loginNotice, setLoginNotice] = useState("");
  const [authenticating, setAuthenticating] = useState(false);
  const [error, setError] = useState("");
  const [greeting, setGreeting] = useState(false);
  const [wipe, setWipe] = useState(false);
  const [wipeReady, setWipeReady] = useState(false);
  const [claim, setClaim] = useState<TeamMembershipClaim | null>(null);
  const [academic, setAcademic] = useState<AcademicDetails | null>(() => getSessionStudent());
  const [delegateView, setDelegateView] = useState<"mandate" | "form" | "status" | "class" | "pass">("mandate");

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    api.teamCredentials.nucleusContext(token).then(result => {
      if (!active) return;
      setContext(result);
      setClaim(result.pendingClaim ?? null);
      setGreeting(!result.pendingClaim && !result.alreadyClaimed);
    }).catch(error => {
      if (!active) return;
      if (isAuthError(error) || isForbiddenError(error)) {
        setToken(null);
        setSignedIn(false);
        setLoginNotice("Esta sessão não é da Secretaria. Entre com a conta da Secretaria.");
      } else {
        setError(error instanceof Error ? error.message : "Entre de novo com a conta da Secretaria, escolha a área e aguarde a validação.");
      }
    });
    return () => { active = false; };
  }, [signedIn, token]);

  const currentStudentNumber = context?.student.studentNumber;
  const hasAcademicDetails = academic?.studentNumber === currentStudentNumber && Boolean(academic?.academicYear && academic?.curricularYear);
  useEffect(() => {
    if (!currentStudentNumber || hasAcademicDetails) return;
    let active = true;
    api.auth.me().then(profile => {
      if (active && profile.studentNumber === currentStudentNumber) setAcademic(profile);
    }).catch(() => {});
    return () => { active = false; };
  }, [currentStudentNumber, hasAcademicDetails]);

  const holdingWipe = wipe && !wipeReady;
  useEffect(() => {
    if (!wipe) return;
    const timer = window.setTimeout(() => setWipeReady(true), 900);
    return () => window.clearTimeout(timer);
  }, [wipe]);
  useEffect(() => {
    if (wipe && wipeReady && (context || error || !signedIn)) { setWipe(false); setWipeReady(false); }
  }, [wipe, wipeReady, context, error, signedIn]);

  useEffect(() => {
    if (!greeting || holdingWipe) return;
    const timer = window.setTimeout(() => setGreeting(false), prefersReducedMotion() ? 80 : 3300);
    return () => window.clearTimeout(timer);
  }, [greeting, holdingWipe]);

  const preview = member.nucleusPreview;
  const extraMembers = preview ? preview.activeMembers - preview.sample.length : 0;
  const desktop = handoff ? <NucleusHandoff url={url.href} expiresAt={member.invitationExpiresAt} onContinue={() => setHandoff(false)} /> : undefined;
  const clearSession = () => {
    setToken(null);
    setContext(null);
    setError("");
    setSignedIn(false);
  };

  const overlay = wipe ? <NucleusWipe><NucleusLogo /></NucleusWipe> : null;
  const content = (() => {
  if (error) return <NucleusLayout screen="B15"><Problem title="Não foi possível validar o acesso" description={error || "Entre de novo com a conta da Secretaria, escolha a área e aguarde a validação."} onRetry={clearSession} /></NucleusLayout>;
  if (!accepted && isDelegateInvite) return <DelegateInvite onAccept={() => setAccepted(true)} expiresAt={member.invitationExpiresAt} handoff={desktop} />;
  if (!accepted) return <NucleusLayout screen="B02" title={member.invitationExpiresAt ? `Válido até ${formatNucleusDay(member.invitationExpiresAt)}` : undefined} handoff={desktop}>
    <section className="nucleus-flow-stack nucleus-screen">
      <div className="nucleus-invite-card">
        <span className="nucleus-invite-wave" aria-hidden="true" />
        <span className="nucleus-invite-shine" aria-hidden="true" />
        <div className="nucleus-invite-meta"><span className="nucleus-chip">{isDelegateInvite ? "Convite de delegado" : token.startsWith("bulk_nucleo_") ? "Convite coletivo" : "Convite pessoal"}</span><span>N.º {token.slice(-4).toUpperCase()}</span></div>
        <p className="nucleus-eyebrow">{isDelegateInvite ? "Delegados de turma" : "Convite para integrar"}</p>
        <h1>{nucleusName}</h1>
        <div className="nucleus-invite-areas">
          {preview && preview.sample.length > 0 ? <div className="nucleus-invite-stack nucleus-invite-people" aria-hidden="true">
            {preview.sample.map((person, index) => <span key={index}
              style={{ background: areaTheme(teamAreaKey(person.team)).color }}>{person.initials}</span>)}
            {extraMembers > 0 && <b>+{extraMembers}</b>}
          </div> : <div className="nucleus-invite-stack" aria-hidden="true">
            <span><FileText size={15} /></span><span><Wallet size={15} /></span><span><GraduationCap size={15} /></span><span><Database size={15} /></span>
            <b>NEIC</b>
          </div>}
          <span>{preview?.activeMembers ? "membros activos" : "Áreas do Núcleo"}</span>
        </div>
        <div className="nucleus-invite-source">
          {preview?.inviter ? <>
            <span className="nucleus-invite-icon nucleus-invite-initials">{initials(preview.inviter.name)}</span>
            <div><strong>Convite de {preview.inviter.name}</strong><span>{preview.inviter.role}</span></div>
          </> : <>
            <span className="nucleus-invite-icon"><Users size={21} /></span><div><strong>Convite do NEIC</strong><span>Universidade Óscar Ribas</span></div>
          </>}
        </div>
      </div>
      {isDelegateInvite
        ? <div className="nucleus-heading"><h2>Entre no Núcleo e acompanhe a sua turma</h2><p>Faz a mesma inscrição que os colegas. A Secretaria confirma a sua turma; cada turma tem no máximo dois delegados.</p></div>
        : <div className="nucleus-heading"><h2>Entre para a equipa como novo membro</h2><p>Confirme a identidade, escolha a sua área e receba o passe do Núcleo.</p></div>}
      <div className="nucleus-bottom">
        <button className="nucleus-button nucleus-primary-action" onClick={() => setAccepted(true)}>Aceitar o convite <NucleusArrow /></button>
        <Link className="nucleus-text-link" to="/">Este convite não é para mim</Link>
      </div>
    </section>
  </NucleusLayout>;
  if (!signedIn || holdingWipe) return <NucleusLayout screen={loginNotice ? "B07" : "B03"} title="Convite NEIC" step={1} handoff={desktop}
    onBack={() => setAccepted(false)} backDisabled={authenticating}>
    <section className="nucleus-flow-stack nucleus-auth nucleus-screen">
      <div className="nucleus-heading"><h1>Entre com a conta da Secretaria</h1><p>Usamos os seus dados da Secretaria para criar o passe do Núcleo.</p></div>
      {loginNotice && <p role="alert" className="nucleus-message">{loginNotice}</p>}
      <StudentLoginForm compact secretaryOnly submitLabel="Verificar identidade" onBusyChange={setAuthenticating} onSuccess={student => {
        setAuthenticating(false);
        if (!prefersReducedMotion()) setWipe(true);
        setAcademic(student ?? null); setLoginNotice(""); setSignedIn(true);
      }} />
    </section>
  </NucleusLayout>;
  if (!context) return <NucleusLayout screen="B04" title="Convite NEIC" step={1} handoff={desktop}><NucleusLoader title="A validar a sua identidade" subtitle="A consultar os dados da Secretaria" /></NucleusLayout>;
  const years = academic?.studentNumber === context.student.studentNumber ? academic : null;
  if (greeting) return <NucleusLayout screen="B08" header="centered" handoff={desktop}>
    <NucleusDrift className="nucleus-greeting-drift" />
    <NucleusRisingLogo />
    <section className="nucleus-greeting nucleus-screen" role="status">
      <p>{greetingWord()},</p>
      <h1 aria-label={context.student.name || "Identidade confirmada"}>
        {(context.student.name?.trim() || "Identidade confirmada").split(/\s+/).map((word, wordIndex) =>
          <span className="nucleus-name-word" key={wordIndex} aria-hidden="true">{Array.from(word).map((letter, index) =>
            <i key={index} style={{ "--letter-order": Math.min(14, wordIndex * 5 + index) } as CSSProperties}>{letter}</i>)}</span>)}
      </h1>
      <div className="nucleus-greeting-tags">
        {context.student.course && <span><GraduationCap size={15} /> {context.student.course}</span>}
        {years?.curricularYear && <span className="nucleus-greeting-year">{formatCurricularYear(years.curricularYear)}</span>}
        <span>{context.student.studentNumber}</span>
      </div>
      <ul><li><span className="nucleus-check-badge"><Check size={13} strokeWidth={2.6} /></span> Conta da Secretaria confirmada</li><li><span className="nucleus-check-badge"><Check size={13} strokeWidth={2.6} /></span> Curso e ano lidos</li><li><span className="nucleus-spinner" /> A preparar a tomada de posse</li></ul>
    </section>
  </NucleusLayout>;
  if (context.delegate) {
    const submitted = (claim && claim.status !== "CANCELED") || context.claimedCredential;
    if (submitted) {
      if (delegateView === "class") return <DelegateClassArea token={token} onBack={() => setDelegateView("status")} />;
      if (delegateView === "pass") return <ClaimOutcome context={context} claim={claim} credential={context.claimedCredential} academic={years} retry={() => { setClaim(null); setDelegateView("form"); }} />;
      return <DelegateRequestSent claim={claim} context={context} onOpenClass={() => setDelegateView("class")}
        onShowPass={context.claimedCredential || claim?.status === "APPROVED" ? () => setDelegateView("pass") : undefined}
        onRetry={() => { setClaim(null); setDelegateView("form"); }} />;
    }
    if (!context.delegate.available) return <DelegateNoMandate context={context} onRetry={clearSession} />;
    if (delegateView === "mandate") return <DelegateConfirmed context={context} onContinue={() => { setDelegateView("form"); window.scrollTo({ top: 0, behavior: "instant" }); }} />;
  }
  if ((claim && claim.status !== "CANCELED") || context.claimedCredential) {
    return <ClaimOutcome context={context} claim={claim} credential={context.claimedCredential} academic={years} retry={() => setClaim(null)} />;
  }
  return <AppointmentForm context={context} token={token} academic={years} onClaim={registered => {
    setClaim(registered);
    setDelegateView("status");
    window.scrollTo({ top: 0, behavior: "instant" });
  }} />;
  })();
  return <>{content}{overlay}</>;
}

function InvitationEntry({ token }: { token: string }) {
  const [intro, setIntro] = useState<"play" | "leave" | "done">(() => prefersReducedMotion() ? "done" : "play");
  const invitation = useQuery({
    queryKey: ["team-invitation", token], queryFn: () => api.teamCredentials.invitation(token), retry: false,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (intro === "done") return;
    const timer = window.setTimeout(() => setIntro(intro === "play" ? "leave" : "done"), intro === "play" ? 2100 : 320);
    return () => window.clearTimeout(timer);
  }, [intro]);

  if (invitation.isPending || (invitation.isError && invitation.isFetching) || (intro !== "done" && invitation.data?.category === "NUCLEO")) {
    return <NucleusLayout screen="B01" header="hidden"><NucleusLoader label="Convite" title="A abrir o seu convite" subtitle="Só um instante"
      leaving={intro === "leave" && Boolean(invitation.data)} /></NucleusLayout>;
  }
  if (invitation.isError) {
    const unavailable = invitation.error instanceof ApiError && (
      invitation.error.status === 410 || (invitation.error.status === 404 && /^convite\b/i.test(invitation.error.message))
    );
    return <NucleusLayout screen="B16"><Problem
      title={unavailable ? "Este convite já não funciona" : "Não foi possível verificar o convite"}
      description={unavailable ? "O link expirou ou foi revogado. Peça um novo a quem o convidou." : "O serviço de convites está temporariamente indisponível. Tente novamente."}
      retryLabel="Tentar novamente"
      onRetry={unavailable ? undefined : () => { void invitation.refetch(); }}
    /></NucleusLayout>;
  }
  return invitation.data.category === "NUCLEO"
    ? <InvitationFlow key={token} token={token} member={invitation.data} />
    : <LegacyInvitation initialMember={invitation.data} />;
}

export default function NucleusInvitationRoute() {
  const { token = "" } = useParams();
  return <InvitationEntry key={token} token={token} />;
}
