import { Link, Outlet, useLocation } from "react-router-dom";
import { ClipboardList, Plus } from "lucide-react";
import "./feira.css";

export default function FeiraShell() {
  const { pathname } = useLocation();
  const list = pathname === "/minha-area";
  return (
    <div className="feira">
      <header className="feira-header">
        <Link to="/" aria-label="Início do UÓR Connect">
          <img src="/memorial/logo.svg" alt="UÓR Connect" />
        </Link>
        <Link className="feira-nav" to={list ? "/inscricao" : "/minha-area"}>
          {list ? <Plus size={16} /> : <ClipboardList size={16} />}
          {list ? "Nova inscrição" : "Minha área"}
        </Link>
      </header>
      <Outlet />
    </div>
  );
}
