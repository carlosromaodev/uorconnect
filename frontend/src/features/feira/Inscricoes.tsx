import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { api, isAuthError, setToken, type StudentOwnedSubmissionListItem } from "@/lib/api";
import { redirectToStudentLogin } from "@/lib/auth-routing";

export default function Inscricoes() {
  const navigate = useNavigate();
  const [items, setItems] = useState<StudentOwnedSubmissionListItem[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const previous = document.title;
    document.title = "Minhas inscrições · UÓR Connect";
    setError(false);
    api.submissions.mine().then((data) => {
      if (active) setItems(data);
    }).catch((err) => {
      if (!active) return;
      if (isAuthError(err)) {
        setToken(null);
        redirectToStudentLogin(navigate, "/inscricoes", { replace: true });
      } else setError(true);
    });
    return () => { active = false; document.title = previous; };
  }, [navigate, retry]);

  return (
    <section className="feira-list">
      <Link to="/inscricao" className="feira-back"><ArrowLeft size={16} /> Inscrição na feira</Link>
      <h1>Minhas inscrições</h1>
      {error ? (
        <div role="alert">Não foi possível consultar as inscrições. <button className="underline" onClick={() => setRetry((n) => n + 1)}>Tentar novamente</button></div>
      ) : items === null ? (
        <p role="status">A consultar as inscrições…</p>
      ) : items.length === 0 ? (
        <p>Ainda não submeteste nenhuma candidatura. Quando o fizeres, o recibo e o estado da inscrição ficam aqui.</p>
      ) : (
        <div className="feira-options">
          {items.map((item) => (
            <Link key={item.id} className="feira-option" to={item.receiptPath}>
              <span><small>{item.typeLabel} · {item.referenceCode}</small><strong>{item.name}</strong><small>{item.statusLabel}</small></span>
              <ArrowRight size={20} aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
