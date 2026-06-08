import { createContext, useContext, useState, ReactNode, createElement, useEffect, useCallback, useRef } from 'react';

interface AdminAuthContextType {
  token: string | null;
  setToken: (token: string | null) => void;
  isAuthenticated: boolean;
  logout: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

const STORAGE_KEY = 'admin_token';
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
const BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/$/, "");

function decodeJwtPayload(token: string): Record<string, unknown> {
  const payload = token.split('.')[1];
  const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + (4 - (base64.length % 4)) % 4, '=');
  return JSON.parse(atob(padded));
}

function isTokenExpired(token: string): boolean {
  try {
    const decoded = decodeJwtPayload(token);
    return typeof decoded.exp === 'number' && (decoded.exp as number) * 1000 < Date.now();
  } catch {
    return true;
  }
}

function readStoredToken(): string | null {
  try {
    const t = sessionStorage.getItem(STORAGE_KEY);
    if (!t) return null;
    if (isTokenExpired(t)) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return t;
  } catch {
    return null;
  }
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState<string | null>(readStoredToken);
  const inactivityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setToken = useCallback((t: string | null) => {
    setTokenState(t);
    try {
      if (t) sessionStorage.setItem(STORAGE_KEY, t);
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {}
  }, []);

  const logout = useCallback(() => setToken(null), [setToken]);

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    inactivityTimer.current = setTimeout(() => {
      logout();
    }, INACTIVITY_TIMEOUT_MS);
  }, [logout]);

  useEffect(() => {
    if (!token) {
      if (inactivityTimer.current) {
        clearTimeout(inactivityTimer.current);
        inactivityTimer.current = null;
      }
      return;
    }

    const EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'] as const;
    const handler = () => resetInactivityTimer();
    EVENTS.forEach(ev => document.addEventListener(ev, handler, { passive: true }));
    resetInactivityTimer();

    return () => {
      EVENTS.forEach(ev => document.removeEventListener(ev, handler));
      if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    };
  }, [token, resetInactivityTimer]);

  useEffect(() => {
    if (!token) return;
    if (isTokenExpired(token)) {
      logout();
      return;
    }
    try {
      const payload = decodeJwtPayload(token);
      const msUntilExpiry = (payload.exp as number) * 1000 - Date.now();
      if (msUntilExpiry <= 0) { logout(); return; }
      const timer = setTimeout(logout, msUntilExpiry);
      return () => clearTimeout(timer);
    } catch {
      logout();
      return;
    }
  }, [token, logout]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    fetch(`${BASE}/api/admin/verify`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(res => {
        // Only a definitive 401 means the token is invalid — other errors
        // (5xx, transient network issues) should NOT log the admin out.
        if (res.status === 401) logout();
      })
      .catch((err) => {
        // Ignore abort errors — they are intentional on cleanup.
        // All other errors (network down, server unavailable) are transient;
        // do not logout the admin just because the server is momentarily unreachable.
        if (err instanceof DOMException && err.name === "AbortError") return;
      });
    return () => { controller.abort(); };
  }, [token, logout]);

  return createElement(
    AdminAuthContext.Provider,
    { value: { token, setToken, isAuthenticated: !!token, logout } },
    children
  );
}

export function useAdminAuthState() {
  const context = useContext(AdminAuthContext);
  if (context === undefined) {
    throw new Error('useAdminAuthState must be used within an AdminAuthProvider');
  }
  return context;
}
