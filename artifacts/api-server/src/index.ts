// Sentry MUST be initialised before any other imports so it can instrument
// all modules (database, HTTP clients, etc.) from the very start.
import * as Sentry from "@sentry/node";

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV ?? "development",
  // Only capture in production — keeps dev noise out of the dashboard.
  // Flip to `true` temporarily if you need to verify the pipeline in dev.
  enabled: process.env.NODE_ENV === "production",
  // Release name — injected by CI/CD or set manually.
  // Matches the frontend release so issues cross-reference across surfaces.
  release: process.env.SENTRY_RELEASE ?? process.env.npm_package_version,
  // Sample 10% of server transactions for performance monitoring (free-tier friendly)
  tracesSampleRate: 0.1,
  // Tag every API error so you can filter by source in the Sentry dashboard
  initialScope: {
    tags: {
      source: "api",
      service: "openslate-api",
    },
  },
  // Strip PII from request data before it reaches Sentry
  beforeSend(event) {
    // Remove query strings and request bodies from captured events so we
    // never accidentally log contact form data, auth tokens, or emails.
    if (event.request) {
      if (event.request.url) {
        try {
          const u = new URL(event.request.url);
          u.search = "";
          event.request.url = u.toString();
        } catch {
          // malformed URL — leave as-is
        }
      }
      delete event.request.data;
      // Strip cookie headers (may contain session tokens)
      if (event.request.headers) {
        delete event.request.headers["cookie"];
        delete event.request.headers["authorization"];
      }
    }
    return event;
  },
  // Ignore transient connection errors that are not actionable
  ignoreErrors: [
    /ECONNRESET/,
    /ECONNREFUSED/,
    /socket hang up/i,
    /read ECONNRESET/,
  ],
});

import { config } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../../../.env") });

const { default: app } = await import("./app.js");
const { db } = await import("@workspace/db");
const { seedAndLog } = await import("@workspace/db");
const { sql } = await import("drizzle-orm");

await seedAndLog(db, "api-server:boot");

async function purgeOldAuditLogs(): Promise<void> {
  try {
    const result = await db.execute(
      sql`DELETE FROM audit_logs WHERE created_at < NOW() - INTERVAL '3 months'`
    );
    const deleted = (result as unknown as { rowCount?: number }).rowCount ?? 0;
    if (deleted > 0) {
      console.log(`[retention] Purged ${deleted} audit log entries older than 3 months.`);
    }
  } catch (err) {
    console.error("[retention] Audit log purge failed:", err instanceof Error ? err.message : err);
  }
}

await purgeOldAuditLogs();
const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
setInterval(purgeOldAuditLogs, TWENTY_FOUR_HOURS).unref();

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
