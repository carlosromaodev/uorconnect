import { useEffect, useState, type FormEvent } from "react";
import { Check, CircleAlert, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { NucleusHandoff, NucleusLayout } from "@/features/nucleus/NucleusLayout";
import { ApiError, api, getToken, setToken } from "@/lib/api";

function loginError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Número de estudante ou palavra-passe inválidos.";
    if (error.status === 403) return "Esta conta não tem permissões administrativas.";
    if (error.status >= 500) return "O serviço está temporariamente indisponível. Tenta novamente.";
  }
  if (error instanceof TypeError) return "Sem ligação ao servidor. Verifica a tua rede.";
  return error instanceof Error ? error.message : "Não foi possível iniciar sessão.";
}

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const [desktop, setDesktop] = useState(true);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [stage, setStage] = useState<"idle" | "authenticating" | "verified">("idle");

  useEffect(() => {
    if (getToken()) navigate("/admin", { replace: true });
  }, [navigate]);

  useEffect(() => {
    if (stage !== "verified") return;
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 800;
    const timer = window.setTimeout(() => navigate("/admin", { replace: true }), delay);
    return () => window.clearTimeout(timer);
  }, [navigate, stage]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stage !== "idle") return;
    if (identifier.length < 8 || !password) {
      setError(identifier.length < 8 ? "Indica um número de estudante de 8 a 12 dígitos." : "Indica a tua palavra-passe.");
      return;
    }
    setError("");
    setStage("authenticating");
    try {
      const result = await api.auth.login(identifier, password, "uorconnect");
      if (result.success && result.token) {
        setToken(result.token);
        await api.students.adminAccess().catch(error => {
          if (error instanceof ApiError && error.status === 403) {
            navigate("/admin", { replace: true });
          }
          throw error;
        });
        setStage("verified");
      } else {
        setError(result.error || "Credenciais inválidas.");
        setStage("idle");
      }
    } catch (error) {
      setError(loginError(error));
      setStage("idle");
    }
  }

  const screen = stage === "verified" ? "A05" : stage === "authenticating" ? "A04" : error ? "A03" : "A02";
  return <NucleusLayout screen={screen} title="Consola" handoff={desktop ? <NucleusHandoff admin
    url={new URL(window.location.pathname, window.location.origin).href} onContinue={() => setDesktop(false)} /> : undefined}>
    <section className="nucleus-auth nucleus-flow-stack nucleus-screen">
      <div className="nucleus-heading">
        <h1>Entrar na consola</h1>
        <p>Usa o número de estudante e a palavra-passe da Secretaria.</p>
      </div>
      <form className="nucleus-flow-stack nucleus-login-form" onSubmit={event => void submit(event)}>
        {error && <p role="alert" className="nucleus-message nucleus-shake"><CircleAlert aria-hidden="true" size={17} /> {error}</p>}
        <label htmlFor="admin-student-number" className="nucleus-field">Número de estudante
          <input id="admin-student-number" className="nucleus-input" type="text" inputMode="numeric" autoComplete="username"
            placeholder="Ex.: 20243454" maxLength={12} value={identifier} disabled={stage !== "idle"}
            onChange={event => { setIdentifier(event.target.value.replace(/\D/g, "")); setError(""); }} />
        </label>
        <div className="nucleus-field">
          <label htmlFor="admin-password">Palavra-passe</label>
          <span className="nucleus-password">
            <input id="admin-password" className="nucleus-input" type={visible ? "text" : "password"} autoComplete="current-password"
              placeholder="Palavra-passe académica" value={password} disabled={stage !== "idle"}
              onChange={event => { setPassword(event.target.value); setError(""); }} />
            <button type="button" aria-label={visible ? "Ocultar palavra-passe" : "Mostrar palavra-passe"} aria-pressed={visible}
              onClick={() => setVisible(current => !current)}>{visible ? <EyeOff size={20} /> : <Eye size={20} />}</button>
          </span>
        </div>
        <div className="nucleus-bottom">
          <button className="nucleus-button" type="submit" disabled={stage !== "idle"} aria-live="polite">
            {stage === "authenticating" ? <><span className="nucleus-spinner" /> A verificar</> :
              stage === "verified" ? <><Check size={19} /> Acesso confirmado</> :
              "Entrar"}
          </button>
          <p className="nucleus-security-note"><LockKeyhole size={13} /> Sessão cifrada · cada acesso fica registado</p>
        </div>
      </form>
    </section>
  </NucleusLayout>;
}
