import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { setPreloaderCovering } from "@/lib/preloaderSignal";
import { OptimizedImage } from "@/components/OptimizedImage";

const SESSION_KEY = "openslate_preloader_seen";

/*
 * ═══════════════════════════════════════════════════════════════════════════
 * WHITE FLASH FIX — full history of approaches tried (DO NOT DELETE)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * SYMPTOM: A white/bright flash appears after the 0→100 loading bar completes
 * and before the "WE CRAFT" hero text and background video appear. Reproducible
 * on first load, hard reload, and occasionally on subsequent visits. Observed
 * on Chrome (Windows), Safari (iOS), and Chrome (Android).
 *
 * ROOT CAUSE ANALYSIS:
 * Four independent causes, all fixed together:
 *
 * CAUSE 1 — Transparent preloader wrapper exposes browser canvas
 *   The outer wrapper div (wrapRef) had NO background color. It relied on the
 *   curtain div (background: #060606) to cover the screen. As the curtain
 *   slides to x:"-100%" (left), `overflow:hidden` clips it. The area to the
 *   LEFT of the sliding curtain shows through the TRANSPARENT wrapper to the
 *   browser's compositing surface. On some GPUs and OS configurations, the
 *   browser's default canvas color is white before CSS paints are flushed.
 *   FIX: Add background:#000 to the wrapRef wrapper itself.
 *
 * CAUSE 2 — `display:none` triggers a full GPU repaint frame that flashes white
 *   The original code used `gsap.set(wrapRef, { display:"none" })` at t=3.95.
 *   Setting display:none on a large position:fixed element forces the browser
 *   to remove it from the render tree and do a synchronous repaint of the
 *   entire viewport. On mobile Safari and Chrome (Windows) with hardware
 *   acceleration, the GPU may briefly show a blank white compositing frame.
 *   FIX: Use `visibility:hidden` + `pointer-events:none` instead.
 *
 * CAUSE 3 — Curtain wipe reveals main page before first dark frame is painted
 *   FIX: Fade the wrapper itself (background:#000) from opacity:1 → opacity:0
 *   over 0.42s after the curtain fully exits. The main page is only revealed
 *   via a smooth cross-fade from black. By then it has painted its first dark
 *   frame, so no white is ever exposed.
 *
 * CAUSE 4 — React DOM unmounting the preloader triggers GPU layer recomposite
 *   The previous code called onComplete() which called setShow(false) which
 *   caused React to REMOVE the preloader DOM node from the tree. Even with
 *   opacity:0 and visibility:hidden, removing a position:fixed z-index:99999
 *   willChange:opacity GPU compositor layer forces the browser to re-composite
 *   all underlying layers. On Chrome/Windows and some mobile GPUs this causes
 *   a single white frame before the compositor catches up with the dark content.
 *   FIX: The Preloader component is NEVER unmounted. It is self-contained,
 *   manages its own visibility internally, and stays in the DOM indefinitely
 *   with visibility:hidden once the animation completes. No React state setter
 *   is called from the GSAP timeline. Additionally, willChange is set to "auto"
 *   after hiding, gracefully releasing the GPU compositor layer.
 *
 * WHAT FINALLY WORKS:
 *   All four causes fixed together:
 *   1. wrapper gets background:#000 (Cause 1)
 *   2. visibility:hidden instead of display:none (Cause 2)
 *   3. wrapper fades opacity 1→0 after curtain exits instead of instant hide (Cause 3)
 *   4. Preloader stays in DOM — React never unmounts it (Cause 4)
 * ═══════════════════════════════════════════════════════════════════════════
 */

/**
 * Self-contained preloader. Decides internally whether to animate.
 *
 * IMPORTANT: This component must be rendered unconditionally (no `show &&`)
 * and must never be unmounted. See CAUSE 4 above. App.tsx renders it once
 * and it stays in the DOM tree for the lifetime of the page.
 */
export function Preloader() {
  const wrapRef          = useRef<HTMLDivElement>(null);
  const curtainRef       = useRef<HTMLDivElement>(null);
  const logoRef          = useRef<HTMLImageElement>(null);
  const wordmarkRef      = useRef<HTMLDivElement>(null);
  const subtitleRef      = useRef<HTMLSpanElement>(null);
  const progressRef      = useRef<HTMLDivElement>(null);
  const progressTrackRef = useRef<HTMLDivElement>(null);
  const counterRef       = useRef<HTMLSpanElement>(null);
  const contentRef       = useRef<HTMLDivElement>(null);

  /**
   * shouldAnimate — computed once on mount, never changes.
   * true  = run the full loading animation (first visit / hard reload)
   * false = skip immediately (return visit / ?nopreload param)
   */
  const [shouldAnimate] = useState<boolean>(() => {
    try {
      if (
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).has("nopreload")
      ) {
        return false;
      }
      const navEntry = performance.getEntriesByType(
        "navigation"
      )[0] as PerformanceNavigationTiming | undefined;
      if (navEntry?.type === "reload") {
        sessionStorage.removeItem(SESSION_KEY);
        return true;
      }
      return !sessionStorage.getItem(SESSION_KEY);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    if (!shouldAnimate) {
      // Return visit / nopreload — wrapper is already visibility:hidden from
      // the JSX initial style below. Nothing to do.
      return;
    }

    const curtain       = curtainRef.current;
    const logo          = logoRef.current;
    const wordmark      = wordmarkRef.current;
    const subtitle      = subtitleRef.current;
    const progress      = progressRef.current;
    const progressTrack = progressTrackRef.current;
    const counter       = counterRef.current;
    const content       = contentRef.current;

    gsap.set(content,       { opacity: 0 });
    gsap.set(logo,          { scale: 0.92 });
    gsap.set(wordmark,      { y: 12 });
    gsap.set(subtitle,      { y: 6, opacity: 0 });
    gsap.set(progressTrack, { opacity: 0 });
    gsap.set(progress,      { scaleX: 0, transformOrigin: "left center" });
    gsap.set(counter,       { opacity: 0 });
    gsap.set(curtain,       { x: "0%" });
    // Wrapper starts fully opaque (black) — see FIX for Cause 1 above
    gsap.set(wrap,          { opacity: 1 });

    // Tell the WebGL background the page is covered: it paints its first
    // frame and then waits for the reveal instead of competing with this
    // animation for the main thread / GPU (see lib/preloaderSignal.ts).
    setPreloaderCovering(true);

    const obj = { val: 0 };

    const tl = gsap.timeline();

    tl
      // ── Phase 1: entrance ────────────────────────────────────────────
      .to(content,       { opacity: 1, duration: 0.35, ease: "power2.out"  }, 0.05)
      .to(logo,          { scale: 1,   duration: 0.65, ease: "power3.out"  }, 0.05)
      .to(wordmark,      { y: 0,       duration: 0.45, ease: "power3.out"  }, 0.22)
      .to(subtitle,      { opacity: 1, y: 0, duration: 0.35, ease: "power3.out" }, 0.36)
      .to(progressTrack, { opacity: 1, duration: 0.22 },                        0.46)
      .to(counter,       { opacity: 1, duration: 0.18 },                        0.46)

      // ── Phase 2: progress bar 0 → 100% ───────────────────────────────
      .to(progress, { scaleX: 1, duration: 1.05, ease: "power1.inOut" }, 0.52)
      .to(obj, {
        val: 100,
        duration: 1.05,
        ease: "power1.inOut",
        onUpdate() {
          if (counter) counter.textContent = String(Math.round(obj.val)).padStart(3, "0");
        },
      }, 0.52)

      // ── Phase 3: content fade-out ─────────────────────────────────────
      .to(content, { opacity: 0, duration: 0.32, ease: "power2.in" }, 1.45)

      // ── Phase 4: curtain wipes left ───────────────────────────────────
      //    Because wrapRef has background:#000, the area vacated by the
      //    sliding curtain shows pure black (not the browser canvas or page).
      .to(curtain, { x: "-100%", duration: 0.52, ease: "expo.inOut" }, 1.68)

      // ── Phase 5: wrapper cross-fades from black to transparent ────────
      //    Starts at t=2.50 (300ms after curtain fully exits at t=2.20).
      //    The extra 300ms gives Three.js / WebGL time to paint its first
      //    dark frame before we expose the content behind. Duration extended
      //    to 0.55s for a gentler reveal that further reduces flash risk on
      //    long-session reloads where GPU layers need to reinitialize.
      .to(wrap, { opacity: 0, duration: 0.55, ease: "power2.inOut" }, 2.50)
      // The reveal starts now — let the background resume rendering.
      .call(() => setPreloaderCovering(false), [], 2.50)

      // ── Phase 6: hide and release GPU layer (FIX for Cause 4) ─────────
      //    Called 80ms AFTER the fade completes (2.50 + 0.55 + 0.08 = 3.13).
      //    CRITICAL: we do NOT call any React state setter here.
      //    willChange is set to "auto" to gracefully release the GPU
      //    compositor layer now that animation is complete.
      .call(() => {
        sessionStorage.setItem(SESSION_KEY, "1");
        if (wrap) {
          wrap.style.willChange = "auto";
          wrap.style.visibility = "hidden";
          wrap.style.pointerEvents = "none";
        }
      }, [], 3.13);

    return () => {
      tl.kill();
      setPreloaderCovering(false);
    };
  }, [shouldAnimate]);

  return (
    /*
     * FIX (Cause 1 + Cause 4):
     * - background:#000 ensures the wrapper's black surface is always visible
     *   as the curtain slides away (Cause 1).
     * - Initial visibility/opacity depend on shouldAnimate:
     *   • shouldAnimate=true  → visible + opaque (GSAP controls from here)
     *   • shouldAnimate=false → already hidden, no 1-frame black flash
     */
    <div
      ref={wrapRef}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        pointerEvents: "none",
        overflow: "hidden",
        background: "#000",
        willChange: "opacity",
        opacity: shouldAnimate ? 1 : 0,
        visibility: shouldAnimate ? "visible" : "hidden",
      }}
    >
      <div
        ref={curtainRef}
        style={{
          position: "absolute",
          inset: 0,
          background: "#060606",
        }}
      />

      <div
        ref={contentRef}
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 0,
          zIndex: 1,
          opacity: 0,
        }}
      >
        <OptimizedImage
          ref={logoRef}
          src={`${import.meta.env.BASE_URL}logo.png`}
          alt="Openslate"
          style={{
            width: 52,
            height: 52,
            objectFit: "contain",
            filter: "brightness(1.05)",
            marginBottom: 22,
          }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
        />

        <div
          ref={wordmarkRef}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 10,
            marginBottom: 46,
          }}
        >
          <span style={{
            fontFamily: "'Roboto', sans-serif",
            fontWeight: 400,
            fontSize: "clamp(1rem, 2vw, 1.35rem)",
            letterSpacing: "0.18em",
            color: "rgba(255,255,255,0.92)",
          }}>
            Open Slate
          </span>
          <div style={{
            width: 36,
            height: 1,
            background: "rgba(255,255,255,0.12)",
          }} />
        </div>

        <span ref={subtitleRef} />

        <div
          ref={progressTrackRef}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 11,
            width: 180,
          }}
        >
          <div style={{
            width: "100%",
            height: 1,
            background: "rgba(255,255,255,0.07)",
            position: "relative",
            overflow: "hidden",
          }}>
            <div
              ref={progressRef}
              style={{
                position: "absolute",
                inset: 0,
                background: "rgba(255,255,255,0.55)",
                transformOrigin: "left center",
                transform: "scaleX(0)",
              }}
            />
          </div>

          <span
            ref={counterRef}
            style={{
              fontFamily: "'Poppins', sans-serif",
              fontWeight: 300,
              fontSize: "0.58rem",
              letterSpacing: "0.28em",
              color: "rgba(255,255,255,0.18)",
            }}
          >
            000
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * @deprecated No longer needed. The Preloader component is self-contained
 * and manages its own show/hide state internally. Kept for import compatibility
 * in case any external code references it.
 */
export function usePreloader() {
  return {} as Record<string, never>;
}
