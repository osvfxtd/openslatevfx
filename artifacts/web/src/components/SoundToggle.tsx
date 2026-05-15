import { Volume2, VolumeX } from "lucide-react";
import { useState } from "react";
import { useMute } from "@/context/MuteContext";

export function SoundToggle() {
  const { muted, toggleMute, activeVideoCount } = useMute();
  const [hovered, setHovered] = useState(false);
  const visible = activeVideoCount > 0;
  const action = muted ? "UNMUTE VIDEO" : "MUTE VIDEO";

  return (
    <button
      onClick={toggleMute}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      aria-label={muted ? "Unmute video sound" : "Mute video sound"}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      style={{
        position: "fixed",
        bottom: 28,
        right: 28,
        zIndex: 500,
        width: 52,
        height: 52,
        borderRadius: "50%",
        border: `1px solid ${!muted ? "rgba(180,200,255,0.55)" : "rgba(255,255,255,0.25)"}`,
        background: !muted ? "rgba(20,22,32,0.92)" : "rgba(8,10,18,0.92)",
        backdropFilter: "blur(10px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: visible ? "pointer" : "default",
        transition:
          "opacity 0.45s cubic-bezier(0.16,1,0.3,1), transform 0.45s cubic-bezier(0.16,1,0.3,1), background 0.4s, border-color 0.4s, box-shadow 0.4s",
        boxShadow: !muted
          ? "0 6px 24px rgba(0,0,0,0.55), 0 0 22px rgba(180,200,255,0.18)"
          : "0 6px 20px rgba(0,0,0,0.55)",
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0) scale(1)" : "translateY(8px) scale(0.9)",
        pointerEvents: visible ? "auto" : "none",
      }}
    >
      {!muted ? (
        <Volume2 size={18} color="rgba(255,255,255,0.95)" />
      ) : (
        <VolumeX size={18} color="rgba(255,255,255,0.7)" />
      )}
      {!muted && (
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
        {action}
      </span>
    </button>
  );
}
