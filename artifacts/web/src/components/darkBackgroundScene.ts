/**
 * Three.js scene for <DarkBackground>.
 *
 * Lives in its own module so DarkBackground can `import()` it lazily: only
 * desktop browsers with WebGL ever download it. NAMED imports from "three"
 * (rather than `import * as THREE`) keep Rollup's tree-shaking intact — the
 * emitted `vendor-three` chunk contains only the classes used below.
 */
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  Scene,
  SpotLight,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { createFrameGuard } from "@/lib/frameGuard";
import { isPreloaderCovering, whenPreloaderReveals } from "@/lib/preloaderSignal";

/**
 * Builds the full Three.js scene inside `mount`, starts the render loop and
 * returns a cleanup function. Returns `null` if a WebGL renderer cannot be
 * created so the caller can fall back to the CSS-only background.
 *
 * Every scene constant below (grid size, materials, lights, spring physics,
 * camera path) is identical to the previous implementation — only the
 * loading strategy and idle-frame bookkeeping changed.
 */
/** Why the scene handed over to the CSS background. */
export type GiveUpReason =
  /** Sustained very low frame rate even at pixel ratio 1 — a property of the
   *  device, so the caller may remember it. */
  | "slow"
  /** The GPU dropped the WebGL context. Usually transient (sleep/resume, GPU
   *  driver reset, another tab hogging the GPU) — never remember this. */
  | "context-lost";

export function buildScene(
  mount: HTMLDivElement,
  /** Called when the device can't run the scene well (context lost, or the
   *  frame rate stays too low) so the caller can swap in the CSS background. */
  onGiveUp?: (reason: GiveUpReason) => void,
): (() => void) | null {
  const prefersReduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  // ─── Renderer ────────────────────────────────────────────────────
  // Some headless / restricted environments cannot create a WebGL context.
  // Three.js logs via console.error before throwing, so silence it during
  // construction to avoid unavoidable noise in those environments.
  let renderer: WebGLRenderer;
  const savedError = console.error;
  console.error = () => {};
  try {
    renderer = new WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
  } catch {
    console.error = savedError;
    return null;
  } finally {
    console.error = savedError;
  }
  // Three.js may log the GL error internally and return a renderer with a
  // null context — treat that as "unsupported" too.
  if (!renderer.getContext()) { renderer.dispose(); return null; }
  let pixelRatioCap = 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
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
  const scene = new Scene();
  scene.background = new Color(0x000000);
  scene.fog = new Fog(0x000000, 60, 200);

  const camera = new PerspectiveCamera(
    55,
    window.innerWidth / window.innerHeight,
    0.1,
    300,
  );
  // Camera is high and pitched steeply down so the grid fills the entire
  // screen, not just the bottom half. Look slightly forward of origin so
  // the horizon sits near the top of the viewport rather than mid-screen.
  const camBase = new Vector3(0, 28, 14);
  const camLookAt = new Vector3(0, 0, -10);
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
  const cubeGeo = new BoxGeometry(tileSize, 1, tileSize);
  // Translate so the cube grows upward from y=0 (base sits on the floor).
  cubeGeo.translate(0, 0.5, 0);

  const cubeMat = new MeshStandardMaterial({
    color: 0x2a2d34,
    metalness: 0.6,
    roughness: 0.35,
    emissive: 0x0a0c10,
    emissiveIntensity: 1,
    envMapIntensity: 0.8,
  });

  const mesh = new InstancedMesh(cubeGeo, cubeMat, total);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);

  const dummy = new Object3D();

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
  const floorGeo = new PlaneGeometry(400, 400);
  const floorMat = new MeshStandardMaterial({
    color: 0x05060a,
    metalness: 0.3,
    roughness: 0.9,
  });
  const floor = new Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.001;
  floor.receiveShadow = true;
  scene.add(floor);

  // ─── Lighting — uniform across the whole grid ──────────────────
  // Heavy ambient + hemisphere so every cube on screen reads the same
  // brightness, no matter where it is. No directional fill light, since
  // a side-positioned light made one side of the screen visibly hotter.
  const ambient = new AmbientLight(0xffffff, 0.95);
  scene.add(ambient);

  const hemi = new HemisphereLight(0xc8d8d0, 0x10131a, 1.0);
  scene.add(hemi);

  // Soft top-down accent from directly above — even illumination, no
  // bright side bands. Casts subtle shadows for the lifted cubes.
  const keyLight = new DirectionalLight(0xd6f0e2, 0.5);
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
  renderer.shadowMap.type = PCFSoftShadowMap;
  // The key light is static and the only shadow casters are the cubes, so the
  // shadow map only needs re-rendering on frames where a cube actually moved
  // (flagged in the loop). Pixel-identical output, far less depth-pass work.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  // Soft spotlight that follows the cursor — gives the moving glow.
  const spot = new SpotLight(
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
  const ndc = new Vector2(0, 0); // normalized device coords (raw)
  const ndcSmooth = new Vector2(0, 0); // smoothed
  let mouseActive = false;
  let lastMoveAt = 0;

  const raycaster = new Raycaster();
  const groundPlane = new Plane(new Vector3(0, 1, 0), 0);
  const cursorWorld = new Vector3(0, 0, 0);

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

  // Older / busy GPUs can lose the WebGL context at any time; a dead canvas
  // would leave a black page, so hand over to the CSS background instead.
  const onContextLost = (e: Event) => {
    e.preventDefault();
    onGiveUp?.("context-lost");
  };
  renderer.domElement.addEventListener("webglcontextlost", onContextLost);

  // ─── Resize handling ─────────────────────────────────────────────
  // setSize() clears the canvas, so the next frame must always render even
  // when the idle 30 fps throttle would otherwise skip it.
  let forceRender = false;
  const onResize = () => {
    forceRender = true;
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", onResize);

  // ─── Animation loop ──────────────────────────────────────────────
  let raf = 0;
  let last = performance.now();
  const start = last;
  let disposed = false;

  // Spring physics for the cube heights.
  const springK = 38; // stiffness
  const damping = 9; // damping
  const influenceRadius = 6.5;
  const influenceRadius2 = influenceRadius * influenceRadius;
  const liftStrength = 3.4;
  // Below this the spring is visually at rest — snap it and stop touching
  // the instance matrix for that cube until the cursor disturbs it again.
  const SETTLE_EPS = 1e-4;

  const tmpVec = new Vector3();

  let firstFrameDone = false;
  let lastRenderAt = 0;

  // ─── Adaptive quality guard ──────────────────────────────────────
  // Lowers the pixel ratio, then hands over to the CSS background, only
  // when the device clearly can't keep up. Rules: lib/frameGuard.ts.
  // Re-created when the loop resumes after the intro preloader, so time spent
  // paused under the cover never counts toward the warm-up.
  let guard = createFrameGuard(start);
  // True while the loop is parked behind the intro preloader (see below).
  let heldByPreloader = false;
  let releasePreloaderHold: (() => void) | null = null;

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);

    try {
    const deviceHiDpi = (window.devicePixelRatio || 1) > 1;
    const verdict = guard.sample(now, last, deviceHiDpi && pixelRatioCap > 1, deviceHiDpi);
    if (verdict === "lower-dpr" || verdict === "restore-dpr") {
      pixelRatioCap = verdict === "lower-dpr" ? 1 : 2;
      onResize(); // re-applies the pixel ratio and forces a render
    } else if (verdict === "give-up") {
      cancelAnimationFrame(raf);
      raf = 0;
      onGiveUp?.("slow");
      return;
    }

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
    // Only cubes that are actually moving get their matrix rewritten; the
    // GPU buffer upload is skipped entirely when nothing moved this frame.
    let anyDirty = false;
    let minDirty = total;
    let maxDirty = -1;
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

      const h = heights[k];
      const v = velocities[k];

      // At rest and on target → nothing to integrate or upload this frame.
      if (v === 0 && h === target) continue;

      // Critically-damped spring.
      const a = springK * (target - h) - damping * v;
      let newV = v + a * dt;
      let newH = h + newV * dt;
      if (Math.abs(newV) < SETTLE_EPS && Math.abs(target - newH) < SETTLE_EPS) {
        newV = 0;
        newH = target;
      }
      velocities[k] = newV;
      heights[k] = newH;

      dummy.position.set(x, 0, z);
      dummy.scale.set(scaleX[k], Math.max(0.01, newH), scaleZ[k]);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
      anyDirty = true;
      if (k < minDirty) minDirty = k;
      if (k > maxDirty) maxDirty = k;
    }
    if (anyDirty) {
      // Upload only the contiguous index span that actually changed.
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(minDirty * 16, (maxDirty - minDirty + 1) * 16);
      mesh.instanceMatrix.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
    }

    // When nothing but the (very slow) idle camera drift is moving, a 30 fps
    // render is visually indistinguishable from 60 fps and halves GPU work.
    // Any cube motion, the first frame, or a resize renders at full rate.
    if (!anyDirty && firstFrameDone && !forceRender && now - lastRenderAt < 30) return;
    forceRender = false;
    lastRenderAt = now;

    renderer.render(scene, camera);

    // Fade the mount div in after the very first frame is painted so the
    // scene appears smoothly rather than flashing in.
    if (!firstFrameDone) {
      firstFrameDone = true;
      mount.style.opacity = "1";
      // The first frame is painted (and the shaders compiled) under the intro
      // preloader, exactly as its timeline intends. Re-rendering behind an
      // opaque cover is invisible work that competes with the intro
      // animation, so park the loop until the preloader starts its reveal.
      if (isPreloaderCovering()) {
        heldByPreloader = true;
        cancelAnimationFrame(raf);
        raf = 0;
        releasePreloaderHold = whenPreloaderReveals(() => {
          heldByPreloader = false;
          releasePreloaderHold = null;
          guard = createFrameGuard(performance.now());
          if (!document.hidden) startLoop();
        });
        return;
      }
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

  // Suspend the loop while the tab is hidden — a background tab shouldn't
  // burn GPU/CPU rendering a scene nobody can see. Resumes seamlessly.
  const startLoop = () => {
    if (disposed || raf || heldByPreloader) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const stopLoop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const onVisibility = () => {
    if (document.hidden) stopLoop();
    else startLoop();
  };
  document.addEventListener("visibilitychange", onVisibility);

  if (!document.hidden) startLoop();

  // ─── Cleanup ─────────────────────────────────────────────────────
  return () => {
    disposed = true;
    releasePreloaderHold?.();
    stopLoop();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("touchmove", onTouchMove);
    window.removeEventListener("mouseleave", onMouseLeave);
    window.removeEventListener("resize", onResize);
    renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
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
}
