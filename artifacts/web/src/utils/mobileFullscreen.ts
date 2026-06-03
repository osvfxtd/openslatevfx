import {
  getVideoType,
  getYouTubeEmbedUrl,
  getVimeoEmbedUrl,
  getGumletEmbedUrl,
} from "@/components/VideoEmbed";

/**
 * Opens a video in a true fullscreen player on mobile.
 * - Android Chrome: requests native browser fullscreen (like a game)
 * - iOS Safari: covers 100dvh/100dvw with body scroll locked (iOS blocks
 *   fullscreen API on non-video elements, this is the best available UX)
 * requestFullscreen MUST be called synchronously inside a user-gesture handler.
 */
export function openMobileLandscapeVideo(url: string): void {
  const type = getVideoType(url);
  let embedUrl = "";

  if (type === "gumlet") {
    embedUrl = getGumletEmbedUrl(url, { autoplay: true, muted: false });
  } else if (type === "youtube") {
    const base = getYouTubeEmbedUrl(url, { autoplay: true, controls: true, muted: false }) ?? "";
    embedUrl = base.includes("enablejsapi=1") ? base : base + "&enablejsapi=1";
  } else if (type === "vimeo") {
    embedUrl = getVimeoEmbedUrl(url, { autoplay: true, controls: true, muted: false }) ?? "";
  } else {
    embedUrl = url;
  }

  if (!embedUrl) return;

  /* Lock body scroll — save scroll position BEFORE setting position:fixed
     because iOS Safari loses scrollY the moment we apply position:fixed */
  const prevOverflow = document.body.style.overflow;
  const prevPosition = document.body.style.position;
  const prevScrollY  = window.scrollY;
  document.body.style.overflow = "hidden";
  document.body.style.position = "fixed";
  document.body.style.width = "100%";

  const overlay = document.createElement("div");
  overlay.style.cssText = [
    "position:fixed",
    "inset:0",
    "z-index:2147483647",
    "background:#000",
    "display:flex",
    "align-items:center",
    "justify-content:center",
    /* cover iOS safe areas */
    "padding:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0)",
  ].join(";");

  const iframe = document.createElement("iframe");
  iframe.src = embedUrl;
  iframe.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:none;display:block;";
  iframe.setAttribute(
    "allow",
    "accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
  );
  iframe.allowFullscreen = true;

  /* Close button — large tap target for mobile */
  const closeBtn = document.createElement("button");
  closeBtn.setAttribute("aria-label", "Close");
  closeBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg"><line x1="1" y1="1" x2="17" y2="17" stroke="white" stroke-width="2" stroke-linecap="round"/><line x1="17" y1="1" x2="1" y2="17" stroke="white" stroke-width="2" stroke-linecap="round"/></svg>`;
  closeBtn.style.cssText = [
    "position:absolute",
    "top:max(16px,env(safe-area-inset-top,16px))",
    "right:max(16px,env(safe-area-inset-right,16px))",
    "z-index:10",
    "background:rgba(0,0,0,0.72)",
    "border:1px solid rgba(255,255,255,0.25)",
    "border-radius:50%",
    "width:48px",
    "height:48px",
    "display:flex",
    "align-items:center",
    "justify-content:center",
    "cursor:pointer",
    "touch-action:manipulation",
    "-webkit-tap-highlight-color:transparent",
  ].join(";");

  const cleanup = () => {
    try { (screen.orientation as any)?.unlock?.(); } catch {}
    document.removeEventListener("fullscreenchange", onFsChange);
    document.removeEventListener("webkitfullscreenchange", onFsChange);
    document.body.style.overflow = prevOverflow;
    document.body.style.position = prevPosition;
    document.body.style.width = "";
    /* Restore the scroll position that was lost when position:fixed was set */
    window.scrollTo(0, prevScrollY);
    overlay.remove();
  };

  const onFsChange = () => {
    if (!document.fullscreenElement && !(document as any).webkitFullscreenElement) cleanup();
  };

  closeBtn.onclick = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else if ((document as any).webkitFullscreenElement) {
      (document as any).webkitExitFullscreen?.();
    }
    cleanup();
  };

  overlay.appendChild(iframe);
  overlay.appendChild(closeBtn);
  document.body.appendChild(overlay);
  document.addEventListener("fullscreenchange", onFsChange);
  document.addEventListener("webkitfullscreenchange", onFsChange);

  /* Request native fullscreen — works on Android Chrome.
     iOS Safari silently rejects this for divs (only <video> is allowed),
     but the overlay already covers 100dvh so it's effectively fullscreen. */
  const reqFs: (() => Promise<void>) | undefined =
    overlay.requestFullscreen?.bind(overlay) ??
    (overlay as any).webkitRequestFullscreen?.bind(overlay);

  if (reqFs) {
    reqFs()
      .then(() => {
        try { (screen.orientation as any)?.lock?.("landscape").catch(() => {}); } catch {}
      })
      .catch(() => {
        /* Fullscreen blocked (iOS) — overlay is already full-screen visually */
      });
  } else {
    try { (screen.orientation as any)?.lock?.("landscape").catch(() => {}); } catch {}
  }
}
