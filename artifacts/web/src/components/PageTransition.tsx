import { createContext, useContext, useCallback, startTransition, useEffect, useRef } from "react";
import { useLocation } from "wouter";

interface PageTransitionContextType {
  navigateTo: (href: string) => void;
}

const PageTransitionContext = createContext<PageTransitionContextType>({
  navigateTo: () => {},
});

export function usePageTransition() {
  return useContext(PageTransitionContext);
}

export function PageTransitionProvider({ children }: { children: React.ReactNode }) {
  const [location, navigate] = useLocation();
  const prevLocation = useRef(location);
  const locationRef = useRef(location);
  const overlayRef = useRef<HTMLDivElement>(null);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* Track whether the current navigation came from back/forward (popstate)
     vs a programmatic push so we know whether to scroll-to-top or restore. */
  const isPopRef = useRef(false);

  /* Per-route scroll positions — persisted in sessionStorage so they survive
     Safari iOS bfcache restores and soft reloads. */
  const getScrollMap = (): Record<string, number> => {
    try {
      return JSON.parse(sessionStorage.getItem("__os_scroll") || "{}");
    } catch {
      return {};
    }
  };
  const saveScrollPos = (path: string, y: number) => {
    try {
      const map = getScrollMap();
      map[path] = y;
      sessionStorage.setItem("__os_scroll", JSON.stringify(map));
    } catch { /* sessionStorage blocked (private mode edge-case) */ }
  };
  const getSavedScroll = (path: string): number => {
    return getScrollMap()[path] ?? 0;
  };

  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  /* Listen for browser back/forward — fires before wouter updates location */
  useEffect(() => {
    const handlePop = () => { isPopRef.current = true; };
    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  }, []);

  /* Safari iOS bfcache: when the page is restored from cache (persisted=true)
     re-apply the saved scroll position because the browser may reset it. */
  useEffect(() => {
    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        const y = getSavedScroll(window.location.pathname);
        window.scrollTo(0, y);
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  /* Show the overlay synchronously via direct DOM write — bypasses React
     batching so the overlay is visually black before ANY route teardown. */
  const showOverlay = useCallback(() => {
    const el = overlayRef.current;
    if (!el) return;
    if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    el.style.transition = "none";
    el.style.opacity = "1";
    el.style.pointerEvents = "auto";
  }, []);

  /* Fade the overlay out after two rAF cycles (gives React time to paint
     the new dark page before we expose it). */
  const hideOverlay = useCallback(() => {
    const el = overlayRef.current;
    if (!el) return;
    if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!overlayRef.current) return;
        overlayRef.current.style.transition = "opacity 200ms ease-out";
        overlayRef.current.style.opacity = "0";
        fadeTimerRef.current = setTimeout(() => {
          if (overlayRef.current) overlayRef.current.style.pointerEvents = "none";
        }, 200);
      });
    });
  }, []);

  /* When location actually changes: scroll to top for forward nav,
     restore saved position for back/forward, then fade the overlay out. */
  useEffect(() => {
    if (location !== prevLocation.current) {
      prevLocation.current = location;
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);

      if (isPopRef.current) {
        /* Back / forward — restore where the user was on that page */
        isPopRef.current = false;
        const y = getSavedScroll(location);
        /* Use rAF to let React paint the restored page before scrolling */
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            window.scrollTo({ top: y, behavior: "instant" });
          });
        });
      } else {
        /* Normal forward navigation — start at the top */
        window.scrollTo(0, 0);
      }

      hideOverlay();
    }
  }, [location, hideOverlay]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
    };
  }, []);

  const navigateTo = useCallback(
    (href: string) => {
      if (href === locationRef.current) return;

      /* Save current scroll position before leaving this page */
      saveScrollPos(locationRef.current, window.scrollY);

      /* Synchronous DOM write — overlay is black before React renders anything */
      showOverlay();

      /* Safety: if route never changes (no-match), remove overlay after 600ms */
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = setTimeout(hideOverlay, 600);

      startTransition(() => {
        navigate(href);
      });
    },
    [navigate, showOverlay, hideOverlay],
  );

  return (
    <PageTransitionContext.Provider value={{ navigateTo }}>
      {/* Black overlay — always in DOM, opacity controlled via direct DOM writes */}
      <div
        ref={overlayRef}
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 99998,
          background: "#000",
          pointerEvents: "none",
          opacity: 0,
          willChange: "opacity",
        }}
      />
      {children}
    </PageTransitionContext.Provider>
  );
}
