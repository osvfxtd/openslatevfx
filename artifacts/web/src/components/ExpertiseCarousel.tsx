import { useRef, useEffect, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, Play, ArrowLeft, X } from "lucide-react";
import { useServices } from "@/hooks/useSiteData";
import { usePageTransition } from "@/components/PageTransition";
import {
  isYouTube, getYouTubeId, getYouTubeEmbedUrl,
  isVimeo, getVimeoEmbedUrl,
  isGumlet, getGumletEmbedUrl,
  getVideoType,
  postEmbedPlayback,
  VideoBackground,
} from "@/components/VideoEmbed";
import { openMobileLandscapeVideo } from "@/utils/mobileFullscreen";
import { getWebpSibling } from "@/lib/imageSources";

gsap.registerPlugin(ScrollTrigger);

const CARD_VW = 70;

/**
 * Pause / resume an embedded player via the vendor postMessage API.
 * Used so that slides which are fully invisible (opacity 0, two or more
 * positions away from the active card) or the whole carousel when it has been
 * scrolled off-screen stop decoding video in the background. Nothing visible
 * changes — the cards that can actually be seen keep playing exactly as before.
 */
function setEmbedPlayback(iframe: HTMLIFrameElement | null | undefined, url: string, play: boolean) {
  postEmbedPlayback(iframe, getVideoType(url), play);
}

/* ─────────────────────────────────────────────
   Reel Modal — fullscreen overlay with back btn
───────────────────────────────────────────── */
interface ReelModalProps {
  url: string;
  title: string;
  onClose: () => void;
}

/* ─────────────────────────────────────────────
   Desktop Reel Modal — top bar + centered video
───────────────────────────────────────────── */
function ReelModal({ url, title, onClose }: ReelModalProps) {
  const type = getVideoType(url);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;
    gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power2.out" });
  }, []);

  const handleClose = useCallback(() => {
    const el = overlayRef.current;
    if (!el) { onClose(); return; }
    gsap.to(el, { opacity: 0, duration: 0.25, ease: "power2.in", onComplete: onClose });
  }, [onClose]);

  let embedSrc = "";
  if (type === "youtube") {
    embedSrc = getYouTubeEmbedUrl(url, { autoplay: true, muted: false, loop: false, controls: true }) ?? "";
    if (embedSrc) embedSrc += "&enablejsapi=1";
  } else if (type === "vimeo") {
    embedSrc = getVimeoEmbedUrl(url, { autoplay: true, muted: false, loop: false, controls: true }) ?? "";
  } else if (type === "gumlet") {
    embedSrc = getGumletEmbedUrl(url, { autoplay: true, muted: false, loop: false, controls: true });
  }

  const isIframe = type === "youtube" || type === "vimeo" || type === "gumlet";

  return createPortal(
    <div
      ref={overlayRef}
      style={{
        position: "fixed", inset: 0, zIndex: 99999,
        background: "rgba(0,0,0,0.96)",
        display: "flex", flexDirection: "column",
      }}
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
    >
      <div
        style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "16px 24px", flexShrink: 0,
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <button
          onClick={handleClose}
          aria-label="Go back"
          style={{
            display: "flex", alignItems: "center", gap: 8,
            background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)",
            borderRadius: 9999, padding: "8px 18px", cursor: "pointer",
            color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: 500,
            letterSpacing: "0.12em", textTransform: "uppercase",
            transition: "background 0.2s ease, border-color 0.2s ease",
          }}
          onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.12)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.28)"; }}
          onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.12)"; }}
        >
          <ArrowLeft size={13} /><span>Back</span>
        </button>
        <span style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", color: "rgba(255,255,255,0.35)", fontSize: 10, fontWeight: 500, letterSpacing: "0.4em", textTransform: "uppercase", pointerEvents: "none" }}>
          {title}
        </span>
        <button
          onClick={handleClose}
          aria-label="Close"
          style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.10)", borderRadius: "50%", cursor: "pointer", color: "rgba(255,255,255,0.55)", transition: "background 0.2s ease" }}
          onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.12)"; }}
          onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.05)"; }}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "24px" }}>
        <div style={{ width: "100%", maxWidth: "min(1280px, calc(100vh * 1.78))", aspectRatio: "16 / 9", borderRadius: 12, overflow: "hidden", background: "#000", boxShadow: "0 32px 80px rgba(0,0,0,0.8)" }}>
          {isIframe ? (
            <iframe src={embedSrc} allow="autoplay; fullscreen; picture-in-picture; accelerometer; gyroscope; encrypted-media" referrerPolicy={type === "gumlet" ? "origin" : undefined} allowFullScreen style={{ width: "100%", height: "100%", border: "none", display: "block" }} />
          ) : (
            <video src={url} autoPlay controls playsInline style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000" }} />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ─────────────────────────────────────────────
   Mobile Reel Modal — pure fullscreen, back btn only
───────────────────────────────────────────── */
function MobileReelModal({ url, onClose }: Omit<ReelModalProps, "title">) {
  const type = getVideoType(url);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;
    gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.28, ease: "power2.out" });
  }, []);

  const handleClose = useCallback(() => {
    const el = overlayRef.current;
    if (!el) { onClose(); return; }
    gsap.to(el, { opacity: 0, duration: 0.2, ease: "power2.in", onComplete: onClose });
  }, [onClose]);

  let embedSrc = "";
  if (type === "youtube") {
    embedSrc = getYouTubeEmbedUrl(url, { autoplay: true, muted: false, loop: false, controls: true }) ?? "";
    if (embedSrc) embedSrc += "&enablejsapi=1";
  } else if (type === "vimeo") {
    embedSrc = getVimeoEmbedUrl(url, { autoplay: true, muted: false, loop: false, controls: true }) ?? "";
  } else if (type === "gumlet") {
    embedSrc = getGumletEmbedUrl(url, { autoplay: true, muted: false, loop: false, controls: true });
  }

  const isIframe = type === "youtube" || type === "vimeo" || type === "gumlet";

  return createPortal(
    <div
      ref={overlayRef}
      style={{ position: "fixed", inset: 0, zIndex: 99999, background: "#000", display: "flex", alignItems: "center", justifyContent: "center" }}
    >
      {/* Floating back button — top-left corner */}
      <button
        onClick={handleClose}
        style={{
          position: "absolute", top: 20, left: 16, zIndex: 10,
          display: "flex", alignItems: "center", gap: 6,
          background: "rgba(0,0,0,0.55)",
          border: "1px solid rgba(255,255,255,0.18)",
          borderRadius: 9999,
          padding: "9px 18px",
          cursor: "pointer",
          color: "rgba(255,255,255,0.90)",
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
        }}
      >
        <ArrowLeft size={13} />
        <span>Back</span>
      </button>

      {/* Video fills the screen — 16:9 centred, expands to full width */}
      {isIframe ? (
        <iframe
          src={embedSrc}
          allow="autoplay; fullscreen; picture-in-picture; accelerometer; gyroscope; encrypted-media"
          referrerPolicy={type === "gumlet" ? "origin" : undefined}
          allowFullScreen
          style={{
            width: "100vw",
            height: "56.25vw",
            maxHeight: "100dvh",
            maxWidth: "177.78dvh",
            border: "none",
            display: "block",
          }}
        />
      ) : (
        <video
          src={url}
          autoPlay
          controls
          playsInline
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      )}
    </div>,
    document.body,
  );
}

export function ExpertiseCarousel() {
  const services = useServices();
  const { navigateTo } = usePageTransition();
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth < 768);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  /* Reel modal state — track which video to show + scroll position to restore */
  const [reel, setReel] = useState<{ url: string; title: string } | null>(null);
  const savedScrollRef = useRef<number>(0);

  const openReel = useCallback((url: string, title: string) => {
    savedScrollRef.current = window.scrollY;
    setReel({ url, title });
  }, []);


  const closeReel = useCallback(() => {
    setReel(null);
    /* Use rAF so layout settles before we restore position */
    requestAnimationFrame(() => {
      window.scrollTo({ top: savedScrollRef.current, behavior: "instant" });
    });
  }, []);

  const sectionRef  = useRef<HTMLDivElement>(null);
  const pinRef      = useRef<HTMLDivElement>(null);
  const trackRef    = useRef<HTMLDivElement>(null);
  const headerRef   = useRef<HTMLDivElement>(null);
  const cardRefs    = useRef<HTMLDivElement[]>([]);
  const mediaRefs   = useRef<HTMLVideoElement[]>([]);
  const iframeRefs  = useRef<(HTMLIFrameElement | null)[]>([]);
  const textRefs    = useRef<HTMLDivElement[]>([]);
  const progressRef = useRef<HTMLDivElement>(null);
  const dotsRef     = useRef<(HTMLSpanElement | null)[]>([]);
  const scanlineRef = useRef<HTMLDivElement>(null);
  const maskRef     = useRef<HTMLDivElement>(null);
  const activeRef   = useRef<number>(0);
  const [activeIdx, setActiveIdx] = useState(0);
  const [mountedSlides, setMountedSlides] = useState<Set<number>>(() => new Set([0]));
  const [iframeVisible, setIframeVisible] = useState<Set<number>>(new Set());
  const markIframeLoaded = (idx: number) =>
    setIframeVisible(s => { const n = new Set(s); n.add(idx); return n; });

  /* Is the pinned carousel anywhere in the viewport? While the user is on the
     hero or further down the page, every embedded player in here is paused. */
  const [sectionInView, setSectionInView] = useState(true);
  useEffect(() => {
    if (isMobile) return;
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([entry]) => setSectionInView(entry.isIntersecting),
      { rootMargin: "200px 0px", threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [isMobile, services.length]);

  /* Background-work control for the desktop carousel.
     Playing: section on screen AND slide is the active one or its direct
     neighbour (the ones taking part in the cross-fade). Everything else is
     at opacity 0 and gets paused so it stops decoding video for nothing. */
  useEffect(() => {
    if (isMobile) return;
    services.forEach((item, i) => {
      if (!item.video_url) return;
      const shouldPlay = sectionInView && Math.abs(i - activeIdx) <= 1;
      const type = getVideoType(item.video_url);
      if (type === "youtube" || type === "vimeo" || type === "gumlet") {
        if (!iframeVisible.has(i)) return; // not loaded yet — autoplay param handles first play
        setEmbedPlayback(iframeRefs.current[i], item.video_url, shouldPlay);
      } else {
        const v = mediaRefs.current[i];
        if (!v) return;
        /* Native <video>: only the active slide plays (unchanged behaviour),
           but also pause it while the whole section is off-screen. */
        const nativeShouldPlay = sectionInView && i === activeIdx;
        if (nativeShouldPlay) { if (v.paused) v.play().catch(() => {}); }
        else if (!v.paused) v.pause();
      }
    });
  }, [isMobile, services, activeIdx, sectionInView, iframeVisible, mountedSlides]);

  useEffect(() => {
    mediaRefs.current.forEach((video, i) => {
      if (!video) return;
      video.muted = true;
      video.loop = true;
      if (i === 0) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
    return () => {
      // Pause all videos on unmount or when the services list changes
      mediaRefs.current.forEach((video) => { if (video && !video.paused) video.pause(); });
    };
  }, [services]);

  useEffect(() => {
    if (isMobile) return;
    const section = sectionRef.current;
    const track   = trackRef.current;
    if (!section || !track || services.length === 0) return;
    const total    = services.length;
    const getGap   = () => Math.max(60, window.innerWidth * 0.06);
    const getCardW = () => window.innerWidth * (CARD_VW / 100);
    const getTravel  = () => (getCardW() + getGap()) * (total - 1);

    const updateActive = (newActive: number) => {
      if (newActive === activeRef.current) return;
      const prev = activeRef.current;
      activeRef.current = newActive;
      setActiveIdx(newActive);

      const prevVideo = mediaRefs.current[prev];
      const nextVideo = mediaRefs.current[newActive];
      if (prevVideo && !prevVideo.paused) prevVideo.pause();
      if (nextVideo && nextVideo.paused) nextVideo.play().catch(() => {});

      setMountedSlides(s => {
        const n = new Set(s);
        n.add(Math.max(0, newActive - 1));
        n.add(newActive);
        n.add(Math.min(total - 1, newActive + 1));
        return n;
      });
    };

    const buildAll = () => {
      const travel = getTravel();
      const dur    = total - 1;

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger : section,
          start   : "top top",
          end     : () => `+=${(travel + window.innerHeight * 0.9) * 0.5}`,
          scrub   : 1.2,
          pin     : pinRef.current!,
          pinSpacing: true,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (progressRef.current)
              progressRef.current.style.transform = `scaleX(${self.progress})`;

            const active = Math.min(total - 1, Math.round(self.progress * (total - 1)));
            dotsRef.current.forEach((dot, i) => {
              if (!dot) return;
              if (i === active) {
                dot.style.width      = "36px";
                dot.style.background = "rgba(255,255,255,0.90)";
                dot.style.opacity    = "1";
              } else {
                dot.style.width      = "10px";
                dot.style.background = "rgba(255,255,255,0.25)";
                dot.style.opacity    = "0.55";
              }
            });

            updateActive(active);
          },
        },
      });

      /* ── main track slide ── */
      tl.to(track, { x: -travel, ease: "none", duration: dur }, 0);

      for (let i = 0; i < total; i++) {
        const card = cardRefs.current[i];
        const text = textRefs.current[i];
        const media = mediaRefs.current[i];

        /* ── exit current card (not the last one) ── */
        if (i < total - 1) {
          /* Gentle, longer exit — fades out gradually as the next one fades in */
          tl.to(card, {
            scale: 0.94, opacity: 0, y: -10,
            ease: "sine.inOut", duration: 0.7,
          }, i + 0.35);
          tl.to(text, {
            y: -24, opacity: 0,
            ease: "sine.inOut", duration: 0.55,
          }, i + 0.4);
          if (media) tl.to(media, { scale: 1.04, ease: "sine.inOut", duration: 0.7 }, i + 0.35);
        }

        /* ── enter new card — long, gentle ease as you scroll ── */
        if (i > 0) {
          /*
           * Entry begins at i - 0.7 and finishes by i + 0.15 — a long,
           * scroll-driven cross-fade. sine.out keeps it buttery; the card
           * slides up gently from y:48 instead of snapping in.
           */
          tl.fromTo(card,
            { opacity: 0, scale: 0.94, y: 48 },
            { opacity: 1, scale: 1, y: 0, ease: "sine.out", duration: 0.85, immediateRender: false },
            i - 0.7,
          );
          tl.fromTo(text,
            { y: 32, opacity: 0 },
            { y: 0, opacity: 1, ease: "sine.out", duration: 0.75, immediateRender: false },
            i - 0.55,
          );
          if (media) tl.fromTo(media,
            { scale: 1.06 },
            { scale: 1, ease: "sine.out", duration: 0.95, immediateRender: false },
            i - 0.7,
          );
        }
      }

      return tl;
    };

    /* ── Set initial states once, outside the timeline ── */
    cardRefs.current.forEach((card, i) => {
      gsap.set(card, i === 0 ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.90, y: 36 });
    });
    textRefs.current.forEach((t, i) => {
      if (i > 0) gsap.set(t, { y: 40, opacity: 0 });
    });

    let tl = buildAll();

    /* ── Refresh ScrollTrigger after layout and font loading ──────────────
       In production (Vercel CDN), web fonts load AFTER GSAP has already
       measured section positions. Font rendering shifts the layout, making
       the pin trigger engage at the wrong scroll offset — the carousel
       appears to do nothing when the user scrolls.

       Fix 1: double-rAF ensures at least two browser paint cycles have
       passed so GSAP re-measures with the final rendered layout.

       Fix 2: document.fonts.ready waits for every web font to be fully
       loaded before refreshing — catches any late font-induced layout
       shifts that the first rAF might miss on slower connections.

       Both calls are idempotent and safe — invalidateOnRefresh:true on the
       pin trigger guarantees it recalculates correctly on each refresh. */
    let rafId1 = 0;
    let rafId2 = 0;
    rafId1 = requestAnimationFrame(() => {
      rafId2 = requestAnimationFrame(() => {
        ScrollTrigger.refresh();
      });
    });
    let fontsRefreshDone = false;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (fontsRefreshDone) return;
        fontsRefreshDone = true;
        ScrollTrigger.refresh();
      });
    }

    /* ── Section reveal sweep (entry animation, fires once) ── */
    const scanline = scanlineRef.current;
    const mask     = maskRef.current;
    const header   = headerRef.current;
    const card0    = cardRefs.current[0];

    /* ── Section reveal sweep (entry animation, fires once) ── */
    let sweepFallback: ReturnType<typeof setTimeout> | null = null;

    if (scanline && mask && header && card0) {
      const sectionH = pinRef.current?.offsetHeight ?? window.innerHeight;

      gsap.set(mask,     { scaleY: 1, transformOrigin: "top", opacity: 1 });
      gsap.set(scanline, { y: 0, opacity: 1 });
      /* FIX: header and card0 stay at their default opacity:1 so content is
         always visible even if the sweep trigger misfires in production.
         The black mask overlay still hides them visually until it sweeps away. */

      const sweepDur = 0.88;

      gsap.timeline({
        scrollTrigger: {
          trigger : section,
          /* FIX: "top 95%" fires as soon as the section's top edge enters
             the viewport — much more reliable than "top 78%" which could be
             skipped if the page loads mid-scroll or layout differs in prod. */
          start   : "top 95%",
          once    : true,
        },
        defaults: { ease: "power2.inOut" },
        onComplete: () => { gsap.set(mask, { display: "none" }); },
      })
        .to(scanline, { y: -(sectionH + 4), duration: sweepDur }, 0)
        .to(mask,     { scaleY: 0, duration: sweepDur }, 0)
        .to(card0,    { opacity: 1, scale: 1, duration: 0.55, ease: "expo.out" }, sweepDur * 0.42)
        .to(header,   { opacity: 1, y: 0, duration: 0.5, ease: "expo.out" }, sweepDur * 0.58)
        .to(scanline, { opacity: 0, duration: 0.22, ease: "power1.in" }, sweepDur * 0.86);

      /* FIX: Hard fallback — if the sweep trigger somehow never fires
         (e.g. section already past trigger point when GSAP initialises),
         force the mask away after 1.5 s so content is never permanently hidden. */
      sweepFallback = setTimeout(() => {
        if (!mask || mask.style.display === "none") return;
        gsap.to(mask,     { scaleY: 0, duration: 0.4, ease: "power2.inOut" });
        gsap.to(scanline, { opacity: 0, duration: 0.3, ease: "power1.in", onComplete: () => { gsap.set(mask, { display: "none" }); } });
        gsap.to(card0,    { opacity: 1, scale: 1, duration: 0.4, ease: "expo.out" });
        gsap.to(header,   { opacity: 1, y: 0, duration: 0.4, ease: "expo.out" });
      }, 1500);
    }

    /* ── Debounced resize handler ── */
    let resizeTimer: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        tl.scrollTrigger?.kill();
        tl.kill();
        ScrollTrigger.refresh();
        cardRefs.current.forEach((card, i) => {
          gsap.set(card, i === 0 ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.90, y: 36 });
        });
        textRefs.current.forEach((t, i) => { if (i > 0) gsap.set(t, { y: 40, opacity: 0 }); });
        activeRef.current = 0;
        setActiveIdx(0);
        tl = buildAll();
      }, 250);
    };
    window.addEventListener("resize", onResize);

    return () => {
      if (sweepFallback) clearTimeout(sweepFallback);
      clearTimeout(resizeTimer);
      cancelAnimationFrame(rafId1);
      cancelAnimationFrame(rafId2);
      fontsRefreshDone = true;
      tl.scrollTrigger?.kill();
      tl.kill();
      window.removeEventListener("resize", onResize);
    };
  }, [services, isMobile]);

  /* FIX: Instead of returning null (which collapses the section to zero
     height and causes the page to reflow when data eventually loads),
     render a full-height placeholder. With the App.tsx prefetch this
     resolves almost instantly, but the placeholder guarantees correct
     scroll position even on a slow connection. */
  if (services.length === 0) {
    return <div style={{ height: "100vh", background: "#000" }} />;
  }

  /* ─── Mobile layout — premium featured-card style ─────────────── */
  if (isMobile) {
    return (
      <>
        <section className="relative pt-10 pb-12 px-4" style={{ background: "#030303" }}>
          {/* Section header */}
          <div className="mb-7">
            <span
              className="block text-[9px] font-medium tracking-[0.5em] uppercase mb-2"
              style={{ color: "rgba(255,255,255,0.35)" }}
            >
              Disciplines
            </span>
            <h2 className="font-display text-[2.1rem] tracking-widest leading-[0.92] text-white">
              AREAS OF<br />
              <span className="text-primary">EXPERTISE</span>
            </h2>
          </div>

          {/* Cards — cinematic poster layout */}
          <div className="flex flex-col gap-4">
            {services.map((item, i) => (
              <div
                key={item.slug}
                role="button"
                tabIndex={0}
                className="group relative overflow-hidden cursor-pointer"
                style={{
                  height: "clamp(310px, 82vw, 390px)",
                  borderRadius: 16,
                  border: "1px solid rgba(255,255,255,0.11)",
                  boxShadow: "0 12px 40px rgba(0,0,0,0.7), 0 2px 6px rgba(0,0,0,0.5)",
                }}
                onClick={() => navigateTo(`/work?category=${item.slug.replace(/-/g, "_")}`)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navigateTo(`/work?category=${item.slug.replace(/-/g, "_")}`); } }}
                aria-label={`View ${item.title} projects`}
              >
                {/* Full-card background — static poster image on mobile (more reliable than iframe video) */}
                <div className="absolute inset-0 bg-[#0a0a0a]">
                  {item.poster_url ? (
                    <picture>
                      {/* Same image, ~10x smaller, when a local WebP sibling exists */}
                      {getWebpSibling(item.poster_url) && (
                        <source srcSet={getWebpSibling(item.poster_url)!} type="image/webp" />
                      )}
                      <img
                        src={item.poster_url}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover"
                        style={{ opacity: 0.88 }}
                        loading="lazy"
                        decoding="async"
                      />
                    </picture>
                  ) : item.video_url ? (
                    <VideoBackground src={item.video_url} poster={item.poster_url} contained />
                  ) : null}
                </div>

                {/* Radial vignette — edges darken, centre pops */}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 25%, rgba(0,0,0,0.62) 100%)" }}
                />
                {/* Bottom darkening for text legibility */}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: "linear-gradient(to top, rgba(0,0,0,0.90) 0%, rgba(0,0,0,0.35) 38%, transparent 62%)" }}
                />
                {/* Top fade for tag legibility */}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.52) 0%, transparent 28%)" }}
                />

                {/* Film-grain noise texture */}
                <div
                  className="absolute inset-0 pointer-events-none mix-blend-overlay"
                  style={{
                    opacity: 0.06,
                    backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
                    backgroundSize: "120px 120px",
                  }}
                />


                {/* Ghost index watermark — right edge */}
                <div
                  className="absolute right-3 top-1/2 -translate-y-1/2 select-none pointer-events-none z-10"
                  style={{ color: "rgba(255,255,255,0.045)" }}
                >
                  <span className="font-display" style={{ fontSize: "7.5rem", lineHeight: 1, letterSpacing: "0.06em" }}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>

                {/* Bottom: title pinned above the action row */}
                <div className="absolute inset-x-0 bottom-14 z-20 px-5">
                  <h3
                    className="font-display text-white"
                    style={{
                      fontSize: "clamp(1.45rem, 7.5vw, 2rem)",
                      letterSpacing: "0.07em",
                      lineHeight: 1.08,
                      textShadow: "0 2px 24px rgba(0,0,0,0.85)",
                      maxWidth: "72%",
                    }}
                  >
                    {item.title.split("&").map((part, idx, arr) => (
                      <span key={idx}>
                        {part}
                        {idx < arr.length - 1 && (
                          <span className="text-primary" style={{ textShadow: "0 0 20px rgba(180,200,255,0.4)" }}>&</span>
                        )}
                      </span>
                    ))}
                  </h3>
                </div>

                {/* Bottom: solid white Watch Reel + ghost Explore */}
                <div className="absolute bottom-0 left-0 right-0 z-30 px-5 pb-5 flex items-center gap-3">
                  {item.video_url && (
                    <button
                      className="inline-flex items-center gap-2 rounded-full flex-shrink-0"
                      style={{
                        padding: "9px 20px",
                        background: "#fff",
                        color: "#000",
                        fontSize: 9,
                        fontWeight: 700,
                        letterSpacing: "0.22em",
                        textTransform: "uppercase",
                      }}
                      onClick={(e) => { e.stopPropagation(); if (isMobile) { openMobileLandscapeVideo(item.video_url!); } else { openReel(item.video_url!, item.title); } }}
                    >
                      <Play size={8} fill="#000" color="#000" style={{ marginLeft: 1 }} />
                      Watch Reel
                    </button>
                  )}
                  <button
                    className="inline-flex items-center gap-1.5"
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      color: "rgba(255,255,255,0.50)",
                      fontSize: 9,
                      fontWeight: 500,
                      letterSpacing: "0.28em",
                      textTransform: "uppercase",
                    }}
                    onClick={(e) => { e.stopPropagation(); navigateTo(`/work?category=${item.slug.replace(/-/g, "_")}`); }}
                  >
                    Explore <ArrowRight size={10} />
                  </button>
                </div>

                {/* Inner border highlight */}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    borderRadius: 16,
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -1px 0 rgba(255,255,255,0.04)",
                  }}
                />
              </div>
            ))}
          </div>
        </section>

        {reel && <MobileReelModal url={reel.url} onClose={closeReel} />}
      </>
    );
  }

  /* ─── Desktop / tablet layout — horizontal pinned carousel ───── */
  return (
    <>
    <div ref={sectionRef} className="relative">
      <div
        ref={pinRef}
        className="relative w-full overflow-hidden"
        style={{ height: "100vh", backgroundColor: "transparent" }}
      >
        <div className="absolute inset-0 pointer-events-none z-0" style={{ background: "transparent" }} />

        <div
          className="absolute inset-0 pointer-events-none z-0 mix-blend-overlay"
          style={{
            opacity: 0.03,
            backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
            backgroundSize: "180px 180px",
          }}
        />

        <div
          ref={maskRef}
          style={{
            position: "absolute", inset: 0, zIndex: 47,
            background: "#000", transformOrigin: "top", pointerEvents: "none",
          }}
        />

        <div
          ref={scanlineRef}
          style={{
            position: "absolute", bottom: 0, left: 0, right: 0,
            height: "2px", zIndex: 48, pointerEvents: "none",
            background: "linear-gradient(to right, transparent 0%, rgba(255,255,255,0.25) 12%, rgba(255,255,255,0.70) 35%, rgba(255,255,255,0.90) 50%, rgba(255,255,255,0.70) 65%, rgba(255,255,255,0.25) 88%, transparent 100%)",
            boxShadow: "0 0 6px 1px rgba(255,255,255,0.60), 0 0 20px 2px rgba(255,255,255,0.25), 0 0 60px 6px rgba(255,255,255,0.08)",
          }}
        >
          <div
            style={{
              position: "absolute", top: 2, left: 0, right: 0, height: 90,
              background: "linear-gradient(to bottom, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.01) 40%, transparent 100%)",
              pointerEvents: "none",
            }}
          />
        </div>

        <div ref={headerRef} className="absolute top-10 left-8 sm:left-14 z-40 pointer-events-none">
          <span className="block text-[9px] font-medium tracking-[0.5em] uppercase mb-3" style={{ color: "rgba(255,255,255,0.40)" }}>
            Disciplines
          </span>
          <h2 className="font-display text-4xl sm:text-5xl md:text-6xl tracking-widest leading-[0.9] text-white">
            AREAS OF<br />
            <span className="text-primary">EXPERTISE</span>
          </h2>
        </div>

        <div
          className="absolute top-12 right-8 sm:right-14 z-40 pointer-events-none hidden sm:flex items-center gap-2"
          style={{ color: "rgba(255,255,255,0.18)" }}
        >
          <span className="text-[9px] font-medium tracking-[0.35em] uppercase">Scroll to explore</span>
          <span className="text-sm">→</span>
        </div>

        <div className="absolute bottom-0 left-0 right-0 z-40 h-[1px]" style={{ background: "rgba(255,255,255,0.06)" }}>
          <div
            ref={progressRef}
            className="h-full origin-left"
            style={{
              transform: "scaleX(0)",
              background: "linear-gradient(to right, transparent, rgba(255,255,255,0.60), transparent)",
              transition: "none",
            }}
          />
        </div>

        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2">
          {services.map((_, i) => (
            <span
              key={i}
              ref={el => { dotsRef.current[i] = el; }}
              className="block rounded-full"
              style={{
                width: i === 0 ? "36px" : "10px",
                height: "2px",
                background: i === 0 ? "rgba(255,255,255,0.90)" : "rgba(255,255,255,0.25)",
                opacity: i === 0 ? 1 : 0.55,
                transition: "width 0.45s cubic-bezier(0.16,1,0.3,1), background 0.4s ease",
              }}
            />
          ))}
        </div>

        <div
          ref={trackRef}
          className="absolute inset-y-0 flex items-center will-change-transform"
          style={{ left: `calc(${(100 - CARD_VW) / 2}vw)`, gap: `max(60px, 6vw)` }}
        >
          {services.map((item, i) => (
            <div
              key={item.slug}
              ref={el => { if (el) cardRefs.current[i] = el; }}
              className="card-shine relative shrink-0 rounded-2xl overflow-hidden"
              onClick={() => navigateTo(`/work?category=${item.slug.replace(/-/g, "_")}`)}
              style={{
                width: `${CARD_VW}vw`,
                height: "74vh",
                background: "rgba(255,255,255,0.07)",
                border: "1px solid rgba(255,255,255,0.14)",
                borderRadius: "16px",
                boxShadow: "0 4px 16px rgba(0,0,0,0.42), 0 16px 48px rgba(0,0,0,0.34), inset 0 1px 0 rgba(255,255,255,0.12)",
                cursor: "pointer",
                willChange: "transform, opacity",
              }}
            >
              {/* Solid black base — prevents any see-through regardless of video state */}
              <div className="absolute inset-0 bg-black" />
              {item.video_url ? (
                (isYouTube(item.video_url) || isVimeo(item.video_url) || isGumlet(item.video_url)) ? (
                  mountedSlides.has(i) ? (
                    isYouTube(item.video_url) ? (() => {
                      const ytId = getYouTubeId(item.video_url!);
                      return (
                        <div className="absolute inset-0 overflow-hidden pointer-events-none">
                          <iframe
                            ref={el => { iframeRefs.current[i] = el; }}
                            src={`https://www.youtube.com/embed/${ytId}?autoplay=1&mute=1&loop=1&playlist=${ytId}&controls=0&rel=0&playsinline=1&modestbranding=1&enablejsapi=1&disablekb=1`}
                            allow="autoplay; fullscreen"
                            onLoad={() => markIframeLoaded(i)}
                            style={{
                              position: "absolute",
                              top: "50%",
                              left: "50%",
                              width: "177.78%",
                              height: "177.78%",
                              minWidth: "100%",
                              minHeight: "100%",
                              transform: "translate(-50%, -50%)",
                              border: "none",
                              pointerEvents: "none",
                              opacity: iframeVisible.has(i) ? 1 : 0,
                              transition: "opacity 0.6s ease",
                            }}
                          />
                        </div>
                      );
                    })() : isVimeo(item.video_url) ? (() => {
                      const vimeoSrc = getVimeoEmbedUrl(item.video_url!, {
                        autoplay: true,
                        muted: true,
                        loop: true,
                        controls: false,
                      });
                      if (!vimeoSrc) return null;
                      return (
                        <div className="absolute inset-0 overflow-hidden pointer-events-none">
                          <iframe
                            ref={el => { iframeRefs.current[i] = el; }}
                            src={vimeoSrc}
                            allow="autoplay; fullscreen; picture-in-picture"
                            onLoad={() => markIframeLoaded(i)}
                            style={{
                              position: "absolute",
                              top: "50%",
                              left: "50%",
                              width: "177.78%",
                              height: "177.78%",
                              minWidth: "100%",
                              minHeight: "100%",
                              transform: "translate(-50%, -50%)",
                              border: "none",
                              pointerEvents: "none",
                              opacity: iframeVisible.has(i) ? 1 : 0,
                              transition: "opacity 0.6s ease",
                            }}
                          />
                        </div>
                      );
                    })() : (() => {
                      const gumletSrc = getGumletEmbedUrl(item.video_url!, {
                        autoplay: true, muted: true, loop: true, controls: false, background: true,
                      });
                      return (
                        <div className="absolute inset-0 overflow-hidden pointer-events-none">
                          {/* 16:9 wrapper that always covers the card — object-fit:cover equivalent for iframes.
                              Card is 70vw × 74vh (slightly taller than 16:9), so we expand the width
                              to maintain ratio and clip the sides, avoiding all black bars. */}
                          <div style={{
                            position: "absolute",
                            top: "50%",
                            left: "50%",
                            transform: "translate(-50%, -50%)",
                            width: `max(100%, calc(74vh * 16 / 9))`,
                            height: `max(100%, calc(${CARD_VW}vw * 9 / 16))`,
                          }}>
                            <iframe
                              ref={el => { iframeRefs.current[i] = el; }}
                              src={gumletSrc}
                              referrerPolicy="origin"
                              allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
                              onLoad={() => markIframeLoaded(i)}
                              style={{
                                width: "100%",
                                height: "100%",
                                border: "none",
                                pointerEvents: "none",
                                display: "block",
                                opacity: iframeVisible.has(i) ? 1 : 0,
                                transition: "opacity 0.6s ease",
                              }}
                            />
                          </div>
                        </div>
                      );
                    })()
                  ) : null
                ) : (
                  <video
                    ref={el => { if (el) mediaRefs.current[i] = el; }}
                    autoPlay muted loop playsInline preload="metadata"
                    className="absolute inset-0 w-full h-full object-cover"
                    style={{ transformOrigin: "center center", willChange: "transform" }}
                    src={item.video_url}
                    onCanPlay={e => { const v = e.currentTarget; v.muted = true; if (i === 0) v.play().catch(() => {}); }}
                    onError={(e) => { e.currentTarget.style.display = "none"; }}
                  />
                )
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-black to-[#050505]" />
              )}

              <div className="absolute inset-0 z-10"
                style={{ background: "linear-gradient(to right, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0.12) 50%, rgba(0,0,0,0.02) 100%)" }}
              />
              <div className="absolute inset-0 z-10"
                style={{ background: "linear-gradient(to top, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.08) 50%, transparent 100%)" }}
              />

              <div
                className="absolute left-0 top-0 bottom-0 z-20 w-[2px]"
                style={{ background: "linear-gradient(to bottom, transparent, rgba(255,255,255,0.20), transparent)" }}
              />
              <div
                className="absolute bottom-0 left-0 right-0 h-[1px] z-20"
                style={{ background: "linear-gradient(to right, transparent, rgba(255,255,255,0.12), transparent)" }}
              />

              <div
                ref={el => { if (el) textRefs.current[i] = el; }}
                className="absolute bottom-0 left-0 z-30 px-5 sm:px-8 md:px-12 pb-7 sm:pb-10 md:pb-12 max-w-xl"
              >

                <h3 className="font-display text-xl sm:text-3xl md:text-5xl lg:text-6xl tracking-widest mb-3 md:mb-5 leading-[0.9] text-white">
                  {item.title.split("&").map((part, idx, arr) => (
                    <span key={idx}>
                      {part}
                      {idx < arr.length - 1 && (
                        <span className="text-primary" style={{ textShadow: "0 0 24px rgba(180,200,255,0.4)" }}>&</span>
                      )}
                    </span>
                  ))}
                </h3>

                {/* Description — hidden on mobile to save space */}
                <p
                  className="font-editorial text-sm mb-6 max-w-md hidden md:block"
                  style={{ color: "rgba(255,255,255,0.42)", lineHeight: "1.9", letterSpacing: "0.025em" }}
                >
                  {item.description}
                </p>

                <div className="flex items-center gap-2 md:gap-3 flex-wrap">
                  {/* Find out more — hidden on mobile, shown on md+ */}
                  <div
                    className="group/cta hidden md:inline-flex items-center gap-3 cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigateTo(`/work?category=${item.slug.replace(/-/g, "_")}`);
                    }}
                    style={{
                      padding: "11px 26px",
                      border: "1px solid rgba(255,255,255,0.18)",
                      background: "rgba(4,4,4,0.85)",
                      borderRadius: "9999px",
                      transition: "border-color 0.4s ease, background 0.4s ease, box-shadow 0.4s ease",
                    }}
                    onMouseEnter={e => {
                      const el = e.currentTarget as HTMLDivElement;
                      el.style.borderColor = "rgba(255,255,255,0.55)";
                      el.style.background  = "rgba(255,255,255,0.07)";
                      el.style.boxShadow   = "0 0 28px rgba(255,255,255,0.06)";
                    }}
                    onMouseLeave={e => {
                      const el = e.currentTarget as HTMLDivElement;
                      el.style.borderColor = "rgba(255,255,255,0.18)";
                      el.style.background  = "rgba(0,0,0,0.5)";
                      el.style.boxShadow   = "none";
                    }}
                  >
                    <span
                      className="text-[10px] font-medium tracking-[0.35em] uppercase"
                      style={{ color: "rgba(255,255,255,0.55)" }}
                    >
                      Find out more
                    </span>
                    <ArrowRight
                      size={11}
                      className="group-hover/cta:translate-x-1.5 transition-transform duration-300"
                      style={{ color: "rgba(255,255,255,0.55)" }}
                    />
                  </div>

                  {/* Watch Reel — shown on all screen sizes */}
                  {item.video_url && (
                    <div
                      className="group/reel inline-flex items-center gap-2 md:gap-2.5 cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        openReel(item.video_url!, item.title);
                      }}
                      style={{
                        padding: isMobile ? "8px 16px" : "11px 22px",
                        border: "1px solid rgba(255,255,255,0.28)",
                        background: "rgba(255,255,255,0.07)",
                        borderRadius: "9999px",
                        transition: "border-color 0.4s ease, background 0.4s ease, box-shadow 0.4s ease",
                      }}
                      onMouseEnter={e => {
                        const el = e.currentTarget as HTMLDivElement;
                        el.style.borderColor = "rgba(255,255,255,0.65)";
                        el.style.background  = "rgba(255,255,255,0.14)";
                        el.style.boxShadow   = "0 0 32px rgba(255,255,255,0.08)";
                      }}
                      onMouseLeave={e => {
                        const el = e.currentTarget as HTMLDivElement;
                        el.style.borderColor = "rgba(255,255,255,0.28)";
                        el.style.background  = "rgba(255,255,255,0.07)";
                        el.style.boxShadow   = "none";
                      }}
                    >
                      <div
                        className="flex items-center justify-center rounded-full"
                        style={{
                          width: isMobile ? 16 : 18,
                          height: isMobile ? 16 : 18,
                          background: "rgba(255,255,255,0.9)",
                          flexShrink: 0,
                        }}
                      >
                        <Play size={7} fill="rgba(0,0,0,0.85)" style={{ color: "rgba(0,0,0,0.85)", marginLeft: 1 }} />
                      </div>
                      <span
                        className="text-[9px] md:text-[10px] font-medium tracking-[0.35em] uppercase"
                        style={{ color: "rgba(255,255,255,0.80)" }}
                      >
                        Watch Reel
                      </span>
                    </div>
                  )}

                  {/* Find out more — mobile only, compact */}
                  <div
                    className="group/cta md:hidden inline-flex items-center gap-2 cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigateTo(`/work?category=${item.slug.replace(/-/g, "_")}`);
                    }}
                    style={{
                      padding: "8px 16px",
                      border: "1px solid rgba(255,255,255,0.18)",
                      background: "rgba(4,4,4,0.85)",
                      borderRadius: "9999px",
                    }}
                  >
                    <span
                      className="text-[9px] font-medium tracking-[0.35em] uppercase"
                      style={{ color: "rgba(255,255,255,0.55)" }}
                    >
                      Explore
                    </span>
                    <ArrowRight size={9} style={{ color: "rgba(255,255,255,0.55)" }} />
                  </div>
                </div>
              </div>

              <div
                className="absolute right-8 sm:right-12 bottom-10 z-20 text-right select-none pointer-events-none"
                style={{ color: "rgba(255,255,255,0.04)" }}
              >
                <span className="font-display text-[9rem] sm:text-[12rem] leading-none tracking-widest">
                  {String(i + 1).padStart(2, "0")}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>

    {/* Reel fullscreen modal */}
    {reel && <ReelModal url={reel.url} title={reel.title} onClose={closeReel} />}
    </>
  );
}
