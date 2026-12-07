import { lazy, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  ArrowRight, BadgeCheck, Camera, Check, ChevronDown, CircleAlert, Clock3, Database, Download,
  FileText, Globe2, GraduationCap, ImagePlus, Landmark, Lightbulb, LockKeyhole, Megaphone,
  Share2, Truck, Users, Wallet, Wrench,
} from "lucide-react";
import { StudentLoginForm } from "@/components/auth/StudentLoginForm";
import { getToken, setToken, api, isAuthError, isForbiddenError, type TeamCredentialMember, type TeamCredentialNucleusContext, type TeamCredentialPublicSubmission, type TeamMembershipClaim } from "@/lib/api";
import { readCompressedImageFileAsDataUrl } from "@/lib/project-media";
import { downloadBlobFile } from "@/lib/student-documents";
import { NucleusHandoff, NucleusLayout, NucleusLoader, nucleusName } from "./NucleusLayout";

const LegacyInvitation = lazy(() => import("@/pages/TeamCredentialInvitation"));

const areaThemes = {
  PRESIDENCIA_GOVERNANCA: { color: "#4a4e69", Icon: Landmark },
  SECRETARIA_GERAL: { color: "#3e5c76", Icon: FileText },
  TESOURARIA_PATRIMONIO: { color: "#2f7a55", Icon: Wallet },
  ACADEMICA_FORMACAO: { color: "#6a4c93", Icon: GraduationCap },
  TECNOLOGIA_DADOS: { color: "#1f6f8b", Icon: Database },
  COMUNICACAO_MEDIA: { color: "#b44329", Icon: Megaphone },
  EVENTOS_PROJETOS: { color: "#a8530c", Icon: Lightbulb },
  RELACOES_INSTITUCIONAIS: { color: "#2f6e9e", Icon: Globe2 },
  LOGISTICA: { color: "#8a6a36", Icon: Truck },
  PROTOCOLO: { color: "#665578", Icon: BadgeCheck },
  APOIO_OPERACIONAL: { color: "#4c7150", Icon: Wrench },
};

function areaTheme(key?: string) {
  return areaThemes[key as keyof typeof areaThemes] ?? { color: "#a8530c", Icon: Users };
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-AO", { dateStyle: "medium", timeZone: "Africa/Luanda" }).format(new Date(value));
}

function initialProfile(student: TeamCredentialNucleusContext["student"]): TeamCredentialPublicSubmission {
  return {
    name: student.name ?? "", email: student.email ?? "", course: student.course ?? "",
    organization: "Universidade Óscar Ribas", photoUrl: student.avatarUrl ?? "", consentPhotoCredential: false,
  };
}

function Problem({ title, description, onRetry }: { title: string; description: string; onRetry?: () => void }) {
  return <section className="nucleus-outcome nucleus-enter">
    <span className="nucleus-symbol nucleus-symbol-error"><CircleAlert size={28} /></span>
    <h1>{title}</h1><p className="nucleus-muted">{description}</p>
    {onRetry && <button className="nucleus-button" onClick={onRetry}>Tentar outra conta <ArrowRight size={18} /></button>}
    <Link className={onRetry ? "nucleus-text-link" : "nucleus-secondary"} to="/">Voltar ao UOR Connect</Link>
  </section>;
}

function Photo({ name, url, className }: { name: string; url?: string | null; className?: string }) {
  return <span className={`nucleus-avatar ${className ?? ""}`}>{url ? <img src={url} alt="" /> : initials(name) || <Camera size={23} />}</span>;
}

function Pass({ name, area, role, photo, number, course, active }: {
  name: string; area: string; role: string; photo?: string | null; number: string; course?: string | null; active: boolean;
}) {
  return <article className="nucleus-pass nucleus-flip" aria-label={active ? "Passe ativo do Núcleo" : "Pré-visualização do passe"}>
    <header><span>NEIC · ÁREA</span><span className="nucleus-pass-state"><i />{active ? "Ativo" : "Pendente"}</span></header>
    <h2>{area}</h2>
    <div className="nucleus-pass-person"><Photo name={name} url={photo} /><div><strong>{name}</strong><span>{role}</span></div></div>
    <dl><div><dt>N.º de estudante</dt><dd>{number}</dd></div>{course && <div><dt>Curso</dt><dd>{course}</dd></div>}</dl>
    <footer><span>{active ? "Membro do Núcleo" : "Aguarda aprovação"}</span><strong>NEIC · UOR</strong></footer>
  </article>;
}

function ClaimOutcome({ context, claim, credential: existingCredential, retry }: {
  context: TeamCredentialNucleusContext;
  claim?: TeamMembershipClaim | null;
  credential?: TeamCredentialMember | null;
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
      if (active && response.credential?.id === claim.credentialId) setCredential(response.credential);
    }).catch(() => {
      if (active) setAction("Podes consultar o passe na tua área.");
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

  return <NucleusLayout title={showPass ? "O meu passe" : "Candidatura ao Núcleo"} step={3} accent={theme.color}>
    <section className="nucleus-flow-stack nucleus-enter" key={String(showPass)}>
      {showPass && credential ? <>
        <Pass name={name} role={role} area={area} photo={credential.photoUrl ?? student.avatarUrl} number={student.studentNumber} course={credential.course ?? student.course} active />
        <div className="nucleus-actions">
          <button className="nucleus-button" disabled={downloading} onClick={() => void download()}><Download size={18} /> {downloading ? "A descarregar…" : "Descarregar"}</button>
          <button className="nucleus-secondary" onClick={() => void share()}><Share2 size={18} /> Partilhar</button>
        </div>
      </> : <>
        <div className="nucleus-outcome-title">
          <span className={`nucleus-symbol ${rejected ? "nucleus-symbol-error" : approved ? "nucleus-symbol-success nucleus-celebrate" : "nucleus-symbol-wait"}`}>
            {rejected ? <CircleAlert size={28} /> : approved ? <Check size={30} /> : <Clock3 size={28} />}
          </span>
          <h1>{rejected ? "Candidatura recusada" : approved ? `Bem-vindo ao Núcleo, ${firstName}` : "Inscrição recebida"}</h1>
          <p className="nucleus-muted">{rejected ? claim?.reviewNote ?? "Contacta o Núcleo para confirmar os dados da candidatura." : approved ? "A tua candidatura foi aprovada. Já fazes parte da equipa do NEIC." : "A equipa do Núcleo vai analisar a tua candidatura."}</p>
        </div>
        <div className="nucleus-summary"><Photo name={name} url={claim?.photoUrl ?? student.avatarUrl} /><div><strong>{name}</strong><span>{area} · {role}</span></div></div>
        {!rejected && !approved && <ol className="nucleus-timeline">
          <li><Check size={18} /><div><strong>Identidade confirmada</strong><p>Conta da Secretaria UOR</p></div></li>
          <li><Clock3 size={18} /><div><strong>Em análise</strong><p>Aprovação pela equipa do Núcleo</p></div></li>
        </ol>}
        {rejected && <button className="nucleus-button" onClick={retry}>Rever e reenviar <ArrowRight size={18} /></button>}
        {approved && credential && <button className="nucleus-button" onClick={() => setShowPass(true)}>Ver o meu passe <ArrowRight size={18} /></button>}
      </>}
      {action && <p role="status" className="nucleus-muted">{action}</p>}
      <Link className="nucleus-secondary" to={approved ? "/minha-area" : "/"}>{approved ? "Ir para a minha área" : "Fechar"}</Link>
    </section>
  </NucleusLayout>;
}

function AppointmentForm({ context, token, onClaim }: {
  context: TeamCredentialNucleusContext; token: string; onClaim: (claim: TeamMembershipClaim) => void;
}) {
  const student = context.student;
  const areas = context.claimOptions.areas;
  const firstName = student.name?.trim().split(/\s+/)[0];
  const previousArea = areas.find(item => item.team === context.pendingClaim?.requestedTeam);
  const previousFunction = previousArea?.functions.find(item => item.label === context.pendingClaim?.requestedRole);
  const [areaKey, setAreaKey] = useState(previousArea?.key ?? "");
  const [functionKey, setFunctionKey] = useState(previousFunction?.key ?? previousArea?.functions[0]?.key ?? "");
  const [section, setSection] = useState<"area" | "profile">("area");
  const [form, setForm] = useState(() => ({ ...initialProfile(student), photoUrl: context.pendingClaim?.photoUrl ?? student.avatarUrl ?? "" }));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const area = areas.find(item => item.key === areaKey);
  const role = area?.functions.find(item => item.key === functionKey);
  const theme = areaTheme(areaKey);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  function updateField<K extends keyof TeamCredentialPublicSubmission>(key: K, value: TeamCredentialPublicSubmission[K]) {
    setForm(current => ({ ...current, [key]: value }));
    setError("");
  }

  async function loadPhoto(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setError("Escolhe uma imagem com até 5 MB.");
      return;
    }
    setReadingPhoto(true);
    try {
      updateField("photoUrl", await readCompressedImageFileAsDataUrl(file, { maxLength: 460_000, maxDimension: 512 }));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível abrir a fotografia.");
    } finally {
      setReadingPhoto(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!area || !role || saving || readingPhoto) return;
    if (!form.name.trim() || !form.photoUrl || !form.consentPhotoCredential) {
      setError("Confirma o nome, adiciona uma fotografia e autoriza o seu uso no passe.");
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
        functionKey,
      });
      onClaim(claim);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível enviar a inscrição.");
    } finally {
      setSaving(false);
    }
  }

  function changeSection(next: "area" | "profile") {
    setSection(next);
    setError("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  return <NucleusLayout title={firstName ? `${firstName} · ${student.studentNumber}` : student.studentNumber} step={2} accent={theme.color}
    onBack={section === "profile" && !saving ? () => changeSection("area") : undefined}>
    <section className="nucleus-flow-stack nucleus-enter" key={section}>
      {section === "area" ? <>
        <div className="nucleus-heading"><h1>Em que área queres trabalhar?</h1><p>Escolhe a área e a função a que te queres candidatar.</p></div>
        <div className="nucleus-area-grid" aria-label="Áreas do Núcleo">
          {areas.map((item, index) => {
            const { color, Icon } = areaTheme(item.key);
            return <button key={item.key} type="button" className="nucleus-area" aria-pressed={areaKey === item.key}
              style={{ "--area-color": color, "--area-order": index } as CSSProperties}
              onClick={() => { setAreaKey(item.key); setFunctionKey(item.functions[0]?.key ?? ""); }}>
              <span><Icon size={19} /></span>{item.label}{areaKey === item.key && <Check className="nucleus-area-check" size={14} />}
            </button>;
          })}
        </div>
        {area && <div className="nucleus-area-detail nucleus-enter" key={area.key}>
          <theme.Icon size={25} /><div><strong>{area.label}</strong><p>{area.description}</p></div>
        </div>}
        {area && <label className="nucleus-field">Função pretendida
          <select className="nucleus-input" value={functionKey} onChange={event => setFunctionKey(event.target.value)}>
            {area.functions.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
          {role && <small className="nucleus-muted">{role.description}</small>}
        </label>}
        <button className="nucleus-button" disabled={!role} onClick={() => changeSection("profile")}>Continuar para o perfil <ArrowRight size={18} /></button>
      </> : area && role && <form className="nucleus-flow-stack" onSubmit={event => void submit(event)}>
        <div className="nucleus-heading"><h1>Confirma o teu perfil</h1><p>Confere os dados da Secretaria e prepara a fotografia para o passe.</p></div>
        <Pass name={form.name || "Estudante"} area={area.label} role={role.label} number={student.studentNumber} course={form.course} photo={form.photoUrl} active={false} />
        <fieldset className="nucleus-flow-stack" disabled={saving}>
          <div className="nucleus-photo-options">
            <label className="nucleus-secondary"><Camera size={18} /> Tirar fotografia<input className="sr-only" type="file" accept="image/*" capture="user" onChange={event => void loadPhoto(event.target.files?.[0])} /></label>
            <label className="nucleus-secondary"><ImagePlus size={18} /> Escolher foto<input className="sr-only" type="file" accept="image/*" onChange={event => void loadPhoto(event.target.files?.[0])} /></label>
          </div>
          <label className="nucleus-check"><input type="checkbox" checked={form.consentPhotoCredential === true} onChange={event => updateField("consentPhotoCredential", event.target.checked)} /> Autorizo usar a minha fotografia na credencial do Núcleo.</label>
          <dl className="nucleus-identity-fields">
            <div><dt>Nome completo</dt><dd>{form.name || "Por preencher"}</dd></div>
            <div><dt>Número de estudante</dt><dd>{student.studentNumber}</dd></div>
            <div><dt>Curso</dt><dd>{form.course || "Por preencher"}</dd></div>
            <div><dt>Telefone da Secretaria</dt><dd>{student.phone || "Por preencher"}</dd></div>
            <div><dt>E-mail</dt><dd>{form.email || "Por preencher"}</dd></div>
          </dl>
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
        <button className="nucleus-button" type="submit" disabled={saving || readingPhoto}>
          {saving ? <><span className="nucleus-spinner" /> A enviar…</> : readingPhoto ? "A preparar a fotografia…" : <>Enviar candidatura <ArrowRight size={18} /></>}
        </button>
      </form>}
    </section>
  </NucleusLayout>;
}

function InvitationFlow({ token, member }: { token: string; member: TeamCredentialMember }) {
  const location = useLocation();
  const url = new URL(location.pathname + location.search, window.location.origin);
  const [handoff, setHandoff] = useState(true);
  const [signedIn, setSignedIn] = useState(() => Boolean(getToken()));
  const [accepted, setAccepted] = useState(signedIn);
  const [context, setContext] = useState<TeamCredentialNucleusContext | null>(null);
  const [loginNotice, setLoginNotice] = useState("");
  const [error, setError] = useState("");
  const [greeting, setGreeting] = useState(false);
  const [claim, setClaim] = useState<TeamMembershipClaim | null>(null);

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
        setLoginNotice("Esta sessão não foi validada pela Secretaria. Entra com a conta académica da UOR.");
      } else {
        setError(error instanceof Error ? error.message : "Não foi possível preparar a candidatura.");
      }
    });
    return () => { active = false; };
  }, [signedIn, token]);

  useEffect(() => {
    if (!greeting) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setGreeting(false), reduced ? 120 : 1550);
    return () => window.clearTimeout(timer);
  }, [greeting]);

  const desktop = handoff ? <NucleusHandoff url={url.href} onContinue={() => setHandoff(false)} /> : undefined;
  const clearSession = () => {
    setToken(null);
    setContext(null);
    setError("");
    setSignedIn(false);
  };

  if (error) return <NucleusLayout><Problem title="Não foi possível validar o acesso" description={error} onRetry={clearSession} /></NucleusLayout>;
  if (!accepted) return <NucleusLayout title={member.invitationExpiresAt ? `Válido até ${formatDate(member.invitationExpiresAt)}` : undefined} handoff={desktop}>
    <section className="nucleus-flow-stack nucleus-enter">
      <div className="nucleus-invite-card">
        <p className="nucleus-eyebrow">Convite para integrar</p>
        <h1>{nucleusName}</h1>
        <div><span className="nucleus-invite-icon"><Users size={23} /></span><span>Universidade Óscar Ribas</span></div>
      </div>
      <div className="nucleus-heading"><h2>Candidaturas para novos membros</h2><p>Confirma a tua identidade, escolhe a área em que queres participar e envia a candidatura.</p></div>
      <button className="nucleus-button" onClick={() => setAccepted(true)}>Começar inscrição <ArrowRight size={18} /></button>
      <Link className="nucleus-text-link" to="/">Voltar ao UOR Connect</Link>
    </section>
  </NucleusLayout>;
  if (!signedIn) return <NucleusLayout title="Convite NEIC" step={1} handoff={desktop} onBack={() => setAccepted(false)}>
    <section className="nucleus-flow-stack nucleus-enter nucleus-auth">
      <div className="nucleus-heading"><h1>Entra com a conta da Secretaria</h1><p>Usamos os dados académicos para confirmar a tua identidade.</p></div>
      <div className="nucleus-provider"><span className="nucleus-symbol"><GraduationCap size={23} /></span><div><strong>Secretaria · UOR</strong><p>Universidade Óscar Ribas</p></div><LockKeyhole size={17} /></div>
      {loginNotice && <p role="alert" className="nucleus-message">{loginNotice}</p>}
      <StudentLoginForm compact secretaryOnly submitLabel="Verificar identidade" onSuccess={() => { setLoginNotice(""); setSignedIn(true); }} />
    </section>
  </NucleusLayout>;
  if (!context) return <NucleusLayout title="Convite NEIC" step={1} handoff={desktop}><NucleusLoader title="A validar a tua identidade" subtitle="A consultar os dados da Secretaria" /></NucleusLayout>;
  if (greeting) return <NucleusLayout title="Convite NEIC" step={1} handoff={desktop}>
    <section className="nucleus-greeting nucleus-enter" role="status">
      <Photo name={context.student.name ?? ""} url={context.student.avatarUrl} /><h1>{context.student.name ? `Olá, ${context.student.name.split(" ")[0]}` : "Identidade confirmada"}</h1>
      <p>{[context.student.course, context.student.studentNumber].filter(Boolean).join(" · ")}</p>
      <ul><li><Check size={17} /> Conta da Secretaria confirmada</li><li><Check size={17} /> A preparar a candidatura</li></ul>
    </section>
  </NucleusLayout>;
  if ((claim && claim.status !== "CANCELED") || context.claimedCredential) {
    return <ClaimOutcome context={context} claim={claim} credential={context.claimedCredential} retry={() => setClaim(null)} />;
  }
  return <AppointmentForm context={context} token={token} onClaim={registered => {
    setClaim(registered);
    window.scrollTo({ top: 0, behavior: "instant" });
  }} />;
}

function InvitationEntry({ token }: { token: string }) {
  const [intro, setIntro] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const invitation = useQuery({
    queryKey: ["team-invitation", token], queryFn: () => api.teamCredentials.invitation(token), retry: false,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => setIntro(false), 520);
    return () => window.clearTimeout(timer);
  }, []);

  if (invitation.isPending || (intro && invitation.data?.category === "NUCLEO")) {
    return <NucleusLayout dark><NucleusLoader branded title="A abrir o teu convite" subtitle={nucleusName} /></NucleusLayout>;
  }
  if (invitation.isError) return <NucleusLayout><Problem title="Este convite já não funciona"
    description={invitation.error.message || "Confirma o endereço do convite com o responsável do Núcleo."} /></NucleusLayout>;
  return invitation.data.category === "NUCLEO"
    ? <InvitationFlow key={token} token={token} member={invitation.data} />
    : <LegacyInvitation initialMember={invitation.data} />;
}

export default function NucleusInvitationRoute() {
  const { token = "" } = useParams();
  return <InvitationEntry key={token} token={token} />;
}
