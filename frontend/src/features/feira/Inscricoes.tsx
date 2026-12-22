import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { BookOpen, Check, Hexagon, QrCode, Ticket, ArrowLeft, ArrowUpRight, CheckCircle2, CircleX, ClipboardList, Clock3, FileText, FolderOpen, Lightbulb, Package, Search, ShieldCheck, Store, UsersRound } from "lucide-react";
import { api, isAuthError, setToken, type StudentOwnedSubmissionListItem, type StudentSubmissionReceipt, type SubmissionTeamMember } from "@/lib/api";
import { redirectToStudentLogin } from "@/lib/auth-routing";
import ProjectInvites from "./ProjectInvites";
import ProfilePhoto from "./ProfilePhoto";
import ExhibitorManual from "./ExhibitorManual";
import { getExhibitorManualState } from "./exhibitor-manual-state";
import { FairTicketActions, FairTicketPreview } from "@/pages/FairTicket";
import { canManageProjectInvites } from "./project-invite";
import "./meus-projetos.css";
import "./feira-options-motion.css";
import "./minha-area.css";

const listPath = "/minha-area";
const cleanSearch = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-AO").trim();
const states = [
  { id: "all", label: "Todos os estados" },
  { id: "PENDING", label: "Em análise" },
  { id: "APPROVED", label: "Aprovados" },
  { id: "REJECTED", label: "Recusados" },
] as const;
const detailPath = (id: number) => `${listPath}/projetos/${id}`;
const category = {
  PROJECT: { icon: Lightbulb, palette: "projeto" },
  BUSINESS: { icon: Store, palette: "negocio" },
  PRODUCT: { icon: Package, palette: "produto" },
} as const;
const fallbackCategory = category.PROJECT;
const date = new Intl.DateTimeFormat("pt-AO", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Luanda" });
const formatDate = (input: string) => {
  const parsed = new Date(input);
  return Number.isNaN(parsed.getTime()) ? "Não indicada" : date.format(parsed);
};

function StatusTag({ status, label }: { status: StudentOwnedSubmissionListItem["status"]; label: string }) {
  const tone = status === "APPROVED" ? "done" : status === "REJECTED" ? "rejected" : "pending";
  const Icon = status === "APPROVED" ? CheckCircle2 : status === "REJECTED" ? CircleX : Clock3;
  return <span className="feira-project-tag" data-tone={tone}><Icon size={15} aria-hidden="true" />{label}</span>;
}

function RoleTag({ responsible }: { responsible: boolean }) {
  const Icon = responsible ? ShieldCheck : UsersRound;
  return <span className="feira-project-tag" data-tone={responsible ? "owner" : "member"}>
    <Icon size={15} aria-hidden="true" />{responsible ? "Responsável" : "Membro da equipa"}
  </span>;
}

const initialsOf = (name: string) => name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => Array.from(part)[0]).join("").toLocaleUpperCase("pt-AO") || "?";

function TeamMeter({ confirmed, total }: { confirmed: number; total: number }) {
  if (total <= 0) return <p className="ma-meter-empty">Sem membros adicionais</p>;
  const done = confirmed >= total;
  return <div className="ma-meter" data-done={done}>
    <div className="ma-meter-label">
      <span><UsersRound size={14} aria-hidden="true" /> Equipa</span>
      <strong>{confirmed}/{total} confirmados</strong>
    </div>
    <progress value={Math.min(confirmed, total)} max={total} aria-label={`${confirmed} de ${total} membros confirmados`} />
  </div>;
}

function JourneyAvatar({ name, url }: { name: string; url: string | null }) {
  const [failed, setFailed] = useState(false);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toLocaleUpperCase("pt-AO");
  return <span className="feira-journey-avatar" aria-hidden="true">
    {url && !failed ? <img src={url} alt="" width={21} height={21} onError={() => setFailed(true)} /> : initials}
  </span>;
}

function confirmedAvatar(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin || !/^\/(?:api\/)?media\/files\/avatars\/[\w./-]+$/i.test(url.pathname)) return null;
    return url.pathname.startsWith("/api/") ? url.pathname : "/api" + url.pathname;
  } catch { return null; }
}

function ConfirmedProjectMembers({ members }: { members: SubmissionTeamMember[] }) {
  const confirmed = useMemo(() => members.filter((member) => member.confirmed), [members]);
  const [visible, setVisible] = useState(0);
  const [profile, setProfile] = useState<{ studentNumber: string; avatarUrl?: string | null } | null>(null);
  const region = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const overflowSize = useRef<HTMLSpanElement>(null);
  const names = confirmed.map((member) => member.studentName?.trim() || member.name.trim() || "Membro");
  const hasConfirmed = confirmed.length > 0;

  useEffect(() => {
    if (!hasConfirmed) return;
    let active = true;
    api.auth.me().then((me) => {
      if (active && me.studentNumber) setProfile({ studentNumber: me.studentNumber, avatarUrl: me.avatarUrl });
    }).catch(() => { /* The roster remains readable with initials. */ });
    return () => { active = false; };
  }, [hasConfirmed]);

  useLayoutEffect(() => {
    const rail = region.current;
    const measure = ruler.current;
    const overflow = overflowSize.current;
    if (!rail || !measure || !overflow) return;
    const recalculate = () => {
      const available = rail.clientWidth;
      const widths = Array.from(measure.children, (child) => child.getBoundingClientRect().width);
      const gap = Number.parseFloat(getComputedStyle(measure).columnGap) || 0;
      const more = overflow.getBoundingClientRect().width;
      const full = widths.reduce((sum, width) => sum + width, 0) + Math.max(0, widths.length - 1) * gap;
      if (full <= available) { setVisible(widths.length); return; }
      let used = 0;
      let fit = 0;
      for (const width of widths) {
        const next = used + (fit > 0 ? gap : 0) + width;
        if (next + gap + more > available) break;
        used = next;
        fit++;
      }
      setVisible(fit);
    };
    recalculate();
    const observer = new ResizeObserver(recalculate);
    observer.observe(rail);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [confirmed]);

  if (!confirmed.length) return null;
  const hidden = confirmed.length - visible;
  return <div className="feira-journey-contents">
    <h3>Membros confirmados</h3>
    <div className="feira-journey-roster" ref={region}>
      <ul aria-label="Membros confirmados" className="feira-journey-line">
        {confirmed.slice(0, visible).map((member, index) => {
          const photo = profile && profile.studentNumber === member.studentNumber ? confirmedAvatar(profile.avatarUrl) : null;
          return <li className="feira-journey-member" key={member.id}>
            <JourneyAvatar key={photo ?? "initials"} name={names[index]} url={photo} /><span className="feira-journey-name">{names[index]}</span>
          </li>;
        })}
        {hidden > 0 && <li className="feira-journey-more" aria-label={hidden + (hidden === 1 ? " membro confirmado a mais" : " membros confirmados a mais")}>+{hidden}</li>}
      </ul>
      <div aria-hidden="true" className="feira-journey-gauge">
        <div className="feira-journey-line" ref={ruler}>{names.map((name, index) =>
          <span className="feira-journey-member" key={confirmed[index].id}><span className="feira-journey-avatar" /><span className="feira-journey-name">{name}</span></span>
        )}</div>
        <span className="feira-journey-more" ref={overflowSize}>+{confirmed.length}</span>
      </div>
    </div>
  </div>;
}

function ProjectJourney({ project, receipt }: { project: StudentOwnedSubmissionListItem; receipt: StudentSubmissionReceipt }) {
  const title = useId();
  const team = project.teamMembers;
  const manual = getExhibitorManualState({ ...project, status: receipt.status, exhibitorPdfPath: receipt.exhibitorPdfPath });
  const teamDone = project.teamTotalMembers > 0 && project.teamAllConfirmed && manual.pending === 0;
  const lastConfirmation = team?.map((m) => m.confirmedAt).filter((at): at is string => !!at && !Number.isNaN(Date.parse(at))).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  // The API does not expose the approval or manual-release date. Never substitute updatedAt.
  const approved = receipt.status === "APPROVED";
  const rejected = receipt.status === "REJECTED";
  const steps = [
    { label: "Projecto submetido", done: true, at: receipt.createdAt, note: "" },
    { label: teamDone ? "Equipa confirmada" : "Confirmação da equipa", done: teamDone, at: teamDone ? lastConfirmation : undefined, note: rejected ? "Encerrado" : manual.pending > 0 && !teamDone ? "A aguardar membros" : "Pendente" },
    { label: approved ? "Projecto aprovado" : rejected ? "Projecto recusado" : "Aprovação do projecto", done: approved, at: undefined, note: rejected ? "Não aprovado" : "Em análise" },
    { label: manual.ready ? "Manual do expositor disponível" : "Manual do expositor", done: manual.ready, at: undefined, note: rejected ? "Não disponível" : manual.reason === "approval" ? "A aguardar aprovação" : manual.reason === "team" ? "A aguardar equipa" : "A aguardar liberação" },
  ];
  const completed = steps.filter(({ done }) => done).length;
  const competition = receipt.type === "PROJECT" && !["negocio", "produto"].includes(cleanSearch(receipt.area || ""));
  return <section aria-labelledby={title} className="feira-journey">
    <div className="feira-journey-head">
      <span aria-hidden="true"><Hexagon size={21} /></span>
      <h2 id={title}>Percurso do projecto</h2>
      <span className="feira-journey-percent">{completed * 25}%</span>
    </div>
    <div className="feira-journey-count">
      <progress value={completed} max={4} aria-label="Etapas concluídas" />
      <span><CheckCircle2 size={14} aria-hidden="true" /> {completed} de 4 etapas concluídas</span>
    </div>
    <ol className="feira-journey-events">
      {steps.map(({ label, done, at, note }, index) => <li key={label} data-stage={done ? "done" : "pending"}>
        <span className="feira-journey-check" aria-hidden="true">{done ? <Check size={13} strokeWidth={3} /> : index + 1}</span>
        <span className="feira-journey-label">{label}</span>
        {done && <span className="sr-only">Concluída</span>}
        {done && at && !Number.isNaN(Date.parse(at)) && <time dateTime={at}>{formatDate(at)}</time>}
        {!done && <span className="feira-journey-note">{note}</span>}
      </li>)}
    </ol>
    <div className="feira-journey-contents">
      <h3>Sobre o projecto</h3>
      <p className="feira-journey-description">{receipt.description || "Sem descrição incluída na candidatura."}</p>
      <dl className="feira-journey-facts">
        <div><dt>Área</dt><dd>{receipt.area || "Não indicada"}</dd></div>
        {receipt.course && <div><dt>Curso</dt><dd>{receipt.course}</dd></div>}
        {receipt.stage && <div><dt>Estágio</dt><dd>{receipt.stage}</dd></div>}
        {receipt.category && <div><dt>Categoria</dt><dd>{receipt.category}</dd></div>}
      </dl>
    </div>
    {manual.ready && <div className="feira-journey-contents">
      <h3>Disponível no manual</h3>
      <ul className="feira-journey-tags">
        <li><BookOpen size={14} aria-hidden="true" />Regras da feira</li>
        <li><Ticket size={14} aria-hidden="true" />Passes do evento</li>
        <li><QrCode size={14} aria-hidden="true" />{competition ? "QR do projecto" : "QR do expositor"}</li>
      </ul>
    </div>}
    {team && <ConfirmedProjectMembers members={team} />}
  </section>;
}

function ProjectDetail({ id, project, onTeamUpdated, onExpired }: {
  id: number;
  project: StudentOwnedSubmissionListItem;
  onTeamUpdated: (members: SubmissionTeamMember[], inviteUrl: string | null) => void;
  onExpired: () => void;
}) {
  const [receipt, setReceipt] = useState<StudentSubmissionReceipt | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const cfg = category[project.type] ?? fallbackCategory;
  const expire = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    let active = true;
    setFailed(false);
    setReceipt(null);
    api.submissions.receipt(id)
      .then((details) => {
        if (active && details.id === id) setReceipt(details);
        else if (active) setFailed(true);
      })
      .catch((err) => {
        if (!active) return;
        if (isAuthError(err)) {
          setToken(null);
          redirectToStudentLogin(expire, pathname, { replace: true });
        } else setFailed(true);
      });
    return () => { active = false; };
  }, [id, attempt, expire, pathname]);

  if (failed) return (
    <div className="feira-projects-empty" role="alert">
      <h1>Projecto indisponível</h1>
      <p>Não foi possível abrir os dados do projecto nesta sessão.</p>
      <button className="feira-project-button" onClick={() => setAttempt((n) => n + 1)}>Tentar novamente</button>
    </div>
  );
  if (!receipt) return <p className="feira-projects-empty" role="status">A abrir o projecto…</p>;

  const team = project.teamMembers ?? [];
  const confirmed = project.teamConfirmedMembers ?? team.filter((member) => member.confirmed).length;
  const total = project.teamTotalMembers ?? team.length;
  const canManage = receipt.viewerRole === "RESPONSAVEL" && receipt.canManageSubmission === true && canManageProjectInvites(project);
  return (
    <article className="feira-project-detail" data-feira-theme={cfg.palette}>
      <header className="ma-hero ma-hero--project">
        <span className="ma-hero-kicker"><cfg.icon size={15} aria-hidden="true" />{receipt.typeLabel} · {receipt.referenceCode}</span>
        <h1>{receipt.name}</h1>
        <div className="feira-project-actions">
          <StatusTag status={receipt.status} label={receipt.statusLabel} />
          <RoleTag responsible={receipt.viewerRole === "RESPONSAVEL"} />
        </div>
        <dl className="ma-hero-facts">
          <div><dt>Área</dt><dd>{receipt.area || "Não indicada"}</dd></div>
          <div><dt>Equipa</dt><dd>{total > 0 ? `${confirmed}/${total} confirmados` : "Só tu"}</dd></div>
          <div><dt>Submetido</dt><dd>{formatDate(receipt.createdAt)}</dd></div>
        </dl>
      </header>
      <section className="feira-project-hero" aria-label="Comprovativo de inscrição">
        <FairTicketPreview key={receipt.id} ticket={receipt} />
        <FairTicketActions key={receipt.id} receipt={receipt} />
      </section>
      <ProjectJourney project={project} receipt={receipt} />
      <section className="feira-project-section">
        <div className="feira-project-team-head">
          <h2><UsersRound size={19} aria-hidden="true" /> Equipa</h2>
          {total > 0 && <span className="feira-project-tag" data-tone={confirmed === total ? "done" : "pending"}>{confirmed === total ? <CheckCircle2 size={15} aria-hidden="true" /> : <Clock3 size={15} aria-hidden="true" />}{confirmed}/{total} confirmados</span>}
        </div>
        {team.length ? (
          <ul className="feira-project-team-view">
            {team.map((member) => (
              <li key={member.id}>
                <span className="ma-member-avatar" data-confirmed={member.confirmed || member.isResponsible} aria-hidden="true">{initialsOf(member.studentName || member.name)}</span>
                <span className="ma-member-copy">
                  <strong>{member.name}</strong>
                  <small>{member.isExternal ? member.externalOrganization || "Participante externo" : member.studentCourse || (member.expectedStudentNumber ? `Nº ${member.expectedStudentNumber}` : "Estudante")}</small>
                </span>
                <span className="feira-project-tag" data-tone={member.isResponsible ? "owner" : member.confirmed ? "done" : member.isExternal ? "member" : "pending"}>
                  {member.isResponsible ? <ShieldCheck size={14} aria-hidden="true" /> : member.confirmed ? <CheckCircle2 size={14} aria-hidden="true" /> : member.isExternal ? null : <Clock3 size={14} aria-hidden="true" />}
                  {member.isResponsible ? "Responsável" : member.confirmed ? "Confirmado" : member.isExternal ? "Externo" : "Pendente"}
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="feira-project-note">Sem membros adicionais.</p>}
        {canManage && <ProjectInvites project={project} onExpired={onExpired} onTeamUpdated={onTeamUpdated} />}
      </section>
      <ExhibitorManual key={id} project={{ ...project, status: receipt.status, exhibitorPdfPath: receipt.exhibitorPdfPath }} onExpired={onExpired} />
      <div className="feira-project-actions">
        <Link className="feira-project-button" to={`/submissoes/${id}`}><FileText size={17} aria-hidden="true" /> Consultar recibo</Link>
        {canManage && receipt.canEdit && (
          <Link className="feira-project-button" to={`/submeter?editar=${id}`}>Editar candidatura <ArrowUpRight size={16} aria-hidden="true" /></Link>
        )}
      </div>
    </article>
  );
}

export default function Inscricoes() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { projectId } = useParams();
  const [items, setItems] = useState<StudentOwnedSubmissionListItem[] | null>(null);
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof states)[number]["id"]>("all");
  const shown = useMemo(() => {
    const query = cleanSearch(filter);
    return items?.filter((item) => (statusFilter === "all" || item.status === statusFilter) &&
      (!query || cleanSearch(`${item.name} ${item.referenceCode} ${item.typeLabel}`).includes(query))) ?? [];
  }, [filter, items, statusFilter]);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const selected = projectId ? items?.find((item) => item.id === Number(projectId) && /^\d+$/.test(projectId)) : null;

  function returnToLogin(path: string) {
    setItems(null);
    setToken(null);
    redirectToStudentLogin(navigate, path, { replace: true });
  }

  useEffect(() => {
    let active = true;
    setError(false);
    setItems(null);
    api.submissions.mine().then((data) => {
      if (active) setItems(data);
    }).catch((err) => {
      if (!active) return;
      if (isAuthError(err)) {
        setToken(null);
        redirectToStudentLogin(navigate, pathname + search, { replace: true });
      } else setError(true);
    });
    return () => { active = false; };
  }, [navigate, pathname, search, attempt]);

  useEffect(() => {
    const previous = document.title;
    document.title = selected ? `${selected.name} · Meus projectos` : "Meus projectos · UÓR Connect";
    return () => { document.title = previous; };
  }, [selected]);

  function updateTeam(id: number, members: SubmissionTeamMember[], inviteUrl: string | null) {
    const confirmed = members.filter((member) => member.confirmed).length;
    setItems((data) => data?.map((item) => item.id === id && canManageProjectInvites(item) ? {
      ...item,
      teamMembers: members,
      teamInviteUrl: inviteUrl,
      teamTotalMembers: members.length,
      teamConfirmedMembers: confirmed,
      teamAllConfirmed: confirmed === members.length,
    } : item) ?? null);
  }

  const backPath = projectId ? listPath : "/inscricao";
  return (
    <section className="feira-projects">
      <Link to={backPath} className="feira-back"><ArrowLeft size={16} aria-hidden="true" /> {projectId ? "Meus projectos" : "Inscrição na feira"}</Link>
      {!projectId && (
        <header className="ma-hero">
          <span className="ma-hero-kicker"><ClipboardList size={15} aria-hidden="true" /> Minha área</span>
          <h1>Meus projectos</h1>
          <p>Consulta as tuas candidaturas e acompanha a confirmação da equipa.</p>
          {items && !error && items.length > 0 && <dl className="ma-hero-stats">
            <div><dt>Projectos</dt><dd>{items.length}</dd></div>
            <div><dt>Aprovados</dt><dd>{items.filter((item) => item.status === "APPROVED").length}</dd></div>
            <div><dt>Em análise</dt><dd>{items.filter((item) => item.status === "PENDING").length}</dd></div>
          </dl>}
        </header>
      )}
      {!projectId && items && !error && <ProfilePhoto onExpired={() => returnToLogin(pathname + search)} />}
      {error ? (
        <div className="feira-projects-empty" role="alert">
          <h2>Não foi possível consultar os projectos</h2>
          <button className="feira-project-button" onClick={() => setAttempt((n) => n + 1)}>Tentar novamente</button>
        </div>
      ) : items === null ? (
        <p className="feira-projects-empty" role="status">A consultar os teus projectos…</p>
      ) : projectId ? (
        selected ? <ProjectDetail key={selected.id} id={selected.id} project={selected}
          onTeamUpdated={(members, url) => updateTeam(selected.id, members, url)}
          onExpired={() => returnToLogin(pathname + search)} />
          : <div className="feira-projects-empty"><h1>Projecto indisponível</h1><p>Este projecto não aparece entre os teus projectos.</p></div>
      ) : items.length === 0 ? (
        <div className="feira-projects-empty">
          <FolderOpen size={31} strokeWidth={1.5} aria-hidden="true" />
          <h2>Ainda não tens projectos</h2>
          <p>As candidaturas que submetes e os projectos em que confirmas presença aparecem aqui.</p>
        </div>
      ) : (
        <div className="feira-project-directory">
          <div className="feira-project-filters">
            <label className="feira-filter-search">
              <span>Encontrar um projecto</span>
              <span><Search size={18} aria-hidden="true" /><input type="search" value={filter}
                onChange={(event) => setFilter(event.target.value)} placeholder="Nome ou referência" /></span>
            </label>
            <label className="feira-filter-status">
              <span id="feira-project-filter-state">Estado</span>
              <select aria-labelledby="feira-project-filter-state" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
                {states.map((state) => <option key={state.id} value={state.id}>{state.label}</option>)}
              </select>
            </label>
          </div>
          <p className="feira-project-directory-count" role="status">
            {shown.length} {shown.length === 1 ? "projecto" : "projectos"}{shown.length < items.length ? ` de ${items.length}` : ""}
          </p>
          {shown.length === 0 ? (
            <div className="feira-projects-empty">
              <h2>Nenhum projecto corresponde à pesquisa</h2>
              <button type="button" className="feira-project-button" onClick={() => { setFilter(""); setStatusFilter("all"); }}>Limpar filtros</button>
            </div>
          ) : (
          <div className="feira-project-cards">
          {shown.map((item) => {
            const cfg = category[item.type] ?? fallbackCategory;
            return (
              <article key={item.id} className="feira-project-card" data-feira-theme={cfg.palette} data-stage={item.status}>
                <div className="feira-project-card-head">
                  <span className="ma-card-symbol" aria-hidden="true"><cfg.icon size={20} /></span>
                  <span className="ma-card-kind">{item.typeLabel}<small>{item.referenceCode}</small></span>
                  <StatusTag status={item.status} label={item.statusLabel} />
                </div>
                <h2>{item.name}</h2>
                <p>{item.description || (item.viewerRole === "RESPONSAVEL" ? "Candidatura submetida por ti." : "Fazes parte desta equipa.")}</p>
                <TeamMeter confirmed={item.teamConfirmedMembers} total={item.teamTotalMembers} />
                <div className="feira-project-card-foot">
                  <RoleTag responsible={item.viewerRole === "RESPONSAVEL"} />
                  <div className="feira-project-card-actions">
                    <Link className="feira-project-button feira-project-button--primary" to={detailPath(item.id)}>
                      Ver projecto <span className="sr-only">{item.name}</span> <ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                    <Link className="feira-project-receipt" to={`/submissoes/${item.id}`}>
                      <FileText size={16} aria-hidden="true" /> Recibo <span className="sr-only">de {item.name}</span>
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
          </div>
          )}
        </div>
      )}
    </section>
  );
}
