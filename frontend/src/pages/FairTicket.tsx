import { useEffect, useState } from "react";
import { WhatsappLogo } from "@phosphor-icons/react";
import { toast } from "@/components/ui/sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { downloadBlobFile } from "@/lib/student-documents";
import { getShareProofFields, registrationInviteMessage, renderShareProof, makeProofShareData } from "./submission-receipt-share";
import "./submission-receipt.css";
import { Download, ImageDown, Loader2 } from "lucide-react";
import { api } from "@/lib/api";

type TicketFields = Parameters<typeof renderShareProof>[0];

export function FairTicketPreview({ ticket }: { ticket: TicketFields }) {
  const { name, referenceCode, typeLabel, createdAt } = ticket;
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let url: string | undefined;
    setPreview(null);
    renderShareProof({ name, referenceCode, typeLabel, createdAt }).then((image) => {
      if (!active) return;
      url = URL.createObjectURL(image);
      setPreview(url);
    }).catch(() => { /* Text alternative remains visible. */ });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [name, referenceCode, typeLabel, createdAt]);
  return (
    <figure className="feira-ticket-preview">
      {preview
        ? <img src={preview} alt={`Comprovativo de inscrição na Feira da UÓR: ${name}. ${typeLabel}. Referência ${referenceCode}.`} width={1488} height={527} />
        : <figcaption><small>Feira da UÓR · Comprovativo de inscrição</small><strong>{name}</strong><span>{typeLabel} · {referenceCode}</span></figcaption>}
    </figure>
  );
}

export function FairTicketActions({ receipt }: { receipt: TicketFields & { id: number } }) {
  const [downloading, setDownloading] = useState(false);
  async function handleDownload() {
    setDownloading(true);
    try {
      const pdf = await api.submissions.boardingPassPdf(receipt.id);
      downloadBlobFile(pdf, receipt.referenceCode.toLowerCase() + "-comprovativo-inscricao.pdf");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível descarregar o PDF.");
    } finally {
      setDownloading(false);
    }
  }
  return <div className="feira-proof-actions" aria-label="Ações do comprovativo">
    <button type="button" className="feira-proof-button feira-proof-button--primary" onClick={() => void handleDownload()} disabled={downloading}>
      {downloading ? <Loader2 size={20} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download size={20} aria-hidden="true" />}
      {downloading ? "A preparar o PDF…" : "Descarregar PDF oficial"}
    </button>
    <ReceiptShare key={receipt.id} receipt={receipt} />
  </div>;
}

export function ReceiptShare({ receipt }: { receipt: TicketFields }) {
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState<File | null>(null);
  const [cardFailed, setCardFailed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    let active = true;
    if (open && !card) {
      setCardFailed(false);
      renderShareProof(getShareProofFields(receipt))
        .then((file) => { if (active) setCard(file); })
        .catch(() => { if (active) setCardFailed(true); });
    }
    return () => { active = false; };
  }, [open, card, receipt]);

  const shareData = card && makeProofShareData(card);
  const supportsFiles = Boolean(shareData && typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" && navigator.canShare(shareData));

  async function shareCard() {
    if (!shareData || !supportsFiles) return;
    setSharing(true);
    try {
      await navigator.share(shareData);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setManual(true);
    } finally {
      setSharing(false);
    }
  }

  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(registrationInviteMessage);
      toast.success("Mensagem copiada.");
    } catch {
      toast.error("Selecciona e copia a mensagem abaixo.");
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
          <DialogTitle>Partilhar o bilhete</DialogTitle>
          <DialogDescription>Envia a imagem do bilhete com um convite para os colegas se inscreverem.</DialogDescription>
        </DialogHeader>
        <div className="feira-proof-message">
          <span>Mensagem pronta</span>
          <p>{registrationInviteMessage}</p>
        </div>
        <div className="feira-proof-share-actions">
          {supportsFiles && !manual && (
            <button type="button" className="feira-proof-button feira-proof-button--whatsapp" disabled={sharing} onClick={() => void shareCard()}>
              <WhatsappLogo size={22} aria-hidden="true" /> Partilhar imagem e mensagem
            </button>
          )}
          {card && (
            <button type="button" className="feira-proof-button feira-proof-button--outline" onClick={() => downloadBlobFile(card, card.name)}>
              <ImageDown size={19} aria-hidden="true" /> Guardar imagem do bilhete
            </button>
          )}
          {card && (
            <button type="button" className="feira-proof-button feira-proof-button--outline" onClick={() => void copyCaption()}>
              Copiar mensagem
            </button>
          )}
        </div>
        {!card ? (
          <p className="feira-proof-share-hint" role="status">{cardFailed ? "Não foi possível gerar o bilhete. Fecha e volta a tentar." : "A preparar a imagem do bilhete."}</p>
        ) : supportsFiles && !manual ? (
          <p className="feira-proof-share-hint">Escolhe o WhatsApp no menu. Se não levar a legenda, usa «Copiar mensagem».</p>
        ) : (
          <p className="feira-proof-share-hint">Guarda o bilhete, copia a mensagem e anexa ambos no WhatsApp. Não será enviado só um link.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

