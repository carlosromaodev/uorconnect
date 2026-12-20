import { useEffect, useRef, useState, type FormEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Clock3, Copy, Link2, Share2, ShieldCheck, UsersRound, X } from "lucide-react";
import { api, isAuthError, type StudentOwnedSubmissionListItem, type SubmissionTeamMember } from "@/lib/api";
import { canManageProjectInvites, numberedProjectInviteLink, projectInviteLink } from "./project-invite";

type Props = {
  project: StudentOwnedSubmissionListItem;
  onExpired: () => void;
  onTeamUpdated: (members: SubmissionTeamMember[], inviteUrl: string | null) => void;
};

export default function ProjectInvites({ project, onExpired, onTeamUpdated }: Props) {
  const [open, setOpen] = useState(false);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [working, setWorking] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ id: number | null; text: string; error?: boolean } | null>(null);
  const [manual, setManual] = useState<{ id: number; url: string } | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const busy = useRef<number | null>(null);

  useEffect(() => {
    if (manual) { input.current?.focus(); input.current?.select(); }
  }, [manual]);

  if (!canManageProjectInvites(project)) return null;

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) { setManual(null); setFeedback(null); setEdits({}); }
  }

  async function reserveNumber(event: FormEvent, member: SubmissionTeamMember) {
    event.preventDefault();
    if (!canManageProjectInvites(project) || busy.current !== null || member.confirmed || member.isExternal || member.isResponsible) return;
    const number = (edits[member.id] ?? member.expectedStudentNumber ?? "").replace(/\D/g, "");
    setManual(null);
    if (!/^\d{8,12}$/.test(number)) {
      setFeedback({ id: member.id, text: "Indica o número de estudante da Secretaria (8 a 12 algarismos).", error: true });
      return;
    }
    busy.current = member.id;
    setWorking(member.id);
    setFeedback(null);
    try {
      const team = await api.submissions.updateTeamMemberStudentNumber(project.id, member.id, number);
      onTeamUpdated(team.members, team.inviteUrl);
      setEdits((prev) => {
        const next = { ...prev }; delete next[member.id]; return next;
      });
      setFeedback({ id: member.id, text: "Número guardado. Já podes partilhar o link deste membro." });
    } catch (error) {
      if (isAuthError(error)) onExpired();
      else setFeedback({ id: member.id, text: error instanceof Error ? error.message : "Não foi possível guardar o número.", error: true });
    } finally {
      busy.current = null;
      setWorking(null);
    }
  }

  async function share(member: SubmissionTeamMember, via: "copy" | "share") {
    if (!canManageProjectInvites(project) || member.isResponsible || member.confirmed || member.isExternal || !member.expectedStudentNumber) return;
    const url = projectInviteLink(project.teamInviteUrl, window.location.origin, member.id);
    if (!url) return;
    setManual(null);
    setFeedback(null);
    try {
      if (via === "share" && typeof navigator.share === "function") {
        await navigator.share({ title: "Confirmar equipa · UÓR Connect", url });
      } else {
        if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(url);
        setFeedback({ id: member.id, text: "Link copiado. Envia-o apenas a este membro." });
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setManual({ id: member.id, url });
    }
  }

  const members = project.teamMembers ?? [];
  const pending = members.filter((member) => !member.isResponsible && !member.confirmed && !member.isExternal);
  const linkAvailable = Boolean(projectInviteLink(project.teamInviteUrl, window.location.origin));
  const numberedLink = numberedProjectInviteLink(project.teamInviteUrl, window.location.origin);
  const numbered = Boolean(numberedLink) || members.some((member) => member.numberedSlot != null);

  async function shareNumbered() {
    if (!numberedLink) return;
    setFeedback(null);
    setManual(null);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(numberedLink);
      setFeedback({ id: null, text: "Link de participação copiado." });
    } catch {
      setManual({ id: null, url: numberedLink });
    }
  }

  async function reopenNumbered(member: SubmissionTeamMember) {
    if (!numbered || !member.confirmed || member.numberedSlot == null || busy.current !== null) return;
    if (!window.confirm("Reabrir a vaga " + member.numberedSlot + " e remover a confirmação de " + member.name + "?")) return;
    busy.current = member.id;
    setWorking(member.id);
    setFeedback(null);
    try {
      const team = await api.submissions.reopenNumberedInvitationSlot(project.id, member.numberedSlot);
      onTeamUpdated(team.members, team.inviteUrl);
      setFeedback({ id: null, text: "Vaga reaberta. O mesmo link pode ser usado pelo próximo colega." });
    } catch (error) {
      if (isAuthError(error)) onExpired();
      else setFeedback({ id: null, text: error instanceof Error ? error.message : "Não foi possível reabrir a vaga.", error: true });
    } finally {
      busy.current = null;
      setWorking(null);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>
        <button className="feira-project-button feira-project-button--primary" type="button"><UsersRound size={17} aria-hidden="true" /> Confirmação da equipa</button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="feira-project-overlay" />
        <Dialog.Content className="feira-project-dialog">
          <div className="feira-project-dialog-head">
            <span className="feira-project-eyebrow"><Link2 size={15} aria-hidden="true" /> Convites da equipa</span>
            <Dialog.Title>Confirmação dos membros</Dialog.Title>
            <Dialog.Description>{project.name}. Cada estudante confirma com a sua conta da Secretaria. O envio do link é feito por ti.</Dialog.Description>
            <Dialog.Close aria-label="Fechar confirmação da equipa" className="feira-project-close"><X size={20} aria-hidden="true" /></Dialog.Close>
          </div>
          <div className="feira-project-dialog-body">
            {numbered ? <>
              <p className="feira-project-callout">Usa o mesmo link para todos os colegas. Cada um entra pela Secretaria e escolhe uma vaga livre.</p>
              {numberedLink ? (
                <button className="feira-project-button feira-project-button--primary" type="button" onClick={() => void shareNumbered()}>
                  <Copy size={15} aria-hidden="true" /> Copiar link de participação
                </button>
              ) : <p className="feira-project-note" role="status">O link não está disponível. Actualiza a página e tenta novamente.</p>}
              {manual?.id === null && (
                <label className="feira-project-manual">
                  Copia o link seleccionado e envia-o aos teus colegas.
                  <input readOnly ref={input} value={manual.url} onFocus={(event) => event.currentTarget.select()} />
                </label>
              )}
              {feedback?.id === null && <p className="feira-project-note" role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
              <ul className="feira-project-invite-list">
                {members.filter((member) => member.numberedSlot != null).map((member) => (
                  <li key={member.id} className="feira-project-invite">
                    <div className="feira-project-invite-top">
                      <strong>{member.confirmed ? member.name : "Vaga " + member.numberedSlot}</strong>
                      <span className="feira-project-tag" data-tone={member.confirmed ? "done" : "pending"}>
                        {member.confirmed ? "Confirmada" : "Livre"}
                      </span>
                    </div>
                    {member.confirmed && <button type="button" className="feira-project-button" disabled={working !== null}
                      onClick={() => void reopenNumbered(member)}>
                      {working === member.id ? "A reabrir…" : "Reabrir vaga " + member.numberedSlot}
                    </button>}
                  </li>
                ))}
              </ul>
            </> : <>
            {!pending.length && <p className="feira-project-callout">Não há estudantes a aguardar convite.</p>}
            {pending.length > 0 && !linkAvailable && <p className="feira-project-callout" role="status">Ainda não há um link disponível. Actualiza a página e tenta novamente.</p>}
            <ul className="feira-project-invite-list">
              {members.map((member) => {
                const editable = !member.isResponsible && !member.confirmed && !member.isExternal;
                const number = edits[member.id] ?? member.expectedStudentNumber ?? "";
                const unsaved = number.trim() !== (member.expectedStudentNumber ?? "");
                const canShare = editable && linkAvailable && Boolean(member.expectedStudentNumber) && !unsaved;
                return (
                  <li key={member.id} className="feira-project-invite">
                    <div className="feira-project-invite-top">
                      <strong>{member.name}</strong>
                      <span className="feira-project-tag" data-tone={member.isResponsible ? "owner" : member.confirmed ? "done" : member.isExternal ? "member" : "pending"}>
                        {member.isResponsible ? <ShieldCheck size={14} aria-hidden="true" /> : member.confirmed ? <Check size={14} aria-hidden="true" /> : member.isExternal ? null : <Clock3 size={14} aria-hidden="true" />}
                        {member.isResponsible ? "Responsável" : member.confirmed ? "Confirmado" : member.isExternal ? "Membro externo" : "Pendente"}
                      </span>
                    </div>
                    {editable && (
                      <>
                        <form className="feira-project-number" onSubmit={(event) => void reserveNumber(event, member)}>
                          <label htmlFor={`member-number-${member.id}`}>N.º de estudante de {member.name}</label>
                          <input id={`member-number-${member.id}`}
                            value={number} inputMode="numeric" autoComplete="off" maxLength={12} placeholder="Ex.: 20240000"
                            onChange={(event) => {
                              setEdits((prev) => ({ ...prev, [member.id]: event.target.value.replace(/\D/g, "") }));
                              setManual(null);
                              setFeedback(null);
                            }} />
                          <button type="submit" className="feira-project-button feira-project-button--primary"
                            disabled={working !== null || (!unsaved && Boolean(member.expectedStudentNumber))}>
                            {working === member.id ? "A guardar…" : "Guardar"}
                          </button>
                        </form>
                        {!member.expectedStudentNumber && <p className="feira-project-note">Guarda o número antes de partilhar o link.</p>}
                        {canShare && (
                          <div className="feira-project-actions">
                            <button className={`feira-project-button${typeof navigator.share !== "function" ? " feira-project-button--primary" : ""}`} type="button" onClick={() => void share(member, "copy")}>
                              <Copy size={15} aria-hidden="true" /> Copiar link <span className="sr-only">de {member.name}</span>
                            </button>
                            {typeof navigator.share === "function" && (
                              <button className="feira-project-button feira-project-button--primary" type="button" onClick={() => void share(member, "share")}>
                                <Share2 size={15} aria-hidden="true" /> Partilhar <span className="sr-only">link de {member.name}</span>
                              </button>
                            )}
                          </div>
                        )}
                        {manual?.id === member.id && (
                          <label className="feira-project-manual">
                            Copia o link seleccionado e envia-o só a {member.name}.
                            <input readOnly ref={input} value={manual.url} onFocus={(event) => event.currentTarget.select()} />
                          </label>
                        )}
                        {feedback?.id === member.id && <p className="feira-project-note" role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            </>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
