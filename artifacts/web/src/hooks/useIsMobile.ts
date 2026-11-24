import { useEffect, useState } from "react";

/**
 * Shared "is this a phone-sized viewport?" hook.
 *
 * Mirrors the Tailwind `md` breakpoint (< 768px) that the whole site already
 * uses for its `hidden md:block` / `md:hidden` splits, so JS-side decisions
 * stay in lock-step with the CSS layout.
 *
 * Why this exists: several components used to render BOTH the desktop and the
 * mobile media tree and let CSS `display:none` hide one of them. Hidden
 * <iframe>/<video> elements still download and start playing, so phones were
 * paying for desktop-only hero players (and desktops for phone-only ones).
 * Rendering only the branch that is actually visible costs nothing visually
 * and removes that duplicate network/CPU work.
 */
// Exact complement of Tailwind's `md:` (min-width: 768px). A `max-width: 767px`
// query leaves a gap at fractional widths (e.g. 767.5px under browser zoom)
// where CSS shows the mobile layout but this hook would report "not mobile".
const MOBILE_QUERY = "not all and (min-width: 768px)";

export function getIsMobileNow(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia(MOBILE_QUERY).matches;
  }
  return (document.documentElement.clientWidth || window.innerWidth) < 768;
}

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(getIsMobileNow);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(MOBILE_QUERY);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    // Sync once in case the viewport changed between render and effect.
    setIsMobile(mq.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  return isMobile;
}
