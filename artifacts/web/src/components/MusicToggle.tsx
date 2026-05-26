import { Music, Music2 } from "lucide-react";
import { useState, useEffect } from "react";
import { useMute } from "@/context/MuteContext";

export function MusicToggle() {
  const { musicMuted, toggleMusic, activeVideoCount } = useMute();
  const [hovered, setHovered] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const ducked = activeVideoCount > 0 && !musicMuted;

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check, { passive: true });
    return () => window.removeEventListener("resize", check);
  }, []);
  const on = !musicMuted;
  const action = musicMuted ? "PLAY MUSIC" : "MUTE MUSIC";

  return (
    <button
      onClick={toggleMusic}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      aria-label={musicMuted ? "Play background music" : "Mute background music"}
      aria-pressed={on}
      style={{
        position: "fixed",
        bottom: isMobile ? 80 : 28,
        right: isMobile ? 16 : 28,
        zIndex: 500,
        width: 52,
        height: 52,
        borderRadius: "50%",
        border: `1px solid ${on ? "rgba(180,200,255,0.55)" : "rgba(255,255,255,0.25)"}`,
        background: on ? "rgba(20,22,32,0.92)" : "rgba(8,10,18,0.92)",
        backdropFilter: "blur(10px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        transition:
          "bottom 0.45s cubic-bezier(0.16,1,0.3,1), background 0.4s, border-color 0.4s, box-shadow 0.4s, opacity 0.4s",
        boxShadow:
          on && !ducked
            ? "0 6px 24px rgba(0,0,0,0.55), 0 0 22px rgba(180,200,255,0.18)"
            : "0 6px 20px rgba(0,0,0,0.55)",
        opacity: ducked ? 0.6 : 1,
      }}
    >
      {on ? (
        <Music size={18} color="rgba(255,255,255,0.95)" />
      ) : (
        <Music2 size={18} color="rgba(255,255,255,0.7)" />
      )}
      {on && !ducked && (
        <span
          style={{
            position: "absolute",
            inset: -3,
            borderRadius: "50%",
            border: "1px solid rgba(180,200,255,0.30)",
            animation: "breathe 2s ease-in-out infinite",
            pointerEvents: "none",
          }}
        />
      )}
      <span
        style={{
          position: "absolute",
          right: "calc(100% + 12px)",
          top: "50%",
          transform: hovered ? "translate(0, -50%)" : "translate(8px, -50%)",
          opacity: hovered ? 1 : 0,
          padding: "8px 14px",
          borderRadius: 8,
          background: "rgba(8,10,18,0.96)",
          border: "1px solid rgba(180,200,255,0.35)",
          color: "rgba(255,255,255,0.95)",
          fontFamily: "'Oswald', sans-serif",
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: "0.2em",
          whiteSpace: "nowrap",
          pointerEvents: "none",
          transition: "all 0.25s cubic-bezier(0.16,1,0.3,1)",
          boxShadow: "0 6px 20px rgba(0,0,0,0.5)",
        }}
      >
        {ducked ? "PAUSED FOR VIDEO" : action}
      </span>
    </button>
  );
}
