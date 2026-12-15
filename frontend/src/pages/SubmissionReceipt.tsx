import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, Download, ExternalLink, ImageDown, Loader2 } from "lucide-react";
import { WhatsappLogo } from "@phosphor-icons/react";
import { toast } from "@/components/ui/sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ResponsiveDocumentViewer } from "@/components/documents/ResponsiveDocumentViewer";
import { api, type StudentSubmissionReceipt, isAuthError, setToken } from "@/lib/api";
import { downloadBlobFile, formatDateTime, toAbsoluteAssetUrl } from "@/lib/student-documents";
import { getShareProofFields, registrationInviteMessage, renderShareProof, whatsappRegistrationShare } from "./submission-receipt-share";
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

function ReceiptShare({ receipt }: { receipt: StudentSubmissionReceipt }) {
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState<File | null>(null);
  const [cardFailed, setCardFailed] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!open || card) return;
    let active = true;
    setCardFailed(false);
    renderShareProof(getShareProofFields(receipt))
      .then((file) => { if (active) setCard(file); })
      .catch(() => { if (active) setCardFailed(true); });
    return () => { active = false; };
  }, [open, card, receipt]);

  const supportsFiles = Boolean(card && typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" && navigator.canShare({ files: [card] }));

  async function shareCard() {
    if (!card || !supportsFiles) return;
    setSharing(true);
    try {
      await navigator.share({ files: [card], text: registrationInviteMessage });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast.error("Não foi possível anexar a imagem. Guarda-a e abre o WhatsApp para enviar.");
      }
    } finally {
      setSharing(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="feira-proof-button feira-proof-button--whatsapp">
          <WhatsappLogo size={23} weight="fill" aria-hidden="true" /> Partilhar no WhatsApp
        </button>
      </DialogTrigger>
      <DialogContent className="feira-proof-dialog">
        <DialogHeader>
          <DialogTitle>Partilhar com colegas</DialogTitle>
          <DialogDescription>
            A imagem mostra a inscrição, sem incluir o teu telefone, os nomes da equipa ou links privados.
          </DialogDescription>
        </DialogHeader>
        <div className="feira-proof-message">
          <span>Mensagem pronta</span>
          <p>{registrationInviteMessage}</p>
        </div>
        <div className="feira-proof-share-actions">
          {supportsFiles && (
            <button type="button" className="feira-proof-button feira-proof-button--whatsapp" disabled={sharing} onClick={() => void shareCard()}>
              <WhatsappLogo size={22} weight="fill" aria-hidden="true" /> Partilhar imagem e mensagem
            </button>
          )}
          <a className={"feira-proof-button " + (!supportsFiles ? "feira-proof-button--whatsapp" : "feira-proof-button--outline")}
             href={whatsappRegistrationShare} target="_blank" rel="noopener noreferrer">
            <WhatsappLogo size={21} weight="fill" aria-hidden="true" /> Abrir WhatsApp com a mensagem
          </a>
          {card && (
            <button type="button" className="feira-proof-button feira-proof-button--outline" onClick={() => downloadBlobFile(card, card.name)}>
              <ImageDown size={19} aria-hidden="true" /> Guardar imagem do comprovativo
            </button>
          )}
        </div>
        {supportsFiles ? (
          <p className="feira-proof-share-hint">Escolhe o WhatsApp no menu de partilha e revê a mensagem antes de enviar.</p>
        ) : card ? (
          <p className="feira-proof-share-hint">Para incluir o comprovativo, guarda a imagem e anexa-a na conversa.</p>
        ) : (
          <p className="feira-proof-share-hint" role="status">{cardFailed ? "Não foi possível gerar a imagem. A mensagem continua disponível." : "A preparar a imagem do comprovativo…"}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function SubmissionReceipt() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const submissionId = Number(id);
  const [loading, setLoading] = useState(true);
  const [receipt, setReceipt] = useState<StudentSubmissionReceipt | null>(null);
  const [downloading, setDownloading] = useState(false);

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

  async function handleDownload() {
    if (!receipt) return;
    setDownloading(true);
    try {
      const pdf = await api.submissions.boardingPassPdf(receipt.id);
      downloadBlobFile(pdf, receipt.referenceCode.toLowerCase() + "-talao.pdf");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível descarregar o PDF.");
    } finally {
      setDownloading(false);
    }
  }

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
            <div className="feira-proof-kicker"><Check size={15} strokeWidth={2.4} aria-hidden="true" /> Comprovativo de inscrição</div>
            <h1>Inscrição registada</h1>
            <p className="feira-proof-project">{receipt.name}</p>
            <div className="feira-proof-actions" aria-label="Ações do comprovativo">
              <button type="button" className="feira-proof-button feira-proof-button--primary" onClick={() => void handleDownload()} disabled={downloading}>
                {downloading ? <Loader2 size={20} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download size={20} aria-hidden="true" />}
                {downloading ? "A preparar o PDF…" : "Descarregar PDF oficial"}
              </button>
              <ReceiptShare key={receipt.id} receipt={receipt} />
            </div>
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

