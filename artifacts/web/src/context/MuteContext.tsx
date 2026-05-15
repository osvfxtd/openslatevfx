import { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";

const MUSIC_MUTED_KEY = "openslate:musicMuted";
const VIDEO_MUTED_KEY = "openslate:muted";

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
  muted: boolean;
  toggleMute: () => void;
  musicMuted: boolean;
  toggleMusic: () => void;
  activeVideoCount: number;
  registerActiveVideo: () => () => void;
}

const MuteContext = createContext<MuteContextType>({
  muted: true,
  toggleMute: () => {},
  musicMuted: true,
  toggleMusic: () => {},
  activeVideoCount: 0,
  registerActiveVideo: () => () => {},
});

export function MuteProvider({ children }: { children: React.ReactNode }) {
  /* Default both to true (silent) — browser autoplay policy requires this.
     Stored user preference overrides on return visits. */
  const [muted, setMuted] = useState(() => readStored(VIDEO_MUTED_KEY, true));
  const [musicMuted, setMusicMuted] = useState(() => readStored(MUSIC_MUTED_KEY, true));
  const [activeVideoCount, setActiveVideoCount] = useState(0);
  const countRef = useRef(0);

  // Persist preferences across pages and sessions so the user's choice sticks.
  useEffect(() => {
    try { window.localStorage.setItem(VIDEO_MUTED_KEY, String(muted)); } catch {}
  }, [muted]);
  useEffect(() => {
    try { window.localStorage.setItem(MUSIC_MUTED_KEY, String(musicMuted)); } catch {}
  }, [musicMuted]);

  const toggleMute = useCallback(() => setMuted((m) => !m), []);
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
      value={{ muted, toggleMute, musicMuted, toggleMusic, activeVideoCount, registerActiveVideo }}
    >
      {children}
    </MuteContext.Provider>
  );
}

export function useMute() {
  return useContext(MuteContext);
}
