import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

/**
 * Robust probe: can this browser actually run a Three.js WebGLRenderer?
 *
 * A simple `canvas.getContext('webgl')` check is *not enough* in sandboxed
 * environments like the Replit preview iframe — `getContext` may succeed but
 * the actual renderer creation later fails with
 * "BindToCurrentSequence failed", leaving the page pure black with no error
 * the catch block can act on at the right time.
 *
 * Here we instantiate a real `THREE.WebGLRenderer`, render one frame, and
 * dispose it. If anything throws, we know to fall back to the CSS scene.
 */
// Module-level cache so the probe runs at most once per page load.
// React 18 Strict Mode re-invokes useState initializers in dev; caching here
// means the second invocation returns immediately with no extra GL error noise.
let _webglCapable: boolean | null = null;

function detectWebGL(): boolean {
  if (typeof window === "undefined") return false;
  if (_webglCapable !== null) return _webglCapable;

  // Fast pre-check: if the canvas API itself can't create a WebGL context
  // at all, skip the heavier Three.js probe entirely.
  try {
    const probe = document.createElement("canvas");
    const hasGL = !!(
      probe.getContext("webgl2") ||
      probe.getContext("webgl") ||
      probe.getContext("experimental-webgl")
    );
    if (!hasGL) { _webglCapable = false; return false; }
  } catch {
    _webglCapable = false;
    return false;
  }

  // Suppress Three.js internal console.error during the probe —
  // it calls console.error before throwing, producing unavoidable noise
  // in environments where WebGL is disabled (headless, sandboxed iframes, etc.).
  const savedError = console.error;
  console.error = () => {};
  try {
    const r = new THREE.WebGLRenderer({ antialias: false, alpha: true });
    // Three.js logs GL errors internally without throwing — check the context
    // explicitly so a silently-broken renderer doesn't fool us into returning true.
    const gl = r.getContext();
    if (!gl) { r.dispose(); _webglCapable = false; return false; }
    r.setSize(2, 2);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera();
    r.render(scene, cam);
    r.dispose();
    _webglCapable = true;
    return true;
  } catch {
    _webglCapable = false;
    return false;
  } finally {
    console.error = savedError;
  }
}


/**
 * Premium futuristic interactive background built with Three.js.
 *
 * - Full-screen black scene with a perfectly aligned grid of matte-black cubes.
 * - Tiles start flat and rise toward the cursor with a smooth spring response.
 * - Soft spotlight tracks the cursor; lifted cubes catch ambient + rim light.
 * - Idle camera drifts gently when the cursor is inactive.
 * - Uses an InstancedMesh for thousands of cubes at 60fps.
 */
export function DarkBackground() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // On mobile (< 768 px) skip Three.js entirely — GPU on phones isn't powerful
  // enough for the instanced cube grid at 60 fps and it causes jank. A rich
  // CSS-only background is shown instead (see the return block below).
  const isMobile = typeof window !== "undefined" && window.innerWidth < 768;

  // Probe WebGL synchronously on the first render so we never even mount the
  // Three.js scene in environments that can't run it (e.g. preview iframe).
  // Skip the probe on mobile so we never spin up a renderer just to tear it down.
  const [webglOK] = useState<boolean>(() => !isMobile && detectWebGL());

  // ─── Regression guard ────────────────────────────────────────────
  // The background scene sits at negative z-index. Per the CSS painting
  // algorithm, any non-positioned block ancestor (#root, the Layout
  // wrapper, etc.) with an opaque background paints AFTER negative-z
  // descendants and silently covers the entire scene. There is no JS
  // error when this happens — the page just looks pure black, which is
  // very hard to debug. We catch that misconfiguration here on every
  // mount in dev mode and shout loudly with a precise fix.
  useEffect(() => {
    if (import.meta.env.PROD) return;
    const isOpaque = (color: string) => {
      if (!color) return false;
      if (color === "transparent") return false;
      const m = color.match(/rgba?\(([^)]+)\)/);
      if (!m) return false;
      const parts = m[1].split(",").map((p) => p.trim());
      if (parts.length < 4) return true;
      return parseFloat(parts[3]) > 0;
    };
    const offenders: { el: Element; bg: string }[] = [];
    let node: Element | null = document.getElementById("root");
    while (node && node !== document.body) {
      const bg = getComputedStyle(node).backgroundColor;
      if (isOpaque(bg)) offenders.push({ el: node, bg });
      node = node.parentElement;
    }
    if (offenders.length > 0) {
      const list = offenders
        .map((o) => `  • <${o.el.tagName.toLowerCase()}${
          o.el.id ? `#${o.el.id}` : ""
        }${o.el.className ? `.${String(o.el.className).split(" ").join(".")}` : ""}> → ${o.bg}`)
        .join("\n");
      // eslint-disable-next-line no-console
      console.error(
        `%c[DarkBackground] BACKGROUND SCENE WILL BE HIDDEN!\n` +
          `These ancestor elements have an opaque background, which paints OVER ` +
          `the negative-z-index background scene per the CSS painting algorithm:\n\n${list}\n\n` +
          `Fix: set their background to \`transparent\` (the page color belongs on ` +
          `<html>/<body>, which paint earlier than negative-z descendants). ` +
          `See the comment in artifacts/web/index.html for the full explanation.`,
        "color:#ff3366;font-weight:bold;font-size:13px",
      );
    }
  }, []);

  useEffect(() => {
    if (!webglOK) return; // CSS fallback handles it.
    const mount = mountRef.current;
    if (!mount) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    // ─── Renderer ────────────────────────────────────────────────────
    // Some headless / restricted environments cannot create a WebGL context.
    // Fail gracefully so the page still renders (just with the static
    // black background and overlays).
    let renderer: THREE.WebGLRenderer;
    const savedError = console.error;
    console.error = () => {};
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      console.error = savedError;
      return;
    } finally {
      console.error = savedError;
    }
    // Guard against the same silent-failure case as in detectWebGL: Three.js
    // may log the GL error internally and return a renderer with a null context.
    if (!renderer.getContext()) { renderer.dispose(); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;
    // Pin canvas to black immediately so the WebGL surface never flashes
    // white between mount and the first rendered frame.
    renderer.domElement.style.background = "#000";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    // Start invisible; fade in after the first frame so the scene appears
    // smoothly instead of popping in.
    mount.style.opacity = "0";
    mount.style.transition = "opacity 0.7s ease";
    mount.appendChild(renderer.domElement);

    // ─── Scene & camera ──────────────────────────────────────────────
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.Fog(0x000000, 60, 200);

    const camera = new THREE.PerspectiveCamera(
      55,
      window.innerWidth / window.innerHeight,
      0.1,
      300,
    );
    // Camera is high and pitched steeply down so the grid fills the entire
    // screen, not just the bottom half. Look slightly forward of origin so
    // the horizon sits near the top of the viewport rather than mid-screen.
    const camBase = new THREE.Vector3(0, 28, 14);
    const camLookAt = new THREE.Vector3(0, 0, -10);
    camera.position.copy(camBase);
    camera.lookAt(camLookAt);

    // ─── Grid ────────────────────────────────────────────────────────
    // Grid is intentionally large enough to extend past the camera frustum
    // on every side, so cubes are visible from edge to edge of the viewport.
    const isSmall = window.innerWidth < 700;
    const gridX = isSmall ? 36 : 70;
    const gridZ = isSmall ? 36 : 60;
    const tileSize = 2.2;
    const gap = 0.04;
    const stride = tileSize + gap;
    const total = gridX * gridZ;

    // Deterministic PRNG so the random tile shapes are stable across reloads
    // (no flicker or layout shift between sessions).
    const seeded = (seed: number) => {
      let s = seed >>> 0;
      return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0xffffffff;
      };
    };
    const rand = seeded(0xa17b3c91);

    const positions = new Float32Array(total * 2); // x, z per cell
    // Per-tile random shape factors — break the perfect-grid symmetry without
    // losing the underlying lattice. Width/depth vary independently so tiles
    // look like irregular rectangular slabs, not uniform squares.
    const scaleX = new Float32Array(total); // 0.55 .. 1.0
    const scaleZ = new Float32Array(total); // 0.55 .. 1.0
    const baseHeights = new Float32Array(total); // per-tile resting height
    const offX = new Float32Array(total); // small in-cell jitter
    const offZ = new Float32Array(total);

    for (let j = 0; j < gridZ; j++) {
      for (let i = 0; i < gridX; i++) {
        const k = j * gridX + i;
        positions[k * 2] = (i - gridX / 2 + 0.5) * stride;
        positions[k * 2 + 1] = (j - gridZ / 2 + 0.5) * stride;
        scaleX[k] = 0.88 + rand() * 0.12;
        scaleZ[k] = 0.88 + rand() * 0.12;
        // Baseline height varies a lot — most tiles short, a handful much
        // taller, so the field reads as an irregular skyline at rest.
        const r = rand();
        const tall = r > 0.88 ? 0.6 + rand() * 1.4 : 0.05 + r * 0.55;
        baseHeights[k] = tall;
        offX[k] = (rand() - 0.5) * gap * 0.6;
        offZ[k] = (rand() - 0.5) * gap * 0.6;
      }
    }

    // Per-cube animated state. Heights start at the per-tile resting height.
    const heights = new Float32Array(total);
    const velocities = new Float32Array(total);
    for (let k = 0; k < total; k++) heights[k] = baseHeights[k];

    // ─── Cubes (InstancedMesh) ───────────────────────────────────────
    const cubeGeo = new THREE.BoxGeometry(tileSize, 1, tileSize);
    // Translate so the cube grows upward from y=0 (base sits on the floor).
    cubeGeo.translate(0, 0.5, 0);

    const cubeMat = new THREE.MeshStandardMaterial({
      color: 0x2a2d34,
      metalness: 0.6,
      roughness: 0.35,
      emissive: 0x0a0c10,
      emissiveIntensity: 1,
      envMapIntensity: 0.8,
    });

    const mesh = new THREE.InstancedMesh(cubeGeo, cubeMat, total);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);

    const dummy = new THREE.Object3D();

    // Initial state: each tile sits at its randomized resting height with its
    // own per-tile width/depth. Field reads as an irregular skyline at rest.
    for (let k = 0; k < total; k++) {
      const x = positions[k * 2] + offX[k];
      const z = positions[k * 2 + 1] + offZ[k];
      const h = baseHeights[k];
      dummy.position.set(x, 0, z);
      dummy.scale.set(scaleX[k], h, scaleZ[k]);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    // ─── Floor (catches shadows / gives surface for spotlight) ───────
    const floorGeo = new THREE.PlaneGeometry(400, 400);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x05060a,
      metalness: 0.3,
      roughness: 0.9,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.001;
    floor.receiveShadow = true;
    scene.add(floor);

    // ─── Lighting — uniform across the whole grid ──────────────────
    // Heavy ambient + hemisphere so every cube on screen reads the same
    // brightness, no matter where it is. No directional fill light, since
    // a side-positioned light made one side of the screen visibly hotter.
    const ambient = new THREE.AmbientLight(0xffffff, 0.95);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xc8d8d0, 0x10131a, 1.0);
    scene.add(hemi);

    // Soft top-down accent from directly above — even illumination, no
    // bright side bands. Casts subtle shadows for the lifted cubes.
    const keyLight = new THREE.DirectionalLight(0xd6f0e2, 0.5);
    keyLight.position.set(0, 30, 0.1);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 80;
    keyLight.shadow.camera.left = -60;
    keyLight.shadow.camera.right = 60;
    keyLight.shadow.camera.top = 60;
    keyLight.shadow.camera.bottom = -60;
    keyLight.shadow.bias = -0.0008;
    scene.add(keyLight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Soft spotlight that follows the cursor — gives the moving glow.
    const spot = new THREE.SpotLight(
      0xeaffe9,
      14,
      32,
      Math.PI / 5,
      0.85,
      1.6,
    );
    spot.position.set(0, 12, 0);
    spot.target.position.set(0, 0, 0);
    scene.add(spot);
    scene.add(spot.target);

    // ─── Mouse / cursor tracking ─────────────────────────────────────
    const ndc = new THREE.Vector2(0, 0); // normalized device coords (raw)
    const ndcSmooth = new THREE.Vector2(0, 0); // smoothed
    let mouseActive = false;
    let lastMoveAt = 0;

    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const cursorWorld = new THREE.Vector3(0, 0, 0);

    const onPointer = (clientX: number, clientY: number) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
      ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
      mouseActive = true;
      lastMoveAt = performance.now();
    };
    const onMouseMove = (e: MouseEvent) => onPointer(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) onPointer(t.clientX, t.clientY);
    };
    const onMouseLeave = () => {
      mouseActive = false;
    };
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("mouseleave", onMouseLeave);

    // ─── Resize handling ─────────────────────────────────────────────
    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    // ─── Animation loop ──────────────────────────────────────────────
    let raf = 0;
    let last = performance.now();
    const start = last;

    // Spring physics for the cube heights.
    const springK = 38; // stiffness
    const damping = 9; // damping
    const influenceRadius = 6.5;
    const influenceRadius2 = influenceRadius * influenceRadius;
    const liftStrength = 3.4;

    const tmpVec = new THREE.Vector3();

    let firstFrameDone = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);

      try {
      const dtMs = Math.min(50, now - last);
      last = now;
      const dt = dtMs / 1000;
      const tSec = (now - start) / 1000;

      // Smooth cursor (NDC) — frame-rate independent exponential ease.
      const ease = 1 - Math.pow(0.0001, dt);
      ndcSmooth.x += (ndc.x - ndcSmooth.x) * ease;
      ndcSmooth.y += (ndc.y - ndcSmooth.y) * ease;

      // Idle-camera drift — fades in after 1.2s of inactivity.
      const idleSince = (now - lastMoveAt) / 1000;
      const idleness = prefersReduced
        ? 1
        : !mouseActive
          ? 1
          : Math.max(0, Math.min(1, (idleSince - 1.2) / 1.5));
      const driftX = Math.sin(tSec * 0.18) * 0.7 * idleness;
      const driftY = Math.cos(tSec * 0.13) * 0.35 * idleness;
      const driftZ = Math.sin(tSec * 0.11 + 1.3) * 0.5 * idleness;
      camera.position.set(
        camBase.x + driftX,
        camBase.y + driftY,
        camBase.z + driftZ,
      );
      camera.lookAt(camLookAt);

      // Project the smoothed cursor onto the ground plane.
      raycaster.setFromCamera(ndcSmooth, camera);
      const hit = raycaster.ray.intersectPlane(groundPlane, tmpVec);
      const hasCursorHit = !!hit && mouseActive;
      if (hit) cursorWorld.copy(hit);

      // Move the spotlight to follow the smoothed cursor.
      const spotPresence = mouseActive ? 1 : 0;
      spot.intensity = 18 * spotPresence;
      if (hasCursorHit) {
        spot.position.set(cursorWorld.x, 9, cursorWorld.z + 0.001);
        spot.target.position.set(cursorWorld.x, 0, cursorWorld.z);
        spot.target.updateMatrixWorld();
      }

      // Update each cube — spring toward its per-tile target lift height.
      for (let k = 0; k < total; k++) {
        const x = positions[k * 2] + offX[k];
        const z = positions[k * 2 + 1] + offZ[k];

        let target = baseHeights[k];
        if (hasCursorHit) {
          const dx = x - cursorWorld.x;
          const dz = z - cursorWorld.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < influenceRadius2) {
            const t = 1 - Math.sqrt(d2) / influenceRadius;
            // Smoothstep for a softer ripple falloff.
            const f = t * t * (3 - 2 * t);
            target = baseHeights[k] + f * liftStrength;
          }
        }

        // Critically-damped spring.
        const h = heights[k];
        const v = velocities[k];
        const a = springK * (target - h) - damping * v;
        const newV = v + a * dt;
        const newH = h + newV * dt;
        velocities[k] = newV;
        heights[k] = newH;

        dummy.position.set(x, 0, z);
        dummy.scale.set(scaleX[k], Math.max(0.01, newH), scaleZ[k]);
        dummy.updateMatrix();
        mesh.setMatrixAt(k, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);

      // Fade the mount div in after the very first frame is painted so the
      // scene appears smoothly rather than flashing in.
      if (!firstFrameDone) {
        firstFrameDone = true;
        mount.style.opacity = "1";
      }
      } catch {
        // A runtime Three.js error in the animation loop — cancel the RAF and
        // clean up so the page continues to function with a plain dark background.
        cancelAnimationFrame(raf);
        try { renderer.dispose(); } catch { /* ignore */ }
        if (renderer.domElement.parentNode) {
          renderer.domElement.parentNode.removeChild(renderer.domElement);
        }
      }
    };

    raf = requestAnimationFrame(tick);

    // ─── Cleanup ─────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("mouseleave", onMouseLeave);
      window.removeEventListener("resize", onResize);
      mesh.dispose();
      cubeGeo.dispose();
      cubeMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, []);

  /* ─── Mobile: pure-CSS abstract dark background ─────────────────────────
     No JS animation, no GPU — just layered CSS gradients that breathe slowly
     via a CSS keyframe. Looks premium and runs at zero CPU cost.            */
  if (isMobile) {
    return (
      <div
        aria-hidden
        className="fixed inset-0 -z-10 overflow-hidden pointer-events-none"
        style={{ background: "#000000" }}
      >
        {/* Deep ambient orbs — slow CSS animation, zero JS */}
        <div
          className="absolute inset-0"
          style={{
            background: [
              "radial-gradient(ellipse 80% 55% at 18% 30%, rgba(14,24,44,0.85) 0%, transparent 70%)",
              "radial-gradient(ellipse 60% 50% at 82% 70%, rgba(8,20,36,0.75) 0%, transparent 65%)",
              "radial-gradient(ellipse 50% 40% at 50% 50%, rgba(10,16,28,0.6) 0%, transparent 60%)",
            ].join(", "),
            animation: "mobile-bg-breathe 8s ease-in-out infinite",
          }}
        />
        {/* Subtle green accent — matches brand primary */}
        <div
          className="absolute inset-0"
          style={{
            background: [
              "radial-gradient(ellipse 40% 30% at 15% 85%, rgba(74,222,128,0.055) 0%, transparent 70%)",
              "radial-gradient(ellipse 35% 25% at 88% 12%, rgba(74,222,128,0.035) 0%, transparent 65%)",
            ].join(", "),
            animation: "mobile-bg-breathe 11s ease-in-out infinite reverse",
          }}
        />
        {/* Vignette edges */}
        <div
          className="absolute inset-0"
          style={{
            background: "radial-gradient(ellipse at 50% 50%, transparent 40%, rgba(0,0,0,0.55) 85%, rgba(0,0,0,0.82) 100%)",
          }}
        />
        {/* Top header fade */}
        <div
          className="absolute inset-x-0 top-0 h-[22%]"
          style={{
            background: "linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.2) 65%, transparent 100%)",
          }}
        />
        {/* Bottom fade */}
        <div
          className="absolute inset-x-0 bottom-0 h-[35%]"
          style={{
            background: "linear-gradient(to top, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.25) 50%, transparent 100%)",
          }}
        />
        {/* Film grain */}
        <div
          className="absolute inset-0"
          style={{
            opacity: 0.045,
            mixBlendMode: "overlay",
            backgroundImage:
              "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.6 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")",
          }}
        />
        <style>{`
          @keyframes mobile-bg-breathe {
            0%, 100% { opacity: 0.7; }
            50%       { opacity: 1.0; }
          }
        `}</style>
      </div>
    );
  }

  /* ─── Desktop: Three.js WebGL scene ─────────────────────────────────── */
  return (
    <div
      aria-hidden
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none"
      style={{ background: "#000000" }}
    >
      {webglOK && <div ref={mountRef} className="absolute inset-0" />}

      {/* Vignette — soft edge darkening */}
      {webglOK && (
        <div
          className="absolute inset-0"
          style={{
            background: "radial-gradient(ellipse at 50% 55%, transparent 55%, rgba(0,0,0,0.35) 88%, rgba(0,0,0,0.7) 100%)",
          }}
        />
      )}

      {/* Slight top fade so headers stay legible over the scene */}
      {webglOK && (
        <div
          className="absolute inset-x-0 top-0 h-[18%]"
          style={{
            background: "linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.25) 60%, transparent 100%)",
          }}
        />
      )}

      {/* Bottom fade */}
      {webglOK && (
        <div
          className="absolute inset-x-0 bottom-0 h-[38%]"
          style={{
            background: "linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.3) 45%, transparent 100%)",
          }}
        />
      )}

      {/* Subtle film grain */}
      <div
        className="absolute inset-0"
        style={{
          opacity: 0.04,
          mixBlendMode: "overlay",
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.6 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")",
        }}
      />
    </div>
  );
}
