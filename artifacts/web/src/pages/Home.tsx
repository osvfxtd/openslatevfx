import { useRef, useEffect, useState, useCallback, memo } from "react";
import { useGetProjects, getGetProjectsQueryKey } from "@workspace/api-client-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  ChevronDown,
  Play,
  Sparkles,
  Trophy,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import { ExpertiseCarousel } from "@/components/ExpertiseCarousel";
import { ShowreelModal } from "@/components/ShowreelModal";
import { VideoBackground, getVideoType, getYouTubeId, getVimeoId, getGumletThumbnail } from "@/components/VideoEmbed";
import { BeforeAfterSlider } from "@/components/BeforeAfterSlider";
import { openMobileLandscapeVideo } from "@/utils/mobileFullscreen";
import { usePageTransition } from "@/components/PageTransition";
import { useCounter } from "@/hooks/useCounter";
import { TiltCard } from "@/components/TiltCard";
import { useSiteSettings } from "@/hooks/useSiteData";
import { useSEO } from "@/hooks/useSEO";
import { useIsMobile } from "@/hooks/useIsMobile";
import { OptimizedImage } from "@/components/OptimizedImage";

/* ── Split text into per-character spans ── */
function SplitChars({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className} aria-label={text} style={{ display: "inline-block" }}>
      {text.split("").map((char, i) => (
        <span
          key={i}
          className="split-char"
          style={{ display: "inline-block", whiteSpace: char === " " ? "pre" : "normal" }}
        >
          {char}
        </span>
      ))}
    </span>
  );
}

/* ── Counter stat item ── */
function StatCounter({
  target,
  suffix,
  label,
}: {
  target: number;
  suffix: string;
  label: string;
}) {
  const { ref, displayValue } = useCounter(target, 2200, suffix);
  return (
    <div className="stat-item flex flex-col items-center gap-3">
      <span
        ref={ref as React.RefObject<HTMLSpanElement>}
        className="font-ui text-3xl md:text-5xl font-semibold text-white tracking-tight counter-val"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {displayValue}
      </span>
      <span className="text-xs text-muted-foreground tracking-[0.3em] uppercase font-medium">
        {label}
      </span>
    </div>
  );
}

function getFeaturedThumbnail(url: string | null | undefined): string | null {
  if (!url) return null;
  const type = getVideoType(url);
  if (type === "youtube") {
    const id = getYouTubeId(url);
    return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null;
  }
  if (type === "vimeo") {
    const id = getVimeoId(url);
    return id ? `https://vumbnail.com/${id}.jpg` : null;
  }
  if (type === "gumlet") {
    return getGumletThumbnail(url) || null;
  }
  return null;
}

function FeaturedCardMedia({ src, posterUrl }: { src: string | null | undefined; posterUrl?: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const thumbnail = posterUrl || getFeaturedThumbnail(src);
  const isMp4 = getVideoType(src) === "mp4";

  useEffect(() => {
    const el = ref.current;
    if (!el || !src) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setInView(true); obs.disconnect(); } },
      { rootMargin: "100px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [src]);

  useEffect(() => {
    if (!inView) return;
    if (isMp4) { setVideoReady(true); return; }
    const t = setTimeout(() => setVideoReady(true), 200);
    return () => clearTimeout(t);
  }, [inView, isMp4]);

  return (
    <div ref={ref} className="absolute inset-0 bg-black">
      {thumbnail && (
        <img
          src={thumbnail}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700"
          style={{ opacity: videoReady ? 0 : 1 }}
          loading="lazy"
          decoding="async"
        />
      )}
      {inView && (
        <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: videoReady ? 1 : 0 }}>
          <VideoBackground src={src} poster={posterUrl ?? undefined} />
        </div>
      )}
    </div>
  );
}

/* ── Featured Work card — IntersectionObserver-driven autoplay ── */
const FeaturedVideoCard = memo(function FeaturedVideoCard({
  project,
  featured,
  onClick,
  fallbackVideo,
}: {
  project: { id: number; slug: string; title: string; client: string; client_display_text?: string | null; client_logo?: string | null; year: number; category: string; video_url?: string | null; poster_url?: string | null };
  featured: boolean;
  onClick: () => void;
  fallbackVideo?: string;
}) {
  const cardRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); }
  };

  return (
    <div
      ref={cardRef}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={`card-shine glass-card group relative overflow-hidden rounded-2xl cursor-pointer ${featured ? "h-[280px] sm:h-[398px] md:h-[486px]" : "h-[280px] sm:h-[315px] md:h-[385px]"}`}
      style={{
        borderRadius: "16px",
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none transition-transform duration-1000 group-hover:scale-105 bg-black"
        style={{ opacity: 1 }}
      >
        <FeaturedCardMedia src={project.video_url || fallbackVideo} posterUrl={project.poster_url} />
      </div>

      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent transition-opacity duration-700 group-hover:from-black/60" />

      {/* Info — always visible */}
      <div className="absolute inset-0 flex flex-col justify-end p-6 md:p-8">
        <span className="text-white/50 text-[10px] font-medium tracking-[0.35em] uppercase mb-2 block">
          {project.category?.replaceAll("_", " ") ?? ""}
        </span>
        <h3 className={`font-subheading text-white transition-all duration-500 font-medium tracking-wide ${featured ? "text-lg sm:text-4xl md:text-5xl" : "text-lg sm:text-xl md:text-2xl"}`}>
          {project.title}
        </h3>
        <div className="flex items-center justify-between mt-3">
          <div className="flex items-center gap-2">
            {project.client_logo ? (
              <img src={project.client_logo} alt={project.client} className="h-4 object-contain max-w-[60px]" style={{ opacity: 1, filter: 'saturate(1.2) brightness(1.1) drop-shadow(0 0 10px rgba(255,255,255,0.18))' }} onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
            ) : (
              <span className="text-white/45 text-sm font-subheading font-light">{project.client_display_text?.trim() || project.client}</span>
            )}
            <span className="text-white/45 text-sm font-subheading font-light">· {project.year}</span>
          </div>
          <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-500 flex items-center gap-1.5 text-xs text-muted-foreground tracking-widest uppercase font-medium">
            View <ArrowRight className="w-3 h-3" />
          </span>
        </div>
      </div>

      {/* Hover border glow */}
      <div className="absolute inset-0 rounded-2xl border border-white/0 group-hover:border-white/15 transition-all duration-700 pointer-events-none" />
      <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-primary/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none" />
    </div>
  );
});

export default function Home() {
  useSEO({
    title: "Open Slate VFX — Crafting Realities",
    description: "Open Slate is a Pune-Based VFX Studio for Films, Ads & Brands. We craft world-class visual effects for film, streaming, and advertising.",
    ogTitle: "Open Slate VFX — Crafting Realities",
    ogDescription: "Pune-Based VFX Studio for Films, Ads & Brands. World-class visual effects for film, streaming, and advertising.",
    ogImage: "/images/mission-room.png",
    canonicalPath: "/",
  });

  const container = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const heroContentRef = useRef<HTMLDivElement>(null);
  const mobileHeroContentRef = useRef<HTMLDivElement>(null);
  const featuredGridRef = useRef<HTMLDivElement>(null);
  const parallax1 = useRef<HTMLDivElement>(null);
  const parallax2 = useRef<HTMLDivElement>(null);
  const parallax3 = useRef<HTMLDivElement>(null);
  const [showreel, setShowreel] = useState(false);
  const s = useSiteSettings();
  /* JS-side breakpoint so the desktop-only hero video and the mobile-only hero
     art are mounted exclusively — the CSS `hidden md:block` / `md:hidden`
     classes stay in place, this just stops the hidden branch from existing. */
  const isMobile = useIsMobile();

  const { navigateTo } = usePageTransition();

  const { data: projectsData } = useGetProjects(
    { featured: "true", limit: 20 },
    /* Featured list changes rarely — keep it fresh for 5 min so returning to
       the home page from /work does not refetch the same payload. */
    { query: { queryKey: getGetProjectsQueryKey({ featured: "true", limit: 20 }), staleTime: 5 * 60 * 1000 } },
  );

  useEffect(() => {
    if (!projectsData?.data?.length || !featuredGridRef.current) return;
    /* Use clientWidth — more reliable than innerWidth on older Android WebViews */
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth || 0;
    const isMobile = viewportWidth < 768;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cards = Array.from(featuredGridRef.current.querySelectorAll<HTMLElement>(".featured-card"));

    if (isMobile || reducedMotion) {
      gsap.set(cards, { opacity: 1, y: 0, scale: 1, rotateX: 0, rotateY: 0 });
      return;
    }

    gsap.set(cards, { opacity: 0, y: 90, scale: 0.88, rotateX: 12, transformPerspective: 1100 });

    const observer = new IntersectionObserver(
      (entries) => {
        const entering = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => {
            return cards.indexOf(a.target as HTMLElement) - cards.indexOf(b.target as HTMLElement);
          });

        if (entering.length === 0) return;

        entering.forEach((entry, batchPos) => {
          const card = entry.target as HTMLElement;
          gsap.to(card, {
            opacity: 1,
            y: 0,
            scale: 1,
            rotateX: 0,
            rotateY: 0,
            duration: 1.0,
            ease: "expo.out",
            delay: batchPos * 0.14,
            transformPerspective: 1100,
            clearProps: "rotateX,rotateY,transformPerspective",
          });
          observer.unobserve(card);
        });
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.06 }
    );
    cards.forEach((c) => requestAnimationFrame(() => observer.observe(c)));

    /* Safety fallback: if IntersectionObserver never fires on an older browser,
       force all cards visible after 3 seconds so nothing is permanently hidden */
    const safetyTimer = window.setTimeout(() => {
      cards.forEach((card) => {
        if (parseFloat(getComputedStyle(card).opacity) < 0.5) {
          gsap.set(card, { opacity: 1, y: 0, scale: 1, rotateX: 0, rotateY: 0, clearProps: "all" });
        }
      });
    }, 3000);

    return () => {
      observer.disconnect();
      window.clearTimeout(safetyTimer);
    };
  }, [projectsData?.data]);

  useGSAP(
    () => {
      const isMobile = (document.documentElement.clientWidth || window.innerWidth) < 768;

      /* ── Make split chars immediately visible — parent block controls entrance ── */
      const chars = document.querySelectorAll(".split-char");
      if (chars.length > 0) {
        gsap.set(chars, { y: 0, opacity: 1, rotateX: 0 });
      }

      /* ── Hero content block: slide in from left after preloader exits ──
       * On first load the preloader runs ~2.5s, so we wait until ~2.2s
       * (slightly before the curtain fully fades) for a seamless reveal.
       * On return visits (preloader skipped), animate in almost immediately.
       */
      /* ── Mobile hero: fade + slide up after preloader ── */
      if (isMobile && mobileHeroContentRef.current) {
        const isFirstLoad = !sessionStorage.getItem("openslate_preloader_seen");
        const delay = isFirstLoad ? 2.15 : 0.15;
        gsap.fromTo(
          mobileHeroContentRef.current,
          { opacity: 0, y: 18 },
          { opacity: 1, y: 0, duration: 0.95, ease: "power2.out", delay }
        );
      }

      const heroContent = heroContentRef.current;
      if (heroContent && !isMobile) {
        const isFirstLoad = !sessionStorage.getItem("openslate_preloader_seen");
        const slideDelay = isFirstLoad ? 2.1 : 0.15;

        /* ── Compute offset so text starts from screen center ── */
        const rect = heroContent.getBoundingClientRect();
        const startX = window.innerWidth / 2 - rect.left - rect.width / 2;
        const startY = window.innerHeight / 2 - rect.top - rect.height / 2;

        /* ── Phase 1: entire block (text + buttons) fades in at center ── */
        /* ── Phase 2: short hold so user reads it ── */
        /* ── Phase 3: everything slides together to the corner ── */
        const tl = gsap.timeline({ delay: slideDelay });

        tl.fromTo(
          heroContent,
          { x: startX, y: startY, opacity: 0 },
          { x: startX, y: startY, opacity: 1, duration: 0.9, ease: "power2.out" }
        )
        .to(
          heroContent,
          { x: 0, y: 0, duration: 3.8, ease: "power3.inOut" },
          "+=0.55"
        );
      }

      if (!isMobile) {
        /* ── Cinematic hero scale on scroll ── */
        if (heroRef.current) {
          /* ── Multi-layer parallax depth ── */
          if (parallax1.current) {
            gsap.to(parallax1.current, {
              scrollTrigger: {
                trigger: heroRef.current,
                start: "top top",
                end: "bottom top",
                scrub: true,
              },
              y: -30,
              scale: 1.04,
              opacity: 0.75,
              ease: "none",
            });
          }
          if (parallax2.current) {
            gsap.to(parallax2.current, {
              scrollTrigger: {
                trigger: heroRef.current,
                start: "top top",
                end: "bottom top",
                scrub: true,
              },
              y: -120,
              ease: "none",
            });
          }
          if (parallax3.current) {
            gsap.to(parallax3.current, {
              scrollTrigger: {
                trigger: heroRef.current,
                start: "top top",
                end: "bottom top",
                scrub: true,
              },
              y: -200,
              ease: "none",
            });
          }
        }
      }

      if (!isMobile) {
        /* ── Why section ── */
        const whySection = document.querySelector(".why-section");
        if (whySection) {
          const featureItems = Array.from(
            whySection.querySelectorAll<HTMLElement>(".feature-item")
          );
          if (featureItems.length > 0) {
            gsap.fromTo(
              featureItems,
              { x: -70, opacity: 0 },
              {
                scrollTrigger: {
                  trigger: whySection,
                  start: "top 80%",
                  once: true,
                },
                x: 0,
                opacity: 1,
                duration: 1.0,
                stagger: 0.2,
                ease: "power3.out",
              },
            );

            /* Never leave the feature copy hidden if a browser misses the
               ScrollTrigger refresh while navigating or restoring scroll. */
            window.setTimeout(() => {
              featureItems.forEach((item) => {
                if (parseFloat(getComputedStyle(item).opacity) < 0.5) {
                  gsap.set(item, { x: 0, opacity: 1, clearProps: "transform" });
                }
              });
            }, 1800);
          }
          const panelRight = whySection.querySelector(".panel-right");
          if (panelRight) {
            gsap.from(panelRight, {
              scrollTrigger: {
                trigger: whySection,
                start: "top 78%",
                once: true,
              },
              scale: 0.88,
              opacity: 0,
              y: 60,
              duration: 1.4,
              ease: "expo.out",
            });
          }
        }

        /* ── Stats section ── */
        const statsSection = document.querySelector(".stats-section");
        if (statsSection) {
          const statItems = statsSection.querySelectorAll(".stat-item");
          if (statItems.length > 0) {
            gsap.from(statItems, {
              scrollTrigger: {
                trigger: statsSection,
                start: "top 82%",
                once: true,
              },
              y: 60,
              opacity: 0,
              scale: 0.85,
              duration: 1.2,
              stagger: 0.16,
              ease: "expo.out",
            });
          }
        }

        /* ── CTA section ── */
        const ctaSection = document.querySelector(".cta-section");
        if (ctaSection) {
          const animateItems = ctaSection.querySelectorAll(".animate-item");
          if (animateItems.length > 0) {
            gsap.from(animateItems, {
              scrollTrigger: {
                trigger: ctaSection,
                start: "top 82%",
                once: true,
              },
              scale: 0.82,
              opacity: 0,
              y: 60,
              duration: 1.4,
              stagger: 0.16,
              ease: "expo.out",
            });
          }
        }

        /* ── Section heading reveal ── */
        const sectionHeadings = document.querySelectorAll(".section-heading-reveal");
        sectionHeadings.forEach((heading) => {
          gsap.from(heading, {
            scrollTrigger: {
              trigger: heading,
              start: "top 85%",
              once: true,
            },
            y: 40,
            opacity: 0,
            duration: 1.0,
            ease: "expo.out",
          });
        });
      }

      /* ── Floating idle animation on stats ── */
      if (!isMobile) {
        const floatIdleEls = gsap.utils.toArray<HTMLElement>(".float-idle", container.current);
        if (floatIdleEls.length > 0) {
          gsap.to(floatIdleEls, {
            y: "-12px",
            duration: 3,
            ease: "sine.inOut",
            yoyo: true,
            repeat: -1,
            stagger: { each: 0.8, from: "random" },
          });
        }
      }
    },
    { scope: container }
  );

  const openShowreel = useCallback(() => setShowreel(true), []);
  const closeShowreel = useCallback(() => setShowreel(false), []);

  return (
    <div ref={container}>
      <ShowreelModal isOpen={showreel} onClose={closeShowreel} videoSrc={s.showreel_url} />

      {/* ── HERO — full bleed, all screen sizes ── */}
      <section
        ref={heroRef}
        className="relative flex h-screen overflow-hidden"
        style={{ backgroundColor: "#000" }}
      >
        {/* ── Parallax Layer 1 — deep bg video ── */}
        <div
          ref={parallax1}
          className="hero-video-bg absolute -inset-x-0 z-0 will-change-transform"
          style={{ backgroundColor: "#000", top: "-4%", bottom: "-4%" }}
        >
          <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/25 z-10 pointer-events-none" />

          {/* Dark base — near-transparent so liquid glass blobs dominate */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(135deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.06) 50%, rgba(0,0,0,0.14) 100%)",
            }}
          />

          {/* Full-bleed hero background video — desktop only.
              Not mounted at all on phones: a display:none iframe/video still
              downloads its player + poster, which was pure waste on mobile. */}
          {s.showreel_url && !isMobile && (
            <div
              className="absolute inset-0 z-[1] pointer-events-none hidden md:block"
              style={{ opacity: 1, backgroundColor: "#000" }}
            >
              <VideoBackground src={s.showreel_url} withAudio={false} />
            </div>
          )}

          {/* Mobile hero — cinematic logo + static heading layout */}
          {isMobile && (
          <div className="absolute inset-0 z-[1] md:hidden" aria-hidden="true">
            {/* Deep cinematic base */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse 160% 120% at 50% 38%, rgba(8,14,42,0.95) 0%, rgba(0,0,0,1) 62%)",
              }}
            />
            {/* Subtle film grain */}
            <div
              className="absolute inset-0 opacity-[0.03] mix-blend-overlay pointer-events-none"
              style={{
                backgroundImage:
                  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
                backgroundSize: "180px 180px",
              }}
            />
            {/* Horizontal scan lines — ultra faint */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(255,255,255,0.012) 3px, rgba(255,255,255,0.012) 4px)",
              }}
            />
            {/* Logo + rings — upper-center */}
            <div
              className="absolute left-0 right-0 flex flex-col items-center"
              style={{ top: "31%", transform: "translateY(-50%)" }}
            >
              {/* Rings centered on logo */}
              <div className="absolute rounded-full" style={{ width: 260, height: 260, top: "50%", left: "50%", transform: "translate(-50%,-50%)", background: "radial-gradient(circle, rgba(80,110,255,0.055) 0%, transparent 70%)" }} />
              <div className="absolute rounded-full border border-white/[0.05] logo-ring" style={{ width: 240, height: 240, top: "50%", left: "50%", transform: "translate(-50%,-50%)", animationDelay: "0s" }} />
              <div className="absolute rounded-full border border-white/[0.08] logo-ring" style={{ width: 180, height: 180, top: "50%", left: "50%", transform: "translate(-50%,-50%)", animationDelay: "1.6s" }} />
              <div className="absolute rounded-full border border-white/[0.12] logo-ring" style={{ width: 122, height: 122, top: "50%", left: "50%", transform: "translate(-50%,-50%)", animationDelay: "0.8s" }} />
              <div className="absolute rounded-full" style={{ width: 60, height: 60, top: "50%", left: "50%", transform: "translate(-50%,-50%)", background: "radial-gradient(circle, rgba(120,150,255,0.06) 0%, transparent 70%)" }} />
              {/* Logo */}
              <OptimizedImage
                src="/logo.png"
                alt="Open Slate VFX"
                style={{
                  width: 120,
                  objectFit: "contain",
                  position: "relative",
                  filter: "brightness(1.08) drop-shadow(0 0 28px rgba(180,200,255,0.22)) drop-shadow(0 0 72px rgba(100,130,255,0.09))",
                }}
              />
              {/* Studio label */}
              <span
                style={{
                  display: "block",
                  marginTop: 14,
                  fontSize: 9,
                  fontWeight: 500,
                  letterSpacing: "0.55em",
                  textTransform: "uppercase",
                  color: "rgba(255,255,255,0.22)",
                  position: "relative",
                }}
              >
                Visual Effects Studio
              </span>
            </div>
            {/* Bottom fade for depth */}
            <div
              className="absolute bottom-0 left-0 right-0 h-64 pointer-events-none"
              style={{ background: "linear-gradient(to top, rgba(0,0,0,0.92) 0%, transparent 100%)" }}
            />
          </div>
          )}

          {/* Mobile hero — WE CRAFT heading + buttons, static center-below-logo */}
          {isMobile && (
          <div
            ref={mobileHeroContentRef}
            className="absolute left-0 right-0 z-[4] md:hidden flex flex-col items-center px-8"
            style={{ top: "55%" }}
          >
            {/* Thin rule above heading */}
            <div
              style={{
                width: 36,
                height: 1,
                background: "rgba(255,255,255,0.18)",
                marginBottom: 18,
              }}
            />
            <h1
              className="font-display text-white text-center"
              style={{
                fontSize: "clamp(1.75rem, 9vw, 2.4rem)",
                letterSpacing: "0.1em",
                lineHeight: 1.08,
                textShadow: "0 2px 28px rgba(0,0,0,0.9)",
              }}
            >
              WE CRAFT<br />
              WORLDS FROM{" "}
              <span style={{ color: "#4ade80", textShadow: "0 0 48px rgba(74,222,128,0.35), 0 0 96px rgba(74,222,128,0.15)" }}>
                LIGHT
              </span>
            </h1>
            {/* Buttons */}
            <div className="flex flex-row gap-3 mt-7 w-full" style={{ maxWidth: 300 }}>
              <button
                onClick={() => navigateTo("/work")}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full font-semibold tracking-widest uppercase text-white text-[0.68rem]"
                style={{
                  letterSpacing: "0.18em",
                  padding: "10px 14px",
                  background: "linear-gradient(135deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.12) 50%, rgba(255,255,255,0.07) 100%)",
                  backdropFilter: "blur(28px) saturate(1.8)",
                  WebkitBackdropFilter: "blur(28px) saturate(1.8)",
                  border: "1px solid rgba(255,255,255,0.38)",
                  boxShadow: "0 4px 20px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.6)",
                  whiteSpace: "nowrap",
                }}
              >
                View Work <Play className="w-2.5 h-2.5 fill-current" />
              </button>
              <button
                onClick={() => s.showreel_url && openMobileLandscapeVideo(s.showreel_url)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full font-semibold tracking-widest uppercase text-white text-[0.68rem]"
                style={{
                  letterSpacing: "0.18em",
                  padding: "10px 14px",
                  background: "linear-gradient(135deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.05) 50%, rgba(255,255,255,0.02) 100%)",
                  backdropFilter: "blur(28px) saturate(1.8)",
                  WebkitBackdropFilter: "blur(28px) saturate(1.8)",
                  border: "1px solid rgba(255,255,255,0.22)",
                  boxShadow: "0 4px 20px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.4)",
                  whiteSpace: "nowrap",
                }}
              >
                <span className="w-5 h-5 rounded-full border border-white/30 flex items-center justify-center flex-shrink-0" style={{ background: "rgba(255,255,255,0.12)" }}>
                  <Play className="w-2 h-2 fill-white ml-0.5" />
                </span>
                Watch Reel
              </button>
            </div>
          </div>
          )}
        </div>

        {/* ── Parallax Layer 2 — mid atmospheric glow ── */}
        <div
          ref={parallax2}
          className="absolute inset-0 z-[2] pointer-events-none will-change-transform"
          style={{
            background: "transparent",
          }}
        />

        {/* ── Parallax Layer 3 — foreground vignette ── */}
        <div
          ref={parallax3}
          className="absolute inset-0 z-[3] pointer-events-none will-change-transform"
          style={{
            background:
              "radial-gradient(ellipse 40% 40% at 50% 50%, transparent 35%, rgba(2,4,13,0.16) 100%)",
          }}
        />

        {/* Hero content — bottom-left corner, slides in after preloader — desktop only */}
        {!isMobile && (
        <div
          ref={heroContentRef}
          className="hero-content absolute bottom-10 left-8 md:bottom-14 md:left-14 z-20 hidden md:block"
        >
          <div className="inline-flex flex-col items-stretch">
            <h1
              className="font-display text-[1.3rem] sm:text-3xl md:text-5xl lg:text-6xl leading-[1.05] mb-4 md:mb-8 text-left"
              style={{ perspective: 1200 }}
            >
              <span style={{ display: "block", overflow: "hidden", paddingBottom: "0.2em", marginBottom: "-0.2em", color: "rgba(255,255,255,0.92)" }}>
                <SplitChars text="WE CRAFT" />
              </span>
              <span style={{ display: "block", overflow: "hidden", paddingBottom: "0.2em", marginBottom: "-0.2em", color: "rgba(255,255,255,0.92)" }}>
                <SplitChars text="WORLDS" />
              </span>
              <span style={{ display: "block", overflow: "hidden", paddingBottom: "0.2em", marginBottom: "-0.2em" }}>
                <span style={{ color: "rgba(255,255,255,0.92)" }}>
                  <SplitChars text="FROM " />
                </span>
                <span style={{ color: "#4ade80", textShadow: "0 0 48px rgba(74,222,128,0.35), 0 0 96px rgba(74,222,128,0.15)" }}>
                  <SplitChars text="LIGHT" />
                </span>
              </span>
            </h1>

            {/* ── Buttons — width capped to text block width ── */}
            <div className="hero-staged flex flex-row items-center gap-2 sm:gap-2.5 w-full">
              <button
                onClick={() => navigateTo("/work")}
                className="flex-1 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-full font-medium tracking-widest uppercase text-white transition-all duration-500 hover:scale-[1.03] px-4 py-2 sm:px-5 sm:py-2.5 text-[0.62rem] sm:text-[0.68rem]"
                style={{
                  letterSpacing: "0.22em",
                  background: "linear-gradient(135deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.12) 50%, rgba(255,255,255,0.07) 100%)",
                  backdropFilter: "blur(28px) saturate(1.8) brightness(1.12)",
                  WebkitBackdropFilter: "blur(28px) saturate(1.8) brightness(1.12)",
                  border: "1px solid rgba(255,255,255,0.38)",
                  borderBottomColor: "rgba(255,255,255,0.12)",
                  borderRightColor: "rgba(255,255,255,0.12)",
                  boxShadow: "0 4px 16px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.6), inset 1px 0 0 rgba(255,255,255,0.22)",
                  whiteSpace: "nowrap",
                }}
              >
                View Work <Play className="w-2.5 h-2.5 fill-current" />
              </button>
              <button
                onClick={openShowreel}
                className="showreel-btn flex-1 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-full font-medium tracking-widest uppercase text-white transition-all duration-500 hover:scale-[1.03] px-4 py-2 sm:px-5 sm:py-2.5 text-[0.62rem] sm:text-[0.68rem]"
                style={{
                  letterSpacing: "0.22em",
                  background: "linear-gradient(135deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.05) 50%, rgba(255,255,255,0.02) 100%)",
                  backdropFilter: "blur(28px) saturate(1.8) brightness(1.06)",
                  WebkitBackdropFilter: "blur(28px) saturate(1.8) brightness(1.06)",
                  border: "1px solid rgba(255,255,255,0.22)",
                  borderBottomColor: "rgba(255,255,255,0.08)",
                  borderRightColor: "rgba(255,255,255,0.08)",
                  boxShadow: "0 4px 16px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.4), inset 1px 0 0 rgba(255,255,255,0.14)",
                  whiteSpace: "nowrap",
                }}
              >
                <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-full border border-white/30 flex items-center justify-center flex-shrink-0" style={{ background: "rgba(255,255,255,0.12)" }}>
                  <Play className="w-1.5 h-1.5 sm:w-2 sm:h-2 fill-white ml-px" />
                </span>
                Watch Reel
              </button>
            </div>
          </div>
        </div>
        )}

        {/* Scroll indicator */}
        <div
          className="flex absolute bottom-8 left-1/2 -translate-x-1/2 z-20 flex-col items-center gap-2"
          style={{ opacity: 0.4 }}
        >
          <span className="text-[9px] font-medium tracking-[0.4em] uppercase text-white">
            Scroll
          </span>
          <ChevronDown className="text-white animate-bounce" size={16} />
        </div>

      </section>

      {/* ── STATS STRIP with counters ── */}
      <section
        className="stats-section relative py-14 md:py-36 overflow-hidden"
        style={{
          background: "linear-gradient(135deg, rgba(255,255,255,0.09) 0%, rgba(180,200,255,0.05) 100%)",
          backdropFilter: "blur(24px) saturate(1.5)",
          WebkitBackdropFilter: "blur(24px) saturate(1.5)",
          borderTop: "1px solid rgba(255,255,255,0.16)",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.18)",
        }}
      >
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          <StatCounter target={200} suffix="+" label="Projects Delivered" />
          <StatCounter target={7} suffix="+" label="Years Experience" />
          <StatCounter target={65} suffix="+" label="Team Members" />
          <StatCounter target={10} suffix="k+" label="Shots Delivered" />
        </div>
      </section>

      {/* ── EXPERTISE CAROUSEL ── */}
      <ExpertiseCarousel />

      {/* ── FEATURED WORK ── */}
      <section className="py-10 md:py-32 px-4 sm:px-8 featured-section relative overflow-hidden"
        style={{ background: "transparent" }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/10 to-transparent pointer-events-none" />
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="flex justify-between items-end mb-8 md:mb-16">
            <div className="section-heading-reveal">
              <span className="text-[10px] font-medium tracking-[0.4em] uppercase text-white/50 block mb-3">
                Portfolio
              </span>
              <h2 className="font-display text-xl sm:text-3xl md:text-5xl text-white">FEATURED WORK</h2>
            </div>
            <button
              onClick={() => navigateTo("/work")}
              className="text-xs font-medium tracking-widest uppercase text-muted-foreground hover:text-white transition-colors hidden sm:flex items-center gap-2 group"
            >
              View All{" "}
              <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform duration-300" />
            </button>
          </div>

          <div ref={featuredGridRef} className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {projectsData?.data?.map((project, i) => (
              <TiltCard
                key={project.id}
                className={`featured-card work-card-wrapper rounded-2xl ${i === 0 ? "md:col-span-2" : ""}`}
                intensity={7}
                shine
                shineColor="rgba(255,255,255,0.09)"
              >
                <FeaturedVideoCard
                  project={project}
                  featured={i === 0}
                  onClick={() => navigateTo(`/work/${project.slug}`)}
                  fallbackVideo={s.showreel_url}
                />
              </TiltCard>
            ))}
          </div>

          {/* View All — mobile only (desktop has the header link) */}
          <div className="flex justify-center mt-8 sm:hidden">
            <button
              onClick={() => navigateTo("/work")}
              className="group inline-flex items-center gap-3 rounded-full"
              style={{
                padding: "12px 28px",
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.16)",
                color: "rgba(255,255,255,0.70)",
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: "0.32em",
                textTransform: "uppercase",
              }}
            >
              View All Work
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform duration-300" />
            </button>
          </div>
        </div>
      </section>

      {/* ── WHY OPENSLATE ── */}
      <section className="py-10 md:py-32 px-4 sm:px-8 why-section relative overflow-x-hidden"
        style={{ background: "transparent" }}
      >
        <div
          className="absolute -right-[20%] top-1/2 -translate-y-1/2 w-[50%] aspect-square rounded-full pointer-events-none"
          style={{
            background: "transparent",
            filter: "blur(80px)",
          }}
        />

        <div className="max-w-7xl mx-auto relative z-10">
          <div className={`grid grid-cols-1 ${s.before_video_url || s.after_video_url ? "lg:grid-cols-2" : ""} gap-10 md:gap-20 items-center`}>
            <div>
              <span className="text-[10px] font-medium tracking-[0.4em] uppercase text-white/50 block mb-4 section-heading-reveal">
                Philosophy
              </span>
              <h2 className="font-display text-[1.7rem] sm:text-4xl md:text-6xl lg:text-7xl mb-6 md:mb-8 leading-[1.05] text-white section-heading-reveal">
                THE STUDIO
                <br />
                OF <span className="shimmer-text">TOMORROW</span>
              </h2>
              <p className="mb-14" style={{ color: "#C5C5C5", fontFamily: "'Poppins', sans-serif", fontSize: "1rem", fontWeight: 400, lineHeight: "1.9", letterSpacing: "0.025em" }}>
                We marry industry-defining talent with next-generation technology to produce visual effects that don't just serve the story — they become it.
              </p>
              <div className="space-y-8">
                {[
                  {
                    icon: ShieldCheck,
                    title: "TPN Certified Pipeline",
                    desc: "Studio-grade security built for the world's most demanding productions.",
                  },
                  {
                    icon: Trophy,
                    title: "Experienced Team",
                    desc: "Proven veterans across major blockbusters and global brand campaigns.",
                  },
                  {
                    icon: Sparkles,
                    title: "Cutting-Edge AI Tools",
                    desc: "Machine learning woven into every stage of the creative pipeline.",
                  },
                ].map((item, i) => (
                  <div
                    key={i}
                    className="feature-item flex gap-6 items-start group cursor-default"
                  >
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center text-muted-foreground group-hover:text-white shrink-0 transition-all duration-500"
                      style={{
                        background: "linear-gradient(145deg, rgba(255,255,255,0.11) 0%, rgba(180,200,255,0.06) 100%)",
                        border: "1px solid rgba(255,255,255,0.16)",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.18)",
                        backdropFilter: "blur(12px)",
                        WebkitBackdropFilter: "blur(12px)",
                      }}
                    >
                      <item.icon size={18} />
                    </div>
                    <div>
                      <h3 className="font-bold text-base mb-1 text-foreground group-hover:text-white transition-colors duration-300 tracking-wider">
                        {item.title}
                      </h3>
                      <p className="font-editorial text-sm" style={{ color: "rgba(255,255,255,0.40)", lineHeight: "1.85", letterSpacing: "0.02em" }}>
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {(s.before_video_url || s.after_video_url) && (
              <div className="panel-right">
                <BeforeAfterSlider
                  beforeSrc={s.before_video_url || s.after_video_url!}
                  afterSrc={s.after_video_url || s.before_video_url!}
                  beforeLabel="Before"
                  afterLabel="After"
                  aspectRatio="4/5"
                  className="rounded-2xl"
                  style={{
                    border: "1px solid rgba(255,255,255,0.18)",
                    boxShadow: "0 6px 20px rgba(0,0,0,0.50), 0 24px 56px rgba(0,0,0,0.38)",
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── MARQUEE TECH STRIP ── */}
      <div className="py-8 overflow-hidden relative" style={{ background: "linear-gradient(135deg, rgba(255,255,255,0.10) 0%, rgba(160,185,255,0.05) 100%)", backdropFilter: "blur(20px) saturate(1.4)", WebkitBackdropFilter: "blur(20px) saturate(1.4)", borderTop: "1px solid rgba(255,255,255,0.16)", borderBottom: "1px solid rgba(255,255,255,0.08)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.18)" }}>
        <div className="marquee-outer">
          <div className="marquee-track">
            {[...["COMPOSITING", "VIRTUAL PRODUCTION", "MOTION CAPTURE", "COLOR GRADING", "3D SIMULATION", "PARTICLE FX", "MATTE PAINTING", "UNREAL ENGINE"], ...["COMPOSITING", "VIRTUAL PRODUCTION", "MOTION CAPTURE", "COLOR GRADING", "3D SIMULATION", "PARTICLE FX", "MATTE PAINTING", "UNREAL ENGINE"]].map((tech, i) => (
              <span key={i} className="flex items-center gap-6 px-8">
                <span
                  className="font-display text-xs tracking-[0.4em] text-white/30"
                  style={{ whiteSpace: "nowrap" }}
                >
                  {tech}
                </span>
                <span
                  className="w-1 h-1 rounded-full"
                  style={{ background: "rgba(255,255,255,0.25)" }}
                />
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── INFRASTRUCTURE / HARDWARE PARTNERS ── */}
      <section className="py-8 md:py-16 px-4 sm:px-8 relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse at 50% 0%, rgba(120,150,255,0.08) 0%, transparent 60%)",
          }}
        />
        <div className="max-w-[1600px] mx-auto relative z-10 text-center">
          <span className="animate-item inline-block text-[10px] font-medium tracking-[0.5em] uppercase text-white/40 mb-5">
            Infrastructure
          </span>
          <h3 className="animate-item font-display text-base sm:text-xl md:text-3xl text-foreground leading-[1.3] tracking-wide max-w-4xl mx-auto mb-6 md:mb-10">
            OUR INFRASTRUCTURE IS POWERED BY SOME OF THE
            <br className="hidden md:block" />
            <span className="text-white"> WORLD&apos;S MOST RENOWNED HARDWARE BRANDS</span>
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-x-2 gap-y-12 md:gap-x-4 md:gap-y-16 items-center justify-items-center">
            {[
              { src: "/logos/hardware/dell.png", alt: "Dell" },
              { src: "/logos/hardware/nvidia.png", alt: "NVIDIA" },
              { src: "/logos/hardware/wacom.png", alt: "Wacom" },
              { src: "/logos/hardware/synology.png", alt: "Synology" },
              { src: "/logos/hardware/qnap.png", alt: "QNAP" },
              { src: "/logos/hardware/qsan.png", alt: "QSAN" },
              { src: "/logos/hardware/sophos.png", alt: "Sophos" },
            ].map((logo) => (
              <div
                key={logo.alt}
                className="group flex items-center justify-center h-20 md:h-28 lg:h-32 w-full"
              >
                <img
                  src={logo.src}
                  alt={logo.alt}
                  loading="lazy"
                  className="max-h-full max-w-full object-contain transition-all duration-500 ease-out hover:scale-110 logo-mono"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FINAL CTA ── */}
      <section className="py-8 md:py-20 px-4 sm:px-8 text-center relative overflow-hidden cta-section">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: "transparent" }}
        />

        <div className="max-w-4xl mx-auto relative z-10">
          <span className="animate-item inline-block text-[10px] font-medium tracking-[0.5em] uppercase text-white/50 mb-6 md:mb-8">
            Let's Create Together
          </span>
          <h2 className="animate-item font-display text-[1.7rem] sm:text-4xl md:text-6xl lg:text-7xl mb-5 md:mb-8 text-white leading-[1.05]">
            READY TO CREATE
            <br />
            SOMETHING <span className="shimmer-text">EXTRAORDINARY?</span>
          </h2>
          <p className="animate-item font-editorial text-sm mb-10 max-w-xl mx-auto" style={{ color: "rgba(255,255,255,0.48)", lineHeight: "1.9", letterSpacing: "0.025em" }}>
            The most ambitious visions deserve the most dedicated hands. Let's build something unforgettable.
          </p>
          <button
            onClick={() => navigateTo("/contact")}
            className="inline-flex items-center justify-center px-12 py-4 rounded-full font-ui font-medium tracking-[0.25em] uppercase text-sm text-white transition-all duration-400 hover:scale-105"
            style={{
              background: "transparent",
              border: "1px solid rgba(255,255,255,0.55)",
              boxShadow: "0 0 0px rgba(255,255,255,0)",
              opacity: 1,
            }}
            onMouseEnter={e => {
              const el = e.currentTarget;
              el.style.background = "rgba(255,255,255,0.07)";
              el.style.borderColor = "rgba(255,255,255,0.90)";
              el.style.boxShadow = "0 0 32px rgba(255,255,255,0.10)";
            }}
            onMouseLeave={e => {
              const el = e.currentTarget;
              el.style.background = "transparent";
              el.style.borderColor = "rgba(255,255,255,0.55)";
              el.style.boxShadow = "0 0 0px rgba(255,255,255,0)";
            }}
          >
            Let's Connect
          </button>
        </div>
      </section>
    </div>
  );
}
