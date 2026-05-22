import { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";

const MUSIC_MUTED_KEY = "openslate:musicMuted";

function readStored(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  try {
    const v = window.localStorage.getItem(key);
    if (v === "true") return true;
    if (v === "false") return false;
  } catch {}
  return fallback;
}

interface MuteContextType {
  musicMuted: boolean;
  toggleMusic: () => void;
  /** Alias for musicMuted — used by video components */
  muted: boolean;
  /** Alias for toggleMusic — used by video components */
  toggleMute: () => void;
  activeVideoCount: number;
  registerActiveVideo: () => () => void;
}

const MuteContext = createContext<MuteContextType>({
  musicMuted: true,
  toggleMusic: () => {},
  muted: true,
  toggleMute: () => {},
  activeVideoCount: 0,
  registerActiveVideo: () => () => {},
});

export function MuteProvider({ children }: { children: React.ReactNode }) {
  const [musicMuted, setMusicMuted] = useState(() => readStored(MUSIC_MUTED_KEY, true));
  const [activeVideoCount, setActiveVideoCount] = useState(0);
  const countRef = useRef(0);

  useEffect(() => {
    try { window.localStorage.setItem(MUSIC_MUTED_KEY, String(musicMuted)); } catch {}
  }, [musicMuted]);

  const toggleMusic = useCallback(() => setMusicMuted((m) => !m), []);

  const registerActiveVideo = useCallback(() => {
    countRef.current += 1;
    setActiveVideoCount(countRef.current);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      countRef.current = Math.max(0, countRef.current - 1);
      setActiveVideoCount(countRef.current);
    };
  }, []);

  return (
    <MuteContext.Provider
      value={{ musicMuted, toggleMusic, muted: musicMuted, toggleMute: toggleMusic, activeVideoCount, registerActiveVideo }}
    >
      {children}
    </MuteContext.Provider>
  );
}

export function useMute() {
  return useContext(MuteContext);
}
