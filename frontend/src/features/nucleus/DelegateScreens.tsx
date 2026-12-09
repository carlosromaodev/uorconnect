import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Lock, MessageCircle, MessageSquareText, ShieldCheck, UserRound, Users, X } from "lucide-react";
import { api, type DelegateClassResponse, type TeamCredentialNucleusContext, type TeamMembershipClaim } from "@/lib/api";
import { NucleusArrow, NucleusLayout, NucleusLoader } from "./NucleusLayout";
import { formatNucleusDay, formatNucleusMoment } from "./nucleus-format";

/** Class-delegate screens of the Núcleo design (D01–D08). */

export const DELEGATE_ACCENT = "#24607a";
export const DELEGATE_STEPS = ["Identidade", "Área e função", "Envio"];

export function DelegateBadge() {
  return <span className="nucleus-delegate-badge"><Users size={13} /> Delegado</span>;
}

function yearLabel(year?: string | null) {
  return year && /^\d+$/.test(year) ? `${year}.º ano` : year ?? "—";
}

function firstWord(name?: string | null) {
  return name?.trim().split(/\s+/)[0];
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
}

const statusLabel: Record<string, string> = { PENDING_REVIEW: "Em análise", APPROVED: "Aprovada", REJECTED: "Recusada", REVIEW: "Em revisão" };
const statusTone: Record<string, string> = { PENDING_REVIEW: "wait", APPROVED: "ok", REJECTED: "no", REVIEW: "wait" };
const avatarColors = ["#c9502f", "#1f6f8b", "#c96017", "#2f7a55", "#3e5c76", "#6a4c93", "#a8436f"];

function StatusPill({ status }: { status: string }) {
  return <span className={`nucleus-delegate-pill is-${statusTone[status] ?? "wait"}`}>{statusLabel[status] ?? status}</span>;
}

export function MandateCard({ delegate, course }: { delegate: NonNullable<TeamCredentialNucleusContext["delegate"]>; course?: string | null }) {
  return <div className="nucleus-mandate">
    <span className="nucleus-mandate-ring" aria-hidden="true" />
    <header><span>Mandato de delegado</span>{delegate.academicYear && <b>{delegate.academicYear}</b>}</header>
    <h2>Turma {delegate.classCode}</h2>
    <dl>
      <div><dt>Curso</dt><dd>{course ?? "—"}</dd></div>
      <div><dt>Ano curricular</dt><dd>{yearLabel(delegate.curricularYear)}</dd></div>
      <div><dt>Ano lectivo</dt><dd>{delegate.academicYear ?? "—"}</dd></div>
      <div><dt>Colegas</dt><dd>{delegate.classmates} estudantes</dd></div>
    </dl>
  </div>;
}

/** D01 · Delegate invitation, before the Secretaria sign-in. */
export function DelegateInvite({ onAccept, expiresAt, handoff }: { onAccept: () => void; expiresAt?: string | null; handoff?: React.ReactNode }) {
  return <NucleusLayout screen="D01" title={<DelegateBadge />} accent={DELEGATE_ACCENT} handoff={handoff}>
    <section className="nucleus-flow-stack nucleus-screen nucleus-delegate">
      <div className="nucleus-heading">
        <p className="nucleus-eyebrow">NEIC · Delegados de turma</p>
        <h1>Entre no Núcleo e acompanhe a sua turma.</h1>
        <p>Faz a mesma inscrição que os colegas. Depois, tem uma área com as candidaturas da sua turma.</p>
      </div>
      <div className="nucleus-mandate nucleus-mandate-empty">
        <span className="nucleus-mandate-ring" aria-hidden="true" />
        <header><span>Mandato de delegado</span></header>
        <h2>A sua turma</h2>
        <p>A Secretaria confirma a turma, o curso e o ano depois de entrar. Cada turma tem no máximo dois delegados.</p>
      </div>
      <ol className="nucleus-delegate-steps">
        <li><b>1</b><div><strong>Conta da Secretaria</strong><span>Confirma que é o delegado</span></div></li>
        <li><b>2</b><div><strong>Área e função</strong><span>Escolhe onde quer trabalhar</span></div></li>
        <li><b>3</b><div><strong>A sua turma</strong><span>Consulta as candidaturas dos colegas</span></div></li>
      </ol>
      {expiresAt && <p className="nucleus-muted">Convite válido até {formatNucleusDay(expiresAt)}.</p>}
      <div className="nucleus-bottom">
        <button className="nucleus-button nucleus-primary-action" onClick={onAccept}>Começar com a Secretaria <NucleusArrow /></button>
        <Link className="nucleus-text-link" to="/">Este convite não é para mim</Link>
      </div>
    </section>
  </NucleusLayout>;
}

/** D02 · The Secretaria confirmed the class; the delegate goes on to choose an area. */
export function DelegateConfirmed({ context, onContinue }: { context: TeamCredentialNucleusContext; onContinue: () => void }) {
  const delegate = context.delegate!;
  return <NucleusLayout screen="D02" title={<DelegateBadge />} accent={DELEGATE_ACCENT} step={1} steps={DELEGATE_STEPS}>
    <section className="nucleus-flow-stack nucleus-screen nucleus-delegate">
      <span className="nucleus-delegate-check"><Check size={24} strokeWidth={2.4} /></span>
      <div className="nucleus-heading">
        <h1>A Secretaria confirmou o seu mandato</h1>
        <p>{context.student.name ?? "Estudante"} · {context.student.studentNumber}. A sua turma fica ligada à conta enquanto o mandato estiver activo.</p>
      </div>
      <MandateCard delegate={delegate} course={context.student.course} />
      <div className="nucleus-delegate-note"><ShieldCheck size={16} /> A lista da turma vem do curso, ano curricular, turma e ano lectivo do mandato. Não pode ser alterada pelo delegado.</div>
      <div className="nucleus-bottom">
        <button className="nucleus-button nucleus-primary-action" onClick={onContinue}>Escolher área e função <NucleusArrow /></button>
      </div>
    </section>
  </NucleusLayout>;
}

/** D08 · No active mandate (no class in the Secretaria, or the class already has two delegates). */
export function DelegateNoMandate({ context, onRetry }: { context: TeamCredentialNucleusContext; onRetry: () => void }) {
  const delegate = context.delegate!;
  const full = Boolean(delegate.classLabel);
  return <NucleusLayout screen="D08" title={<DelegateBadge />} accent={DELEGATE_ACCENT}>
    <section className="nucleus-flow-stack nucleus-screen nucleus-delegate">
      <span className="nucleus-delegate-check is-warn"><UserRound size={24} /></span>
      <div className="nucleus-heading">
        <h1>{full ? `A turma ${delegate.classCode} já tem ${delegate.limit} delegados` : "Não encontrámos um mandato de delegado activo"}</h1>
        <p>{full
          ? `Cada turma tem no máximo ${delegate.limit} delegados, contando os pedidos em análise. Pode continuar a inscrição como estudante, sem a área da turma.`
          : `A Secretaria não tem uma turma para a conta ${context.student.studentNumber}${delegate.academicYear ? ` em ${delegate.academicYear}` : ""}. Pode continuar a inscrição como estudante, sem a área da turma.`}</p>
      </div>
      <div className="nucleus-bottom">
        {delegate.studentInviteToken
          ? <a className="nucleus-button nucleus-primary-action" href={`/equipa/credencial/${delegate.studentInviteToken}`}>Continuar como estudante <NucleusArrow /></a>
          : <Link className="nucleus-button nucleus-primary-action" to="/">Voltar ao UOR Connect <NucleusArrow /></Link>}
        <button className="nucleus-text-link" type="button" onClick={onRetry}>Entrar com outra conta</button>
      </div>
    </section>
  </NucleusLayout>;
}

function Track({ steps, reached }: { steps: string[]; reached: number }) {
  return <div className="nucleus-delegate-track">
    {steps.map((step, index) => <span key={step} data-state={index < reached ? "done" : index === reached ? "now" : "next"}><i />{step}</span>)}
  </div>;
}

/** D03 / D07 · Request sent: the application and the messaging authorization move on their own. */
export function DelegateRequestSent({ claim, context, onOpenClass, onShowPass, onRetry }: {
  claim?: TeamMembershipClaim | null; context: TeamCredentialNucleusContext; onOpenClass: () => void; onShowPass?: () => void; onRetry: () => void;
}) {
  const status = context.claimedCredential ? "APPROVED" : claim?.status ?? "PENDING_REVIEW";
  const area = claim?.requestedTeam ?? context.claimedCredential?.team ?? "Núcleo";
  const reached = status === "PENDING_REVIEW" ? 1 : 3;
  return <NucleusLayout screen={status === "APPROVED" ? "D07" : "D03"} title={<DelegateBadge />} accent={DELEGATE_ACCENT}
    step={status === "APPROVED" ? undefined : 3} steps={DELEGATE_STEPS}>
    <section className="nucleus-flow-stack nucleus-screen nucleus-delegate">
      <div className="nucleus-heading">
        {status === "APPROVED" && <p className="nucleus-eyebrow">Estados do delegado</p>}
        <h1>{status === "APPROVED" ? "Cada pedido avança sozinho" : status === "REJECTED" ? "A candidatura foi recusada" : "Pedido enviado. A sua turma já está disponível."}</h1>
        <p>{status === "REJECTED" ? claim?.reviewNote ?? "Reveja a área e envie de novo." : "A candidatura e a autorização de mensagens são analisadas em separado."}</p>
      </div>
      <article className="nucleus-delegate-state">
        <header><span className="ico is-pink"><Users size={18} /></span><div><small>Candidatura ao Núcleo</small><strong>{area} · {claim?.requestedRole ?? "Delegado de turma"}</strong></div><StatusPill status={status} /></header>
        <Track steps={["Enviada", status === "REJECTED" ? "Recusada" : "Em análise", "Decisão"]} reached={reached} />
      </article>
      <article className="nucleus-delegate-state">
        <header><span className="ico is-cream"><MessageCircle size={18} /></span><div><small>Mensagens à turma</small><strong>WhatsApp e SMS</strong></div><StatusPill status="REVIEW" /></header>
        <Track steps={["Pedida", "Em revisão", "Autorizada"]} reached={1} />
      </article>
      <div className="nucleus-bottom">
        {status !== "REJECTED" && <button className="nucleus-button nucleus-primary-action" onClick={onOpenClass}>Abrir a minha turma <NucleusArrow /></button>}
        {status === "REJECTED" && <button className="nucleus-button nucleus-primary-action" onClick={onRetry}>Rever e reenviar <NucleusArrow /></button>}
        {onShowPass && <button className="nucleus-secondary" onClick={onShowPass}>Ver o meu passe</button>}
      </div>
    </section>
  </NucleusLayout>;
}

type Filter = "ALL" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";

/** D04 · Delegate area with the class applications, D05 detail sheet and D06 messaging sheet. */
export function DelegateClassArea({ token, onBack }: { token: string; onBack: () => void }) {
  const [data, setData] = useState<DelegateClassResponse | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [selected, setSelected] = useState<DelegateClassResponse["applications"][number] | null>(null);
  const [channel, setChannel] = useState<"WhatsApp" | "SMS" | null>(null);

  useEffect(() => {
    let active = true;
    api.teamCredentials.delegateClass(token).then(result => { if (active) setData(result); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "Não foi possível abrir a turma."); });
    return () => { active = false; };
  }, [token]);

  const counts = useMemo(() => {
    const list = data?.applications ?? [];
    return { ALL: list.length, PENDING_REVIEW: list.filter(i => i.status === "PENDING_REVIEW").length, APPROVED: list.filter(i => i.status === "APPROVED").length, REJECTED: list.filter(i => i.status === "REJECTED").length };
  }, [data]);

  if (error) return <NucleusLayout screen="D04" title={<DelegateBadge />} accent={DELEGATE_ACCENT} onBack={onBack}>
    <section className="nucleus-flow-stack nucleus-screen"><div className="nucleus-heading"><h1>A turma ainda não está disponível</h1><p>{error}</p></div>
      <div className="nucleus-bottom"><button className="nucleus-secondary" onClick={onBack}>Voltar</button></div></section>
  </NucleusLayout>;
  if (!data) return <NucleusLayout screen="D04" title={<DelegateBadge />} accent={DELEGATE_ACCENT}><NucleusLoader title="A abrir a sua turma" subtitle="A consultar as candidaturas" /></NucleusLayout>;

  const list = filter === "ALL" ? data.applications : data.applications.filter(item => item.status === filter);
  const filters: [Filter, string][] = [["ALL", "Todas"], ["PENDING_REVIEW", "Em análise"], ["APPROVED", "Aprovadas"], ["REJECTED", "Recusadas"]];

  return <NucleusLayout screen="D04" title={<DelegateBadge />} accent={DELEGATE_ACCENT} onBack={onBack}>
    <section className="nucleus-flow-stack nucleus-screen nucleus-delegate nucleus-delegate-area">
      <div className="nucleus-heading">
        <p className="nucleus-muted">{[data.course, yearLabel(data.curricularYear), data.academicYear].filter(Boolean).join(" · ")}</p>
        <h1>A minha turma <em>{data.classCode}</em></h1>
      </div>
      <div className="nucleus-delegate-tiles">
        <div className="is-pink"><small>A minha candidatura</small><span><i />{statusLabel[data.myClaimStatus ?? "PENDING_REVIEW"]}</span></div>
        <div><small>Mensagens à turma</small><span><i />Em revisão</span></div>
      </div>
      <div className="nucleus-delegate-channels">
        <button type="button" onClick={() => setChannel("WhatsApp")}><span><MessageCircle size={17} /></span><Lock size={13} className="lock" /><strong>Enviar por WhatsApp</strong><small><i />Autorização em revisão</small></button>
        <button type="button" onClick={() => setChannel("SMS")}><span><MessageSquareText size={17} /></span><Lock size={13} className="lock" /><strong>Enviar por SMS</strong><small><i />Autorização em revisão</small></button>
      </div>
      <div className="nucleus-delegate-filters" role="tablist">
        {filters.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={filter === key} onClick={() => setFilter(key)}>{label} <b>{counts[key]}</b></button>)}
      </div>
      <ul className="nucleus-delegate-list">
        {list.length === 0 && <li className="is-empty">{data.applications.length ? "Nenhuma candidatura neste estado." : `Ainda nenhum dos ${data.classmates - 1} colegas se candidatou ao Núcleo.`}</li>}
        {list.map((item, index) => <li key={item.id}>
          <button type="button" onClick={() => setSelected(item)}>
            <span className="avatar" style={{ background: avatarColors[index % avatarColors.length] }}>{initials(item.name)}</span>
            <span className="who"><strong>{item.name}</strong><small>{item.studentNumber} · {item.team}</small></span>
            <StatusPill status={item.status} />
          </button>
        </li>)}
      </ul>
    </section>
    {selected && <div className="nucleus-sheet-backdrop" onClick={() => setSelected(null)}>
      <div className="nucleus-sheet" role="dialog" aria-label={`Candidatura de ${selected.name}`} onClick={event => event.stopPropagation()}>
        <i className="grip" />
        <header><span className="avatar">{initials(selected.name)}</span><div><strong>{selected.name}</strong><small>N.º {selected.studentNumber} · {data.classCode}</small></div>
          <button type="button" aria-label="Fechar" onClick={() => setSelected(null)}><X size={16} /></button></header>
        <dl>
          <div><dt>Área escolhida</dt><dd>{selected.team}</dd></div>
          <div><dt>Função</dt><dd>{selected.role}</dd></div>
          <div><dt>Enviada em</dt><dd>{formatNucleusDay(selected.submittedAt)}</dd></div>
          <div><dt>Estado</dt><dd>{statusLabel[selected.status] ?? selected.status}</dd></div>
        </dl>
        <div className="nucleus-delegate-note"><ShieldCheck size={16} /> Só pode consultar. A decisão é da administração do Núcleo.</div>
      </div>
    </div>}
    {channel && <div className="nucleus-sheet-backdrop" onClick={() => setChannel(null)}>
      <div className="nucleus-sheet" role="dialog" aria-label={`Enviar por ${channel}`} onClick={event => event.stopPropagation()}>
        <i className="grip" />
        <header className="plain"><div><p className="nucleus-eyebrow">Enviar por {channel}</p><strong className="big">A autorização está em revisão</strong></div>
          <button type="button" aria-label="Fechar" onClick={() => setChannel(null)}><X size={16} /></button></header>
        <p className="nucleus-muted">Pode enviar mensagens à turma quando a administração autorizar este canal. Entretanto, continua a acompanhar as candidaturas.</p>
        <ol className="nucleus-delegate-timeline">
          <li data-state="done"><i /><div><strong>Pedido enviado</strong><small>{data.messaging.requestedAt ? formatNucleusMoment(data.messaging.requestedAt) : "Com a candidatura"}</small></div></li>
          <li data-state="now"><i /><div><strong>Em revisão</strong><small>A administração está a analisar</small></div></li>
          <li data-state="next"><i /><div><strong>Autorizado</strong><small>Os botões ficam activos</small></div></li>
        </ol>
        <button className="nucleus-secondary" disabled><Lock size={15} /> Envio indisponível</button>
      </div>
    </div>}
  </NucleusLayout>;
}

export function isDelegateToken(token: string) {
  return token.startsWith("bulk_delegado_");
}

export { firstWord };
