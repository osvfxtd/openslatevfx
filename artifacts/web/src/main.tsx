import * as Sentry from "@sentry/react";
import { createRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import App from "./App";
import "./index.css";

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN as string | undefined,
  environment: import.meta.env.MODE,
  // Only capture errors in production — keeps dev noise out of the dashboard
  enabled: import.meta.env.PROD,
  // Release is injected at build time by the Sentry Vite plugin (vite.config.ts).
  // Falls back to a timestamp if the plugin is not active.
  release: (import.meta.env.VITE_SENTRY_RELEASE as string | undefined) ?? undefined,

  // ── Performance tracing ───────────────────────────────────────────────────
  // 10% of page-load transactions sampled — free-tier friendly.
  tracesSampleRate: 0.1,

  // ── Integrations ─────────────────────────────────────────────────────────
  integrations: [
    // Tracks page navigation as spans so you can see which routes are slow
    // and catch navigation errors that never throw to the window.
    Sentry.browserTracingIntegration(),
  ],

  // ── Tags ─────────────────────────────────────────────────────────────────
  initialScope: {
    tags: { source: "frontend" },
  },

  // ── Noise filters ────────────────────────────────────────────────────────
  // Ignore errors that are either outside our control (browser extensions,
  // transient network failures) or are not actionable.
  ignoreErrors: [
    // ResizeObserver — fires in all browsers on fast reflows; not actionable
    "ResizeObserver loop limit exceeded",
    "ResizeObserver loop completed with undelivered notifications",
    // Generic promise rejections with no useful stack trace
    "Non-Error promise rejection captured",
    // Transient network — retry logic should handle these upstream
    /^Network Error$/,
    /^Failed to fetch$/,
    /^Load failed$/,
    // WebGL — the preview iframe has no GPU; this fires on every load there
    /WebGL context could not be created/,
    // Vimeo postMessage cross-origin noise from the embed iframe
    /postMessage.*vimeo\.com/,
    // Cloudflare Turnstile — third-party script, not our code
    /Turnstile/i,
  ],

  // ── Privacy / PII scrubbing ───────────────────────────────────────────────
  // Strip request bodies and query strings so we never accidentally log
  // form data, auth tokens, or personal information to Sentry.
  beforeSend(event) {
    // Remove query-string parameters from request URLs
    if (event.request?.url) {
      try {
        const u = new URL(event.request.url);
        u.search = "";
        event.request.url = u.toString();
      } catch {
        // malformed URL — leave as-is
      }
    }
    // Never send request bodies (may contain PII from contact forms)
    if (event.request) {
      delete event.request.data;
    }
    return event;
  },

  // ── Stack trace depth ────────────────────────────────────────────────────
  // Default is 3 — increase to 10 so deeply nested component errors are
  // fully visible in the Sentry dashboard.
  normalizeDepth: 10,
});

createRoot(document.getElementById("root")!).render(
  <>
    <App />
    <Analytics />
    <SpeedInsights />
  </>
);
// NOTE: do NOT lift body.style.visibility here.
// root.render() is async in React 18 — it schedules work but does not
// commit the DOM synchronously. The visibility guard is lifted inside App
// via a double-rAF in useLayoutEffect, which fires after React commits the
// DOM and after the GPU compositor layers have been initialized.
