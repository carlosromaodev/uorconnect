import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "@/components/ui/sonner";
import { ResponsiveDocumentViewer } from "@/components/documents/ResponsiveDocumentViewer";
import { api, type StudentSubmissionReceipt, isAuthError, setToken } from "@/lib/api";
import { formatDateTime, toAbsoluteAssetUrl } from "@/lib/student-documents";
import { FairTicketActions, FairTicketPreview } from "./FairTicket";
import "./submission-receipt.css";

function PaymentDetails({ receipt }: { receipt: StudentSubmissionReceipt }) {
  if (receipt.paymentStatus === "NOT_REQUIRED") return null;
  const proof = toAbsoluteAssetUrl(receipt.paymentProofPath);
  const items = (receipt.paymentTimeline ?? []).filter((item) => item.label);
  if (!proof && items.length === 0) return null;
  return (
    <details className="feira-proof-details">
      <summary>Dados do pagamento</summary>
      <ol className="feira-proof-history">
        {items.map((item, index) => (
          <li key={item.key + "-" + index}>
            <strong>{item.label}</strong>
            {item.at && <span>{formatDateTime(item.at)}</span>}
            {item.note && <p>{item.note}</p>}
          </li>
        ))}
      </ol>
      {proof && <ResponsiveDocumentViewer title="Comprovativo submetido" source={proof} fileName="Comprovativo da submissão" />}
    </details>
  );
}



export default function SubmissionReceipt() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const submissionId = Number(id);
  const [loading, setLoading] = useState(true);
  const [receipt, setReceipt] = useState<StudentSubmissionReceipt | null>(null);

  useEffect(() => {
    const previous = document.title;
    document.title = "Comprovativo de inscrição · UOR Connect";
    return () => { document.title = previous; };
  }, []);

  useEffect(() => {
    setReceipt(null);
    setLoading(true);
    if (!Number.isSafeInteger(submissionId) || submissionId <= 0) {
      setLoading(false);
      return;
    }
    let active = true;
    api.submissions.receipt(submissionId)
      .then((data) => { if (active && data.id === submissionId) setReceipt(data); })
      .catch((error) => {
        if (!active) return;
        if (isAuthError(error)) {
          setToken(null);
          navigate("/login?redirect=" + encodeURIComponent("/submissoes/" + submissionId), { replace: true });
          return;
        }
        toast.error(error instanceof Error ? error.message : "Não foi possível abrir o comprovativo.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [navigate, submissionId]);

  return (
    <section className="feira-proof-page">
      <Link className="feira-back" to="/minha-area"><ArrowLeft size={16} aria-hidden="true" /> Meus projectos</Link>
      {loading ? (
        <div className="feira-proof-status" role="status">
          <Loader2 size={21} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> A carregar o comprovativo…
        </div>
      ) : !receipt ? (
        <div className="feira-proof-status">
          <h1>Comprovativo indisponível</h1>
          <p>A inscrição não foi encontrada ou não está acessível nesta sessão.</p>
        </div>
      ) : (
        <>
          <article className="feira-proof-card">
            <h1 className="sr-only">Comprovativo de inscrição: {receipt.name}</h1>
            <FairTicketPreview key={receipt.id} ticket={receipt} />
            <FairTicketActions key={receipt.id} receipt={receipt} />
            <dl className="feira-proof-meta">
              <div><dt>Referência</dt><dd>{receipt.referenceCode}</dd></div>
              <div><dt>Estado</dt><dd>{receipt.statusLabel}</dd></div>
              <div><dt>Data da inscrição</dt><dd>{formatDateTime(receipt.createdAt)}</dd></div>
            </dl>
          </article>
          <details className="feira-proof-details">
            <summary>Detalhes da candidatura</summary>
            <div className="feira-proof-details-body">
              {receipt.description && <p>{receipt.description}</p>}
              <dl className="feira-proof-meta">
                <div><dt>Tipo</dt><dd>{receipt.typeLabel}</dd></div>
                {receipt.area && <div><dt>Área principal</dt><dd>{receipt.area}</dd></div>}
                {receipt.teamSize > 0 && <div><dt>Equipa</dt><dd>{receipt.teamSize} {receipt.teamSize === 1 ? "membro" : "membros"}</dd></div>}
              </dl>
              <div className="feira-proof-secondary">
                <Link to={"/minha-area/projetos/" + receipt.id}>Ver projecto e equipa</Link>
                {receipt.canEdit && <Link to={"/submeter?editar=" + receipt.id}>Editar candidatura</Link>}
                {receipt.communityUrl && <a href={receipt.communityUrl} target="_blank" rel="noopener noreferrer">Abrir comunidade <ExternalLink size={14} aria-hidden="true" /></a>}
                {receipt.websiteUrl && <a href={receipt.websiteUrl} target="_blank" rel="noopener noreferrer">Visitar site <ExternalLink size={14} aria-hidden="true" /></a>}
                {receipt.repoUrl && <a href={receipt.repoUrl} target="_blank" rel="noopener noreferrer">Abrir repositório <ExternalLink size={14} aria-hidden="true" /></a>}
              </div>
            </div>
          </details>
          <PaymentDetails receipt={receipt} />
        </>
      )}
    </section>
  );
}


