import { createContext, useContext } from "react";
import type Lenis from "lenis";

// Lenis smooth-scroll removed — native browser scrolling is faster and
// doesn't intercept compositor-driven scroll, eliminating JS-thread jank.
// The context type is kept as Lenis | null so existing useLenis() call sites
// compile cleanly; the value is always null so their guard branches run.

const LenisContext = createContext<Lenis | null>(null);

export function useLenis() {
  return useContext(LenisContext);
}

export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  return (
    <LenisContext.Provider value={null}>
      {children}
    </LenisContext.Provider>
  );
}
