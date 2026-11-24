// Lightweight CSS-only page loader — no RAF loop, no JS timers.
// Used as the Suspense fallback while lazy page chunks download.
export function PageLoader() {
  return (
    <>
    {/* Invisible in-flow spacer (the overlay below covers the screen). The
        overlay is position:fixed and takes no space, so without this <main>
        collapsed to zero height while a page chunk loaded, the footer moved
        up under the overlay and was then shoved down when the page arrived —
        a large layout shift (CLS ≈ 0.9) on every first load. Reserving one
        screen keeps the footer below the fold the whole time. */}
    <div aria-hidden="true" style={{ minHeight: "100vh" }} />
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "#050505",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        // Force GPU compositor layer — prevents a white flash when this
        // element is mounted as a Suspense fallback during route navigation.
        transform: "translateZ(0)",
        backfaceVisibility: "hidden",
        WebkitBackfaceVisibility: "hidden",
        willChange: "opacity",
      }}
    >
      <div
        style={{
          width: "min(280px, 55vw)",
          height: 1,
          background: "rgba(255,255,255,0.08)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: "40%",
            height: "100%",
            background: "rgba(255,255,255,0.75)",
            animation: "page-loader-slide 1.1s ease-in-out infinite",
          }}
        />
      </div>
      <style>{`
        @keyframes page-loader-slide {
          0%   { transform: translateX(-100%); }
          50%  { transform: translateX(250%); }
          100% { transform: translateX(250%); }
        }
      `}</style>
    </div>
    </>
  );
}
