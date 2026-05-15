import { useMemo } from "react";

export function DustInTheBeam() {
  const particles = useMemo(() => {
    return Array.from({ length: 90 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      top: Math.random() * 100,
      size: 1 + Math.random() * 2.5,
      delay: Math.random() * 20,
      duration: 18 + Math.random() * 22,
      drift: (Math.random() - 0.5) * 60,
      opacity: 0.15 + Math.random() * 0.55,
    }));
  }, []);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-black text-white">
      <style>{`
        @keyframes floatUp {
          0%   { transform: translate(0, 0); opacity: 0; }
          10%  { opacity: var(--o); }
          90%  { opacity: var(--o); }
          100% { transform: translate(var(--dx), -120vh); opacity: 0; }
        }
        @keyframes beamPulse { 0%,100%{opacity:.5} 50%{opacity:.85} }
      `}</style>

      <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute left-1/2 top-[-30%] h-[200%] w-[60%] -translate-x-1/2 rotate-[8deg]"
             style={{ background: "radial-gradient(ellipse at center, rgba(220,225,240,0.10) 0%, rgba(220,225,240,0.04) 30%, transparent 65%)", filter: "blur(40px)", animation: "beamPulse 8s ease-in-out infinite" }} />
        <div className="absolute left-[10%] top-[-20%] h-[180%] w-[20%] rotate-[14deg]"
             style={{ background: "linear-gradient(180deg, rgba(255,240,210,0.06), transparent 80%)", filter: "blur(24px)" }} />
      </div>

      <div aria-hidden className="pointer-events-none absolute inset-0 z-10">
        {particles.map((p) => (
          <span
            key={p.id}
            className="absolute rounded-full bg-white"
            style={{
              left: `${p.left}%`,
              top: `${p.top}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              ['--o' as string]: p.opacity,
              ['--dx' as string]: `${p.drift}px`,
              animation: `floatUp ${p.duration}s linear ${p.delay}s infinite`,
              boxShadow: `0 0 ${p.size * 3}px rgba(255,255,255,${p.opacity * 0.6})`,
            } as React.CSSProperties}
          />
        ))}
      </div>

      <div aria-hidden className="pointer-events-none absolute inset-0 z-10"
           style={{ background: "radial-gradient(ellipse at 50% 60%, transparent 30%, rgba(0,0,0,0.9) 95%)" }} />

      <header className="relative z-20 flex items-center justify-between px-12 py-6 border-b border-white/5">
        <div className="flex items-baseline gap-3">
          <span className="text-xl tracking-[0.2em] font-light">OPEN SLATE</span>
          <span className="text-[10px] font-mono tracking-[0.3em] text-white/40">VFX · PUNE</span>
        </div>
        <nav className="flex gap-8 text-xs font-mono uppercase tracking-[0.2em] text-white/60">
          <span>Work</span><span>About</span><span>Services</span><span>Careers</span><span>Contact</span>
        </nav>
      </header>

      <main className="relative z-20 px-12 pt-28 pb-20">
        <p className="font-mono text-[11px] tracking-[0.4em] mb-6 text-white/50">// REEL 2026</p>
        <h1 className="text-7xl md:text-8xl font-light leading-[0.95] max-w-5xl">
          Quiet craft.<br/>
          <span className="italic font-extralight text-white/75">Loud frames.</span>
        </h1>
        <p className="mt-10 max-w-xl text-white/55 leading-relaxed">
          A Pune-based VFX studio crafting cinematic post-production for film, episodic, and brand work. Sit close — the dust dances in the beam.
        </p>
        <div className="mt-12 flex gap-4">
          <button className="px-7 py-3 rounded-full bg-white text-black text-sm tracking-wide">View The Reel</button>
          <button className="px-7 py-3 rounded-full border border-white/20 text-sm tracking-wide hover:bg-white/5">Start a Project</button>
        </div>

        <div className="mt-28 grid grid-cols-3 gap-px border-t border-white/8 pt-8">
          {[
            ["12+", "Years projected"],
            ["240", "Shots delivered / yr"],
            ["18", "Artists in the booth"],
          ].map(([n, l]) => (
            <div key={l} className="px-2">
              <div className="text-4xl font-light">{n}</div>
              <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-white/40 mt-2">{l}</div>
            </div>
          ))}
        </div>
      </main>

      <footer className="relative z-20 px-12 py-6 border-t border-white/5 flex justify-between text-[10px] font-mono uppercase tracking-[0.3em] text-white/35">
        <span>Mon–Sat · 9:30am – 6:30pm IST</span>
        <span>osjobs@openslatevfx.com</span>
      </footer>
    </div>
  );
}
