import { lazy, Suspense, useLayoutEffect } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminAuthProvider } from "@/hooks/use-admin-auth-state";
import { MuteProvider } from "@/context/MuteContext";
import { Layout } from "@/components/Layout";
import { PageTransitionProvider } from "@/components/PageTransition";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PageLoader } from "@/components/PageLoader";
import { SmoothScrollProvider } from "@/components/SmoothScroll";
import { Preloader } from "@/components/Preloader";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const Home          = lazy(() => import("@/pages/Home"));
const Work          = lazy(() => import("@/pages/Work"));
const ProjectDetail = lazy(() => import("@/pages/ProjectDetail"));
const Careers       = lazy(() => import("@/pages/Careers"));
const About         = lazy(() => import("@/pages/About"));
const Contact       = lazy(() => import("@/pages/Contact"));
const Admin         = lazy(() => import("@/pages/Admin"));
const TermsOfUse    = lazy(() => import("@/pages/TermsOfUse"));
const PrivacyPolicy = lazy(() => import("@/pages/PrivacyPolicy"));
const NotFound      = lazy(() => import("@/pages/not-found"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: 3,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
    },
  },
});

function Router() {
  return (
    <PageTransitionProvider>
      <Layout>
        <ErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <Switch>
            <Route path="/" component={Home} />
            <Route path="/work" component={Work} />
            <Route path="/work/:slug" component={ProjectDetail} />
            <Route path="/careers" component={Careers} />
            <Route path="/about" component={About} />
            <Route path="/contact" component={Contact} />
            <Route path="/osadmin" component={Admin} />
            <Route path="/terms-of-use" component={TermsOfUse} />
            <Route path="/privacy-policy" component={PrivacyPolicy} />
            <Route component={NotFound} />
            </Switch>
          </Suspense>
        </ErrorBoundary>
      </Layout>
    </PageTransitionProvider>
  );
}

function AppShell() {
  return (
    <>
      {/*
       * Preloader is rendered UNCONDITIONALLY and never unmounted.
       * See the white-flash fix notes in Preloader.tsx (CAUSE 4) for why.
       * The component is self-contained and manages its own show/hide state.
       */}
      <Preloader />
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <Router />
      </WouterRouter>
    </>
  );
}

function App() {
  // Double-rAF visibility lift
  // ─────────────────────────────────────────────────────────────────────────
  // useLayoutEffect fires synchronously after React commits the DOM but BEFORE
  // the browser paints. Simply calling `body.style.visibility = "visible"` here
  // means the very first browser paint reveals the page — but the GPU compositor
  // layer for <body> may not have its dark colors fully flushed yet (especially
  // on Chrome/Windows and mobile Safari with hardware acceleration), producing an
  // intermittent single-frame white flash.
  //
  // The double-rAF defers the visibility lift by exactly two browser paint cycles:
  //
  //   [useLayoutEffect runs]
  //     → rAF₁ registered
  //   [browser paint #1 — visibility:hidden, html=#000 visible, body invisible]
  //     → rAF₁ callback fires → rAF₂ registered
  //   [browser paint #2 — still visibility:hidden]
  //     → rAF₂ callback fires → visibility = "visible"
  //   [browser paint #3 — first VISIBLE frame, GPU layers fully initialized]
  //
  // By paint #3 the GPU compositor has already composited two dark frames, so
  // all layers are initialized with the correct (dark) colors. No white flash
  // can appear at this point.
  //
  // The 2-frame delay (~33ms on 60 fps) is imperceptible: when the preloader is
  // shown it runs for ~2.5 s; when it is bypassed (return visits), the user sees
  // the html's black background during those 33ms — a black screen, not white.
  useLayoutEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        document.body.style.visibility = "visible";
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AdminAuthProvider>
          <MuteProvider>
            <SmoothScrollProvider>
              <AppShell />
            </SmoothScrollProvider>
          </MuteProvider>
        </AdminAuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
