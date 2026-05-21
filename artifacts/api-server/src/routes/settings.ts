import { Router, type IRouter } from "express";
import { db, siteSettingsTable } from "@workspace/db";

const router: IRouter = Router();

/* Keys that must never be returned to unauthenticated callers.
   The admin_password_hash is a bcrypt hash stored here so admins can change
   their password in-panel; exposing it publicly would allow offline
   brute-force attacks against the hash. */
const BLOCKED_PUBLIC_KEYS = new Set([
  "admin_password_hash",
]);

router.get("/", async (_req, res) => {
  const rows = await db.select().from(siteSettingsTable);
  const settings: Record<string, string> = {};
  for (const row of rows) {
    if (!BLOCKED_PUBLIC_KEYS.has(row.key)) {
      settings[row.key] = row.value;
    }
  }
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  res.json(settings);
});

export default router;
