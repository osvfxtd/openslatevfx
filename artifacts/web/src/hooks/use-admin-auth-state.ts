import { createContext, useContext, useState, ReactNode, createElement, useEffect, useCallback, useRef } from 'react';

interface AdminAuthContextType {
  token: string | null;
  setToken: (token: string | null) => void;
  isAuthenticated: boolean;
  isRestoring: boolean;
  logout: () => void;
  /**
   * Kick off the cookie → JWT session restore (idempotent). Called by the
   * Admin page on mount so the /api/admin/verify round-trip only happens for
   * people who actually open the admin panel, instead of on every public
   * page view for every visitor.
   */
  restoreSession: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
const BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/$/, "");
const ADMIN_PATH = "/osadmin";

function isAdminPath(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.location.pathname.replace(/\/+$/, "").endsWith(ADMIN_PATH);
  } catch {
    return false;
  }
}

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

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  // Token lives in-memory only — no sessionStorage so XSS cannot steal it.
  // The HttpOnly cookie set by POST /api/admin/auth handles persistence across
  // page reloads; on mount we call /verify which re-issues a fresh JWT from
  // the cookie and restores the in-memory state without a re-login.
  const [token, setTokenState] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const inactivityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setToken = useCallback((t: string | null) => {
    setTokenState(t);
    // No sessionStorage write — token is in-memory only.
  }, []);

  const logout = useCallback(() => {
    // Clear the server-side HttpOnly cookie
    fetch(`${BASE}/api/admin/logout`, {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {});
    setToken(null);
  }, [setToken]);

  // Session restore from the HttpOnly cookie via /verify. If the cookie is
  // still valid the server returns a fresh JWT we store in memory so all
  // subsequent admin API calls (Bearer token) continue to work.
  //
  // PERF: this used to fire unconditionally on mount, i.e. one extra API
  // request on every public page load for every visitor. It now runs only when
  // the admin route is the entry URL, or when the Admin page mounts (it calls
  // restoreSession()). Behaviour for admins is unchanged: hard-reloading
  // /osadmin or navigating to it client-side both restore the session.
  const restoreAttempted = useRef(false);
  const restoreController = useRef<AbortController | null>(null);

  const restoreSession = useCallback(() => {
    if (restoreAttempted.current) return;
    restoreAttempted.current = true;
    const controller = new AbortController();
    restoreController.current = controller;
    setIsRestoring(true);
    fetch(`${BASE}/api/admin/verify`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json() as { ok: boolean; token?: string };
          if (data.token) {
            setTokenState(data.token);
          }
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') {
          // Aborted by an unmount (e.g. React StrictMode's double effect in
          // dev) — allow the next mount to try again.
          restoreAttempted.current = false;
          return;
        }
        // Server unavailable on first load — stay unauthenticated.
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsRestoring(false);
      });
  }, []);

  useEffect(() => {
    if (isAdminPath()) restoreSession();
    return () => restoreController.current?.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // Periodic server-side token validation (catches remote invalidation)
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    fetch(`${BASE}/api/admin/verify`, {
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'include',
      signal: controller.signal,
    })
      .then(res => {
        if (res.status === 401) logout();
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      });
    return () => { controller.abort(); };
  }, [token, logout]);

  return createElement(
    AdminAuthContext.Provider,
    { value: { token, setToken, isAuthenticated: !!token, isRestoring, logout, restoreSession } },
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
