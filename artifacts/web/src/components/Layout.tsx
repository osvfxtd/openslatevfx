import { useLocation } from "wouter";
import { useState, useEffect, useRef, lazy, Suspense } from "react";
import gsap from "gsap";
import { cn } from "@/lib/utils";
import { Menu, X, ArrowUp, Linkedin, Mail, MapPin } from "lucide-react";
import { MusicToggle } from "./MusicToggle";
import { BackgroundMusic } from "./BackgroundMusic";
import { CONTACT_EMAIL } from "@/lib/constants";
import { usePageTransition } from "./PageTransition";
import { useSiteSettings } from "@/hooks/useSiteData";
import { useIsMobile } from "@/hooks/useIsMobile";
import { OptimizedImage } from "@/components/OptimizedImage";

// Lazy-load DarkBackground so it splits into its own async chunk and does not
// block the initial JS parse / first paint. Three.js itself is imported inside
// DarkBackground only on desktop + WebGL, so phones never download it.
const DarkBackground = lazy(() =>
  import("./DarkBackground").then((m) => ({ default: m.DarkBackground }))
);

// focus-trap-react (+ focus-trap + tabbable, ~100 kB of source) is only needed
// while the mobile slide-out menu is open. Load it as a separate chunk so it is
// off the critical path, and only wrap the panel with it on phone viewports —
// on desktop the panel is `md:hidden` and the trap was always inactive anyway.
const FocusTrap = lazy(() => import("focus-trap-react"));

const NAV_LINKS = [
  { href: "/", label: "Home", desc: "Welcome" },
  { href: "/work", label: "Work", desc: "Our Projects" },
  { href: "/about", label: "About", desc: "Who We Are" },
  { href: "/careers", label: "Careers", desc: "Join the Team" },
  { href: "/contact", label: "Contact", desc: "Say Hello" },
];

const VimeoIcon = ({ size = 18 }: { size?: number }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M23.977 6.416c-.105 2.338-1.739 5.543-4.894 9.609-3.268 4.247-6.026 6.37-8.29 6.37-1.409 0-2.578-1.294-3.553-3.881L5.322 11.4C4.603 8.816 3.834 7.522 3.01 7.522c-.179 0-.806.378-1.881 1.132L0 7.197a315.065 315.065 0 003.501-3.128C5.08 2.701 6.266 1.984 7.055 1.91c1.867-.18 3.016 1.1 3.447 3.838.465 2.953.789 4.789.971 5.507.539 2.45 1.131 3.674 1.776 3.674.502 0 1.256-.796 2.265-2.385 1.004-1.589 1.54-2.797 1.612-3.628.144-1.371-.395-2.061-1.614-2.061-.574 0-1.167.121-1.777.391 1.186-3.868 3.434-5.757 6.762-5.637 2.473.07 3.628 1.673 3.493 4.797z"/>
  </svg>
);

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const { navigateTo } = usePageTransition();
  const settings = useSiteSettings();
  const isMobile = useIsMobile();
  const logoUrl = settings.logo_url || `${import.meta.env.BASE_URL}logo.png`;
  /* ── Glass effect + back-to-top: native scroll listener ── */
  useEffect(() => {
    const onNativeScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop;
      setScrolled(y > 60);
      setShowBackToTop(y > 300);
    };
    window.addEventListener("scroll", onNativeScroll, { passive: true });
    return () => window.removeEventListener("scroll", onNativeScroll);
  }, []);

  /* ── Close mobile menu on route change ── */
  useEffect(() => {
    setMobileOpen(false);
  }, [location]);

  /* ── Lock body scroll when mobile menu is open ── */
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobileOpen]);

  /* ── Close mobile menu on Escape ── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const backToTopRef    = useRef<HTMLButtonElement>(null);
  const backToTopTlRef  = useRef<gsap.core.Timeline | null>(null);

  const handleBackToTop = () => {
    // ── Haptic feedback on mobile (Vibration API) ──────────────────
    // Short double-pulse that mimics a native "tap confirmed" feel.
    if ("vibrate" in navigator) {
      navigator.vibrate([8, 40, 12]);
    }

    // ── Button pulse animation ─────────────────────────────────────
    // Kill any in-progress timeline from a previous rapid click before
    // starting a new one so tweens never stack on the same element.
    if (backToTopRef.current) {
      backToTopTlRef.current?.kill();
      backToTopTlRef.current = gsap.timeline()
        .to(backToTopRef.current, {
          scale: 0.82,
          duration: 0.1,
          ease: "power2.in",
        })
        .to(backToTopRef.current, {
          scale: 1.12,
          duration: 0.18,
          ease: "back.out(2.5)",
        })
        .to(backToTopRef.current, {
          scale: 1,
          duration: 0.22,
          ease: "power2.out",
        });
    }

    // ── GSAP-powered smooth scroll ─────────────────────────────────
    // Animates document.documentElement.scrollTop with an expo ease so
    // the scroll decelerates gracefully — much smoother than the browser's
    // native "smooth" which has no configurable easing.
    const startY = window.scrollY || document.documentElement.scrollTop;
    if (startY === 0) return;

    const proxy = { y: startY };
    gsap.to(proxy, {
      y: 0,
      duration: Math.min(1.4, 0.6 + startY / 3000), // longer pages scroll longer
      ease: "expo.inOut",
      onUpdate() {
        window.scrollTo(0, proxy.y);
      },
    });
  };

  return (
    <div className="min-h-screen flex flex-col relative">
      {/* Black fallback div ensures the background is always dark while
          the Three.js chunk is loading — never shows a white/transparent gap */}
      <Suspense fallback={<div className="fixed inset-0 -z-10" style={{ background: "#000" }} />}>
        <DarkBackground />
      </Suspense>

      {/* ── Navbar ── */}
      <header
        className={cn(
          "fixed top-0 left-0 right-0 z-50 px-4 sm:px-8 py-2 sm:py-2.5 transition-all duration-500",
          scrolled
            ? "bg-[rgba(4,4,4,0.90)] border-b border-white/8 shadow-[0_4px_24px_rgba(0,0,0,0.50)] backdrop-blur-md"
            : "bg-[rgba(4,4,4,0.80)] backdrop-blur-md border-b border-white/5 md:bg-transparent md:backdrop-blur-none md:border-transparent"
        )}
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between">

          {/* Logo */}
          <button
            onClick={() => navigateTo("/")}
            className="flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
          >
            <OptimizedImage
              src={logoUrl}
              alt="Openslate Logo"
              className="h-8 w-8 object-contain"
              loading="eager"
              fetchPriority="high"
            />
            <span className="text-lg tracking-[0.12em] text-primary" style={{ fontFamily: "'Roboto', sans-serif", fontWeight: 400 }}>
              Open Slate
            </span>
          </button>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-1">
            {NAV_LINKS.map((link) => {
              const active =
                location === link.href ||
                (link.href !== "/" && location.startsWith(link.href));
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => { e.preventDefault(); navigateTo(link.href); }}
                  className={cn(
                    "relative px-4 py-2 rounded-full text-xs font-nav font-medium tracking-[0.18em] uppercase transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    active
                      ? "text-primary bg-primary/10"
                      : "text-white/50 hover:text-white hover:bg-white/5"
                  )}
                >
                  {link.label}
                  {active && (
                    <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-primary" />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Mobile hamburger */}
          <button
            className="md:hidden relative z-[60] p-2 text-muted-foreground hover:text-white transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
          >
            <span
              className={cn(
                "absolute inset-0 flex items-center justify-center transition-all duration-300",
                mobileOpen ? "opacity-100 rotate-0 scale-100" : "opacity-0 rotate-90 scale-75"
              )}
            >
              <X size={22} />
            </span>
            <span
              className={cn(
                "flex items-center justify-center transition-all duration-300",
                mobileOpen ? "opacity-0 -rotate-90 scale-75" : "opacity-100 rotate-0 scale-100"
              )}
            >
              <Menu size={22} />
            </span>
          </button>
        </div>
      </header>

      {/* ── Mobile menu — slide in from right ── */}
      {/* Backdrop */}
      <div
        className={cn(
          "fixed inset-0 z-40 md:hidden transition-opacity duration-400",
          mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        )}
        style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      {/* Slide panel — wrapped in FocusTrap so keyboard users cannot tab outside the open menu */}
      {(() => {
      const mobilePanel = (
      <div
        className={cn(
          "fixed top-0 right-0 bottom-0 z-50 w-72 md:hidden flex flex-col transition-transform duration-400 ease-[cubic-bezier(0.32,0.72,0,1)]",
          mobileOpen ? "translate-x-0" : "translate-x-full"
        )}
        style={{ background: "rgba(4, 6, 18, 0.98)", borderLeft: "1px solid rgba(255,255,255,0.07)" }}
        aria-hidden={!mobileOpen}
      >
        {/* Panel header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/8">
          <span className="text-xs tracking-[0.22em] uppercase text-primary" style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 600 }}>
            Menu
          </span>
          <button
            className="p-3 -m-1.5 text-white/50 hover:text-white transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        {/* Nav links */}
        <nav className="flex flex-col px-6 pt-8 gap-1 flex-1">
          {NAV_LINKS.map((link, i) => {
            const active =
              location === link.href ||
              (link.href !== "/" && location.startsWith(link.href));
            return (
              <button
                key={link.href}
                onClick={() => {
                  setMobileOpen(false);
                  navigateTo(link.href);
                }}
                className={cn(
                  "group flex items-center gap-3 w-full text-left px-4 py-4 rounded-xl text-base font-nav font-medium tracking-[0.18em] uppercase transition-all duration-200",
                  active
                    ? "text-primary bg-primary/10"
                    : "text-white/50 hover:text-white hover:bg-white/5"
                )}
                style={{
                  transform: mobileOpen ? "translateX(0)" : "translateX(20px)",
                  opacity: mobileOpen ? 1 : 0,
                  transition: mobileOpen
                    ? `color 200ms, background 200ms, transform 350ms cubic-bezier(0.32,0.72,0,1) ${i * 50 + 80}ms, opacity 350ms ease ${i * 50 + 80}ms`
                    : "color 200ms, background 200ms, transform 350ms cubic-bezier(0.32,0.72,0,1), opacity 350ms ease",
                }}
              >
                {active && <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
                {link.label}
              </button>
            );
          })}
        </nav>

        {/* Panel footer */}
        <div className="px-6 py-6 border-t border-white/8">
          <p className="text-xs text-white/25 tracking-wider">Open Slate VFX</p>
          <p className="text-xs text-white/20 mt-1">Pune, India</p>
        </div>
      </div>
      );
      if (!isMobile) return mobilePanel;
      return (
        <Suspense fallback={mobilePanel}>
          <FocusTrap
            active={mobileOpen}
            focusTrapOptions={{
              returnFocusOnDeactivate: true,
              allowOutsideClick: true,
              escapeDeactivates: false,
            }}
          >
            {mobilePanel}
          </FocusTrap>
        </Suspense>
      );
      })()}

      <main className="flex-1 relative z-10">{children}</main>

      <BackgroundMusic />
      <MusicToggle />

      {/* ── Back to Top button ── */}
      <button
        ref={backToTopRef}
        onClick={handleBackToTop}
        aria-label="Back to top"
        className={cn(
          "fixed z-[600] flex items-center justify-center w-11 h-11 rounded-full border border-white/15 bg-[rgba(4,6,18,0.85)] text-muted-foreground shadow-lg backdrop-blur-sm",
          "hover:text-primary hover:border-primary/40 hover:bg-[rgba(4,6,18,0.95)] hover:shadow-[0_0_18px_rgba(180,200,255,0.20)]",
          "transition-all duration-300",
          "bottom-[144px] md:bottom-[88px] right-5",
          showBackToTop
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 translate-y-4 pointer-events-none"
        )}
      >
        <ArrowUp size={18} />
      </button>

      {/* ── Footer ── Cinematic / Premium ── */}
      <footer
        className="relative mt-12 pt-10 pb-6 px-6 sm:px-10 lg:px-16 overflow-hidden"
        style={{
          background:
            "radial-gradient(120% 80% at 50% 100%, rgba(20,28,44,0.95) 0%, rgba(6,9,18,0.98) 55%, rgba(2,4,10,1) 100%)",
        }}
      >
        {/* Cinematic ambient lighting (heartbeat pulse) */}
        <div
          aria-hidden
          className="footer-heartbeat pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(60% 50% at 18% 100%, rgba(74,222,128,0.12), rgba(74,222,128,0) 70%), radial-gradient(50% 50% at 82% 100%, rgba(120,160,255,0.07), rgba(120,160,255,0) 70%)",
          }}
        />
        {/* Bottom hairline shimmer */}
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-0 right-0 h-px"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(74,222,128,0.0) 10%, rgba(74,222,128,0.55) 50%, rgba(74,222,128,0.0) 90%, transparent 100%)",
          }}
        />
        {/* Subtle film grain */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.04] mix-blend-overlay"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")",
          }}
        />

        {/* ── Main grid ── */}
        <div className="relative w-full flex flex-col gap-y-10
          md:grid md:grid-cols-2 md:gap-x-8 md:gap-y-10
          lg:grid-cols-[1fr_1.4fr_1fr] lg:gap-x-10 lg:gap-y-10
          xl:flex xl:flex-row xl:items-start xl:gap-x-6">
          {/* 1. Brand */}
          <div className="shrink-0 xl:w-[220px] md:col-start-1 md:row-start-1 lg:col-start-1 lg:row-start-1">
            <button onClick={() => navigateTo("/")} className="flex items-center gap-3 mb-5 group">
              <span className="relative">
                <span
                  aria-hidden
                  className="absolute inset-0 -m-2 rounded-full opacity-60 blur-xl group-hover:opacity-90 transition-opacity duration-500"
                  style={{ background: "radial-gradient(closest-side, rgba(74,222,128,0.35), transparent 70%)" }}
                />
                <OptimizedImage src={logoUrl} alt="Openslate Logo" className="relative h-11 w-11 object-contain shrink-0" />
              </span>
              <span
                className="text-xl tracking-[0.14em] text-white whitespace-nowrap"
                style={{ fontFamily: "'Roboto', sans-serif", fontWeight: 300 }}
              >
                Open <span className="text-primary">Slate</span>
              </span>
            </button>

            <p
              className="text-[13px] leading-[1.85] text-white/40 mb-6 max-w-[200px]"
              style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 300, letterSpacing: "0.02em" }}
            >
              Where every frame is a commitment to excellence. We craft visuals that outlast the moment.
            </p>

          </div>

          {/* 2. Member of — fills the middle space */}
          <div className="xl:flex-1 min-w-0 md:col-start-2 md:row-start-1 lg:col-start-2 lg:row-start-1">
            <h3
              className="text-[13px] mb-2 tracking-[0.36em] uppercase text-white/45"
              style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 500 }}
            >
              Trusted Affiliations
            </h3>
            <p
              className="text-[16px] sm:text-[17px] text-white/45 mb-5 max-w-md"
              style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 400 }}
            >
              Certified pipelines · studio partners · secure delivery
            </p>
            <div className="grid grid-cols-2 2xl:grid-cols-4 gap-3">
              {[
                { src: "tpn.png", alt: "Trusted Partner Network" },
                { src: "paramount.png", alt: "Paramount" },
                { src: "amazon-studios.png", alt: "Amazon Studios" },
                { src: "netflix.png", alt: "Netflix" },
              ].map((logo) => (
                <div
                  key={logo.src}
                  className="group relative flex items-center justify-center rounded-xl bg-white/[0.025] border border-white/10 hover:border-primary/30 hover:bg-white/[0.05] transition-all duration-500 h-14 2xl:h-20"
                  style={{ padding: "10px 18px" }}
                >
                  <span
                    aria-hidden
                    className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                    style={{ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.06), 0 0 24px rgba(74,222,128,0.10)" }}
                  />
                  <img
                    src={`${import.meta.env.BASE_URL}logos/${logo.src}`}
                    alt={logo.alt}
                    className="relative w-full h-full object-contain brightness-0 invert opacity-80 group-hover:brightness-100 group-hover:invert-0 group-hover:opacity-100 transition-[filter,opacity] duration-500"
                    loading="lazy"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 3 + 4. Follow & Explore — side-by-side on mobile/tablet; dissolve to grid/flex children at lg+ */}
          <div className="grid grid-cols-2 gap-x-6 md:col-start-1 md:row-start-2 lg:contents xl:contents">

            {/* 3. Follow Us */}
            <div className="shrink-0 xl:w-[170px] xl:ml-[50px] lg:col-start-1 lg:row-start-2">
              <h3
                className="text-[13px] mb-4 tracking-[0.36em] uppercase text-white/45"
                style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 500 }}
              >
                Follow
              </h3>
              <ul className="space-y-3">
                {[
                  { label: "Vimeo", handle: "openslatevfx", href: "https://vimeo.com/openslatevfx", icon: <VimeoIcon size={18} /> },
                  { label: "LinkedIn", handle: "Open Slate VFX", href: "https://www.linkedin.com/company/openslatevfx", icon: <Linkedin size={18} /> },
                ].map((s) => (
                  <li key={s.label}>
                    <a
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={s.label}
                      className="group flex items-center gap-3 text-[17px] text-white/70 hover:text-white transition-colors duration-300"
                    >
                      <span className="flex items-center justify-center w-9 h-9 rounded-full border border-white/10 bg-white/[0.02] text-white/60 group-hover:text-primary group-hover:border-primary/50 group-hover:bg-primary/[0.07] group-hover:shadow-[0_0_18px_rgba(74,222,128,0.25)] transition-all duration-500 shrink-0">
                        {s.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block leading-none text-[16px]" style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 400 }}>{s.label}</span>
                        <span className="block text-[13px] text-white/35 leading-tight mt-1 truncate tracking-wider">
                          {s.handle}
                        </span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* 4. Explore */}
            <div className="shrink-0 xl:w-[110px] xl:ml-[57px] lg:col-start-2 lg:row-start-2">
              <h3
                className="text-[13px] mb-4 tracking-[0.36em] uppercase text-white/45"
                style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 500 }}
              >
                Explore
              </h3>
              <ul className="space-y-3 text-[17px]">
                {NAV_LINKS.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      onClick={(e) => { e.preventDefault(); navigateTo(link.href); }}
                      className="group inline-flex items-center gap-2 text-white/65 hover:text-white transition-colors duration-300"
                      style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 400 }}
                    >
                      <span className="h-px w-2 bg-white/25 group-hover:w-6 group-hover:bg-primary transition-all duration-500" />
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

          </div>

          {/* 5. Studio */}
          <div className="shrink-0 xl:w-[260px] xl:ml-[50px] md:col-start-2 md:row-start-2 lg:col-start-3 lg:row-start-1 lg:row-span-2">
            <h3
              className="text-[13px] mb-4 tracking-[0.36em] uppercase text-white/45"
              style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 500 }}
            >
              Studio
            </h3>
            <ul className="space-y-5 text-[17px]">
              <li>
                <p className="text-[12px] tracking-[0.3em] uppercase text-white/35 mb-1.5">Correspondence</p>
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="group inline-flex items-center gap-2.5 text-white/80 hover:text-primary transition-colors duration-300"
                >
                  <span className="flex items-center justify-center w-8 h-8 rounded-full border border-white/10 bg-white/[0.02] group-hover:border-primary/40 group-hover:bg-primary/5 transition-all duration-500">
                    <Mail size={16} className="text-white/60 group-hover:text-primary transition-colors" />
                  </span>
                  <span className="break-all" style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 400 }}>{CONTACT_EMAIL}</span>
                </a>
              </li>
              <li>
                <p className="text-[12px] tracking-[0.3em] uppercase text-white/35 mb-1.5">Address</p>
                <a
                  href="https://maps.google.com/?q=Lalani+Quantum+Building,Bavdhan,Pune,Maharashtra+411021,India"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-start gap-2.5 text-white/80 hover:text-white transition-colors duration-200"
                >
                  <span className="flex items-center justify-center w-8 h-8 rounded-full border border-white/10 bg-white/[0.02] mt-0.5 shrink-0 group-hover:border-white/30 transition-colors duration-200">
                    <MapPin size={16} className="text-white/60 group-hover:text-white/90 transition-colors duration-200" />
                  </span>
                  <span className="leading-relaxed" style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 400 }}>
                    5th Floor, Lalani Quantum Building,
                    <br />
                    Bavdhan, Pune,
                    <br />
                    Maharashtra 411021
                  </span>
                </a>
              </li>
            </ul>
          </div>

        </div>

        {/* ── Bottom copyright ── */}
        <div className="relative w-full mt-10 pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/45">
          <p style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 400 }}>
            &copy; {new Date().getFullYear()} <span className="text-white/70">Open Slate VFX</span>. All rights reserved.
          </p>
          <div className="flex items-center gap-5">
            <a
              href="/terms-of-use"
              onClick={(e) => { e.preventDefault(); navigateTo("/terms-of-use"); }}
              className="font-mono text-[9px] tracking-[0.32em] uppercase hover:text-primary transition-colors duration-200"
              style={{ color: "#C5C5C5" }}
            >
              Terms of Use
            </a>
            <span className="w-px h-3 bg-white/15" />
            <a
              href="/privacy-policy"
              onClick={(e) => { e.preventDefault(); navigateTo("/privacy-policy"); }}
              className="font-mono text-[9px] tracking-[0.32em] uppercase hover:text-primary transition-colors duration-200"
              style={{ color: "#C5C5C5" }}
            >
              Privacy Policy
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
