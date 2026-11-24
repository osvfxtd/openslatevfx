import * as Sentry from "@sentry/node";
import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import router from "./routes";
import { compressJson } from "./lib/compressJson";

const app: Express = express();

app.set("trust proxy", 1);

/* ── CORS ─────────────────────────────────────────────────────────────────────
   Explicit allowlist in production — no wildcard when credentials are involved.
   Set ALLOWED_ORIGINS=https://openslatevfx.com,https://www.openslatevfx.com
   in your production environment.
   In development (NODE_ENV !== "production") all origins are accepted so the
   local Vite dev server can talk to the API without any extra config. */
const PRODUCTION_ORIGIN = "https://openslatevfx.com";

const resolveOrigins = (): string[] | boolean => {
  if (process.env.ALLOWED_ORIGINS === "*") {
    if (process.env.NODE_ENV === "production") {
      console.warn("⚠  ALLOWED_ORIGINS=* is not allowed in production. Falling back to default allowlist.");
      return [PRODUCTION_ORIGIN, `https://www.openslatevfx.com`];
    }
    return true; // allow all origins in dev only
  }
  if (process.env.ALLOWED_ORIGINS) {
    return process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean);
  }
  if (process.env.NODE_ENV === "production") {
    return [PRODUCTION_ORIGIN, `https://www.openslatevfx.com`];
  }
  return true; // dev: accept all origins
};

const allowedOrigins = resolveOrigins();

app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        mediaSrc: ["'self'", "blob:", "https:"],
        frameSrc: [
          "'self'",
          "https://www.youtube.com",
          "https://youtube.com",
          "https://www.youtube-nocookie.com",
          "https://youtube-nocookie.com",
          "https://player.vimeo.com",
          "https://vimeo.com",
          "https://play.gumlet.io",
        ],
        connectSrc: ["'self'", "https:"],
        objectSrc: ["'none'"],
        // Prevent clickjacking — disallow embedding this site in external iframes
        frameAncestors: ["'self'"],
      },
    },
  })
);

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  })
);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// Global rate limiter — broad defence before any route logic runs
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,   // 15 minutes
  max: 300,                    // 300 requests per IP per window — generous for real users, blocks scrapers
  standardHeaders: true,       // Return RateLimit-* headers (RFC 6585)
  legacyHeaders: false,
  message: { error: "Too many requests. Please slow down and try again shortly." },
});

app.use("/api", compressJson, globalLimiter, router);

// ── Sentry error handler ─────────────────────────────────────────────────────
// Must come AFTER routes and BEFORE the generic error handler so it captures
// the full error context (route, user, breadcrumbs) before we send the
// sanitised response to the client.
Sentry.setupExpressErrorHandler(app);

// ── Generic error handler ────────────────────────────────────────────────────
// Runs after Sentry has captured the error. Logs locally and returns a
// sanitised message — never leaks internal stack traces to the client.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const error = err instanceof Error ? err : new Error(String(err));
  const cause = (error as NodeJS.ErrnoException).cause;
  console.error("API Error:", error.message, cause ? `| Cause: ${String(cause)}` : "");
  res.status(500).json({ error: "Internal server error" });
});

export default app;
