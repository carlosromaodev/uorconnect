import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import "./memorial.css";
import "./gallery-motion.css";
import type { Memorial, MemorialCount, MemorialPhoto, MemorialProject, MemorialSexSplit } from "./memorial-types";
import { coverOf, fmt, momentLabel, photosOf, share, sized, useMemorial, type PhotoSize } from "./memorial-data";

/*
 * Memorial of the 3rd edition, built screen by screen from "UOR Connect Memorial.dc.html"
 * (M01 to M10): same structure, measures, icons and motion, with the real data of the event.
 */

type Screen = "intro" | "home" | "deck" | "list" | "detail" | "numbers" | "awards" | "gallery";

function screenOf(pathname: string): Screen {
  if (pathname === "/" || pathname === "") return "intro";
  if (pathname.startsWith("/inicio")) return "home";
  if (pathname.startsWith("/projetos/todos")) return "list";
  if (/^\/projetos\/\d+/.test(pathname)) return "detail";
  if (pathname.startsWith("/projetos") || pathname.startsWith("/descobrir")) return "deck";
  if (pathname.startsWith("/numeros")) return "numbers";
  if (pathname.startsWith("/premios")) return "awards";
  if (pathname.startsWith("/galeria")) return "gallery";
  return "home";
}

const DARK: Screen[] = ["intro", "deck", "gallery"];
const ADMIN_HREF = "/admin/login";
/** Category colours of the design (course legend, bars, donut). */
const PALETTE = ["#2563eb", "#d97706", "#15803d", "#7c3aed", "#db2777", "#0891b2", "#a49d92"];
const INSTITUTION_COLORS = ["#D8784A", "#B9653F", "#a49d92", "#8a8f96"];
const colorAt = (index: number) => PALETTE[index % PALETTE.length]!;
const pad2 = (value: number) => String(value).padStart(2, "0");
const pct1 = (value: number) => `${(value * 100).toFixed(1).replace(".", ",")}%`;
const pct0 = (value: number) => `${Math.round(value * 100)}%`;

/* ---------- Icons, copied from the design ---------- */

type IconProps = { size?: number; color?: string; width?: number };
const svg = (paths: ReactNode, { size = 17, color = "currentColor", width = 1.8 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths}</svg>
);
const IconHome = (p: IconProps) => svg(<><path d="M4 11l8-6.5 8 6.5V20H4z" /><path d="M10 20v-5h4v5" /></>, p);
const IconGrid = (p: IconProps) => svg(<><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>, p);
const IconBars = (p: IconProps) => svg(<path d="M5 20V11M12 20V5M19 20v-6" />, p);
const IconTrophy = (p: IconProps) => svg(<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7" />, p);
const IconImage = (p: IconProps) => svg(<><rect x="3.5" y="5" width="17" height="14" rx="3" /><circle cx="9" cy="10" r="1.8" /><path d="M20.5 16l-5-5-8 8" /></>, p);
const IconLock = (p: IconProps) => svg(<><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>, { width: 2, ...p });
const IconArrowRight = (p: IconProps) => svg(<path d="M5 12h14M13 6l6 6-6 6" />, p);
const IconArrowLeft = (p: IconProps) => svg(<path d="M19 12H5M11 6l-6 6 6 6" />, p);
const IconChevronLeft = (p: IconProps) => svg(<path d="M15 6l-6 6 6 6" />, { width: 2, ...p });
const IconChevronRight = (p: IconProps) => svg(<path d="M9 6l6 6-6 6" />, { width: 2, ...p });
const IconClose = (p: IconProps) => svg(<path d="M6 6l12 12M18 6L6 18" />, p);
const IconHeart = (p: IconProps) => svg(<path d="M12 20s-7-4.3-8.8-8.6C1.8 8.1 4 4.5 7.4 4.5c2 0 3.4 1 4.6 2.7 1.2-1.7 2.6-2.7 4.6-2.7 3.4 0 5.6 3.6 4.2 6.9C19 15.7 12 20 12 20z" />, { width: 2, ...p });
const IconOpen = (p: IconProps) => svg(<path d="M7 17L17 7M9 7h8v8" />, { width: 2, ...p });
const IconFilter = (p: IconProps) => svg(<path d="M4 6h16M7 12h10M10 18h4" />, { width: 2, ...p });
const IconSearch = (p: IconProps) => svg(<><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" /></>, { width: 2, ...p });

/* ---------- App ---------- */

export default function MemorialApp() {
  const { pathname } = useLocation();
  const screen = screenOf(pathname);
  const query = useMemorial();
  const desktop = useDesktopMemorial();

  useEffect(() => {
    const previous = document.title;
    document.title = "Memorial · UOR Connect";
    return () => { document.title = previous; };
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  let body: ReactNode;
  if (query.isLoading) {
    body = <div className="m-loading" role="status" aria-label="A carregar o memorial"><img src="/memorial/logo-white.svg" alt="UÓR Connect" /></div>;
  } else if (query.isError || !query.data) {
    body = (
      <div className="m-error">
        <img src="/memorial/logo.svg" alt="UÓR Connect" style={{ height: 24, margin: "0 auto" }} />
        <p>Não foi possível abrir o memorial agora. Verifique a ligação e tente outra vez.</p>
        <Link className="m-enter" to="/inscricao"><span>Inscrição na feira</span><span><IconArrowRight color="#fff" /></span></Link>
        <button type="button" className="m-cta" onClick={() => query.refetch()}>Tentar outra vez</button>
      </div>
    );
  } else {
    const memorial = query.data;
    body = (
      <>
        {desktop && <DesktopHeader screen={screen} />}
        {screen === "intro" && (desktop ? <DesktopMemorialIntro memorial={memorial} /> : <IntroScreen memorial={memorial} />)}
        {screen === "home" && <HomeScreen memorial={memorial} />}
        {screen === "deck" && <DeckScreen memorial={memorial} desktop={desktop} />}
        {screen === "list" && <ListScreen memorial={memorial} />}
        {screen === "detail" && <DetailScreen memorial={memorial} />}
        {screen === "numbers" && <NumbersScreen memorial={memorial} />}
        {screen === "awards" && <AwardsScreen memorial={memorial} />}
        {screen === "gallery" && <GalleryScreen memorial={memorial} desktop={desktop} />}
        {!desktop && screen !== "intro" && screen !== "detail" ? <TabBar screen={screen} /> : null}
      </>
    );
  }

  const dark = !query.data || (DARK.includes(screen) && !(desktop && screen === "intro"));
  return <div className="memorial-shell" data-tone={dark ? "dark" : "light"} data-screen={screen}>{body}</div>;
}

/* ---------- Shared pieces ---------- */

function TabBar({ screen, desktop = false }: { screen: Screen; desktop?: boolean }) {
  const tabs = [
    { to: desktop ? "/" : "/inicio", label: "Início", Icon: IconHome, active: screen === "home" || screen === "intro" },
    { to: "/projetos", label: desktop ? "Projectos" : "Projetos", Icon: IconGrid, active: ["deck", "list", "detail"].includes(screen) },
    { to: "/numeros", label: "Números", Icon: IconBars, active: screen === "numbers" },
    { to: "/premios", label: "Prémios", Icon: IconTrophy, active: screen === "awards" },
    { to: "/galeria", label: "Galeria", Icon: IconImage, active: screen === "gallery" },
  ];
  return (
    <nav className={desktop ? "m-desk-tabs" : `m-tabbar${DARK.includes(screen) ? " is-dark" : ""}`} aria-label="Memorial">
      {tabs.map(({ to, label, Icon, active }) => (
        <Link key={to} to={to} aria-current={active ? "page" : undefined} aria-label={label}>
          <Icon color={desktop ? "currentColor" : active ? "#fff" : "#ffffffa6"} /><span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}

function Header({ dark = false }: { dark?: boolean }) {
  return (
    <header className="m-head">
      <Link to="/" aria-label="Abertura do memorial"><img src={dark ? "/memorial/logo-white.svg" : "/memorial/logo.svg"} alt="UÓR Connect" /></Link>
      {dark ? (
        <Link className="m-admin is-glass" to={ADMIN_HREF}><IconLock size={12} />Admin</Link>
      ) : (
        <span className="m-head-right">
          <span className="m-tag">MEMORIAL</span>
          <Link className="m-admin" to={ADMIN_HREF}><IconLock size={12} />Admin</Link>
        </span>
      )}
    </header>
  );
}

function Drift() {
  return <div className="m-drift" aria-hidden="true"><span /><span /></div>;
}

/** Cover of a project: an event photo when there is one, otherwise the initials over its colour. */
/** Brand gradients of the design for projects without a photo. */
const COVER_GRADIENTS = [
  "linear-gradient(150deg,#E8935A 0%,#B85E36 55%,#5B3426 100%)",
  "linear-gradient(150deg,#D8784A 0%,#8F4A2B 60%,#2E2320 100%)",
  "linear-gradient(150deg,#F2B88C 0%,#C96A3D 50%,#6B3A28 100%)",
];

/**
 * Cover of a project: its event photo or team cover when there is one; otherwise the design's
 * brand cover (gradient, slow rings, dot grid, large initials and, on big covers, logo and area · course).
 */
function Cover({ project, memorial, style, initialsSize, size = "small", eager = false, brand = "compact", brandTop = 62 }: {
  project: MemorialProject; memorial: Memorial; style?: CSSProperties; initialsSize?: number; size?: PhotoSize; eager?: boolean;
  brand?: "full" | "compact"; brandTop?: number;
}) {
  const [failed, setFailed] = useState(false);
  const cover = coverOf(project, memorial);
  const src = cover ? sized(cover, size) : null;
  const showBrand = !src || failed;
  return (
    <div className={`m-cover${showBrand ? ` is-brand is-${brand}` : ""}`} style={{ "--cg": COVER_GRADIENTS[project.id % COVER_GRADIENTS.length], ...style } as CSSProperties}>
      {showBrand ? (
        <>
          <span className="m-cov-ring" aria-hidden="true" />
          <span className="m-cov-pulse" aria-hidden="true" />
          <span className="m-cov-glow" aria-hidden="true" />
          <span className="m-cov-dots" aria-hidden="true" />
          <span className="m-cov-ini" aria-hidden="true" style={{ fontSize: initialsSize ?? 64, top: brand === "full" ? brandTop : undefined }}>{initials(project.name)}</span>
          {brand === "full" ? (
            <>
              <img className="m-cov-logo" src="/memorial/logo-white.svg" alt="" style={{ top: brandTop > 62 ? 60 : 18 }} />
              <span className="m-cov-label" style={{ top: brandTop > 62 ? brandTop + 40 : brandTop + (initialsSize ?? 170) * 0.68 }}><i />{project.area}{project.course ? ` · ${project.course}` : ""}</span>
            </>
          ) : null}
        </>
      ) : (
        <img className="m-img" src={src} alt="" decoding="async" loading={eager ? "eager" : "lazy"} draggable={false} onError={() => setFailed(true)} />
      )}
    </div>
  );
}

/** Projects with a photo first (keeping their vote order), then the rest by votes. */
function withPhotosFirst(projects: MemorialProject[], memorial: Memorial) {
  const withPhoto = projects.filter((project) => coverOf(project, memorial));
  return [...withPhoto, ...projects.filter((project) => !coverOf(project, memorial))];
}

function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((word) => word.length > 2 || /^\p{Lu}/u.test(word));
  return (words.length > 1 ? words.slice(0, 2).map((word) => word[0]) : [name.slice(0, 2)]).join("").toLocaleUpperCase("pt");
}

/** Horizontal drag, as in the design: `dx` while dragging, a step past the threshold, a tap under 6px. */
function useDrag({ onPrev, onNext, onTap, threshold = 70 }: { onPrev: () => void; onNext: () => void; onTap?: () => void; threshold?: number }) {
  const start = useRef<number | null>(null);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const end = () => {
    if (start.current === null) return;
    start.current = null;
    if (dx < -threshold) onNext(); else if (dx > threshold) onPrev(); else if (Math.abs(dx) < 6) onTap?.();
    setDragging(false); setDx(0);
  };
  return {
    dx, dragging,
    handlers: {
      onPointerDown: (event: ReactPointerEvent) => { start.current = event.clientX; setDragging(true); setDx(0); },
      onPointerMove: (event: ReactPointerEvent) => { if (start.current !== null) setDx(event.clientX - start.current); },
      onPointerUp: end,
      onPointerLeave: end,
      onPointerCancel: () => { start.current = null; setDragging(false); setDx(0); },
    },
  };
}

function useKeys(handlers: Record<string, () => void>, enabled = true) {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    if (!enabled) return;
    const handle = (event: KeyboardEvent) => ref.current[event.key]?.();
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [enabled]);
}

// The viewer, project and filter overlays share the same keyboard behaviour.
function useDialogFocus(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog || !window.matchMedia(DESKTOP_QUERY).matches) return;
    const trigger = document.activeElement;
    const controls = () => dialog.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input");
    (dialog.querySelector("input") ?? controls()[0])?.focus({ preventScroll: true });
    const loop = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = controls();
      const first = items[0], last = items[items.length - 1];
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    dialog.addEventListener("keydown", loop);
    return () => {
      dialog.removeEventListener("keydown", loop);
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, [open]);
  return ref;
}

/* ---------- M01 Intro ---------- */

const DESKTOP_QUERY = "(min-width: 1024px)";
const INTRO_WALL = ["f04", "f02", "f07", "f08", "f23", "f19", "f09", "f13", "f21", "f27", "f29", "f16", "f20", "f05", "f24", "f18", "f06", "f03"];

// Use the same archive and registration links on both covers. Only mount
// the visible cover so phones don't fetch the large desktop photographs.
function useDesktopMemorial() {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(DESKTOP_QUERY);
    const check = () => setDesktop(query.matches);
    check();
    query.addEventListener("change", check);
    return () => query.removeEventListener("change", check);
  }, []);
  return desktop;
}

function DesktopHeader({ screen }: { screen: Screen }) {
  const dark = screen === "deck" || screen === "gallery";
  return (
    <header className="m-desk-nav">
      <Link to="/" aria-label="Início do Memorial"><img src={dark ? "/memorial/logo-white.svg" : "/memorial/logo.svg"} alt="UÓR Connect" /></Link>
      <TabBar screen={screen} desktop />
      <div className="m-desk-access">
        {screen !== "intro" && <Link to={ADMIN_HREF} aria-label="Entrar na administração" title="Entrar na administração"><IconLock /></Link>}
        <Link to="/minha-area">Minha área</Link>
        <Link className="m-desk-action" to="/inscricao">Inscrição na feira <IconArrowRight /></Link>
      </div>
    </header>
  );
}

function MemorialAlbum({ memorial }: { memorial: Memorial }) {
  const [selection, setSelected] = useState<number | null>(null);
  const selected = selection ?? 0;
  const selectedLink = useRef<HTMLAnchorElement>(null);
  const focusAfterExpand = useRef(false);
  useEffect(() => {
    if (focusAfterExpand.current) selectedLink.current?.focus({ preventScroll: true });
    focusAfterExpand.current = false;
  }, [selected]);
  const show = (index: number) => {
    focusAfterExpand.current = true;
    setSelected(index);
  };
  const photos = ["f20", "f14", "f26"].map(key => memorial.photos.find(photo => photo.key === key))
    .filter((photo): photo is MemorialPhoto => Boolean(photo));
  if (!photos.length) return null;

  return (
    <div className="m-desk-album" data-interacted={selection !== null} role="group" aria-label="Momentos da feira"
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        show((selected + (event.key === "ArrowRight" ? 1 : -1) + photos.length) % photos.length);
      }}>
      {photos.map((photo, index) => (
        <div key={photo.key} className="m-desk-print" data-open={index === selected}>
          <img src={sized(photo.url, "large")} alt="" draggable={false} />
          {index === selected ? (
            <Link ref={selectedLink} to={`/galeria?foto=${photo.key}`} aria-label={`Abrir galeria · ${photo.caption}`}>
              <span><small>{momentLabel(photo.moment)}</small>{photo.caption}</span><i><IconOpen size={22} /></i>
            </Link>
          ) : (
            <button type="button" aria-label={`Mostrar fotografia · ${photo.caption}`} onClick={() => show(index)}>
              <span>{momentLabel(photo.moment)}</span><i>{index > selected ? <IconChevronLeft size={18} /> : <IconChevronRight size={18} />}</i>
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function DesktopMemorialIntro({ memorial }: { memorial: Memorial }) {
  const { totals, event } = memorial;
  const { data: config, isError } = useQuery({
    queryKey: ["memorial-registration"],
    queryFn: () => api.submissions.config(),
    staleTime: 30_000,
    retry: false,
  });
  const free = !isError && config?.isOpen && config.paymentRequired === false;
  const closed = !isError && config?.isOpen === false;
  const registration = free ? "Inscrição gratuita" : closed ? "Ver detalhes" : "Inscrição na feira";
  const dates = event.days.map(({ date }) => new Date(date));
  const dateLabel = dates.map((date, i) => date.toLocaleDateString("pt-PT", {
    timeZone: "UTC", day: "numeric",
    ...(i === dates.length - 1 && { month: "long", year: "numeric" }),
  })).join(" e ");
  const teams = memorial.projects.filter(project => project.photos.length && !project.photos.includes("f20")).slice(0, 4);
  return (
    <div className="m-desk-home">
      <section aria-labelledby="m-desk-title" className="m-desk-hero">
        <div className="m-desk-story">
          <p className="m-desk-eyebrow">{event.edition} <i /> {dateLabel}</p>
          <h1 id="m-desk-title">Memorial<span>.</span></h1>
          <p className="m-desk-lead">Revisita os projectos, as equipas e os momentos dos dois dias de feira na {memorial.event.venue}.</p>
          <div className="m-desk-hero-actions">
            <Link className="m-desk-action" to="/inicio">Abrir memorial <i><IconArrowRight size={20} /></i></Link>
            <Link className="m-desk-action is-light" to="/inscricao">{registration} <i><IconArrowRight size={20} /></i></Link>
          </div>
          <dl className="m-desk-stats" aria-label="A edição em números">
            <div><dt>{fmt(totals.projects)}</dt><dd>projectos</dd></div>
            <div><dt>{fmt(totals.votes)}</dt><dd>votos</dd></div>
            <div><dt>{fmt(totals.voters)}</dt><dd>estudantes</dd></div>
          </dl>
        </div>
        <MemorialAlbum memorial={memorial} />
      </section>
      <section className="m-desk-teams" aria-labelledby="m-desk-teams-title">
        <div className="m-desk-heading">
          <h2 id="m-desk-teams-title">Equipas em foco</h2>
          <Link to="/projetos/todos">Ver todos os projectos <IconArrowRight /></Link>
        </div>
        <div className="m-desk-grid">
          {teams.map(project => (
            <Link key={project.id} to={`/projetos/${project.id}`}>
              <Cover project={project} memorial={memorial} />
              <span>{project.name}</span><IconOpen size={21} />
            </Link>
          ))}
        </div>
      </section>
      <aside className="m-desk-join">
        <div><h2>Inscrição na nova feira</h2><p>{closed ? "As candidaturas estão encerradas." : "Apresenta o teu projecto, negócio ou produto."}</p></div>
        <Link className="m-desk-action" to="/inscricao">{registration} <i><IconArrowRight size={20} /></i></Link>
      </aside>
      <footer className="m-desk-footer">
        <span>Memorial · UÓR Connect</span>
        <Link to={ADMIN_HREF}><IconLock size={14} />Entrar na administração</Link>
      </footer>
    </div>
  );
}

function IntroScreen({ memorial }: { memorial: Memorial }) {
  const wall = useMemo(() => {
    const byKey = new Map(memorial.photos.map((photo) => [photo.key, photo]));
    const list = INTRO_WALL.map((key) => byKey.get(key)).filter((photo): photo is MemorialPhoto => Boolean(photo));
    return [...list, ...list, ...list].slice(0, 60);
  }, [memorial.photos]);
  const up = (delay: number) => ({ animation: `mUp .6s ${delay}s cubic-bezier(.2,.7,.2,1) both` });

  return (
    <section className="m-intro">
      <div className="m-intro-wall" aria-hidden="true">
        <div className="m-intro-grid">
          {wall.map((photo, index) => <div key={`${photo.key}-${index}`}><img className="m-img" src={sized(photo.url)} alt="" loading={index < 9 ? "eager" : "lazy"} fetchPriority={index < 4 ? "high" : "auto"} decoding="async" /></div>)}
        </div>
      </div>
      <div className="m-intro-body">
        <img src="/memorial/logo-white.svg" alt="UÓR Connect" />
        <div className="m-intro-copy">
          <span className="m-eyebrow" style={up(0.3)}>Memorial · Dia 1 e Dia 2</span>
          <h1 style={up(0.45)}>{memorial.event.title}</h1>
          <p style={up(0.6)}>Projetos, equipas, votos e momentos, guardados para quem esteve e para quem chega.</p>
          <div className="m-intro-stats" style={up(0.75)}>
            <div><b>{fmt(memorial.totals.projects)}</b><span>projetos</span></div>
            <div><b>{fmt(memorial.totals.votes)}</b><span>votos</span></div>
            <div><b>{fmt(memorial.totals.voters)}</b><span>estudantes</span></div>
          </div>
          <Link to="/inicio" className="m-enter" style={up(0.9)}>
            <span>Abrir memorial</span><span><IconArrowRight size={18} color="#fff" width={1.9} /></span>
          </Link>
          <Link to="/inscricao" className="m-enter m-enter-fair" style={up(0.97)}>
            <span>Inscrição<small>Nova feira</small></span><span aria-hidden="true"><IconArrowRight size={18} color="#fff" width={1.9} /></span>
          </Link>
          <div className="m-intro-area-links" style={up(1)}>
            <Link to="/minha-area" className="m-intro-admin"><IconGrid size={14} />Minha área</Link>
            <Link to={ADMIN_HREF} className="m-intro-admin"><IconLock size={14} />Entrar na administração</Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- M02 Home ---------- */

const STORY = [{ key: "f04", delay: 4 }, { key: "f23", delay: 0 }, { key: "f19", delay: -4 }, { key: "f09", delay: -8 }];

function HomeScreen({ memorial }: { memorial: Memorial }) {
  const byKey = new Map(memorial.photos.map((photo) => [photo.key, photo]));
  const top = memorial.projects.slice(0, 6);

  return (
    <>
      <Drift />
      <div className="m-page">
        <Header />
        <div className="m-title" style={{ animationDelay: ".05s" }}>
          <small>Obrigado a quem participou.</small>
          <h1>Reviva o evento</h1>
        </div>

        <Link to="/galeria" className="m-story" aria-label="Abrir a galeria do evento">
          {STORY.map(({ key, delay }) => {
            const photo = byKey.get(key);
            return photo ? <img key={key} className="m-img" src={sized(photo.url, "large")} alt="" fetchPriority={key === "f04" ? "high" : "auto"} style={{ animation: `mXfade 16s ${delay}s linear infinite, mKen 8s ease-in-out infinite alternate` }} /> : null;
          })}
          <span className="m-story-bars" aria-hidden="true">
            {STORY.map(({ key, delay }) => <span key={key}><span style={{ animation: `mBar 16s ${delay}s linear infinite` }} /></span>)}
          </span>
          <span className="m-story-caption">
            <span><b>Galeria do evento</b><small>Momentos do dia 1 e do dia 2</small></span>
            <span><IconImage size={16} color="#fff" /></span>
          </span>
        </Link>

        <div className="m-row-head" style={{ animation: "mUp .6s .16s cubic-bezier(.2,.7,.2,1) both" }}>
          <h2>Mais votados</h2><Link to="/projetos/todos">Ver todos</Link>
        </div>
        <div className="m-rail" style={{ animation: "mUp .6s .2s cubic-bezier(.2,.7,.2,1) both" }}>
          {top.map((project) => (
            <Link key={project.id} to={`/projetos/${project.id}`} className="m-topcard">
              <div><Cover project={project} memorial={memorial} initialsSize={96} /><span className="m-rankpill">#{project.rank}</span></div>
              <div>
                <b>{project.name}</b>
                <span className="m-votes"><IconHeart size={13} color="#F7862A" />{fmt(project.votes)} votos</span>
              </div>
            </Link>
          ))}
        </div>

        <div className="m-kpis" style={{ animation: "mUp .6s .26s cubic-bezier(.2,.7,.2,1) both" }}>
          <div className="m-kpi is-accent"><b>{fmt(memorial.totals.votes)}</b><span>votos da comunidade</span></div>
          <div className="m-kpi"><b>{fmt(memorial.totals.voterCourses)}</b><span>cursos representados</span></div>
        </div>
      </div>
    </>
  );
}

/* ---------- M03 Deck ---------- */

function DeckScreen({ memorial, desktop }: { memorial: Memorial; desktop: boolean }) {
  const projects = withPhotosFirst(memorial.projects, memorial).slice(0, 10);
  const n = projects.length;
  const [pc, setPc] = useState(0);
  const [open, setOpen] = useState(false);
  const overlayRef = useDialogFocus(open);
  const deckRef = useRef<HTMLDivElement>(null);
  const [clip, setClip] = useState("inset(40% 10% 30% 10% round 30px)");
  const step = (delta: number) => setPc((value) => (value + delta + n) % n);
  const openOverlay = () => {
    const rect = deckRef.current?.getBoundingClientRect();
    if (rect) setClip(`inset(${rect.top}px ${window.innerWidth - rect.right}px ${window.innerHeight - rect.bottom}px ${rect.left}px round 30px)`);
    requestAnimationFrame(() => setOpen(true));
  };
  const drag = useDrag({ onPrev: () => step(-1), onNext: () => step(1), onTap: openOverlay });
  useKeys({ ArrowLeft: () => step(-1), ArrowRight: () => step(1), Escape: () => setOpen(false), ...(!desktop && { Enter: openOverlay }) });
  const max = projects[0]?.votes || 1;
  const pr = Math.min(Math.abs(drag.dx) / 160, 1);
  const current = projects[pc];
  if (!current) return null;

  return (
    <section className="m-deck-page">
      <div className="m-deck-bg" aria-hidden="true">
        {projects.map((project, index) => {
          const src = coverOf(project, memorial);
          return src ? <img key={project.id} src={sized(src)} alt="" loading={Math.abs(index - pc) <= 1 ? "eager" : "lazy"} style={{ opacity: index === pc ? 0.85 : 0 }} /> : null;
        })}
      </div>
      <div className="m-deck-inner">
        <Header dark />
        <div className="m-counter-row">
          <div><span>PROJETOS DO EVENTO</span><h1>{desktop ? "Projectos em foco" : "Deslize para conhecer"}</h1></div>
          <Counter index={pc} total={n} />
        </div>

        <div ref={deckRef} className="m-deck" {...drag.handlers} role="group" aria-roledescription="carrossel" aria-label={`${current.name}, ${pc + 1} de ${n}`}>
          {desktop && <button type="button" className="m-expand" aria-label={`Abrir ${current.name}`} aria-haspopup="dialog"
            onPointerDown={(event) => event.stopPropagation()} onClick={openOverlay}><IconOpen size={21} /></button>}
          {projects.map((project, i) => {
            const k = (i - pc + n) % n;
            let tf = "translateY(-56px) scale(.76)"; let op = 0; let z = 1; let fl = "none"; let is = 1.12; let ix = "0px"; let ty = "30px"; let to = 0;
            if (k === 0) { tf = `translateX(${drag.dx}px) rotate(${drag.dx / 14}deg)`; op = 1; z = 10; is = 1; ix = `${-drag.dx * 0.08}px`; ty = "0px"; to = 1; }
            else if (k === 1) { tf = `translateY(${-22 + 22 * pr}px) scale(${0.92 + 0.08 * pr})`; op = 1; z = 9; fl = `brightness(${0.6 + 0.4 * pr})`; }
            else if (k === 2) { tf = "translateY(-42px) scale(.84)"; op = 1; z = 8; fl = "brightness(.45)"; }
            else if (k === n - 1) { tf = "translateX(-140%) translateY(40px) rotate(-24deg)"; z = 11; op = 0; }
            const tr = k === 0 && drag.dragging ? "none" : "transform .8s cubic-bezier(.2,.85,.2,1),opacity .6s,filter .7s";
            return (
              <article key={project.id} className="m-deck-card" aria-hidden={k !== 0} style={{ transform: tf, opacity: op, zIndex: z, filter: fl, transition: tr }}>
                <Cover project={project} memorial={memorial} initialsSize={170} brand="full" size="large" eager={(i - pc + n) % n < 3} style={{ transform: `scale(${is}) translateX(${ix})`, transition: "transform 1.4s cubic-bezier(.2,.8,.2,1)" }} />
                <span className="m-pills"><span>#{project.rank}</span><span>{project.typeLabel}</span></span>
                <div className="m-deck-copy" style={{ transform: `translateY(${ty})`, opacity: to }}>
                  <h2>{project.name}</h2>
                  <p>{project.summary}</p>
                  <span className="m-meter"><span><span style={{ width: k === 0 ? `${Math.round((project.votes / max) * 100)}%` : "0%" }} /></span>{fmt(project.votes)} votos</span>
                  <span className="m-hint"><IconOpen size={13} color="#ffffffa6" />{desktop ? "Clique para abrir · use as setas para mudar" : "Toque para abrir · deslize para mudar"}</span>
                </div>
              </article>
            );
          })}
        </div>

        <div className="m-deck-nav">
          <button type="button" className="m-round is-glass" onClick={() => step(-1)} aria-label="Projeto anterior"><IconChevronLeft size={18} color="#fff" /></button>
          <div className="m-dots">
            {projects.map((project, i) => <button key={project.id} type="button" aria-label={`Ir para ${project.name}`} onClick={() => setPc(i)} style={{ width: i === pc ? 28 : 6, background: i === pc ? "#fff" : "#ffffff4d" }} />)}
          </div>
          <button type="button" className="m-round is-solid" onClick={() => step(1)} aria-label="Próximo projeto"><IconChevronRight size={18} color="#14171c" /></button>
        </div>
        <Link to="/projetos/todos" className="m-hint" style={{ justifyContent: "center", color: "#ffffffb3" }}>Ver todos os {fmt(memorial.totals.projects)} projetos</Link>
      </div>

      <div ref={overlayRef} className="m-overlay" aria-hidden={!open} role="dialog" aria-modal={open} aria-label={current.name}
        style={{ pointerEvents: open ? "auto" : "none", clipPath: open ? "inset(0px 0px 0px 0px round 0px)" : clip, opacity: open ? 1 : 0, transition: `clip-path .9s cubic-bezier(.7,0,.2,1), opacity 0s ${open ? "0s" : ".9s"}` }}>
        <div className="m-overlay-inner">
          <div className="m-overlay-photo">
            <Cover project={current} memorial={memorial} initialsSize={220} brand="full" brandTop={110} size="large" style={{ transform: `scale(${open ? 1 : 1.2})`, transition: "transform 1.6s cubic-bezier(.16,1,.3,1)" }} />
          </div>
          <button type="button" className="m-overlay-close" onClick={() => setOpen(false)} aria-label="Fechar" style={{ opacity: open ? 1 : 0 }}><IconClose size={18} color="#fff" width={2} /></button>
          <div className="m-overlay-body">
            {[
              <span key="p" className="m-pills"><span>#{current.rank}</span><span>{current.typeLabel}</span><span>{current.area}</span></span>,
              <h2 key="h">{current.name}</h2>,
              <p key="s">{current.summary}</p>,
              <div key="k" className="m-overlay-kpis"><div><b>{fmt(current.votes)}</b><span>votos</span></div><div><b>{pct1(current.voteShare)}</b><span>do total</span></div></div>,
              <div key="b" className="m-overlay-bar">
                <span><span>{current.course ?? "Curso não indicado"}</span><span>UOR</span></span>
                <span><span style={{ width: open ? `${Math.round((current.votes / max) * 100)}%` : "0%" }} /></span>
              </div>,
            ].map((node, index) => (
              <div key={index} style={{ transform: `translateY(${open ? 0 : 40}px)`, opacity: open ? 1 : 0, transition: "transform .7s cubic-bezier(.2,.8,.2,1), opacity .6s", transitionDelay: `${0.35 + index * 0.08}s` }}>{node}</div>
            ))}
            <div className="m-overlay-actions" style={{ opacity: open ? 1 : 0, transition: "opacity .5s .74s" }}>
              <button type="button" className="m-white-btn" onClick={() => step(1)}>Próximo projeto<IconArrowRight color="#14171c" width={2} /></button>
              <Link to={`/projetos/${current.id}`} className="m-ghost-btn">Ver ficha completa</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Counter({ index, total }: { index: number; total: number }) {
  return (
    <span className="m-counter" aria-hidden="true">
      <span><span style={{ transform: `translateY(${-index * 30}px)` }}>{Array.from({ length: total }, (_, i) => <span key={i}>{pad2(i + 1)}</span>)}</span></span>
      <small>/{pad2(total)}</small>
    </span>
  );
}

/* ---------- M04 List and filters ---------- */

type Filters = { term: string; types: string[]; courses: string[]; areas: string[]; podium: boolean };
const NO_FILTERS: Filters = { term: "", types: [], courses: [], areas: [], podium: false };

function ListScreen({ memorial }: { memorial: Memorial }) {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sheet, setSheet] = useState(false);
  const sheetRef = useDialogFocus(sheet);
  useKeys({ Escape: () => setSheet(false) }, sheet);
  const options = useMemo(() => {
    const count = (values: string[]) => [...values.reduce((map, value) => map.set(value, (map.get(value) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([value]) => value);
    return {
      types: count(memorial.projects.map((project) => project.typeLabel)),
      courses: count(memorial.projects.map((project) => project.course ?? "Curso não indicado")),
      areas: count(memorial.projects.map((project) => project.area)),
    };
  }, [memorial.projects]);
  const leader = memorial.projects[0]?.votes || 1;

  const list = withPhotosFirst(memorial.projects, memorial).filter((project) => {
    if (filters.term) {
      const text = normalize(`${project.name} ${project.area} ${project.members.map((member) => member.name).join(" ")}`);
      if (!text.includes(normalize(filters.term))) return false;
    }
    if (filters.types.length && !filters.types.includes(project.typeLabel)) return false;
    if (filters.courses.length && !filters.courses.includes(project.course ?? "Curso não indicado")) return false;
    if (filters.areas.length && !filters.areas.includes(project.area)) return false;
    if (filters.podium && project.rank > 3) return false;
    return true;
  });
  const active = filters.types.length + filters.courses.length + filters.areas.length + (filters.podium ? 1 : 0) + (filters.term ? 1 : 0);

  return (
    <>
      <Drift />
      <div className="m-page gap14">
        <Header />
        <div className="m-list-title">
          <h1>Todos os projetos</h1>
          <button type="button" className="m-filter-btn" onClick={() => setSheet(true)}><IconFilter size={13} />Filtrar{active ? <b>{active}</b> : null}</button>
        </div>
        <div className="m-list">
          {list.map((project, index) => (
            <Link key={project.id} to={`/projetos/${project.id}`} className="m-row" style={{ animationDelay: `${Math.min(index, 8) * 0.04}s` }}>
              <div className="m-row-cover">
                <Cover project={project} memorial={memorial} initialsSize={64} />
                {project.rank <= 3 ? <span className="m-row-badge" title={`${project.rank}.º mais votado`}><IconTrophy size={13} color="#14171c" width={2} /></span> : null}
              </div>
              <div className="m-row-body">
                <span><b>{project.name}</b><em>{project.typeLabel}</em></span>
                <p>{project.summary}</p>
                <span className="m-row-meter">
                  <span><span style={{ width: `${Math.max(2, Math.round((project.votes / leader) * 100))}%` }} /></span>
                  <IconHeart size={13} color="#F7862A" /><span>{fmt(project.votes)}</span>
                </span>
              </div>
            </Link>
          ))}
          {!list.length ? <p className="m-empty">Nenhum projeto corresponde aos filtros. Limpe-os para ver todos.</p> : null}
        </div>
      </div>

      {sheet ? (
        <>
          <div className="m-sheet-backdrop" onClick={() => setSheet(false)} />
          <div ref={sheetRef} className="m-sheet" role="dialog" aria-modal="true" aria-label="Filtrar projetos">
            <span className="m-sheet-grip" />
            <div className="m-sheet-head"><h2>Filtrar</h2><button type="button" onClick={() => setFilters(NO_FILTERS)}>Limpar</button></div>
            <label className="m-search">
              <IconSearch size={16} />
              <input value={filters.term} onChange={(event) => setFilters((value) => ({ ...value, term: event.target.value }))} placeholder="Nome, área ou membro" aria-label="Pesquisar por nome, área ou membro" />
            </label>
            <ChipGroup label="Tipo" values={options.types} selected={filters.types} onToggle={(value) => setFilters((current) => ({ ...current, types: toggle(current.types, value) }))} />
            <ChipGroup label="Curso" values={options.courses} selected={filters.courses} dots onToggle={(value) => setFilters((current) => ({ ...current, courses: toggle(current.courses, value) }))} />
            <ChipGroup label="Área" values={options.areas} selected={filters.areas} onToggle={(value) => setFilters((current) => ({ ...current, areas: toggle(current.areas, value) }))} />
            <div className="m-group">
              <span>Resultado</span>
              <div className="m-chips">
                <button type="button" className="m-chip" aria-pressed={!filters.podium} onClick={() => setFilters((value) => ({ ...value, podium: false }))}>Todos</button>
                <button type="button" className="m-chip" aria-pressed={filters.podium} onClick={() => setFilters((value) => ({ ...value, podium: true }))}>Pódio</button>
              </div>
            </div>
            <button type="button" className="m-cta" onClick={() => setSheet(false)}>Ver {fmt(list.length)} {list.length === 1 ? "projeto" : "projetos"}</button>
          </div>
        </>
      ) : null}
    </>
  );
}

function ChipGroup({ label, values, selected, onToggle, dots = false }: { label: string; values: string[]; selected: string[]; onToggle: (value: string) => void; dots?: boolean }) {
  return (
    <div className="m-group">
      <span>{label}</span>
      <div className="m-chips">
        {values.map((value, index) => (
          <button key={value} type="button" className="m-chip" aria-pressed={selected.includes(value)} onClick={() => onToggle(value)}>
            {dots ? <i style={{ background: colorAt(index) }} /> : null}{value}
          </button>
        ))}
      </div>
    </div>
  );
}

const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/* ---------- M05 Project ---------- */

function DetailScreen({ memorial }: { memorial: Memorial }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const project = memorial.projects.find((item) => String(item.id) === id);
  const [expanded, setExpanded] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);

  if (!project) {
    return (
      <>
        <Drift />
        <div className="m-page">
          <Header />
          <div className="m-title"><h1>Projeto não encontrado</h1><p>Este projeto não faz parte do memorial.</p></div>
          <Link to="/projetos/todos" className="m-cta">Ver todos os projetos</Link>
        </div>
        <TabBar screen="list" />
      </>
    );
  }

  const photos = photosOf(project, memorial);
  const institution = project.voters.byInstitution[0]?.label ?? "UOR";
  const longText = project.description.length > 260;
  const tint = PALETTE[project.id % 6]!;

  return (
    <div className="m-detail">
      <Drift />
      <div className="m-detail-hero">
        <Cover project={project} memorial={memorial} initialsSize={200} brand="full" brandTop={100} size="large" eager />
        <div className="m-detail-wrap">
          <div className="m-detail-bar">
            <button type="button" className="m-back" aria-label="Voltar" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/projetos/todos"))}><IconArrowLeft size={18} color="#fff" /></button>
            {project.isWinner ? <span className="m-winner"><IconTrophy size={13} color="#14171c" width={2} />Vencedor</span>
              : project.rank <= 3 ? <span className="m-winner"><IconTrophy size={13} color="#14171c" width={2} />{project.rank}.º mais votado</span> : null}
          </div>
          <div className="m-detail-name">
            <span><span>{project.typeLabel}</span><span>{project.area}</span></span>
            <h1>{project.name}</h1>
          </div>
        </div>
      </div>

      <div className="m-detail-sheet">
        <div>
          <div className="m-score">
            <div><b>{fmt(project.votes)}</b><span>votos · {pct1(project.voteShare)} do total</span></div>
            <div><b>{project.rank}.º</b><span>de {fmt(memorial.totals.projects)}</span></div>
          </div>

          <p className={`m-desc${longText && !expanded ? " is-clamped" : ""}`}>{project.description}</p>
          {longText ? <button type="button" className="m-more" onClick={() => setExpanded((value) => !value)}>{expanded ? "Mostrar menos" : "Ler mais"}</button> : null}

          <div className="m-facts">
            <div><span>Curso</span><b>{project.course ?? "Não indicado"}</b></div>
            <div><span>Instituição</span><b>{institution}</b></div>
            <div><span>Fase</span><b>{project.stage ?? "Não indicada"}</b></div>
            <div><span>Equipa</span><b>{fmt(project.teamSize)} {project.teamSize === 1 ? "membro" : "membros"}</b></div>
          </div>

          {project.members.length ? (
            <>
              <span className="m-label">Equipa</span>
              <div className="m-team">
                {project.members.map((member, index) => (
                  <div key={`${member.name}-${index}`} style={{ animationDelay: `${0.3 + Math.min(index, 10) * 0.06}s` }}>
                    <span className="m-av" style={{ background: tint }}>{member.avatarUrl ? <img className="m-img" src={member.avatarUrl} alt="" /> : member.initials}</span>
                    <b>{titleCase(member.name)}</b>
                    <small>{member.isLeader ? "Líder" : "Membro"}</small>
                  </div>
                ))}
              </div>
            </>
          ) : null}

          {photos.length ? (
            <>
              <span className="m-label">No evento</span>
              <div className="m-photos">
                {photos.map((photo, index) => <button key={photo.key} type="button" onClick={() => setViewer(index)} aria-label={photo.caption}><img className="m-img" src={sized(photo.url)} alt="" loading="lazy" /></button>)}
              </div>
            </>
          ) : null}

          {project.votes > 0 ? <VotersCard split={project.voters.bySex} byCourse={project.voters.byCourse} byInstitution={project.voters.byInstitution} total={project.votes} /> : null}
        </div>
      </div>
      {viewer !== null ? <PhotoViewer photos={photos} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} memorial={memorial} /> : null}
    </div>
  );
}

function titleCase(name: string) {
  if (name !== name.toUpperCase() && name !== name.toLowerCase()) return name;
  const lower = new Set(["de", "da", "do", "das", "dos", "e"]);
  return name.toLowerCase().split(/\s+/).map((word, index) => (index && lower.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1))).join(" ");
}

/** "Quem votou" of a project, in the card language of M07. Totals only. */
function VotersCard({ split, byCourse, byInstitution, total }: { split: MemorialSexSplit; byCourse: MemorialCount[]; byInstitution: MemorialCount[]; total: number }) {
  return (
    <>
      <span className="m-label">Quem votou</span>
      <SexCard split={split} />
      {byCourse.length ? (
        <div className="m-card p18">
          <div className="m-card-head"><span>Votos por curso do votante</span><small>{fmt(total)} votos</small></div>
          <BarRows rows={byCourse.slice(0, 6).map((item, index) => ({ name: item.label, value: item.value, color: colorAt(index) }))} />
        </div>
      ) : null}
      <InstitutionCard items={byInstitution} />
    </>
  );
}

/* ---------- Charts (M06 / M07) ---------- */

function BarRows({ rows, links }: { rows: { name: string; value: number; color: string; to?: string }[]; links?: boolean }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <>
      {rows.map((row, index) => {
        const inner = (
          <>
            <span><span><i style={{ background: row.color }} /><em>{row.name}</em></span><b>{fmt(row.value)}</b></span>
            <span><span style={{ width: `${Math.round((row.value / max) * 100)}%`, background: index === 0 ? "linear-gradient(90deg,#E8935A,#C96A3D)" : `${row.color}cc` }} /></span>
          </>
        );
        const style = { animationDelay: `${(0.05 * index).toFixed(2)}s` };
        return links && row.to
          ? <Link key={row.name} to={row.to} className="m-bar-row" style={style}>{inner}</Link>
          : <div key={row.name} className="m-bar-row" style={style}>{inner}</div>;
      })}
    </>
  );
}

function Donut({ items, center, unit }: { items: MemorialCount[]; center: string; unit: string }) {
  const total = items.reduce((sum, item) => sum + item.value, 0) || 1;
  const r = 58; const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="m-donut">
      <div>
        <svg width="160" height="160" viewBox="0 0 160 160" role="img" aria-label="Distribuição por curso">
          <circle cx="80" cy="80" r={r} fill="none" stroke="#f4f1ec" strokeWidth="20" />
          {items.map((item, index) => {
            const length = (item.value / total) * c;
            const node = <circle key={item.label} cx="80" cy="80" r={r} fill="none" stroke={colorAt(index)} strokeWidth="20" strokeDasharray={`${Math.max(0, length - 3)} ${c}`} strokeDashoffset={-offset} style={{ animation: `mArc 1.2s ${0.3 + index * 0.2}s cubic-bezier(.2,.7,.2,1) both` }} />;
            offset += length;
            return node;
          })}
        </svg>
        <span className="m-donut-center"><b>{center}</b><span>{unit}</span></span>
      </div>
      <div className="m-legend">
        {items.map((item, index) => <div key={item.label}><i style={{ background: colorAt(index) }} /><span>{item.label}</span><b>{pct0(item.value / total)}</b></div>)}
      </div>
    </div>
  );
}

function InstitutionCard({ items, title = "Votos por instituição" }: { items: MemorialCount[]; title?: string }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (!total) return null;
  return (
    <div className="m-card">
      <span className="m-card-head"><span>{title}</span></span>
      <div className="m-stack">
        {items.map((item, index) => <span key={item.label} style={{ width: `${(item.value / total) * 100}%`, background: INSTITUTION_COLORS[index % INSTITUTION_COLORS.length], animationDelay: `${0.3 + index * 0.12}s` }} />)}
      </div>
      <div className="m-stack-legend">
        {items.map((item, index) => <span key={item.label}><i style={{ background: INSTITUTION_COLORS[index % INSTITUTION_COLORS.length] }} />{item.label} <b>{fmt(item.value)}</b></span>)}
      </div>
    </div>
  );
}

function SexCard({ split, note }: { split: MemorialSexSplit; note?: string }) {
  const total = split.female + split.male;
  if (!total) return null;
  return (
    <div className="m-card is-striped">
      <span className="m-card-head"><span>Votos por sexo</span><em>Estimativa</em></span>
      <div className="m-stack" role="img" aria-label={`Mulheres ${pct0(share(split.female, total))}, homens ${pct0(share(split.male, total))}`}>
        <span style={{ width: `${share(split.female, total) * 100}%`, background: "#D8784A", animationDelay: ".3s" }} />
        <span style={{ width: `${share(split.male, total) * 100}%`, background: "#14171c", animationDelay: ".42s" }} />
      </div>
      <div className="m-sex">
        <div><b>{pct0(share(split.female, total))}</b><small>Mulheres · {fmt(split.female)}</small></div>
        <div><b>{pct0(share(split.male, total))}</b><small>Homens · {fmt(split.male)}</small></div>
      </div>
      <p className="m-note">{note ?? "O registo do estudante não tem campo de sexo: é estimado pelo primeiro nome. Só se mostram totais."}</p>
    </div>
  );
}

/** "Votos ao longo do evento": both days side by side, one point per hour, smoothed. */
function TimelineCard({ memorial }: { memorial: Memorial }) {
  const series = memorial.event.days.map((day) => {
    const points = memorial.stats.timeline.filter((point) => point.day === day.label);
    const hours = points.filter((point) => point.value > 0).map((point) => point.hour);
    const from = Math.min(...hours, 8); const to = Math.max(...hours, 18);
    return points.filter((point) => point.hour >= from && point.hour <= to).map((point) => point.value);
  });
  const values = series.flat();
  const max = Math.max(1, ...values);
  const W = 320; const H = 90;
  const step = values.length > 1 ? W / (values.length - 1) : W;
  const pts = values.map((value, index) => [index * step, H - 5 - (value / max) * (H - 15)] as const);
  if (pts.length < 2) return null;
  const line = pts.reduce((path, [x, y], index) => {
    if (!index) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
    const [px, py] = pts[index - 1]!;
    const cx = (px + x) / 2;
    return `${path} C${cx.toFixed(1)} ${py.toFixed(1)} ${cx.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }, "");
  const split = (series[0]?.length ?? 0) - 0.5;
  const last = pts[pts.length - 1]!;
  const peak = memorial.stats.timeline.reduce((best, point) => (point.value > best.value ? point : best), { day: "", hour: 0, value: 0 });

  return (
    <div className="m-card m-timeline" style={{ gap: 8, animationDelay: ".2s" }}>
      <span className="m-card-head"><span>Votos ao longo do evento</span><small>Dia 1 · Dia 2</small></span>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Votos por hora nos dois dias do evento">
        <path d={`M${(split * step).toFixed(1)} 0V${H}`} stroke="#ece7df" strokeDasharray="3 3" />
        <path d={`${line} V${H} H0Z`} fill="#E8935A24" style={{ animation: "mFade 1s .8s both" }} />
        <path d={line} fill="none" stroke="#D8784A" strokeWidth="2.5" strokeLinecap="round" pathLength={1} strokeDasharray="1" style={{ animation: "mDraw 1.8s .3s cubic-bezier(.2,.7,.2,1) both" }} />
        <circle cx={last[0]} cy={last[1]} r="5" fill="#D8784A" style={{ animation: "mPop .6s 2s both" }} />
        <circle cx={last[0]} cy={last[1]} r="5" fill="none" stroke="#D8784A" style={{ transformOrigin: `${last[0]}px ${last[1]}px`, animation: "mRing 2s 2.2s ease-out infinite" }} />
      </svg>
      {peak.value ? <p className="m-note" style={{ color: "#5d6570" }}>Pico às {peak.hour}h do {peak.day}: {fmt(peak.value)} votos numa hora.</p> : null}
    </div>
  );
}

/* ---------- M06 / M07 Numbers ---------- */

function NumbersScreen({ memorial }: { memorial: Memorial }) {
  const [nt, setNt] = useState(0);
  const { stats, totals } = memorial;
  const tabs = ["Projeto", "Curso", "Instituição"];
  const projectRows = memorial.projects.slice(0, 6).map((project, index) => ({ name: project.name, value: project.votes, color: colorAt(index), to: `/projetos/${project.id}` }));
  const institutionRows = stats.byInstitution.map((item, index) => ({ name: item.label, value: item.value, color: INSTITUTION_COLORS[index % INSTITUTION_COLORS.length]! }));

  return (
    <>
      <Drift />
      <div className="m-page gap16">
        <Header />
        <div className="m-title">
          <h1>Como a comunidade votou</h1>
          <p>Um voto por estudante e projeto. Votos penalizados já descontados.</p>
        </div>
        <div className="m-segment" role="group" aria-label="Agrupar votos">
          <i style={{ transform: `translateX(${nt * 100}%)` }} />
          {tabs.map((label, index) => <button key={label} type="button" aria-pressed={nt === index} onClick={() => setNt(index)}>{label}</button>)}
        </div>

        {nt === 0 ? (
          <>
            <div className="m-card p18" key="projects" style={{ animationDelay: ".12s" }}>
              <div className="m-card-head"><span>Votos por projeto</span><small>{fmt(totals.votes)} votos</small></div>
              <BarRows rows={projectRows} links />
            </div>
            <TimelineCard memorial={memorial} />
          </>
        ) : null}

        {nt === 1 ? (
          <>
            <div className="m-card p18" key="courses" style={{ animationDelay: ".08s" }}>
              <Donut items={stats.byCourse.slice(0, 6)} center={fmt(totals.voters)} unit="votantes" />
            </div>
            <InstitutionCard items={stats.byInstitution} title="Votantes por instituição" />
            <SexCard split={stats.bySex} />
          </>
        ) : null}

        {nt === 2 ? (
          <>
            <div className="m-card p18" key="institutions" style={{ animationDelay: ".12s" }}>
              <div className="m-card-head"><span>Votantes por instituição</span><small>{fmt(totals.voters)} estudantes</small></div>
              <BarRows rows={institutionRows} />
            </div>
            <InstitutionCard items={stats.byDay} title="Votos por dia" />
            <SexCard split={stats.bySex} />
          </>
        ) : null}
      </div>
    </>
  );
}

/* ---------- M08 Podium ---------- */

function AwardsScreen({ memorial }: { memorial: Memorial }) {
  const [first, second, third] = memorial.projects;
  const rest = memorial.projects.slice(3, 10);
  const podium = [
    { project: second, place: 2, delay: 0.2, step: 96, stepDelay: 0.4 },
    { project: first, place: 1, delay: 0.1, step: 140, stepDelay: 0.3 },
    { project: third, place: 3, delay: 0.3, step: 70, stepDelay: 0.5 },
  ];

  return (
    <>
      <Drift />
      <div className="m-page gap16">
        <Header />
        <div className="m-title">
          <h1>Os mais votados</h1>
          <p>Ordem por votos dos estudantes nos dois dias do evento.</p>
        </div>
        <div className="m-podium">
          {podium.map(({ project, place, delay, step, stepDelay }) => project ? (
            <Link key={project.id} to={`/projetos/${project.id}`} style={{ animationDelay: `${delay}s` }}>
              <span className={`m-podium-photo${place === 1 ? " is-first" : ""}`}><Cover project={project} memorial={memorial} initialsSize={56} /></span>
              <b>{project.name}</b>
              <small>{fmt(project.votes)} votos</small>
              <span className={`m-step${place === 1 ? " is-1" : ""}`} style={{ height: step, animationDelay: `${stepDelay}s` }}>{place}</span>
            </Link>
          ) : null)}
        </div>
        <div className="m-ranking">
          {rest.map((project, index) => (
            <Link key={project.id} to={`/projetos/${project.id}`} style={{ animationDelay: `${0.5 + index * 0.06}s` }}>
              <span>{project.rank}</span><b>{project.name}</b><em>{fmt(project.votes)}</em>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}

/* ---------- M09 Gallery ---------- */

function GalleryScreen({ memorial, desktop }: { memorial: Memorial; desktop: boolean }) {
  const photos = memorial.photos;
  const G = photos.length;
  const { search } = useLocation();
  const [gc, setGc] = useState(() => {
    const key = new URLSearchParams(search).get("foto");
    return Math.max(0, photos.findIndex(photo => photo.key === key));
  });
  const [gp, setGp] = useState(-1);
  const [gdir, setGdir] = useState(1);
  const [viewer, setViewer] = useState(false);
  const stripRef = useRef<HTMLDivElement>(null);
  const [stripWidth, setStripWidth] = useState(390);
  useEffect(() => {
    const strip = stripRef.current;
    if (desktop && strip?.contains(document.activeElement)) {
      strip.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus({ preventScroll: true });
    }
  }, [desktop, gc]);
  const go = (to: number, dir: number) => {
    const next = (to + G) % G;
    if (next === gc) return;
    setGp(gc); setGc(next); setGdir(dir);
  };
  const drag = useDrag({ onPrev: () => go(gc - 1, -1), onNext: () => go(gc + 1, 1), onTap: () => setViewer(true), threshold: 60 });
  useKeys({ ArrowLeft: () => go(gc - 1, -1), ArrowRight: () => go(gc + 1, 1) }, !viewer);

  useEffect(() => {
    const update = () => setStripWidth(stripRef.current?.clientWidth ?? 390);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const current = photos[gc];
  if (!current) return null;
  const ox = gdir > 0 ? "100%" : "0%";

  return (
    <section className="m-gallery">
      <div className="m-gallery-inner">
        <Header dark />
        <div className="m-counter-row">
          <div><span>GALERIA · DIA 1 E DIA 2</span><h1>Momentos</h1></div>
          <Counter index={gc} total={G} />
        </div>

        <div className="m-stage" {...drag.handlers} role="group" aria-roledescription="carrossel" aria-label={`${current.caption}, ${gc + 1} de ${G}`}>
          {photos.map((photo, i) => {
            const active = i === gc; const previous = i === gp;
            if (!active && !previous && Math.abs(i - gc) > 1) return null;
            return (
              <div key={photo.key} className="m-stage-layer" data-gallery-reveal={desktop && active && gp >= 0 ? (gdir > 0 ? "next" : "previous") : undefined} style={{
                backgroundImage: desktop ? `url("${sized(photo.url)}")` : undefined,
                zIndex: active ? 3 : previous ? 2 : 1,
                clipPath: active || previous ? `circle(150% at ${ox} 60%)` : `circle(0% at ${ox} 60%)`,
                transition: active ? "clip-path 1.1s cubic-bezier(.7,0,.2,1)" : "clip-path 0s 1.1s",
              }}>
                <img src={sized(photo.url, "large")} alt={active ? photo.caption : ""} draggable={false} loading={Math.abs(i - gc) <= 1 ? "eager" : "lazy"}
                  style={{ transform: `scale(${active ? 1 : 1.35}) translateX(${active ? (drag.dragging ? drag.dx * 0.25 : 0) : previous ? -gdir * 60 : 0}px)` }} />
              </div>
            );
          })}
          {desktop && <button type="button" className="m-expand" aria-label={`Ampliar fotografia · ${current.caption}`} aria-haspopup="dialog"
            onPointerDown={(event) => event.stopPropagation()} onClick={() => setViewer(true)}><IconOpen size={21} /></button>}
          <div className="m-stage-shade" />
          <div className="m-stage-copy">
            <span><em>{momentLabel(current.moment).toUpperCase()}{current.projectName ? ` · ${current.projectName.toUpperCase()}` : ""}</em><b>{current.caption}</b></span>
            <span className="m-stage-prog"><span style={{ width: `${Math.round(((gc + 1) / G) * 100)}%` }} /></span>
          </div>
          <button type="button" className="m-stage-nav is-prev" onPointerDown={(event) => event.stopPropagation()} onClick={() => go(gc - 1, -1)} aria-label="Fotografia anterior"><IconChevronLeft size={18} color="#fff" /></button>
          <button type="button" className="m-stage-nav is-next" onPointerDown={(event) => event.stopPropagation()} onClick={() => go(gc + 1, 1)} aria-label="Próxima fotografia"><IconChevronRight size={18} color="#fff" /></button>
        </div>

        <div className="m-strip" ref={stripRef}>
          <div style={{ transform: `translateX(${stripWidth / 2 - 27 - gc * 62}px)` }}>
            {photos.map((photo, i) => (
              <button key={photo.key} type="button" aria-label={photo.caption} aria-current={i === gc} tabIndex={desktop && i !== gc ? -1 : 0} onClick={() => go(i, i > gc ? 1 : -1)}
                style={{ transform: `scale(${i === gc ? 1.18 : 0.92})`, opacity: i === gc ? 1 : 0.4, boxShadow: i === gc ? "0 0 0 2px #fff,0 10px 20px -8px #000" : "none" }}>
                <img className="m-img" src={sized(photo.url)} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        </div>
      </div>
      {viewer ? <PhotoViewer photos={photos} index={gc} onIndex={(value) => { setGp(-1); setGc(value); }} onClose={() => setViewer(false)} memorial={memorial} desktop={desktop} /> : null}
    </section>
  );
}

/* ---------- M10 Photo ---------- */

function PhotoViewer({ photos, index, onIndex, onClose, memorial, desktop = false }: { photos: MemorialPhoto[]; index: number; onIndex: (index: number) => void; onClose: () => void; memorial: Memorial; desktop?: boolean }) {
  const viewerRef = useDialogFocus(true);
  const n = photos.length;
  const [slide, setSlide] = useState<{ previous: number; dir: "next" | "previous" } | null>(null);
  const move = (to: number, dir: "next" | "previous") => {
    if (to === index) return;
    if (desktop) setSlide({ previous: index, dir });
    onIndex(to);
  };
  const prev = () => move((index - 1 + n) % n, "previous");
  const next = () => move((index + 1) % n, "next");
  const drag = useDrag({ onPrev: prev, onNext: next, threshold: 60 });
  useKeys({ ArrowLeft: prev, ArrowRight: next, Escape: onClose });
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);
  const photo = photos[index];
  if (!photo) return null;
  const previousPhoto = desktop && slide ? photos[slide.previous] : undefined;
  const project = photo.submissionId ? memorial.projects.find((item) => item.id === photo.submissionId) : undefined;
  const start = Math.max(0, Math.min(index - 2, n - 6));
  const thumbs = photos.slice(start, start + 6);

  return (
    <div ref={viewerRef} className="m-viewer" role="dialog" aria-modal="true" aria-label={photo.caption}>
      <div>
        <div className="m-viewer-top">
          <span>{index + 1} de {n}</span>
          <button type="button" onClick={onClose} aria-label="Fechar"><IconClose size={18} color="#fff" /></button>
        </div>
        <div className="m-viewer-photo" {...drag.handlers}>
          {previousPhoto && <img className="m-viewer-previous" src={sized(previousPhoto.url, "large")} alt="" aria-hidden="true" draggable={false} />}
          <img key={photo.key} data-gallery-reveal={desktop && slide ? slide.dir : undefined}
            onAnimationEnd={(event) => { if (event.animationName === "mGalleryReveal") setSlide(null); }} src={sized(photo.url, "large")} alt={photo.caption} draggable={false} style={{ transform: `translateX(${drag.dx}px)`, transition: drag.dragging ? "none" : "transform .4s" }} />
        </div>
        <div className="m-viewer-copy">
          <b>{photo.caption}</b>
          <p>
            {photo.detail}
            {project ? <> Ligada ao projeto <Link to={`/projetos/${project.id}`} onClick={onClose}>{project.name}</Link>.</> : null}
          </p>
          <div className="m-thumbs">
            {thumbs.map((thumb, offset) => {
              const i = start + offset;
              return (
                <button key={thumb.key} type="button" onClick={() => move(i, i > index ? "next" : "previous")} aria-label={thumb.caption} aria-current={i === index}
                  style={{ boxShadow: i === index ? "0 0 0 2px #fff" : "none", opacity: i === index ? 1 : 0.55 }}>
                  <img className="m-img" src={sized(thumb.url)} alt="" loading="lazy" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
