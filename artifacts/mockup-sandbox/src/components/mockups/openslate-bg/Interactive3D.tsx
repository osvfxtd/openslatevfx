import { useRef, useMemo, useState, useEffect, Suspense } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

function ParticleField() {
  const points = useRef<THREE.Points>(null!);
  const { mouse, viewport, clock } = useThree();
  const scrollRef = useRef(0);
  const ripples = useRef<{ x: number; y: number; t: number }[]>([]);

  useEffect(() => {
    const onScroll = () => {
      scrollRef.current = window.scrollY / Math.max(1, window.innerHeight);
    };
    const onClick = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = -(e.clientY / window.innerHeight) * 2 + 1;
      ripples.current.push({ x: x * viewport.width * 0.5, y: y * viewport.height * 0.5, t: clock.elapsedTime });
      if (ripples.current.length > 6) ripples.current.shift();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("click", onClick);
    };
  }, [clock, viewport]);

  const COUNT = 2800;
  const { positions, basePositions, colors, sizes } = useMemo(() => {
    const positions = new Float32Array(COUNT * 3);
    const basePositions = new Float32Array(COUNT * 3);
    const colors = new Float32Array(COUNT * 3);
    const sizes = new Float32Array(COUNT);
    const palette = [
      new THREE.Color("#7aa2ff"),
      new THREE.Color("#b48cff"),
      new THREE.Color("#ffd28a"),
      new THREE.Color("#9be7ff"),
      new THREE.Color("#ffffff"),
    ];
    for (let i = 0; i < COUNT; i++) {
      const r = Math.pow(Math.random(), 0.55) * 14 + 1.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.sin(phi) * Math.sin(theta) * 0.65;
      const z = r * Math.cos(phi) * 0.6 - 2;
      basePositions[i * 3] = x;
      basePositions[i * 3 + 1] = y;
      basePositions[i * 3 + 2] = z;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      const c = palette[Math.floor(Math.random() * palette.length)];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      sizes[i] = 0.04 + Math.random() * 0.12;
    }
    return { positions, basePositions, colors, sizes };
  }, []);

  useFrame((state, delta) => {
    if (!points.current) return;
    const t = state.clock.elapsedTime;
    const pos = points.current.geometry.attributes.position.array as Float32Array;
    const mx = mouse.x * viewport.width * 0.5;
    const my = mouse.y * viewport.height * 0.5;

    for (let i = 0; i < COUNT; i++) {
      const i3 = i * 3;
      const bx = basePositions[i3];
      const by = basePositions[i3 + 1];
      const bz = basePositions[i3 + 2];

      const dx = bx - mx;
      const dy = by - my;
      const d2 = dx * dx + dy * dy + 0.0001;
      const repel = Math.min(2.5, 4 / d2);
      let nx = bx + (dx / Math.sqrt(d2)) * repel * 0.6;
      let ny = by + (dy / Math.sqrt(d2)) * repel * 0.6;
      let nz = bz;

      nx += Math.sin(t * 0.4 + bx * 0.5) * 0.08;
      ny += Math.cos(t * 0.35 + by * 0.5) * 0.08;
      nz += Math.sin(t * 0.3 + bz * 0.4) * 0.12;

      for (const rp of ripples.current) {
        const age = t - rp.t;
        if (age > 2.2) continue;
        const rd = Math.hypot(bx - rp.x, by - rp.y);
        const wave = Math.sin(rd * 1.4 - age * 6) * Math.exp(-age * 1.4) * Math.exp(-rd * 0.12);
        nx += (bx - rp.x) * 0.04 * wave;
        ny += (by - rp.y) * 0.04 * wave;
        nz += wave * 0.6;
      }

      pos[i3] = pos[i3] + (nx - pos[i3]) * Math.min(1, delta * 6);
      pos[i3 + 1] = pos[i3 + 1] + (ny - pos[i3 + 1]) * Math.min(1, delta * 6);
      pos[i3 + 2] = pos[i3 + 2] + (nz - pos[i3 + 2]) * Math.min(1, delta * 6);
    }
    points.current.geometry.attributes.position.needsUpdate = true;

    const scrollLerp = scrollRef.current * 0.6;
    points.current.rotation.y += delta * 0.04 + mouse.x * delta * 0.18;
    points.current.rotation.x = mouse.y * 0.25 + scrollLerp * 0.4;
    points.current.position.z = -scrollLerp * 4;
  });

  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        <bufferAttribute attach="attributes-size" args={[sizes, 1]} />
      </bufferGeometry>
      <pointsMaterial
        vertexColors
        size={0.08}
        sizeAttenuation
        transparent
        opacity={0.95}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

function CursorGlow() {
  const mesh = useRef<THREE.Mesh>(null!);
  const { mouse, viewport } = useThree();
  useFrame(() => {
    if (!mesh.current) return;
    mesh.current.position.x = mouse.x * viewport.width * 0.5;
    mesh.current.position.y = mouse.y * viewport.height * 0.5;
  });
  return (
    <mesh ref={mesh} position={[0, 0, 0.5]}>
      <circleGeometry args={[1.4, 32]} />
      <meshBasicMaterial color="#9bb5ff" transparent opacity={0.06} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  );
}

function Nebula() {
  const m1 = useRef<THREE.Mesh>(null!);
  const m2 = useRef<THREE.Mesh>(null!);
  const { mouse } = useThree();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (m1.current) {
      m1.current.position.x = Math.sin(t * 0.12) * 6 + mouse.x * 0.6;
      m1.current.position.y = Math.cos(t * 0.1) * 4 + mouse.y * 0.4;
      m1.current.rotation.z = t * 0.05;
    }
    if (m2.current) {
      m2.current.position.x = Math.cos(t * 0.09) * 7 - mouse.x * 0.5;
      m2.current.position.y = Math.sin(t * 0.13) * 5 - mouse.y * 0.3;
      m2.current.rotation.z = -t * 0.04;
    }
  });
  return (
    <>
      <mesh ref={m1} position={[-4, 2, -8]}>
        <circleGeometry args={[8, 64]} />
        <meshBasicMaterial color="#5a3aa8" transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh ref={m2} position={[5, -2, -10]}>
        <circleGeometry args={[9, 64]} />
        <meshBasicMaterial color="#1f5fb0" transparent opacity={0.18} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </>
  );
}

export function Interactive3D() {
  const [hint, setHint] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setHint(false), 4500);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-black text-white">
      <div className="fixed inset-0 z-0">
        <Canvas
          camera={{ position: [0, 0, 10], fov: 60 }}
          gl={{ antialias: true, alpha: false }}
          dpr={[1, 1.6]}
        >
          <color attach="background" args={["#04050a"]} />
          <fog attach="fog" args={["#04050a", 8, 22]} />
          <Suspense fallback={null}>
            <Nebula />
            <ParticleField />
            <CursorGlow />
          </Suspense>
        </Canvas>
        <div className="pointer-events-none absolute inset-0"
             style={{ background: "radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,0.85) 100%)" }} />
        <div className="pointer-events-none absolute inset-0 opacity-[0.05]"
             style={{ backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")" }} />
      </div>

      <div className="relative z-10 pointer-events-none">
        <header className="pointer-events-auto flex items-center justify-between px-12 py-6 border-b border-white/5">
          <div className="flex items-baseline gap-3">
            <span className="text-xl tracking-[0.2em] font-light">OPEN SLATE</span>
            <span className="text-[10px] font-mono tracking-[0.3em] text-white/40">VFX · PUNE</span>
          </div>
          <nav className="flex gap-8 text-xs font-mono uppercase tracking-[0.2em] text-white/60">
            <span>Work</span><span>About</span><span>Services</span><span>Careers</span><span>Contact</span>
          </nav>
        </header>

        <main className="px-12 pt-28 pb-20">
          <p className="font-mono text-[11px] tracking-[0.4em] mb-6 text-cyan-300/70">// LIVE COMPOSITE · INTERACTIVE</p>
          <h1 className="text-7xl md:text-8xl font-light leading-[0.95] max-w-5xl">
            Move the cursor.<br/>
            <span className="italic font-extralight bg-gradient-to-r from-violet-200 via-white to-cyan-200 bg-clip-text text-transparent">Watch the frame react.</span>
          </h1>
          <p className="mt-10 max-w-xl text-white/60 leading-relaxed">
            A fully reactive 3D field — particles parallax with your mouse, dolly with scroll, and ripple on every click. Built in WebGL, runs everywhere.
          </p>
          <div className="mt-12 flex gap-4 pointer-events-auto">
            <button className="px-7 py-3 rounded-full bg-white text-black text-sm tracking-wide hover:bg-white/90 transition">View The Reel</button>
            <button className="px-7 py-3 rounded-full border border-white/25 text-sm tracking-wide hover:bg-white/5 transition">Start a Project</button>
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

          <section className="mt-32 max-w-3xl">
            <h2 className="text-3xl font-light">Scroll to dolly the camera.</h2>
            <p className="mt-4 text-white/55 leading-relaxed">
              The particle field tilts with your mouse, drifts inward as you scroll, and emits a pressure wave on click. The whole scene runs in a single WebGL canvas behind the page.
            </p>
          </section>

          <div className="h-[60vh]" />
        </main>

        <footer className="pointer-events-auto px-12 py-6 border-t border-white/5 flex justify-between text-[10px] font-mono uppercase tracking-[0.3em] text-white/35">
          <span>Mon–Sat · 9:30am – 6:30pm IST</span>
          <span>osjobs@openslatevfx.com</span>
        </footer>
      </div>

      {hint && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full border border-white/15 bg-black/40 backdrop-blur text-[11px] font-mono tracking-[0.25em] uppercase text-white/70 animate-pulse">
          move · scroll · click
        </div>
      )}
    </div>
  );
}
