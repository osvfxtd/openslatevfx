/**
 * Decides whether this device should get the lightweight CSS background
 * instead of the interactive WebGL cube field.
 *
 * The WebGL scene is a cursor-driven effect that needs a decent GPU. A
 * viewport-width check alone misses many devices that struggle with it:
 * phones in landscape, touch-only tablets (no cursor to follow anyway),
 * data-saver users, and low-memory / few-core hardware. Capable desktops and
 * laptops are never downgraded here.
 *
 * Complements the runtime frame-rate guard inside DarkBackgroundScene, which
 * catches devices these static signals can't identify.
 */

const LITE_KEY = "os:bg-lite";
const LITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // remember a failed attempt for a week

type NavigatorWithHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
};

/** Remember that the 3D scene was too heavy here, so future visits skip it. */
export function rememberLiteBackground(): void {
  try {
    localStorage.setItem(LITE_KEY, String(Date.now()));
  } catch {
    /* storage unavailable — the runtime guard will simply run again */
  }
}

function rememberedLite(): boolean {
  try {
    const t = Number(localStorage.getItem(LITE_KEY));
    return t > 0 && Date.now() - t < LITE_TTL_MS;
  } catch {
    return false;
  }
}

/**
 * One-time WebGL capability probe (cached). Creates a throw-away context,
 * reads the renderer name, then releases the context so it doesn't count
 * against the browser's per-page context limit.
 *
 * `software` is true when WebGL is emulated on the CPU — SwiftShader (Chrome
 * on blocklisted GPUs, VMs, Remote Desktop), llvmpipe/softpipe (Linux
 * without drivers) or Microsoft Basic Render Driver. The cube field renders
 * at ~2 fps there, and frames that long make GSAP's lag smoothing stall the
 * intro animation, so those get the CSS background. Real GPUs never match.
 */
export interface WebGLProbe {
  ok: boolean;
  software: boolean;
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render driver|mesa offscreen/i;
let _probe: WebGLProbe | null = null;

export function probeWebGL(): WebGLProbe {
  if (_probe) return _probe;
  _probe = { ok: false, software: false };
  if (typeof document === "undefined") return _probe;
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) return _probe;
    let renderer = "";
    try {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      renderer = String(
        (info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || "",
      );
    } catch {
      /* renderer name unavailable — assume hardware */
    }
    _probe = { ok: true, software: SOFTWARE_RENDERER.test(renderer) };
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    /* no WebGL */
  }
  return _probe;
}

export function shouldUseLiteBackground(): boolean {
  if (typeof window === "undefined") return false;
  const mq = (q: string) =>
    typeof window.matchMedia === "function" && window.matchMedia(q).matches;
  const nav = navigator as NavigatorWithHints;

  // Phone-sized viewport (existing behaviour).
  if (window.innerWidth < 768) return true;
  // Touch-only primary input: phones in landscape, most tablets. There is no
  // cursor for the scene to follow, and mobile GPUs struggle with it.
  if (mq("(hover: none) and (pointer: coarse)")) return true;
  // The user asked the browser to save data.
  if (nav.connection?.saveData === true || mq("(prefers-reduced-data: reduce)")) return true;
  // Very low-end hardware. `deviceMemory` (Chromium only) is a reliable,
  // coarse bucket. `hardwareConcurrency` is deliberately NOT used: Firefox's
  // fingerprinting protection and Brave report 2 cores on real desktops, which
  // would wrongly strip the 3D scene from capable machines. Genuinely slow
  // hardware is caught at runtime by the frame-rate guard instead.
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) return true;
  // A previous visit already found the scene too slow on this device.
  if (rememberedLite()) return true;
  // WebGL works but is emulated on the CPU (checked last: it creates a
  // throw-away GL context, which the checks above make unnecessary).
  const gl = probeWebGL();
  if (gl.ok && gl.software) return true;

  return false;
}
