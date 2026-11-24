import { useEffect, useRef, useState } from "react";
import { probeWebGL, rememberLiteBackground, shouldUseLiteBackground } from "@/lib/deviceTier";

/*
 * PERFORMANCE NOTES
 * ─────────────────────────────────────────────────────────────────────────────
 * • Three.js is NOT statically imported here. It is `import()`ed inside the
 *   effect, and only on desktop viewports that pass a cheap WebGL capability
 *   check. Phones (which render the pure-CSS fallback below) therefore never
 *   download or parse the ~470 kB `vendor-three` chunk at all.
 * • The old code created a throw-away WebGLRenderer just to probe support and
 *   then a second one for the real scene. We now create a single renderer and
 *   fall back to the CSS scene if construction fails — one GL context instead
 *   of two on every desktop load.
 * • The render loop is suspended while the tab is hidden (visibilitychange),
 *   and the per-cube spring integration + instance-matrix GPU upload are
 *   skipped for cubes that have fully settled. Camera drift still renders every
 *   frame, so the scene looks exactly the same — it just stops doing ~4 000
 *   matrix writes + a 268 kB buffer upload per frame while idle.
 * ─────────────────────────────────────────────────────────────────────────────
 */

// The scene module (and with it Three.js) is loaded once per page and cached,
// so navigating back to a page that mounts DarkBackground never re-imports it.
type SceneModule = typeof import("./darkBackgroundScene");
let _scenePromise: Promise<SceneModule> | null = null;
function loadScene(): Promise<SceneModule> {
  if (!_scenePromise) _scenePromise = import("./darkBackgroundScene");
  return _scenePromise;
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

  // Phones, touch-only devices (incl. phones in landscape and tablets),
  // data-saver users and low-end hardware skip Three.js entirely — see
  // lib/deviceTier.ts. A rich CSS-only background is shown instead (see the
  // return block below). Capable desktops are never downgraded by this check.
  const [lite] = useState<boolean>(() => shouldUseLiteBackground());
  // Set by the scene if the context is lost or the frame rate stays too low;
  // the choice is remembered so the next visit doesn't struggle again.
  const [gaveUp, setGaveUp] = useState(false);
  const isMobile = lite || gaveUp;

  // Decide synchronously on the first render whether we will even attempt the
  // WebGL scene, so we never mount it in environments that can't run it.
  // Skip the probe on mobile so we never touch a canvas context there.
  // Cheap, Three-free capability check (lib/deviceTier.ts), made before we
  // even start downloading Three.js. The *real* probe (can a WebGLRenderer
  // actually be constructed) happens when the renderer is created — if that
  // throws we drop back to the plain dark background.
  const [webglOK, setWebglOK] = useState<boolean>(() => !lite && probeWebGL().ok);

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
    if (!webglOK || gaveUp) return; // CSS fallback handles it.
    const mount = mountRef.current;
    if (!mount) return;

    let cancelled = false;
    let cleanupScene: (() => void) | null = null;

    loadScene()
      .then(({ buildScene }) => {
        if (cancelled || !mountRef.current) return;
        const result = buildScene(mountRef.current, (reason) => {
          // Only a sustained low frame rate says something durable about the
          // device. A lost context is usually transient (sleep/resume, GPU
          // driver reset), so it falls back for this page view only.
          if (reason === "slow") rememberLiteBackground();
          setGaveUp(true);
        });
        if (!result) {
          // Renderer could not be created (headless / sandboxed iframe) —
          // drop to the plain dark background exactly like the old probe did.
          setWebglOK(false);
          return;
        }
        cleanupScene = result;
      })
      .catch(() => {
        if (!cancelled) setWebglOK(false);
      });

    return () => {
      cancelled = true;
      cleanupScene?.();
      cleanupScene = null;
    };
  }, [webglOK, gaveUp]);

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
