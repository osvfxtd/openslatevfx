import { useRef, RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger);

/**
 * Applies a parallax scroll effect to an element.
 * Disabled on mobile (< 768px) to prevent layout issues.
 * @param speed   0 = static, 1 = moves with scroll, 0.4 = moves at 40% of scroll speed
 * @param axis    "y" (default) or "x"
 * Returns a ref to attach to the target element.
 */
export function useParallax<T extends HTMLElement = HTMLElement>(
  speed = 0.4,
  axis: "x" | "y" = "y"
): RefObject<T | null> {
  const ref = useRef<T>(null);

  useGSAP(() => {
    const el = ref.current;
    if (!el) return;

    if ((document.documentElement.clientWidth || window.innerWidth) < 768) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const distance = 80 * speed;

    gsap.fromTo(
      el,
      { [axis]: 0 },
      {
        [axis]: -distance,
        ease: "none",
        scrollTrigger: {
          trigger: el,
          start: "top bottom",
          end: "bottom top",
          scrub: true,
        },
      }
    );
  });

  return ref;
}
