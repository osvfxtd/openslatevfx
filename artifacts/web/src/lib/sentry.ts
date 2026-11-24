/**
 * Deferred Sentry bootstrap.
 *
 * `@sentry/react` (+ core + browser-utils) is ~250 kB minified / ~75 kB gzipped,
 * which used to sit in the critical main bundle and had to be downloaded,
 * parsed and executed before React could even mount. It is now:
 *
 *   1. Loaded as its own async chunk once the page has had a chance to paint
 *      (requestIdleCallback / load event, with a hard timeout so it always
 *      initialises within a few seconds).
 *   2. Initialised with exactly the same configuration as before.
 *
 * Nothing is lost in the gap: lightweight `error` / `unhandledrejection`
 * listeners buffer anything that happens before Sentry is ready and replay it
 * through `captureException` once init completes. `captureException` (used by
 * the ErrorBoundary) is also safe to call at any time — it queues until ready.
 *
 * Sentry stays production-only, as before (`enabled: import.meta.env.PROD`).
 */

type SentryModule = typeof import("./sentryImpl");
type CaptureContext = Parameters<SentryModule["captureException"]>[1];

let sentryPromise: Promise<SentryModule> | null = null;
let started = false;

const earlyQueue: Array<{ error: unknown; context?: CaptureContext }> = [];

function onEarlyError(e: ErrorEvent) {
  earlyQueue.push({ error: e.error ?? e.message, context: { tags: { source: "frontend", early: "true" } } });
}
function onEarlyRejection(e: PromiseRejectionEvent) {
  earlyQueue.push({ error: e.reason, context: { tags: { source: "frontend", early: "true" } } });
}

function startSentry(): Promise<SentryModule> {
  if (sentryPromise) return sentryPromise;
  sentryPromise = import("./sentryImpl").then((Sentry) => {
    Sentry.init({
      dsn: import.meta.env.VITE_SENTRY_DSN as string | undefined,
      environment: import.meta.env.MODE,
      // Only capture errors in production — keeps dev noise out of the dashboard
      enabled: import.meta.env.PROD,
      // Release is injected at build time by the Sentry Vite plugin (vite.config.ts).
      // Falls back to a timestamp if the plugin is not active.
      release: (import.meta.env.VITE_SENTRY_RELEASE as string | undefined) ?? undefined,

      // ── Performance tracing ───────────────────────────────────────────────
      // 10% of page-load transactions sampled — free-tier friendly.
      tracesSampleRate: 0.1,

      // ── Integrations ─────────────────────────────────────────────────────
      integrations: [
        // Tracks page navigation as spans so you can see which routes are slow
        // and catch navigation errors that never throw to the window.
        Sentry.browserTracingIntegration(),
      ],

      // ── Tags ─────────────────────────────────────────────────────────────
      initialScope: {
        tags: { source: "frontend" },
      },

      // ── Noise filters ────────────────────────────────────────────────────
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

      // ── Privacy / PII scrubbing ───────────────────────────────────────────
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

      // ── Stack trace depth ────────────────────────────────────────────────
      // Default is 3 — increase to 10 so deeply nested component errors are
      // fully visible in the Sentry dashboard.
      normalizeDepth: 10,
    });

    // Sentry's own global handlers are installed now — stop buffering and
    // replay anything that happened before it was ready.
    window.removeEventListener("error", onEarlyError);
    window.removeEventListener("unhandledrejection", onEarlyRejection);
    for (const item of earlyQueue.splice(0)) {
      try { Sentry.captureException(item.error, item.context); } catch { /* ignore */ }
    }
    return Sentry;
  });
  return sentryPromise;
}

/**
 * Schedule Sentry to load off the critical path. Call once from main.tsx.
 */
export function initSentry(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  // Dev builds never sent anything (enabled: PROD) — skip the download too.
  if (!import.meta.env.PROD) return;

  window.addEventListener("error", onEarlyError);
  window.addEventListener("unhandledrejection", onEarlyRejection);

  let fired = false;
  const go = () => {
    if (fired) return;
    fired = true;
    startSentry().catch(() => { /* chunk failed to load — nothing to report to */ });
  };

  // Prefer a genuinely idle moment after first paint; never wait more than ~3 s.
  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (document.readyState === "complete") {
    if (typeof w.requestIdleCallback === "function") w.requestIdleCallback(go, { timeout: 3000 });
    else setTimeout(go, 800);
  } else {
    window.addEventListener("load", () => {
      if (typeof w.requestIdleCallback === "function") w.requestIdleCallback(go, { timeout: 3000 });
      else setTimeout(go, 800);
    }, { once: true });
    // Safety net in case `load` is delayed by a slow third-party resource.
    setTimeout(go, 4000);
  }
}

/**
 * Capture an exception. Resolves with the Sentry event id once the SDK is
 * available (or `null` when Sentry is disabled / failed to load).
 */
export function captureException(error: unknown, context?: CaptureContext): Promise<string | null> {
  if (!import.meta.env.PROD) return Promise.resolve(null);
  if (!started) initSentry();
  // Force-load now if not already in flight — an error is worth the download.
  return startSentry()
    .then((Sentry) => Sentry.captureException(error, context) ?? null)
    .catch(() => null);
}
