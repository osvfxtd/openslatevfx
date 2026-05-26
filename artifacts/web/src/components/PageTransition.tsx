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

  useEffect(() => {
    locationRef.current = location;
  }, [location]);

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
        /* Remove pointer-events after fade completes */
        fadeTimerRef.current = setTimeout(() => {
          if (overlayRef.current) overlayRef.current.style.pointerEvents = "none";
        }, 200);
      });
    });
  }, []);

  /* When location actually changes: scroll to top and fade the overlay out */
  useEffect(() => {
    if (location !== prevLocation.current) {
      prevLocation.current = location;
      window.scrollTo(0, 0);
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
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
