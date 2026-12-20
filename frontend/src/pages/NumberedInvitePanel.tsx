import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, ChevronRight, Clipboard, Link2, Loader2, Lock, Minus, Plus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type NumberedInviteDraft } from "@/lib/api";
import { MAX_ADDITIONAL_TEAM_MEMBERS } from "./submeter-team";

type Props = {
  theme?: "projeto" | "negocio" | "produto";
  draft: NumberedInviteDraft | null;
  recovering: boolean;
  recoveryError: string | null;
  namedCount: number;
  disabled?: boolean;
  savingChanges: boolean;
  saveError: string | null;
  onGenerate: (count: number) => Promise<void>;
  onCancel: () => Promise<void>;
  onRetry: () => void;
};

export function getNumberedInviteUrl(invitePath: string, origin: string) {
  if (!/^\/equipa\/vagas\/[A-Za-z0-9_-]+$/.test(invitePath)) return null;
  return new URL(invitePath, origin).href;
}

export function NumberedInvitePanel({ theme = "projeto", draft, recovering, recoveryError, namedCount, disabled, savingChanges, saveError, onGenerate, onCancel, onRetry }: Props) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState("1");
  const [working, setWorking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [now, setNow] = useState(Date.now);
  const countRef = useRef<HTMLInputElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousDraft = useRef(draft?.draftId);

  const remainingMs = draft ? Date.parse(draft.expiresAt) - now : 0;
  const expired = !!draft && (draft.state === "EXPIRED" || (draft.state === "PENDING" && remainingMs <= 0));
  const isReady = !!draft && !expired;
  const link = isReady ? getNumberedInviteUrl(draft.invitePath, window.location.origin) : null;
  const currentCount = Number(count);
  const validCount = /^[0-9]+$/.test(count) && Number.isInteger(currentCount)
    && currentCount >= 1 && currentCount <= MAX_ADDITIONAL_TEAM_MEMBERS;
  const minutesRemaining = Math.max(0, Math.ceil(remainingMs / 60_000));
  const hoursRemaining = Math.floor(minutesRemaining / 60);
  const exactExpiry = draft ? new Intl.DateTimeFormat("pt-AO", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Luanda",
  }).format(new Date(draft.expiresAt)) : "";

  useEffect(() => {
    if (!open || !draft || draft.state !== "PENDING") return;
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 15_000);
    return () => window.clearInterval(timer);
  }, [open, draft]);

  useEffect(() => {
    if (open && draft?.draftId && draft.draftId !== previousDraft.current) {
      headingRef.current?.focus();
    }
    previousDraft.current = draft?.draftId;
  }, [draft?.draftId, open]);

  function changeOpen(next: boolean) {
    if (!next && working) return;
    setOpen(next);
    if (next) {
      setNow(Date.now());
      setCopied(false);
      setMessage("");
      setConfirmingCancel(false);
    }
  }

  async function generate() {
    if (!validCount || working) return;
    setWorking(true);
    setMessage("");
    try { await onGenerate(currentCount); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível gerar o link."); }
    finally { setWorking(false); }
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setMessage("");
    } catch {
      linkRef.current?.focus();
      linkRef.current?.select();
      setMessage("Link selecionado. Usa a opção Copiar do teu dispositivo.");
    }
  }

  async function cancel() {
    setWorking(true);
    setMessage("");
    try {
      await onCancel();
      setConfirmingCancel(false);
      setOpen(false);
    } catch {
      setMessage("Não foi possível cancelar o link. Tenta novamente para evitar dois convites.");
    } finally { setWorking(false); }
  }

  return (
    <div className="feira-invite space-y-2">
      <Dialog.Root open={open} onOpenChange={changeOpen}>
        <Dialog.Trigger asChild>
          <button type="button" disabled={disabled || recovering}
            className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-left text-sm font-semibold text-[hsl(var(--secondary-foreground))] transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
          >
            {recovering ? <Loader2 aria-hidden className="h-4 w-4 shrink-0 animate-spin" /> :
              draft ? <Link2 aria-hidden className="h-4 w-4 shrink-0" /> : <Users aria-hidden className="h-4 w-4 shrink-0" />}
            <span className="flex-1">{recovering ? "A recuperar o convite…" : draft ?
              expired ? "Convite expirado · ver opções" : "Ver link de participação" :
              "Não sabes o nome de todos os colegas?"}</span>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0" />
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="feira-invite-overlay fixed inset-0 z-[70] bg-black/35 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
          <Dialog.Content
            data-feira-theme={theme}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              (draft || recoveryError ? headingRef.current : countRef.current)?.focus();
            }}
            onEscapeKeyDown={(event) => { if (working) event.preventDefault(); }}
            onInteractOutside={(event) => { if (working) event.preventDefault(); }}
            className="uor-numbered-invite-panel fixed inset-x-0 bottom-0 z-[71] max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-[24px] border border-border bg-card px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-5 data-[state=open]:duration-200 motion-reduce:animate-none sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[min(92vw,31rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[24px] sm:p-6 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=open]:zoom-in-95"
          >
            <span aria-hidden className="mx-auto mb-3 block h-1 w-9 rounded-full bg-border sm:hidden" />
            <Dialog.Close asChild>
              <button type="button" aria-label="Fechar painel de convite" disabled={working}
                className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <X aria-hidden className="h-5 w-5" />
              </button>
            </Dialog.Close>
            <div className="feira-invite-mark mb-3 grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-[hsl(var(--secondary-foreground))]">
              {draft ? <Link2 aria-hidden className="h-5 w-5" /> : <Users aria-hidden className="h-5 w-5" />}
            </div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <Dialog.Title ref={headingRef} tabIndex={-1} className="font-heading text-xl font-bold leading-tight outline-none">
                {draft ? "Link de participação" : "Adicionar por vagas"}
              </Dialog.Title>
              {draft && <span className="rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-xs font-semibold text-[hsl(var(--secondary-foreground))]">{expired ? "Expirado" : draft.state === "ACTIVE" ? "Ativo" : "Pré-submetido"}</span>}
            </div>
            <Dialog.Description className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {draft
                ? draft.vacancyCount + (draft.vacancyCount === 1 ? " vaga numerada para um colega." : " vagas numeradas para colegas.") + " Tu já estás incluído como responsável."
                : "Cada colega entra pela Secretaria e confirma uma vaga numerada."}
            </Dialog.Description>
            {recoveryError ? (
              <div className="mt-4 rounded-xl border p-3 text-sm">
                <p role="alert">{recoveryError}</p>
                <Button type="button" variant="outline" className="mt-2" onClick={onRetry}>Tentar recuperar</Button>
              </div>
            ) : expired ? (
              <div className="mt-4 space-y-3">
                <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Este link deixou de funcionar. Podes cancelar o rascunho e gerar outro convite, sem apagar os dados atuais do formulário.</p>
                <Button type="button" variant="outline" className="w-full rounded-xl" disabled={working} onClick={cancel}>Fechar convite expirado</Button>
              </div>
            ) : draft ? (
              <div className="mt-4 space-y-3">
                <input ref={linkRef} readOnly value={link ?? ""} aria-label="Link de participação"
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-11 w-full min-w-0 rounded-xl border border-border bg-muted/40 px-3 font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
                <Button type="button" className="h-11 w-full rounded-xl font-semibold" disabled={!link || working} onClick={copyLink}>
                  {copied ? <Check aria-hidden className="mr-2 h-4 w-4" /> : <Clipboard aria-hidden className="mr-2 h-4 w-4" />}
                  {copied ? "Copiado" : "Copiar link"}
                </Button>
                <span className="sr-only" role="status">{copied ? "Link copiado para a área de transferência." : ""}</span>
                {draft.state === "PENDING" && <>
                  <div className="flex gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50 p-3 text-sm leading-relaxed text-amber-950">
                    <Lock aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                    <p><strong>Ainda não aceita confirmações.</strong> O mesmo link fica ativo quando submeteres o projeto.</p>
                  </div>
                  <div className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
                    <p><strong className="text-foreground">24 h para submeter</strong> · restam {hoursRemaining} h {minutesRemaining % 60} min.</p>
                    <p>Expira em {exactExpiry} (Luanda).</p>
                    {savingChanges && <p role="status">A guardar alterações…</p>}
                    {saveError && <p role="alert" className="text-destructive">{saveError}</p>}
                  </div>
                  {confirmingCancel ? <div className="space-y-2 rounded-xl border p-3">
                    <p className="text-sm">O link enviado aos colegas deixa de funcionar. Os nomes já escritos no formulário mantêm-se.</p>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="destructive" disabled={working} onClick={cancel}>Cancelar link</Button>
                      <Button type="button" size="sm" variant="outline" disabled={working} onClick={() => setConfirmingCancel(false)}>Manter convite</Button>
                    </div>
                  </div> : <Button type="button" variant="ghost" className="h-11 w-full rounded-xl text-muted-foreground" disabled={working} onClick={() => setConfirmingCancel(true)}>Voltar a indicar nomes</Button>}
                </>}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <label htmlFor="numbered-invite-count" className="block text-sm font-semibold">Quantos colegas vais convidar?</label>
                <div className="flex items-center justify-between rounded-xl border border-border p-1">
                  <Button type="button" variant="ghost" size="icon" className="h-11 w-11 rounded-lg bg-muted" aria-label="Diminuir quantidade" disabled={working || currentCount <= 1} onClick={() => setCount(String(Math.max(1, currentCount - 1)))}>
                    <Minus aria-hidden className="h-4 w-4" />
                  </Button>
                  <input id="numbered-invite-count" ref={countRef} value={count} inputMode="numeric" maxLength={2}
                    onChange={(event) => setCount(event.currentTarget.value.replace(/\D/g, ""))}
                    aria-describedby="numbered-invite-limit"
                    className="h-11 min-w-0 flex-1 bg-transparent text-center text-xl font-semibold focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
                  <Button type="button" variant="ghost" size="icon" className="h-11 w-11 rounded-lg bg-muted" aria-label="Aumentar quantidade" disabled={working || currentCount >= MAX_ADDITIONAL_TEAM_MEMBERS} onClick={() => setCount(String(Math.min(MAX_ADDITIONAL_TEAM_MEMBERS, currentCount + 1)))}>
                    <Plus aria-hidden className="h-4 w-4" />
                  </Button>
                </div>
                <p id="numbered-invite-limit" className="text-xs text-muted-foreground">De 1 a {MAX_ADDITIONAL_TEAM_MEMBERS} colegas. Não te incluas nesta contagem.</p>
                {namedCount > 0 && <p className="rounded-xl bg-muted/70 p-2.5 text-xs text-muted-foreground">Neste modo será usada a lista de vagas. Os nomes que já escreveste ficam no formulário se voltares ao modo por nomes.</p>}
                <Button type="button" className="h-11 w-full rounded-xl font-semibold" disabled={!validCount || working} onClick={generate}>
                  {working ? <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" /> : <Link2 aria-hidden className="mr-2 h-4 w-4" />}
                  Gerar link de participação
                </Button>
              </div>
            )}
            {message && <p className="mt-2 text-sm text-destructive" role="status">{message}</p>}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {draft?.state === "PENDING" && !expired && <p role="status" className="text-xs font-medium text-muted-foreground">{draft.vacancyCount} {draft.vacancyCount === 1 ? "vaga" : "vagas"} · link ativa após submeter.</p>}
      {recoveryError && <p role="alert" className="text-xs text-destructive">{recoveryError}</p>}
    </div>
  );
}
