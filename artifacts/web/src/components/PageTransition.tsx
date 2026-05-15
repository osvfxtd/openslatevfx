import { createContext, useContext, useCallback } from "react";
import { useLocation } from "wouter";
import { useEffect, useRef } from "react";

// Page transition overlay removed — GSAP black-screen animations added
// ~500ms of perceived latency on every navigation. Navigation is now instant.
// Scroll-to-top on route change is preserved via native window.scrollTo.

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

  useEffect(() => {
    if (location !== prevLocation.current) {
      prevLocation.current = location;
      window.scrollTo(0, 0);
    }
  }, [location]);

  const navigateTo = useCallback(
    (href: string) => {
      navigate(href);
    },
    [navigate]
  );

  return (
    <PageTransitionContext.Provider value={{ navigateTo }}>
      {children}
    </PageTransitionContext.Provider>
  );
}
