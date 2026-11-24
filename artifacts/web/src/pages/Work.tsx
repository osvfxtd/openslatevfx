import { useState, useRef, useEffect, useMemo, memo } from "react";
import { Link, useSearch } from "wouter";
import { useGetProjects, getGetProjectsQueryKey, GetProjectsCategory } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { Loader2, Play, ArrowUpRight, Sparkles, X, Film } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { TextReveal } from "@/components/TextReveal";
import { TiltCard } from "@/components/TiltCard";
import { getVideoType, getYouTubeId, getVimeoId, getGumletThumbnail } from "@/components/VideoEmbed";
import { useSEO } from "@/hooks/useSEO";


function getCardThumbnail(url: string | null | undefined): string | null {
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

// Static poster — no video ever loads on the Work grid.
// Clicking the card (or the play button) navigates to the project page.
function CardPoster({ src, posterUrl }: { src: string | null | undefined; posterUrl?: string | null }) {
  const thumbnail = posterUrl || getCardThumbnail(src);
  return (
    <div className="absolute inset-0 bg-zinc-900">
      {thumbnail && (
        <img
          src={thumbnail}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover"
          decoding="async"
          loading="lazy"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
      )}
    </div>
  );
}

const CATEGORIES = [
  { value: "all", label: "All Work" },
  { value: GetProjectsCategory.film_tv, label: "Film & TV" },
  { value: GetProjectsCategory.web_series, label: "Web Series" },
  { value: GetProjectsCategory.advertising, label: "Advertising & Brand" },
  { value: GetProjectsCategory.unreal, label: "Unreal Previz & Post Viz" },
  { value: GetProjectsCategory.ai, label: "Generative AI" },
];

const CATEGORY_LABEL: Record<string, string> = {
  film_tv: "Film & TV",
  web_series: "Web Series",
  advertising: "Advertising & Brand",
  unreal: "Unreal Previz & Post Viz",
  ai: "Generative AI",
};

const ProjectCard = memo(function ProjectCard({
  project,
  featured = false,
  activeCategory = "all",
}: {
  project: {
    id: number;
    slug: string;
    title: string;
    client: string;
    client_logo?: string | null;
    client_display_mode?: "logo" | "text";
    client_display_text?: string | null;
    year: number;
    category: string;
    video_url?: string | null;
    poster_url?: string | null;
  };
  featured?: boolean;
  activeCategory?: string;
}) {
  const href =
    activeCategory && activeCategory !== "all"
      ? `/work/${project.slug}?from=${activeCategory}`
      : `/work/${project.slug}`;

  return (
    <Link
      href={href}
      className={cn(
        "work-card work-card-lite glass-card group relative flex flex-col overflow-hidden",
        "transition-[border-color,transform] duration-300",
        featured ? "h-full" : ""
      )}
    >
      {/* Media area */}
      <div
        className={cn(
          "relative w-full overflow-hidden flex-1 bg-transparent",
          featured ? "min-h-[340px] md:min-h-[480px]" : "aspect-[16/9]"
        )}
      >
        <CardPoster src={project.video_url} posterUrl={project.poster_url} />

        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/05 to-transparent" />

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
            {CATEGORY_LABEL[project.category] ?? project.category?.replaceAll("_", " ") ?? ""}
          </span>
        </div>

        {/* Play icon — visual cue, click navigates to project page */}
        <div className="absolute inset-0 z-10 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
          <div className="w-14 h-14 rounded-full bg-primary/90 flex items-center justify-center shadow-[0_0_30px_rgba(255,255,255,0.15)]">
            <Play className="w-5 h-5 text-black fill-black ml-0.5" />
          </div>
        </div>

        <div className="absolute bottom-0 left-0 right-0 z-10 p-5">
          <h3
            className={cn(
              "font-display text-white leading-tight tracking-wide",
              featured ? "text-3xl md:text-4xl lg:text-5xl" : "text-xl md:text-2xl"
            )}
          >
            {project.title}
          </h3>
        </div>
      </div>

      {!featured && (
        <div className="flex items-center justify-between px-5 py-3 border-t border-white/6 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {project.client_display_mode === "logo" && project.client_logo ? (
              <img
                src={project.client_logo}
                alt={project.client}
                className="h-4 object-contain max-w-[64px] flex-shrink-0"
                style={{
                  opacity: 1,
                  filter:
                    "saturate(1.2) brightness(1.1) drop-shadow(0 0 10px rgba(255,255,255,0.18))",
                }}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = "none";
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
                    fontWeight: 400,
                    letterSpacing: "0.05em",
                    color: "rgba(255,255,255,0.88)",
                  }}
                >
                  {project.client_display_text?.trim() || project.client}
                </span>
              </>
            )}
          </div>
          <ArrowUpRight className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-[color,transform] duration-300 flex-shrink-0 ml-3" />
        </div>
      )}
    </Link>
  );
});

export default function Work() {
  useSEO({
    title: "Our Work — Open Slate VFX",
    description: "Explore our portfolio of visual effects for film, streaming platforms, and global advertising campaigns. From compositing to full CG environments.",
    ogTitle: "Our Work — Open Slate VFX",
    ogDescription: "Visual effects portfolio — film, streaming, and advertising. Browse our latest projects.",
    canonicalPath: "/work",
  });

  const search = useSearch();

  const [activeCategory, setActiveCategory] = useState<string>(() => {
    const params = new URLSearchParams(search);
    const cat = params.get("category");
    return cat && CATEGORIES.some((c) => c.value === cat) ? cat : "all";
  });

  useEffect(() => {
    const params = new URLSearchParams(search);
    const cat = params.get("category");
    const newCat = cat && CATEGORIES.some((c) => c.value === cat) ? cat : "all";
    setActiveCategory(newCat);
  }, [search]);

  const gridRef = useRef<HTMLDivElement>(null);

  const { data: allData, isLoading } = useGetProjects(
    { limit: 100 },
    /* Portfolio changes rarely — avoid refetching the full list every time the
       user bounces between /work and a project page. */
    { query: { queryKey: getGetProjectsQueryKey({ limit: 100 }), staleTime: 5 * 60 * 1000 } },
  );
  const categoriesWithProjects = useMemo(
    () => new Set<string>(allData?.data?.map((p) => p.category as string) ?? []),
    [allData?.data]
  );
  const filteredProjects = useMemo(() => {
    const data = allData?.data ?? [];
    if (activeCategory !== "all") return data.filter((p) => p.category === activeCategory);
    const shuffled = [...data];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }, [allData?.data, activeCategory]);
  const OPTIONAL_CATEGORIES = new Set(["ai", "unreal"]);
  const visibleCategories = CATEGORIES.filter(
    (cat) =>
      cat.value === "all" ||
      !OPTIONAL_CATEGORIES.has(cat.value) ||
      categoriesWithProjects.has(cat.value)
  );

  const [comingSoonBanner, setComingSoonBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && activeCategory !== "all" && filteredProjects.length === 0) {
      const label = CATEGORIES.find((c) => c.value === activeCategory)?.label ?? activeCategory;
      setComingSoonBanner(label);
      setActiveCategory("all");
    }
  }, [isLoading, filteredProjects.length, activeCategory]);

  useEffect(() => {
    if (!comingSoonBanner) return;
    const timer = setTimeout(() => setComingSoonBanner(null), 8000);
    return () => clearTimeout(timer);
  }, [comingSoonBanner]);

  useEffect(() => {
    if (!filteredProjects.length || !gridRef.current) return;

    const grid = gridRef.current;
    const cards = Array.from(
      grid.querySelectorAll<HTMLElement>(".work-card-wrapper")
    );
    if (cards.length === 0) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    /* Use clientWidth — more reliable than innerWidth on older Android WebViews */
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth || 0;
    const isMobile = viewportWidth < 768;

    if (reducedMotion || isMobile) {
      gsap.set(cards, { opacity: 1, scale: 1, y: 0 });
      return;
    }

    cards.forEach((card) => {
      gsap.fromTo(
        card,
        { opacity: 0, scale: 0.7, y: 30 },
        {
          opacity: 1,
          scale: 1,
          y: 0,
          duration: 0.55,
          ease: "back.out(1.6)",
          scrollTrigger: {
            trigger: card,
            start: "top 88%",
            toggleActions: "play none none none",
            once: true,
          },
        }
      );
    });

    const refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 300);

    /* Safety fallback: if ScrollTrigger never fires on an older browser,
       force all cards visible after 3 seconds so nothing is permanently hidden */
    const safetyTimer = window.setTimeout(() => {
      cards.forEach((card) => {
        if (parseFloat(getComputedStyle(card).opacity) < 0.5) {
          gsap.set(card, { opacity: 1, scale: 1, y: 0, clearProps: "all" });
        }
      });
    }, 3000);

    return () => {
      window.clearTimeout(refreshTimer);
      window.clearTimeout(safetyTimer);
      ScrollTrigger.getAll().forEach((t) => {
        const trig = t.trigger as HTMLElement | undefined;
        if (trig && cards.includes(trig)) t.kill();
      });
      gsap.set(cards, { clearProps: "all" });
    };
  }, [filteredProjects, activeCategory]);

  const projects = filteredProjects;

  return (
    <div className="work-page pt-24 md:pt-32 pb-16 md:pb-32">
      {/* Header */}
      <div className="mb-8 md:mb-14 text-center px-4 sm:px-8">
        <h1 className="font-display text-5xl md:text-8xl mb-6 md:mb-8 leading-[1.05]">
          <TextReveal stagger={0.09}>OUR </TextReveal>
          <TextReveal className="text-primary" delay={0.09} stagger={0.09}>
            WORK
          </TextReveal>
        </h1>

        {/* Category filters */}
        <div className="flex flex-wrap justify-center gap-2">
          {visibleCategories.map((cat) => (
            <button
              key={cat.value}
              onClick={() => setActiveCategory(cat.value)}
              className={cn(
                "px-5 py-2 text-[10px] tracking-[0.16em] uppercase transition-all duration-300 rounded-full border focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none",
                activeCategory === cat.value
                  ? "bg-transparent border-white text-white"
                  : "bg-transparent border-white/15 text-white/40 hover:border-white/50 hover:text-white"
              )}
              style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 500 }}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Coming-soon banner */}
      {comingSoonBanner && (
        <div
          className="mx-6 sm:mx-10 max-w-3xl lg:mx-auto mb-8 flex items-start gap-4 px-5 py-4 rounded-2xl"
          style={{
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.12)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
          }}
        >
          <span
            className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center mt-0.5"
            style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.14)" }}
          >
            <Sparkles className="w-4 h-4 text-primary" />
          </span>
          <div className="flex-1 min-w-0">
            <p
              className="text-sm font-medium mb-0.5"
              style={{ color: "rgba(255,255,255,0.90)", fontFamily: "'Poppins', sans-serif", letterSpacing: "0.02em" }}
            >
              {comingSoonBanner} — Coming Soon
            </p>
            <p
              className="text-xs"
              style={{ color: "rgba(255,255,255,0.42)", fontFamily: "'Poppins', sans-serif", lineHeight: 1.7 }}
            >
              We're currently working on exciting projects in this category. Stay tuned — something incredible is on its way.
            </p>
          </div>
          <button
            onClick={() => setComingSoonBanner(null)}
            className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/10 mt-0.5"
            style={{ color: "rgba(255,255,255,0.35)" }}
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Grid */}
      {isLoading ? (
        <div className="h-64 flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </div>
      ) : projects.length === 0 ? (
        <div className="h-64 flex flex-col items-center justify-center gap-4 text-center px-6">
          <Film className="w-10 h-10 text-white/20" />
          <p
            className="text-white/40"
            style={{ fontFamily: "'Poppins', sans-serif", fontSize: "15px" }}
          >
            No projects found in this category yet.
          </p>
        </div>
      ) : (
        <div
          ref={gridRef}
          className="px-6 sm:px-10 max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6"
        >
          {projects.map((project) => (
            <div key={project.id} className="work-card-wrapper">
              <TiltCard
                className="rounded-2xl h-full"
                intensity={7}
                shine
                shineColor="rgba(255,255,255,0.09)"
              >
                <ProjectCard project={project} activeCategory={activeCategory} />
              </TiltCard>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
