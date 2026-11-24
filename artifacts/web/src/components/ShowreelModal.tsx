import { useRef, useEffect, useState, useCallback } from "react";
import { X, Volume2, VolumeX } from "lucide-react";
import gsap from "gsap";
import {
  getVideoType,
  getYouTubeEmbedUrl,
  getVimeoEmbedUrl,
  getGumletEmbedUrl,
} from "@/components/VideoEmbed";
import { useMute } from "@/context/MuteContext";

interface ShowreelModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoSrc?: string;
}

export function ShowreelModal({
  isOpen,
  onClose,
  videoSrc,
}: ShowreelModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const releaseRef = useRef<(() => void) | null>(null);
  const animTlRef = useRef<gsap.core.Timeline | null>(null);

  const { registerActiveVideo } = useMute();
  const [modalMuted, setModalMuted] = useState(false);
  const [muteHovered, setMuteHovered] = useState(false);

  const videoType = getVideoType(videoSrc);
  const isEmbed = videoType === "youtube" || videoType === "vimeo" || videoType === "gumlet";

  function buildEmbedSrc(src: string): string {
    /* Embed muted so autoplay is guaranteed across all browsers/platforms.
       We immediately send an unmute postMessage once the iframe loads. */
    if (videoType === "youtube") {
      const base = getYouTubeEmbedUrl(src, { autoplay: true, controls: true, muted: true }) ?? "about:blank";
      return base.includes("enablejsapi=1") ? base : base + "&enablejsapi=1";
    }
    if (videoType === "vimeo") {
      return getVimeoEmbedUrl(src, { autoplay: true, controls: true, muted: true }) ?? "about:blank";
    }
    if (videoType === "gumlet") {
      return getGumletEmbedUrl(src, { autoplay: true, muted: true });
    }
    return "about:blank";
  }

  const sendMuteCommand = useCallback(
    (muted: boolean) => {
      const iframe = iframeRef.current;
      if (!iframe?.contentWindow) return;
      if (videoType === "youtube") {
        iframe.contentWindow.postMessage(
          JSON.stringify({ event: "command", func: muted ? "mute" : "unMute", args: "" }),
          "https://www.youtube-nocookie.com",
        );
        iframe.contentWindow.postMessage(
          JSON.stringify({ event: "command", func: muted ? "mute" : "unMute", args: "" }),
          "https://www.youtube.com",
        );
      } else if (videoType === "vimeo") {
        iframe.contentWindow.postMessage(
          JSON.stringify({ method: "setVolume", value: muted ? 0 : 1 }),
          "https://player.vimeo.com",
        );
      } else if (videoType === "gumlet") {
        iframe.contentWindow.postMessage(
          JSON.stringify({ type: muted ? "mute" : "unmute" }),
          "https://play.gumlet.io",
        );
      }
    },
    [videoType],
  );

  /* Register active video when open → background music pauses */
  useEffect(() => {
    if (isOpen) {
      setModalMuted(false);
      releaseRef.current = registerActiveVideo();
    } else {
      releaseRef.current?.();
      releaseRef.current = null;
    }
    return () => {
      releaseRef.current?.();
      releaseRef.current = null;
    };
  }, [isOpen, registerActiveVideo]);

  /* Apply mute state to iframe or native video */
  useEffect(() => {
    if (!isOpen) return;
    if (isEmbed) {
      sendMuteCommand(modalMuted);
    } else if (videoRef.current) {
      videoRef.current.muted = modalMuted;
    }
  }, [modalMuted, isOpen, isEmbed, sendMuteCommand]);

  /* GSAP open/close animation */
  useEffect(() => {
    const overlay = overlayRef.current;
    const content = contentRef.current;
    const close = closeRef.current;
    if (!overlay || !content) return;

    /* Kill any in-progress animation before starting a new one */
    animTlRef.current?.kill();

    if (isOpen) {
      document.body.style.overflow = "hidden";

      if (isEmbed && iframeRef.current) {
        iframeRef.current.src = buildEmbedSrc(videoSrc!);
      }

      gsap.set(overlay, { display: "flex", opacity: 0 });
      gsap.set(content, { scale: 0.85, opacity: 0, rotateX: 8 });
      if (close) gsap.set(close, { opacity: 0, y: -20 });

      animTlRef.current = gsap.timeline();
      animTlRef.current
        .to(overlay, { opacity: 1, duration: 0.4, ease: "power2.out" })
        .to(content, { scale: 1, opacity: 1, rotateX: 0, duration: 0.6, ease: "expo.out" }, 0.1)
        .to(close, { opacity: 1, y: 0, duration: 0.3 }, 0.35);

      if (!isEmbed && videoRef.current) {
        videoRef.current.muted = false;
        videoRef.current.play().catch(() => {
          /* Autoplay with sound blocked — fall back to muted */
          if (videoRef.current) {
            videoRef.current.muted = true;
            setModalMuted(true);
            videoRef.current.play().catch(() => {});
          }
        });
      }
    } else {
      animTlRef.current = gsap.timeline({
        onComplete: () => {
          gsap.set(overlay, { display: "none" });
          document.body.style.overflow = "";
          if (!isEmbed && videoRef.current) videoRef.current.pause();
          if (isEmbed && iframeRef.current) {
            iframeRef.current.src = "about:blank";
          }
        },
      });
      animTlRef.current
        .to(content, { scale: 0.9, opacity: 0, duration: 0.35, ease: "power3.in" })
        .to(overlay, { opacity: 0, duration: 0.3, ease: "power2.in" }, 0.1);
    }

    return () => {
      /* Kill in-flight animation and restore scroll if we unmount mid-open */
      animTlRef.current?.kill();
      animTlRef.current = null;
      document.body.style.overflow = "";
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEmbed, videoSrc]);

  /* Keyboard close */
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const iframeLoadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* Clear the load timer on unmount so it doesn't fire on a stale ref */
  useEffect(() => {
    return () => {
      if (iframeLoadTimerRef.current) clearTimeout(iframeLoadTimerRef.current);
    };
  }, []);

  /* After iframe loads, immediately unmute if modalMuted is false */
  const handleIframeLoad = useCallback(() => {
    if (iframeLoadTimerRef.current) clearTimeout(iframeLoadTimerRef.current);
    iframeLoadTimerRef.current = setTimeout(() => {
      iframeLoadTimerRef.current = null;
      sendMuteCommand(modalMuted);
    }, 400);
  }, [modalMuted, sendMuteCommand]);

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label="Showreel video player"
      onClick={(e) => e.target === overlayRef.current && onClose()}
      style={{
        display: "none",
        position: "fixed",
        inset: 0,
        zIndex: 8000,
        background: "rgba(0, 0, 0, 0.97)",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* Close button */}
      <button
        ref={closeRef}
        onClick={onClose}
        aria-label="Close showreel"
        style={{
          position: "absolute",
          top: 24,
          right: 24,
          zIndex: 10,
          width: 48,
          height: 48,
          borderRadius: "50%",
          border: "1px solid rgba(255,255,255,0.15)",
          background: "rgba(2,4,14,0.92)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          transition: "border-color 0.3s ease, background 0.3s ease",
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLButtonElement).style.borderColor = "rgba(255,255,255,0.50)";
          (e.currentTarget as HTMLButtonElement).style.background = "rgba(255,255,255,0.08)";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLButtonElement).style.borderColor = "rgba(255,255,255,0.15)";
          (e.currentTarget as HTMLButtonElement).style.background = "rgba(0,0,0,0.6)";
        }}
      >
        <X size={18} color="white" />
      </button>

      <div className="scanlines" style={{ zIndex: 5, position: "absolute" }} />

      <div
        ref={contentRef}
        style={{
          width: "min(90vw, 1200px)",
          aspectRatio: "16/9",
          position: "relative",
          borderRadius: 12,
          overflow: "hidden",
          border: "1px solid rgba(255,255,255,0.06)",
          perspective: 1200,
          boxShadow: "0 60px 120px rgba(0,0,0,0.8), 0 0 80px rgba(255,255,255,0.02)",
        }}
      >
        {/* Top bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 40,
            background: "rgba(2,4,14,0.95)",
            zIndex: 10,
            display: "flex",
            alignItems: "center",
            padding: "0 16px",
            gap: 8,
            borderBottom: "1px solid rgba(255,255,255,0.05)",
          }}
        >
          <span
            style={{
              fontSize: 9,
              fontFamily: "inherit",
              letterSpacing: "0.4em",
              textTransform: "uppercase",
              color: "rgba(255,255,255,0.50)",
            }}
          >
            Open Slate · OFFICIAL SHOWREEL
          </span>
          <div style={{ flex: 1 }} />
          <div className="animate-h-scan" style={{
            width: 40, height: 1,
            background: "linear-gradient(to right, transparent, rgba(255,255,255,0.45), transparent)"
          }} />
        </div>

        <div style={{ position: "absolute", top: 40, left: 0, right: 0, height: 20, background: "#000", zIndex: 5 }} />
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 20, background: "#000", zIndex: 5 }} />

        {isEmbed ? (
          <iframe
            ref={iframeRef}
            src="about:blank"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            onLoad={handleIframeLoad}
            style={{
              position: "absolute",
              top: 40,
              left: 0,
              width: "100%",
              height: "calc(100% - 60px)",
              border: "none",
            }}
          />
        ) : (
          <video
            ref={videoRef}
            loop
            playsInline
            preload="none"
            className="w-full h-full object-cover"
            src={videoSrc}
          />
        )}

        {/* Corner accents */}
        {["top-0 left-0", "top-0 right-0", "bottom-0 left-0", "bottom-0 right-0"].map((pos, i) => (
          <div
            key={i}
            className={`absolute ${pos} w-8 h-8`}
            style={{
              zIndex: 20,
              borderTop: i < 2 ? "1px solid rgba(255,255,255,0.20)" : "none",
              borderBottom: i >= 2 ? "1px solid rgba(255,255,255,0.20)" : "none",
              borderLeft: i % 2 === 0 ? "1px solid rgba(255,255,255,0.20)" : "none",
              borderRight: i % 2 === 1 ? "1px solid rgba(255,255,255,0.20)" : "none",
            }}
          />
        ))}

        {/* Mute / Unmute button — bottom-right inside the frame */}
        <button
          onClick={() => setModalMuted((m) => !m)}
          onMouseEnter={() => setMuteHovered(true)}
          onMouseLeave={() => setMuteHovered(false)}
          aria-label={modalMuted ? "Unmute video" : "Mute video"}
          style={{
            position: "absolute",
            bottom: 28,
            right: 16,
            zIndex: 30,
            width: 40,
            height: 40,
            borderRadius: "50%",
            border: `1px solid ${modalMuted ? "rgba(255,255,255,0.18)" : "rgba(180,200,255,0.50)"}`,
            background: modalMuted ? "rgba(2,4,14,0.88)" : "rgba(20,22,40,0.92)",
            backdropFilter: "blur(12px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            transition: "border-color 0.3s, background 0.3s, box-shadow 0.3s",
            boxShadow: modalMuted
              ? "0 4px 16px rgba(0,0,0,0.5)"
              : "0 4px 20px rgba(0,0,0,0.6), 0 0 16px rgba(180,200,255,0.15)",
          }}
        >
          {modalMuted
            ? <VolumeX size={16} color="rgba(255,255,255,0.65)" />
            : <Volume2 size={16} color="rgba(255,255,255,0.95)" />
          }
          {/* Tooltip */}
          <span
            style={{
              position: "absolute",
              right: "calc(100% + 10px)",
              top: "50%",
              transform: muteHovered ? "translate(0,-50%)" : "translate(6px,-50%)",
              opacity: muteHovered ? 1 : 0,
              whiteSpace: "nowrap",
              padding: "6px 12px",
              borderRadius: 6,
              background: "rgba(8,10,18,0.96)",
              border: "1px solid rgba(180,200,255,0.25)",
              color: "rgba(255,255,255,0.90)",
              fontSize: 10,
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              fontFamily: "'Oswald', sans-serif",
              fontWeight: 500,
              pointerEvents: "none",
              transition: "all 0.22s cubic-bezier(0.16,1,0.3,1)",
            }}
          >
            {modalMuted ? "UNMUTE" : "MUTE"}
          </span>

          {/* Breathing ring when unmuted */}
          {!modalMuted && (
            <span
              style={{
                position: "absolute",
                inset: -3,
                borderRadius: "50%",
                border: "1px solid rgba(180,200,255,0.28)",
                animation: "breathe 2s ease-in-out infinite",
                pointerEvents: "none",
              }}
            />
          )}
        </button>
      </div>
    </div>
  );
}
