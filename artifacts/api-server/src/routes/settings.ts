import { Router, type IRouter } from "express";
import { db, siteSettingsTable } from "@workspace/db";

const router: IRouter = Router();

/* Explicit allowlist of keys that are safe to return to unauthenticated callers.
   Anything NOT in this list is blocked by default — this is safer than a blocklist
   where a newly added sensitive key would be public until someone remembers to block it. */
const PUBLIC_ALLOWED_KEYS = new Set([
  "showreel_url",
  "why_video_url",
  "before_video_url",
  "after_video_url",
  "hero_video_url",
  "hero_video_poster",
  "site_title",
  "site_tagline",
  "contact_email",
  "contact_phone",
  "address",
  "social_instagram",
  "social_linkedin",
  "social_vimeo",
  "social_youtube",
  "awards_text",
  "about_headline",
  "about_body",
  "footer_text",
  "seo_description",
  "maintenance_mode",
  "logo_url",
]);

router.get("/", async (_req, res) => {
  const rows = await db.select().from(siteSettingsTable);
  const settings: Record<string, string> = {};
  for (const row of rows) {
    if (PUBLIC_ALLOWED_KEYS.has(row.key)) {
      settings[row.key] = row.value;
    }
  }
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  res.json(settings);
});

export default router;
