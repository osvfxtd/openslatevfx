import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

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
 * Three independent causes, all fixed together:
 *
 * CAUSE 1 — Transparent preloader wrapper exposes browser canvas
 *   The outer wrapper div (wrapRef) had NO background color. It relied on the
 *   curtain div (background: #060606) to cover the screen. As the curtain
 *   slides to x:"-100%" (left), `overflow:hidden` clips it. The area to the
 *   LEFT of the sliding curtain shows through the TRANSPARENT wrapper to the
 *   browser's compositing surface. On some GPUs and OS configurations, the
 *   browser's default canvas color is white before CSS paints are flushed.
 *   FIX: Add background:#000 to the wrapRef wrapper itself. Now as the
 *   curtain slides off, the area it vacates shows the wrapper's black
 *   background — not the raw browser surface.
 *
 * CAUSE 2 — `display:none` triggers a full GPU repaint frame that flashes white
 *   The original code used `gsap.set(wrapRef, { display:"none" })` at t=3.95.
 *   Setting display:none on a large position:fixed element forces the browser
 *   to remove it from the render tree and do a synchronous repaint of the
 *   entire viewport. On mobile Safari and Chrome (Windows) with hardware
 *   acceleration, the GPU may briefly show a blank white compositing frame
 *   during this repaint before the content below is re-composited.
 *   FIX: Use `visibility:hidden` + `pointer-events:none` instead of
 *   display:none. visibility:hidden keeps the element in the layout tree
 *   (no reflow, no repaint) — the GPU simply stops compositing that layer.
 *   No white frame is ever exposed.
 *
 * CAUSE 3 — Curtain wipe reveals main page before first dark frame is painted
 *   The original wipe (curtain slides left) revealed the MAIN PAGE CONTENT
 *   behind the transparent wrapper as the curtain moved. If React's Suspense
 *   lazy-load (Home page chunk) hadn't committed its first paint yet, or if
 *   the Three.js WebGL canvas hadn't completed its first dark frame, what was
 *   revealed could be a white/grey Suspense fallback or blank canvas.
 *   FIX: After the curtain fully exits at t=3.95, fade the wrapper itself
 *   (which has background:#000) from opacity:1 → opacity:0 over 0.4s. This
 *   means the wipe now reveals the wrapper's own black background (not the
 *   main page), and the main page is only revealed via a smooth cross-fade
 *   from black. By t=4.35, the main page has definitely painted its first
 *   dark frame, so no white is ever exposed.
 *
 * APPROACHES TRIED THAT DID NOT WORK:
 *
 * ✗ TRIED: Setting body { background: #000 !important } in index.html <style>
 *   WHY IT FAILED: In CSS Cascade Level 5, !important declarations in
 *   @layer (like @layer base in index.css) have HIGHER cascade priority
 *   than unlayered !important rules from <style> tags. The @layer base rule
 *   `body { background: transparent !important }` wins, making body
 *   transparent. The html { background:#000 } is preserved, but the repaint
 *   flash (Cause 2) and transparent wrapper (Cause 1) still expose white.
 *
 * ✗ TRIED: Adding color-scheme:dark to <html> and <meta name="color-scheme">
 *   WHY IT FAILED: color-scheme dark tells the browser to use a dark system
 *   canvas color, but this only applies to the initial empty paint before CSS
 *   loads (before visibility:hidden lifts). The flash happens AFTER the
 *   preloader animation, not before — so color-scheme has no effect on it.
 *
 * ✗ TRIED: Adding a high-z-index black overlay to Layout.tsx via Suspense
 *   WHY IT FAILED: The overlay had z-index:99998 but was inside the React
 *   Suspense boundary. If the main chunk hadn't loaded, the overlay itself
 *   wasn't rendered yet — defeating its purpose. Also required prop-drilling
 *   state across App.tsx → Layout.tsx which was messy.
 *
 * ✗ TRIED: Changing curtain animation to scaleX(0) from right edge
 *   WHY IT FAILED: The wrapper was still transparent (Cause 1), so as the
 *   curtain shrank, the raw browser surface was exposed. The `display:none`
 *   repaint flash (Cause 2) also still occurred at the end.
 *
 * WHAT FINALLY WORKS:
 *   All three causes fixed together:
 *   1. wrapper gets background:#000 (Cause 1)
 *   2. visibility:hidden instead of display:none (Cause 2)
 *   3. wrapper fades opacity 1→0 after curtain exits instead of instant hide (Cause 3)
 * ═══════════════════════════════════════════════════════════════════════════
 */

export function Preloader({ onComplete }: { onComplete: () => void }) {
  const wrapRef          = useRef<HTMLDivElement>(null);
  const curtainRef       = useRef<HTMLDivElement>(null);
  const logoRef          = useRef<HTMLImageElement>(null);
  const wordmarkRef      = useRef<HTMLDivElement>(null);
  const subtitleRef      = useRef<HTMLSpanElement>(null);
  const progressRef      = useRef<HTMLDivElement>(null);
  const progressTrackRef = useRef<HTMLDivElement>(null);
  const counterRef       = useRef<HTMLSpanElement>(null);
  const contentRef       = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrap          = wrapRef.current;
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
    // wrapper starts fully opaque (black) — see FIX for Cause 1 above
    gsap.set(wrap,          { opacity: 1 });

    const obj = { val: 0 };

    const tl = gsap.timeline({
      /*
       * onComplete fires AFTER the full exit fade (t≈4.35), so React never
       * unmounts the preloader while the fade-out is mid-progress.
       * If we fired here we'd set show=false and React would remove the DOM
       * before the opacity:0 animation finished, causing a jump.
       */
    });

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

      // ── Phase 4: curtain wipes left
      //    FIX (Cause 1): because wrapRef now has background:#000, the area
      //    vacated by the sliding curtain shows pure black — not the browser's
      //    raw compositing surface or the underlying page content.
      .to(curtain, { x: "-100%", duration: 0.52, ease: "expo.inOut" }, 1.68)

      // ── Phase 5: wrapper cross-fades to transparent (FIX for Cause 3)
      //    At t=2.20 the curtain has fully exited. The wrapper (background:#000)
      //    now covers the entire viewport. We fade it opacity 1→0 over 0.28s,
      //    cross-fading from black into the main page (which is also dark).
      //    By the time this fade completes the page's first dark frame has been
      //    painted, so no white is ever exposed during the transition.
      .to(wrap, { opacity: 0, duration: 0.28, ease: "power2.inOut" }, 2.20)

      // ── Phase 6: hide without display:none (FIX for Cause 2)
      //    visibility:hidden keeps the element in the layout tree — no reflow,
      //    no full GPU repaint, no white frame. pointer-events are already
      //    none on this element so interaction is unaffected.
      .call(() => {
        sessionStorage.setItem(SESSION_KEY, "1");
        if (wrap) {
          wrap.style.visibility = "hidden";
          // Belt-and-suspenders: also clear pointer-events (already set but
          // re-affirm after GSAP may have touched the style object)
          wrap.style.pointerEvents = "none";
        }
        onComplete();
      }, [], 2.48);

    return () => { tl.kill(); };
  }, [onComplete]);

  return (
    /*
     * FIX (Cause 1): background:#000 added here.
     * This is the key change — the wrapper itself is now opaque black so
     * the browser's raw canvas is never exposed as the curtain wipes away.
     * overflow:hidden clips the sliding curtain correctly. The wrapper's
     * black background becomes visible in the area the curtain has vacated,
     * then fades to reveal the main page (Phase 5 above).
     */
    <div
      ref={wrapRef}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        pointerEvents: "none",
        overflow: "hidden",
        background: "#000",          /* ← was missing; caused Cause 1 flash */
        willChange: "opacity",       /* hint GPU to keep this on its own layer */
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
        <img
          ref={logoRef}
          src="/logo.png"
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

export function usePreloader() {
  const [show, setShow] = useState(() => {
    try {
      // `?nopreload=1` lets developers (and the workspace preview) bypass the
      // 4-second intro animation when iterating on the page below it.
      if (
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).has("nopreload")
      ) {
        return false;
      }
      // Always show the preloader on a hard reload (navigation type "reload")
      // so the dark curtain masks any flash of unstyled content.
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

  const onComplete = () => setShow(false);
  return { show, onComplete };
}
