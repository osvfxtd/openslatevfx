import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useSEO } from "@/hooks/useSEO";
import { usePageTransition } from "@/components/PageTransition";

const GLITCH_CHARS = "!X#@%█▓▒░01▄▀■◆";

function useGlitchText(text: string, intervalMs = 4200) {
  const [display, setDisplay] = useState(text);
  useEffect(() => {
    let loop: ReturnType<typeof setInterval>;
    let inner: ReturnType<typeof setInterval>;
    const run = () => {
      let i = 0;
      inner = setInterval(() => {
        setDisplay(
          text.split("").map((c, idx) =>
            idx < i ? c : GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)]
          ).join("")
        );
        i += 0.4;
        if (i >= text.length) { setDisplay(text); clearInterval(inner); }
      }, 32);
    };
    run();
    loop = setInterval(run, intervalMs);
    return () => { clearInterval(loop); clearInterval(inner); };
  }, [text, intervalMs]);
  return display;
}

export default function NotFound() {
  useSEO({
    title: "404 — Page Not Found | Open Slate VFX",
    description: "This page doesn't exist. Head back to Open Slate VFX and explore our portfolio, team, and open roles.",
  });

  const { navigateTo } = usePageTransition();
  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const slateRef     = useRef<HTMLDivElement>(null);
  const clapRef      = useRef<HTMLDivElement>(null);
  const num404Ref    = useRef<HTMLHeadingElement>(null);
  const headlineRef  = useRef<HTMLDivElement>(null);
  const subRef       = useRef<HTMLDivElement>(null);
  const btnRef       = useRef<HTMLAnchorElement>(null);
  const scanRef      = useRef<HTMLDivElement>(null);
  const glitch404    = useGlitchText("404");

  /* ── starfield canvas ── */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let af: number;
    const stars: { x:number; y:number; z:number; px:number; py:number }[] = [];
    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    resize();
    window.addEventListener("resize", resize);
    for (let i = 0; i < 220; i++)
      stars.push({ x: Math.random()*canvas.width - canvas.width/2, y: Math.random()*canvas.height - canvas.height/2, z: Math.random()*canvas.width, px:0, py:0 });
    const draw = () => {
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      ctx.fillRect(0,0,canvas.width,canvas.height);
      const cx=canvas.width/2, cy=canvas.height/2;
      stars.forEach(s => {
        s.px=(s.x/s.z)*canvas.width+cx; s.py=(s.y/s.z)*canvas.height+cy;
        s.z-=0.9;
        if(s.z<=0){ s.x=Math.random()*canvas.width-cx; s.y=Math.random()*canvas.height-cy; s.z=canvas.width; s.px=(s.x/s.z)*canvas.width+cx; s.py=(s.y/s.z)*canvas.height+cy; }
        const sx=(s.x/s.z)*canvas.width+cx, sy=(s.y/s.z)*canvas.height+cy;
        const size=Math.max(0.1,(1-s.z/canvas.width)*1.8), op=1-s.z/canvas.width;
        ctx.beginPath(); ctx.strokeStyle=`rgba(255,255,255,${op*0.55})`; ctx.lineWidth=size;
        ctx.moveTo(s.px,s.py); ctx.lineTo(sx,sy); ctx.stroke();
      });
      af=requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(af); window.removeEventListener("resize", resize); };
  }, []);

  /* ── green scan beam ── */
  useEffect(() => {
    const el = scanRef.current;
    if (!el) return;
    const tween = gsap.to(el, { y: "100vh", duration: 3.8, ease: "none", repeat: -1, delay: 1 });
    return () => { tween.kill(); };
  }, []);

  /* ── entrance timeline ── */
  useEffect(() => {
    const tl = gsap.timeline({ delay: 0.2 });
    let glowTween: gsap.core.Tween | null = null;

    if (clapRef.current) {
      gsap.set(clapRef.current, { rotateX: -60, transformOrigin: "bottom center", opacity: 1 });
      tl.to(clapRef.current, { rotateX: 0, duration: 0.5, ease: "power4.out" }, 0.1);
    }
    if (slateRef.current) {
      tl.fromTo(slateRef.current, { opacity: 0, y: 36, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.75, ease: "power3.out" }, 0);
    }
    if (num404Ref.current) {
      tl.fromTo(num404Ref.current, { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: 0.6, ease: "power2.out" }, 0.2);
      glowTween = gsap.to(num404Ref.current, {
        textShadow: "0 0 40px rgba(74,222,128,0.55), 0 0 90px rgba(74,222,128,0.25), 0 0 160px rgba(74,222,128,0.1)",
        duration: 2.2, ease: "sine.inOut", repeat: -1, yoyo: true, delay: 1
      });
    }
    const below = [headlineRef.current, subRef.current, btnRef.current].filter(Boolean);
    if (below.length) {
      tl.fromTo(below, { opacity: 0, y: 20 }, { opacity: 1, y: 0, stagger: 0.12, duration: 0.65, ease: "power3.out" }, 0.55);
    }

    return () => {
      tl.kill();
      glowTween?.kill();
    };
  }, []);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-black flex flex-col items-center justify-center">

      {/* starfield */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full opacity-70" />

      {/* deep green ambient bloom */}
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: "radial-gradient(ellipse 70% 55% at 50% 50%, rgba(74,222,128,0.07) 0%, transparent 65%)" }} />

      {/* hard vignette */}
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: "radial-gradient(ellipse 85% 75% at 50% 50%, transparent 35%, rgba(0,0,0,0.85) 100%)" }} />

      {/* CRT scanlines */}
      <div className="absolute inset-0 pointer-events-none"
        style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(0,0,0,0.06) 3px, rgba(0,0,0,0.06) 4px)" }} />

      {/* film grain */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.04]"
        style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")", backgroundSize: "128px 128px" }} />

      {/* green scan beam */}
      <div
        ref={scanRef}
        className="absolute left-0 right-0 pointer-events-none"
        style={{
          top: "-2px", height: "2px",
          background: "linear-gradient(90deg, transparent 0%, rgba(74,222,128,0.0) 10%, rgba(74,222,128,0.7) 50%, rgba(74,222,128,0.0) 90%, transparent 100%)",
          boxShadow: "0 0 24px 6px rgba(74,222,128,0.25)",
        }}
      />

      {/* sprocket holes — left */}
      <div className="hidden sm:flex absolute left-0 top-0 bottom-0 w-8 flex-col justify-around items-center pointer-events-none"
        style={{ borderRight: "1px solid rgba(74,222,128,0.12)" }}>
        {Array.from({ length: 16 }).map((_, i) => (
          <div key={i} className="w-3 h-4 rounded-sm"
            style={{ border: "1px solid rgba(74,222,128,0.22)", background: "transparent" }} />
        ))}
      </div>
      {/* sprocket holes — right */}
      <div className="hidden sm:flex absolute right-0 top-0 bottom-0 w-8 flex-col justify-around items-center pointer-events-none"
        style={{ borderLeft: "1px solid rgba(74,222,128,0.12)" }}>
        {Array.from({ length: 16 }).map((_, i) => (
          <div key={i} className="w-3 h-4 rounded-sm"
            style={{ border: "1px solid rgba(74,222,128,0.22)", background: "transparent" }} />
        ))}
      </div>

      {/* ── MAIN CARD ── */}
      <div className="relative z-10 flex flex-col items-center gap-7 px-10 w-full max-w-[640px]">

        {/* Clapperboard */}
        <div ref={slateRef} className="w-full opacity-0" style={{ perspective: "900px" }}>

          {/* clapper flap */}
          <div
            ref={clapRef}
            className="w-full h-11 rounded-t-xl overflow-hidden"
            style={{
              background: "repeating-linear-gradient(112deg, #fff 0px, #fff 20px, #0a0a0a 20px, #0a0a0a 40px)",
              boxShadow: "0 -4px 20px rgba(74,222,128,0.15)",
            }}
          />

          {/* slate body */}
          <div
            className="w-full rounded-b-xl"
            style={{
              background: "rgba(4,6,10,0.96)",
              border: "1px solid rgba(74,222,128,0.2)",
              borderTop: "none",
              boxShadow: "0 0 0 1px rgba(74,222,128,0.06), 0 40px 100px rgba(0,0,0,0.8), 0 0 80px rgba(74,222,128,0.08)",
            }}
          >
            {/* metadata bar */}
            <div className="flex items-center justify-between px-6 pt-5 pb-4"
              style={{ borderBottom: "1px solid rgba(74,222,128,0.1)" }}>
              <div>
                <p className="font-mono text-[8px] tracking-[0.4em] mb-1" style={{ color: "rgba(74,222,128,0.45)" }}>PRODUCTION</p>
                <p className="font-mono text-xs tracking-[0.2em] text-white/80 uppercase">Open Slate VFX</p>
              </div>
              <div className="text-center">
                <p className="font-mono text-[8px] tracking-[0.4em] mb-1" style={{ color: "rgba(74,222,128,0.45)" }}>SCENE</p>
                <p className="font-mono text-xs tracking-[0.2em] uppercase" style={{ color: "rgba(74,222,128,0.9)" }}>NOT FOUND</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-[8px] tracking-[0.4em] mb-1" style={{ color: "rgba(74,222,128,0.45)" }}>TAKE</p>
                <p className="font-mono text-xs tracking-[0.2em] text-white/70 uppercase">Ω — 1</p>
              </div>
            </div>

            {/* giant 404 */}
            <div className="relative flex items-center justify-center py-6 select-none overflow-hidden">
              {/* green bloom layers */}
              <span className="absolute font-display text-[clamp(6rem,24vw,14rem)] leading-none pointer-events-none"
                aria-hidden style={{ color: "rgba(74,222,128,0.06)", filter: "blur(28px)", transform: "scale(1.15)" }}>404</span>
              <span className="absolute font-display text-[clamp(6rem,24vw,14rem)] leading-none pointer-events-none"
                aria-hidden style={{ color: "rgba(74,222,128,0.04)", filter: "blur(8px)", transform: "translate(4px, -2px)" }}>404</span>
              <h1
                ref={num404Ref}
                className="font-display text-[clamp(6rem,24vw,14rem)] leading-none text-white relative opacity-0"
                style={{ textShadow: "0 0 40px rgba(74,222,128,0.3), 0 0 80px rgba(74,222,128,0.12)" }}
              >
                {glitch404}
              </h1>
            </div>

            {/* bottom bar */}
            <div className="flex items-center justify-between px-6 pb-5 pt-4"
              style={{ borderTop: "1px solid rgba(74,222,128,0.1)" }}>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "rgba(74,222,128,0.8)", boxShadow: "0 0 8px rgba(74,222,128,0.6)" }} />
                <p className="font-mono text-[9px] tracking-[0.3em] text-white/30 uppercase">Camera Roll</p>
              </div>
              <div className="font-mono text-[9px] tracking-[0.28em] px-3 py-1.5 rounded-sm uppercase"
                style={{ border: "1px solid rgba(74,222,128,0.2)", color: "rgba(74,222,128,0.6)", background: "rgba(74,222,128,0.04)" }}>
                Frame Missing
              </div>
              <div className="flex items-center gap-2">
                <p className="font-mono text-[9px] tracking-[0.3em] text-white/30 uppercase">Director</p>
                <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "rgba(255,255,255,0.25)", animationDelay: "0.5s" }} />
              </div>
            </div>
          </div>
        </div>

        {/* corner bracket decorations */}
        <div className="absolute top-[calc(50%-240px)] left-12 w-8 h-8 pointer-events-none"
          style={{ borderTop: "2px solid rgba(74,222,128,0.35)", borderLeft: "2px solid rgba(74,222,128,0.35)" }} />
        <div className="absolute top-[calc(50%-240px)] right-12 w-8 h-8 pointer-events-none"
          style={{ borderTop: "2px solid rgba(74,222,128,0.35)", borderRight: "2px solid rgba(74,222,128,0.35)" }} />
        <div className="absolute top-[calc(50%+200px)] left-12 w-8 h-8 pointer-events-none"
          style={{ borderBottom: "2px solid rgba(74,222,128,0.35)", borderLeft: "2px solid rgba(74,222,128,0.35)" }} />
        <div className="absolute top-[calc(50%+200px)] right-12 w-8 h-8 pointer-events-none"
          style={{ borderBottom: "2px solid rgba(74,222,128,0.35)", borderRight: "2px solid rgba(74,222,128,0.35)" }} />

        {/* headline */}
        <div ref={headlineRef} className="text-center opacity-0">
          <p className="font-mono text-[8px] tracking-[0.5em] mb-3 uppercase"
            style={{ color: "rgba(74,222,128,0.5)" }}>Open Slate VFX</p>
          <h2 className="font-display text-3xl sm:text-5xl tracking-[0.15em] text-white"
            style={{ textShadow: "0 0 30px rgba(255,255,255,0.1)" }}>
            SCENE<span style={{ color: "rgba(74,222,128,1)" }}> NOT</span> FOUND
          </h2>
        </div>

        {/* subtext */}
        <p ref={subRef}
          className="text-center text-sm sm:text-base max-w-xs leading-loose opacity-0"
          style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 300, color: "rgba(255,255,255,0.35)" }}>
          This frame was cut from the timeline.<br />
          Nothing exists at this address.
        </p>

        {/* CTA */}
        <a
          ref={btnRef}
          href="/"
          onClick={(e) => { e.preventDefault(); navigateTo("/"); }}
          className="group relative inline-block px-12 py-4 font-mono text-xs tracking-[0.4em] uppercase text-white overflow-hidden transition-all duration-300 opacity-0"
          style={{ border: "1px solid rgba(74,222,128,0.4)", background: "rgba(74,222,128,0.04)" }}
          onMouseEnter={e => {
            gsap.to(e.currentTarget, { scale: 1.04, duration: 0.2, ease: "power2.out" });
            gsap.to(e.currentTarget, { boxShadow: "0 0 32px rgba(74,222,128,0.2), inset 0 0 24px rgba(74,222,128,0.05)", duration: 0.3 });
          }}
          onMouseLeave={e => {
            gsap.to(e.currentTarget, { scale: 1, duration: 0.3, ease: "power2.inOut" });
            gsap.to(e.currentTarget, { boxShadow: "none", duration: 0.3 });
          }}
        >
          <span className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
            style={{ background: "linear-gradient(90deg, transparent, rgba(74,222,128,0.07), transparent)" }} />
          <span className="relative z-10 flex items-center gap-4">
            <span className="transition-colors duration-300" style={{ color: "rgba(74,222,128,0.5)" }}>◄</span>
            Back to Set
            <span className="transition-colors duration-300" style={{ color: "rgba(74,222,128,0.5)" }}>►</span>
          </span>
        </a>

      </div>
    </div>
  );
}
