import { createContext, useContext, useCallback, startTransition, useState, useEffect, useRef } from "react";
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

  // overlayActive raises a black cover during the handoff window to prevent
  // any white compositor frame from being visible between the old page
  // unmounting and the new page / PageLoader mounting.
  const [overlayActive, setOverlayActive] = useState(false);
  const overlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep locationRef always in sync without putting location in navigateTo deps
  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(() => {
    if (location !== prevLocation.current) {
      prevLocation.current = location;
      window.scrollTo(0, 0);
      // Route committed — clear any safety timer, then fade the overlay out
      // after two rAF cycles so React has time to paint the new dark frame.
      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setOverlayActive(false);
        });
      });
    }
  }, [location]);

  useEffect(() => {
    return () => {
      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
    };
  }, []);

  const navigateTo = useCallback(
    (href: string) => {
      // Skip if already on that page — prevents sticking the overlay
      if (href === locationRef.current) return;
      // Raise the black cover immediately so the user never sees white
      setOverlayActive(true);
      // Safety fallback: if route change doesn't happen (e.g. no-match),
      // clear the overlay after 600 ms
      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
      overlayTimerRef.current = setTimeout(() => setOverlayActive(false), 600);
      // startTransition keeps the current page visible while the new lazy
      // chunk downloads instead of immediately tearing down the old page.
      startTransition(() => {
        navigate(href);
      });
    },
    [navigate],
  );

  return (
    <PageTransitionContext.Provider value={{ navigateTo }}>
      {/* Black overlay — prevents white flash during route handoff */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 99998,
          background: "#000",
          pointerEvents: "none",
          opacity: overlayActive ? 1 : 0,
          transition: overlayActive ? "none" : "opacity 180ms ease-out",
          willChange: "opacity",
        }}
      />
      {children}
    </PageTransitionContext.Provider>
  );
}
