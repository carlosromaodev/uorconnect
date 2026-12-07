import type { CSSProperties, PropsWithChildren, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Copy, Smartphone } from "lucide-react";
import QRCode from "qrcode";
import { toast } from "@/components/ui/sonner";
import "./nucleus.css";

export const nucleusName = "Núcleo de Engenharia Informática e Comunicações";

export function NucleusLogo({ light = false }: { light?: boolean }) {
  return <img className="nucleus-logo" src={light ? "/nucleo/logo-white.svg" : "/nucleo/logo.svg"} alt="UOR Connect" />;
}

export function NucleusQR({ value, label }: { value: string; label: string }) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: "M" });
  const size = modules.size + 8;
  const cells: string[] = [];
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      if (modules.get(y, x)) cells.push(`M${x + 4} ${y + 4}h1v1h-1z`);
    }
  }
  return (
    <svg className="nucleus-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="white" />
      <path d={cells.join("")} fill="#14171c" />
    </svg>
  );
}

export function NucleusHandoff({ url, admin = false, onContinue }: { url: string; admin?: boolean; onContinue: () => void }) {
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado.");
    } catch {
      toast.info("Seleciona o endereço para o copiar.");
    }
  };

  return (
    <div className="nucleus-handoff">
      <header><NucleusLogo /><span>{nucleusName}</span></header>
      <div className="nucleus-handoff-body">
        <div className="nucleus-flow-stack">
          <p className="nucleus-eyebrow">{admin ? "Consola administrativa" : "Candidaturas ao Núcleo"}</p>
          <h1>Continua no telemóvel</h1>
          <p className="nucleus-muted">Usa a câmara do telemóvel para ler o código QR e continuar.</p>
          <ol className="nucleus-instructions">
            <li>Abre a câmara do telemóvel</li><li>Aponta ao código QR</li><li>Toca no link que aparece</li>
          </ol>
          <button className="nucleus-secondary nucleus-desktop-continue" onClick={onContinue}>Continuar neste dispositivo <ArrowRight size={17} /></button>
        </div>
        <div className="nucleus-handoff-card">
          <div className="nucleus-code"><NucleusQR value={url} label="Código QR para abrir esta página no telemóvel" /><span aria-hidden="true" /></div>
          <p className="nucleus-muted"><Smartphone size={16} /> Abre o link no telemóvel</p>
          <input className="nucleus-input" aria-label="Endereço para o telemóvel" readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
          <button className="nucleus-secondary" onClick={() => void copyLink()}><Copy size={17} /> Copiar link</button>
        </div>
      </div>
    </div>
  );
}

export function NucleusLayout({
  children, title, step, accent, dark = false, wide = false, onBack, headerDetail, handoff,
}: PropsWithChildren<{
  title?: string;
  step?: 1 | 2 | 3;
  accent?: string;
  dark?: boolean;
  wide?: boolean;
  onBack?: () => void;
  headerDetail?: ReactNode;
  handoff?: ReactNode;
}>) {
  const steps = ["Identidade", "Área e perfil", "Validação"];
  return (
    <div className={`nucleus-shell${dark ? " nucleus-shell-dark" : ""}${handoff ? " nucleus-has-handoff" : ""}`} style={accent ? { "--nucleus-accent": accent } as CSSProperties : undefined}>
      {handoff}
      <div className={`nucleus-mobile${wide ? " nucleus-wide" : ""}`}>
        <header className="nucleus-header">
          {onBack && <button type="button" className="nucleus-icon-button" aria-label="Voltar" onClick={onBack}><ArrowLeft size={18} /></button>}
          <Link to="/" aria-label="Portal UOR Connect"><NucleusLogo light={dark} /></Link>
          {title && <span>{title}</span>}
          {headerDetail}
        </header>
        {step && <div className="nucleus-progress" aria-label={`Etapa ${step} de 3`}>
          <div>{steps.map((name, index) => <span key={name} data-reached={index < step} />)}</div>
          <p><b>{step} de 3</b> · {steps[step - 1]}</p>
        </div>}
        {children}
      </div>
    </div>
  );
}

export function NucleusLoader({ title, subtitle, branded = false }: { title: string; subtitle?: string; branded?: boolean }) {
  return (
    <div className="nucleus-loading nucleus-enter" role="status">
      {branded ? <i className="nucleus-waves"><NucleusLogo light /></i> : <span className="nucleus-spinner" />}
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
      <div className="nucleus-loading-bar" aria-hidden="true" />
    </div>
  );
}
