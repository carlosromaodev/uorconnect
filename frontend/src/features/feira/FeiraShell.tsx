import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { ClipboardList, Loader2, LogOut, Plus } from "lucide-react";
import { toast } from "@/components/ui/sonner";
import { api, getToken } from "@/lib/api";
import "./feira.css";

export default function FeiraShell() {
  const { pathname } = useLocation();
  const list = pathname === "/minha-area";
  const [endingSession, setEndingSession] = useState(false);
  const [logoutNeedsRetry, setLogoutNeedsRetry] = useState(false);

  const handleEndSession = async () => {
    if (endingSession) return;
    setEndingSession(true);
    try {
      await api.auth.logout();
      window.location.replace("/login");
    } catch {
      // O logout limpa o estado local mesmo se o servidor não responder.
      // Mantém a ação visível para que seja possível repetir o pedido.
      setLogoutNeedsRetry(true);
      toast.error("Não foi possível confirmar o fim da sessão. Tenta novamente.");
    } finally {
      setEndingSession(false);
    }
  };

  return (
    <div className="feira">
      <header className="feira-header flex-wrap sm:flex-nowrap">
        <Link to="/" aria-label="Início do UÓR Connect">
          <img src="/memorial/logo.svg" alt="UÓR Connect" />
        </Link>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <Link className="feira-nav" to={list ? "/inscricao" : "/minha-area"}>
            {list ? <Plus size={16} aria-hidden="true" /> : <ClipboardList size={16} aria-hidden="true" />}
            {list ? "Nova inscrição" : "Minha área"}
          </Link>
          {(getToken() || logoutNeedsRetry) && (
            <button
              type="button"
              className="feira-nav min-w-11 disabled:cursor-wait disabled:opacity-65"
              aria-label="Terminar sessão (Sair)"
              title="Terminar sessão"
              disabled={endingSession}
              onClick={() => void handleEndSession()}
            >
              {endingSession ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <LogOut size={16} aria-hidden="true" />}
              <span className="hidden sm:inline">{endingSession ? "A terminar…" : "Terminar sessão"}</span>
              <span className="sm:hidden">{endingSession ? "A sair…" : "Sair"}</span>
            </button>
          )}
        </div>
      </header>
      <Outlet />
    </div>
  );
}
