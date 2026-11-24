import { useRef, useCallback, useState } from "react";

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  intensity?: number;
  shine?: boolean;
  shineColor?: string;
}

export function TiltCard({
  children,
  className = "",
  intensity = 10,
  shine = true,
  shineColor = "rgba(255,255,255,0.10)",
}: TiltCardProps) {
  // Promote the card to its own compositor layer only on devices that can
  // actually hover. On touch-only phones a permanent `will-change: transform`
  // on every card (dozens on Home/Work) just burns GPU memory; the browser
  // still promotes the layer automatically for the duration of a transition.
  const [canHover] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(hover: hover)").matches
      : true,
  );
  const wrapRef = useRef<HTMLDivElement>(null);
  const shineRef = useRef<HTMLDivElement>(null);

  const rafRef = useRef<number>(0);
  const pendingRef = useRef<React.MouseEvent<HTMLDivElement> | null>(null);

  const onMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      pendingRef.current = e;
      if (rafRef.current) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0;
        const ev = pendingRef.current;
        pendingRef.current = null;
        if (!ev) return;
        const el = wrapRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const dx = (ev.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        const dy = (ev.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);

        el.style.transform = `perspective(900px) rotateY(${dx * intensity}deg) rotateX(${-dy * (intensity * 0.65)}deg) scale(1.025)`;

        if (shine && shineRef.current) {
          const px = ((ev.clientX - rect.left) / rect.width) * 100;
          const py = ((ev.clientY - rect.top) / rect.height) * 100;
          shineRef.current.style.opacity = "1";
          shineRef.current.style.background = `radial-gradient(circle at ${px}% ${py}%, ${shineColor} 0%, transparent 65%)`;
        }
      });
    },
    [intensity, shine, shineColor]
  );

  const onLeave = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    pendingRef.current = null;
    const el = wrapRef.current;
    if (el) {
      el.style.transform = "perspective(900px) rotateY(0deg) rotateX(0deg) scale(1)";
    }
    if (shine && shineRef.current) {
      shineRef.current.style.opacity = "0";
    }
  }, [shine]);

  const onEnter = useCallback(() => {
    const el = wrapRef.current;
    if (el) {
      el.style.transform = "perspective(900px) scale(1.025)";
    }
  }, []);

  const onEnterLeave = useCallback(() => {
    const el = wrapRef.current;
    if (el) {
      el.style.transform = "perspective(900px) scale(1)";
    }
  }, []);

  return (
    <div
      ref={wrapRef}
      className={`relative ${className}`}
      style={{
        transformStyle: "flat",
        transition: "transform 260ms cubic-bezier(0.16, 1, 0.3, 1)",
        willChange: canHover ? "transform" : undefined,
        // `will-change: transform` also made the card its own stacking context
        // (isolating the z-20 shine overlay and its mix-blend-mode). Keep that
        // on touch devices without paying for a permanent GPU layer.
        isolation: canHover ? undefined : "isolate",
      }}
      onMouseMove={onMove}
      onMouseLeave={() => { onLeave(); onEnterLeave(); }}
      onMouseEnter={onEnter}
    >
      {children}
      {shine && (
        <div
          ref={shineRef}
          className="absolute inset-0 pointer-events-none opacity-0 z-20 rounded-[inherit]"
          style={{ mixBlendMode: "screen", transition: "opacity 240ms ease" }}
        />
      )}
    </div>
  );
}
