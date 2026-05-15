import { useEffect, useRef, useState } from "react";

interface TextRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
  stagger?: number;
  start?: string;
  once?: boolean;
}

/**
 * Wraps each word in an overflow:hidden mask and reveals them
 * upward from behind the mask as the element scrolls into view.
 * Works at the line level — wrap each heading line separately.
 */
export function TextReveal({
  children,
  className = "",
  delay = 0,
  duration = 0.95,
  stagger = 0.07,
  start = "top 92%",
  once = true,
}: TextRevealProps) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (window.innerWidth < 768 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setVisible(false);
        }
      },
      { rootMargin: start.includes("92%") ? "0px 0px -8% 0px" : "0px 0px -15% 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [once, start]);

  if (typeof children !== "string") {
    return (
      <span
        ref={containerRef}
        className={className}
        style={{ display: "block", overflow: "hidden" }}
      >
        <span className="tr-word" style={{ display: "block", transform: visible ? "translateY(0)" : "translateY(105%)", transition: `transform ${duration}s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s` }}>
          {children}
        </span>
      </span>
    );
  }

  const words = children.split(" ");

  return (
    <span
      ref={containerRef}
      className={className}
      style={{ display: "inline", perspective: 600 }}
    >
      {words.map((word, i) => (
        <span
          key={i}
          style={{
            display: "inline-block",
            overflow: "hidden",
            verticalAlign: "bottom",
            lineHeight: "1.1",
          }}
        >
          <span
            className="tr-word"
            style={{
              display: "inline-block",
              transform: visible ? "translateY(0)" : "translateY(105%)",
              transition: `transform ${duration}s cubic-bezier(0.16, 1, 0.3, 1) ${delay + i * stagger}s`,
            }}
          >
            {word}
          </span>
          {i < words.length - 1 && (
            <span style={{ display: "inline-block" }}>&nbsp;</span>
          )}
        </span>
      ))}
    </span>
  );
}

/**
 * Reveals a full line as a single block sliding up from behind its mask.
 * Use this for short decorative labels, subheadings, or mixed-JSX lines.
 */
export function RevealLine({
  children,
  className = "",
  delay = 0,
  duration = 1.0,
  start = "top 92%",
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
  start?: string;
}) {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (window.innerWidth < 768 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: start.includes("92%") ? "0px 0px -8% 0px" : "0px 0px -15% 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [start]);

  return (
    <span
      ref={wrapRef}
      style={{ display: "block", overflow: "hidden" }}
    >
      <span
        ref={innerRef}
        className={className}
        style={{
          display: "block",
          transform: visible ? "translateY(0)" : "translateY(105%)",
          transition: `transform ${duration}s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s`,
        }}
      >
        {children}
      </span>
    </span>
  );
}
