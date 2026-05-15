import { useState, useRef, useCallback, useEffect } from "react";
import {
  getVideoType,
  getGumletEmbedUrl,
  getVimeoEmbedUrl,
  getYouTubeEmbedUrl,
} from "@/components/VideoEmbed";

/* ─────────────────────────────────────────────────────────────────────────────
   ARCHITECTURE OVERVIEW
   ─────────────────────────────────────────────────────────────────────────────
   • Single `position:relative; overflow:hidden` root — the border-radius and
     all clipping live HERE. No nested wrappers with their own overflow.
   • Two absolutely-stacked layers (after = base, before = top).
   • Before layer uses `clip-path: inset(0 X% 0 0)` — CSS-native, GPU-composited,
     no polygon math, no rounding surprises.
   • Iframe cover: `max(100%, 177.78vh) × max(100%, 56.25vw)` centered —
     guarantees a 16:9 frame always overshoots ANY container aspect ratio,
     then `overflow:hidden` on the layer clips it cleanly. Zero letterboxing.
   • Hot-path drag updates skip React re-renders entirely — clipPath / divider
     left / handle left are written directly to the DOM via refs for 60 fps
     performance even on low-end devices.
   • A transparent full-cover drag-surface div sits on top of all iframes,
     preventing cross-origin iframe pointer-event theft.
   • IntersectionObserver (rootMargin 300px) mounts media once as it approaches
     the viewport — media is NEVER unmounted after first load (no re-fetching,
     instant revisit). A second observer (threshold 0.1) drives play/pause.
   • MP4 videos are kept in sync via a 2-second interval drift correction.
   ──────────────────────────────────────────────────────────────────────────── */

interface BeforeAfterSliderProps {
  beforeSrc: string;
  afterSrc: string;
  beforeLabel?: string;
  afterLabel?: string;
  aspectRatio?: string;
  className?: string;
  style?: React.CSSProperties;
}

function buildEmbedSrc(src: string): string | null {
  const type = getVideoType(src);
  const opts = { autoplay: true, muted: true, loop: true, controls: false } as const;
  if (type === "gumlet") return getGumletEmbedUrl(src, { ...opts, background: true });
  if (type === "vimeo") return getVimeoEmbedUrl(src, opts) ?? null;
  if (type === "youtube") return getYouTubeEmbedUrl(src, opts) ?? null;
  return null;
}

/* Oversized + centered iframe — guarantees cover for ANY container shape.
   The parent layer has overflow:hidden which clips it to exact bounds.
   Using vh/vw units (not %) so the formula is independent of container size. */
const IFRAME_COVER: React.CSSProperties = {
  position: "absolute",
  top: "50%",
  left: "50%",
  width: "max(100%, 177.78vh)",
  height: "max(100%, 56.25vw)",
  transform: "translate(-50%, -50%)",
  border: "none",
  pointerEvents: "none",
  background: "#000",
  colorScheme: "dark",
  display: "block",
};

/* Standard video cover — objectFit:cover handles all aspect ratios natively. */
const VIDEO_COVER: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  objectFit: "cover",
  display: "block",
  border: "none",
  background: "#000",
  pointerEvents: "none",
};

const INITIAL_POS = 50;

export function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  beforeLabel = "Before",
  afterLabel = "After",
  aspectRatio = "4/5",
  className = "",
  style,
}: BeforeAfterSliderProps) {
  /* ── Media type detection ── */
  const beforeType = getVideoType(beforeSrc);
  const afterType = getVideoType(afterSrc);
  const beforeIsEmbed = beforeType === "gumlet" || beforeType === "vimeo" || beforeType === "youtube";
  const afterIsEmbed = afterType === "gumlet" || afterType === "vimeo" || afterType === "youtube";
  const beforeEmbedSrc = beforeIsEmbed ? buildEmbedSrc(beforeSrc) : null;
  const afterEmbedSrc = afterIsEmbed ? buildEmbedSrc(afterSrc) : null;

  /* ── Visibility & mount state ── */
  const [mounted, setMounted] = useState(false);
  const [inViewport, setInViewport] = useState(false);
  const [active, setActive] = useState(false);

  /* ── DOM refs for hot-path drag (bypasses React re-render) ── */
  const rootRef = useRef<HTMLDivElement>(null);
  const beforeLayerRef = useRef<HTMLDivElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const beforeVideoRef = useRef<HTMLVideoElement>(null);
  const afterVideoRef = useRef<HTMLVideoElement>(null);
  const isDragging = useRef(false);
  const posRef = useRef(INITIAL_POS);

  /* ── Apply position directly to DOM (no React setState in hot path) ── */
  const applyPos = useCallback((p: number) => {
    posRef.current = p;
    const clipRight = (100 - p).toFixed(4);
    if (beforeLayerRef.current) {
      beforeLayerRef.current.style.clipPath = `inset(0 ${clipRight}% 0 0)`;
    }
    if (dividerRef.current) dividerRef.current.style.left = `${p}%`;
    if (handleRef.current) handleRef.current.style.left = `${p}%`;
  }, []);

  /* ── Viewport observers ── */
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    /* Near-viewport: mount media once, then disconnect (never re-fetch) */
    const nearIO = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setMounted(true);
          nearIO.disconnect();
        }
      },
      { rootMargin: "300px" },
    );

    /* In-viewport: drive play/pause */
    const inIO = new IntersectionObserver(
      ([e]) => setInViewport(e.isIntersecting),
      { threshold: 0.1 },
    );

    nearIO.observe(el);
    inIO.observe(el);

    return () => {
      nearIO.disconnect();
      inIO.disconnect();
    };
  }, []);

  /* ── Play / pause MP4 videos ── */
  useEffect(() => {
    if (!mounted) return;
    const bv = beforeVideoRef.current;
    const av = afterVideoRef.current;
    if (inViewport) {
      bv?.play().catch(() => {});
      av?.play().catch(() => {});
    } else {
      bv?.pause();
      av?.pause();
    }
  }, [inViewport, mounted]);

  /* ── Resume on tab visibility change ── */
  useEffect(() => {
    const handler = () => {
      if (document.visibilityState === "visible" && inViewport && mounted) {
        beforeVideoRef.current?.play().catch(() => {});
        afterVideoRef.current?.play().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, [inViewport, mounted]);

  /* ── MP4 sync: correct drift every 2 s ── */
  useEffect(() => {
    if (beforeIsEmbed || afterIsEmbed) return;
    const id = setInterval(() => {
      const bv = beforeVideoRef.current;
      const av = afterVideoRef.current;
      if (bv && av && Math.abs(bv.currentTime - av.currentTime) > 0.5) {
        av.currentTime = bv.currentTime;
      }
    }, 2000);
    return () => clearInterval(id);
  }, [beforeIsEmbed, afterIsEmbed]);

  /* ── Pointer drag logic ── */
  const calcPos = useCallback((clientX: number) => {
    const el = rootRef.current;
    if (!el) return posRef.current;
    const { left, width } = el.getBoundingClientRect();
    return Math.max(2, Math.min(98, ((clientX - left) / width) * 100));
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      isDragging.current = true;
      setActive(true);
      applyPos(calcPos(e.clientX));
    },
    [applyPos, calcPos],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDragging.current) return;
      applyPos(calcPos(e.clientX));
    },
    [applyPos, calcPos],
  );

  const onPointerUp = useCallback(() => {
    isDragging.current = false;
    setActive(false);
  }, []);

  const onMouseEnter = useCallback(() => setActive(true), []);
  const onMouseLeave = useCallback(() => {
    if (!isDragging.current) setActive(false);
  }, []);

  /* ── Styles ── */
  const labelBase: React.CSSProperties = {
    position: "absolute",
    top: 14,
    zIndex: 22,
    fontSize: "9px",
    fontFamily: "'Poppins', sans-serif",
    fontWeight: 600,
    letterSpacing: "0.22em",
    textTransform: "uppercase",
    color: "rgba(255,255,255,0.90)",
    background: "rgba(0,0,0,0.52)",
    border: "1px solid rgba(255,255,255,0.14)",
    borderRadius: 3,
    padding: "5px 10px",
    pointerEvents: "none",
    opacity: active ? 1 : 0.65,
    transition: "opacity 0.3s ease",
  };

  return (
    <div
      ref={rootRef}
      className={className}
      style={{
        /* Root is the single source of truth for clipping & border-radius.
           overflow:hidden here + border-radius = all children clipped cleanly. */
        position: "relative",
        overflow: "hidden",
        background: "#000",
        aspectRatio,
        maxWidth: "100%",
        /* Allow parent to pass border / shadow / etc */
        ...style,
      }}
    >
      {/* ── AFTER layer — base, always full width, no clipping ── */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          overflow: "hidden",
          background: "#000",
        }}
      >
        {mounted && (
          afterIsEmbed && afterEmbedSrc ? (
            <iframe
              src={afterEmbedSrc}
              style={IFRAME_COVER}
              allow="autoplay; fullscreen; encrypted-media"
              title={afterLabel}
            />
          ) : (
            <video
              ref={afterVideoRef}
              src={afterSrc}
              style={VIDEO_COVER}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
            />
          )
        )}
      </div>

      {/* ── BEFORE layer — clipped to left portion via clip-path:inset ── */}
      <div
        ref={beforeLayerRef}
        style={{
          position: "absolute",
          inset: 0,
          overflow: "hidden",
          background: "#000",
          /* Initial clip: left 50% visible */
          clipPath: `inset(0 ${100 - INITIAL_POS}% 0 0)`,
          willChange: "clip-path",
        }}
      >
        {mounted && (
          beforeIsEmbed && beforeEmbedSrc ? (
            <iframe
              src={beforeEmbedSrc}
              style={IFRAME_COVER}
              allow="autoplay; fullscreen; encrypted-media"
              title={beforeLabel}
            />
          ) : (
            <video
              ref={beforeVideoRef}
              src={beforeSrc}
              style={VIDEO_COVER}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
            />
          )
        )}
      </div>

      {/* ── Divider line ── */}
      <div
        ref={dividerRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: `${INITIAL_POS}%`,
          width: 1,
          transform: "translateX(-50%)",
          background: "rgba(255,255,255,0.82)",
          zIndex: 20,
          pointerEvents: "none",
          willChange: "left",
        }}
      />

      {/* ── Drag handle ── */}
      <div
        ref={handleRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "50%",
          left: `${INITIAL_POS}%`,
          transform: `translate(-50%, -50%) scale(${active ? 1.12 : 1})`,
          transition: "transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)",
          width: 38,
          height: 38,
          borderRadius: "50%",
          background: "rgba(8,8,8,0.70)",
          border: "1px solid rgba(255,255,255,0.65)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
          zIndex: 21,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
          willChange: "left",
        }}
      >
        <svg width="16" height="10" viewBox="0 0 16 10" fill="none" aria-hidden="true">
          <path
            d="M4.5 5H0.5M0.5 5L3 2.5M0.5 5L3 7.5"
            stroke="rgba(255,255,255,0.92)"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M11.5 5H15.5M15.5 5L13 2.5M15.5 5L13 7.5"
            stroke="rgba(255,255,255,0.92)"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* ── Labels ── */}
      <span style={{ ...labelBase, left: 14 }}>{beforeLabel}</span>
      <span style={{ ...labelBase, right: 14 }}>{afterLabel}</span>

      {/* ── Drag surface — top of z-stack, captures all pointer events.
             Sits above iframes so cross-origin frames can never steal drag events. ── */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 30,
          cursor: active ? "ew-resize" : "col-resize",
          touchAction: "none",
          userSelect: "none",
          WebkitUserSelect: "none",
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      />
    </div>
  );
}
