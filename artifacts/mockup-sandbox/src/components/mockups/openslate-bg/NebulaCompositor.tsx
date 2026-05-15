export function NebulaCompositor() {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#04050b] text-white">
      <style>{`
        @keyframes drift1 { 0%,100%{transform:translate(0,0) scale(1)} 50%{transform:translate(8%,-6%) scale(1.15)} }
        @keyframes drift2 { 0%,100%{transform:translate(0,0) scale(1.05)} 50%{transform:translate(-9%,7%) scale(1)} }
        @keyframes drift3 { 0%,100%{transform:translate(0,0) scale(0.95)} 50%{transform:translate(5%,5%) scale(1.1)} }
        @keyframes hueShift { 0%,100%{filter:hue-rotate(0deg)} 50%{filter:hue-rotate(20deg)} }
      `}</style>

      <div aria-hidden className="pointer-events-none absolute inset-0 z-0" style={{ animation: "hueShift 30s ease-in-out infinite" }}>
        <div className="absolute -top-1/4 -left-1/4 w-[80%] h-[80%] rounded-full blur-3xl opacity-60"
             style={{ background: "radial-gradient(circle, rgba(80,60,180,0.55) 0%, rgba(40,20,90,0.3) 40%, transparent 70%)", animation: "drift1 28s ease-in-out infinite" }} />
        <div className="absolute top-[10%] right-[-15%] w-[70%] h-[70%] rounded-full blur-3xl opacity-50"
             style={{ background: "radial-gradient(circle, rgba(20,80,160,0.55) 0%, rgba(10,40,90,0.25) 40%, transparent 70%)", animation: "drift2 36s ease-in-out infinite" }} />
        <div className="absolute bottom-[-20%] left-[20%] w-[75%] h-[75%] rounded-full blur-3xl opacity-45"
             style={{ background: "radial-gradient(circle, rgba(180,60,140,0.4) 0%, rgba(90,20,70,0.2) 40%, transparent 70%)", animation: "drift3 32s ease-in-out infinite" }} />
        <div className="absolute top-[30%] left-[40%] w-[40%] h-[40%] rounded-full blur-2xl opacity-30"
             style={{ background: "radial-gradient(circle, rgba(120,200,255,0.5) 0%, transparent 70%)", animation: "drift2 22s ease-in-out infinite reverse" }} />
      </div>

      <div aria-hidden className="pointer-events-none absolute inset-0 z-0"
           style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 30%, rgba(4,5,11,0.85) 95%)" }} />

      <div aria-hidden className="pointer-events-none absolute inset-0 z-10 opacity-[0.06]"
           style={{ backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='0.6'/></svg>\")" }} />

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
        <p className="font-mono text-[11px] tracking-[0.4em] mb-6 text-cyan-300/70">// MATTE 014 · COMP v23</p>
        <h1 className="text-7xl md:text-8xl font-light leading-[0.95] max-w-5xl">
          Worlds composed,<br/>
          <span className="italic font-extralight bg-gradient-to-r from-violet-200 via-white to-cyan-200 bg-clip-text text-transparent">frame by frame.</span>
        </h1>
        <p className="mt-10 max-w-xl text-white/60 leading-relaxed">
          A Pune-based VFX studio crafting cinematic post-production for film, episodic, and brand work. Built on craft, painted in light.
        </p>
        <div className="mt-12 flex gap-4">
          <button className="px-7 py-3 rounded-full bg-white text-black text-sm tracking-wide">View The Reel</button>
          <button className="px-7 py-3 rounded-full border border-white/25 text-sm tracking-wide backdrop-blur-sm">Start a Project</button>
        </div>

        <div className="mt-28 grid grid-cols-3 gap-px border-t border-white/8 pt-8">
          {[
            ["12+", "Years in post"],
            ["240", "Shots delivered / yr"],
            ["18", "Artists & comps"],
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
