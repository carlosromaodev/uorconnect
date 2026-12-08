import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, BarChart3, Camera, ChevronLeft, ChevronRight, ExternalLink, Heart, Home, Images, Layers,
  LockKeyhole, MessageCircle, Search, SlidersHorizontal, Trophy, Users, X,
} from "lucide-react";
import "./memorial.css";
import type { Memorial, MemorialCount, MemorialPhoto, MemorialProject, MemorialSexSplit } from "./memorial-types";
import { CHART_COLORS, coverOf, fmt, momentLabel, pct, photosOf, share, tintOf, useMemorial } from "./memorial-data";

type Screen = "intro" | "home" | "deck" | "list" | "detail" | "numbers" | "awards" | "gallery";

function screenOf(pathname: string): Screen {
  if (pathname === "/" || pathname === "") return "intro";
  if (pathname.startsWith("/inicio")) return "home";
  if (pathname.startsWith("/descobrir")) return "deck";
  if (/^\/projetos\/\d+/.test(pathname)) return "detail";
  if (pathname.startsWith("/projetos")) return "list";
  if (pathname.startsWith("/numeros")) return "numbers";
  if (pathname.startsWith("/premios")) return "awards";
  if (pathname.startsWith("/galeria")) return "gallery";
  return "home";
}

const DARK_SCREENS: Screen[] = ["intro", "deck", "gallery"];
const ADMIN_HREF = "/admin/login";

export default function MemorialApp() {
  const { pathname } = useLocation();
  const screen = screenOf(pathname);
  const query = useMemorial();
  const tone = DARK_SCREENS.includes(screen) ? "dark" : "light";

  useEffect(() => {
    const previous = document.title;
    document.title = "Memorial · UOR Connect";
    return () => { document.title = previous; };
  }, []);

  let body: ReactNode;
  if (query.isLoading) body = <div className="memorial-loading" role="status" aria-label="A carregar o memorial"><img src="/memorial/logo-white.svg" alt="UOR Connect" /></div>;
  else if (query.isError || !query.data) body = (
    <div className="memorial-error">
      <img src="/memorial/logo.svg" alt="UOR Connect" style={{ height: 26, margin: "0 auto" }} />
      <p>Não foi possível abrir o memorial agora. Verifique a ligação e tente outra vez.</p>
      <button type="button" className="memorial-cta" onClick={() => query.refetch()}>Tentar outra vez</button>
    </div>
  );
  else {
    const memorial = query.data;
    body = (
      <>
        {screen === "intro" && <IntroScreen memorial={memorial} />}
        {screen === "home" && <HomeScreen memorial={memorial} />}
        {screen === "deck" && <DeckScreen memorial={memorial} />}
        {screen === "list" && <ListScreen memorial={memorial} />}
        {screen === "detail" && <DetailScreen memorial={memorial} />}
        {screen === "numbers" && <NumbersScreen memorial={memorial} />}
        {screen === "awards" && <AwardsScreen memorial={memorial} />}
        {screen === "gallery" && <GalleryScreen memorial={memorial} />}
        {screen !== "intro" && <TabBar screen={screen} />}
      </>
    );
  }

  return <div className="memorial-shell" data-tone={query.data ? tone : "dark"}>{body}</div>;
}

/* ---------- Shared pieces ---------- */

function TabBar({ screen }: { screen: Screen }) {
  const tabs: { to: string; label: string; icon: ReactNode; active: boolean }[] = [
    { to: "/inicio", label: "Início", icon: <Home size={18} />, active: screen === "home" },
    { to: "/projetos", label: "Projetos", icon: <Layers size={18} />, active: screen === "list" || screen === "deck" || screen === "detail" },
    { to: "/numeros", label: "Números", icon: <BarChart3 size={18} />, active: screen === "numbers" },
    { to: "/premios", label: "Prémios", icon: <Trophy size={18} />, active: screen === "awards" },
    { to: "/galeria", label: "Galeria", icon: <Images size={18} />, active: screen === "gallery" },
  ];
  return (
    <nav className="memorial-tabbar" aria-label="Memorial">
      {tabs.map((tab) => (
        <Link key={tab.to} to={tab.to} aria-current={tab.active ? "page" : undefined} aria-label={tab.label}>
          {tab.icon}<span>{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}

function TopBar({ dark = false, tag }: { dark?: boolean; tag?: string }) {
  return (
    <header className="memorial-top">
      <Link to="/" aria-label="Voltar à abertura do memorial"><img className="memorial-logo" src={dark ? "/memorial/logo-white.svg" : "/memorial/logo.svg"} alt="UOR Connect" /></Link>
      <div className="memorial-top-actions">
        {tag ? <span className="memorial-tag">{tag}</span> : null}
        <Link className={`memorial-admin${dark ? " is-glass" : ""}`} to={ADMIN_HREF}><LockKeyhole size={13} />Admin</Link>
      </div>
    </header>
  );
}

function Cover({ project, memorial, eager = false }: { project: MemorialProject; memorial: Memorial; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  const src = coverOf(project, memorial);
  return (
    <div className="memorial-cover" style={{ "--cover": tintOf(project.id) } as CSSProperties}>
      <span className="memorial-cover-initials" aria-hidden="true">{initials(project.name)}</span>
      {src && !failed ? <img src={src} alt="" loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)} /> : null}
    </div>
  );
}

function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((word) => word.length > 2 || /^\p{Lu}/u.test(word));
  return (words.length > 1 ? words.slice(0, 2).map((word) => word[0]) : [name.slice(0, 2)]).join("").toLocaleUpperCase("pt");
}

function useSwipe(onPrev: () => void, onNext: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const [dx, setDx] = useState(0);
  return {
    dx,
    handlers: {
      onPointerDown: (event: ReactPointerEvent) => { start.current = { x: event.clientX, y: event.clientY }; },
      onPointerMove: (event: ReactPointerEvent) => {
        if (!start.current) return;
        const moveX = event.clientX - start.current.x;
        if (Math.abs(moveX) > Math.abs(event.clientY - start.current.y)) setDx(moveX);
      },
      onPointerUp: () => {
        if (dx < -70) onNext(); else if (dx > 70) onPrev();
        start.current = null; setDx(0);
      },
      onPointerCancel: () => { start.current = null; setDx(0); },
      onPointerLeave: () => { if (start.current) { start.current = null; setDx(0); } },
    },
  };
}

function useArrowKeys(onPrev: () => void, onNext: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const handle = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") onPrev();
      if (event.key === "ArrowRight") onNext();
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [enabled, onPrev, onNext]);
}

/* ---------- M01 Intro ---------- */

function IntroScreen({ memorial }: { memorial: Memorial }) {
  const wall = useMemo(() => {
    const order = ["f09", "f02", "f23", "f05", "f11", "f21", "f08", "f26", "f27", "f20", "f18", "f03", "f13", "f16", "f19", "f10", "f14", "f28", "f06", "f24"];
    const byKey = new Map(memorial.photos.map((photo) => [photo.key, photo]));
    const list = order.map((key) => byKey.get(key)).filter((photo): photo is MemorialPhoto => Boolean(photo));
    return [...list, ...list.slice(0, 10)];
  }, [memorial.photos]);

  return (
    <section className="memorial-intro">
      <div className="memorial-intro-wall" aria-hidden="true">
        <div className="memorial-intro-grid">
          {wall.map((photo, index) => <div key={`${photo.key}-${index}`}><img src={photo.url} alt="" loading={index < 9 ? "eager" : "lazy"} decoding="async" /></div>)}
        </div>
      </div>
      <div className="memorial-intro-body">
        <img src="/memorial/logo-white.svg" alt="UOR Connect" />
        <div className="memorial-intro-copy">
          <span className="memorial-eyebrow">Memorial · {formatDays(memorial)}</span>
          <h1>{memorial.event.title}</h1>
          <p>“{memorial.event.lema}.” Os projetos, as pessoas e os momentos que fizeram esta edição, guardados num só lugar.</p>
          <div className="memorial-intro-stats">
            <div><b>{fmt(memorial.totals.projects)}</b><span>projetos</span></div>
            <div><b>{fmt(memorial.totals.votes)}</b><span>votos</span></div>
            <div><b>{fmt(memorial.totals.voters)}</b><span>estudantes</span></div>
          </div>
          <Link to="/inicio" className="memorial-enter"><span>Entrar no memorial</span><span className="memorial-arrow"><ArrowRight size={18} /></span></Link>
          <Link to={ADMIN_HREF} className="memorial-intro-admin"><LockKeyhole size={14} />Entrar como administrador</Link>
        </div>
      </div>
    </section>
  );
}

function formatDays(memorial: Memorial) {
  const [first, last] = [memorial.event.days[0], memorial.event.days[memorial.event.days.length - 1]];
  if (!first || !last) return "";
  const day = (value: string) => Number(value.slice(8, 10));
  const month = new Date(`${last.date}T12:00:00Z`).toLocaleDateString("pt-PT", { month: "long", timeZone: "UTC" });
  return `${day(first.date)} e ${day(last.date)} de ${month} de ${last.date.slice(0, 4)}`;
}

/* ---------- M02 Home ---------- */

function HomeScreen({ memorial }: { memorial: Memorial }) {
  const story = useMemo(() => ["f09", "f23", "f02", "f26"].map((key) => memorial.photos.find((photo) => photo.key === key)).filter((photo): photo is MemorialPhoto => Boolean(photo)), [memorial.photos]);
  const top = memorial.projects.slice(0, 8);
  const { totals, stats } = memorial;
  const female = share(stats.bySex.female, stats.bySex.female + stats.bySex.male);

  return (
    <div className="memorial-page">
      <TopBar tag="MEMORIAL" />
      <div className="memorial-heading">
        <small>{memorial.event.edition} · {formatDays(memorial)}</small>
        <h1>{memorial.event.title}</h1>
      </div>

      <Link to="/galeria" className="memorial-story" aria-label="Abrir a galeria do evento">
        {story.map((photo) => <img key={photo.key} src={photo.url} alt="" />)}
        <span className="memorial-story-bars" aria-hidden="true">
          {story.map((photo, index) => <span key={photo.key}><span style={{ animationDelay: `${index * 4}s` }} /></span>)}
        </span>
        <span className="memorial-story-caption">
          <span><b>Galeria do evento</b><small>{fmt(totals.photos)} fotografias · {memorial.event.venue}</small></span>
          <span aria-hidden="true"><Camera size={16} /></span>
        </span>
      </Link>

      <section className="memorial-section-head"><h2>Os mais votados</h2><Link to="/premios">Ver pódio</Link></section>
      <div className="memorial-rail">
        {top.map((project, index) => (
          <Link key={project.id} to={`/projetos/${project.id}`} className="memorial-top-card" style={{ animationDelay: `${0.1 + index * 0.06}s` }}>
            <div className="memorial-cover-wrap" style={{ position: "relative" }}>
              <Cover project={project} memorial={memorial} eager={index < 3} />
              <span className="memorial-rank">#{project.rank}</span>
            </div>
            <div>
              <b>{project.name}</b>
              <span className="memorial-votes"><Heart size={13} fill="currentColor" />{fmt(project.votes)} votos · {pct(project.voteShare)}</span>
            </div>
          </Link>
        ))}
      </div>

      <div className="memorial-kpis">
        <div className="memorial-kpi is-accent"><b>{fmt(totals.votes)}</b><span>votos registados</span></div>
        <div className="memorial-kpi"><b>{fmt(totals.voters)}</b><span>estudantes votaram</span></div>
        <div className="memorial-kpi"><b>{fmt(totals.members)}</b><span>membros de equipas</span></div>
        <div className="memorial-kpi"><b>{pct(female, 0)}</b><span>dos votantes são mulheres*</span></div>
        <div className="memorial-kpi"><b>{fmt(totals.likes)}</b><span>gostos nos projetos</span></div>
        <div className="memorial-kpi"><b>{fmt(totals.comments)}</b><span>comentários</span></div>
      </div>
      <p className="memorial-fine">* {stats.sexNote}</p>

      <section className="memorial-section-head"><h2>Descobrir projetos</h2><Link to="/descobrir">Modo cartões</Link></section>
      <Link to="/descobrir" className="memorial-cta"><Layers size={17} />Ver os projetos um a um</Link>

      {memorial.speakers.length ? (
        <>
          <section className="memorial-section-head"><h2>Palestrantes</h2><span className="memorial-note">{fmt(memorial.speakers.length)} oradores</span></section>
          <div className="memorial-speakers">
            {memorial.speakers.map((speaker) => (
              <div key={speaker.id} className="memorial-speaker">
                <span className="memorial-avatar">{speaker.avatarUrl ? <img src={speaker.avatarUrl} alt="" /> : speaker.initials}</span>
                <div><b>{speaker.name}</b><small>{cleanTalk(speaker.talk) || speaker.specialty}</small></div>
                <em>{speaker.day.split("—")[0]?.trim()}</em>
              </div>
            ))}
          </div>
        </>
      ) : null}

      <SpeakerMoments memorial={memorial} />
    </div>
  );
}

function cleanTalk(talk: string) {
  return talk.replace(/^Dia\s+\d+\s+/i, "").trim();
}

function SpeakerMoments({ memorial }: { memorial: Memorial }) {
  const [open, setOpen] = useState<number | null>(null);
  const photos = memorial.photos.filter((photo) => photo.moment === "PALESTRAS" || photo.moment === "ABERTURA");
  if (!photos.length) return null;
  return (
    <>
      <section className="memorial-section-head"><h2>No palco</h2><Link to="/galeria">Galeria</Link></section>
      <div className="memorial-photo-rail">
        {photos.map((photo, index) => <button key={photo.key} type="button" onClick={() => setOpen(index)} aria-label={photo.caption}><img src={photo.url} alt="" loading="lazy" /></button>)}
      </div>
      {open !== null ? <PhotoViewer photos={photos} index={open} onIndex={setOpen} onClose={() => setOpen(null)} memorial={memorial} /> : null}
    </>
  );
}

/* ---------- M03 Deck ---------- */

function DeckScreen({ memorial }: { memorial: Memorial }) {
  const projects = memorial.projects.slice(0, 12);
  const [index, setIndex] = useState(0);
  const navigate = useNavigate();
  const prev = () => setIndex((value) => (value - 1 + projects.length) % projects.length);
  const next = () => setIndex((value) => (value + 1) % projects.length);
  const swipe = useSwipe(prev, next);
  useArrowKeys(prev, next);
  const current = projects[index]!;
  const background = coverOf(current, memorial);
  const leader = projects[0]!.votes || 1;

  return (
    <section className="memorial-deck-page">
      <div className="memorial-deck-bg" aria-hidden="true">{background ? <img key={background} src={background} alt="" /> : null}</div>
      <div className="memorial-deck-inner">
        <TopBar dark />
        <div className="memorial-deck-title">
          <div><span className="memorial-eyebrow">Os 12 mais votados</span><h1>Projetos do evento</h1></div>
          <span className="memorial-counter" aria-live="polite">
            <span><span style={{ transform: `translateY(-${index * 30}px)` }}>{projects.map((project) => <span key={project.id}>{String(project.rank).padStart(2, "0")}</span>)}</span></span>
            <small>/{projects.length}</small>
          </span>
        </div>

        <div className="memorial-deck" {...swipe.handlers} onClick={() => { if (Math.abs(swipe.dx) < 6) navigate(`/projetos/${current.id}`); }} role="button" tabIndex={0} aria-label={`Abrir ${current.name}`}
          onKeyDown={(event) => { if (event.key === "Enter") navigate(`/projetos/${current.id}`); }}>
          {[2, 1, 0].map((offset) => {
            const project = projects[(index + offset) % projects.length]!;
            const style: CSSProperties = offset === 0
              ? { transform: `translateX(${swipe.dx}px) rotate(${swipe.dx / 22}deg)`, transition: swipe.dx ? "none" : "transform .6s cubic-bezier(.2,.8,.2,1)", zIndex: 3 }
              : { transform: `translateY(${offset * 14}px) scale(${1 - offset * 0.05})`, opacity: 1 - offset * 0.3, transition: "transform .6s cubic-bezier(.2,.8,.2,1), opacity .6s", zIndex: 3 - offset };
            const src = coverOf(project, memorial);
            return (
              <article key={project.id} className="memorial-deck-card" style={style} aria-hidden={offset !== 0}>
                <div className="memorial-cover" style={{ position: "absolute", inset: 0, "--cover": tintOf(project.id) } as CSSProperties}>
                  <span className="memorial-cover-initials" style={{ fontSize: 96, opacity: 0.35, alignItems: "start", paddingTop: 70 }}>{initials(project.name)}</span>
                  {src ? <img src={src} alt="" /> : null}
                </div>
                {offset === 0 ? (
                  <>
                    <div className="memorial-deck-badges"><span>#{project.rank}</span><span>{project.typeLabel}</span><span>{project.area}</span></div>
                    <div className="memorial-deck-copy">
                      <h2>{project.name}</h2>
                      <p>{project.summary}</p>
                      <small><Users size={13} />{fmt(project.teamSize)} na equipa{project.photos.length ? <> · <Camera size={13} />{project.photos.length} fotos</> : null}</small>
                      <span className="memorial-meter"><span><span style={{ width: `${(project.votes / leader) * 100}%` }} /></span>{fmt(project.votes)} votos</span>
                    </div>
                  </>
                ) : null}
              </article>
            );
          })}
        </div>

        <div className="memorial-deck-nav">
          <button type="button" className="memorial-round is-glass" onClick={prev} aria-label="Projeto anterior"><ChevronLeft size={20} /></button>
          <div className="memorial-dots">
            {projects.map((project, dot) => (
              <button key={project.id} type="button" aria-label={`Ir para ${project.name}`} onClick={() => setIndex(dot)}
                style={{ width: dot === index ? 22 : 6, background: dot === index ? "#fff" : "#ffffff4d" }} />
            ))}
          </div>
          <button type="button" className="memorial-round is-solid" onClick={next} aria-label="Próximo projeto"><ChevronRight size={20} /></button>
        </div>
        <div className="memorial-deck-links"><Link to="/projetos">Ver lista completa</Link><Link to={`/projetos/${current.id}`}>Abrir projeto</Link></div>
      </div>
    </section>
  );
}

/* ---------- M04 List ---------- */

type Filters = { types: string[]; areas: string[]; result: "" | "top10" | "photos" | "business" };
const EMPTY_FILTERS: Filters = { types: [], areas: [], result: "" };

function ListScreen({ memorial }: { memorial: Memorial }) {
  const [term, setTerm] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sheet, setSheet] = useState(false);
  const types = useMemo(() => [...new Set(memorial.projects.map((project) => project.typeLabel))], [memorial.projects]);
  const areas = useMemo(() => {
    const counts = new Map<string, number>();
    memorial.projects.forEach((project) => counts.set(project.area, (counts.get(project.area) ?? 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([area]) => area);
  }, [memorial.projects]);
  const leader = memorial.projects[0]?.votes || 1;

  const list = memorial.projects.filter((project) => {
    const text = normalize(`${project.name} ${project.description} ${project.members.map((member) => member.name).join(" ")}`);
    if (term && !text.includes(normalize(term))) return false;
    if (filters.types.length && !filters.types.includes(project.typeLabel)) return false;
    if (filters.areas.length && !filters.areas.includes(project.area)) return false;
    if (filters.result === "top10" && project.rank > 10) return false;
    if (filters.result === "photos" && !project.photos.length) return false;
    return true;
  });
  const active = filters.types.length + filters.areas.length + (filters.result ? 1 : 0);

  return (
    <div className="memorial-page">
      <TopBar />
      <div className="memorial-heading">
        <small>{fmt(memorial.totals.projects)} projetos aprovados · ordenados por votos</small>
        <h1>Projetos</h1>
      </div>
      <label className="memorial-search">
        <Search size={17} />
        <input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Procurar projeto ou membro" aria-label="Procurar projeto ou membro" />
        <button type="button" onClick={(event) => { event.preventDefault(); setSheet(true); }}><SlidersHorizontal size={14} />Filtros{active ? <b>{active}</b> : null}</button>
      </label>
      <Link to="/descobrir" className="memorial-chip" style={{ alignSelf: "flex-start" }}><Layers size={14} />Ver em cartões</Link>

      <div className="memorial-list">
        {list.map((project, index) => (
          <Link key={project.id} to={`/projetos/${project.id}`} className="memorial-row" style={{ animationDelay: `${Math.min(index, 8) * 0.05}s` }}>
            <div style={{ position: "relative", flex: "none" }}>
              <Cover project={project} memorial={memorial} eager={index < 4} />
              {project.rank <= 3 ? <span className="memorial-row-medal">{project.rank}º</span> : null}
            </div>
            <div>
              <span className="memorial-row-title"><b>{project.name}</b><span>#{project.rank}</span></span>
              <p>{project.summary}</p>
              <span className="memorial-row-meter">
                <span><span style={{ width: `${Math.max(2, (project.votes / leader) * 100)}%` }} /></span>
                <Heart size={12} fill="currentColor" />{fmt(project.votes)}
              </span>
            </div>
          </Link>
        ))}
        {!list.length ? <p className="memorial-empty">Nenhum projeto corresponde à procura. Experimente outro nome ou limpe os filtros.</p> : null}
      </div>

      {sheet ? (
        <>
          <div className="memorial-sheet-backdrop" onClick={() => setSheet(false)} />
          <div className="memorial-sheet" role="dialog" aria-modal="true" aria-label="Filtrar projetos">
            <span className="memorial-sheet-grip" />
            <div className="memorial-sheet-head"><h2>Filtrar</h2><button type="button" onClick={() => setFilters(EMPTY_FILTERS)}>Limpar</button></div>
            <div className="memorial-filter">
              <span>Tipo</span>
              <div className="memorial-chips">
                {types.map((type) => <Chip key={type} on={filters.types.includes(type)} onClick={() => setFilters((value) => ({ ...value, types: toggle(value.types, type) }))}>{type}</Chip>)}
              </div>
            </div>
            <div className="memorial-filter">
              <span>Área</span>
              <div className="memorial-chips">
                {areas.map((area, index) => <Chip key={area} dot={CHART_COLORS[index % CHART_COLORS.length]} on={filters.areas.includes(area)} onClick={() => setFilters((value) => ({ ...value, areas: toggle(value.areas, area) }))}>{area}</Chip>)}
              </div>
            </div>
            <div className="memorial-filter">
              <span>Resultado</span>
              <div className="memorial-chips">
                <Chip on={filters.result === "top10"} onClick={() => setFilters((value) => ({ ...value, result: value.result === "top10" ? "" : "top10" }))}>Top 10</Chip>
                <Chip on={filters.result === "photos"} onClick={() => setFilters((value) => ({ ...value, result: value.result === "photos" ? "" : "photos" }))}>Com fotos do evento</Chip>
              </div>
            </div>
            <button type="button" className="memorial-cta" onClick={() => setSheet(false)}>Ver {fmt(list.length)} {list.length === 1 ? "projeto" : "projetos"}</button>
          </div>
        </>
      ) : null}
    </div>
  );
}

function Chip({ on, onClick, children, dot }: { on: boolean; onClick: () => void; children: ReactNode; dot?: string }) {
  return <button type="button" className="memorial-chip" aria-pressed={on} onClick={onClick} style={dot ? { "--dot": dot } as CSSProperties : undefined}>{dot ? <i /> : null}{children}</button>;
}

const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/* ---------- M05 Detail ---------- */

function DetailScreen({ memorial }: { memorial: Memorial }) {
  const { id } = useParams();
  const project = memorial.projects.find((item) => String(item.id) === id);
  const [expanded, setExpanded] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const navigate = useNavigate();

  if (!project) {
    return (
      <div className="memorial-page">
        <TopBar />
        <div className="memorial-heading"><h1>Projeto não encontrado</h1><p>Este projeto não faz parte do memorial.</p></div>
        <Link to="/projetos" className="memorial-cta">Ver todos os projetos</Link>
      </div>
    );
  }

  const photos = photosOf(project, memorial);
  const { voters } = project;
  const sexTotal = voters.bySex.female + voters.bySex.male;
  const longText = project.description.length > 320;

  return (
    <div className="memorial-detail">
      <div className="memorial-detail-hero">
        <Cover project={project} memorial={memorial} eager />
        <div className="memorial-detail-bar">
          <button type="button" className="memorial-back" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/projetos"))} aria-label="Voltar"><ArrowLeft size={18} /></button>
          {project.rank <= 3 ? <span className="memorial-winner"><Trophy size={13} />{project.rank}º mais votado</span> : null}
        </div>
        <div className="memorial-detail-title">
          <span><span>{project.typeLabel}</span><span>{project.area}</span>{project.stage ? <span>{project.stage}</span> : null}</span>
          <h1>{project.name}</h1>
        </div>
      </div>
      <div className="memorial-detail-sheet">
        <div className="memorial-page">
          <div className="memorial-score">
            <div><b>{fmt(project.votes)}</b><small>votos de estudantes</small></div>
            <div><b>#{project.rank}</b><small>de {fmt(memorial.totals.projects)} · {pct(project.voteShare)} do total</small></div>
          </div>

          <p className="memorial-desc">{expanded || !longText ? project.description : `${project.description.slice(0, 300).trimEnd()}…`}</p>
          {longText ? <button type="button" className="memorial-desc-toggle" onClick={() => setExpanded((value) => !value)}>{expanded ? "Mostrar menos" : "Ler descrição completa"}</button> : null}

          <div className="memorial-facts">
            <div><span>Curso</span><b>{project.course ?? "Não indicado"}</b></div>
            <div><span>Equipa</span><b>{fmt(project.teamSize)} {project.teamSize === 1 ? "pessoa" : "pessoas"}</b></div>
            <div><span>Gostos</span><b><Heart size={11} /> {fmt(project.likes)}</b></div>
            <div><span>Comentários</span><b><MessageCircle size={11} /> {fmt(project.comments)}</b></div>
          </div>

          {photos.length ? (
            <>
              <section className="memorial-section-head"><h2>No evento</h2><span className="memorial-note">{photos.length} {photos.length === 1 ? "foto" : "fotos"}</span></section>
              <div className="memorial-photo-rail">
                {photos.map((photo, index) => <button key={photo.key} type="button" onClick={() => setViewer(index)} aria-label={photo.caption}><img src={photo.url} alt="" loading="lazy" /></button>)}
              </div>
            </>
          ) : null}

          {project.votes > 0 ? (
            <div className="memorial-panel">
              <div className="memorial-panel-head"><b>Quem votou</b><small>{fmt(project.votes)} votos</small></div>
              <SexSplit split={voters.bySex} />
              {sexTotal ? null : <p className="memorial-fine">Sem dados suficientes.</p>}
              <div className="memorial-panel-head" style={{ marginTop: 4 }}><b>Por curso</b></div>
              <Bars items={voters.byCourse} total={project.votes} />
              <div className="memorial-panel-head" style={{ marginTop: 4 }}><b>Por instituição e dia</b></div>
              <Stack items={voters.byInstitution} />
              <Stack items={voters.byDay} offset={2} />
              <p className="memorial-fine">O sexo é estimado pelo primeiro nome do estudante; o memorial mostra apenas totais, nunca quem votou.</p>
            </div>
          ) : null}

          {project.members.length ? (
            <>
              <section className="memorial-section-head"><h2>Equipa</h2><span className="memorial-note">{project.members.length} confirmados</span></section>
              <div className="memorial-team">
                {project.members.map((member, index) => (
                  <div key={`${member.name}-${index}`} style={{ animationDelay: `${Math.min(index, 8) * 0.05}s` }}>
                    <span className="memorial-avatar" style={{ "--team": member.isLeader ? "#d8784a" : CHART_COLORS[(index % 4) + 1] } as CSSProperties}>
                      {member.avatarUrl ? <img src={member.avatarUrl} alt="" loading="lazy" /> : member.initials}
                    </span>
                    <b>{titleCase(member.name)}</b>
                    <small>{member.isLeader ? "Líder" : "Membro"}</small>
                  </div>
                ))}
              </div>
            </>
          ) : null}

          {project.links.length ? (
            <div className="memorial-links">
              {project.links.map((link) => <a key={link.url} className="memorial-chip" href={link.url} target="_blank" rel="noreferrer noopener"><ExternalLink size={13} />{link.label}</a>)}
            </div>
          ) : null}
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

/* ---------- Charts ---------- */

function SexSplit({ split }: { split: MemorialSexSplit }) {
  const total = split.female + split.male;
  return (
    <>
      <div className="memorial-stack" role="img" aria-label={`Mulheres ${pct(share(split.female, total))}, homens ${pct(share(split.male, total))}`}>
        <span style={{ width: `${share(split.female, total) * 100}%`, background: "#d8784a" }} />
        <span style={{ width: `${share(split.male, total) * 100}%`, background: "#14171c", animationDelay: ".15s" }} />
      </div>
      <div className="memorial-sex">
        <div><b>{pct(share(split.female, total), 0)}</b><small>Mulheres · {fmt(split.female)}</small></div>
        <div><b>{pct(share(split.male, total), 0)}</b><small>Homens · {fmt(split.male)}</small></div>
      </div>
    </>
  );
}

function Bars({ items, total, links }: { items: { label: string; value: number; to?: string }[]; total?: number; links?: boolean }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  const sum = total ?? items.reduce((acc, item) => acc + item.value, 0);
  return (
    <div className="memorial-bars">
      {items.map((item, index) => {
        const inner = (
          <>
            <span className="memorial-bars-label"><i style={{ background: index === 0 ? "#d8784a" : CHART_COLORS[(index % 5) + 1] }} /><span>{item.label}</span><b>{fmt(item.value)} · {pct(share(item.value, sum), 0)}</b></span>
            <span className="memorial-bar"><span style={{ width: `${(item.value / max) * 100}%`, background: index === 0 ? "linear-gradient(90deg,#e8935a,#c96a3d)" : "#14171c", opacity: index === 0 ? 1 : Math.max(0.3, 0.85 - index * 0.1), animationDelay: `${index * 0.07}s` }} /></span>
          </>
        );
        return links && item.to ? <Link key={item.label} to={item.to}>{inner}</Link> : <div key={item.label}>{inner}</div>;
      })}
    </div>
  );
}

function Stack({ items, offset = 0 }: { items: MemorialCount[]; offset?: number }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (!total) return null;
  return (
    <>
      <div className="memorial-stack">
        {items.map((item, index) => <span key={item.label} style={{ width: `${share(item.value, total) * 100}%`, background: CHART_COLORS[(index + offset) % CHART_COLORS.length], animationDelay: `${index * 0.1}s` }} />)}
      </div>
      <div className="memorial-stack-legend">
        {items.map((item, index) => <span key={item.label}><i style={{ background: CHART_COLORS[(index + offset) % CHART_COLORS.length] }} />{item.label} <b>{pct(share(item.value, total), 0)}</b></span>)}
      </div>
    </>
  );
}

function Donut({ items, center }: { items: MemorialCount[]; center: string }) {
  const total = items.reduce((sum, item) => sum + item.value, 0) || 1;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="memorial-donut">
      <svg viewBox="0 0 120 120" role="img" aria-label="Distribuição por curso">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#f2eee8" strokeWidth="16" />
        {items.map((item, index) => {
          const length = (item.value / total) * circumference;
          const segment = <circle key={item.label} cx="60" cy="60" r={radius} fill="none" stroke={CHART_COLORS[index % CHART_COLORS.length]} strokeWidth="16"
            strokeDasharray={`${Math.max(0, length - 1.5)} ${circumference}`} strokeDashoffset={-offset} transform="rotate(-90 60 60)" />;
          offset += length;
          return segment;
        })}
        <text x="60" y="58" textAnchor="middle" className="memorial-donut-center" fill="#14171c">{center}</text>
        <text x="60" y="74" textAnchor="middle" fontSize="8.5" fill="#5d6570" fontFamily="Lexend">votantes</text>
      </svg>
      <div className="memorial-legend">
        {items.map((item, index) => <div key={item.label}><i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} /><span>{item.label}</span><b>{pct(item.value / total, 0)}</b></div>)}
      </div>
    </div>
  );
}

function Timeline({ memorial }: { memorial: Memorial }) {
  const active = memorial.stats.timeline.filter((point) => point.value > 0).map((point) => point.hour);
  const from = Math.max(0, Math.min(...active, 8));
  const to = Math.min(23, Math.max(...active, 18));
  const hours = Array.from({ length: to - from + 1 }, (_, index) => from + index);
  const days = memorial.event.days.map((day) => ({ label: day.label, points: hours.map((hour) => memorial.stats.timeline.find((point) => point.day === day.label && point.hour === hour)?.value ?? 0) }));
  const max = Math.max(1, ...days.flatMap((day) => day.points));
  const width = 320; const height = 130;
  const x = (index: number) => (hours.length > 1 ? (index / (hours.length - 1)) * width : 0);
  const y = (value: number) => height - 8 - (value / max) * (height - 22);
  const path = (points: number[]) => points.map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  const peak = days.flatMap((day) => day.points.map((value, index) => ({ day: day.label, hour: hours[index]!, value }))).sort((a, b) => b.value - a.value)[0];
  const colors = ["#d8784a", "#14171c"];

  return (
    <div className="memorial-panel">
      <div className="memorial-panel-head"><b>Votos ao longo do dia</b><small>hora de Luanda</small></div>
      <div className="memorial-line">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Votos por hora nos dois dias">
          {[0.25, 0.5, 0.75].map((line) => <line key={line} x1="0" x2={width} y1={y(max * line)} y2={y(max * line)} stroke="#f0ebe3" />)}
          {days.map((day, index) => (
            <g key={day.label}>
              {index === 0 ? <path d={`${path(day.points)} L${width},${height - 8} L0,${height - 8} Z`} fill="#d8784a1f" /> : null}
              <path d={path(day.points)} fill="none" stroke={colors[index % 2]} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" style={{ animation: `mDraw 1.6s ${index * 0.3}s cubic-bezier(.2,.8,.2,1) both` }} />
            </g>
          ))}
        </svg>
      </div>
      <div className="memorial-line-legend"><span>{from}h</span><span>{Math.round((from + to) / 2)}h</span><span>{to}h</span></div>
      <div className="memorial-stack-legend">
        {days.map((day, index) => <span key={day.label}><i style={{ background: colors[index % 2] }} />{day.label} <b>{fmt(day.points.reduce((sum, value) => sum + value, 0))}</b></span>)}
      </div>
      {peak ? <p className="memorial-fine">Pico às {peak.hour}h do {peak.day}, com {fmt(peak.value)} votos numa hora.</p> : null}
    </div>
  );
}

/* ---------- M06 / M07 Numbers ---------- */

function NumbersScreen({ memorial }: { memorial: Memorial }) {
  const tabs = ["Projeto", "Curso", "Instituição"] as const;
  const [tab, setTab] = useState(0);
  const { stats, totals } = memorial;
  const topProjects = memorial.projects.slice(0, 8).map((project) => ({ label: project.name, value: project.votes, to: `/projetos/${project.id}` }));
  const femaleFavourite = useMemo(() => favouriteBy(memorial.projects, "female"), [memorial.projects]);
  const maleFavourite = useMemo(() => favouriteBy(memorial.projects, "male"), [memorial.projects]);

  return (
    <div className="memorial-page">
      <TopBar />
      <div className="memorial-heading">
        <small>{fmt(totals.votes)} votos de {fmt(totals.voters)} estudantes</small>
        <h1>Os números do evento</h1>
      </div>
      <div className="memorial-segment" role="group" aria-label="Agrupar votos">
        <i style={{ transform: `translateX(${tab * 100}%)` }} />
        {tabs.map((label, index) => <button key={label} type="button" aria-pressed={tab === index} onClick={() => setTab(index)}>{label}</button>)}
      </div>

      {tab === 0 ? (
        <div className="memorial-panel" key="p">
          <div className="memorial-panel-head"><b>Votos por projeto</b><small>top 8 de {fmt(totals.projects)}</small></div>
          <Bars items={topProjects} total={totals.votes} links />
          <Link to="/projetos" className="memorial-desc-toggle">Ver todos os projetos</Link>
        </div>
      ) : null}
      {tab === 1 ? (
        <div className="memorial-panel" key="c">
          <div className="memorial-panel-head"><b>Votantes por curso</b><small>{fmt(totals.voterCourses)} cursos</small></div>
          <Donut items={stats.byCourse} center={fmt(totals.voters)} />
        </div>
      ) : null}
      {tab === 2 ? (
        <div className="memorial-panel" key="i">
          <div className="memorial-panel-head"><b>Votantes por instituição</b><small>{fmt(totals.institutions)} instituições</small></div>
          <Bars items={stats.byInstitution} total={totals.voters} />
        </div>
      ) : null}

      <Timeline memorial={memorial} />

      <div className="memorial-panel">
        <div className="memorial-panel-head"><b>Votos por dia</b><small>{fmt(totals.votes)} no total</small></div>
        <Stack items={stats.byDay} />
      </div>

      <div className="memorial-panel">
        <div className="memorial-panel-head"><b>Quem votou</b><span className="memorial-note">estimativa</span></div>
        <SexSplit split={stats.bySex} />
        {femaleFavourite && maleFavourite ? (
          <div className="memorial-facts">
            <div><span>Preferido delas</span><b>{femaleFavourite.name}</b></div>
            <div><span>Preferido deles</span><b>{maleFavourite.name}</b></div>
          </div>
        ) : null}
        <p className="memorial-fine">{stats.sexNote} Nenhum voto individual é mostrado.</p>
      </div>

      <div className="memorial-kpis">
        <div className="memorial-kpi"><b>{(totals.votes / Math.max(1, totals.voters)).toLocaleString("pt-PT", { maximumFractionDigits: 1 })}</b><span>votos por estudante</span></div>
        <div className="memorial-kpi"><b>{fmt(totals.likes)}</b><span>gostos</span></div>
        <div className="memorial-kpi"><b>{fmt(totals.comments)}</b><span>comentários</span></div>
        <div className="memorial-kpi"><b>{fmt(totals.speakers)}</b><span>palestrantes</span></div>
      </div>
    </div>
  );
}

function favouriteBy(projects: MemorialProject[], sex: "female" | "male") {
  return [...projects].sort((a, b) => b.voters.bySex[sex] - a.voters.bySex[sex])[0];
}

/* ---------- M08 Awards ---------- */

function AwardsScreen({ memorial }: { memorial: Memorial }) {
  const [first, second, third] = memorial.projects;
  const rest = memorial.projects.slice(3, 15);
  const mostLiked = [...memorial.projects].sort((a, b) => b.likes - a.likes)[0];
  const mostDiscussed = [...memorial.projects].sort((a, b) => b.comments - a.comments)[0];
  const biggestTeam = [...memorial.projects].sort((a, b) => b.members.length - a.members.length)[0];

  const podium = [
    { project: second, place: 2 },
    { project: first, place: 1 },
    { project: third, place: 3 },
  ].filter((item): item is { project: MemorialProject; place: number } => Boolean(item.project));

  return (
    <div className="memorial-page">
      <TopBar />
      <div className="memorial-heading">
        <small>Votação dos estudantes</small>
        <h1>Prémios do público</h1>
        <p>A classificação final pela votação dos estudantes durante os dois dias do evento.</p>
      </div>
      <div className="memorial-podium">
        {podium.map(({ project, place }) => (
          <Link key={project.id} to={`/projetos/${project.id}`}>
            <span className="memorial-podium-photo" style={{ animationDelay: `${0.3 + place * 0.1}s` }}><Cover project={project} memorial={memorial} eager /></span>
            <b>{project.name}</b>
            <small>{fmt(project.votes)} votos</small>
            <span className={`memorial-step is-${place}`}>{place}</span>
          </Link>
        ))}
      </div>

      <section className="memorial-section-head"><h2>Destaques</h2></section>
      <div className="memorial-facts">
        {mostLiked ? <Link to={`/projetos/${mostLiked.id}`}><span>Mais gostos</span><b>{mostLiked.name}</b><small className="memorial-fine">{fmt(mostLiked.likes)} gostos</small></Link> : null}
        {mostDiscussed ? <Link to={`/projetos/${mostDiscussed.id}`}><span>Mais comentado</span><b>{mostDiscussed.name}</b><small className="memorial-fine">{fmt(mostDiscussed.comments)} comentários</small></Link> : null}
        {biggestTeam ? <Link to={`/projetos/${biggestTeam.id}`}><span>Maior equipa</span><b>{biggestTeam.name}</b><small className="memorial-fine">{fmt(biggestTeam.members.length)} membros</small></Link> : null}
        <Link to="/numeros"><span>Participação</span><b>{fmt(memorial.totals.voters)} estudantes</b><small className="memorial-fine">{fmt(memorial.totals.votes)} votos</small></Link>
      </div>

      <section className="memorial-section-head"><h2>Classificação</h2><Link to="/projetos">Todos</Link></section>
      <div className="memorial-ranking">
        {rest.map((project, index) => (
          <Link key={project.id} to={`/projetos/${project.id}`} style={{ animationDelay: `${index * 0.04}s` }}>
            <span>{project.rank}</span><b>{project.name}</b><em>{fmt(project.votes)}</em>
          </Link>
        ))}
      </div>
    </div>
  );
}

/* ---------- M09 / M10 Gallery ---------- */

function GalleryScreen({ memorial }: { memorial: Memorial }) {
  const moments = useMemo(() => ["", ...new Set(memorial.photos.map((photo) => photo.moment))], [memorial.photos]);
  const [moment, setMoment] = useState("");
  const photos = moment ? memorial.photos.filter((photo) => photo.moment === moment) : memorial.photos;
  const [index, setIndex] = useState(0);
  const [previous, setPrevious] = useState<number | null>(null);
  const [viewer, setViewer] = useState(false);
  const safeIndex = Math.min(index, photos.length - 1);
  const go = (next: number) => { setPrevious(safeIndex); setIndex((next + photos.length) % photos.length); };
  const prev = () => go(safeIndex - 1);
  const next = () => go(safeIndex + 1);
  const swipe = useSwipe(prev, next);
  useArrowKeys(prev, next, !viewer);
  const current = photos[safeIndex];

  useEffect(() => { setIndex(0); setPrevious(null); }, [moment]);
  useEffect(() => {
    if (viewer) return;
    const timer = window.setTimeout(next, 6000);
    return () => window.clearTimeout(timer);
  });

  if (!current) return null;
  const before = previous !== null ? photos[previous] : undefined;

  return (
    <section className="memorial-gallery">
      <div className="memorial-gallery-inner">
        <TopBar dark tag={`${fmt(memorial.photos.length)} FOTOS`} />
        <div className="memorial-heading"><small style={{ color: "#ffffffa6" }}>{memorial.event.edition} · {memorial.event.venue}</small><h1>Galeria do evento</h1></div>
        <div className="memorial-chips is-scroll" role="group" aria-label="Momentos">
          {moments.map((item) => <button key={item || "all"} type="button" className="memorial-chip is-dark" aria-pressed={moment === item} onClick={() => setMoment(item)}>{item ? momentLabel(item) : "Todas"}</button>)}
        </div>

        <div className="memorial-stage" {...swipe.handlers} onClick={() => { if (Math.abs(swipe.dx) < 6) setViewer(true); }}>
          {before && before.key !== current.key ? <div className="memorial-layer" key={`b-${before.key}`}><img src={before.url} alt="" /></div> : null}
          <div className="memorial-layer" key={current.key} style={{ animation: before ? "mCircle 1s cubic-bezier(.7,0,.2,1) both" : undefined }}>
            <img src={current.url} alt={current.caption} style={{ transform: `translateX(${swipe.dx * 0.3}px) scale(1.04)` }} />
          </div>
          <button type="button" className="memorial-stage-nav is-prev" onClick={(event) => { event.stopPropagation(); prev(); }} aria-label="Foto anterior"><ChevronLeft size={18} /></button>
          <button type="button" className="memorial-stage-nav is-next" onClick={(event) => { event.stopPropagation(); next(); }} aria-label="Próxima foto"><ChevronRight size={18} /></button>
          <div className="memorial-stage-copy">
            <span>{momentLabel(current.moment).toUpperCase()}{current.projectName ? ` · ${current.projectName.toUpperCase()}` : ""}</span>
            <b>{current.caption}</b>
            <small>{current.detail}</small>
          </div>
        </div>
        <div className="memorial-progress"><span style={{ width: `${((safeIndex + 1) / photos.length) * 100}%` }} /></div>
        <Strip photos={photos} index={safeIndex} onPick={go} />
      </div>
      {viewer ? <PhotoViewer photos={photos} index={safeIndex} onIndex={(value) => { setPrevious(null); setIndex(value); }} onClose={() => setViewer(false)} memorial={memorial} /> : null}
    </section>
  );
}

function Strip({ photos, index, onPick }: { photos: MemorialPhoto[]; index: number; onPick: (index: number) => void }) {
  return (
    <div className="memorial-strip">
      <div style={{ transform: `translateX(${-(index * 62 + 27)}px)` }}>
        {photos.map((photo, dot) => (
          <button key={photo.key} type="button" onClick={(event) => { event.stopPropagation(); onPick(dot); }} aria-label={photo.caption} aria-current={dot === index}
            style={{ transform: dot === index ? "scale(1.08)" : "scale(.9)", opacity: dot === index ? 1 : 0.5, boxShadow: dot === index ? "0 0 0 2px #fff" : "none" }}>
            <img src={photo.url} alt="" loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
}

function PhotoViewer({ photos, index, onIndex, onClose, memorial }: { photos: MemorialPhoto[]; index: number; onIndex: (index: number) => void; onClose: () => void; memorial: Memorial }) {
  const prev = () => onIndex((index - 1 + photos.length) % photos.length);
  const next = () => onIndex((index + 1) % photos.length);
  const swipe = useSwipe(prev, next);
  useArrowKeys(prev, next);
  useEffect(() => {
    const handle = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", handle);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", handle); document.body.style.overflow = overflow; };
  }, [onClose]);
  const photo = photos[index];
  if (!photo) return null;
  const project = photo.submissionId ? memorial.projects.find((item) => item.id === photo.submissionId) : undefined;

  return (
    <div className="memorial-viewer" role="dialog" aria-modal="true" aria-label={photo.caption}>
      <div className="memorial-viewer-top">
        <span>{index + 1} / {photos.length} · {momentLabel(photo.moment)}</span>
        <button type="button" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
      </div>
      <div className="memorial-viewer-photo" {...swipe.handlers}>
        <img key={photo.key} src={photo.url} alt={photo.caption} style={{ transform: `translateX(${swipe.dx}px)` }} />
      </div>
      <div className="memorial-viewer-copy">
        <b>{photo.caption}</b>
        <p>{photo.detail}</p>
        {project ? <Link to={`/projetos/${project.id}`} onClick={onClose}>Ver projeto {project.name}<ArrowRight size={13} /></Link> : null}
      </div>
      <Strip photos={photos} index={index} onPick={onIndex} />
    </div>
  );
}
