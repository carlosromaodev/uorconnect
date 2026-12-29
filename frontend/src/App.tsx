import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Suspense, lazy, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  getSaasShowcaseHref,
  isAdminAppHost,
  isSaasShowcaseHost,
} from "@/lib/runtime-hosts";
import "./desktop-navigation-motion.css";

const queryClient = new QueryClient();

/** The event is over: its public pages became the memorial. */
const MEMORIAL_PATHS = ["/inicio", "/descobrir", "/projetos", "/projetos/:id", "/numeros", "/premios", "/galeria"];
const RETIRED_EVENT_PATHS = [
  "/agenda", "/cursos", "/cursos/*", "/regras", "/sobre", "/palestrantes", "/faq", "/guia", "/ao-vivo",
  "/votacao-ao-vivo", "/votacoes/*", "/desafio/*", "/desafios",
  "/desafios/*", "/formadores/*",
];
const LazyAnalyticsProvider = lazy(() =>
  import("./components/analytics/AnalyticsProvider").then((module) => ({ default: module.AnalyticsProvider })),
);

const MemorialApp = lazy(() => import("./features/memorial/MemorialApp"));
const Submeter = lazy(() => import("./pages/Submeter"));
const SubmissionReceipt = lazy(() => import("./pages/SubmissionReceipt"));
const CompletarPerfil = lazy(() => import("./pages/CompletarPerfil"));
const Inscricoes = lazy(() => import("./features/feira/Inscricoes"));
const FeiraShell = lazy(() => import("./features/feira/FeiraShell"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Admin = lazy(() => import("./pages/Admin"));
const AdminLoginPage = lazy(() => import("./pages/AdminLoginPage"));
const Login = lazy(() => import("./pages/Login"));
const SaasShowcase = lazy(() => import("./pages/SaasShowcase"));
const PublicValidation = lazy(() => import("./pages/PublicValidation"));
const TeamInvitation = lazy(() => import("./pages/TeamInvitation"));
const NumberedTeamInvitation = lazy(() => import("./pages/NumberedTeamInvitation"));
const TeamCredentialInvitation = lazy(() => import("./features/nucleus/NucleusInvitation"));
const TeamMemberProfile = lazy(() => import("./pages/TeamMemberProfile"));
const ProductGateway = lazy(() => import("./pages/ProductGateway"));

function RouteFallback() {
  return (
    <div className="min-h-[42vh] px-4 pt-6">
      <div className="mx-auto w-full max-w-5xl">
        <div className="site-loading-bar" role="status" aria-label="A carregar página">
          <span className="site-loading-bar__track">
            <span className="site-loading-bar__progress" />
          </span>
          <span className="site-loading-bar__label">A carregar UOR Connect</span>
        </div>
      </div>
    </div>
  );
}

function AnalyticsShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  if (pathname.startsWith("/equipa/vagas/")) return <>{children}</>;
  return (
    <Suspense fallback={<>{children}</>}>
      <LazyAnalyticsProvider>{children}</LazyAnalyticsProvider>
    </Suspense>
  );
}

function ScrollToTopOnRouteChange() {
  const { pathname, search } = useLocation();

  useEffect(() => {
    if (typeof window === "undefined" || !("scrollRestoration" in window.history)) return;

    const previousScrollRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";

    return () => {
      window.history.scrollRestoration = previousScrollRestoration;
    };
  }, []);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;

    const scrollToTop = () => {
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;

      try {
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      } catch {
        try {
          window.scrollTo(0, 0);
        } catch (error) {
          void error;
        }
      }
    };

    scrollToTop();
    const frameId = window.requestAnimationFrame(scrollToTop);

    return () => window.cancelAnimationFrame(frameId);
  }, [pathname, search]);

  return null;
}

function SaasShowcaseRedirect() {
  const location = useLocation();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isSaasShowcaseHost(window.location.hostname)) return;

    const targetPath = location.pathname.replace(/^\/plataforma/, "") || "/";
    const href = getSaasShowcaseHref(`${targetPath}${location.search}${location.hash}`);
    window.location.replace(href);
  }, [location.hash, location.pathname, location.search]);

  return null;
}

function AdminAppRedirect() {
  const location = useLocation();

  useEffect(() => {
    if (location.pathname === "/admin") return;
    window.location.replace(`/admin${location.search}${location.hash}`);
  }, [location.hash, location.pathname, location.search]);

  return null;
}

const DESKTOP_NAVIGATION_MOTION = "(min-width: 1024px) and (prefers-reduced-motion: no-preference)";

function DesktopRouteEntrance({ pathname, enabled, target }: {
  pathname: string;
  enabled: boolean;
  target: RefObject<HTMLElement>;
}) {
  const previousPath = useRef(pathname);

  useLayoutEffect(() => {
    const changed = previousPath.current !== pathname;
    previousPath.current = pathname;
    const surface = target.current;
    if (!changed || !enabled || !surface?.animate) return;
    const motion = window.matchMedia(DESKTOP_NAVIGATION_MOTION);
    if (!motion.matches) return;

    // Keep existing router and scroll timing; avoid transforms that re-anchor fixed UI.
    const entrance = surface.animate(
      [{ opacity: 0.72 }, { opacity: 1 }],
      { id: "uor-desktop-page-entry", duration: 230, easing: "cubic-bezier(0.2, 0.7, 0.25, 1)" },
    );
    const handlePreferenceChange = () => { if (!motion.matches) entrance.cancel(); };
    motion.addEventListener("change", handlePreferenceChange);
    return () => {
      motion.removeEventListener("change", handlePreferenceChange);
      entrance.cancel();
    };
  }, [enabled, pathname, target]);
  return null;
}

const AppContent = () => {
  const { pathname } = useLocation();
  const routeSurface = useRef<HTMLElement>(null);
  const hostname = typeof window !== "undefined" ? window.location.hostname : "";
  const adminAppHost = isAdminAppHost(hostname);
  const saasShowcaseHost = isSaasShowcaseHost(hostname);
  return (
    <div className="uor-app-shell flex min-h-screen flex-col">
      <main className="flex-1" ref={routeSurface}>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            {adminAppHost ? (
              <>
                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="*" element={<AdminAppRedirect />} />
              </>
            ) : (
              <>
                <Route path="/" element={saasShowcaseHost ? <SaasShowcase /> : <MemorialApp />} />
                {MEMORIAL_PATHS.map((path) => <Route key={path} path={path} element={<MemorialApp />} />)}
                {RETIRED_EVENT_PATHS.map((path) => <Route key={path} path={path} element={<Navigate to="/inicio" replace />} />)}
                <Route path="/projeto/:slug" element={<Navigate to="/projetos" replace />} />

                <Route element={<FeiraShell />}>
                  <Route path="/inscricao" element={<Submeter />} />
                  <Route path="/submeter" element={<Submeter />} />
                  <Route path="/inscricoes" element={<Navigate to="/minha-area" replace />} />
                  <Route path="/minha-area" element={<Inscricoes />} />
                  <Route path="/minha-area/projetos/:projectId" element={<Inscricoes />} />
                  <Route path="/submissoes/:id" element={<SubmissionReceipt />} />
                  <Route path="/equipa/vagas/:token" element={<NumberedTeamInvitation />} />
                  <Route path="/equipa/:token" element={<TeamInvitation />} />
                  <Route path="/completar-perfil" element={<CompletarPerfil />} />
                </Route>
                <Route path="/login" element={<Login />} />
                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/equipa/credencial/:token" element={<TeamCredentialInvitation />} />
                <Route path="/equipa/convite/:token" element={<TeamCredentialInvitation />} />
                <Route path="/equipa/perfil/:slug" element={<TeamMemberProfile />} />
                <Route path="/validar/:token" element={<PublicValidation />} />
                <Route path="/eventos" element={<ProductGateway product="events" />} />
                <Route path="/eventos/*" element={<ProductGateway product="events" />} />
                <Route path="/direcao" element={<ProductGateway product="direction" />} />
                <Route path="/direcao/*" element={<ProductGateway product="direction" />} />

                <Route path="/plataforma" element={<SaasShowcaseRedirect />} />
                <Route path="/plataforma/*" element={<SaasShowcaseRedirect />} />
                <Route path="*" element={<NotFound />} />
              </>
            )}
          </Routes>
          <DesktopRouteEntrance
            pathname={pathname}
            enabled={!adminAppHost && !saasShowcaseHost && (
              pathname === "/" ||
              MEMORIAL_PATHS.includes(pathname) ||
              /^\/(projetos|submissoes|minha-area\/projetos)\/[^/]+$/.test(pathname) ||
              ["/inscricao", "/submeter", "/minha-area", "/completar-perfil", "/login"].includes(pathname)
            )}
            target={routeSurface}
          />
        </Suspense>
      </main>
    </div>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Sonner />
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ScrollToTopOnRouteChange />
        <AnalyticsShell>
          <AppContent />
        </AnalyticsShell>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
