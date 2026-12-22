import { useId, useState } from "react";
import { Download, FileText, LockKeyhole } from "lucide-react";
import { api, isAuthError } from "@/lib/api";
import { downloadBlobFile } from "@/lib/student-documents";
import { getExhibitorManualState, type ExhibitorManualProject } from "./exhibitor-manual-state";

export default function ExhibitorManual({ project, onExpired }: {
  project: ExhibitorManualProject;
  onExpired: () => void;
}) {
  const heading = useId();
  const description = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const state = getExhibitorManualState(project);
  const note = state.ready
    ? "O manual oficial e os passes da equipa estão disponíveis em PDF."
    : state.reason === "approval"
      ? "O manual fica disponível após a aprovação do projecto e a confirmação da equipa."
      : state.reason === "team"
        ? state.pending === 1
          ? "Falta um membro confirmar o convite da equipa."
          : state.pending > 1
            ? `Faltam ${state.pending} membros confirmar o convite da equipa.`
            : "Aguarda a confirmação de todos os membros da equipa."
        : "A organização ainda não liberou o manual para este projecto.";

  async function download() {
    if (!state.ready || busy) return;
    setBusy(true);
    setError("");
    try {
      const blob = await api.submissions.exhibitorPdf(project.id);
      const ref = project.referenceCode.toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
      downloadBlobFile(blob, `manual-expositor-${ref || project.id}.pdf`);
    } catch (cause) {
      if (isAuthError(cause)) onExpired();
      else setError(cause instanceof Error ? cause.message : "Não foi possível descarregar o manual.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="feira-project-section ma-manual" data-ready={state.ready} aria-labelledby={heading}>
      <div className="feira-project-team-head">
        <h2 id={heading}><FileText size={19} aria-hidden="true" /> Manual do expositor</h2>
        <span className="feira-project-tag" data-tone={state.ready ? "done" : "neutral"}>
          {state.ready ? "Disponível" : "Bloqueado"}
        </span>
      </div>
      <p className="feira-project-note" id={description}>{note}</p>
      <button className={state.ready ? "feira-project-button feira-project-button--primary" : "feira-project-button"} type="button" aria-describedby={description}
        disabled={!state.ready || busy} onClick={() => void download()}>
        {state.ready ? <Download size={17} aria-hidden="true" /> : <LockKeyhole size={17} aria-hidden="true" />}
        {busy ? "A preparar o PDF…" : "Baixar manual do expositor"}
      </button>
      {error && <p className="feira-project-note" role="alert">{error}</p>}
    </section>
  );
}
