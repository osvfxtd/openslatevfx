import { TextReveal } from "@/components/TextReveal";
import { OptimizedImage } from "@/components/OptimizedImage";
import { useSEO } from "@/hooks/useSEO";
import { useParallax } from "@/hooks/useParallax";
import { TiltCard } from "@/components/TiltCard";
import { useTeamMembersQuery } from "@/hooks/useSiteData";
const craftingRealitiesWebP = `${import.meta.env.BASE_URL}images/crafting-realities.webp`;
const craftingRealitiesPng = `${import.meta.env.BASE_URL}images/crafting-realities.png`;
const whoWeAreWebP = `${import.meta.env.BASE_URL}images/who-we-are.webp`;
const whoWeArePng = `${import.meta.env.BASE_URL}images/who-we-are.png`;
const missionRoomWebP = `${import.meta.env.BASE_URL}images/mission-room.webp`;
const missionRoomPng = `${import.meta.env.BASE_URL}images/mission-room.png`;

const PARA_STYLE = {
  color: "#C5C5C5",
  fontFamily: "'Poppins', sans-serif",
  fontSize: "1rem",
  fontWeight: 400,
  lineHeight: "1.9",
  letterSpacing: "0.025em",
} as const;

const CAPABILITIES = [
  "Roto & Paint",
  "Compositing",
  "CG Asset Development",
  "Unreal & AI",
  "FX & Simulation",
  "Animation & Rigging",
  "Pre-Production & Concept",
  "Virtual Production",
];

function StudioImage({
  flipCorners = false,
  srcWebP,
  src,
  alt = "Open Slate VFX",
}: {
  flipCorners?: boolean;
  srcWebP?: string;
  src?: string;
  alt?: string;
}) {
  const fallback =
    src ??
    "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  return (
    <TiltCard intensity={6} shine shineColor="rgba(255,255,255,0.10)" className="relative">
      <div
        className="aspect-square p-2 relative"
        style={{
          background: "rgba(255,255,255,0.09)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          border: "1px solid rgba(255,255,255,0.16)",
          borderRadius: "16px",
          boxShadow: "0 4px 14px rgba(0,0,0,0.40), 0 18px 48px rgba(0,0,0,0.32), inset 0 1px 0 rgba(255,255,255,0.16)",
        }}
      >
        <picture className="w-full h-full block">
          {srcWebP && <source srcSet={srcWebP} type="image/webp" />}
          <img
            src={fallback}
            alt={alt}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover grayscale opacity-80 hover:grayscale-0 hover:opacity-100 transition-all duration-700"
          />
        </picture>
        {flipCorners ? (
          <>
            <div className="hidden sm:block absolute -bottom-6 -left-6 w-20 md:w-32 h-20 md:h-32 border-l-2 border-b-2 border-primary" />
            <div className="hidden sm:block absolute -top-6 -right-6 w-20 md:w-32 h-20 md:h-32 border-r-2 border-t-2 border-primary" />
          </>
        ) : (
          <>
            <div className="hidden sm:block absolute -bottom-6 -right-6 w-20 md:w-32 h-20 md:h-32 border-r-2 border-b-2 border-primary" />
            <div className="hidden sm:block absolute -top-6 -left-6 w-20 md:w-32 h-20 md:h-32 border-l-2 border-t-2 border-primary" />
          </>
        )}
      </div>
    </TiltCard>
  );
}

export default function About() {
  useSEO({
    title: "About Us — Open Slate VFX",
    description: "Meet the team behind Open Slate VFX — a passionate group of artists and technologists in Pune, India, delivering world-class VFX for film and streaming.",
    ogTitle: "About Open Slate VFX",
    ogDescription: "Artists and technologists crafting world-class VFX from Pune, India. Learn our story and meet the team.",
    ogImage: "/images/mission-room.png",
    canonicalPath: "/about",
  });

  const headingRef = useParallax<HTMLHeadingElement>(0.4);
  const leadershipRef = useParallax<HTMLHeadingElement>(0.35);
  const { team, isLoading: teamLoading, isError: teamError } = useTeamMembersQuery();

  return (
    <div className="pt-20 md:pt-32 pb-12 md:pb-24 px-4 sm:px-8 max-w-7xl mx-auto">
      {/* HERO — CRAFTING REALITIES */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 md:gap-16 items-center mb-16 md:mb-32">
        <div>
          <h1
            ref={headingRef}
            className="font-display text-5xl md:text-8xl mb-6 md:mb-8 leading-[1.05]"
          >
            <TextReveal stagger={0.07}>CRAFTING</TextReveal>
            <TextReveal className="text-primary" delay={0.12} stagger={0.07}>REALITIES</TextReveal>
          </h1>
          <p className="mb-7" style={PARA_STYLE}>
            Born in 2018 from a single conviction: that the world's finest visual storytelling demands both uncompromising craft and fearless technology. Open Slate was built to prove it.
          </p>
          <p style={PARA_STYLE}>
            Rooted in Pune. Trusted globally. Our boutique scale means every director, every showrunner receives our complete focus — big-studio firepower, without the distance.
          </p>
        </div>
        <StudioImage
            srcWebP={missionRoomWebP}
            src={missionRoomPng}
            alt="Open Slate VFX review room"
          />
      </section>

      {/* WHO WE ARE — full-service VFX studio */}
      <section className="pt-12 md:pt-24 mb-16 md:mb-32" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 md:gap-16 items-center">
          <div className="order-2 lg:order-1">
            <StudioImage
              flipCorners
              srcWebP={whoWeAreWebP}
              src={whoWeArePng}
              alt="Open Slate VFX team at work"
            />
          </div>
          <div className="order-1 lg:order-2">
            <h2 className="font-display text-4xl md:text-6xl mb-6 md:mb-8 leading-[1.05]">
              <TextReveal stagger={0.07}>WHO </TextReveal>
              <TextReveal className="text-primary" delay={0.1} stagger={0.07}>WE ARE</TextReveal>
            </h2>
            <p className="mb-6" style={PARA_STYLE}>
              Open Slate VFX is a fast-emerging studio, and an indispensable part of film making.
            </p>
            <p className="mb-6" style={PARA_STYLE}>
              We cater to VFX Services for film, advertisement, episodic, along with a wide range of services from Roto, Paint, Compositing, CG Asset development, Unreal &amp; AI, FX, Animation and Rigging.
            </p>
            <p className="mb-6" style={PARA_STYLE}>
              We also provide pre-production services from the concept stage, and we can work with the production team during the scripting process for all the VFX requirements that might arise.
            </p>
            <p style={PARA_STYLE}>
              Full-service VFX company. We create photorealistic virtual worlds using game engine technology for all kinds of video production.
            </p>

            <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-3">
              {CAPABILITIES.map((cap) => (
                <li
                  key={cap}
                  className="flex items-center gap-3 text-sm tracking-wide"
                  style={{ color: "rgba(255,255,255,0.78)", fontFamily: "'Poppins', sans-serif" }}
                >
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />
                  {cap}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* OUR MISSION */}
      <section className="pt-12 md:pt-24 mb-16 md:mb-32" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 md:gap-16 items-center">
          <div>
            <h2 className="font-display text-4xl md:text-6xl mb-6 md:mb-8 leading-[1.05]">
              <TextReveal stagger={0.07}>OUR </TextReveal>
              <TextReveal className="text-primary" delay={0.1} stagger={0.07}>MISSION</TextReveal>
            </h2>
            <p className="mb-6" style={PARA_STYLE}>
              At Open Slate VFX, our mission is to deliver world-class visual storytelling through cutting-edge technology, creative excellence, and future-forward workflows.
            </p>
            <p className="mb-6" style={PARA_STYLE}>
              We combine high-end Visual Effects with the power of Generative AI, real-time pipelines, and virtual production to create seamless, scalable, and visually compelling content. From pre-production to post-production, we offer end-to-end solutions powered by state-of-the-art infrastructure, including advanced motion capture (mocap) and virtual production facilities.
            </p>
            <p className="mb-6" style={PARA_STYLE}>
              Our approach blends artistry with innovation—leveraging AI-assisted workflows for faster iteration, enhanced realism, and intelligent automation without compromising creative integrity.
            </p>
            <p className="mb-6" style={PARA_STYLE}>
              We collaborate with both international and regional clients, adapting to projects of all scales while maintaining global industry standards. As the media and entertainment landscape continues to evolve, we aim to stay at the forefront—pioneering new techniques, embracing emerging technologies, and constantly redefining what’s possible in visual effects.
            </p>
            <p
              className="font-editorial italic"
              style={{ ...PARA_STYLE, color: "rgba(255,255,255,0.92)", borderLeft: "2px solid hsl(var(--primary))", paddingLeft: "1.25rem" }}
            >
              Open Slate VFX delivers world-class visual effects powered by cutting-edge technology, generative AI, and end-to-end production expertise.
            </p>
          </div>
          <StudioImage srcWebP={craftingRealitiesWebP} src={craftingRealitiesPng} />
        </div>
      </section>

      {/* STUDIO LEADERSHIP */}
      <section className="pt-12 md:pt-24" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
        <h2
          ref={leadershipRef}
          className="font-display text-3xl md:text-6xl mb-8 md:mb-12 text-center"
        >
          <TextReveal stagger={0.07}>STUDIO </TextReveal>
          <TextReveal className="text-primary" delay={0.1} stagger={0.07}>LEADERSHIP</TextReveal>
        </h2>
        {teamError && (
          <p className="text-center text-sm py-8" style={{ color: "rgba(255,255,255,0.35)" }}>
            Unable to load team members. Please try again later.
          </p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {teamLoading
            ? Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="liquid-glass-card animate-pulse"
                  style={{ borderRadius: 12, minHeight: 280 }}
                >
                  <div className="p-6 flex flex-col items-center gap-4">
                    <div className="w-48 h-48 rounded-full" style={{ background: "rgba(255,255,255,0.07)" }} />
                    <div className="h-4 w-32 rounded" style={{ background: "rgba(255,255,255,0.07)" }} />
                    <div className="h-3 w-24 rounded" style={{ background: "rgba(255,255,255,0.05)" }} />
                  </div>
                </div>
              ))
            : team.map((member) => (
                <TiltCard key={member.id} intensity={8} shine shineColor="rgba(255,255,255,0.11)" className="text-center group liquid-glass-card">
                  <div className="p-6">
                    <div
                      className="w-48 h-48 mx-auto rounded-full mb-6 overflow-hidden relative flex items-center justify-center"
                      style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.14)", boxShadow: "0 4px 14px rgba(0,0,0,0.38), 0 12px 32px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.14)" }}
                    >
                      <OptimizedImage
                        src={member.photo_url}
                        alt={member.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover grayscale opacity-70 group-hover:grayscale-0 transition-all duration-500 absolute inset-0"
                        onError={(e) => {
                          const img = e.currentTarget;
                          img.style.display = "none";
                          const fallback = img.nextElementSibling as HTMLElement | null;
                          if (fallback) fallback.style.display = "flex";
                        }}
                      />
                      <span
                        className="font-display text-4xl text-primary select-none"
                        style={{ display: "none" }}
                        aria-hidden="true"
                      >
                        {(member.name ?? "").split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
                      </span>
                    </div>
                    <h3 className="font-subheading text-2xl tracking-widest">{member.name}</h3>
                    <p className="text-primary text-sm font-bold uppercase tracking-widest mt-2">{member.role}</p>
                    {member.bio && (
                      <p className="font-editorial text-sm mt-3" style={{ color: "rgba(255,255,255,0.36)", lineHeight: "1.85", letterSpacing: "0.02em" }}>{member.bio}</p>
                    )}
                  </div>
                </TiltCard>
              ))}
        </div>
      </section>
    </div>
  );
}
