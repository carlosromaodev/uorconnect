import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PropsWithChildren, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Clock3, Link2, Smartphone } from "lucide-react";
import QRCode from "qrcode";
import { toast } from "@/components/ui/sonner";
import { formatNucleusDay } from "./nucleus-format";
import { nucleusLogoPaths } from "./nucleus-logo-paths";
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

export function NucleusHandoff({ url, admin = false, expiresAt, onContinue }: {
  url: string; admin?: boolean; expiresAt?: string | null; onContinue: () => void;
}) {
  const address = new URL(url);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(address.hostname);
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado.");
    } catch {
      toast.info("Selecione o endereço para o copiar.");
    }
  };

  return (
    <div className="nucleus-handoff" data-nucleus-screen="W01">
      <header><NucleusLogo /><span>{nucleusName}</span></header>
      <div className="nucleus-handoff-body">
        <div className="nucleus-handoff-copy">
          <p>{admin ? "Consola administrativa" : "Convite · tomada de posse"}</p>
          <h1>Continue no telemóvel</h1>
          <p className="nucleus-muted">Esta página foi feita para o ecrã do telemóvel. Aponte a câmara ao código para continuar lá.</p>
          <ol className="nucleus-instructions">
            <li>Abra a câmara do telemóvel</li><li>Aponte ao código QR</li><li>Toque no link que aparece</li>
          </ol>
        </div>
        <div className="nucleus-handoff-links">
          <div className="nucleus-handoff-card">
            <div className="nucleus-code"><NucleusQR value={url} label="Código QR para abrir esta página no telemóvel" /><span aria-hidden="true" /></div>
            <p className="nucleus-muted">Ou escreva no navegador do telemóvel</p>
            <a className="nucleus-handoff-address" href={url} onClick={(event) => { event.preventDefault(); onContinue(); }}>
              {address.host}{address.pathname}
            </a>
          </div>
          <div className="nucleus-actions">
            <button className="nucleus-secondary" onClick={() => void copyLink()}><Link2 size={17} /> Copiar link</button>
            <a className="nucleus-secondary" href={`sms:?body=${encodeURIComponent(url)}`}><Smartphone size={17} /> Enviar por SMS</a>
          </div>
          {expiresAt && <p className="nucleus-handoff-expiry"><Clock3 size={14} /> Convite válido até {formatNucleusDay(expiresAt)}</p>}
          {local && <p className="nucleus-handoff-expiry">Endereço local deste computador</p>}
          <button className="nucleus-desktop-continue" onClick={onContinue}>Continuar neste dispositivo <ArrowRight size={15} /></button>
        </div>
      </div>
    </div>
  );
}

/** Match the browser bars (iOS status bar, Android toolbar) to the Núcleo background instead of the portal orange. */
function useNucleusThemeColor() {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const previous = meta.content;
    meta.content = "#f7f4ef";
    return () => { meta.content = previous; };
  }, []);
}

export function NucleusLayout({
  children, title, step, accent, screen, header = "standard", onBack, backDisabled = false, handoff, steps = ["Identidade", "Tomada de posse", "Aprovação"],
}: PropsWithChildren<{
  title?: ReactNode;
  step?: 1 | 2 | 3;
  accent?: string;
  screen: `A0${number}` | `B${number}` | `D${number}`;
  header?: "standard" | "centered" | "hidden";
  steps?: string[];
  onBack?: () => void;
  backDisabled?: boolean;
  handoff?: ReactNode;
}>) {
  useNucleusThemeColor();
  const mobile = useRef<HTMLDivElement>(null);
  const canHandoff = Boolean(handoff);
  const previousHandoff = useRef(canHandoff);
  useEffect(() => {
    if (previousHandoff.current && !canHandoff && window.matchMedia("(min-width: 960px)").matches) {
      const heading = mobile.current?.querySelector<HTMLElement>("h1");
      heading?.setAttribute("tabindex", "-1");
      heading?.focus({ preventScroll: true });
    }
    previousHandoff.current = canHandoff;
  }, [canHandoff]);
  return (
    <div className={`nucleus-shell${handoff ? " nucleus-has-handoff" : ""}`} style={accent ? { "--nucleus-accent": accent } as CSSProperties : undefined}>
      {handoff}
      <div className="nucleus-mobile" data-nucleus-screen={screen} ref={mobile}>
        {header !== "hidden" && <header className={`nucleus-header nucleus-header-${header}`}>
          <div className="nucleus-header-brand">
            {onBack && <button type="button" className="nucleus-icon-button" aria-label="Voltar" disabled={backDisabled} onClick={onBack}><ArrowLeft size={17} /></button>}
            <Link to="/" aria-label="Portal UOR Connect"><NucleusLogo /></Link>
          </div>
          {title && <span>{title}</span>}
        </header>}
        {step && <div className="nucleus-progress" aria-label={`Etapa ${step} de 3`}>
          <div>{steps.map((name, index) => <span key={name} data-reached={index < step} />)}</div>
          <p><b>{step} de 3</b> · {steps[step - 1]}</p>
        </div>}
        {children}
      </div>
    </div>
  );
}

export function NucleusAnimatedLogo() {
  return (
    <svg className="nucleus-intro-logo" viewBox="0 0 1839 933" role="img" aria-label="UOR Connect">
      {nucleusLogoPaths.map(path => <path key={path.part} className={`nucleus-intro-${path.part}`} d={path.d} fill={path.fill} fillRule="evenodd" />)}
    </svg>
  );
}

export function NucleusLoader({ title, subtitle, label, leaving = false }: { title: string; subtitle?: string; label?: string; leaving?: boolean }) {
  return (
    <div className={`nucleus-loading${label ? " nucleus-intro" : ""}${leaving ? " nucleus-leaving" : ""}`} role="status">
      <div className="nucleus-intro-body">
        {label ? <NucleusAnimatedLogo /> : <span className="nucleus-spinner" />}
        <div className="nucleus-intro-copy">
          {label && <p className="nucleus-eyebrow">{label}</p>}
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      <div className="nucleus-intro-footer">
        <div className="nucleus-loading-bar" aria-hidden="true" />
        {label && <p>{nucleusName}</p>}
      </div>
    </div>
  );
}

/** Drifting colour fields used behind the transition overlays and the greeting (B07/B08/B09 prototype). */
export function NucleusDrift({ className = "" }: { className?: string }) {
  return <span className={`nucleus-drift ${className}`} aria-hidden="true"><i /><i /><i /></span>;
}

/**
 * Circle wipe from the main action (prototype B07 → B08 and B09 → B10): a solid circle grows from the button,
 * a soft radial circle follows it, then the drifting fields and the overlay content fade in.
 */
export function NucleusWipe({ color, children, className = "" }: PropsWithChildren<{ color?: string; className?: string }>) {
  const [scale] = useState(() => Math.ceil(Math.hypot(window.innerWidth / 2, window.innerHeight) / 30) + 2);
  const style = { "--wipe-scale": scale, ...(color ? { "--wipe-color": color } : {}) } as CSSProperties;
  return createPortal(
    <div className={`nucleus-wipe${color ? " nucleus-wipe-area" : ""} ${className}`} style={style} aria-hidden="true">
      <span className="nucleus-wipe-flash" />
      <span className="nucleus-wipe-circle" />
      <NucleusDrift className="nucleus-wipe-drift" />
      <div className="nucleus-wipe-content">{children}</div>
    </div>,
    document.body,
  );
}

/** Centred logo that rises into the header position, as in the prototype greeting (B08). */
export function NucleusRisingLogo() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const layer = ref.current;
    const target = layer?.closest(".nucleus-shell")?.querySelector<HTMLElement>(".nucleus-header .nucleus-logo");
    if (!layer || !target) return;
    const rect = target.getBoundingClientRect();
    layer.style.setProperty("--rise", `${Math.round(rect.top + rect.height / 2 - window.innerHeight / 2)}px`);
  }, []);
  return <div className="nucleus-rise" ref={ref} aria-hidden="true"><NucleusLogo /></div>;
}
