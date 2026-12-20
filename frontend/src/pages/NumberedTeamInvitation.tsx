import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check, ChevronRight, CircleAlert, Clock3, Loader2, Lock, RefreshCw, Users } from "lucide-react";
import { StudentLoginForm } from "@/components/auth/StudentLoginForm";
import { Button } from "@/components/ui/button";
import { ApiError, api, getSessionStudent, getToken, type NumberedInvitationVacancies } from "@/lib/api";

type View = "loading" | "pending" | "expired" | "invalid" | "signIn" | "ready" | "error";
type Confirmation = { number: number; name: string; confirmed: true };

export default function NumberedTeamInvitation() {
  const { token = "" } = useParams();
  return <InvitationView key={token} token={token} />;
}

function InvitationView({ token }: { token: string }) {
  const [view, setView] = useState<View>("loading");
  const [vacancies, setVacancies] = useState<NumberedInvitationVacancies | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState<Confirmation | null>(null);
  const [message, setMessage] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const serial = useRef(0);
  const statusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.title;
    document.title = "Convite de equipa | UÓR Connect";
    const policy = document.createElement("meta");
    policy.name = "referrer";
    policy.content = "no-referrer";
    document.head.append(policy);
    return () => { document.title = previous; policy.remove(); };
  }, []);

  const refresh = useCallback(async (options: { afterLogin?: boolean; keepMessage?: boolean } = {}) => {
    const version = ++serial.current;
    setRefreshing(true);
    if (!options.keepMessage) setMessage("");
    try {
      const status = await api.submissions.getNumberedInvitationStatus(token);
      if (version !== serial.current) return;
      if (status.state !== "ACTIVE") {
        setVacancies(null);
        setChosen(null);
        setView(status.state === "PENDING" ? "pending" : "expired");
        return;
      }
      if (!options.afterLogin && !getToken()) { setView("signIn"); return; }
      const data = await api.submissions.getNumberedInvitationVacancies(token);
      if (version !== serial.current) return;
      setVacancies(data);
      setChosen((value) => data.slots.some((slot) => slot.number === value && slot.available) ? value : null);
      setView("ready");
    } catch (error) {
      if (version !== serial.current) return;
      const code = error instanceof ApiError ? error.status : 0;
      if (code === 401 || code === 403) {
        setView("signIn");
        if (code === 403) setMessage("Este convite exige uma sessão validada pela Secretaria da UÓR.");
      } else if (code === 404 || code === 400) setView("invalid");
      else if (code === 410) setView("expired");
      else setView("error");
    } finally {
      if (version === serial.current) setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
    return () => { serial.current++; };
  }, [refresh]);

  async function confirm() {
    if (chosen === null || claiming || !vacancies?.slots.some((slot) => slot.number === chosen && slot.available)) return;
    setClaiming(true);
    setMessage("");
    try {
      const result = await api.submissions.confirmNumberedInvitationSlot(token, chosen);
      setConfirmed(result);
      setChosen(null);
      await refresh();
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      if (status === 409) {
        setMessage("Esta vaga já não está disponível ou já confirmaste noutra. Atualizámos a lista.");
        setChosen(null);
        await refresh({ keepMessage: true });
      } else if (status === 401 || status === 403) {
        setMessage("Entra novamente com a conta da Secretaria para confirmar.");
        setView("signIn");
      } else if (status === 410) setView("expired");
      else setMessage("Não foi possível confirmar a vaga. Tenta novamente.");
    } finally {
      setClaiming(false);
      statusRef.current?.focus();
    }
  }

  const ownSlot = vacancies?.slots.find((slot) => slot.isYours);
  const displayedName = confirmed?.name || getSessionStudent()?.name;
  const hasFreeSlots = vacancies?.slots.some((slot) => slot.available);
  const simple = {
    loading: ["A abrir o convite", "Estamos a verificar o estado do link."],
    pending: ["Convite ainda não ativo", "O responsável ainda não submeteu o projeto. Guarda este link e volta depois da submissão."],
    expired: ["Convite expirado", "Este link já não aceita confirmações. Pede um novo convite ao responsável."],
    invalid: ["Convite não encontrado", "Confirma que recebeste o link completo ou pede ao responsável para o voltar a partilhar."],
    error: ["Não conseguimos abrir o convite", "Verifica a tua ligação e tenta novamente."],
  } as const;

  return (
    <div className="uor-page-bg min-h-[75dvh] py-8 sm:py-14">
      <div className="page-shell-narrow">
        <section className="surface-card mx-auto max-w-2xl p-5 sm:p-7" aria-labelledby="numbered-invite-title">
          <header className="mb-5">
            <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-[hsl(var(--secondary-foreground))]">
              {view === "pending" ? <Clock3 aria-hidden className="h-5 w-5" /> : view === "expired" || view === "invalid" ? <Lock aria-hidden className="h-5 w-5" /> : <Users aria-hidden className="h-5 w-5" />}
            </div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[hsl(var(--secondary-foreground))]">Convite de equipa · Feira da UÓR</p>
            <h1 id="numbered-invite-title" className="font-heading text-2xl font-bold sm:text-3xl">{view === "ready" ? "Participar no projeto" : view === "signIn" ? "Confirma com a Secretaria" : simple[view][0]}</h1>
          </header>
          <div ref={statusRef} tabIndex={-1} role="status" className="outline-none">
            {message && <p className="mb-4 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"><CircleAlert aria-hidden className="h-4 w-4 shrink-0" />{message}</p>}
          </div>
          {view === "loading" && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 aria-hidden className="h-4 w-4 animate-spin" />{simple.loading[1]}</p>}
          {(view === "pending" || view === "expired" || view === "invalid" || view === "error") && <>
            <p className="text-sm leading-relaxed text-muted-foreground">{simple[view][1]}</p>
            {(view === "pending" || view === "error") && <Button type="button" variant="outline" className="mt-4 h-11 rounded-xl" disabled={refreshing} onClick={() => void refresh()}><RefreshCw aria-hidden className="mr-2 h-4 w-4" />Verificar estado</Button>}
          </>}
          {view === "signIn" && <>
            <p className="mb-4 text-sm leading-relaxed text-muted-foreground">Entra com a tua conta da Secretaria da UÓR para veres e confirmares uma vaga.</p>
            <StudentLoginForm compact secretaryOnly standardAppearance submitLabel="Entrar pela Secretaria" onSuccess={() => void refresh({ afterLogin: true })} />
          </>}
          {view === "ready" && vacancies && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-muted/40 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Projeto</p>
                <p className="mt-1 break-words font-heading text-base font-bold">{vacancies.projectName}</p>
              </div>
              {vacancies.isResponsible ? <p className="rounded-xl border p-3 text-sm">Já estás incluído na equipa como responsável.</p>
                : ownSlot || confirmed ? <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950"><Check aria-hidden className="h-4 w-4 shrink-0" /><span><strong>Participação confirmada na vaga {ownSlot?.number ?? confirmed?.number}.</strong>{displayedName ? " O nome na equipa é " + displayedName + "." : ""}</span></p>
                : !hasFreeSlots ? <p className="rounded-xl border p-3 text-sm">Todas as vagas já estão ocupadas. Fala com o responsável se precisares de ajuda.</p>
                : <>
                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">Escolhe uma vaga livre</legend>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" aria-label="Vagas numeradas">
                      {vacancies.slots.map((slot) => (
                        <label key={slot.number} className={"grid min-h-12 min-w-0 place-items-center rounded-xl border px-1 py-2 text-center text-xs font-semibold " +
                          (!slot.available ? "border-border bg-muted/60 text-muted-foreground" : chosen === slot.number ?
                            "border-primary bg-primary/10 text-[hsl(var(--secondary-foreground))] ring-1 ring-primary" : "cursor-pointer border-border hover:border-primary/60") +
                          " focus-within:ring-2 focus-within:ring-primary"}>
                          <input type="radio" name="numbered-team-slot" className="sr-only" value={slot.number}
                            checked={chosen === slot.number} disabled={!slot.available || claiming}
                            onChange={() => setChosen(slot.number)} />
                          <span>Vaga {slot.number}</span><span className="mt-0.5 block text-[10px] font-normal">{slot.available ? "Livre" : "Ocupada"}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <p className="text-xs leading-relaxed text-muted-foreground">Só podes confirmar uma vaga neste projeto. O teu nome oficial passa a aparecer na equipa depois de confirmares.</p>
                  <Button type="button" className="h-11 w-full rounded-xl" disabled={chosen === null || claiming} onClick={confirm}>
                    {claiming ? <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" /> : <Check aria-hidden className="mr-2 h-4 w-4" />}
                    {chosen === null ? "Confirmar vaga" : "Confirmar vaga " + chosen}
                  </Button>
                </>}
              {(ownSlot || confirmed || vacancies.isResponsible) && <Button asChild variant="outline" className="h-11 rounded-xl"><Link to="/minha-area">Ir para a Minha Área<ChevronRight aria-hidden className="ml-2 h-4 w-4" /></Link></Button>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
