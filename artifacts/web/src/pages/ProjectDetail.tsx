import { useRoute, Link, useSearch } from "wouter";
import { usePageTransition } from "@/components/PageTransition";
import {
  useGetProjectBySlug,
  useGetProjects,
  getGetProjectBySlugQueryKey,
  getGetProjectsQueryKey,
} from "@workspace/api-client-react";
import { Loader2, ArrowLeft, ArrowUpRight, Maximize2 } from "lucide-react";
import { useRef, useEffect, useState } from "react";
import {
  VideoBackground,
  VideoPlayer,
  getGumletEmbedUrl,
  isGumlet,
} from "@/components/VideoEmbed";
import { openMobileLandscapeVideo } from "@/utils/mobileFullscreen";
import { useSEO } from "@/hooks/useSEO";
import { useMute } from "@/context/MuteContext";
import { useIsMobile } from "@/hooks/useIsMobile";

function LazyVideoBackground({
  src,
  className,
}: {
  src: string | null | undefined;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !src) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: "200px" },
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
     (legacy format) so existing DB records display as bullet points. */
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
    const timerIds: number[] = [];
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const target = entry.target as HTMLElement;
          const idx = Number(target.dataset.idx || "0");
          const id = window.setTimeout(() => {
            // id is a browser number timer handle
            target.style.opacity = "1";
            target.style.transform = "translateY(0)";
            target.style.filter = "blur(0)";
          }, idx * 90);
          timerIds.push(id);
          obs.unobserve(target);
        });
      },
      { threshold: 0.18 },
    );
    items.forEach((n) => obs.observe(n));
    return () => {
      obs.disconnect();
      timerIds.forEach((id) => window.clearTimeout(id));
    };
  }, [text]);

  if (lines.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">No highlights available.</p>
    );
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
          <div key={i} data-line data-idx={i} className="group relative py-2">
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
  const [desktopHeroLoaded, setDesktopHeroLoaded] = useState(false);
  const [mobileHeroLoaded, setMobileHeroLoaded] = useState(false);
  /* Mount ONLY the hero that is visible for this viewport. Previously both the
     desktop (muted, ambient) and the mobile (unmuted, with controls) Gumlet
     players were in the DOM with one hidden by CSS — a display:none iframe
     still downloads and plays, so desktops streamed a second, audible copy of
     the video and phones downloaded the full-viewport ambient player. */
  const isMobile = useIsMobile();

  const { navigateTo } = usePageTransition();

  /* Stop background music for the entire project page */
  const { registerActiveVideo } = useMute();
  useEffect(() => {
    const release = registerActiveVideo();
    return release;
  }, [registerActiveVideo]);

  const { data: project, isLoading, error } = useGetProjectBySlug(slug, {
    query: { queryKey: getGetProjectBySlugQueryKey(slug), staleTime: 5 * 60 * 1000 },
  });

  useSEO({
    title: project?.title
      ? `${project.title} — Open Slate VFX`
      : "Project — Open Slate VFX",
    description: project?.highlights
      ? project.highlights.slice(0, 160)
      : "Explore this VFX project by Open Slate — a Pune-Based VFX Studio for Films, Ads & Brands.",
    ogTitle: project?.title
      ? `${project.title} — Open Slate VFX`
      : "Open Slate VFX Project",
    ogDescription: project?.highlights
      ? project.highlights.slice(0, 200)
      : undefined,
    ogType: "article",
    canonicalPath: slug ? `/work/${slug}` : "/work",
  });

  /* Inject BreadcrumbList + VideoObject JSON-LD for this project */
  useEffect(() => {
    if (!project) return;
    const breadcrumb = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: "https://openslatevfx.com/",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Work",
          item: "https://openslatevfx.com/work",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: project.title,
          item: `https://openslatevfx.com/work/${slug}`,
        },
      ],
    };
    const videoObj = project.video_url
      ? {
          "@context": "https://schema.org",
          "@type": "VideoObject",
          name: project.title,
          description:
            project.highlights?.slice(0, 200) ??
            `${project.title} — VFX by Open Slate`,
          thumbnailUrl: project.poster_url ?? `https://openslatevfx.com/images/mission-room.png`,
          uploadDate: project.created_at ?? new Date().toISOString(),
          publisher: {
            "@type": "Organization",
            name: "Open Slate VFX",
            url: "https://openslatevfx.com",
          },
        }
      : null;

    const removeExisting = () => {
      document
        .querySelectorAll("script[data-project-schema]")
        .forEach((el) => el.remove());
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

  const relatedParams = { limit: 6, category: project?.category };
  const { data: relatedData } = useGetProjects(relatedParams, {
    // `enabled`: without it this fired once with category undefined (an
    // unfiltered list that was immediately thrown away) and again once the
    // project loaded — a wasted request on every project page.
    query: {
      queryKey: getGetProjectsQueryKey(relatedParams),
      enabled: !!project,
      staleTime: 5 * 60 * 1000,
    },
  });

  useEffect(() => {
    if (!isLoading && project) {
      const timer = window.setTimeout(() => setEntered(true), 40);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isLoading, project]);

  const gumletVideo =
    !isLoading && !error && project?.video_url
      ? isGumlet(project.video_url)
      : false;
  const gumletSrc =
    gumletVideo && project?.video_url
      ? getGumletEmbedUrl(project.video_url, {
          autoplay: true,
          muted: false,
          loop: false,
        })
      : null;

  /* Desktop hero — ambient background, no player UI at all.
     controls: false adds disable_player_controls + hides branding/watermark.
     muted: true is required for cross-browser autoplay without user interaction. */
  const desktopGumletSrc =
    gumletVideo && project?.video_url
      ? getGumletEmbedUrl(project.video_url, {
          autoplay: true,
          muted: true,
          loop: false,
          controls: false,
        })
      : null;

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
      {/* ── Gumlet hero ── */}
      {gumletSrc && (
        <>
          {/* DESKTOP: full-viewport cinematic hero */}
          {!isMobile && (
          <div className="relative w-full h-screen hero-entrance overflow-hidden hidden md:block bg-black">
            {/* Ambient background iframe — no player UI, pointer events off so it
                never shows controls. Double-click the hero to open the real player. */}
            <iframe
              ref={fsRef}
              src={desktopGumletSrc ?? undefined}
              referrerPolicy="origin"
              allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
              allowFullScreen
              onLoad={() => setDesktopHeroLoaded(true)}
              style={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                width: "max(100%, 177.78vh)",
                height: "max(100%, 56.25vw)",
                border: "none",
                pointerEvents: "none",
                backgroundColor: "#000",
              }}
            />
            {/* Black cover that fades away once the iframe is ready — prevents
                the white iframe flash and the Three.js grid showing through. */}
            <div
              aria-hidden
              style={{
                position: "absolute",
                inset: 0,
                background: "#000",
                zIndex: 2,
                pointerEvents: "none",
                transition: "opacity 0.6s ease",
                opacity: desktopHeroLoaded ? 0 : 1,
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-background/75 via-background/10 to-transparent pointer-events-none" />
            {/* Transparent double-click capture layer — sits above gradient, below nav/title.
                Double-clicking opens the video in Gumlet's native full player in a new tab. */}
            <div
              className="absolute inset-0"
              style={{ zIndex: 5, cursor: "default" }}
              onDoubleClick={() => {
                if (project.video_url) window.open(project.video_url, "_blank");
              }}
            />
            <div className="absolute top-20 left-4 sm:left-8 z-30 hero-entrance">
              <button
                type="button"
                onClick={() => navigateTo(backHref)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold tracking-widest uppercase text-white bg-black/50 backdrop-blur-md border border-white/10 hover:bg-black/70 hover:text-primary transition-all focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Work
              </button>
            </div>
            {project.client_logo && (
              <div className="absolute top-20 right-4 sm:right-8 z-30 hero-entrance pointer-events-none">
                <div
                  className="flex items-center px-4 py-2.5 bg-black/50 backdrop-blur-md border border-white/10 rounded-md"
                  style={{ boxShadow: "0 8px 28px rgba(0,0,0,0.35)" }}
                >
                  <img
                    src={project.client_logo}
                    alt={project.client}
                    style={{
                      height: "28px",
                      width: "auto",
                      maxWidth: "120px",
                      objectFit: "contain",
                      filter:
                        "saturate(1.2) brightness(1.1) drop-shadow(0 0 10px rgba(255,255,255,0.18))",
                    }}
                  />
                </div>
              </div>
            )}
            <div className="absolute bottom-10 sm:bottom-14 md:bottom-20 left-0 right-0 px-4 sm:px-8 md:px-16 max-w-4xl pointer-events-none">
              <div className="flex items-center gap-3 mb-3 hero-entrance">
                <span className="block w-8 h-px bg-primary/70" />
                <span
                  className="text-primary uppercase"
                  style={{
                    fontFamily: "'Oswald', sans-serif",
                    fontSize: "14px",
                    fontWeight: 500,
                    letterSpacing: "0.22em",
                  }}
                >
                  {CATEGORY_LABEL[project.category] ??
                    project.category?.replaceAll("_", " ") ?? ""}
                </span>
              </div>
              <div
                className="hero-entrance mb-4"
                style={{
                  fontFamily: "'Poppins', sans-serif",
                  fontSize: "20px",
                  fontWeight: 300,
                  letterSpacing: "0.16em",
                  color: "rgba(255,255,255,0.55)",
                }}
              >
                {project.year}
              </div>
              <h1 className="font-display text-4xl sm:text-5xl md:text-7xl lg:text-8xl leading-[1.05] tracking-tight hero-entrance break-words">
                {project.title}
              </h1>
              {!project.client_logo && (
                <p
                  className="hero-entrance mt-4"
                  style={{
                    fontFamily: "'Poppins', sans-serif",
                    fontSize: "18px",
                    fontWeight: 300,
                    letterSpacing: "0.06em",
                    color: "rgba(255,255,255,0.55)",
                  }}
                >
                  {project.client_display_text?.trim() || project.client}
                </p>
              )}
            </div>
          </div>
          )}

          {/* MOBILE: card layout — title above, 16:9 video card, fullscreen button */}
          {isMobile && (
          <div className="md:hidden pt-20 pb-6 px-4">
            {/* Top row: back + client logo */}
            <div className="flex items-center justify-between mb-6">
              <button
                type="button"
                onClick={() => navigateTo(backHref)}
                className="inline-flex items-center gap-2 px-3 py-2 text-[10px] font-bold tracking-widest uppercase text-white bg-white/6 backdrop-blur-md border border-white/12 rounded-full hover:bg-white/12 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              {project.client_logo && (
                <div className="flex items-center px-3 py-2 bg-black/50 backdrop-blur-md border border-white/10 rounded-md">
                  <img
                    src={project.client_logo}
                    alt={project.client}
                    style={{
                      height: "22px",
                      width: "auto",
                      maxWidth: "90px",
                      objectFit: "contain",
                      filter: "saturate(1.2) brightness(1.1)",
                    }}
                  />
                </div>
              )}
            </div>

            {/* Category + year */}
            <div className="flex items-center gap-3 mb-3">
              <span className="block w-6 h-px bg-primary/70" />
              <span
                className="text-primary uppercase"
                style={{
                  fontFamily: "'Oswald', sans-serif",
                  fontSize: "11px",
                  fontWeight: 500,
                  letterSpacing: "0.22em",
                }}
              >
                {CATEGORY_LABEL[project.category] ??
                  project.category?.replaceAll("_", " ") ?? ""}
              </span>
              <span
                style={{
                  fontFamily: "'Poppins', sans-serif",
                  fontSize: "11px",
                  fontWeight: 300,
                  letterSpacing: "0.12em",
                  color: "rgba(255,255,255,0.38)",
                }}
              >
                {project.year}
              </span>
            </div>

            {/* Title */}
            <h1 className="font-display text-3xl leading-[1.05] tracking-tight break-words mb-2">
              {project.title}
            </h1>
            {!project.client_logo && (
              <p
                className="mb-5"
                style={{
                  fontFamily: "'Poppins', sans-serif",
                  fontSize: "15px",
                  fontWeight: 300,
                  letterSpacing: "0.04em",
                  color: "rgba(255,255,255,0.45)",
                }}
              >
                {project.client_display_text?.trim() || project.client}
              </p>
            )}

            {/* 16:9 Video card */}
            <div
              ref={mobileVideoRef}
              className="relative w-full overflow-hidden"
              style={{
                aspectRatio: "16/9",
                borderRadius: 14,
                border: "1px solid rgba(255,255,255,0.10)",
                background: "#000",
                boxShadow: "0 8px 32px rgba(0,0,0,0.6)",
              }}
            >
              <iframe
                src={gumletSrc}
                referrerPolicy="origin"
                allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
                allowFullScreen
                onLoad={() => setMobileHeroLoaded(true)}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  border: "none",
                  backgroundColor: "#000",
                }}
              />
              {/* Black cover fades away once iframe is ready */}
              <div
                aria-hidden
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "#000",
                  zIndex: 2,
                  pointerEvents: "none",
                  transition: "opacity 0.6s ease",
                  opacity: mobileHeroLoaded ? 0 : 1,
                  borderRadius: 14,
                }}
              />
              {/* Fullscreen button — opens a clean player-only landscape fullscreen */}
              <button
                onClick={() => project.video_url && openMobileLandscapeVideo(project.video_url)}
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
          )}
        </>
      )}

      {/* ── Non-Gumlet hero ── */}
      {!gumletVideo && (
        <>
          {/* DESKTOP: full-viewport cinematic hero */}
          {!isMobile && (
          <div className="relative w-full h-screen hero-entrance overflow-hidden hidden md:block bg-black">
            <VideoPlayer
              src={project.video_url}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-background/75 via-background/10 to-transparent pointer-events-none" />
            <div className="absolute top-20 left-4 sm:left-8 z-30 hero-entrance">
              <button
                type="button"
                onClick={() => navigateTo(backHref)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold tracking-widest uppercase text-white bg-black/50 backdrop-blur-md border border-white/10 hover:bg-black/70 hover:text-primary transition-all focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Work
              </button>
            </div>
            {project.client_logo && (
              <div className="absolute top-20 right-4 sm:right-8 z-30 hero-entrance pointer-events-none">
                <div
                  className="flex items-center px-4 py-2.5 bg-black/50 backdrop-blur-md border border-white/10 rounded-md"
                  style={{ boxShadow: "0 8px 28px rgba(0,0,0,0.35)" }}
                >
                  <img
                    src={project.client_logo}
                    alt={project.client}
                    style={{
                      height: "28px",
                      width: "auto",
                      maxWidth: "120px",
                      objectFit: "contain",
                      filter:
                        "saturate(1.2) brightness(1.1) drop-shadow(0 0 10px rgba(255,255,255,0.18))",
                    }}
                  />
                </div>
              </div>
            )}
            <div className="absolute bottom-10 sm:bottom-14 md:bottom-20 left-0 right-0 px-4 sm:px-8 md:px-16 max-w-4xl pointer-events-none">
              <div className="flex items-center gap-3 mb-3 hero-entrance">
                <span className="block w-8 h-px bg-primary/70" />
                <span
                  className="text-primary uppercase"
                  style={{
                    fontFamily: "'Oswald', sans-serif",
                    fontSize: "14px",
                    fontWeight: 500,
                    letterSpacing: "0.22em",
                  }}
                >
                  {CATEGORY_LABEL[project.category] ??
                    project.category?.replaceAll("_", " ") ?? ""}
                </span>
              </div>
              <div
                className="hero-entrance mb-4"
                style={{
                  fontFamily: "'Poppins', sans-serif",
                  fontSize: "20px",
                  fontWeight: 300,
                  letterSpacing: "0.16em",
                  color: "rgba(255,255,255,0.55)",
                }}
              >
                {project.year}
              </div>
              <h1 className="font-display text-4xl sm:text-5xl md:text-7xl lg:text-8xl leading-[1.05] tracking-tight hero-entrance break-words">
                {project.title}
              </h1>
              {!project.client_logo && (
                <p
                  className="hero-entrance mt-4"
                  style={{
                    fontFamily: "'Poppins', sans-serif",
                    fontSize: "18px",
                    fontWeight: 300,
                    letterSpacing: "0.06em",
                    color: "rgba(255,255,255,0.55)",
                  }}
                >
                  {project.client_display_text?.trim() || project.client}
                </p>
              )}
            </div>
          </div>
          )}

          {/* MOBILE: card layout */}
          {isMobile && (
          <div className="md:hidden pt-20 pb-6 px-4">
            {/* Top row: back + client logo */}
            <div className="flex items-center justify-between mb-6">
              <button
                type="button"
                onClick={() => navigateTo(backHref)}
                className="inline-flex items-center gap-2 px-3 py-2 text-[10px] font-bold tracking-widest uppercase text-white bg-white/6 backdrop-blur-md border border-white/12 rounded-full hover:bg-white/12 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              {project.client_logo && (
                <div className="flex items-center px-3 py-2 bg-black/50 backdrop-blur-md border border-white/10 rounded-md">
                  <img
                    src={project.client_logo}
                    alt={project.client}
                    style={{
                      height: "22px",
                      width: "auto",
                      maxWidth: "90px",
                      objectFit: "contain",
                      filter: "saturate(1.2) brightness(1.1)",
                    }}
                  />
                </div>
              )}
            </div>

            {/* Category + year */}
            <div className="flex items-center gap-3 mb-3">
              <span className="block w-6 h-px bg-primary/70" />
              <span
                className="text-primary uppercase"
                style={{
                  fontFamily: "'Oswald', sans-serif",
                  fontSize: "11px",
                  fontWeight: 500,
                  letterSpacing: "0.22em",
                }}
              >
                {CATEGORY_LABEL[project.category] ??
                  project.category?.replaceAll("_", " ") ?? ""}
              </span>
              <span
                style={{
                  fontFamily: "'Poppins', sans-serif",
                  fontSize: "11px",
                  fontWeight: 300,
                  letterSpacing: "0.12em",
                  color: "rgba(255,255,255,0.38)",
                }}
              >
                {project.year}
              </span>
            </div>

            {/* Title */}
            <h1 className="font-display text-3xl leading-[1.05] tracking-tight break-words mb-2">
              {project.title}
            </h1>
            {!project.client_logo && (
              <p
                className="mb-5"
                style={{
                  fontFamily: "'Poppins', sans-serif",
                  fontSize: "15px",
                  fontWeight: 300,
                  letterSpacing: "0.04em",
                  color: "rgba(255,255,255,0.45)",
                }}
              >
                {project.client_display_text?.trim() || project.client}
              </p>
            )}

            {/* 16:9 Video card with native fullscreen button */}
            {project.video_url && (
              <div
                ref={mobileVideoRef}
                className="relative w-full overflow-hidden"
                style={{
                  aspectRatio: "16/9",
                  borderRadius: 14,
                  border: "1px solid rgba(255,255,255,0.10)",
                  background: "#000",
                  boxShadow: "0 8px 32px rgba(0,0,0,0.6)",
                }}
              >
                <VideoPlayer
                  src={project.video_url}
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <button
                  onClick={() => project.video_url && openMobileLandscapeVideo(project.video_url)}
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
            )}
          </div>
          )}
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
            {(
              [
                project.vfx_supervisor
                  ? { label: "VFX Supervisor", value: project.vfx_supervisor }
                  : null,
                project.vfx_producer
                  ? { label: "VFX Producer", value: project.vfx_producer }
                  : null,
                { label: "Year", value: String(project.year) },
              ] as Array<{ label: string; value: string } | null>
            )
              .filter((x): x is { label: string; value: string } => x !== null)
              .map(({ label, value }) => (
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
                        {CATEGORY_LABEL[p.category] ??
                          p.category?.replaceAll("_", " ") ?? ""}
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
