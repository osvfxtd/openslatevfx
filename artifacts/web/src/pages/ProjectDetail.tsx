import { useRoute, Link, useSearch } from "wouter";
import { useGetProjectBySlug, useGetProjects } from "@workspace/api-client-react";
import { Loader2, ArrowLeft, ArrowUpRight, Maximize2 } from "lucide-react";
import React, { useRef, useEffect, useState } from "react";
import { VideoPlayer, VideoBackground, getGumletEmbedUrl, getYouTubeEmbedUrl, getVimeoEmbedUrl, getVideoType, getGumletThumbnail, getYoutubeThumbnail, getVimeoThumbnail } from "@/components/VideoEmbed";
import { openMobileLandscapeVideo } from "@/utils/mobileFullscreen";
import { useSEO } from "@/hooks/useSEO";
import { useMute } from "@/context/MuteContext";

function LazyVideoBackground({ src, className }: { src: string | null | undefined; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !src) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); obs.disconnect(); } },
      { rootMargin: "200px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [src]);
  return (
    <div ref={ref} className="absolute inset-0">
      {visible && <VideoBackground src={src} className={className} />}
    </div>
  );
}

function HighlightsDataLines({ text }: { text: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  /* Support both newline-separated (new format) and semicolon-separated
     (legacy format) highlights so existing DB records render correctly. */
  const lines = (text || "")
    .split(/\n+|;/)
    .map((s) => s.trim())
    .filter(Boolean);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>("[data-line]"));
    items.forEach((n) => {
      n.style.opacity = "0";
      n.style.transform = "translateY(14px)";
      n.style.filter = "blur(6px)";
      n.style.transition =
        "opacity 700ms cubic-bezier(.2,.7,.2,1), transform 700ms cubic-bezier(.2,.7,.2,1), filter 700ms cubic-bezier(.2,.7,.2,1)";
    });
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const target = entry.target as HTMLElement;
          const idx = Number(target.dataset.idx || "0");
          window.setTimeout(() => {
            target.style.opacity = "1";
            target.style.transform = "translateY(0)";
            target.style.filter = "blur(0)";
          }, idx * 90);
          obs.unobserve(target);
        });
      },
      { threshold: 0.18 }
    );
    items.forEach((n) => obs.observe(n));
    return () => obs.disconnect();
  }, [text]);

  if (lines.length === 0) {
    return <p className="text-muted-foreground text-sm">No highlights available.</p>;
  }

  return (
    <div ref={containerRef} className="relative">
      <div
        aria-hidden
        className="absolute left-0 top-2 bottom-2 w-px"
        style={{
          background:
            "linear-gradient(to bottom, transparent, rgba(255,255,255,0.18) 12%, rgba(255,255,255,0.18) 88%, transparent)",
        }}
      />
      <div className="space-y-4 pl-5 sm:pl-7">
        {lines.map((line, i) => (
          <div
            key={i}
            data-line
            data-idx={i}
            className="group relative py-2"
          >
            <span
              aria-hidden
              className="absolute -left-5 sm:-left-7 top-3 w-2 h-2 rounded-full bg-primary/80 shadow-[0_0_12px_2px_rgba(255,255,255,0.15)] transition-transform duration-500 group-hover:scale-125"
            />
            <p
              className="font-editorial text-foreground/90"
              style={{
                fontSize: "16px",
                lineHeight: 1.7,
                letterSpacing: "0.005em",
              }}
            >
              {line}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

const CATEGORY_LABEL: Record<string, string> = {
  film_tv: "Film & TV",
  web_series: "Web Series",
  advertising: "Advertising & Brand",
  unreal: "Unreal Previz & Post Viz",
  ai: "Generative AI",
};

/* Forces a new compositing layer on iOS Safari so overflow:hidden + border-radius
   correctly clips the iframe content inside rounded containers. */
const IOS_OVERFLOW_FIX: React.CSSProperties = {
  WebkitTransform: "translateZ(0)",
  transform: "translateZ(0)",
};



export default function ProjectDetail() {
  const [, params] = useRoute("/work/:slug");
  const slug = params?.slug || "";
  const search = useSearch();
  const backHref = (() => {
    const sp = new URLSearchParams(search);
    const cat = sp.get("from");
    return cat && cat !== "all" ? `/work?category=${cat}` : "/work";
  })();
  const containerRef = useRef<HTMLDivElement>(null);
  const fsRef = useRef<HTMLIFrameElement>(null);
  const mobileVideoRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);

  /* Separate loaded states per viewport so the mobile iframe's onLoad cannot
     prematurely fade the desktop poster (and vice-versa). */
  const [desktopIframeLoaded, setDesktopIframeLoaded] = useState(false);
  const [mobileIframeLoaded, setMobileIframeLoaded] = useState(false);

  /* Delayed "video visible" flags — mirrors VideoEmbed.tsx's pattern.
     A 1400 ms delay on first load covers the white flash while the
     Gumlet/YouTube player JS initialises and overrides its white background.
     Without this delay, the poster fades out the instant onLoad fires but
     the player document is still white, producing a visible flash. */
  const [desktopVideoVisible, setDesktopVideoVisible] = useState(false);
  const [mobileVideoVisible, setMobileVideoVisible] = useState(false);
  useEffect(() => {
    if (!desktopIframeLoaded) return;
    const t = setTimeout(() => setDesktopVideoVisible(true), 1400);
    return () => clearTimeout(t);
  }, [desktopIframeLoaded]);
  useEffect(() => {
    if (!mobileIframeLoaded) return;
    const t = setTimeout(() => setMobileVideoVisible(true), 1000);
    return () => clearTimeout(t);
  }, [mobileIframeLoaded]);

  /* JS media query — renders only the iframe appropriate for the current
     viewport. Prevents two iframes loading the same video simultaneously,
     which was the root cause of the mid-video glitch. */
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    setIsDesktop(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  /* Stop background music for the entire project page */
  const { registerActiveVideo } = useMute();
  useEffect(() => {
    const release = registerActiveVideo();
    return release;
  }, [registerActiveVideo]);

  const { data: project, isLoading, error } = useGetProjectBySlug(slug);

  useSEO({
    title: project?.title ? `${project.title} — Open Slate VFX` : "Project — Open Slate VFX",
    description: project?.description
      ? project.description.slice(0, 160)
      : "Explore this VFX project by Open Slate — a Pune-Based VFX Studio for Films, Ads & Brands.",
    ogTitle: project?.title ? `${project.title} — Open Slate VFX` : "Open Slate VFX Project",
    ogDescription: project?.description ? project.description.slice(0, 200) : undefined,
    ogType: "article",
    canonicalPath: slug ? `/work/${slug}` : "/work",
  });

  /* Inject BreadcrumbList + VideoObject JSON-LD for this project */
  useEffect(() => {
    if (!project) return;
    const breadcrumb = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://openslatevfx.com/" },
        { "@type": "ListItem", "position": 2, "name": "Work", "item": "https://openslatevfx.com/work" },
        { "@type": "ListItem", "position": 3, "name": project.title, "item": `https://openslatevfx.com/work/${slug}` },
      ],
    };
    const videoObj = project.video_url ? {
      "@context": "https://schema.org",
      "@type": "VideoObject",
      "name": project.title,
      "description": project.description?.slice(0, 200) ?? `${project.title} — VFX by Open Slate`,
      "thumbnailUrl": `https://openslatevfx.com/images/mission-room.png`,
      "uploadDate": project.created_at ?? new Date().toISOString(),
      "publisher": {
        "@type": "Organization",
        "name": "Open Slate VFX",
        "url": "https://openslatevfx.com",
      },
    } : null;

    const removeExisting = () => {
      document.querySelectorAll('script[data-project-schema]').forEach(el => el.remove());
    };
    removeExisting();

    const addScript = (data: object) => {
      const s = document.createElement("script");
      s.type = "application/ld+json";
      s.setAttribute("data-project-schema", "true");
      s.textContent = JSON.stringify(data);
      document.head.appendChild(s);
    };
    addScript(breadcrumb);
    if (videoObj) addScript(videoObj);

    return removeExisting;
  }, [project, slug]);

  const { data: relatedData } = useGetProjects({
    limit: 6,
    category: project?.category,
  });

  useEffect(() => {
    if (!isLoading && project) {
      const timer = window.setTimeout(() => setEntered(true), 40);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isLoading, project]);

  const videoType = (!isLoading && !error && project?.video_url) ? getVideoType(project.video_url) : null;
  const heroIframeSrc = (() => {
    if (!project?.video_url || !videoType) return null;
    if (videoType === "gumlet") return getGumletEmbedUrl(project.video_url, { autoplay: true, muted: true, loop: false, controls: false, background: true });
    if (videoType === "youtube") return (getYouTubeEmbedUrl(project.video_url, { autoplay: true, muted: true, controls: true }) ?? "") + "&enablejsapi=1";
    if (videoType === "vimeo") return getVimeoEmbedUrl(project.video_url, { autoplay: true, muted: true, controls: true });
    return null;
  })();
  const heroIframeAllow = videoType === "youtube"
    ? "autoplay; fullscreen; accelerometer; encrypted-media"
    : videoType === "vimeo"
    ? "autoplay; fullscreen; picture-in-picture"
    : "accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write";

  /* Mobile iframe src — Gumlet uses a standard (non-background) embed with
     controls enabled so mobile users can pause/seek the video. YouTube and
     Vimeo already include controls in heroIframeSrc so we reuse it. */
  const mobileIframeSrc = (() => {
    if (!project?.video_url || !videoType) return null;
    if (videoType === "gumlet") return getGumletEmbedUrl(project.video_url, { autoplay: false, muted: false, controls: true });
    return heroIframeSrc;
  })();
  const heroPosterSrc = (() => {
    if (!project?.video_url || !videoType) return null;
    if (videoType === "gumlet") return getGumletThumbnail(project.video_url) || null;
    if (videoType === "youtube") return getYoutubeThumbnail(project.video_url) || null;
    if (videoType === "vimeo") return getVimeoThumbnail(project.video_url) || null;
    return null;
  })();

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="h-screen flex items-center justify-center flex-col gap-4">
        <h2 className="font-display text-4xl">Project Not Found</h2>
        <Link href="/work" className="text-primary hover:underline">
          Return to Work
        </Link>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={entered ? "project-detail-entered" : ""}>

      {/* ── Iframe hero — unified cover formula for Gumlet, YouTube, and Vimeo ── */}
      {heroIframeSrc && (
        <>
          {/* DESKTOP: full-viewport cinematic hero */}
          <div className="relative w-full h-screen hero-entrance overflow-hidden hidden md:block">
            {/* iframe sits at the bottom of the stack — its internal document
                starts white while the player JS boots, so we cover it with
                a black base layer and the poster until the video is ready. */}
            {isDesktop && (
              <iframe
                ref={fsRef}
                src={heroIframeSrc}
                referrerPolicy={videoType === "gumlet" ? "origin" : undefined}
                allow={heroIframeAllow}
                allowFullScreen
                onLoad={() => setDesktopIframeLoaded(true)}
                style={{
                  position: "absolute",
                  top: "50%",
                  left: "50%",
                  transform: "translate(-50%, -50%)",
                  width: "max(100%, 177.78vh)",
                  height: "max(100%, 56.25vw)",
                  border: "none",
                  pointerEvents: "auto",
                  zIndex: 0,
                  background: "#000",
                  colorScheme: "dark",
                }}
              />
            )}
            {/* Black base layer — hides the iframe's white init flash.
                Fades out once the player is ready. */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "#000",
                opacity: desktopVideoVisible ? 0 : 1,
                transition: "opacity 900ms ease",
                pointerEvents: "none",
                zIndex: 2,
              }}
            />
            {/* Poster — above black layer, fades out with it once video is playing */}
            {heroPosterSrc && (
              <img
                src={heroPosterSrc}
                alt=""
                aria-hidden
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  opacity: desktopVideoVisible ? 0 : 1,
                  transition: "opacity 900ms ease",
                  pointerEvents: "none",
                  zIndex: 3,
                }}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-background/75 via-background/10 to-transparent pointer-events-none" style={{ zIndex: 4 }} />
            <div className="absolute top-20 left-4 sm:left-8 z-30 hero-entrance">
              <Link href={backHref} className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold tracking-widest uppercase text-white bg-black/50 backdrop-blur-md border border-white/10 hover:bg-black/70 hover:text-primary transition-all focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none">
                <ArrowLeft className="w-4 h-4" /> Back to Work
              </Link>
            </div>
            {project.client_logo && (
              <div className="absolute top-20 right-4 sm:right-8 z-30 hero-entrance pointer-events-none">
                <div className="flex items-center px-4 py-2.5 bg-black/50 backdrop-blur-md border border-white/10 rounded-md" style={{ boxShadow: "0 8px 28px rgba(0,0,0,0.35)" }}>
                  <img src={project.client_logo} alt={project.client} style={{ height: "28px", width: "auto", maxWidth: "120px", objectFit: "contain", filter: "saturate(1.2) brightness(1.1) drop-shadow(0 0 10px rgba(255,255,255,0.18))" }} />
                </div>
              </div>
            )}
            <div className="absolute bottom-10 sm:bottom-14 md:bottom-20 left-0 right-0 px-4 sm:px-8 md:px-16 max-w-4xl pointer-events-none">
              <div className="flex items-center gap-3 mb-3 hero-entrance">
                <span className="block w-8 h-px bg-primary/70" />
                <span className="text-primary uppercase" style={{ fontFamily: "'Oswald', sans-serif", fontSize: "14px", fontWeight: 500, letterSpacing: "0.22em" }}>
                  {CATEGORY_LABEL[project.category] ?? project.category.replaceAll("_", " ")}
                </span>
              </div>
              <div className="hero-entrance mb-4" style={{ fontFamily: "'Poppins', sans-serif", fontSize: "20px", fontWeight: 300, letterSpacing: "0.16em", color: "rgba(255,255,255,0.55)" }}>
                {project.year}
              </div>
              <h1 className="font-display text-4xl sm:text-5xl md:text-7xl lg:text-8xl leading-[1.05] tracking-tight hero-entrance break-words">
                {project.title}
              </h1>
              {!project.client_logo && (
                <p className="hero-entrance mt-4" style={{ fontFamily: "'Poppins', sans-serif", fontSize: "18px", fontWeight: 300, letterSpacing: "0.06em", color: "rgba(255,255,255,0.55)" }}>
                  {project.client_display_text?.trim() || project.client}
                </p>
              )}
            </div>
          </div>

          {/* MOBILE: card layout — title above, 16:9 video card, fullscreen button */}
          <div className="md:hidden pt-20 pb-6 px-4">
            <div className="flex items-center justify-between mb-6">
              <Link href={backHref} className="inline-flex items-center gap-2 px-3 py-2 text-[10px] font-bold tracking-widest uppercase text-white bg-white/6 backdrop-blur-md border border-white/12 rounded-full hover:bg-white/12 transition-all">
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </Link>
              {project.client_logo && (
                <div className="flex items-center px-3 py-2 bg-black/50 backdrop-blur-md border border-white/10 rounded-md">
                  <img src={project.client_logo} alt={project.client} style={{ height: "22px", width: "auto", maxWidth: "90px", objectFit: "contain", filter: "saturate(1.2) brightness(1.1)" }} />
                </div>
              )}
            </div>
            <div className="flex items-center gap-3 mb-3">
              <span className="block w-6 h-px bg-primary/70" />
              <span className="text-primary uppercase" style={{ fontFamily: "'Oswald', sans-serif", fontSize: "11px", fontWeight: 500, letterSpacing: "0.22em" }}>
                {CATEGORY_LABEL[project.category] ?? project.category.replaceAll("_", " ")}
              </span>
              <span style={{ fontFamily: "'Poppins', sans-serif", fontSize: "11px", fontWeight: 300, letterSpacing: "0.12em", color: "rgba(255,255,255,0.38)" }}>
                {project.year}
              </span>
            </div>
            <h1 className="font-display text-3xl leading-[1.05] tracking-tight break-words mb-2">
              {project.title}
            </h1>
            {!project.client_logo && (
              <p className="mb-5" style={{ fontFamily: "'Poppins', sans-serif", fontSize: "15px", fontWeight: 300, letterSpacing: "0.04em", color: "rgba(255,255,255,0.45)" }}>
                {project.client_display_text?.trim() || project.client}
              </p>
            )}
            <div
              ref={mobileVideoRef}
              className="relative w-full overflow-hidden"
              style={{ aspectRatio: "16/9", borderRadius: 14, border: "1px solid rgba(255,255,255,0.10)", background: "#000", boxShadow: "0 8px 32px rgba(0,0,0,0.6)", ...IOS_OVERFLOW_FIX }}
            >
              {/* iframe at bottom of stack */}
              {!isDesktop && (
                <iframe
                  src={mobileIframeSrc ?? undefined}
                  referrerPolicy={videoType === "gumlet" ? "origin" : undefined}
                  allow={heroIframeAllow}
                  allowFullScreen
                  onLoad={() => setMobileIframeLoaded(true)}
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: "none", zIndex: 0, borderRadius: 14 }}
                />
              )}
              {/* Black base layer — covers iframe's white init flash */}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "#000",
                  opacity: mobileVideoVisible ? 0 : 1,
                  transition: "opacity 900ms ease",
                  pointerEvents: "none",
                  zIndex: 2,
                  borderRadius: 14,
                }}
              />
              {/* Poster — above black layer, fades out with it once video is playing */}
              {heroPosterSrc && (
                <img
                  src={heroPosterSrc}
                  alt=""
                  aria-hidden
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    opacity: mobileVideoVisible ? 0 : 1,
                    transition: "opacity 900ms ease",
                    pointerEvents: "none",
                    zIndex: 3,
                    borderRadius: 14,
                  }}
                />
              )}
              <button
                onClick={() => openMobileLandscapeVideo(project.video_url!)}
                className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 rounded-full"
                style={{
                  padding: "7px 13px",
                  background: "rgba(0,0,0,0.65)",
                  border: "1px solid rgba(255,255,255,0.18)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                  color: "rgba(255,255,255,0.85)",
                  fontSize: 9,
                  fontWeight: 600,
                  letterSpacing: "0.22em",
                  textTransform: "uppercase",
                }}
              >
                <Maximize2 size={11} />
                Full Screen
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── MP4 / no-video hero ── */}
      {!heroIframeSrc && (
        <>
          {/* DESKTOP */}
          <div className="relative w-full h-screen hero-entrance overflow-hidden hidden md:block">
            {videoType === "mp4" && project.video_url && (
              <VideoPlayer src={project.video_url} className="absolute inset-0 w-full h-full object-cover" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-background/75 via-background/10 to-transparent pointer-events-none" />
            <div className="absolute top-20 left-4 sm:left-8 z-30 hero-entrance">
              <Link href={backHref} className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold tracking-widest uppercase text-white bg-black/50 backdrop-blur-md border border-white/10 hover:bg-black/70 hover:text-primary transition-all focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none">
                <ArrowLeft className="w-4 h-4" /> Back to Work
              </Link>
            </div>
            {project.client_logo && (
              <div className="absolute top-20 right-4 sm:right-8 z-30 hero-entrance pointer-events-none">
                <div className="flex items-center px-4 py-2.5 bg-black/50 backdrop-blur-md border border-white/10 rounded-md" style={{ boxShadow: "0 8px 28px rgba(0,0,0,0.35)" }}>
                  <img src={project.client_logo} alt={project.client} style={{ height: "28px", width: "auto", maxWidth: "120px", objectFit: "contain", filter: "saturate(1.2) brightness(1.1) drop-shadow(0 0 10px rgba(255,255,255,0.18))" }} />
                </div>
              </div>
            )}
            <div className="absolute bottom-10 sm:bottom-14 md:bottom-20 left-0 right-0 px-4 sm:px-8 md:px-16 max-w-4xl pointer-events-none">
              <div className="flex items-center gap-3 mb-3 hero-entrance">
                <span className="block w-8 h-px bg-primary/70" />
                <span className="text-primary uppercase" style={{ fontFamily: "'Oswald', sans-serif", fontSize: "14px", fontWeight: 500, letterSpacing: "0.22em" }}>
                  {CATEGORY_LABEL[project.category] ?? project.category.replaceAll("_", " ")}
                </span>
              </div>
              <div className="hero-entrance mb-4" style={{ fontFamily: "'Poppins', sans-serif", fontSize: "20px", fontWeight: 300, letterSpacing: "0.16em", color: "rgba(255,255,255,0.55)" }}>
                {project.year}
              </div>
              <h1 className="font-display text-4xl sm:text-5xl md:text-7xl lg:text-8xl leading-[1.05] tracking-tight hero-entrance break-words">
                {project.title}
              </h1>
              {!project.client_logo && (
                <p className="hero-entrance mt-4" style={{ fontFamily: "'Poppins', sans-serif", fontSize: "18px", fontWeight: 300, letterSpacing: "0.06em", color: "rgba(255,255,255,0.55)" }}>
                  {project.client_display_text?.trim() || project.client}
                </p>
              )}
            </div>
          </div>

          {/* MOBILE */}
          <div className="md:hidden pt-20 pb-6 px-4">
            <div className="flex items-center justify-between mb-6">
              <Link href={backHref} className="inline-flex items-center gap-2 px-3 py-2 text-[10px] font-bold tracking-widest uppercase text-white bg-white/6 backdrop-blur-md border border-white/12 rounded-full hover:bg-white/12 transition-all">
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </Link>
              {project.client_logo && (
                <div className="flex items-center px-3 py-2 bg-black/50 backdrop-blur-md border border-white/10 rounded-md">
                  <img src={project.client_logo} alt={project.client} style={{ height: "22px", width: "auto", maxWidth: "90px", objectFit: "contain", filter: "saturate(1.2) brightness(1.1)" }} />
                </div>
              )}
            </div>
            <div className="flex items-center gap-3 mb-3">
              <span className="block w-6 h-px bg-primary/70" />
              <span className="text-primary uppercase" style={{ fontFamily: "'Oswald', sans-serif", fontSize: "11px", fontWeight: 500, letterSpacing: "0.22em" }}>
                {CATEGORY_LABEL[project.category] ?? project.category.replaceAll("_", " ")}
              </span>
              <span style={{ fontFamily: "'Poppins', sans-serif", fontSize: "11px", fontWeight: 300, letterSpacing: "0.12em", color: "rgba(255,255,255,0.38)" }}>
                {project.year}
              </span>
            </div>
            <h1 className="font-display text-3xl leading-[1.05] tracking-tight break-words mb-2">
              {project.title}
            </h1>
            {!project.client_logo && (
              <p className="mb-5" style={{ fontFamily: "'Poppins', sans-serif", fontSize: "15px", fontWeight: 300, letterSpacing: "0.04em", color: "rgba(255,255,255,0.45)" }}>
                {project.client_display_text?.trim() || project.client}
              </p>
            )}
            {videoType === "mp4" && project.video_url && (
              <div
                ref={mobileVideoRef}
                className="relative w-full overflow-hidden"
                style={{ aspectRatio: "16/9", borderRadius: 14, border: "1px solid rgba(255,255,255,0.10)", background: "#000", boxShadow: "0 8px 32px rgba(0,0,0,0.6)" }}
              >
                <VideoPlayer src={project.video_url} className="absolute inset-0 w-full h-full object-cover" />
                <button
                  onClick={() => openMobileLandscapeVideo(project.video_url!)}
                  className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 rounded-full"
                  style={{ padding: "7px 13px", background: "rgba(0,0,0,0.65)", border: "1px solid rgba(255,255,255,0.18)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", color: "rgba(255,255,255,0.85)", fontSize: 9, fontWeight: 600, letterSpacing: "0.22em", textTransform: "uppercase" }}
                >
                  <Maximize2 size={11} />
                  Full Screen
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Project Details */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 md:py-24 grid grid-cols-1 lg:grid-cols-3 gap-8 md:gap-16">
        <div className="lg:col-span-2 content-entrance">
          <div className="mb-8">
            <h2 className="font-display text-2xl sm:text-3xl">
              Project <span className="text-primary">Highlights</span>
            </h2>
          </div>

          <HighlightsDataLines text={project.highlights ?? ""} />
        </div>

        {/* Sidebar Specs */}
        <div className="glass-card p-6 sm:p-8 rounded-2xl h-fit content-entrance space-y-6">
          <h3
            className="border-b border-white/10 pb-4"
            style={{
              fontFamily: "'Oswald', sans-serif",
              fontSize: "13px",
              fontWeight: 500,
              letterSpacing: "0.14em",
              color: "rgba(255,255,255,0.95)",
              textTransform: "uppercase",
            }}
          >
            Project Specs
          </h3>

          <dl className="space-y-6">
            {([
              project.vfx_supervisor ? { label: "VFX Supervisor", value: project.vfx_supervisor } : null,
              project.vfx_producer ? { label: "VFX Producer", value: project.vfx_producer } : null,
              { label: "Year", value: String(project.year) },
            ] as Array<{ label: string; value: string } | null>).filter((x): x is { label: string; value: string } => x !== null).map(({ label, value }) => (
              <div key={label}>
                <dt
                  style={{
                    fontFamily: "'Oswald', sans-serif",
                    fontSize: "10px",
                    fontWeight: 500,
                    letterSpacing: "0.16em",
                    color: "rgba(255,255,255,0.65)",
                    textTransform: "uppercase",
                    marginBottom: "6px",
                  }}
                >
                  {label}
                </dt>
                <dd
                  style={{
                    fontFamily: "'Poppins', sans-serif",
                    fontSize: "17px",
                    fontWeight: 400,
                    letterSpacing: "0.02em",
                    color: "rgba(255,255,255,0.98)",
                  }}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Related Projects */}
      {(() => {
        const related = (relatedData?.data ?? [])
          .filter((p) => p.slug !== slug)
          .slice(0, 3);
        if (related.length === 0) return null;
        return (
          <div className="border-t border-white/8 py-12 md:py-24 px-4 sm:px-8 max-w-7xl mx-auto">
            <h2 className="font-display text-2xl sm:text-3xl mb-8 md:mb-12">
              More <span className="text-primary">Work</span>
            </h2>
            <div className="work-page grid grid-cols-1 md:grid-cols-3 gap-6">
              {related.map((p) => (
                <Link
                  key={p.id}
                  href={`/work/${p.slug}`}
                  className="work-card work-card-lite glass-card group relative flex flex-col overflow-hidden rounded-2xl transition-[border-color,transform] duration-300"
                >
                  {/* Media area */}
                  <div className="relative w-full overflow-hidden flex-1 bg-transparent aspect-[16/9]">
                    {p.video_url && (
                      <LazyVideoBackground
                        src={p.video_url}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-transparent" />

                    {/* Category badge */}
                    <div className="absolute top-4 left-4 z-10">
                      <span
                        className="inline-block px-3 py-[5px] uppercase text-primary bg-black/75 border border-white/10 rounded-full"
                        style={{
                          fontFamily: "'Oswald', sans-serif",
                          fontSize: "10px",
                          fontWeight: 500,
                          letterSpacing: "0.12em",
                        }}
                      >
                        {CATEGORY_LABEL[p.category] ?? p.category.replaceAll("_", " ")}
                      </span>
                    </div>

                    {/* Title over media */}
                    <div className="absolute bottom-0 left-0 right-0 z-10 p-5">
                      <h3 className="font-display text-white leading-tight tracking-wide text-xl md:text-2xl group-hover:text-primary transition-colors duration-300">
                        {p.title}
                      </h3>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="flex items-center justify-between px-5 py-3 border-t border-white/6 flex-shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {p.client_logo ? (
                        <img
                          src={p.client_logo}
                          alt={p.client}
                          className="h-4 object-contain max-w-[64px] flex-shrink-0"
                          style={{
                            opacity: 1,
                            filter:
                              "saturate(1.2) brightness(1.1) drop-shadow(0 0 10px rgba(255,255,255,0.18))",
                          }}
                        />
                      ) : (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />
                          <span
                            className="truncate"
                            style={{
                              fontFamily: "'Poppins', sans-serif",
                              fontSize: "15px",
                              fontWeight: 300,
                              letterSpacing: "0.05em",
                              color: "rgba(255,255,255,0.50)",
                            }}
                          >
                            {p.client_display_text?.trim() || p.client}
                          </span>
                        </>
                      )}
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-[color,transform] duration-300 flex-shrink-0 ml-3" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
