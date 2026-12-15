import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { StudentLoginForm } from "@/components/auth/StudentLoginForm";
import { toast } from "@/components/ui/sonner";
import { api, getSessionStudent, isAuthError, setToken, type StudentProfile, type SubmissionTeamPayload } from "@/lib/api";
import "./team-invitation.css";

function digits(value?: string | null) {
  return (value ?? "").replace(/\D/g, "");
}

function memberForAccount(team: SubmissionTeamPayload, student?: StudentProfile | null) {
  const number = digits(student?.studentNumber);
  return number ? team.members.find((member) => {
    return !member.isResponsible && !member.isExternal && !member.confirmed && digits(member.expectedStudentNumber) === number;
  })?.id ?? null : null;
}

function InvitationNotice({ title, children }: { title: string; children: string }) {
  return (
    <section className="team-invite team-invite--notice">
      <Link to="/" className="feira-back"><ArrowLeft size={16} aria-hidden="true" /> Início do UOR Connect</Link>
      <div className="team-invite-panel">
        <p className="team-invite-eyebrow">Convite de equipa</p>
        <h1>{title}</h1>
        <p>{children}</p>
      </div>
    </section>
  );
}

export default function TeamInvitation() {
  const { token = "" } = useParams();
  const [params] = useSearchParams();
  const individual = params.has("membro");
  const memberQuery = params.get("membro");
  const numericId = memberQuery && /^\d+$/.test(memberQuery) ? Number(memberQuery) : 0;
  const requestedId = Number.isSafeInteger(numericId) && numericId > 0 ? numericId : null;
  const invalidRecipient = individual && !requestedId;
  const [team, setTeam] = useState<SubmissionTeamPayload | null>(null);
  const [student, setStudent] = useState<StudentProfile | null>(() => getSessionStudent());
  const [selection, setSelection] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [joinedHere, setJoinedHere] = useState(false);
  const [reauth, setReauth] = useState(false);
  const [confirmationError, setConfirmationError] = useState<string | null>(null);

  useEffect(() => {
    const previous = document.title;
    document.title = "Convite de equipa · UOR Connect";
    return () => { document.title = previous; };
  }, []);

  useEffect(() => {
    let active = true;
    setTeam(null);
    setJoinedHere(false);
    setConfirmationError(null);
    setLoading(true);
    if (invalidRecipient || !token) {
      setLoading(false);
      return;
    }
    api.submissions.teamInvitation(token)
      .then((data) => {
        if (!active) return;
        setTeam(data);
        setSelection(requestedId ?? memberForAccount(data, getSessionStudent()));
      })
      .catch(() => { if (active) setTeam(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [invalidRecipient, requestedId, token]);

  const namedRecipient = individual ? team?.members.find((member) => member.id === requestedId && !member.isResponsible) : null;
  const visibleMembers = individual ? (namedRecipient ? [namedRecipient] : []) : (team?.members ?? []);
  const pendingMembers = visibleMembers.filter((member) => !member.isResponsible && !member.confirmed && !member.isExternal);
  const unavailable = visibleMembers.filter((member) => !pendingMembers.includes(member));
  const selected = pendingMembers.find((member) => member.id === selection) ?? null;
  const studentNumber = digits(student?.studentNumber);
  const alreadyJoined = Boolean(studentNumber && team?.members.some((member) =>
    member.confirmed && digits(member.studentNumber) === studentNumber));
  const joined = joinedHere || alreadyJoined;
  const reservedNumber = digits(selected?.expectedStudentNumber);
  const academicSession = Boolean(student?.academicSyncedAt);
  const wrongAccount = Boolean(academicSession && reservedNumber && studentNumber !== reservedNumber);
  const canConfirm = Boolean(selected && academicSession && reservedNumber && !wrongAccount && !joined && !reauth);

  function handleLoginSuccess(loggedStudent?: StudentProfile | null) {
    const next = loggedStudent ?? getSessionStudent();
    setStudent(next);
    setReauth(false);
    setConfirmationError(null);
    if (!individual && team) setSelection((current) => memberForAccount(team, next) ?? current);
  }

  async function handleConfirm() {
    if (!canConfirm || !selected || confirming) return;
    setConfirmationError(null);
    setConfirming(true);
    try {
      const result = await api.submissions.confirmTeamMember(token, selected.id);
      setTeam(result.team);
      setJoinedHere(true);
      toast.success("Participação confirmada.");
    } catch (err) {
      if (isAuthError(err)) {
        setToken(null);
        setStudent(null);
        setConfirmationError("A sessão expirou. Entra pela Secretaria e confirma novamente.");
      } else {
        setConfirmationError("Não foi possível confirmar. Revê a conta usada ou fala com o responsável pela equipa.");
      }
    } finally {
      setConfirming(false);
    }
  }

  if (loading) return (
    <section className="team-invite team-invite--notice">
      <div className="team-invite-panel team-invite-loader" role="status">
        <Loader2 size={20} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
        A carregar o convite…
      </div>
    </section>
  );
  if (!team || (individual && !namedRecipient)) return (
    <InvitationNotice title="Convite indisponível">Confirma o link ou pede um novo convite ao responsável pela equipa.</InvitationNotice>
  );
  if (team.submission.status === "REJECTED") return (
    <InvitationNotice title="Confirmações encerradas">Esta candidatura já não aceita confirmações. Fala com o responsável pela equipa.</InvitationNotice>
  );

  const { submission } = team;
  const count = Math.max(0, Math.min(team.confirmedMembers, team.totalMembers));
  const ready = Boolean(selected && reservedNumber);
  return (
    <section className="team-invite" data-invite-kind={submission.type.toLowerCase()}>
      <Link to="/" className="feira-back"><ArrowLeft size={16} aria-hidden="true" /> Feira da UÓR</Link>
      <header className={team.totalMembers > 0 ? "team-invite-hero team-invite-hero--with-progress" : "team-invite-hero"}>
        <div className="team-invite-hero-main">
          <p className="team-invite-folio">
            <span>Convite de equipa</span><span className="team-invite-folio-dot" aria-hidden="true" /><span>Feira da UÓR</span>
          </p>
          <h1>{submission.name}</h1>
          <p className="team-invite-reference">
            <span>{submission.typeLabel}</span><span className="team-invite-code">{submission.referenceCode}</span>
          </p>
        </div>
        {team.totalMembers > 0 && (
          <div className="team-invite-progress">
            <div className="team-invite-progress-copy">
              <p>Equipa confirmada</p>
              <p className="team-invite-progress-value"><strong>{count}</strong><span> de {team.totalMembers}</span></p>
            </div>
            <progress aria-label="Membros confirmados" max={team.totalMembers} value={count} />
          </div>
        )}
      </header>

      {joined ? (
        <section className="team-invite-panel team-invite-success" role="status">
          <span className="team-invite-check"><Check size={24} aria-hidden="true" /></span>
          <h2>Participação confirmada</h2>
          <p>O projecto já está ligado à tua conta. Podes ver a equipa e acompanhar a candidatura na Minha área.</p>
          <Link className="team-invite-button" to={"/minha-area/projetos/" + submission.id}>
            Ver projecto na Minha área <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </section>
      ) : (
        <div className="team-invite-grid">
          <section className="team-invite-panel" aria-labelledby="invite-recipient-title">
            <p className="team-invite-step">01 · Identificação</p>
            <h2 id="invite-recipient-title">{individual ? "Convite individual" : "Seleciona o teu nome"}</h2>
            {individual && namedRecipient ? (
              <>
                <p>Este convite é para:</p>
                <div className="team-invite-target">
                  <strong>{namedRecipient.name}</strong>
                  <span>{namedRecipient.confirmed ? "Já confirmado" : namedRecipient.isExternal ? "Membro externo" : "Confirmação pendente"}</span>
                </div>
                <p className="team-invite-small">Se não fores a pessoa indicada, pede ao responsável o teu próprio convite.</p>
              </>
            ) : (
              <>
                {pendingMembers.length > 0 ? (
                  <fieldset className="team-invite-roster">
                    <legend className="sr-only">Nomes ainda por confirmar</legend>
                    {pendingMembers.map((member) => (
                      <label className="team-invite-member" key={member.id}>
                        <input name="team-member" type="radio" checked={selection === member.id} onChange={() => { setSelection(member.id); setConfirmationError(null); }} />
                        <span><strong>{member.name}</strong><small>{member.expectedStudentNumber ? "Pode confirmar" : "A aguardar número académico"}</small></span>
                      </label>
                    ))}
                  </fieldset>
                ) : <p>Não há nomes de estudantes por confirmar neste convite.</p>}
                {unavailable.length > 0 && (
                  <details className="team-invite-confirmed">
                    <summary>Outros membros da equipa</summary>
                    <ul>{unavailable.map((member) => <li key={member.id}>{member.name}<span>{member.confirmed ? "Confirmado" : member.isResponsible ? "Responsável" : "Externo"}</span></li>)}</ul>
                  </details>
                )}
              </>
            )}
          </section>

          <section className="team-invite-panel" aria-labelledby="invite-confirm-title">
            <p className="team-invite-step">02 · Participação</p>
            <h2 id="invite-confirm-title">Confirma a tua participação</h2>
            {confirmationError && <p className="team-invite-hint" role="alert">{confirmationError}</p>}
            {!selected ? (
              <p className="team-invite-hint">{individual ? "Este convite já não está à espera de confirmação de um estudante." : "Escolhe o teu nome para continuar."}</p>
            ) : !ready ? (
              <p className="team-invite-hint">O responsável ainda precisa associar o teu número académico. Fala com ele e volta a abrir este convite.</p>
            ) : academicSession && !reauth ? (
              <>
                {wrongAccount ? (
                  <p className="team-invite-hint">A conta que estás a usar não corresponde ao convite. Entra pela Secretaria com a tua conta académica.</p>
                ) : (
                  <>
                    <p>Confirma para ligares o projecto à tua conta académica.</p>
                    <button className="team-invite-button" type="button" onClick={() => void handleConfirm()} disabled={!canConfirm || confirming}>
                      {confirming ? <Loader2 size={19} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Check size={19} aria-hidden="true" />}
                      {confirming ? "A confirmar…" : "Confirmar participação"}
                    </button>
                  </>
                )}
                <button className="team-invite-switch" type="button" onClick={() => { setReauth(true); setConfirmationError(null); }}>
                  Entrar com outra conta
                </button>
              </>
            ) : (
              <>
                <p>Entra com a tua conta da Secretaria. Depois do login, toca em «Confirmar participação».</p>
                <div className="team-invite-login">
                  <StudentLoginForm onSuccess={handleLoginSuccess} submitLabel="Entrar pela Secretaria" compact secretaryOnly />
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </section>
  );
}


