export function ProjectionBooth() {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#050507] text-white">
      <style>{`
        @keyframes beamSweep1 { 0%,100%{transform:translate(-10%,-20%) rotate(18deg);opacity:.55} 50%{transform:translate(10%,10%) rotate(22deg);opacity:.85} }
        @keyframes beamSweep2 { 0%,100%{transform:translate(20%,-10%) rotate(-14deg);opacity:.35} 50%{transform:translate(-5%,15%) rotate(-18deg);opacity:.65} }
        @keyframes grainShift { 0%{transform:translate(0,0)} 25%{transform:translate(-3%,2%)} 50%{transform:translate(2%,-3%)} 75%{transform:translate(-1%,-2%)} 100%{transform:translate(0,0)} }
        @keyframes flicker { 0%,100%{opacity:1} 47%{opacity:1} 48%{opacity:.86} 50%{opacity:1} 92%{opacity:1} 93%{opacity:.92} 95%{opacity:1} }
      `}</style>

      <div aria-hidden className="pointer-events-none absolute -inset-[20%] z-0" style={{ animation: "beamSweep1 18s ease-in-out infinite, flicker 6s linear infinite" }}>
        <div className="absolute left-[8%] top-[-30%] h-[170%] w-[420px] rotate-[20deg]"
             style={{ background: "linear-gradient(90deg, transparent 0%, rgba(180,200,255,0.08) 40%, rgba(220,230,255,0.18) 50%, rgba(180,200,255,0.08) 60%, transparent 100%)", filter: "blur(28px)" }} />
      </div>
      <div aria-hidden className="pointer-events-none absolute -inset-[20%] z-0" style={{ animation: "beamSweep2 24s ease-in-out infinite" }}>
        <div className="absolute right-[6%] top-[-20%] h-[170%] w-[520px] -rotate-[16deg]"
             style={{ background: "linear-gradient(90deg, transparent 0%, rgba(255,210,160,0.05) 40%, rgba(255,225,180,0.12) 50%, rgba(255,210,160,0.05) 60%, transparent 100%)", filter: "blur(36px)" }} />
      </div>

      <div aria-hidden className="pointer-events-none absolute inset-0 z-0"
           style={{ background: "radial-gradient(ellipse at 50% 35%, rgba(20,30,55,0.55) 0%, rgba(5,5,7,0.95) 70%)" }} />

      <div aria-hidden className="pointer-events-none absolute -inset-[20%] z-10 mix-blend-overlay opacity-[0.18]"
           style={{ animation: "grainShift 1.2s steps(6) infinite",
                    backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='0.6'/></svg>\")" }} />

      <div aria-hidden className="pointer-events-none absolute inset-0 z-10"
           style={{ background: "radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,0.85) 100%)" }} />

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
        <p className="font-mono text-[11px] tracking-[0.4em] text-primary/80 mb-6 text-amber-200/70">// SHOT 042 · TAKE 03</p>
        <h1 className="text-7xl md:text-8xl font-light leading-[0.95] max-w-5xl">
          Light, dust, and<br/>
          <span className="italic font-extralight text-white/70">the frames between.</span>
        </h1>
        <p className="mt-10 max-w-xl text-white/55 leading-relaxed">
          A Pune-based VFX studio crafting cinematic post-production for film, episodic, and brand work. Every frame projected, every detail composed.
        </p>
        <div className="mt-12 flex gap-4">
          <button className="px-7 py-3 rounded-full bg-white text-black text-sm tracking-wide hover:bg-white/90 transition">View The Reel</button>
          <button className="px-7 py-3 rounded-full border border-white/20 text-sm tracking-wide hover:bg-white/5 transition">Start a Project</button>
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
        <span>Booth open · Mon–Sat · 9:30 IST</span>
        <span>osjobs@openslatevfx.com</span>
      </footer>
    </div>
  );
}
