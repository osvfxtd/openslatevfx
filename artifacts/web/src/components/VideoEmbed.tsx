import { forwardRef, useRef, useEffect, useState, useImperativeHandle } from "react";
import { useMute } from "@/context/MuteContext";

/**
 * useInViewport — true when the element is within `rootMargin` of the viewport.
 * Used to preload videos *before* the user actually scrolls them into sight,
 * so they appear already-playing.
 */
function useInViewport<T extends Element>(
  rootMargin: string = "700px",
): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin, threshold: 0.01 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [rootMargin]);
  return [ref, inView];
}

export type VideoType = "youtube" | "vimeo" | "gumlet" | "mp4";

export function getVideoType(url: string | null | undefined): VideoType | null {
  if (!url) return null;
  if (/youtube\.com|youtu\.be/.test(url)) return "youtube";
  if (/vimeo\.com/.test(url)) return "vimeo";
  if (/gumlet\.io/.test(url)) return "gumlet";
  return "mp4";
}

export function isYouTube(url: string | null | undefined): boolean {
  return getVideoType(url) === "youtube";
}

export function isVimeo(url: string | null | undefined): boolean {
  return getVideoType(url) === "vimeo";
}

export function isGumlet(url: string | null | undefined): boolean {
  return getVideoType(url) === "gumlet";
}

export function getYouTubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/embed\/)([^?&/]+)/,
    /(?:youtube\.com\/watch\?v=)([^&]+)/,
    /(?:youtu\.be\/)([^?&/]+)/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m?.[1]) return m[1];
  }
  return null;
}

export function getVimeoId(url: string): string | null {
  const m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return m?.[1] ?? null;
}

export function getGumletId(url: string): string | null {
  const m = url.match(/play\.gumlet\.io\/embed\/([a-f0-9]+)/i);
  return m?.[1] ?? null;
}

/**
 * Extract the Vimeo privacy hash from a URL.
 * Handles both query-param form (?h=hash) and path form (/video/id/hash or /id/hash).
 * Required to embed unlisted videos — without it the iframe fails to load.
 */
export function getVimeoHash(url: string): string | null {
  try {
    const u = new URL(url, "https://vimeo.com");
    const h = u.searchParams.get("h");
    if (h && /^[a-zA-Z0-9]+$/.test(h)) return h;
    const parts = u.pathname.split("/").filter(Boolean);
    const idIdx = parts.findIndex((p) => /^\d+$/.test(p));
    if (idIdx >= 0 && idIdx + 1 < parts.length) {
      const candidate = parts[idIdx + 1];
      if (/^[a-zA-Z0-9]+$/.test(candidate) && candidate.length >= 6) return candidate;
    }
    return null;
  } catch {
    return null;
  }
}

export function getYoutubeThumbnail(url: string): string {
  const id = getYouTubeId(url);
  return id ? `https://img.youtube.com/vi/${id}/maxresdefault.jpg` : "";
}

export function getVimeoThumbnail(url: string): string {
  const id = getVimeoId(url);
  return id ? `https://vumbnail.com/${id}.jpg` : "";
}

const GUMLET_COLLECTION_ID =
  (import.meta.env.VITE_GUMLET_COLLECTION_ID as string | undefined) ?? "69f8302f1dfaccdc95896a1e";

export function getGumletThumbnail(url: string): string {
  const id = getGumletId(url);
  return id ? `https://video.gumlet.io/${GUMLET_COLLECTION_ID}/${id}/thumbnail-1-0.png?format=auto` : "";
}

export function getVimeoEmbedUrl(url: string, opts: { autoplay?: boolean; muted?: boolean; loop?: boolean; controls?: boolean } = {}): string | null {
  const id = getVimeoId(url);
  if (!id) return null;
  const hash = getVimeoHash(url);
  const params = new URLSearchParams({
    autoplay: opts.autoplay ? "1" : "0",
    muted: opts.muted ? "1" : "0",
    loop: opts.loop ? "1" : "0",
    controls: opts.controls === false ? "0" : "1",
    byline: "0",
    title: "0",
    portrait: "0",
    dnt: "1",
    autopause: "0",
    badge: "0",
    quality: "1080p",
  });
  const query = hash ? `h=${hash}&${params}` : params.toString();
  return `https://player.vimeo.com/video/${id}?${query}`;
}

export function getYouTubeEmbedUrl(url: string, opts: { autoplay?: boolean; muted?: boolean; loop?: boolean; controls?: boolean } = {}): string | null {
  const id = getYouTubeId(url);
  if (!id) return null;
  const noControls = opts.controls === false;
  const params = new URLSearchParams({
    autoplay: opts.autoplay ? "1" : "0",
    mute: opts.muted ? "1" : "0",
    loop: opts.loop ? "1" : "0",
    controls: noControls ? "0" : "1",
    rel: "0",
    playsinline: "1",
    modestbranding: "1",
    iv_load_policy: "3",
    showinfo: "0",
    fs: noControls ? "0" : "1",
    disablekb: noControls ? "1" : "0",
    color: "white",
    cc_load_policy: "0",
    ...(opts.loop ? { playlist: id } : {}),
  });
  return `https://www.youtube-nocookie.com/embed/${id}?${params}`;
}

/**
 * Normalise any Gumlet URL into a clean embed URL with autoplay/muted/loop params.
 * Accepts both share URLs (play.gumlet.io/embed/ID) and raw IDs.
 */
export function getGumletEmbedUrl(url: string, opts: { autoplay?: boolean; muted?: boolean; loop?: boolean; controls?: boolean; background?: boolean } = {}): string {
  const base = url.split("?")[0];
  const embedBase = base.includes("play.gumlet.io/embed/") ? base : base.replace("play.gumlet.io/", "play.gumlet.io/embed/");
  const noControls = opts.controls === false;
  const params = new URLSearchParams({
    ...(opts.autoplay !== false ? { autoplay: "true" } : {}),
    ...(opts.muted !== false ? { muted: "true" } : {}),
    ...(opts.loop !== false ? { loop: "true" } : {}),
    ...(opts.background ? { background: "true" } : {}),
    ...(noControls ? {
      disable_player_controls: "true",
      gumlet_branding: "false",
      watermark: "false",
    } : {}),
    preload: "true",
  });
  return `${embedBase}?${params}`;
}

/**
 * Pause / resume an embedded player (YouTube / Vimeo / Gumlet) through the
 * vendor postMessage API. Safe to call before the player is ready — the
 * message is simply ignored by the frame. Used to stop players that are
 * off-screen or fully transparent from decoding video in the background.
 */
export function postEmbedPlayback(
  iframe: HTMLIFrameElement | null | undefined,
  type: VideoType | null,
  play: boolean,
): void {
  const win = iframe?.contentWindow;
  if (!win) return;
  try {
    if (type === "youtube") {
      const msg = JSON.stringify({ event: "command", func: play ? "playVideo" : "pauseVideo", args: "" });
      win.postMessage(msg, "https://www.youtube-nocookie.com");
      win.postMessage(msg, "https://www.youtube.com");
    } else if (type === "vimeo") {
      win.postMessage(JSON.stringify({ method: play ? "play" : "pause" }), "https://player.vimeo.com");
    } else if (type === "gumlet") {
      win.postMessage(JSON.stringify({ type: play ? "play" : "pause" }), "https://play.gumlet.io");
    }
  } catch {
    /* frame not reachable yet — ignore */
  }
}

/**
 * Build the correct embed src + iframe attributes for any supported platform.
 */
function buildIframeSrc(src: string, type: VideoType, opts: { autoplay?: boolean; muted?: boolean; loop?: boolean; controls?: boolean }): { src: string; allow: string; referrerPolicy?: React.IframeHTMLAttributes<HTMLIFrameElement>["referrerPolicy"] } | null {
  if (type === "youtube") {
    let embedSrc = getYouTubeEmbedUrl(src, opts);
    if (!embedSrc) return null;
    if (opts.controls !== false) embedSrc += "&enablejsapi=1";
    return { src: embedSrc, allow: "autoplay; fullscreen" };
  }
  if (type === "vimeo") {
    const embedSrc = getVimeoEmbedUrl(src, opts);
    if (!embedSrc) return null;
    return { src: embedSrc, allow: "autoplay; fullscreen; picture-in-picture" };
  }
  if (type === "gumlet") {
    const gumletOpts = {
      ...opts,
      background: opts.controls === false ? true : (opts as any).background,
    };
    return {
      src: getGumletEmbedUrl(src, gumletOpts),
      allow: "accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen",
      referrerPolicy: "origin",
    };
  }
  return null;
}

/**
 * IFRAME_COVER_STYLE — makes a 16:9 iframe fill its container edge-to-edge
 * regardless of the container's own aspect ratio (landscape, portrait, ultra-wide).
 *
 * WHY max() instead of 177.78% / 177.78%:
 *   The old approach used percentage values relative to the *parent container*.
 *   On a standard 16:9 screen the math happened to work, but on any other
 *   aspect ratio (e.g. 1920×900, 2560×1080, 1440×900) the iframe itself
 *   was no longer 16:9, so YouTube/Vimeo letterboxed the video inside it —
 *   producing visible black or white bars on the sides or top/bottom.
 *
 *   The correct formula:
 *     width  = max(100%,  177.78vh)  → at least as wide as the container,
 *                                       OR wide enough to fill a 16:9 frame
 *                                       at the current viewport height.
 *     height = max(100%,  56.25vw)   → at least as tall as the container,
 *                                       OR tall enough to fill a 16:9 frame
 *                                       at the current viewport width.
 *   Together these guarantee the iframe is always ≥ 16:9 AND covers 100%
 *   of its container, no matter what shape the container is.
 */
const IFRAME_COVER_STYLE: React.CSSProperties = {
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
};

/**
 * VideoBackground — always silent, auto-playing, full-cover. Used for card thumbnails.
 * Never responds to global mute state — background videos are always muted.
 */
interface VideoBackgroundProps {
  src: string | null | undefined;
  poster?: string | null;
  className?: string;
  style?: React.CSSProperties;
  onError?: React.VideoHTMLAttributes<HTMLVideoElement>["onError"];
  /**
   * When true, this background video acts as the page's "audio source":
   *   • Background music pauses while it's on screen.
   *   • The global sound-toggle controls THIS video's audio (start muted by
   *     browser policy; user clicks unmute to hear the video).
   * Use only on a single hero/feature video per page.
   */
  withAudio?: boolean;
  /**
   * contained — use this when the video sits inside a pre-sized container
   * (e.g. a 16:9 card on mobile). The iframe fills the container with
   * width:100%/height:100% instead of the full-viewport max() cover formula,
   * which would massively overshoot a small bounded box.
   */
  contained?: boolean;
}

export const VideoBackground = forwardRef<
  HTMLVideoElement | HTMLIFrameElement,
  VideoBackgroundProps
>(function VideoBackground({ src, poster, className = "absolute inset-0 w-full h-full object-cover", style, onError, withAudio = false, contained = false }, ref) {
  const [holderRef, inView] = useInViewport<HTMLDivElement>("300px");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const { muted, registerActiveVideo } = useMute();

  /* On mobile, skip loading any video/iframe — show poster only to save bandwidth */
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" && window.innerWidth < 768
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const [hasMounted, setHasMounted] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  /**
   * videoVisible — delayed flag used to fade out the black overlay.
   * First load: 1 400 ms delay covers the white flash while the player inits.
   * Re-entry (reverse scroll): 300 ms delay — iframe is already loaded so
   * the flash window is much shorter; we just need to cover the resume moment.
   * The overlay is also tied to `inView` so it snaps back whenever the element
   * fully leaves the viewport, preventing stale "already-visible" state on
   * repeated up/down scrolling.
   */
  const [videoVisible, setVideoVisible] = useState(false);
  const hasLoadedOnce = useRef(false);

  useEffect(() => {
    if (inView && !hasMounted) setHasMounted(true);
  }, [inView, hasMounted]);

  /* Reset overlay whenever the element leaves the preload zone */
  useEffect(() => {
    if (!inView) setVideoVisible(false);
  }, [inView]);

  /* Fade out the overlay once the iframe is loaded AND in view */
  useEffect(() => {
    if (!iframeLoaded || !inView) return;
    const delay = hasLoadedOnce.current ? 300 : 1400;
    const t = setTimeout(() => {
      setVideoVisible(true);
      hasLoadedOnce.current = true;
    }, delay);
    return () => clearTimeout(t);
  }, [iframeLoaded, inView]);

  /* Play/pause iframe videos (YouTube/Vimeo/Gumlet) based on viewport visibility */
  useEffect(() => {
    if (!hasMounted || !iframeLoaded || !src) return;
    const t = getVideoType(src);
    if (t !== "youtube" && t !== "vimeo" && t !== "gumlet") return;
    const iframe = iframeRef.current;
    if (!iframe?.contentWindow) return;
    if (t === "youtube") {
      const msg = JSON.stringify({ event: "command", func: inView ? "playVideo" : "pauseVideo", args: "" });
      iframe.contentWindow.postMessage(msg, "https://www.youtube-nocookie.com");
      iframe.contentWindow.postMessage(msg, "https://www.youtube.com");
    } else if (t === "vimeo") {
      iframe.contentWindow.postMessage(
        JSON.stringify({ method: inView ? "play" : "pause" }),
        "https://player.vimeo.com",
      );
    } else if (t === "gumlet") {
      iframe.contentWindow.postMessage(
        JSON.stringify({ type: inView ? "play" : "pause" }),
        "https://play.gumlet.io",
      );
    }
  }, [inView, hasMounted, iframeLoaded, src]);

  useImperativeHandle(
    ref,
    () => (videoRef.current ?? iframeRef.current) as HTMLVideoElement | HTMLIFrameElement,
    [],
  );

  useEffect(() => {
    if (!withAudio || !src || !inView) return;
    const release = registerActiveVideo();
    return release;
  }, [withAudio, src, inView, registerActiveVideo]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (inView) {
      v.muted = withAudio ? muted : true;
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [inView, withAudio, muted]);

  useEffect(() => {
    if (!withAudio || !src) return;
    const type = getVideoType(src);
    const iframe = iframeRef.current;
    if (!iframe?.contentWindow) return;
    if (type === "youtube") {
      const muteMsg = JSON.stringify({ event: "command", func: muted ? "mute" : "unMute", args: "" });
      iframe.contentWindow.postMessage(muteMsg, "https://www.youtube-nocookie.com");
      iframe.contentWindow.postMessage(muteMsg, "https://www.youtube.com");
    } else if (type === "vimeo") {
      iframe.contentWindow.postMessage(
        JSON.stringify({ method: "setVolume", value: muted ? 0 : 1 }),
        "https://player.vimeo.com",
      );
    } else if (type === "gumlet") {
      iframe.contentWindow.postMessage(
        JSON.stringify({ type: muted ? "mute" : "unmute" }),
        "https://play.gumlet.io",
      );
    }
  }, [withAudio, muted, src, hasMounted]);

  if (!src) return null;

  const type = getVideoType(src);
  const isIframe = type === "youtube" || type === "vimeo" || type === "gumlet";

  const posterSrc =
    poster ??
    (type === "youtube" ? getYoutubeThumbnail(src) :
     type === "vimeo"   ? getVimeoThumbnail(src)   :
     type === "gumlet"  ? getGumletThumbnail(src)  : null);

  if (isIframe) {
    const shouldMount = hasMounted || inView;
    let iframeOpts = { autoplay: true, muted: true, loop: true, controls: false as boolean | undefined };
    if (withAudio && type === "youtube") iframeOpts = { ...iframeOpts, controls: true };
    const iframe = buildIframeSrc(src, type, iframeOpts);
    let embedSrc = iframe?.src ?? "";
    if (type === "youtube" && !embedSrc.includes("enablejsapi=1")) {
      embedSrc += "&enablejsapi=1";
    }
    if (!embedSrc) return null;
    return (
      <div
        ref={holderRef}
        className="absolute inset-0 overflow-hidden pointer-events-none"
        style={style}
      >
        {/* ── Permanent black base layer ─────────────────────────────────────────
            Root cause of the white flash: the iframe *element* can have background:#000
            but the *document inside it* (YouTube/Vimeo/Gumlet player HTML) starts
            with a white background until the player JS initialises and overrides it.
            This div sits below the poster and above nothing — it ensures there is
            always an opaque black surface visible regardless of whether the poster
            thumbnail has loaded or the iframe player has initialised yet.
            It stays fully opaque until the iframe fires its onLoad event, then fades
            out at the same pace as the poster image (600ms). ── */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: "#000",
            opacity: (inView && videoVisible) ? 0 : 1,
            transition: "opacity 900ms ease",
            zIndex: 1,
          }}
        />

        {/* Poster thumbnail — shown while iframe loads, fades out on videoVisible */}
        {posterSrc && (
          <img
            src={posterSrc}
            alt=""
            aria-hidden
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
            className="absolute inset-0 w-full h-full object-cover"
            style={{
              opacity: (inView && videoVisible) ? 0 : 1,
              transition: "opacity 900ms ease",
              zIndex: 2,
            }}
            loading="lazy"
            decoding="async"
          />
        )}

        {shouldMount && !isMobile && (
          <iframe
            ref={iframeRef}
            src={embedSrc}
            allow={iframe?.allow}
            referrerPolicy={iframe?.referrerPolicy}
            onLoad={() => setIframeLoaded(true)}
            style={contained
              ? { position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: "none", pointerEvents: "none", background: "#000", colorScheme: "dark" as const, zIndex: 0 }
              : type === "gumlet"
                ? { position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "max(100%, 177.78vh)", height: "max(100%, 56.25vw)", border: "none", pointerEvents: "none", background: "#000", colorScheme: "dark" as const, zIndex: 0 }
                : { ...IFRAME_COVER_STYLE, zIndex: 0 }}
          />
        )}
      </div>
    );
  }

  const shouldRenderVideo = hasMounted || inView;
  return (
    <div
      ref={holderRef}
      className="absolute inset-0 overflow-hidden"
      style={style}
    >
      {poster && (
        <img
          src={poster}
          alt=""
          aria-hidden
          className="absolute inset-0 w-full h-full object-cover"
          style={{ opacity: (shouldRenderVideo && !isMobile) ? 0 : 1, transition: "opacity 600ms ease" }}
          loading="lazy"
          decoding="async"
        />
      )}
      {shouldRenderVideo && !isMobile && (
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          preload={inView ? "auto" : "metadata"}
          poster={poster || undefined}
          className={className}
          src={src}
          onCanPlay={(e) => { const v = e.currentTarget; v.muted = withAudio ? muted : true; v.play().catch(() => {}); }}
          onError={onError ?? ((e) => { e.currentTarget.style.display = "none"; })}
        />
      )}
    </div>
  );
});

/**
 * VideoPlayer — interactive player that respects the global mute context.
 * Uses postMessage for YouTube/Vimeo iframes (no remount needed).
 * Uses videoRef.muted directly for MP4.
 */
interface VideoPlayerProps {
  src: string | null | undefined;
  poster?: string | null;
  className?: string;
  style?: React.CSSProperties;
}

export function VideoPlayer({ src, poster, className = "absolute inset-0 w-full h-full object-cover", style }: VideoPlayerProps) {
  const { registerActiveVideo } = useMute();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [holderRef, inView] = useInViewport<HTMLDivElement>("400px");
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => {
    if (inView && !hasMounted) setHasMounted(true);
  }, [inView, hasMounted]);

  useEffect(() => {
    if (!src || !inView) return;
    const release = registerActiveVideo();
    return release;
  }, [src, inView, registerActiveVideo]);

  if (!src) return null;
  const type = getVideoType(src);
  const shouldMount = hasMounted || inView;
  const isIframe = type === "youtube" || type === "vimeo" || type === "gumlet";
  const posterSrc =
    poster ??
    (type === "youtube" ? getYoutubeThumbnail(src) :
     type === "vimeo"   ? getVimeoThumbnail(src)   :
     type === "gumlet"  ? getGumletThumbnail(src)  : null);

  if (isIframe) {
    const iframe = buildIframeSrc(src, type, { autoplay: true, muted: true, controls: true });
    const embedSrc = type === "youtube" ? (iframe?.src ?? "") + "&enablejsapi=1" : (iframe?.src ?? "");
    if (!embedSrc) return null;
    return (
      <div ref={holderRef} className="absolute inset-0 overflow-hidden" style={style}>
        {posterSrc && (
          <img
            src={posterSrc}
            alt=""
            aria-hidden
            className="absolute inset-0 w-full h-full object-cover"
            style={{ opacity: shouldMount ? 0 : 1, transition: "opacity 600ms ease" }}
            loading="lazy"
            decoding="async"
          />
        )}
        {shouldMount && (
          <iframe
            ref={iframeRef}
            src={embedSrc}
            className={className}
            style={{ border: "none", position: "absolute", inset: 0, width: "100%", height: "100%", background: "#000", colorScheme: "dark" }}
            allow={iframe?.allow}
            referrerPolicy={iframe?.referrerPolicy}
            allowFullScreen
          />
        )}
      </div>
    );
  }

  return (
    <div ref={holderRef} className="absolute inset-0" style={style}>
      {poster && (
        <img
          src={poster}
          alt=""
          aria-hidden
          className="absolute inset-0 w-full h-full object-cover"
          style={{ opacity: shouldMount ? 0 : 1, transition: "opacity 600ms ease" }}
          loading="lazy"
          decoding="async"
        />
      )}
      {shouldMount && (
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          controls
          preload={inView ? "auto" : "metadata"}
          poster={poster || undefined}
          className={className}
          src={src}
          onError={(e) => { e.currentTarget.style.display = "none"; }}
        />
      )}
    </div>
  );
}
