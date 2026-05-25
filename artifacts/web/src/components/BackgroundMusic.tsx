import { useEffect, useRef } from "react";
import { useMute } from "@/context/MuteContext";

const MUSIC_URL = `${import.meta.env.BASE_URL}music/ambient.mp3`;
const TARGET_VOLUME = 0.25;
const FADE_MS = 800;
const DEBOUNCE_MS = 350;

export function BackgroundMusic() {
  const { musicMuted, activeVideoCount } = useMute();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeRef = useRef<number | null>(null);
  const debounceRef = useRef<number | null>(null);
  const playingRef = useRef(false);

  const inVideoArea = activeVideoCount > 0;
  const shouldPlay = !musicMuted && !inVideoArea;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    /* Debounce rapid shouldPlay changes (e.g. quick scroll through video section) */
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
    }

    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;

      if (fadeRef.current) {
        window.clearInterval(fadeRef.current);
        fadeRef.current = null;
      }

      const steps = 20;
      const interval = FADE_MS / steps;
      const startVol = audio.volume;
      const endVol = shouldPlay ? TARGET_VOLUME : 0;
      let i = 0;

      let cleanupInteract: (() => void) | null = null;

      if (shouldPlay && !playingRef.current) {
        const tryPlay = async () => {
          if (playingRef.current) return;
          try {
            await audio.play();
            playingRef.current = true;
            cleanupInteract?.();
          } catch {
            /* autoplay blocked — wait for user gesture */
          }
        };

        tryPlay();

        /* Use { once: true } + pointer-only to avoid double-fire on mobile
           (mobile fires both touchstart AND pointerdown for one tap) */
        const onInteract = () => { tryPlay(); };
        window.addEventListener("pointerup", onInteract, { once: true, passive: true });
        window.addEventListener("keydown", onInteract, { once: true, passive: true });

        cleanupInteract = () => {
          window.removeEventListener("pointerup", onInteract);
          window.removeEventListener("keydown", onInteract);
        };
      }

      fadeRef.current = window.setInterval(() => {
        i += 1;
        const v = startVol + (endVol - startVol) * (i / steps);
        audio.volume = Math.max(0, Math.min(1, v));
        if (i >= steps) {
          window.clearInterval(fadeRef.current!);
          fadeRef.current = null;
          if (!shouldPlay) {
            audio.pause();
            playingRef.current = false;
          }
        }
      }, interval);
    }, DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      // Also cancel any in-progress fade interval so it doesn't keep running
      // after unmount or after shouldPlay changes rapidly.
      if (fadeRef.current) {
        window.clearInterval(fadeRef.current);
        fadeRef.current = null;
      }
    };
  }, [shouldPlay]);

  return (
    <audio
      ref={audioRef}
      src={MUSIC_URL}
      loop
      preload="none"
      style={{ display: "none" }}
      onError={(e) => {
        (e.currentTarget as HTMLAudioElement).dataset.failed = "1";
      }}
    />
  );
}
