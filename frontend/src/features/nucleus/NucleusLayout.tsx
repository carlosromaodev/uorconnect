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

export function NucleusArrow() {
  return <span className="nucleus-action-icon"><ArrowRight size={17} /></span>;
}

export function NucleusQR({ value, label }: { value: string; label: string }) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: "H" });
  const size = modules.size + 8;
  const center = size / 2;
  const finderStart = modules.size - 7;
  const finders = [[4, 4], [finderStart + 4, 4], [4, finderStart + 4]];
  const cells: string[] = [];
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      const isFinder = (x < 7 && (y < 7 || y >= finderStart)) || (x >= finderStart && y < 7);
      if (!isFinder && modules.get(y, x)) {
        cells.push(`M${x + 4.09} ${y + 4.5}a.41 .41 0 1 0 .82 0a.41 .41 0 1 0 -.82 0Z`);
      }
    }
  }
  return (
    <svg className="nucleus-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <rect width={size} height={size} fill="white" />
      <path d={cells.join("")} fill="#14171c" />
      {finders.map(([x, y]) => <g key={`${x}-${y}`}>
        <rect x={x} y={y} width="7" height="7" rx="2" fill="#14171c" />
        <rect x={x + 1} y={y + 1} width="5" height="5" rx="1.3" fill="white" />
        <rect x={x + 2} y={y + 2} width="3" height="3" rx=".9" fill="#14171c" />
      </g>)}
      <circle cx={center} cy={center} r="3.9" fill="white" />
      <circle cx={center} cy={center + .4} r="1.65" stroke="#14171c" strokeWidth="1.05" fill="none" />
      <path d={`M${center - .5} ${center - 2.35}l1.35 -.31`} stroke="#f7862a" strokeWidth=".56" strokeLinecap="round" />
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
        <div className="nucleus-handoff-links">
          <div className="nucleus-handoff-card">
            <div className="nucleus-code"><NucleusQR value={url} label="Código QR para abrir esta página no telemóvel" /><span aria-hidden="true" /></div>
            <p className="nucleus-muted">Ou escreve no navegador do telemóvel</p>
            <input className="nucleus-input" aria-label="Endereço para o telemóvel" readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
          </div>
          <div className="nucleus-actions">
            <button className="nucleus-secondary" onClick={() => void copyLink()}><Copy size={17} /> Copiar link</button>
            <a className="nucleus-secondary" href={`sms:?body=${encodeURIComponent(url)}`}><Smartphone size={17} /> Enviar por SMS</a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function NucleusLayout({
  children, title, step, accent, dark = false, onBack, handoff,
}: PropsWithChildren<{
  title?: string;
  step?: 1 | 2 | 3;
  accent?: string;
  dark?: boolean;
  onBack?: () => void;
  handoff?: ReactNode;
}>) {
  const steps = ["Identidade", "Área e perfil", "Validação"];
  return (
    <div className={`nucleus-shell${dark ? " nucleus-shell-dark" : ""}${handoff ? " nucleus-has-handoff" : ""}`} style={accent ? { "--nucleus-accent": accent } as CSSProperties : undefined}>
      {handoff}
      <div className="nucleus-mobile">
        <header className="nucleus-header">
          {onBack && <button type="button" className="nucleus-icon-button" aria-label="Voltar" onClick={onBack}><ArrowLeft size={18} /></button>}
          <Link to="/" aria-label="Portal UOR Connect"><NucleusLogo light={dark} /></Link>
          {title && <span>{title}</span>}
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
